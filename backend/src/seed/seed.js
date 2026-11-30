/**
 * 数据种子脚本：生成景区/景点主数据 + 30 天 10万+ 时序客流 + 订单 + 游客 + 告警。
 * 用法：
 *   node src/seed/seed.js          幂等：集合为空才生成
 *   node src/seed/seed.js --drop   清库重灌
 */
import mongoose from 'mongoose';
import { config } from '../config.js';
import { connect, ensureSchema, getDb, COLL } from '../db.js';
import { Park, Spot, RealtimeFlow, TicketOrder, Tourist, TouristTag, Alert, Types } from '../models/index.js';

const DROP = process.argv.includes('--drop');
const DAYS = 30;
const INTERVAL_MIN = 10; // 每景点每 10 分钟一条 → 40 景点 * 90 时段 * 30 ≈ 10.8 万条

// ---------- 景区主数据（10 个真实景区坐标） ----------
const PARKS = [
  { code: 'BJ_GG', name: '故宫博物院', city: '北京', province: '北京', level: '5A', ticket_price: 60, capacity: { daily: 80000, instant: 20000 }, lng: 116.3972, lat: 39.9173 },
  { code: 'BJ_YHY', name: '颐和园', city: '北京', province: '北京', level: '5A', ticket_price: 30, capacity: { daily: 60000, instant: 15000 }, lng: 116.2755, lat: 39.9999 },
  { code: 'BJ_TT', name: '天坛公园', city: '北京', province: '北京', level: '5A', ticket_price: 15, capacity: { daily: 50000, instant: 12000 }, lng: 116.4109, lat: 39.8822 },
  { code: 'BJ_BDL', name: '八达岭长城', city: '北京', province: '北京', level: '5A', ticket_price: 40, capacity: { daily: 30000, instant: 8000 }, lng: 116.0241, lat: 40.3627 },
  { code: 'HZ_XH', name: '西湖风景名胜区', city: '杭州', province: '浙江', level: '5A', ticket_price: 0, capacity: { daily: 200000, instant: 50000 }, lng: 120.1487, lat: 30.2429 },
  { code: 'HS_HS', name: '黄山风景区', city: '黄山', province: '安徽', level: '5A', ticket_price: 190, capacity: { daily: 30000, instant: 8000 }, lng: 118.1600, lat: 30.1300 },
  { code: 'SC_JZG', name: '九寨沟', city: '阿坝', province: '四川', level: '5A', ticket_price: 169, capacity: { daily: 40000, instant: 10000 }, lng: 103.9183, lat: 33.2607 },
  { code: 'HN_ZJJ', name: '张家界国家森林公园', city: '张家界', province: '湖南', level: '5A', ticket_price: 228, capacity: { daily: 35000, instant: 9000 }, lng: 110.4792, lat: 29.3178 },
  { code: 'SD_TS', name: '泰山', city: '泰安', province: '山东', level: '5A', ticket_price: 115, capacity: { daily: 80000, instant: 20000 }, lng: 117.1030, lat: 36.2552 },
  { code: 'SX_BMY', name: '秦始皇兵马俑博物馆', city: '西安', province: '陕西', level: '5A', ticket_price: 120, capacity: { daily: 60000, instant: 15000 }, lng: 109.2786, lat: 34.3849 },
];

// 每个景区 4 个景点（坐标在景区基础上小幅偏移）
const SPOT_TEMPLATES = [
  { suffix: '主入口', category: '交通设施', off: [0.001, 0.001], cap: 4000, price: 0 },
  { suffix: '核心景观区', category: '自然景观', off: [-0.002, 0.001], cap: 3000, price: 0 },
  { suffix: '观景台', category: '人文景观', off: [0.002, -0.001], cap: 1500, price: 0 },
  { suffix: '游客中心', category: '服务设施', off: [-0.001, -0.002], cap: 2000, price: 0 },
];

const CHANNELS = ['现场', 'OTA', '团队', '年卡'];
const CHANNEL_W = [0.35, 0.3, 0.25, 0.1];
const PROVINCES = ['北京', '上海', '广东', '江苏', '浙江', '四川', '湖北', '山东', '河南', '陕西', '河北', '湖南', '安徽', '福建'];
const WEATHERS = ['晴', '多云', '阴', '小雨'];
const CATEGORIES = ['情侣', '亲子', '老年', '学生', '商务', '摄影'];
const TAG_COLORS = ['#409EFF', '#67C23A', '#E6A23C', '#F56C6C', '#909399', '#9C27B0'];

function rand(min, max) {
  return Math.random() * (max - min) + min;
}
function pickWeighted(items, weights) {
  const r = Math.random();
  let acc = 0;
  for (let i = 0; i < items.length; i++) {
    acc += weights[i];
    if (r <= acc) return items[i];
  }
  return items[items.length - 1];
}

