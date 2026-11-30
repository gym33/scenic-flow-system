# API 文档

Base URL：`http://localhost:8081/api`（生产单端口）/ `http://localhost:3000/api`（开发）

统一响应：

```json
{ "code": 200, "data": { ... } }
```

错误：

```json
{ "code": 400, "message": "参数说明" }
```

---

## 健康检查

### GET /health

```json
{
  "code": 200,
  "data": {
    "ok": true,
    "db": "scenic_flow",
    "mongoVersion": "8.0.38",
    "ping": true,
    "counts": { "parks": 10, "spots": 40, "realtime_flow": 108502, "ticket_orders": 6000, "tourist": 300, "tourist_tags": 6, "alerts": 40 },
    "ts": "2026-11-30T08:40:33.872Z"
  }
}
```

---

## 目录

### GET /parks

返回全部景区（含 `location` 坐标与容量）。

### GET /spots/search?name=&parkId=

| 参数 | 说明 |
|---|---|
| `name` | 可选，走 `$text` 全文索引，返回带 `score` |
| `parkId` | 可选，按景区过滤 |

- 空关键字时正常返回全部（≤50 条），不构建 `$meta` 投影；
- 关键字命中时按 `textScore` 排序。

### GET /spots/:id

单个景点详情，非法 ObjectId 返回 400，不存在返回 404。

### POST /spots

```json
{
  "code": "BJ_GG_S5",
  "name": "新增景点",
  "park": "<park ObjectId>",
  "category": "自然景观",
  "location": { "type": "Point", "coordinates": [116.4, 39.9] },
  "capacity": { "instant": 800 },
  "ticket_price": 0
}
```

### PUT /spots/:id · DELETE /spots/:id

局部更新 / 删除。

---

## 客流

### GET /flow/hourly?spotId=&start=YYYY-MM-DD&end=YYYY-MM-DD

按小时聚合（**北京时间**），返回：

```json
[{ "hour": "9", "avg": 812, "max": 1040, "min": 610, "total": 9744, "samples": 12 }]
```

### GET /flow/near-points?lng=&lat=&max=50000

`$geoNear` 半径检索（默认 50km），附每个景点最新客流：

```json
[{ "spot": { "_id": "...", "name": "故宫博物院主入口", "category": "交通设施" },
   "location": { "type": "Point", "coordinates": [116.3982, 39.9183] },
   "distance": 128, "count": 1832, "status": "normal", "max_capacity": 4000 }]
```

### GET /flow/realtime

每个景点最新一条客流记录。

---

## 订单

### GET /orders/sales?start=&end=&days=30

按日销售额/订单数/游客数。

### GET /orders/channels?start=&end=&days=30

渠道维度订单数、收入、游客数（排除已退款）。

---

## 分析

### GET /analytics/overview?days=30

单次 `$facet` 聚合 + 并行查询：

```json
{
  "totalFlow": 92536000,
  "records": 109574,
  "todayFlow": 3227000,
  "peakFlow": 3276,
  "avgLoadRatio": 19,
  "alertCount": 14,
  "channels": [{ "channel": "现场", "count": 32400000 }],
  "origins": [{ "origin": "浙江", "count": 8120000 }],
  "capacityTop": [{ "spotId": "...", "name": "西湖...核心景观区", "count": 446, "capacity": 500, "ratio": 89 }]
}
```

### GET /analytics/trend?days=30

```json
[{ "date": "2026-11-01", "flow": 3120000 }]
```

### GET /analytics/origins?days=30

客源地分布（按客流加权）。

---

## 告警

### GET /alerts?status=open|handled

按时间倒序，最多 200 条。

### POST /alerts/:id/handle

标记已处理，写入 `handled_at`。

---

## SSE 实时推送

### GET /stream/flow

`Content-Type: text/event-stream`，事件类型：

```text
data: {"type":"connected","clients":1,"ts":1796030302115}
data: {"type":"meta","clients":2,"ts":...}
data: {"type":"flow","spot":{"_id":"...","name":"九寨沟游客中心","parkName":"九寨沟"},
       "count":236,"max_capacity":2000,"ratio":0.12,"status":"normal",
       "timestamp":"2026-11-30T09:18:25.727Z","id":"..."}
data: {"type":"alert","level":"warning","spot_name":"...","message":"...","ts":...}
: hb 1796030327
```

- 后端每 `FLOW_SIM_INTERVAL`（默认 4000ms）生成 1~3 条客流并广播；
- 每 25s 发送 `: hb` 心跳；
- 承载率 ≥70% 触发 warning、≥90% 触发 critical 告警（同景点 60s 内去重）。

前端用法：

```js
const es = new EventSource('/api/stream/flow');
es.onmessage = (e) => { const evt = JSON.parse(e.data); /* ... */ };
```
