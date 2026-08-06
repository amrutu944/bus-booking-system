const express = require('express');
const adminController = require('../controllers/adminController');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');

const router = express.Router();

router.use(authenticate, authorize('admin'));

// Routes & stops
router.post('/routes', adminController.createRoute);
router.get('/routes', adminController.listRoutes);
router.post('/routes/:routeId/stops', adminController.addStop); // dynamic intermediate stop

// Buses
router.post('/buses', adminController.createBus);
router.get('/buses', adminController.listBuses);

// Schedules & trips
router.post('/schedules', adminController.createSchedule);
router.get('/schedules', adminController.listSchedules);
router.post('/schedules/:scheduleId/generate-trips', adminController.generateTrips);
router.patch('/trips/:tripId/cancel', adminController.cancelTrip);

module.exports = router;
