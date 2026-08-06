module.exports = (sequelize, DataTypes) => {
  const Seat = sequelize.define('Seat', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    bus_id: { type: DataTypes.INTEGER, allowNull: false },
    seat_number: { type: DataTypes.STRING, allowNull: false }, // e.g. "U1", "L4"
    deck: { type: DataTypes.ENUM('lower', 'upper'), defaultValue: 'lower' },
    row: { type: DataTypes.INTEGER, allowNull: false },
    col: { type: DataTypes.INTEGER, allowNull: false },
    seat_type: { type: DataTypes.ENUM('seater', 'sleeper'), defaultValue: 'seater' },
    berth_type: { type: DataTypes.ENUM('window', 'aisle', 'middle', 'na'), defaultValue: 'na' }
  }, {
    tableName: 'seats',
    indexes: [{ unique: true, fields: ['bus_id', 'seat_number'] }]
  });

  return Seat;
};
