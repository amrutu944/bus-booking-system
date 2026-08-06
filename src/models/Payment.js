module.exports = (sequelize, DataTypes) => {
  const Payment = sequelize.define('Payment', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    booking_id: { type: DataTypes.INTEGER, allowNull: false },
    amount: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    status: {
      type: DataTypes.ENUM('initiated', 'success', 'failed', 'refund_pending', 'refunded'),
      defaultValue: 'initiated'
    },
    transaction_id: { type: DataTypes.STRING, allowNull: true, unique: true },
    refund_amount: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
    refunded_at: { type: DataTypes.DATE, allowNull: true }
  }, {
    tableName: 'payments'
  });

  return Payment;
};
