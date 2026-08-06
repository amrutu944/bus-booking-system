const { esClient, TRIPS_INDEX } = require('../config/elasticsearch');
const { Trip, Schedule, Route, Bus, TripSeat } = require('../models');
const { Op } = require('sequelize');

/** Indexes (or re-indexes) a single trip's current searchable state, including live seat availability. */
async function indexTripAvailability(tripId) {
  const trip = await Trip.findByPk(tripId, {
    include: [{ association: 'schedule', include: [{ association: 'route' }, { association: 'bus' }] }]
  });
  if (!trip) return;

  const availableSeats = await TripSeat.count({ where: { trip_id: tripId, status: 'available' } });

  await esClient.index({
    index: TRIPS_INDEX,
    id: String(trip.id),
    document: {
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
    }
  });
}

/** Full reindex - used by `npm run es:reindex` or after bulk data changes. */
async function reindexAllTrips() {
  const trips = await Trip.findAll({ where: { status: { [Op.ne]: 'cancelled' } } });
  let count = 0;
  for (const trip of trips) {
    await indexTripAvailability(trip.id);
    count++;
  }
  return count;
}

/**
 * Searches trips via Elasticsearch. On any ES error (offline, timeout, etc.)
 * throws so the caller can fall back to MySQL - search must degrade
 * gracefully rather than take the whole API down.
 */
async function searchTripsEs({ source, destination, date }) {
  const must = [];
  if (source) must.push({ match: { source } });
  if (destination) must.push({ match: { destination } });
  if (date) must.push({ term: { tripDate: date } });
  must.push({ range: { availableSeats: { gt: 0 } } });
  must.push({ term: { status: 'scheduled' } });

  const resp = await esClient.search({
    index: TRIPS_INDEX,
    query: { bool: { must } },
    size: 50,
    sort: [{ departureTime: 'asc' }]
  });

  return resp.hits.hits.map((h) => h._source);
}

module.exports = { indexTripAvailability, reindexAllTrips, searchTripsEs };