async function main() {
  await connect();
  const db = getDb();

  // 先删集合再建索引：确保 realtime_flow 被重建为时序集合
  if (DROP) {
    console.log('==> 删除旧集合（确保时序集合重建）');
    for (const c of Object.values(COLL)) {
      try {
        await db.collection(c).drop();
      } catch {
        // 集合不存在时忽略
      }
    }
  }
  await ensureSchema();

  // ---------- 景区 ----------
  let parkCount = await Park.countDocuments();
  if (parkCount === 0) {
    const parks = PARKS.map((p) => ({
      ...p,
      location: { type: 'Point', coordinates: [p.lng, p.lat] },
      description: `${p.level}级景区，位于${p.province}${p.city}。`,
    }));
    await Park.insertMany(parks);
    parkCount = parks.length;
    console.log(`==> 生成景区 ${parkCount} 条`);
  } else {
    console.log(`==> 景区已存在 ${parkCount} 条，跳过`);
  }
  const parkList = await Park.find().lean();
  const parkByName = new Map(parkList.map((p) => [p.name, p]));

  // ---------- 景点 ----------
  let spotCount = await Spot.countDocuments();
  if (spotCount === 0) {
    const spots = [];
    for (const p of PARKS) {
      const park = parkByName.get(p.name);
      for (let i = 0; i < SPOT_TEMPLATES.length; i++) {
        const t = SPOT_TEMPLATES[i];
        spots.push({
          code: `${p.code}_S${i + 1}`,
          name: `${p.name}${t.suffix}`,
          park: park._id,
          category: t.category,
          location: { type: 'Point', coordinates: [p.lng + t.off[0], p.lat + t.off[1]] },
          capacity: { instant: t.cap },
          ticket_price: t.price,
          status: 'open',
          description: `${p.name}内${t.suffix}。`,
        });
      }
    }
    await Spot.insertMany(spots);
    spotCount = spots.length;
    console.log(`==> 生成景点 ${spotCount} 条`);
  } else {
    console.log(`==> 景点已存在 ${spotCount} 条，跳过`);
  }

  // ---------- 游客标签 ----------
  let tagCount = await TouristTag.countDocuments();
  if (tagCount === 0) {
    await TouristTag.insertMany(CATEGORIES.map((n, i) => ({ name: n, color: TAG_COLORS[i] })));
    console.log(`==> 生成游客标签 ${CATEGORIES.length} 条`);
  }

  // ---------- 客流时序数据（核心：10万+） ----------
  let flowCount = await RealtimeFlow.countDocuments();
  if (flowCount === 0) {
    const spotList = await Spot.find().populate('park', 'name').lean();
    const now = Date.now();
    const BATCH = 5000;
    let batch = [];
    let total = 0;
    console.log(`==> 生成客流时序数据（每 ${INTERVAL_MIN} 分钟一条，${DAYS} 天）...`);

    for (let d = DAYS - 1; d >= 0; d--) {
      const day = new Date(now - d * 86400000);
      const isWeekend = day.getDay() === 0 || day.getDay() === 6;
      for (let m = 0; m < 1440; m += INTERVAL_MIN) {
        const hour = Math.floor(m / 60);
        const min = m % 60;
        // 只在 07:00 ~ 21:00 产生数据
        if (hour < 7 || hour > 21) continue;
        const ts = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, min, 0);
        // 时段因子：早晚高峰
        let factor = 0.5;
        if (hour >= 9 && hour <= 11) factor = 1.4;
        else if (hour >= 14 && hour <= 16) factor = 1.2;
        else if (hour >= 18 && hour <= 20) factor = 1.1;
        factor *= isWeekend ? 1.5 : 1.0;

        for (const spot of spotList) {
          const cap = spot.capacity?.instant || 3000;
          const base = cap * 0.3;
          const noise = rand(-0.3, 0.3);
          let count = Math.max(1, Math.round(base * factor * (1 + noise)));
          if (count > cap) count = cap;
          const ratio = count / cap;
          batch.push({
            timestamp: ts,
            spot: spot._id,
            park: spot.park?._id,
            count,
            max_capacity: cap,
            status: ratio >= 0.9 ? 'full' : ratio >= 0.7 ? 'crowded' : 'normal',
            channel: pickWeighted(CHANNELS, CHANNEL_W),
            origin_province: PROVINCES[Math.floor(Math.random() * PROVINCES.length)],
            weather: WEATHERS[Math.floor(Math.random() * WEATHERS.length)],
          });
          if (batch.length >= BATCH) {
            await RealtimeFlow.insertMany(batch, { ordered: false });
            total += batch.length;
            batch = [];
            process.stdout.write(`\r    已写入 ${total} 条`);
          }
        }
      }
    }
    if (batch.length) {
      await RealtimeFlow.insertMany(batch, { ordered: false });
      total += batch.length;
    }
    console.log(`\n==> 生成客流 ${total} 条`);
  } else {
    console.log(`==> 客流已存在 ${flowCount} 条，跳过（如需重灌加 --drop）`);
  }

  // ---------- 游客 ----------
  let touristCount = await Tourist.countDocuments();
  if (touristCount === 0) {
    const tourists = [];
    const surnames = '王李张刘陈杨黄赵吴周徐孙马朱胡郭何高林罗郑梁谢宋唐许韩冯邓曹彭曾肖田董袁潘';
    for (let i = 0; i < 300; i++) {
      tourists.push({
        name: surnames[Math.floor(Math.random() * surnames.length)] + `游客${i + 1}`,
        gender: Math.random() > 0.5 ? '男' : '女',
        age: 18 + Math.floor(Math.random() * 50),
        origin_province: PROVINCES[Math.floor(Math.random() * PROVINCES.length)],
        tags: [CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)]],
        visit_count: 1 + Math.floor(Math.random() * 5),
      });
    }
    await Tourist.insertMany(tourists);
    console.log(`==> 生成游客 ${tourists.length} 条`);
  }

  // ---------- 门票订单（5000+） ----------
  let orderCount = await TicketOrder.countDocuments();
  if (orderCount === 0) {
    const spotList = await Spot.find().lean();
    const parkList2 = await Park.find().lean();
    const orders = [];
    const now = Date.now();
    for (let i = 0; i < 6000; i++) {
      const spot = spotList[Math.floor(Math.random() * spotList.length)];
      const park = parkList2[Math.floor(Math.random() * parkList2.length)];
      const daysAgo = Math.floor(Math.random() * DAYS);
      const ts = new Date(now - daysAgo * 86400000 - Math.floor(Math.random() * 86400000));
      const qty = 1 + Math.floor(Math.random() * 4);
      const price = park.ticket_price || 50;
      const isRefund = Math.random() < 0.06;
      orders.push({
        order_no: `ORD${String(Date.now()).slice(-6)}${String(i).padStart(5, '0')}`,
        spot: spot._id,
        park: park._id,
        amount: price * qty,
        quantity: qty,
        channel: pickWeighted(CHANNELS, CHANNEL_W),
        status: isRefund ? 'refunded' : Math.random() > 0.5 ? 'used' : 'paid',
        created_at: ts,
        refund_at: isRefund ? new Date(ts.getTime() + 3600000) : undefined,
      });
      if (orders.length >= 2000) {
        await TicketOrder.insertMany(orders, { ordered: false });
        orders.length = 0;
      }
    }
    if (orders.length) await TicketOrder.insertMany(orders, { ordered: false });
    console.log(`==> 生成门票订单 6000 条`);
  }

  // ---------- 历史告警（基于已生成的峰值数据抽样） ----------
  let alertCount = await Alert.countDocuments();
  if (alertCount === 0) {
    const spotList = await Spot.find().populate('park', 'name').lean();
    const crowded = await RealtimeFlow.aggregate([
      { $match: { status: { $in: ['crowded', 'full'] } } },
      { $sample: { size: 40 } },
    ]);
    const spotMap = new Map(spotList.map((s) => [s._id.toString(), s]));
    const alerts = crowded.map((f) => {
      const s = spotMap.get(f.spot.toString());
      return {
        park: f.park,
        spot: f.spot,
        park_name: s?.park?.name || '',
        spot_name: s?.name || '',
        level: f.status === 'full' ? 'critical' : 'warning',
        rule: `承载率 ${Math.round((f.count / f.max_capacity) * 100)}%`,
        message: `${s?.name || '景点'} 客流 ${f.count} 人，承载率 ${Math.round((f.count / f.max_capacity) * 100)}%`,
        status: Math.random() > 0.4 ? 'handled' : 'open',
        value: f.count,
        created_at: f.timestamp,
        handled_at: Math.random() > 0.4 ? new Date(f.timestamp.getTime() + 1800000) : undefined,
      };
    });
    if (alerts.length) await Alert.insertMany(alerts);
    console.log(`==> 生成告警 ${alerts.length} 条`);
  }

  // 最终统计
  console.log('\n=== 数据生成完成 ===');
  for (const c of Object.values(COLL)) {
    console.log(`  ${c}: ${await db.collection(c).countDocuments()} 条`);
  }
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error('种子生成失败:', e);
  process.exit(1);
});
