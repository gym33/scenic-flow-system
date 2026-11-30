import { Router } from 'express';
import { getDb, COLL } from '../db.js';
import { asyncHandler } from '../middleware/error.js';

const router = Router();

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const [ping, ...counts] = await Promise.all([
      db.command({ ping: 1 }),
      ...Object.values(COLL).map((c) => db.collection(c).countDocuments()),
    ]);
    const countMap = {};
    Object.keys(COLL).forEach((k, i) => {
      countMap[COLL[k]] = counts[i];
    });
    const buildInfo = await db.admin().command({ buildInfo: 1 });
    res.json({
      code: 200,
      data: {
        ok: ping.ok === 1,
        db: db.databaseName,
        mongoVersion: buildInfo.version,
        ping: ping.ok === 1,
        counts: countMap,
        ts: new Date().toISOString(),
      },
    });
  })
);

export default router;
