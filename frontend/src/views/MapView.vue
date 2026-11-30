<script setup>
import { ref, onMounted } from 'vue';
import * as echarts from 'echarts';
import api from '../api';

const spots = ref([]);
const points = ref([]);
const keyword = ref('');
const totalSpots = ref(0);
const selectedSpot = ref(null);
const dialogVisible = ref(false);

const CENTER = [116.3972, 39.9173]; // 北京
const MAX_DIST = 2000000; // 2000km，覆盖全国主要景区

let mapChart = null;
let mapReady = false;
let mapLoading = null;

async function ensureChinaMap() {
  if (mapReady) return;
  if (!mapLoading) {
    mapLoading = fetch('/geo/china.json')
      .then((r) => r.json())
      .then((geo) => {
        echarts.registerMap('china', geo);
        mapReady = true;
      })
      .catch((e) => console.error('地图加载失败', e));
  }
  await mapLoading;
}

function render() {
  if (!mapChart || !mapReady) return;
  const scatterData = points.value.map((p) => ({
    name: p.spot?.name || '未知',
    value: [...p.location.coordinates, p.count || 0],
    type: 'spot',
    itemStyle: { color: p.status === 'full' ? '#ff4d4f' : p.status === 'crowded' ? '#faad14' : '#52c41a' },
  }));
  mapChart.setOption({
    backgroundColor: '#fff',
    tooltip: {
      trigger: 'item',
      formatter: (params) => {
        if (!params.data) return params.name;
        if (params.data.type === 'spot') {
          return `${params.name}<br/>客流: ${params.value[2]} 人<br/>状态: ${params.data.status || 'normal'}`;
        }
        return params.name;
      },
    },
    geo: {
      map: 'china',
      roam: true,
      zoom: 1.2,
      center: CENTER,
      label: { show: false },
      itemStyle: { areaColor: '#e8f4ff', borderColor: '#99bbd8' },
      emphasis: { label: { show: true }, itemStyle: { areaColor: '#c6e2ff' } },
    },
    series: [{
      type: 'scatter',
      coordinateSystem: 'geo',
      data: scatterData,
      symbolSize: (val) => Math.max(8, Math.min(30, Math.sqrt(val[2] || 1) * 2)),
    }],
  });
}

async function loadPoints() {
  try {
    const [pt, all] = await Promise.all([
      api.get(`/flow/near-points?lng=${CENTER[0]}&lat=${CENTER[1]}&max=${MAX_DIST}`),
      api.get('/spots/search'),
    ]);
    points.value = pt || [];
    spots.value = all || [];
    totalSpots.value = spots.value.length;
    render();
  } catch (e) {
    console.error(e);
  }
}

async function search() {
  try {
    const url = keyword.value ? `/spots/search?name=${encodeURIComponent(keyword.value)}` : '/spots/search';
    const res = await api.get(url);
    spots.value = res || [];
    totalSpots.value = spots.value.length;
    if (keyword.value && spots.value.length) {
      const s = spots.value[0];
      if (s.location?.coordinates) {
        mapChart?.setOption({ geo: { center: s.location.coordinates, zoom: 4 } });
      }
    } else {
      mapChart?.setOption({ geo: { center: CENTER, zoom: 1.2 } });
    }
  } catch (e) {
    console.error(e);
  }
}

function onChartClick(params) {
  if (params?.data?.type === 'spot') {
    const spot = spots.value.find((s) => s.name === params.data.name);
    if (spot) {
      selectedSpot.value = spot;
      dialogVisible.value = true;
    }
  }
}

onMounted(async () => {
  mapChart = echarts.init(document.getElementById('map-container'));
  mapChart.on('click', onChartClick);
  await ensureChinaMap();
  await loadPoints();
  window.addEventListener('resize', () => mapChart?.resize());
});
</script>

<template>
  <div>
    <div class="card">
      <div class="form-row">
        <input v-model="keyword" placeholder="搜索景点（如：故宫、西湖）" style="width:280px" @keyup.enter="search" />
        <button class="btn btn-primary" @click="search">搜索</button>
        <button class="btn" @click="keyword=''; search()">重置</button>
        <span class="muted" style="margin-left:auto">共 {{ totalSpots }} 个景点，{{ points.length }} 个监测点</span>
      </div>
    </div>
    <div class="card">
      <div id="map-container" style="height: 600px; width: 100%"></div>
    </div>

    <div v-if="dialogVisible" style="position:fixed;inset:0;background:rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;z-index:100" @click.self="dialogVisible=false">
      <div class="card" style="width:420px">
        <h3>{{ selectedSpot?.name }}</h3>
        <p style="margin:6px 0"><b>景区：</b>{{ selectedSpot?.park?.name }}</p>
        <p style="margin:6px 0"><b>类别：</b>{{ selectedSpot?.category }}</p>
        <p style="margin:6px 0"><b>位置：</b>{{ selectedSpot?.location?.coordinates?.join(', ') }}</p>
        <p style="margin:6px 0"><b>介绍：</b>{{ selectedSpot?.description }}</p>
        <div style="text-align:right;margin-top:12px">
          <button class="btn" @click="dialogVisible=false">关闭</button>
        </div>
      </div>
    </div>
  </div>
</template>
