module.exports = (sequelize, DataTypes) => {
  const BookingSeat = sequelize.define('BookingSeat', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    booking_id: { type: DataTypes.INTEGER, allowNull: false },
    trip_seat_id: { type: DataTypes.INTEGER, allowNull: false },
    passenger_name: { type: DataTypes.STRING, allowNull: false },
    passenger_age: { type: DataTypes.INTEGER, allowNull: false },
    passenger_gender: { type: DataTypes.ENUM('male', 'female', 'other'), allowNull: false },
    fare: { type: DataTypes.DECIMAL(10, 2), allowNull: false }
  }, {
    tableName: 'booking_seats',
    indexes: [{ unique: true, fields: ['trip_seat_id'] }] // one active booking-seat row per trip seat
  });

  return BookingSeat;
};
