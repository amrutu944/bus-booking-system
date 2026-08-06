require('dotenv').config();
const { ensureTripsIndex } = require('../config/elasticsearch');
const { reindexAllTrips } = require('../services/esService');

(async () => {
  try {
    await ensureTripsIndex();
    const count = await reindexAllTrips();
    console.log(`Reindexed ${count} trip(s) into Elasticsearch.`);
    process.exit(0);
  } catch (err) {
    console.error('Reindex failed:', err);
    process.exit(1);
  }
})();
