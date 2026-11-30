import express from 'express';
import cors from 'cors';
import compression from 'compression';
import path from 'node:path';
import fs from 'node:fs';
import { config } from './config.js';
import { errorHandler, notFound } from './middleware/error.js';
import healthRouter from './routes/health.js';
import catalogRouter from './routes/catalog.js';
import flowRouter from './routes/flow.js';
import ordersRouter from './routes/orders.js';
import analyticsRouter from './routes/analytics.js';
import alertsRouter from './routes/alerts.js';
import streamRouter from './routes/stream.js';

export function createApp() {
  const app = express();
  app.use(cors());
  // SSE 流响应不压缩，避免缓冲导致浏览器误报连接中断
  app.use(compression({ filter: (req, res) => !res.getHeader('Content-Type')?.includes('text/event-stream') }));
  app.use(express.json({ limit: '2mb' }));

  // API 路由
  app.use('/api/health', healthRouter);
  app.use('/api', catalogRouter);
  app.use('/api/flow', flowRouter);
  app.use('/api/orders', ordersRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/alerts', alertsRouter);
  app.use('/api/stream', streamRouter);

  // 生产模式：托管前端构建产物 + SPA history 回退
  if (config.staticDir) {
    const dist = path.resolve(config.projectRoot, config.staticDir);
    if (fs.existsSync(dist)) {
      app.use(express.static(dist));
      app.get(/^\/(?!api).*/, (req, res, next) => {
        res.sendFile(path.join(dist, 'index.html'), (err) => {
          if (err) next();
        });
      });
    }
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
