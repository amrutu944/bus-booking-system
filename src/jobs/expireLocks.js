const cron = require('node-cron');
const { sweepExpiredLocks } = require('../services/lockService');

/** Runs every 30 seconds to release any seat locks whose TTL has passed. */
function startLockExpirySweeper() {
  cron.schedule('*/30 * * * * *', async () => {
    try {
      const count = await sweepExpiredLocks();
      if (count > 0) console.log(`[LockSweeper] Released ${count} expired seat lock(s)`);
    } catch (err) {
      console.error('[LockSweeper] Error sweeping expired locks:', err.message);
    }
  });
  console.log('[LockSweeper] Scheduled (every 30s)');
}

module.exports = startLockExpirySweeper;
