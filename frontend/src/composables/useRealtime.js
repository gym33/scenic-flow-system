import { ref, onMounted, onBeforeUnmount } from 'vue';

/**
 * SSE 实时客流订阅 —— 单例：全应用共享一个 EventSource 连接。
 * 后端 /api/stream/flow 推送事件：
 *   { type:'flow', spot:{...}, count, ratio, status, timestamp }
 *   { type:'alert', level, spot_name, message }
 *   { type:'meta', clients }
 *   { type:'connected' }
 */

// 模块级共享状态（所有组件共用同一份数据与连接）
const flows = ref([]);
const lastFlow = ref(null);
const alertCount = ref(0);
const connected = ref(false);
const clients = ref(0);
let source = null;
let refCount = 0;

function ensureStarted() {
  if (source) return;
  try {
    source = new EventSource('/api/stream/flow');
  } catch (e) {
    console.error('SSE 创建失败', e);
    return;
  }
  source.onopen = () => { connected.value = true; };
  source.onmessage = (ev) => {
    try {
      const data = JSON.parse(ev.data);
      if (data.type === 'flow') {
        lastFlow.value = data;
        flows.value.unshift(data);
        if (flows.value.length > 20) flows.value.pop();
      } else if (data.type === 'alert') {
        alertCount.value += 1;
      } else if (data.type === 'meta' || data.type === 'connected') {
        clients.value = data.clients || 0;
        connected.value = true;
      }
    } catch {
      /* ignore malformed */
    }
  };
  source.onerror = () => {
    connected.value = false;
    // EventSource 自动重连，这里只更新状态
  };
}

function ensureStopped() {
  if (refCount > 0) return;
  source?.close();
  source = null;
  connected.value = false;
}

export function useRealtime() {
  onMounted(() => {
    refCount += 1;
    ensureStarted();
  });
  onBeforeUnmount(() => {
    refCount -= 1;
    if (refCount <= 0) ensureStopped();
  });
  return { flows, lastFlow, alertCount, connected, clients };
}
