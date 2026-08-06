module.exports = (sequelize, DataTypes) => {
  const Bus = sequelize.define('Bus', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    bus_number: { type: DataTypes.STRING, allowNull: false, unique: true },
    operator_name: { type: DataTypes.STRING, allowNull: false },
    bus_type: { type: DataTypes.ENUM('seater', 'sleeper', 'semi_sleeper', 'ac_seater', 'ac_sleeper'), defaultValue: 'seater' },
    total_seats: { type: DataTypes.INTEGER, allowNull: false },
    // Layout blueprint used to generate Seat rows: decks, rows, columns, aisle position etc.
    // e.g. { decks: 1, rows: 10, cols: 4, aislePositions: [2] }
    seat_layout: { type: DataTypes.JSON, allowNull: false },
    amenities: { type: DataTypes.JSON, allowNull: true } // e.g. ["wifi","charging","blanket"]
  }, {
    tableName: 'buses'
  });

  return Bus;
};
