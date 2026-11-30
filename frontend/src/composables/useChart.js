import { ref, onMounted, onBeforeUnmount, nextTick } from 'vue';
import * as echarts from 'echarts';

// 统一主题色板
export const PALETTE = ['#5470c6', '#91cc75', '#fac858', '#ee6666', '#73c0de', '#3ba272', '#fc8452', '#9a60b4'];

/**
 * 通用 ECharts 封装：按容器 id 初始化，自动 resize / 销毁，支持空数据占位。
 * 用法：const { setOption } = useChart('my-chart');  <div id="my-chart" style="height:360px"></div>
 * 用 id 而非模板 ref，避免生产构建下 ref 绑定失效。
 */
export function useChart(id) {
  const chart = ref(null);
  let resizeHandler = null;

  const init = () => {
    if (chart.value) return;
    const el = document.getElementById(id);
    if (!el) return;
    chart.value = echarts.init(el);
  };

  const setOption = (option, opts = {}) => {
    if (!chart.value) init();
    if (!chart.value) return;
    chart.value.setOption(option, opts);
  };

  const showEmpty = (text = '暂无数据') => {
    if (!chart.value) init();
    chart.value?.clear();
    chart.value?.setOption({
      title: { text, left: 'center', top: 'center', textStyle: { color: '#999', fontSize: 14, fontWeight: 'normal' } },
    });
  };

  onMounted(() => {
    nextTick(() => {
      init();
      resizeHandler = () => chart.value?.resize();
      window.addEventListener('resize', resizeHandler);
    });
  });

  onBeforeUnmount(() => {
    if (resizeHandler) window.removeEventListener('resize', resizeHandler);
    chart.value?.dispose();
    chart.value = null;
  });

  return { chart, setOption, showEmpty };
}
