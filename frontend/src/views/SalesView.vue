<script setup>
import { ref, onMounted } from 'vue';
import api from '../api';
import { useChart, PALETTE } from '../composables/useChart';

const start = ref('');
const end = ref('');
const sales = ref([]);
const channels = ref([]);
const loading = ref(false);

const salesChart = useChart('chart-sales');
const channelChart = useChart('chart-sales-channel');

function fmtDate(d) { return d.toISOString().slice(0, 10); }

function renderSales() {
  if (!sales.value.length) return salesChart.showEmpty();
  salesChart.setOption({
    tooltip: { trigger: 'axis' },
    legend: { data: ['订单数', '游客数', '收入'], top: 0 },
    grid: { left: 60, right: 60, top: 40, bottom: 30 },
    xAxis: { type: 'category', data: sales.value.map((d) => d.date.slice(5)), axisLabel: { fontSize: 11 } },
    yAxis: [
      { type: 'value', name: '数量' },
      { type: 'value', name: '收入(元)', axisLabel: { formatter: (v) => (v >= 10000 ? v / 10000 + '万' : v) } },
    ],
    series: [
      { name: '订单数', type: 'bar', data: sales.value.map((d) => d.orders), itemStyle: { color: PALETTE[0] } },
      { name: '游客数', type: 'bar', data: sales.value.map((d) => d.tourists), itemStyle: { color: PALETTE[1] } },
      { name: '收入', type: 'line', yAxisIndex: 1, data: sales.value.map((d) => d.revenue), smooth: true, itemStyle: { color: PALETTE[2] } },
    ],
  });
}

function renderChannel() {
  if (!channels.value.length) return channelChart.showEmpty();
  channelChart.setOption({
    tooltip: { trigger: 'item', formatter: '{b}<br/>订单: {c} ({d}%)' },
    legend: { bottom: 0, textStyle: { fontSize: 11 } },
    series: [{
      type: 'pie', radius: ['35%', '60%'], center: ['50%', '45%'],
      data: channels.value.map((c) => ({ name: c.channel, value: c.orders })),
      label: { formatter: '{b}\n{d}%' },
    }],
  });
}

async function load() {
  loading.value = true;
  try {
    const [s, c] = await Promise.all([
      api.get(`/orders/sales?start=${start.value}&end=${end.value}`),
      api.get(`/orders/channels?start=${start.value}&end=${end.value}`),
    ]);
    sales.value = s || [];
    channels.value = c || [];
    renderSales();
    renderChannel();
  } catch (e) {
    console.error(e);
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  const today = new Date();
  const ago = new Date();
  ago.setDate(today.getDate() - 30);
  start.value = fmtDate(ago);
  end.value = fmtDate(today);
  load();
});
</script>

<template>
  <div class="card">
    <div class="form-row">
      <label>起</label><input type="date" v-model="start" />
      <label>止</label><input type="date" v-model="end" />
      <button class="btn btn-primary" :disabled="loading" @click="load">{{ loading ? '加载中' : '查询' }}</button>
    </div>
  </div>
  <div class="grid grid-2">
    <div class="card">
      <h3>每日销售</h3>
      <div id="chart-sales" style="height: 380px"></div>
    </div>
    <div class="card">
      <h3>渠道订单分布</h3>
      <div id="chart-sales-channel" style="height: 380px"></div>
    </div>
  </div>
</template>
