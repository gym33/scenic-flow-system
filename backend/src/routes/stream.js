import { Router } from 'express';
import { flowSimulator } from '../services/flowSimulator.js';

const router = Router();

/**
 * SSE 实时客流推送。
 * 前端用 new EventSource('/api/stream/flow') 订阅，
 * 后端 flowSimulator 每 N 秒生成新客流并广播，断线自动重连由浏览器处理。
 */
router.get('/flow', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // 关闭 Nginx 缓冲
  res.flushHeaders?.();

  // 先发一条连接确认
  res.write(`data: ${JSON.stringify({ type: 'connected', clients: flowSimulator.clientCount + 1, ts: Date.now() })}\n\n`);

  flowSimulator.addClient(res);

  const heartbeat = setInterval(() => {
    res.write(`: hb ${Date.now()}\n\n`);
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    flowSimulator.removeClient(res);
  });
});

export default router;
