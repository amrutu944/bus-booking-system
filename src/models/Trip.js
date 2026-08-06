module.exports = (sequelize, DataTypes) => {
  const Trip = sequelize.define('Trip', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    schedule_id: { type: DataTypes.INTEGER, allowNull: false },
    trip_date: { type: DataTypes.DATEONLY, allowNull: false },
    departure_datetime: { type: DataTypes.DATE, allowNull: false },
    arrival_datetime: { type: DataTypes.DATE, allowNull: false },
    status: { type: DataTypes.ENUM('scheduled', 'in_transit', 'completed', 'cancelled'), defaultValue: 'scheduled' }
  }, {
    tableName: 'trips',
    indexes: [
      { unique: true, fields: ['schedule_id', 'trip_date'] },
      { fields: ['trip_date'] }
    ]
  });

  return Trip;
};
