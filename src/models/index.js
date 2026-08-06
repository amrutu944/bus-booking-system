const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const User = require('./User')(sequelize, DataTypes);
const Route = require('./Route')(sequelize, DataTypes);
const Stop = require('./Stop')(sequelize, DataTypes);
const Bus = require('./Bus')(sequelize, DataTypes);
const Seat = require('./Seat')(sequelize, DataTypes);
const Schedule = require('./Schedule')(sequelize, DataTypes);
const Trip = require('./Trip')(sequelize, DataTypes);
const TripSeat = require('./TripSeat')(sequelize, DataTypes);
const Booking = require('./Booking')(sequelize, DataTypes);
const BookingSeat = require('./BookingSeat')(sequelize, DataTypes);
const Payment = require('./Payment')(sequelize, DataTypes);
const AuditLog = require('./AuditLog')(sequelize, DataTypes);

/* ---------------------------- Associations ---------------------------- */

Route.hasMany(Stop, { foreignKey: 'route_id', as: 'stops' });
Stop.belongsTo(Route, { foreignKey: 'route_id' });

Bus.hasMany(Seat, { foreignKey: 'bus_id', as: 'seats' });
Seat.belongsTo(Bus, { foreignKey: 'bus_id' });

Bus.hasMany(Schedule, { foreignKey: 'bus_id' });
Schedule.belongsTo(Bus, { foreignKey: 'bus_id', as: 'bus' });

Route.hasMany(Schedule, { foreignKey: 'route_id' });
Schedule.belongsTo(Route, { foreignKey: 'route_id', as: 'route' });

Schedule.hasMany(Trip, { foreignKey: 'schedule_id' });
Trip.belongsTo(Schedule, { foreignKey: 'schedule_id', as: 'schedule' });

Trip.hasMany(TripSeat, { foreignKey: 'trip_id', as: 'tripSeats' });
TripSeat.belongsTo(Trip, { foreignKey: 'trip_id' });

Seat.hasMany(TripSeat, { foreignKey: 'seat_id' });
TripSeat.belongsTo(Seat, { foreignKey: 'seat_id', as: 'seat' });

User.hasMany(Booking, { foreignKey: 'user_id' });
Booking.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

Trip.hasMany(Booking, { foreignKey: 'trip_id' });
Booking.belongsTo(Trip, { foreignKey: 'trip_id', as: 'trip' });

Stop.hasMany(Booking, { foreignKey: 'boarding_stop_id', as: 'boardingBookings' });
Stop.hasMany(Booking, { foreignKey: 'dropping_stop_id', as: 'droppingBookings' });
Booking.belongsTo(Stop, { foreignKey: 'boarding_stop_id', as: 'boardingStop' });
Booking.belongsTo(Stop, { foreignKey: 'dropping_stop_id', as: 'droppingStop' });

Booking.hasMany(BookingSeat, { foreignKey: 'booking_id', as: 'bookingSeats' });
BookingSeat.belongsTo(Booking, { foreignKey: 'booking_id' });

TripSeat.hasOne(BookingSeat, { foreignKey: 'trip_seat_id', as: 'bookingSeat' });
BookingSeat.belongsTo(TripSeat, { foreignKey: 'trip_seat_id', as: 'tripSeat' });

Booking.hasMany(Payment, { foreignKey: 'booking_id', as: 'payments' });
Payment.belongsTo(Booking, { foreignKey: 'booking_id' });

User.hasMany(AuditLog, { foreignKey: 'user_id' });
AuditLog.belongsTo(User, { foreignKey: 'user_id' });

/* ---------------------------- Audit hooks ------------------------------ *
 * Automatically records CREATE/UPDATE/DELETE on key business entities.
 * This runs *in addition* to the request-level audit middleware, so we
 * get both "what HTTP action happened" and "what data actually changed"
 * even for changes triggered indirectly (e.g. inside a transaction).
 * ------------------------------------------------------------------------ */
const AUDITED_MODELS = [Bus, Route, Stop, Schedule, Trip, Booking, Payment, TripSeat];

function attachAuditHooks(model) {
  const entityType = model.name;

  model.addHook('afterCreate', async (instance, options) => {
    await AuditLog.create({
      user_id: options.auditUserId || null,
      action: 'CREATE',
      entity_type: entityType,
      entity_id: String(instance.id),
      old_value: null,
      new_value: instance.toJSON()
    }).catch((e) => console.error('[Audit] afterCreate failed', e.message));
  });

  model.addHook('afterUpdate', async (instance, options) => {
    const changed = instance._previousDataValues;
    await AuditLog.create({
      user_id: options.auditUserId || null,
      action: 'UPDATE',
      entity_type: entityType,
      entity_id: String(instance.id),
      old_value: changed,
      new_value: instance.toJSON()
    }).catch((e) => console.error('[Audit] afterUpdate failed', e.message));
  });

  model.addHook('afterDestroy', async (instance, options) => {
    await AuditLog.create({
      user_id: options.auditUserId || null,
      action: 'DELETE',
      entity_type: entityType,
      entity_id: String(instance.id),
      old_value: instance.toJSON(),
      new_value: null
    }).catch((e) => console.error('[Audit] afterDestroy failed', e.message));
  });
}

AUDITED_MODELS.forEach(attachAuditHooks);

module.exports = {
  sequelize,
  User,
  Route,
  Stop,
  Bus,
  Seat,
  Schedule,
  Trip,
  TripSeat,
  Booking,
  BookingSeat,
  Payment,
  AuditLog
};
