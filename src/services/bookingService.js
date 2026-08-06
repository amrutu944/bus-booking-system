const { v4: uuidv4 } = require('uuid');
const { sequelize, TripSeat, Booking, BookingSeat, Payment, Trip } = require('../models');
const { SeatUnavailableError } = require('./lockService');
const { getRedisClient } = require('../config/redis');
const { indexTripAvailability } = require('./esService');

function generatePNR() {
  return 'PNR' + uuidv4().replace(/-/g, '').slice(0, 8).toUpperCase();
}

/**
 * Confirms a booking for seats that were previously soft-locked by this user.
 * Runs inside a single DB transaction with row-level locks re-acquired on
 * trip_seats, so this is the atomic "commit point" - the actual moment double
 * booking becomes impossible, independent of whether the Redis lock step
 * happened cleanly beforehand.
 */
async function confirmBooking({ userId, tripId, seatIds, passengers, boardingStopId, droppingStopId }) {
  if (passengers.length !== seatIds.length) {
    const err = new Error('Number of passengers must match number of seats');
    err.statusCode = 400;
    throw err;
  }

  const redis = await getRedisClient();

  const booking = await sequelize.transaction(async (t) => {
    const trip = await Trip.findByPk(tripId, { transaction: t });
    if (!trip || trip.status !== 'scheduled') {
      throw new SeatUnavailableError('Trip is not available for booking');
    }

    const tripSeats = await TripSeat.findAll({
      where: { trip_id: tripId, seat_id: seatIds },
      lock: t.LOCK.UPDATE,
      transaction: t
    });

    if (tripSeats.length !== seatIds.length) {
      throw new SeatUnavailableError('One or more seats not found for this trip');
    }

    const now = new Date();
    for (const ts of tripSeats) {
      const heldByUser = ts.status === 'locked' && ts.locked_by_user_id === userId;
      const lockStillValid = ts.lock_expires_at && ts.lock_expires_at > now;
      if (!(heldByUser && lockStillValid)) {
        throw new SeatUnavailableError(
          `Seat ${ts.seat_id} is no longer held by you (lock missing or expired) - please re-select`
        );
      }
    }

    const totalAmount = tripSeats.reduce((sum, ts) => sum + parseFloat(ts.price), 0);

    const booking = await Booking.create({
      pnr: generatePNR(),
      user_id: userId,
      trip_id: tripId,
      boarding_stop_id: boardingStopId || null,
      dropping_stop_id: droppingStopId || null,
      total_amount: totalAmount,
      status: 'confirmed'
    }, { transaction: t, auditUserId: userId });

    for (let i = 0; i < tripSeats.length; i++) {
      const ts = tripSeats[i];
      const passenger = passengers[i];

      ts.status = 'booked';
      ts.locked_by_user_id = null;
      ts.lock_expires_at = null;
      ts.version += 1;
      await ts.save({ transaction: t, auditUserId: userId });

      await BookingSeat.create({
        booking_id: booking.id,
        trip_seat_id: ts.id,
        passenger_name: passenger.name,
        passenger_age: passenger.age,
        passenger_gender: passenger.gender,
        fare: ts.price
      }, { transaction: t });
    }

    // Payment is simulated as instantly successful for this test harness;
    // swap this block for a real gateway call + webhook confirmation in prod.
    await Payment.create({
      booking_id: booking.id,
      amount: totalAmount,
      status: 'success',
      transaction_id: 'TXN' + uuidv4().replace(/-/g, '').slice(0, 12).toUpperCase()
    }, { transaction: t, auditUserId: userId });

    return booking;
  });

  // Release Redis soft-locks now that seats are durably booked in MySQL
  for (const seatId of seatIds) {
    await redis.del(`lock:trip:${tripId}:seat:${seatId}`).catch(() => {});
  }

  // Best-effort: refresh search-index availability count (non-blocking on failure)
  indexTripAvailability(tripId).catch((e) => console.warn('[ES sync] indexTripAvailability failed:', e.message));

  return getBookingDetails(booking.id);
}

async function getBookingDetails(bookingId) {
  return Booking.findByPk(bookingId, {
    include: [
      { association: 'bookingSeats', include: [{ association: 'tripSeat', include: ['seat'] }] },
      { association: 'payments' },
      { association: 'trip' },
      { association: 'boardingStop' },
      { association: 'droppingStop' }
    ]
  });
}

module.exports = { confirmBooking, getBookingDetails, generatePNR };
