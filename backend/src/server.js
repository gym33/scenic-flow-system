import { config } from './config.js';
import { connect, ensureSchema, getDb } from './db.js';
import { createApp } from './app.js';
import { flowSimulator } from './services/flowSimulator.js';

async function bootstrap() {
  await connect();
  await ensureSchema();
  const db = getDb();
  const info = await db.admin().command({ buildInfo: 1 });
  console.log(`[DB] 已连接 ${config.mongoUri}，库 ${config.dbName}，MongoDB v${info.version}`);

  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`[API] 服务已启动: http://127.0.0.1:${config.port}`);
  });

  // SSE 长连接不能被 Node 默认的 requestTimeout(5min) 掐断
  server.requestTimeout = 0;
  server.headersTimeout = 0;
  server.keepAliveTimeout = 120000;

  // 启动实时客流模拟器（SSE 推送数据源）
  await flowSimulator.start(config.flowSimInterval);

  const shutdown = async (sig) => {
    console.log(`\n[${sig}] 正在关闭...`);
    flowSimulator.stop();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[启动失败]', err);
  process.exit(1);
});
