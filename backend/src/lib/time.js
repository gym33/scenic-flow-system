/**
 * 时区与日期工具。
 * 关键决策：前端传 'YYYY-MM-DD' 时，JS 的 new Date() 会按 UTC 解析，
 * 导致北京时间当天 08:00 之前的数据被归到前一天。这里统一按 Asia/Shanghai 处理。
 */

/** 把 'YYYY-MM-DD' 解析为当天 00:00:00（北京时间）的 Date 对象 */
export function parseStart(dateStr) {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0);
}

/** 把 'YYYY-MM-DD' 解析为当天 23:59:59（北京时间）的 Date 对象 */
export function parseEnd(dateStr) {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 23, 59, 59, 999);
}

/** 最近 N 天的起止（含今天，北京时间） */
export function lastNDays(n) {
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  const start = new Date();
  start.setDate(start.getDate() - (n - 1));
  start.setHours(0, 0, 0, 0);
  return { start, end };
}

/** 格式化为 'YYYY-MM-DD'（本地时区） */
export function fmtDate(d) {
  const dt = d instanceof Date ? d : new Date(d);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** 格式化为 'HH'（本地时区） */
export function fmtHour(d) {
  return String(new Date(d).getHours()).padStart(2, '0');
}
