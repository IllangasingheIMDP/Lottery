import { createHash } from 'node:crypto';
import { createClient } from 'redis';

let client;
let connecting;
let retryAfter = 0;
let prefix;

async function getClient() {
  const { REDIS_URL, REDIS_HOST, REDIS_PORT, REDIS_USERNAME, REDIS_PASSWORD } = process.env;
  if (!REDIS_URL && !REDIS_HOST) return null;
  if (client?.isReady) return client;
  if (connecting) return connecting;
  if (Date.now() < retryAfter) return null;

  const endpoint = new URL(process.env.DATABASE_URL);
  const database = `${endpoint.host}/${endpoint.username}${endpoint.pathname}`;
  prefix ??= 'lottery:pg:' + createHash('sha256').update(database).digest('hex').slice(0, 16) + ':';
  client = createClient({
    ...(REDIS_URL
      ? { url: REDIS_URL, socket: { connectTimeout: 1500, reconnectStrategy: false } }
      : {
          username: REDIS_USERNAME,
          password: REDIS_PASSWORD,
          socket: {
            host: REDIS_HOST,
            port: Number(REDIS_PORT || 6379),
            connectTimeout: 1500,
            reconnectStrategy: false,
          },
        }),
    disableOfflineQueue: true,
  });
  client.on('error', (error) => console.warn('Redis cache unavailable', error.code ?? error.name));
  connecting = client.connect()
    .then(() => client)
    .catch(() => {
      retryAfter = Date.now() + 30000;
      return null;
    })
    .finally(() => { connecting = undefined; });
  return connecting;
}

async function withCache(operation) {
  try {
    const connection = await getClient();
    return connection ? await operation(connection) : null;
  } catch {
    return null;
  }
}

const redis = {
  get: (key) => withCache((connection) => connection.get(prefix + key)),
  set: (key, value, options) => withCache((connection) => connection.set(prefix + key, value, options)),
  del: (keys) => withCache((connection) => connection.del([keys].flat().map((key) => prefix + key))),
};

export default redis;
