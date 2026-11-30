# 架构设计

## 1. 目标与取舍

这个项目是"景区客流分析系统"的工程化实现，目标不是把功能堆满，而是做成一个**可解释、可复现、可交付**的全栈作品：

| 目标 | 落地方式 |
|---|---|
| 数据规模要真实 | 10.8 万条时序客流、6000 订单、40 景点，全部脚本生成，`git clone` 后可复现 |
| 查询要体现数据库能力 | 时序集合、`$facet` 单查询多 KPI、`$geoNear` 空间检索、复合索引 |
| 前后端要有工程化 | Vue3 + Vite 构建、路由懒加载、统一请求层、composable 复用、单端口托管 |
| 有一个"别人没有"的亮点 | SSE 实时客流推送 + 阈值自动告警，贯通"写入 → 聚合 → 推送 → UI" |
| 能一键跑起来 | `一键启动.bat` 完成检测/安装/构建/种子/启动/健康检查/开浏览器 |

明确**不做**的事（避免过度设计）：不做权限体系、不做 Docker 编排、不引入 TypeScript 与状态管理库（这个规模不需要）、不做前端微服务拆分。

## 2. 总体结构

```
浏览器 ──HTTP──> Express (8081)
   │                ├── /api/*            业务接口
   └──SSE──────────>├── /api/stream/flow 实时推送
                    └── /*               前端 dist 静态托管 + SPA 回退
                              │
                              └── MongoDB (27017)
                                    ├── realtime_flow  时序集合（timeField=timestamp, metaField=spot）
                                    ├── ticket_orders
                                    ├── alerts
                                    ├── parks / spots
                                    └── tourist / tourist_tags
```

生产形态是**单端口 8081**：Express 同时托管 API 与 `frontend/dist`，非 `/api` 路径一律回退 `index.html`，解决 Vue Router history 模式刷新 404。

开发形态保留前后端分离：后端 3000（`node --watch`），前端 5173（Vite HMR + `/api` 代理）。

## 3. 数据模型决策

### 3.1 为什么 `realtime_flow` 用时序集合

客流数据特征是"高频写入、按时间范围查询、按景点+小时聚合、历史数据可过期"：

```js
{ timeseries: { timeField: 'timestamp', metaField: 'spot', granularity: 'minutes' },
  expireAfterSeconds: 365 * 24 * 3600 }
```

- **写入友好**：MongoDB 按 bucket 合并存储，10 万级写入的内存与索引压力显著低于普通集合；
- **查询友好**：时间范围扫描天然走 bucket 边界，配合 `{ spot: 1, timestamp: -1 }` 复合索引；
- **可过期**：`expireAfterSeconds` 自动清理一年前数据，避免演示库无限膨胀。

代价是时序集合不支持对任意字段建唯一索引，因此 `order_no` 唯一索引放在普通集合 `ticket_orders` 上。

### 3.2 索引清单

| 集合 | 索引 | 用途 |
|---|---|---|
| parks | `{code}(unique)`、`{location:2dsphere}` | 编码幂等、周边景区 |
| spots | `{code}(unique)`、`{park}`、`{location:2dsphere}`、`{name:text}` | 目录查询、空间检索、关键字搜索 |
| realtime_flow | `{spot,timestamp:-1}` | 分时聚合、最新一条 |
| ticket_orders | `{order_no}(unique)`、`{created_at:-1}`、`{spot}` | 订单幂等、销售趋势 |
| alerts | `{status,created_at:-1}`、`{park,created_at:-1}` | 告警列表/筛选 |

索引统一在 `backend/src/db.js#ensureSchema()` 中显式创建，并关闭 Mongoose `autoIndex`。原因是曾出现 `unique: true` 自动生成的 `code_1` 与手工命名索引冲突（`IndexOptionsConflict`），显式管理可避免两套索引语义。

## 4. 关键查询设计

### 4.1 总览：单次 `$facet` 出 5 组指标

`GET /api/analytics/overview` 用一次扫描同时得到：累计客流、今日客流、峰值、渠道分布、客源地 TOP10，避免 5 次独立聚合的往返与重复扫描。

```js
{ $match: { timestamp: { $gte, $lte } } },
{ $facet: { total, today, peak, channels, origins } }
```

