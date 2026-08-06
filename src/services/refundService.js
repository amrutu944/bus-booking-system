const { sequelize, Booking, TripSeat, BookingSeat, Payment, Trip } = require('../models');
const { indexTripAvailability } = require('./esService');

const FULL_REFUND_HOURS = parseInt(process.env.REFUND_FULL_HOURS_BEFORE || '24', 10);
const PARTIAL_REFUND_HOURS = parseInt(process.env.REFUND_PARTIAL_HOURS_BEFORE || '6', 10);
const PARTIAL_REFUND_PERCENT = parseInt(process.env.REFUND_PARTIAL_PERCENT || '50', 10);

/**
 * Refund policy (configurable via env):
 *  - Cancelled >= FULL_REFUND_HOURS before departure   -> 100% refund
 *  - Cancelled >= PARTIAL_REFUND_HOURS before departure -> PARTIAL_REFUND_PERCENT % refund
 *  - Cancelled less than PARTIAL_REFUND_HOURS before   -> 0% refund
 */
function calculateRefundAmount(totalAmount, departureDatetime, now = new Date()) {
  const hoursUntilDeparture = (new Date(departureDatetime) - now) / (1000 * 60 * 60);

  if (hoursUntilDeparture >= FULL_REFUND_HOURS) {
    return { refundAmount: totalAmount, refundPercent: 100 };
  }
  if (hoursUntilDeparture >= PARTIAL_REFUND_HOURS) {
    const amount = Math.round((totalAmount * PARTIAL_REFUND_PERCENT) / 100 * 100) / 100;
    return { refundAmount: amount, refundPercent: PARTIAL_REFUND_PERCENT };
  }
  return { refundAmount: 0, refundPercent: 0 };
}

async function cancelBooking({ bookingId, userId, isAdmin = false }) {
  const result = await sequelize.transaction(async (t) => {
    const booking = await Booking.findByPk(bookingId, {
      include: [
        { association: 'trip' },
        { association: 'bookingSeats', include: ['tripSeat'] },
        { association: 'payments' }
      ],
      transaction: t,
      lock: t.LOCK.UPDATE
    });

    if (!booking) {
      const err = new Error('Booking not found');
      err.statusCode = 404;
      throw err;
    }
    if (!isAdmin && booking.user_id !== userId) {
      const err = new Error('Not authorized to cancel this booking');
      err.statusCode = 403;
      throw err;
    }
    if (booking.status !== 'confirmed') {
      const err = new Error(`Booking cannot be cancelled from status "${booking.status}"`);
      err.statusCode = 409;
      throw err;
    }

    const { refundAmount, refundPercent } = calculateRefundAmount(
      parseFloat(booking.total_amount),
      booking.trip.departure_datetime
    );

    // Free up the seats
    for (const bs of booking.bookingSeats) {
      const ts = await TripSeat.findByPk(bs.trip_seat_id, { transaction: t, lock: t.LOCK.UPDATE });
      ts.status = 'available';
      ts.locked_by_user_id = null;
      ts.lock_expires_at = null;
      ts.version += 1;
      await ts.save({ transaction: t, auditUserId: userId });
    }

    booking.status = refundAmount > 0 ? 'refunded' : 'cancelled';
    await booking.save({ transaction: t, auditUserId: userId });

    const payment = booking.payments[0];
    if (payment) {
      payment.status = refundAmount > 0 ? 'refunded' : payment.status;
      payment.refund_amount = refundAmount;
      payment.refunded_at = refundAmount > 0 ? new Date() : null;
      await payment.save({ transaction: t, auditUserId: userId });
    }

    return { booking, refundAmount, refundPercent, tripId: booking.trip_id };
  });

  indexTripAvailability(result.tripId).catch((e) => console.warn('[ES sync] failed:', e.message));

  return result;
}

module.exports = { cancelBooking, calculateRefundAmount };
