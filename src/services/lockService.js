const { getRedisClient } = require('../config/redis');
const { sequelize, TripSeat } = require('../models');

const LOCK_TTL_SECONDS = parseInt(process.env.SEAT_LOCK_TTL_SECONDS || '300', 10);

function lockKey(tripId, seatId) {
  return `lock:trip:${tripId}:seat:${seatId}`;
}

/**
 * Soft-locks a set of seats for a user.
 *
 * Two layers, both required:
 *  1. Redis SET NX PX  -> fast, TTL-based, gives instant "someone else is
 *     holding this seat" feedback to concurrent requests without hitting MySQL.
 *  2. MySQL transaction with SELECT ... FOR UPDATE on trip_seats -> the
 *     authoritative check, so even if Redis is unavailable/inconsistent,
 *     no two users can ever move the same seat from 'available' to 'locked'.
 *
 * If any seat is unavailable, the whole request fails and nothing already
 * locked in this call is left dangling (best-effort rollback of Redis keys
 * + DB transaction rollback).
 */
async function lockSeats({ tripId, seatIds, userId }) {
  const redis = await getRedisClient();
  const acquiredRedisKeys = [];

  try {
    // Step 1: fast-path Redis reservation (optimistic, cheap)
    for (const seatId of seatIds) {
      const key = lockKey(tripId, seatId);
      const ok = await redis.set(key, String(userId), { NX: true, EX: LOCK_TTL_SECONDS });
      if (!ok) {
        throw new SeatUnavailableError(`Seat ${seatId} is currently held by another user`);
      }
      acquiredRedisKeys.push(key);
    }

    // Step 2: authoritative DB transaction with row locks
    const result = await sequelize.transaction(async (t) => {
      const tripSeats = await TripSeat.findAll({
        where: { trip_id: tripId, seat_id: seatIds },
        lock: t.LOCK.UPDATE, // SELECT ... FOR UPDATE
        transaction: t
      });

      if (tripSeats.length !== seatIds.length) {
        throw new SeatUnavailableError('One or more requested seats do not exist for this trip');
      }

      const now = new Date();
      for (const ts of tripSeats) {
        const isExpiredLock = ts.status === 'locked' && ts.lock_expires_at && ts.lock_expires_at < now;
        const heldByRequester = ts.status === 'locked' && ts.locked_by_user_id === userId;

        if (ts.status === 'booked') {
          throw new SeatUnavailableError(`Seat ${ts.seat_id} is already booked`);
        }
        if (ts.status === 'locked' && !isExpiredLock && !heldByRequester) {
          throw new SeatUnavailableError(`Seat ${ts.seat_id} is currently locked by another user`);
        }
      }

      const expiresAt = new Date(Date.now() + LOCK_TTL_SECONDS * 1000);
      for (const ts of tripSeats) {
        ts.status = 'locked';
        ts.locked_by_user_id = userId;
        ts.lock_expires_at = expiresAt;
        ts.version += 1;
        await ts.save({ transaction: t });
      }

      return tripSeats;
    });

    return { tripSeats: result, expiresAt: new Date(Date.now() + LOCK_TTL_SECONDS * 1000) };
  } catch (err) {
    // Roll back any Redis keys we grabbed in this call before re-throwing
    for (const key of acquiredRedisKeys) {
      await redis.del(key).catch(() => {});
    }
    throw err;
  }
}

/** Releases locks held by a given user (explicit cancel, or expiry sweep). */
async function releaseSeats({ tripId, seatIds, userId }) {
  const redis = await getRedisClient();

  await sequelize.transaction(async (t) => {
    const tripSeats = await TripSeat.findAll({
      where: { trip_id: tripId, seat_id: seatIds, locked_by_user_id: userId, status: 'locked' },
      lock: t.LOCK.UPDATE,
      transaction: t
    });

    for (const ts of tripSeats) {
      ts.status = 'available';
      ts.locked_by_user_id = null;
      ts.lock_expires_at = null;
      ts.version += 1;
      await ts.save({ transaction: t });
    }
  });

  for (const seatId of seatIds) {
    await redis.del(lockKey(tripId, seatId)).catch(() => {});
  }
}

/**
 * Periodic sweep for locks whose Redis TTL already expired but whose DB row
 * is still 'locked' (e.g. process crashed between steps, or Redis was reset).
 * Should be run on a schedule (see jobs/expireLocks.js).
 */
async function sweepExpiredLocks() {
  const now = new Date();
  const [affectedCount] = await TripSeat.update(
    { status: 'available', locked_by_user_id: null, lock_expires_at: null },
    { where: { status: 'locked', lock_expires_at: { [require('sequelize').Op.lt]: now } } }
  );
  return affectedCount;
}

class SeatUnavailableError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SeatUnavailableError';
    this.statusCode = 409;
  }
}

module.exports = { lockSeats, releaseSeats, sweepExpiredLocks, SeatUnavailableError, LOCK_TTL_SECONDS };
