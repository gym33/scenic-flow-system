import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
});

// 统一响应解包：后端返回 { code, data, message }
api.interceptors.response.use(
  (res) => {
    const body = res.data;
    if (body && typeof body === 'object' && 'code' in body) {
      if (body.code >= 200 && body.code < 300) return body.data;
      return Promise.reject(new Error(body.message || `请求失败(${body.code})`));
    }
    return body;
  },
  (err) => {
    const msg = err.response?.data?.message || err.message || '网络错误';
    return Promise.reject(new Error(msg));
  }
);

export default api;
