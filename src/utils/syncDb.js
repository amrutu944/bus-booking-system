require('dotenv').config();
const { sequelize } = require('../models');

(async () => {
  try {
    const syncOptions = process.env.DB_DIALECT === 'sqlite' ? { force: true } : { alter: true };
    await sequelize.sync(syncOptions);
    console.log('Database schema synced successfully.');
    process.exit(0);
  } catch (err) {
    console.error('Sync failed:', err);
    process.exit(1);
  }
})();
