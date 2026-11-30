/** 统一错误响应：{ code, message }，生产环境不返回堆栈 */
export function errorHandler(err, req, res, _next) {
  const status = err.status || 500;
  const body = { code: status, message: err.message || '服务器内部错误' };
  if (process.env.NODE_ENV !== 'production') {
    body.stack = err.stack;
  }
  if (status >= 500) {
    console.error('[ERROR]', err);
  }
  res.status(status).json(body);
}

/** 404 统一处理 */
export function notFound(req, res) {
  res.status(404).json({ code: 404, message: `接口不存在: ${req.method} ${req.path}` });
}

/** 包装 async 路由，错误自动交给 errorHandler */
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
