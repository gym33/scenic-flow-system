import mongoose from 'mongoose';
import { COLL } from '../db.js';

const { Schema, model, Types } = mongoose;

// ---------- 景区 ----------
const ParkSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    city: { type: String, required: true },
    province: { type: String, required: true },
    level: { type: String, enum: ['5A', '4A', '3A'], default: '4A' },
    description: { type: String, default: '' },
    ticket_price: { type: Number, default: 0 },
    capacity: {
      daily: { type: Number, default: 30000 },
      instant: { type: Number, default: 8000 },
    },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true },
    },
    cover: { type: String, default: '' },
  },
  { collection: COLL.parks }
);

// ---------- 景点 ----------
const SpotSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    park: { type: Schema.Types.ObjectId, ref: 'Park', required: true },
    category: {
      type: String,
      enum: ['自然景观', '人文景观', '演艺项目', '服务设施', '交通设施', '生态保育'],
      default: '自然景观',
    },
    description: { type: String, default: '' },
    highlights: { type: String, default: '' },
    ticket_price: { type: Number, default: 0 },
    capacity: { instant: { type: Number, default: 500 } },
    status: { type: String, enum: ['open', 'maintenance', 'closed'], default: 'open' },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true },
    },
    tags: { type: [String], default: [] },
  },
  { collection: COLL.spots }
);

// ---------- 客流分时（时序集合，集合在 db.js 中显式创建） ----------
const RealtimeFlowSchema = new Schema(
  {
    timestamp: { type: Date, required: true },
    spot: { type: Schema.Types.ObjectId, ref: 'Spot', required: true },
    park: { type: Schema.Types.ObjectId, ref: 'Park' },
    count: { type: Number, required: true, min: 0 },
    max_capacity: { type: Number, default: 500 },
    status: { type: String, enum: ['normal', 'crowded', 'full'], default: 'normal' },
    channel: { type: String, default: '现场' },
    origin_province: { type: String, default: '' },
    weather: { type: String, default: '晴' },
  },
  { collection: COLL.flows }
);

// ---------- 门票订单 ----------
const TicketOrderSchema = new Schema(
  {
    order_no: { type: String, required: true, unique: true },
    spot: { type: Schema.Types.ObjectId, ref: 'Spot', required: true },
    park: { type: Schema.Types.ObjectId, ref: 'Park' },
    tourist: { type: Schema.Types.ObjectId, ref: 'Tourist' },
    amount: { type: Number, required: true },
    quantity: { type: Number, default: 1 },
    channel: { type: String, default: '现场' },
    status: { type: String, enum: ['paid', 'refunded', 'used'], default: 'paid' },
    created_at: { type: Date, default: Date.now },
    refund_at: { type: Date },
  },
  { collection: COLL.orders }
);

// ---------- 游客 ----------
const TouristSchema = new Schema(
  {
    name: { type: String, required: true },
    gender: { type: String, enum: ['男', '女'], default: '男' },
    age: { type: Number, default: 30 },
    origin_province: { type: String, default: '' },
    tags: { type: [String], default: [] },
    visit_count: { type: Number, default: 1 },
    first_visit: { type: Date, default: Date.now },
  },
  { collection: COLL.tourists }
);

const TouristTagSchema = new Schema(
  { name: { type: String, required: true }, color: { type: String, default: '#409EFF' } },
  { collection: COLL.tags }
);

// ---------- 告警 ----------
const AlertSchema = new Schema(
  {
    park: { type: Schema.Types.ObjectId, ref: 'Park' },
    spot: { type: Schema.Types.ObjectId, ref: 'Spot' },
    park_name: { type: String, default: '' },
    spot_name: { type: String, default: '' },
    level: { type: String, enum: ['info', 'warning', 'critical'], default: 'warning' },
    rule: { type: String, default: '' },
    message: { type: String, required: true },
    status: { type: String, enum: ['open', 'handled'], default: 'open' },
    value: { type: Number, default: 0 },
    created_at: { type: Date, default: Date.now },
    handled_at: { type: Date },
  },
  { collection: COLL.alerts }
);

export const Park = model('Park', ParkSchema);
export const Spot = model('Spot', SpotSchema);
export const RealtimeFlow = model('RealtimeFlow', RealtimeFlowSchema);
export const TicketOrder = model('TicketOrder', TicketOrderSchema);
export const Tourist = model('Tourist', TouristSchema);
export const TouristTag = model('TouristTag', TouristTagSchema);
export const Alert = model('Alert', AlertSchema);

export { Types };
