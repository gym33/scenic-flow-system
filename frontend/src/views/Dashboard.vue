<script setup>
import { ref, onMounted, nextTick } from 'vue';
import api from '../api';
import { useChart, PALETTE } from '../composables/useChart';
import { useRealtime } from '../composables/useRealtime';

const loading = ref(true);
const error = ref('');
const overview = ref({});
const trend = ref([]);

const trendChart = useChart('chart-trend');
const capacityChart = useChart('chart-capacity');
const originChart = useChart('chart-origin');
const channelChart = useChart('chart-channel');

const { flows, connected } = useRealtime();

function fmt(n) {
  if (n == null) return '0';
  if (n >= 10000) return (n / 10000).toFixed(1) + '万';
  return n.toLocaleString();
}

function renderTrend() {
  if (!trend.value.length) return trendChart.showEmpty();
  trendChart.setOption({
    tooltip: { trigger: 'axis' },
    grid: { left: 50, right: 20, top: 20, bottom: 30 },
    xAxis: { type: 'category', data: trend.value.map((d) => d.date.slice(5)), axisLabel: { fontSize: 11 } },
    yAxis: { type: 'value', axisLabel: { formatter: (v) => (v >= 10000 ? v / 10000 + '万' : v) } },
    series: [{
      type: 'line', data: trend.value.map((d) => d.flow), smooth: true,
      areaStyle: { opacity: 0.2 }, itemStyle: { color: PALETTE[0] },
    }],
  });
}

function renderCapacity() {
  const data = overview.value.capacityTop || [];
  if (!data.length) return capacityChart.showEmpty();
  capacityChart.setOption({
    tooltip: { trigger: 'axis', formatter: (p) => `${p[0].name}<br/>承载率: ${p[0].value}%` },
    grid: { left: 120, right: 30, top: 10, bottom: 20 },
    xAxis: { type: 'value', max: 100, axisLabel: { formatter: '{value}%' } },
    yAxis: { type: 'category', data: data.map((d) => d.name).reverse(), axisLabel: { fontSize: 11 } },
    series: [{
      type: 'bar', data: data.map((d) => d.ratio).reverse(),
      itemStyle: {
        color: (p) => (p.value >= 90 ? '#ff4d4f' : p.value >= 70 ? '#faad14' : '#52c41a'),
        borderRadius: [0, 4, 4, 0],
      },
      label: { show: true, position: 'right', formatter: '{c}%' },
    }],
  });
}

function renderOrigin() {
  const data = overview.value.origins || [];
  if (!data.length) return originChart.showEmpty();
  originChart.setOption({
    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    legend: { type: 'scroll', bottom: 0, textStyle: { fontSize: 11 } },
    series: [{
      type: 'pie', radius: ['40%', '65%'], center: ['50%', '45%'],
      data: data.map((d) => ({ name: d.origin, value: d.count })),
      label: { fontSize: 11 },
    }],
  });
}

function renderChannel() {
  const data = overview.value.channels || [];
  if (!data.length) return channelChart.showEmpty();
  channelChart.setOption({
    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    series: [{
      type: 'pie', radius: '60%', center: ['50%', '50%'],
      data: data.map((d) => ({ name: d.channel, value: d.count })),
      label: { formatter: '{b}\n{d}%' },
    }],
  });
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const [ov, tr] = await Promise.all([
      api.get('/analytics/overview?days=30'),
      api.get('/analytics/trend?days=30'),
    ]);
    overview.value = ov;
    trend.value = tr;
    loading.value = false;
    // 图表容器在 v-else 块中，需等 DOM 渲染完成后再初始化 ECharts
    await nextTick();
    renderTrend();
    renderCapacity();
    renderOrigin();
    renderChannel();
  } catch (e) {
    error.value = e.message;
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div v-if="error" class="error">加载失败：{{ error }} <button class="btn btn-sm" @click="load">重试</button></div>
  <div v-if="loading" class="loading">加载中...</div>

  <template v-else>
    <div class="grid grid-4">
      <div class="card kpi"><span class="label">30 天累计客流</span><span class="value">{{ fmt(overview.totalFlow) }}</span><span class="sub">共 {{ overview.records?.toLocaleString() }} 条记录</span></div>
      <div class="card kpi"><span class="label">今日客流</span><span class="value">{{ fmt(overview.todayFlow) }}</span><span class="sub">实时更新</span></div>
      <div class="card kpi"><span class="label">瞬时峰值</span><span class="value">{{ fmt(overview.peakFlow) }}</span><span class="sub">单点最高在园人数</span></div>
      <div class="card kpi"><span class="label">平均承载率</span><span class="value">{{ overview.avgLoadRatio }}%</span><span class="sub">未处理告警 {{ overview.alertCount }} 条</span></div>
    </div>

    <div class="grid grid-2">
      <div class="card">
        <h3>近 30 天客流趋势</h3>
        <div id="chart-trend" style="height: 320px"></div>
      </div>
      <div class="card">
        <h3>景区承载率排行</h3>
        <div id="chart-capacity" style="height: 320px"></div>
      </div>
    </div>

    <div class="grid grid-3">
      <div class="card">
        <h3>客源地分布 TOP10</h3>
        <div id="chart-origin" style="height: 300px"></div>
      </div>
      <div class="card">
        <h3>入园渠道分布</h3>
        <div id="chart-channel" style="height: 300px"></div>
      </div>
      <div class="card">
        <h3>实时客流推送 <span class="muted">(SSE)</span></h3>
        <div class="muted" style="margin-bottom:8px">
          <span class="live-dot" :class="connected ? 'on' : 'off'"></span>
          {{ connected ? '已连接，实时接收新客流' : '未连接' }}
        </div>
        <div v-if="!flows.length" class="empty" style="padding:20px">等待推送...</div>
        <div v-else class="ticker">
          <div v-for="f in flows" :key="f.id || f.timestamp" class="ticker-item">
            <span>{{ f.spot?.name }} <span class="tag" :class="'tag-' + f.status">{{ f.count }}人</span></span>
            <span class="ts">{{ new Date(f.timestamp).toLocaleTimeString() }}</span>
          </div>
        </div>
      </div>
    </div>
  </template>
</template>
