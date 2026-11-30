import { Router } from 'express';
import { Park, Spot, Types } from '../models/index.js';
import { asyncHandler } from '../middleware/error.js';

const router = Router();

// ---------- 景区 ----------
router.get(
  '/parks',
  asyncHandler(async (req, res) => {
    const list = await Park.find().sort({ name: 1 }).lean();
    res.json({ code: 200, data: list });
  })
);

// ---------- 景点查询 ----------
router.get(
  '/spots/search',
  asyncHandler(async (req, res) => {
    const { name, parkId } = req.query;
    const query = {};
    if (parkId) query.park = new Types.ObjectId(parkId);
    let projection = {};
    let sort = { name: 1 };
    if (name) {
      query.$text = { $search: name };
      projection.score = { $meta: 'textScore' };
      sort = { score: { $meta: 'textScore' } };
    }
    const spots = await Spot.find(query, projection)
      .populate('park', 'name city province level')
      .sort(sort)
      .limit(50)
      .lean();
    res.json({ code: 200, data: spots });
  })
);

router.get(
  '/spots/:id',
  asyncHandler(async (req, res) => {
    if (!Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ code: 400, message: '景点 ID 格式不正确' });
    }
    const spot = await Spot.findById(req.params.id).populate('park', 'name city province').lean();
    if (!spot) return res.status(404).json({ code: 404, message: '景点不存在' });
    res.json({ code: 200, data: spot });
  })
);

// ---------- 景点增删改（演示用，无鉴权） ----------
router.post(
  '/spots',
  asyncHandler(async (req, res) => {
    const { code, name, park, category, location, capacity, ticket_price } = req.body || {};
    if (!code || !name || !park || !location) {
      return res.status(400).json({ code: 400, message: 'code/name/park/location 必填' });
    }
    if (!Types.ObjectId.isValid(park)) {
      return res.status(400).json({ code: 400, message: 'park 格式不正确' });
    }
    const spot = await Spot.create({
      code,
      name,
      park: new Types.ObjectId(park),
      category,
      location: { type: 'Point', coordinates: location.coordinates || location },
      capacity: capacity || { instant: 500 },
      ticket_price,
    });
    res.status(201).json({ code: 201, data: spot });
  })
);

router.put(
  '/spots/:id',
  asyncHandler(async (req, res) => {
    if (!Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ code: 400, message: '景点 ID 格式不正确' });
    }
    const body = { ...req.body };
    if (body.location?.coordinates) {
      body.location = { type: 'Point', coordinates: body.location.coordinates };
    }
    const spot = await Spot.findByIdAndUpdate(req.params.id, body, { new: true }).lean();
    if (!spot) return res.status(404).json({ code: 404, message: '景点不存在' });
    res.json({ code: 200, data: spot });
  })
);

router.delete(
  '/spots/:id',
  asyncHandler(async (req, res) => {
    if (!Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ code: 400, message: '景点 ID 格式不正确' });
    }
    const r = await Spot.findByIdAndDelete(req.params.id);
    if (!r) return res.status(404).json({ code: 404, message: '景点不存在' });
    res.json({ code: 200, message: '已删除' });
  })
);

export default router;
