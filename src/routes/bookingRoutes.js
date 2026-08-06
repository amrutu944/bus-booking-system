const express = require('express');
const bookingController = require('../controllers/bookingController');
const authenticate = require('../middleware/authenticate');

const router = express.Router();

router.use(authenticate);

router.post('/lock-seats', bookingController.lockSeatsHandler);
router.post('/release-seats', bookingController.releaseSeatsHandler);
router.post('/confirm', bookingController.confirmBookingHandler);
router.get('/my', bookingController.listMyBookings);
router.get('/:bookingId', bookingController.getBooking);
router.post('/:bookingId/cancel', bookingController.cancelBookingHandler);

module.exports = router;
