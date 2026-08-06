module.exports = (sequelize, DataTypes) => {
  // Append-only audit trail. Rows are never updated or deleted from the
  // application layer - enforced by convention here, and should additionally
  // be enforced via DB user grants (REVOKE UPDATE, DELETE) in production.
  const AuditLog = sequelize.define('AuditLog', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    user_id: { type: DataTypes.INTEGER, allowNull: true }, // null for system/unauthenticated actions
    action: { type: DataTypes.STRING, allowNull: false }, // e.g. "CREATE", "UPDATE", "DELETE", "BOOK", "CANCEL"
    entity_type: { type: DataTypes.STRING, allowNull: false }, // e.g. "Bus", "Booking", "TripSeat"
    entity_id: { type: DataTypes.STRING, allowNull: true },
    old_value: { type: DataTypes.JSON, allowNull: true },
    new_value: { type: DataTypes.JSON, allowNull: true },
    ip_address: { type: DataTypes.STRING, allowNull: true },
    method: { type: DataTypes.STRING, allowNull: true },
    path: { type: DataTypes.STRING, allowNull: true },
    status_code: { type: DataTypes.INTEGER, allowNull: true }
  }, {
    tableName: 'audit_logs',
    updatedAt: false, // append-only: no updated_at needed
    indexes: [
      { fields: ['entity_type', 'entity_id'] },
      { fields: ['user_id'] },
      { fields: ['created_at'] }
    ]
  });

  return AuditLog;
};
