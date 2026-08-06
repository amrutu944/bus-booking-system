const { Client } = require('@elastic/elasticsearch');
require('dotenv').config();

const esClient = new Client({
  node: process.env.ELASTICSEARCH_NODE || 'http://127.0.0.1:9200',
  requestTimeout: 1000,
  maxRetries: 0
});

const TRIPS_INDEX = process.env.ELASTICSEARCH_TRIPS_INDEX || 'trips';

// Elasticsearch is treated as a best-effort search accelerator, not the
// system of record. Any failure here must never break the booking flow -
// callers should catch/log and continue, falling back to MySQL search.
async function ensureTripsIndex() {
  try {
    const exists = await esClient.indices.exists({ index: TRIPS_INDEX });
    if (!exists) {
      await esClient.indices.create({
        index: TRIPS_INDEX,
        mappings: {
          properties: {
            tripId: { type: 'keyword' },
            source: { type: 'text', fields: { keyword: { type: 'keyword' } } },
            destination: { type: 'text', fields: { keyword: { type: 'keyword' } } },
            tripDate: { type: 'date' },
            departureTime: { type: 'keyword' },
            arrivalTime: { type: 'keyword' },
            operatorName: { type: 'text' },
            busType: { type: 'keyword' },
            baseFare: { type: 'float' },
            availableSeats: { type: 'integer' },
            status: { type: 'keyword' }
          }
        }
      });
      console.log(`[Elasticsearch] Created index "${TRIPS_INDEX}"`);
    }
  } catch (err) {
    console.warn('[Elasticsearch] Could not ensure index (ES may be offline):', err.message);
  }
}

module.exports = { esClient, TRIPS_INDEX, ensureTripsIndex };
