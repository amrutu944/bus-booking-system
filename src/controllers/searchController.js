const { Op } = require('sequelize');
const { Trip, Schedule, Route, Bus, TripSeat } = require('../models');
const { searchTripsEs } = require('../services/esService');

async function searchTrips(req, res, next) {
  try {
    const { source, destination, date } = req.query;
    if (!source || !destination || !date) {
      return res.status(400).json({ error: 'source, destination, and date query params are required' });
    }

    try {
      const results = await searchTripsEs({ source, destination, date });
      return res.json({ engine: 'elasticsearch', count: results.length, results });
    } catch (esErr) {
      console.warn('[Search] Elasticsearch unavailable, falling back to MySQL:', esErr.message);
      const results = await searchTripsMysql({ source, destination, date });
      return res.json({ engine: 'mysql-fallback', count: results.length, results });
    }
  } catch (err) {
    next(err);
  }
}

async function searchTripsMysql({ source, destination, date }) {
  const trips = await Trip.findAll({
    where: { trip_date: date, status: 'scheduled' },
    include: [
      {
        association: 'schedule',
        include: [
          { association: 'route', where: { source: { [Op.like]: `%${source}%` }, destination: { [Op.like]: `%${destination}%` } } },
          { association: 'bus' }
        ]
      }
    ]
  });

  const results = [];
  for (const trip of trips) {
    const availableSeats = await TripSeat.count({ where: { trip_id: trip.id, status: 'available' } });
    if (availableSeats === 0) continue;
    results.push({
      tripId: trip.id,
      source: trip.schedule.route.source,
      destination: trip.schedule.route.destination,
      tripDate: trip.trip_date,
      departureTime: trip.schedule.departure_time,
      arrivalTime: trip.schedule.arrival_time,
      operatorName: trip.schedule.bus.operator_name,
      busType: trip.schedule.bus.bus_type,
      baseFare: parseFloat(trip.schedule.base_fare),
      availableSeats,
      status: trip.status
    });
  }
  return results;
}

/** Full seat map for a trip - used by the client to render the seat picker */
async function getTripSeatMap(req, res, next) {
  try {
    const { tripId } = req.params;
    const trip = await Trip.findByPk(tripId, {
      include: [{ association: 'schedule', include: ['route', 'bus'] }]
    });
    if (!trip) return res.status(404).json({ error: 'Trip not found' });

    const tripSeats = await TripSeat.findAll({
      where: { trip_id: tripId },
      include: [{ association: 'seat' }],
      order: [[{ model: require('../models').Seat, as: 'seat' }, 'row', 'ASC'], [{ model: require('../models').Seat, as: 'seat' }, 'col', 'ASC']]
    });

    res.json({
      trip: {
        id: trip.id,
        date: trip.trip_date,
        departure: trip.departure_datetime,
        arrival: trip.arrival_datetime,
        route: `${trip.schedule.route.source} -> ${trip.schedule.route.destination}`,
        busType: trip.schedule.bus.bus_type
      },
      seatMap: tripSeats.map((ts) => ({
        tripSeatId: ts.id,
        seatId: ts.seat_id,
        seatNumber: ts.seat.seat_number,
        deck: ts.seat.deck,
        row: ts.seat.row,
        col: ts.seat.col,
        berthType: ts.seat.berth_type,
        status: ts.status,
        price: parseFloat(ts.price)
      }))
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { searchTrips, getTripSeatMap };
