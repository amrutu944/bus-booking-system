const express = require('express');
const searchController = require('../controllers/searchController');

const router = express.Router();

router.get('/trips', searchController.searchTrips);
router.get('/trips/:tripId/seat-map', searchController.getTripSeatMap);

module.exports = router;
