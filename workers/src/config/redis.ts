import Redis from 'ioredis';

export function createRedisConnection(): Redis {
  const redisUrl = process.env.REDIS_URL;

  if (!redisUrl) {
    throw new Error('REDIS_URL is not defined in environment variables');
  }

  const redis = new Redis(redisUrl, {
    maxRetriesPerRequest: null, // Required for BullMQ
    retryStrategy(times) {
      const delay = Math.min(times * 50, 2000);
      return delay;
    },
  });

  redis.on('connect', () => {
    console.log('✅ Redis connection established');
  });

  redis.on('error', (error) => {
    console.error('❌ Redis connection error:', error);
  });

  return redis;
}
