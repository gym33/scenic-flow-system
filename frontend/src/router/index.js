import { createRouter, createWebHistory } from 'vue-router';

const routes = [
  { path: '/', name: 'dashboard', component: () => import('../views/Dashboard.vue'), meta: { title: '总览驾驶舱', icon: '📊' } },
  { path: '/map', name: 'map', component: () => import('../views/MapView.vue'), meta: { title: '客流地图', icon: '🗺️' } },
  { path: '/flow', name: 'flow', component: () => import('../views/FlowView.vue'), meta: { title: '分时客流', icon: '📈' } },
  { path: '/sales', name: 'sales', component: () => import('../views/SalesView.vue'), meta: { title: '销售分析', icon: '💰' } },
  { path: '/alerts', name: 'alerts', component: () => import('../views/Alerts.vue'), meta: { title: '告警中心', icon: '🚨' } },
  { path: '/spots', name: 'spots', component: () => import('../views/SpotsManage.vue'), meta: { title: '景点管理', icon: '🏞️' } },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

router.afterEach((to) => {
  document.title = `${to.meta.title || ''} - 景区客流分析系统`;
});

export default router;
