import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017',
  dbName: process.env.DB_NAME || 'scenic_flow',
  flowSimInterval: parseInt(process.env.FLOW_SIM_INTERVAL || '4000', 10),
  // 默认托管前端构建产物（相对仓库根；存在才生效，开发无 dist 时自动跳过）
  staticDir: process.env.STATIC_DIR || 'frontend/dist',
  isProd: process.env.NODE_ENV === 'production',
  backendRoot: path.resolve(__dirname, '..'),
  projectRoot: path.resolve(__dirname, '..', '..'),
};
