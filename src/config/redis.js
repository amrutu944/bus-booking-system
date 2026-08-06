const { createClient } = require('redis');
require('dotenv').config();

const store = new Map();
const inMemoryClient = {
  async set(key, val, options = {}) {
    if (options.NX && store.has(key)) return null;
    store.set(key, val);
    if (options.EX) {
      setTimeout(() => store.delete(key), options.EX * 1000);
    }
    return 'OK';
  },
  async del(key) {
    store.delete(key);
    return 1;
  },
  async get(key) {
    return store.get(key) || null;
  }
};

const redisClient = createClient({
  url: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  socket: {
    connectTimeout: 1000,
    reconnectStrategy: false
  }
});

let useMemoryFallback = false;
redisClient.on('error', (err) => {
  if (!useMemoryFallback) {
    console.warn('[Redis] Connection issue, falling back to in-memory lock store.');
    useMemoryFallback = true;
  }
});
redisClient.on('connect', () => console.log('[Redis] Connected'));

let connected = false;
async function getRedisClient() {
  if (useMemoryFallback) return inMemoryClient;
  if (!connected) {
    try {
      await redisClient.connect();
      connected = true;
    } catch (e) {
      console.warn('[Redis] Could not connect to Redis server, using in-memory store.');
      useMemoryFallback = true;
      return inMemoryClient;
    }
  }
  return redisClient;
}

module.exports = { redisClient, getRedisClient };
