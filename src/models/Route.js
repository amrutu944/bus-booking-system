module.exports = (sequelize, DataTypes) => {
  const Route = sequelize.define('Route', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    source: { type: DataTypes.STRING, allowNull: false },
    destination: { type: DataTypes.STRING, allowNull: false },
    distance_km: { type: DataTypes.FLOAT, allowNull: true },
    is_active: { type: DataTypes.BOOLEAN, defaultValue: true }
  }, {
    tableName: 'routes'
  });

  return Route;
};
