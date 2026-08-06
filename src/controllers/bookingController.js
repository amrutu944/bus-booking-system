const { lockSeats, releaseSeats, SeatUnavailableError, LOCK_TTL_SECONDS } = require('../services/lockService');
const { confirmBooking, getBookingDetails } = require('../services/bookingService');
const { cancelBooking } = require('../services/refundService');
const { Booking } = require('../models');

async function lockSeatsHandler(req, res, next) {
  try {
    const { tripId, seatIds } = req.body;
    if (!tripId || !Array.isArray(seatIds) || seatIds.length === 0) {
      return res.status(400).json({ error: 'tripId and non-empty seatIds[] are required' });
    }

    const { tripSeats, expiresAt } = await lockSeats({ tripId, seatIds, userId: req.user.id });
    res.json({
      message: `Seats locked for ${LOCK_TTL_SECONDS} seconds - confirm before they expire`,
      expiresAt,
      lockedSeats: tripSeats.map((ts) => ({ tripSeatId: ts.id, seatId: ts.seat_id }))
    });
  } catch (err) {
    if (err instanceof SeatUnavailableError) return res.status(err.statusCode).json({ error: err.message });
    next(err);
  }
}

async function releaseSeatsHandler(req, res, next) {
  try {
    const { tripId, seatIds } = req.body;
    await releaseSeats({ tripId, seatIds, userId: req.user.id });
    res.json({ message: 'Seats released' });
  } catch (err) {
    next(err);
  }
}

async function confirmBookingHandler(req, res, next) {
  try {
    const { tripId, seatIds, passengers, boardingStopId, droppingStopId } = req.body;
    if (!tripId || !Array.isArray(seatIds) || !Array.isArray(passengers)) {
      return res.status(400).json({ error: 'tripId, seatIds[], and passengers[] are required' });
    }

    const booking = await confirmBooking({
      userId: req.user.id, tripId, seatIds, passengers, boardingStopId, droppingStopId
    });
    res.status(201).json(booking);
  } catch (err) {
    if (err instanceof SeatUnavailableError) return res.status(err.statusCode).json({ error: err.message });
    next(err);
  }
}

async function cancelBookingHandler(req, res, next) {
  try {
    const { bookingId } = req.params;
    const isAdmin = req.user.role === 'admin';
    const result = await cancelBooking({ bookingId: parseInt(bookingId, 10), userId: req.user.id, isAdmin });
    res.json({
      message: 'Booking cancelled',
      bookingStatus: result.booking.status,
      refundAmount: result.refundAmount,
      refundPercent: result.refundPercent
    });
  } catch (err) {
    next(err);
  }
}

async function getBooking(req, res, next) {
  try {
    const booking = await getBookingDetails(parseInt(req.params.bookingId, 10));
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    if (booking.user_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to view this booking' });
    }
    res.json(booking);
  } catch (err) {
    next(err);
  }
}

async function listMyBookings(req, res, next) {
  try {
    const bookings = await Booking.findAll({
      where: { user_id: req.user.id },
      include: [{ association: 'trip' }],
      order: [['createdAt', 'DESC']]
    });
    res.json(bookings);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  lockSeatsHandler, releaseSeatsHandler, confirmBookingHandler,
  cancelBookingHandler, getBooking, listMyBookings
};
