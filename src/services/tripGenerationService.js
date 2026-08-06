const { sequelize, Schedule, Bus, Seat, Trip, TripSeat } = require('../models');

const DAY_CODES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

/**
 * Materializes Trip + TripSeat rows for a schedule across a date range,
 * skipping dates not in the schedule's days_of_week and dates that already
 * have a trip (idempotent - safe to re-run).
 */
async function generateTripsForSchedule(scheduleId, startDate, endDate) {
  const schedule = await Schedule.findByPk(scheduleId, { include: [{ association: 'bus' }] });
  if (!schedule) throw Object.assign(new Error('Schedule not found'), { statusCode: 404 });

  const seats = await Seat.findAll({ where: { bus_id: schedule.bus_id } });
  if (seats.length === 0) {
    throw Object.assign(new Error('Bus has no seats generated yet'), { statusCode: 400 });
  }

  const created = [];
  const cursor = new Date(startDate);
  const end = new Date(endDate);

  while (cursor <= end) {
    const dayCode = DAY_CODES[cursor.getDay()];
    if (schedule.days_of_week.includes(dayCode)) {
      const dateStr = cursor.toISOString().slice(0, 10);

      const existing = await Trip.findOne({ where: { schedule_id: scheduleId, trip_date: dateStr } });
      if (!existing) {
        const trip = await sequelize.transaction(async (t) => {
          const departureDatetime = combineDateAndTime(dateStr, schedule.departure_time);
          const arrivalDatetime = combineDateAndTime(dateStr, schedule.arrival_time, departureDatetime);

          const trip = await Trip.create({
            schedule_id: scheduleId,
            trip_date: dateStr,
            departure_datetime: departureDatetime,
            arrival_datetime: arrivalDatetime,
            status: 'scheduled'
          }, { transaction: t });

          await TripSeat.bulkCreate(
            seats.map((seat) => ({
              trip_id: trip.id,
              seat_id: seat.id,
              status: 'available',
              price: schedule.base_fare
            })),
            { transaction: t }
          );

          return trip;
        });
        created.push(trip);
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return created;
}

function combineDateAndTime(dateStr, timeStr, afterDate = null) {
  const dt = new Date(`${dateStr}T${timeStr}`);
  // handle overnight arrival (arrival time earlier than departure => next day)
  if (afterDate && dt < afterDate) {
    dt.setDate(dt.getDate() + 1);
  }
  return dt;
}

module.exports = { generateTripsForSchedule };
