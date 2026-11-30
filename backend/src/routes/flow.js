import { Router } from 'express';
import { RealtimeFlow, Spot, Types } from '../models/index.js';
import { parseStart, parseEnd } from '../lib/time.js';
import { asyncHandler } from '../middleware/error.js';

const router = Router();

/** 分时客流：按小时聚合 avg/max/min/total */
router.get(
  '/hourly',
  asyncHandler(async (req, res) => {
    const { spotId, start, end } = req.query;
    if (!spotId || !Types.ObjectId.isValid(spotId)) {
      return res.status(400).json({ code: 400, message: 'spotId 必填且需合法' });
    }
    const match = { spot: new Types.ObjectId(spotId) };
    if (start) match.timestamp = { ...match.timestamp, $gte: parseStart(start) };
    if (end) match.timestamp = { ...match.timestamp, $lte: parseEnd(end) };

    const data = await RealtimeFlow.aggregate([
      { $match: match },
      {
        $group: {
          _id: { $hour: { date: '$timestamp', timezone: 'Asia/Shanghai' } },
          avg: { $avg: '$count' },
          max: { $max: '$count' },
          min: { $min: '$count' },
          total: { $sum: '$count' },
          samples: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          hour: { $toString: '$_id' },
          avg: { $round: ['$avg', 0] },
          max: 1,
          min: 1,
          total: 1,
          samples: 1,
          _id: 0,
        },
      },
    ]);
    res.json({ code: 200, data });
  })
);

/** 周边景点客流：按经纬度查找 max 米内的景点，附最新客流 */
router.get(
  '/near-points',
  asyncHandler(async (req, res) => {
    const lng = parseFloat(req.query.lng);
    const lat = parseFloat(req.query.lat);
    const max = parseInt(req.query.max || '50000', 10);
    if (Number.isNaN(lng) || Number.isNaN(lat)) {
      return res.status(400).json({ code: 400, message: 'lng/lat 必填' });
    }
    const spots = await Spot.aggregate([
      {
        $geoNear: {
          near: { type: 'Point', coordinates: [lng, lat] },
          distanceField: 'distance',
          maxDistance: max,
          spherical: true,
        },
      },
      { $limit: 200 },
    ]);
    const spotIds = spots.map((s) => s._id);
    const latest = await RealtimeFlow.aggregate([
      { $match: { spot: { $in: spotIds } } },
      { $sort: { timestamp: -1 } },
      { $group: { _id: '$spot', count: { $first: '$count' }, status: { $first: '$status' }, ts: { $first: '$timestamp' }, max_capacity: { $first: '$max_capacity' } } },
    ]);
    const flowMap = new Map(latest.map((f) => [f._id.toString(), f]));
    const data = spots.map((s) => {
      const f = flowMap.get(s._id.toString());
      return {
        spot: { _id: s._id, name: s.name, category: s.category },
        location: s.location,
        distance: Math.round(s.distance),
        count: f?.count || 0,
        status: f?.status || 'normal',
        max_capacity: f?.max_capacity || s.capacity?.instant || 500,
      };
    });
    res.json({ code: 200, data });
  })
);

/** 实时客流：每个景点最新一条 */
router.get(
  '/realtime',
  asyncHandler(async (req, res) => {
    const data = await RealtimeFlow.aggregate([
      { $sort: { timestamp: -1 } },
      { $group: { _id: '$spot', doc: { $first: '$$ROOT' } } },
      { $replaceRoot: { newRoot: '$doc' } },
    ]);
    await Spot.populate(data, { path: 'spot', select: 'name category park' });
    res.json({ code: 200, data });
  })
);

export default router;
