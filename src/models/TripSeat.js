module.exports = (sequelize, DataTypes) => {
  // One row per (trip, seat). This is the single source of truth for seat
  // availability. Status transitions: available -> locked -> booked
  //                                    locked -> available (on expiry/release)
  //                                    booked -> available (on cancellation)
  const TripSeat = sequelize.define('TripSeat', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    trip_id: { type: DataTypes.INTEGER, allowNull: false },
    seat_id: { type: DataTypes.INTEGER, allowNull: false },
    status: { type: DataTypes.ENUM('available', 'locked', 'booked'), defaultValue: 'available' },
    locked_by_user_id: { type: DataTypes.INTEGER, allowNull: true },
    lock_expires_at: { type: DataTypes.DATE, allowNull: true },
    price: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    // optimistic-lock version column as a second line of defense alongside
    // row-level locking (SELECT ... FOR UPDATE) at confirmation time
    version: { type: DataTypes.INTEGER, defaultValue: 0 }
  }, {
    tableName: 'trip_seats',
    indexes: [
      { unique: true, fields: ['trip_id', 'seat_id'] },
      { fields: ['trip_id', 'status'] }
    ]
  });

  return TripSeat;
};
