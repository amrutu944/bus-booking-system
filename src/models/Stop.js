module.exports = (sequelize, DataTypes) => {
  const Stop = sequelize.define('Stop', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    route_id: { type: DataTypes.INTEGER, allowNull: false },
    name: { type: DataTypes.STRING, allowNull: false },
    // 0-based order along the route. Kept sparse (multiples of 10) so
    // intermediate stops can be inserted without renumbering everything.
    sequence_order: { type: DataTypes.INTEGER, allowNull: false },
    // minutes offset from the trip's departure time, used to compute ETA at this stop
    arrival_offset_min: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    is_intermediate: { type: DataTypes.BOOLEAN, defaultValue: false }
  }, {
    tableName: 'stops',
    indexes: [{ fields: ['route_id', 'sequence_order'] }]
  });

  return Stop;
};
