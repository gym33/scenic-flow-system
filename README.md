![CI](https://github.com/gym33/scenic-flow-system/actions/workflows/ci.yml/badge.svg)
# 景区客流分析系统

基于 MongoDB 时序集合与聚合管线的景区客流分析平台：Vue3 + Express + MongoDB，覆盖总览驾驶舱、客流地图、分时分析、销售分析、告警中心与景点管理，并通过 **SSE 实时推送** 展示新进客流。

> 数据规模：10 个景区 / 40 个景点 / **10.8 万条时序客流** / 6000 订单 / 40 条告警，全部由脚本生成，克隆后即可复现。

---

## 功能一览

| 页面 | 能力 |
|---|---|
| 总览驾驶舱 | 4 项 KPI（累计/今日/峰值/承载率）、30 天趋势、承载率排行、客源地 TOP10、渠道占比、**实时客流滚动列表** |
| 客流地图 | 中国地图 + 全国景点散点、按客流状态着色、关键字搜索定位、点击查看详情 |
| 分时客流 | 选定景点按小时聚合（平均/最高/最低），支持日期区间 |
| 销售分析 | 每日订单/游客/收入双轴图、渠道订单分布 |
| 告警中心 | 告警列表与筛选、一键处理、**新告警自动刷新** |
| 景点管理 | 景点列表、新增/编辑/删除（含坐标与容量） |

## 技术栈

| 层 | 技术 |
|---|---|
| 前端 | Vue 3.4（`<script setup>`）、Vue Router 4、Vite 5、Axios、ECharts 5、原生 EventSource |
| 后端 | Node 20、Express 4、Mongoose 8、compression、cors |
| 数据库 | MongoDB 8，**time-series collection**、`$facet`、`$geoNear`、`$text`、复合索引 |
| 工程 | npm workspaces 风格的双包结构、node:test 接口测试、GitHub Actions CI、PowerShell 一键启动 |

## 亮点实现

1. **时序集合**：`realtime_flow` 以 `timestamp` 为时间字段、`spot` 为元字段，配合 `{spot,timestamp}` 复合索引与 TTL。
2. **单次 `$facet` 出 5 组指标**：总览接口一次扫描得到累计/今日/峰值/渠道/客源地，避免 5 次聚合往返。
3. **SSE 实时推送**：模拟器每 4 秒写入客流并广播；承载率超阈值自动生成告警并推送；前端单例连接、断线自动重连。
4. **单端口交付**：Express 托管 `dist` + history 回退，一个端口跑完整系统；开发模式仍保留 Vite HMR。
5. **时区一致性**：所有日期按 `Asia/Shanghai` 解析与聚合，避免 UTC 偏移导致的"今天缺 8 小时"。

---

## 快速开始（Windows）

### 前置条件

- Node.js 18+（推荐 20）
- MongoDB 6/7/8（本地 27017，装为服务或用 `mongod` 启动均可）

### 一键启动

```bat
双击 一键启动.bat
```

脚本会依次：检查 Node/MongoDB → 安装依赖 → 构建前端 → 初始化数据（幂等）→ 启动 8081 → 健康检查 → 打开浏览器。

首次运行需联网安装依赖、生成 10.8 万条数据，耗时取决于网络与磁盘。

### 手动启动

```bash
# 1. 后端
cd backend
npm install
cp .env.example .env        # 可选，默认端口 3000
npm run seed                # 初始化数据（--drop 清库重灌）
npm start

# 2. 前端（开发模式，另开终端）
cd frontend
npm install
npm run dev                 # http://localhost:5173，/api 代理到 3000
```

生产模式：

```bash
cd frontend && npm run build     # 产物在 frontend/dist
cd ../backend && PORT=8081 npm start   # 访问 http://localhost:8081
```

### 其他脚本

| 脚本 | 作用 |
|---|---|
| `dev.bat` | 开发模式：后端 3000（热重载）+ 前端 5173（HMR） |
| `stop.bat` | 停止本项目 node 进程（不影响 MongoDB 服务） |
| `seed.bat` | 数据初始化，可选清库重灌 |
| `scripts/start.ps1 -Rebuild` | 强制重建前端后启动 |
| `scripts/start.ps1 -Reset` | 清库重灌数据后启动 |

## 项目结构

```
scenic-flow-system/
├── backend/
│   ├── src/
│   │   ├── config.js            # 环境配置（dotenv）
│   │   ├── db.js                # 连接 + 集合/索引/时序集合初始化
│   │   ├── app.js               # Express 装配（API + 静态托管 + SPA 回退）
│   │   ├── server.js            # 启动入口（含 SSE 长连接超时处理）
│   │   ├── models/index.js      # Mongoose 模型（显式绑定集合名）
│   │   ├── routes/              # health/catalog/flow/orders/analytics/alerts/stream
│   │   ├── services/
│   │   │   └── flowSimulator.js # 客流模拟 + SSE 广播 + 阈值告警
│   │   ├── seed/seed.js         # 数据生成（幂等）
│   │   └── lib/time.js          # Asia/Shanghai 日期工具
│   └── tests/api.test.js        # node:test 接口冒烟测试（11 项）
├── frontend/
│   ├── src/
│   │   ├── api/index.js         # axios 实例与响应解包
│   │   ├── composables/         # useChart / useRealtime（SSE 单例）
│   │   ├── views/               # 6 个页面
│   │   └── router/index.js      # 懒加载路由
│   └── public/geo/china.json    # 中国地图 GeoJSON
├── scripts/                     # start/dev/stop/seed PowerShell
├── docs/
│   ├── architecture.md          # 设计决策与取舍（重点）
│   └── api.md                   # 接口文档
└── .github/workflows/ci.yml     # 种子 + 测试 + 构建
```

## API 速览

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 健康检查（含各集合计数） |
| GET | `/api/parks` | 景区列表 |
| GET | `/api/spots/search` | 景点搜索（`$text`） |
| POST/PUT/DELETE | `/api/spots` | 景点增删改 |
| GET | `/api/flow/hourly` | 分时客流聚合 |
| GET | `/api/flow/near-points` | 周边景点（`$geoNear`） |
| GET | `/api/analytics/overview` | 总览 KPI（单次 `$facet`） |
| GET | `/api/analytics/trend` | 日趋势 |
| GET | `/api/orders/sales` `/channels` | 销售与渠道 |
| GET | `/api/alerts` · POST `/api/alerts/:id/handle` | 告警 |
| GET | `/api/stream/flow` | **SSE 实时推送** |

完整参数与示例见 [docs/api.md](docs/api.md)。

## 测试

```bash
cd backend
npm run seed          # 测试需要数据
npm test              # 11 项：健康检查、目录、客流、分析、订单、告警、SSE
```

CI 在 MongoDB 7 服务容器上执行：`npm ci` → 种子 → 测试 → 前端构建。

## 设计说明

架构取舍、数据模型选择、索引设计、SSE 稳定性处理、踩过的坑（时序集合重建、索引冲突、ECharts 渲染时序、时区偏移）都写在 [docs/architecture.md](docs/architecture.md)。

## 已知限制

- 无鉴权：写接口仅适合本机/内网演示；
- 客流为模拟数据，非真实预测；
- ECharts 全量引入（约 1MB），首屏要求更严时可改按需引入。
