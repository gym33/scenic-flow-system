import { Router } from 'express';
import { RealtimeFlow, Alert, Spot, Types } from '../models/index.js';
import { lastNDays } from '../lib/time.js';
import { asyncHandler } from '../middleware/error.js';

const router = Router();

/**
 * 总览驾驶舱：单次 $facet 聚合出客流总量/今日/峰值/渠道/客源地，
 * 再并行查告警与承载率，避免多次往返。
 */
router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const days = parseInt(req.query.days || '30', 10);
    const range = lastNDays(days);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [facet, alertCount, capacity] = await Promise.all([
      RealtimeFlow.aggregate([
        { $match: { timestamp: { $gte: range.start, $lte: range.end } } },
        {
          $facet: {
            total: [{ $group: { _id: null, flow: { $sum: '$count' }, records: { $sum: 1 } } }],
            today: [
              { $match: { timestamp: { $gte: todayStart } } },
              { $group: { _id: null, flow: { $sum: '$count' } } },
            ],
            peak: [
              { $group: { _id: '$spot', peak: { $max: '$count' } } },
              { $group: { _id: null, peak: { $max: '$peak' } } },
            ],
            channels: [
              { $group: { _id: '$channel', count: { $sum: '$count' } } },
              { $sort: { count: -1 } },
              { $limit: 6 },
            ],
            origins: [
              { $match: { origin_province: { $ne: '' } } },
              { $group: { _id: '$origin_province', count: { $sum: '$count' } } },
              { $sort: { count: -1 } },
              { $limit: 10 },
            ],
          },
        },
      ]),
      Alert.countDocuments({ status: 'open' }),
      // 每个景点最新一条的承载率
      RealtimeFlow.aggregate([
        { $sort: { timestamp: -1 } },
        { $group: { _id: '$spot', count: { $first: '$count' }, max_capacity: { $first: '$max_capacity' } } },
        { $project: { ratio: { $cond: [{ $eq: ['$max_capacity', 0] }, 0, { $divide: ['$count', '$max_capacity'] }] }, count: 1, max_capacity: 1 } },
        { $sort: { ratio: -1 } },
        { $limit: 10 },
      ]),
    ]);

    const f = facet[0] || {};
    const total = f.total?.[0] || { flow: 0, records: 0 };
    const today = f.today?.[0]?.flow || 0;
    const peak = f.peak?.[0]?.peak || 0;
    const channels = (f.channels || []).map((c) => ({ channel: c._id, count: c.count }));
    const origins = (f.origins || []).map((o) => ({ origin: o._id, count: o.count }));

    // 承载率填充景点名称
    const capIds = capacity.map((c) => c._id);
    const capSpots = await Spot.find({ _id: { $in: capIds } }).select('name').lean();
    const nameMap = new Map(capSpots.map((s) => [s._id.toString(), s.name]));
    const capacityTop = capacity.map((c) => ({
      spotId: c._id,
      name: nameMap.get(c._id.toString()) || '未知',
      count: c.count,
      capacity: c.max_capacity,
      ratio: Math.round(c.ratio * 100),
    }));

    const avgLoadRatio = capacity.length
      ? Math.round((capacity.reduce((s, c) => s + c.ratio, 0) / capacity.length) * 100)
      : 0;

    res.json({
      code: 200,
      data: {
        totalFlow: total.flow,
        records: total.records,
        todayFlow: today,
        peakFlow: peak,
        avgLoadRatio,
        alertCount,
        channels,
        origins,
        capacityTop,
      },
    });
  })
);

/** 日趋势 */
router.get(
  '/trend',
  asyncHandler(async (req, res) => {
    const days = parseInt(req.query.days || '30', 10);
    const range = lastNDays(days);
    const data = await RealtimeFlow.aggregate([
      { $match: { timestamp: { $gte: range.start, $lte: range.end } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp', timezone: 'Asia/Shanghai' } },
          flow: { $sum: '$count' },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { date: '$_id', flow: 1, _id: 0 } },
    ]);
    res.json({ code: 200, data });
  })
);

/** 客源地分布 */
router.get(
  '/origins',
  asyncHandler(async (req, res) => {
    const days = parseInt(req.query.days || '30', 10);
    const range = lastNDays(days);
    const data = await RealtimeFlow.aggregate([
      { $match: { timestamp: { $gte: range.start, $lte: range.end }, origin_province: { $ne: '' } } },
      { $group: { _id: '$origin_province', count: { $sum: '$count' } } },
      { $sort: { count: -1 } },
      { $project: { origin: '$_id', count: 1, _id: 0 } },
    ]);
    res.json({ code: 200, data });
  })
);

export default router;
