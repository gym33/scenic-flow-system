import mongoose from 'mongoose';
import { config } from './config.js';

let connected = false;

/** 连接 MongoDB（幂等） */
export async function connect() {
  if (connected) return mongoose.connection;
  mongoose.set('strictQuery', true);
  mongoose.set('autoIndex', false); // 索引统一由 ensureSchema 管理，避免与 schema unique 自动建索引冲突
  await mongoose.connect(config.mongoUri, {
    dbName: config.dbName,
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 8000,
    appName: 'scenic-flow-api',
  });
  connected = true;
  return mongoose.connection;
}

export function getDb() {
  return mongoose.connection.db;
}

export const COLL = {
  parks: 'parks',
  spots: 'spots',
  flows: 'realtime_flow',
  orders: 'ticket_orders',
  tourists: 'tourist',
  tags: 'tourist_tags',
  alerts: 'alerts',
};

/** 初始化集合与索引（幂等，仅在首次创建时应用校验与时序配置） */
export async function ensureSchema() {
  const db = getDb();
  const existing = new Set(
    (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name)
  );

  // 景区主数据：地理索引 + 唯一编码
  await db.collection(COLL.parks).createIndexes([
    { key: { code: 1 }, name: 'uk_park_code', unique: true },
    { key: { location: '2dsphere' }, name: 'idx_park_geo' },
  ]);

  // 景点主数据：文本搜索 + 地理索引
  await db.collection(COLL.spots).createIndexes([
    { key: { code: 1 }, name: 'uk_spot_code', unique: true },
    { key: { park: 1 }, name: 'idx_spot_park' },
    { key: { location: '2dsphere' }, name: 'idx_spot_geo' },
    { key: { name: 'text' }, name: 'idx_spot_text' },
  ]);

  // 客流分时：时序集合（首次创建时生效）
  if (!existing.has(COLL.flows)) {
    await db.createCollection(COLL.flows, {
      timeseries: {
        timeField: 'timestamp',
        metaField: 'spot',
        granularity: 'minutes',
      },
      expireAfterSeconds: 60 * 60 * 24 * 365,
    });
  }
  await db.collection(COLL.flows).createIndexes([
    { key: { spot: 1, timestamp: -1 }, name: 'idx_flow_spot_ts' },
  ]);

  // 订单
  await db.collection(COLL.orders).createIndexes([
    { key: { order_no: 1 }, name: 'uk_order_no', unique: true },
    { key: { created_at: -1 }, name: 'idx_order_time' },
    { key: { spot: 1 }, name: 'idx_order_spot' },
  ]);

  // 告警
  await db.collection(COLL.alerts).createIndexes([
    { key: { status: 1, created_at: -1 }, name: 'idx_alert_status_time' },
    { key: { park: 1, created_at: -1 }, name: 'idx_alert_park_time' },
  ]);

  return db;
}

export async function close() {
  if (connected) {
    await mongoose.disconnect();
    connected = false;
  }
}
