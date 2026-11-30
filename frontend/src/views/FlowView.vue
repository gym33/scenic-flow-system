<script setup>
import { ref, onMounted, computed } from 'vue';
import api from '../api';
import { useChart, PALETTE } from '../composables/useChart';

const spots = ref([]);
const selectedSpot = ref('');
const start = ref('');
const end = ref('');
const data = ref([]);
const loading = ref(false);

const chart = useChart('chart-flow');

const selectedInfo = computed(() => spots.value.find((s) => s._id === selectedSpot.value));

function fmtDate(d) {
  return d.toISOString().slice(0, 10);
}

function render() {
  if (!data.value.length) return chart.showEmpty();
  chart.setOption({
    tooltip: { trigger: 'axis' },
    legend: { data: ['平均', '最高', '最低'], top: 0 },
    grid: { left: 50, right: 20, top: 40, bottom: 30 },
    xAxis: { type: 'category', data: data.value.map((d) => d.hour + ':00') },
    yAxis: { type: 'value', name: '人数' },
    series: [
      { name: '平均', type: 'bar', data: data.value.map((d) => d.avg), itemStyle: { color: PALETTE[0] } },
      { name: '最高', type: 'line', data: data.value.map((d) => d.max), smooth: true, itemStyle: { color: PALETTE[3] } },
      { name: '最低', type: 'line', data: data.value.map((d) => d.min), smooth: true, itemStyle: { color: PALETTE[1] } },
    ],
  });
}

async function load() {
  if (!selectedSpot.value) return;
  loading.value = true;
  try {
    const res = await api.get(`/flow/hourly?spotId=${selectedSpot.value}&start=${start.value}&end=${end.value}`);
    data.value = res || [];
    render();
  } catch (e) {
    data.value = [];
    chart.showEmpty('加载失败：' + e.message);
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  const today = new Date();
  const weekAgo = new Date();
  weekAgo.setDate(today.getDate() - 7);
  start.value = fmtDate(weekAgo);
  end.value = fmtDate(today);
  const list = await api.get('/spots/search');
  spots.value = list || [];
  if (spots.value.length) {
    selectedSpot.value = spots.value[0]._id;
    await load();
  }
});
</script>

<template>
  <div class="card">
    <div class="form-row">
      <label>景点</label>
      <select v-model="selectedSpot" style="width:260px" @change="load">
        <option v-for="s in spots" :key="s._id" :value="s._id">{{ s.name }}（{{ s.park?.name }}）</option>
      </select>
      <label>起</label>
      <input type="date" v-model="start" />
      <label>止</label>
      <input type="date" v-model="end" />
      <button class="btn btn-primary" :disabled="loading" @click="load">{{ loading ? '加载中' : '查询' }}</button>
      <span class="muted" style="margin-left:auto" v-if="selectedInfo">瞬时容量 {{ selectedInfo.capacity?.instant }} 人</span>
    </div>
  </div>
  <div class="card">
    <h3>分时客流（{{ start }} ~ {{ end }}）</h3>
    <div id="chart-flow" style="height: 420px"></div>
  </div>
</template>