承载率排行与告警数另用 `Promise.all` 并行查询（依赖不同集合，无法合并进同一 `$facet`）。

### 4.2 时区：所有日期按 Asia/Shanghai 解析

`new Date('2026-11-30')` 在 JS 中按 **UTC** 解析，直接用于查询会漏掉北京时间当天 00:00–08:00 的数据。`backend/src/lib/time.js` 统一处理：

```js
parseStart('2026-11-30') // -> 本地 00:00:00
parseEnd('2026-11-30')   // -> 本地 23:59:59.999
```

聚合里的 `$dateToString` / `$hour` 也显式传 `timezone: 'Asia/Shanghai'`，保证"今天"的边界与用户认知一致。

### 4.3 空间检索：`$geoNear`

`GET /api/flow/near-points` 用 `$geoNear` 找半径内景点（`maxDistance` 默认 50km），再按景点取最新客流。地图页用 2000km 半径取全国点位。

## 5. 实时推送（项目亮点）

```
FlowSimulator (每 4s)
   ├── 随机 1~3 个景点，按小时段因子生成客流 → 写入 realtime_flow（时序集合）
   ├── 承载率 ≥70%/90% → 写入 alerts
   └── SSE broadcast → 所有浏览器（Dashboard 滚动列表 / 告警中心自动刷新）
```

实现要点：

1. **SSE 而非 WebSocket**：单向推送场景，SSE 走原生 `EventSource`，无需握手协议与额外依赖，断线浏览器自动重连；
2. **不压缩流**：`compression` 对 `text/event-stream` 跳过，避免缓冲导致推送延迟；
3. **长连接不被掐断**：`server.requestTimeout = 0`，否则 Node 默认 5 分钟会重置连接；
4. **心跳**：每 25s 发一行注释 `: hb`，防止中间层（代理/杀软）判定空闲断连；
5. **前端单例**：`useRealtime` 用模块级共享状态，多组件共用一条连接，避免每页开一条 SSE；
6. **告警降噪**：同一景点 60 秒内只产生一条告警。

## 6. 前端工程化

| 关注点 | 做法 |
|---|---|
| 请求层 | `src/api/index.js` 统一 axios 实例与响应解包（`{code,data,message}` → data），错误统一抛出 |
| 图表 | `useChart(id)` 封装 init/resize/dispose/空态，按 **DOM id** 初始化（模板 ref 在生产构建下曾出现绑定失效） |
| 实时 | `useRealtime()` 单例 SSE，返回 flows/lastFlow/alertCount/connected |
| 路由 | 每页 `() => import()` 懒加载，产物按页分包（首页 1MB ECharts 与业务包分离） |
| 状态 | 组件内 `ref` 足够，未引入 Pinia（无跨页共享复杂状态） |
| 样式 | 单文件 `styles.css` + CSS 变量式色板，栅格用 CSS Grid，窄屏降列 |

### 图表渲染时序陷阱

Dashboard 的图表容器在 `v-if/v-else` 分支内。数据到达时若直接 `setOption`，DOM 尚未 patch，`document.getElementById` 返回 `null`，ECharts 静默不初始化。解决：

```js
loading.value = false;
await nextTick();   // 等 v-else 分支渲染完成
renderCharts();
```

## 7. 一键启动脚本

`scripts/start.ps1` 的检查顺序（任一步失败都有中文提示）：

1. Node / npm 定位（PATH → 常见安装目录兜底）
2. MongoDB：27017 监听 → 启动 Windows 服务 → 直接拉 `mongod.exe`（带 `--dbpath/--logpath`）三级兜底
3. 依赖缺失才 `npm install`（利用 lock 文件保证可复现）
4. `dist` 缺失才 `npm run build`
5. 种子脚本幂等执行（已有数据秒过，`-Reset` 才清库）
6. 端口占用时先清理旧 `server.js` 进程
7. 健康检查轮询 `/api/health` 最多 30s，成功才开浏览器

## 8. 已知限制

- 无鉴权：写接口（景点增删改、告警处理）仅适合本机/内网演示；对外需加 API Key 或 session；
- 模拟器为演示性质：客流按时间因子随机生成，非真实预测模型；
- `alerts` 未做 TTL：长期运行需定期归档；
- 前端 ECharts 全量引入（1MB）：若首屏要求更严，可改按需引入 `echarts/core`。
