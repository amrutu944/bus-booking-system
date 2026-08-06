module.exports = (sequelize, DataTypes) => {
  const Schedule = sequelize.define('Schedule', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    bus_id: { type: DataTypes.INTEGER, allowNull: false },
    route_id: { type: DataTypes.INTEGER, allowNull: false },
    departure_time: { type: DataTypes.TIME, allowNull: false }, // time-of-day
    arrival_time: { type: DataTypes.TIME, allowNull: false },
    // days this schedule runs, e.g. ["MON","TUE","WED","THU","FRI","SAT","SUN"]
    days_of_week: { type: DataTypes.JSON, allowNull: false },
    base_fare: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    is_active: { type: DataTypes.BOOLEAN, defaultValue: true }
  }, {
    tableName: 'schedules'
  });

  return Schedule;
};
