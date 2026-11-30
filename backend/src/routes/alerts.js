import { Router } from 'express';
import { Alert, Types } from '../models/index.js';
import { asyncHandler } from '../middleware/error.js';

const router = Router();

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { status } = req.query;
    const query = {};
    if (status) query.status = status;
    const list = await Alert.find(query).sort({ created_at: -1 }).limit(200).lean();
    res.json({ code: 200, data: list });
  })
);

router.post(
  '/:id/handle',
  asyncHandler(async (req, res) => {
    if (!Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ code: 400, message: '告警 ID 格式不正确' });
    }
    const alert = await Alert.findByIdAndUpdate(
      req.params.id,
      { status: 'handled', handled_at: new Date() },
      { new: true }
    );
    if (!alert) return res.status(404).json({ code: 404, message: '告警不存在' });
    res.json({ code: 200, data: alert });
  })
);

export default router;
