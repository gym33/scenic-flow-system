<script setup>
import { ref, onMounted, watch } from 'vue';
import api from '../api';
import { useRealtime } from '../composables/useRealtime';

const list = ref([]);
const filter = ref('');
const loading = ref(false);
const error = ref('');

const { alertCount } = useRealtime();

// SSE 收到新告警时刷新列表
watch(alertCount, () => load());

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const url = filter.value ? `/alerts?status=${filter.value}` : '/alerts';
    const res = await api.get(url);
    list.value = res || [];
  } catch (e) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
}

async function handle(id) {
  if (!confirm('确认处理该告警？')) return;
  try {
    await api.post(`/alerts/${id}/handle`);
    await load();
  } catch (e) {
    alert('处理失败：' + e.message);
  }
}

function fmt(ts) {
  return ts ? new Date(ts).toLocaleString('zh-CN', { hour12: false }) : '-';
}

onMounted(load);
</script>

<template>
  <div class="card">
    <div class="form-row">
      <label>状态</label>
      <select v-model="filter" @change="load">
        <option value="">全部</option>
        <option value="open">未处理</option>
        <option value="handled">已处理</option>
      </select>
      <button class="btn" @click="load">刷新</button>
      <span class="muted" style="margin-left:auto">共 {{ list.length }} 条（实时推送会自动刷新）</span>
    </div>
  </div>
  <div v-if="error" class="error">{{ error }}</div>
  <div class="card">
    <div v-if="loading" class="loading">加载中...</div>
    <div v-else-if="!list.length" class="empty">暂无告警</div>
    <table v-else>
      <thead>
        <tr><th>级别</th><th>景区</th><th>景点</th><th>告警内容</th><th>触发规则</th><th>状态</th><th>时间</th><th>操作</th></tr>
      </thead>
      <tbody>
        <tr v-for="a in list" :key="a._id">
          <td><span class="tag" :class="'tag-' + a.level">{{ a.level === 'critical' ? '严重' : a.level === 'warning' ? '警告' : '提示' }}</span></td>
          <td>{{ a.park_name || '-' }}</td>
          <td>{{ a.spot_name || '-' }}</td>
          <td>{{ a.message }}</td>
          <td>{{ a.rule }}</td>
          <td><span class="tag" :class="'tag-' + a.status">{{ a.status === 'open' ? '未处理' : '已处理' }}</span></td>
          <td>{{ fmt(a.created_at) }}</td>
          <td>
            <button v-if="a.status === 'open'" class="btn btn-sm btn-primary" @click="handle(a._id)">处理</button>
            <span v-else class="muted">{{ fmt(a.handled_at) }}</span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
