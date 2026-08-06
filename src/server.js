require('dotenv').config();
const app = require('./app');
const { sequelize } = require('./models');
const { getRedisClient } = require('./config/redis');
const { ensureTripsIndex } = require('./config/elasticsearch');
const startLockExpirySweeper = require('./jobs/expireLocks');

const PORT = process.env.PORT || 5000;

async function start() {
  try {
    await sequelize.authenticate();
    const dialectName = sequelize.options.dialect === 'sqlite' ? 'SQLite' : 'MySQL';
    console.log(`[${dialectName}] Connected`);

    // In dev, sync schema directly. In prod, use proper migrations instead.
    if (process.env.NODE_ENV !== 'production') {
      const syncOptions = process.env.DB_DIALECT === 'sqlite' ? {} : { alter: true };
      await sequelize.sync(syncOptions);
      console.log('[MySQL/SQLite] Schema synced');
    }

    await getRedisClient();
    ensureTripsIndex().catch((err) => console.warn('[Elasticsearch] ensureTripsIndex error:', err.message));

    startLockExpirySweeper();

    app.listen(PORT, () => console.log(`[Server] Bus Booking API listening on port ${PORT}`));
  } catch (err) {
    console.error('[Startup] Failed to start server:', err);
    process.exit(1);
  }
}

start();
