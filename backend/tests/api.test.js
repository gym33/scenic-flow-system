import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../src/config.js';
import { connect, ensureSchema, close, getDb } from '../src/db.js';
import { createApp } from '../src/app.js';

const BASE = `http://127.0.0.1:${config.port}`;
let server;
let hasData = false;

async function get(path) {
  const res = await fetch(`${BASE}${path}`);
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body };
}

before(async () => {
  await connect();
  await ensureSchema();
  const db = getDb();
  // 只在已有数据时跑业务断言，避免空库误报
  hasData = (await db.collection('realtime_flow').countDocuments()) > 0;
  if (!hasData) console.log('⚠️  库为空，业务断言将跳过（先 npm run seed）');
  server = createApp().listen(config.port);
});

after(async () => {
  server?.close();
  await close();
});

describe('健康检查', () => {
  test('GET /api/health 返回 200 与 counts', async () => {
    const { status, body } = await get('/api/health');
    assert.equal(status, 200);
    assert.equal(body.code, 200);
    assert.equal(body.data.ping, true);
    assert.ok(body.data.counts);
    assert.ok(body.data.mongoVersion);
  });
});

describe('目录接口', () => {
  test('GET /api/parks 返回数组', async () => {
    if (!hasData) return;
    const { status, body } = await get('/api/parks');
    assert.equal(status, 200);
    assert.ok(Array.isArray(body.data));
    assert.ok(body.data.length > 0);
  });

  test('GET /api/spots/search 空关键字正常返回', async () => {
    if (!hasData) return;
    const { status, body } = await get('/api/spots/search');
    assert.equal(status, 200);
    assert.ok(Array.isArray(body.data));
  });

  test('GET /api/spots/search 关键字命中', async () => {
    if (!hasData) return;
    const { body } = await get('/api/spots/search?name=' + encodeURIComponent('故宫'));
    assert.ok(Array.isArray(body.data));
  });
});

describe('客流接口', () => {
  test('GET /api/flow/near-points 返回 200', async () => {
    if (!hasData) return;
    const { status, body } = await get('/api/flow/near-points?lng=116.3972&lat=39.9173&max=50000');
    assert.equal(status, 200);
    assert.ok(Array.isArray(body.data));
  });

  test('GET /api/flow/realtime 返回 200', async () => {
    if (!hasData) return;
    const { status, body } = await get('/api/flow/realtime');
    assert.equal(status, 200);
  });
});

describe('分析接口', () => {
  test('GET /api/analytics/overview 返回 KPI', async () => {
    if (!hasData) return;
    const { status, body } = await get('/api/analytics/overview?days=7');
    assert.equal(status, 200);
    assert.ok(body.data.totalFlow >= 0);
    assert.ok(Array.isArray(body.data.channels));
    assert.ok(Array.isArray(body.data.capacityTop));
  });

  test('GET /api/analytics/trend 返回数组', async () => {
    if (!hasData) return;
    const { status, body } = await get('/api/analytics/trend?days=7');
    assert.equal(status, 200);
    assert.ok(Array.isArray(body.data));
  });
});

describe('订单接口', () => {
  test('GET /api/orders/sales 返回数组', async () => {
    if (!hasData) return;
    const { status, body } = await get('/api/orders/sales?days=7');
    assert.equal(status, 200);
    assert.ok(Array.isArray(body.data));
  });
});

describe('告警接口', () => {
  test('GET /api/alerts 返回数组', async () => {
    if (!hasData) return;
    const { status, body } = await get('/api/alerts');
    assert.equal(status, 200);
    assert.ok(Array.isArray(body.data));
  });
});

describe('SSE', () => {
  test('GET /api/stream/flow 返回 event-stream', async () => {
    const res = await fetch(`${BASE}/api/stream/flow`);
    assert.equal(res.headers.get('content-type').includes('text/event-stream'), true);
    res.body?.cancel();
  });
});
