const { sequelize, Route, Stop, Bus, Schedule, Trip, TripSeat } = require('../models');
const { generateSeatsForBus } = require('../services/seatLayoutService');
const { generateTripsForSchedule } = require('../services/tripGenerationService');
const { addIntermediateStop } = require('../services/stopService');

/* --------------------------------- Routes -------------------------------- */

async function createRoute(req, res, next) {
  try {
    const { source, destination, distance_km, stops } = req.body;
    const route = await sequelize.transaction(async (t) => {
      const route = await Route.create({ source, destination, distance_km }, { transaction: t, auditUserId: req.user.id });

      if (Array.isArray(stops) && stops.length > 0) {
        await Stop.bulkCreate(
          stops.map((s, idx) => ({
            route_id: route.id,
            name: s.name,
            sequence_order: (idx + 1) * 10,
            arrival_offset_min: s.arrival_offset_min || 0,
            is_intermediate: false
          })),
          { transaction: t }
        );
      }
      return route;
    });

    const full = await Route.findByPk(route.id, { include: [{ association: 'stops' }] });
    res.status(201).json(full);
  } catch (err) {
    next(err);
  }
}

async function listRoutes(req, res, next) {
  try {
    const routes = await Route.findAll({ include: [{ association: 'stops' }], order: [['id', 'ASC']] });
    res.json(routes);
  } catch (err) {
    next(err);
  }
}

/** Dynamically insert an intermediate stop into an existing route */
async function addStop(req, res, next) {
  try {
    const { routeId } = req.params;
    const { name, afterStopId, arrival_offset_min } = req.body;
    const stop = await addIntermediateStop({
      routeId: parseInt(routeId, 10),
      name,
      afterStopId: parseInt(afterStopId, 10),
      arrivalOffsetMin: arrival_offset_min || 0
    });
    res.status(201).json(stop);
  } catch (err) {
    next(err);
  }
}

/* ---------------------------------- Buses --------------------------------- */

async function createBus(req, res, next) {
  try {
    const { bus_number, operator_name, bus_type, seat_layout, amenities } = req.body;

    const totalSeats = computeSeatCount(seat_layout);

    const bus = await sequelize.transaction(async (t) => {
      const bus = await Bus.create({
        bus_number, operator_name, bus_type, seat_layout, amenities, total_seats: totalSeats
      }, { transaction: t, auditUserId: req.user.id });

      await generateSeatsForBus(bus, t);
      return bus;
    });

    const full = await Bus.findByPk(bus.id, { include: [{ association: 'seats' }] });
    res.status(201).json(full);
  } catch (err) {
    next(err);
  }
}

function computeSeatCount(layout) {
  const decks = layout.decks || 1;
  const seatsPerRow = layout.cols - (layout.aisleAfterCol ? 1 : 0);
  return decks * layout.rows * seatsPerRow;
}

async function listBuses(req, res, next) {
  try {
    const buses = await Bus.findAll({ order: [['id', 'ASC']] });
    res.json(buses);
  } catch (err) {
    next(err);
  }
}

/* -------------------------------- Schedules -------------------------------- */

async function createSchedule(req, res, next) {
  try {
    const { bus_id, route_id, departure_time, arrival_time, days_of_week, base_fare } = req.body;
    const schedule = await Schedule.create(
      { bus_id, route_id, departure_time, arrival_time, days_of_week, base_fare },
      { auditUserId: req.user.id }
    );
    res.status(201).json(schedule);
  } catch (err) {
    next(err);
  }
}

async function listSchedules(req, res, next) {
  try {
    const schedules = await Schedule.findAll({
      include: [{ association: 'bus' }, { association: 'route' }],
      order: [['id', 'ASC']]
    });
    res.json(schedules);
  } catch (err) {
    next(err);
  }
}

/** Materialize bookable Trip + TripSeat rows for a schedule over a date range */
async function generateTrips(req, res, next) {
  try {
    const { scheduleId } = req.params;
    const { start_date, end_date } = req.body;
    const trips = await generateTripsForSchedule(parseInt(scheduleId, 10), start_date, end_date);
    res.status(201).json({ createdCount: trips.length, trips });
  } catch (err) {
    next(err);
  }
}

async function cancelTrip(req, res, next) {
  try {
    const { tripId } = req.params;
    const trip = await Trip.findByPk(tripId);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });

    trip.status = 'cancelled';
    await trip.save({ auditUserId: req.user.id });
    res.json(trip);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createRoute, listRoutes, addStop,
  createBus, listBuses,
  createSchedule, listSchedules, generateTrips, cancelTrip
};
