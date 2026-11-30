import { RealtimeFlow, Spot, Alert, Types } from '../models/index.js';

/**
 * 实时客流模拟器：
 * - 定时为随机景点生成一条客流记录写入时序集合
 * - 通过 SSE 推送给所有连接的前端
 * - 承载率超阈值时自动生成告警
 *
 * 这是项目的"个人亮点"模块：演示时序写入 + SSE 推送 + 阈值告警的贯通链路。
 */
class FlowSimulator {
  constructor() {
    this.clients = new Set();
    this.timer = null;
    this.spotCache = [];
    this.lastAlertAt = new Map(); // spotId -> 上次告警时间，避免刷屏
  }

  /** 注册一个 SSE 客户端 */
  addClient(res) {
    this.clients.add(res);
    // 连接数变化也推送一次，让前端知道在线状态
    this.broadcast({ type: 'meta', clients: this.clients.size, ts: Date.now() });
  }

  removeClient(res) {
    this.clients.delete(res);
    this.broadcast({ type: 'meta', clients: this.clients.size, ts: Date.now() });
  }

  get clientCount() {
    return this.clients.size;
  }

  /** 向所有客户端推送一条事件 */
  broadcast(payload) {
    const data = `data: ${JSON.stringify(payload)}\n\n`;
    for (const res of this.clients) {
      try {
        res.write(data);
      } catch {
        this.clients.delete(res);
      }
    }
  }

  /** 启动模拟器 */
  async start(intervalMs) {
    if (this.timer) return;
    await this.refreshSpots();
    if (intervalMs <= 0 || this.spotCache.length === 0) {
      console.log('[FlowSimulator] 已跳过（间隔=0 或无景点数据）');
      return;
    }
    this.timer = setInterval(() => this.tick().catch((e) => console.error('[FlowSimulator]', e)), intervalMs);
    console.log(`[FlowSimulator] 已启动，每 ${intervalMs}ms 推送客流（${this.spotCache.length} 个景点）`);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async refreshSpots() {
    this.spotCache = await Spot.find({ status: 'open' })
      .select('code name park location capacity.instant')
      .populate('park', 'name code')
      .lean();
  }

  /** 单次生成：随机 1~3 个景点各产生一条客流 */
  async tick() {
    if (this.spotCache.length === 0) await this.refreshSpots();
    if (this.spotCache.length === 0) return;

    const n = 1 + Math.floor(Math.random() * 3);
    const picks = [...this.spotCache].sort(() => Math.random() - 0.5).slice(0, n);
    const now = new Date();
    const channels = ['现场', 'OTA', '团队', '年卡'];
    const provinces = ['北京', '上海', '广东', '江苏', '浙江', '四川', '湖北', '山东', '河南', '陕西'];

    for (const spot of picks) {
      const cap = spot.capacity?.instant || 500;
      // 基础客流随小时段波动（模拟早晚高峰）
      const hour = now.getHours();
      const factor = hour >= 9 && hour <= 11 ? 1.4 : hour >= 14 && hour <= 16 ? 1.2 : 0.8;
      const count = Math.max(1, Math.round((cap * 0.05 + Math.random() * cap * 0.15) * factor));
      const ratio = count / cap;
      const status = ratio >= 0.9 ? 'full' : ratio >= 0.7 ? 'crowded' : 'normal';

      const doc = await RealtimeFlow.create({
        timestamp: now,
        spot: spot._id,
        park: spot.park?._id,
        count,
        max_capacity: cap,
        status,
        channel: channels[Math.floor(Math.random() * channels.length)],
        origin_province: provinces[Math.floor(Math.random() * provinces.length)],
      });

      // 推送给前端
      this.broadcast({
        type: 'flow',
        spot: { _id: spot._id, name: spot.name, parkName: spot.park?.name || '' },
        count,
        max_capacity: cap,
        ratio: Math.round(ratio * 100) / 100,
        status,
        timestamp: doc.timestamp,
        id: doc._id?.toString?.() || null,
      });

      // 阈值告警（同一景点 60 秒内只报一次）
      if (status !== 'normal') {
        const last = this.lastAlertAt.get(spot._id.toString()) || 0;
        if (now.getTime() - last > 60_000) {
          this.lastAlertAt.set(spot._id.toString(), now.getTime());
          await Alert.create({
            park: spot.park?._id,
            spot: spot._id,
            park_name: spot.park?.name || '',
            spot_name: spot.name,
            level: status === 'full' ? 'critical' : 'warning',
            rule: `承载率 ${(ratio * 100).toFixed(0)}%`,
            message: `${spot.name} 当前在园 ${count} 人，承载率达 ${(ratio * 100).toFixed(0)}%，${status === 'full' ? '已饱和' : '接近饱和'}`,
            status: 'open',
            value: count,
            created_at: now,
          });
          this.broadcast({
            type: 'alert',
            level: status === 'full' ? 'critical' : 'warning',
            spot_name: spot.name,
            message: `${spot.name} 承载率 ${(ratio * 100).toFixed(0)}%`,
            ts: now,
          });
        }
      }
    }
  }
}

export const flowSimulator = new FlowSimulator();
