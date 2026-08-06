module.exports = (sequelize, DataTypes) => {
  const User = sequelize.define('User', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING, allowNull: false },
    email: { type: DataTypes.STRING, allowNull: false, unique: true, validate: { isEmail: true } },
    password_hash: { type: DataTypes.STRING, allowNull: true }, // null for pure social-login accounts
    phone: { type: DataTypes.STRING, allowNull: true },
    google_id: { type: DataTypes.STRING, allowNull: true, unique: true },
    facebook_id: { type: DataTypes.STRING, allowNull: true, unique: true },
    role: { type: DataTypes.ENUM('user', 'admin'), defaultValue: 'user' }
  }, {
    tableName: 'users'
  });

  return User;
};
