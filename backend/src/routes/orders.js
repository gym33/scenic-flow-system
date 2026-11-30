import { Router } from 'express';
import { TicketOrder } from '../models/index.js';
import { parseStart, parseEnd, fmtDate, lastNDays } from '../lib/time.js';
import { asyncHandler } from '../middleware/error.js';

const router = Router();

/** 每日销售：订单数、收入、游客数 */
router.get(
  '/sales',
  asyncHandler(async (req, res) => {
    const { start, end, days = 30 } = req.query;
    const range = start && end
      ? { start: parseStart(start), end: parseEnd(end) }
      : lastNDays(parseInt(days, 10));
    const data = await TicketOrder.aggregate([
      { $match: { created_at: { $gte: range.start, $lte: range.end }, status: { $ne: 'refunded' } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$created_at', timezone: 'Asia/Shanghai' } },
          orders: { $sum: 1 },
          revenue: { $sum: '$amount' },
          tourists: { $sum: '$quantity' },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { date: '$_id', orders: 1, revenue: { $round: ['$revenue', 0] }, tourists: 1, _id: 0 } },
    ]);
    res.json({ code: 200, data });
  })
);

/** 渠道销售分布 */
router.get(
  '/channels',
  asyncHandler(async (req, res) => {
    const { days = 30 } = req.query;
    const range = lastNDays(parseInt(days, 10));
    const data = await TicketOrder.aggregate([
      { $match: { created_at: { $gte: range.start, $lte: range.end }, status: { $ne: 'refunded' } } },
      {
        $group: {
          _id: '$channel',
          orders: { $sum: 1 },
          revenue: { $sum: '$amount' },
          tourists: { $sum: '$quantity' },
        },
      },
      { $sort: { orders: -1 } },
      { $project: { channel: '$_id', orders: 1, revenue: { $round: ['$revenue', 0] }, tourists: 1, _id: 0 } },
    ]);
    res.json({ code: 200, data });
  })
);

export default router;
