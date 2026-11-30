<script setup>
import { useRealtime } from './composables/useRealtime.js';
import { useRouter, useRoute } from 'vue-router';
import { computed } from 'vue';

const router = useRouter();
const route = useRoute();
const { connected, alertCount, clients } = useRealtime();
const currentTitle = computed(() => route.meta?.title || '');
</script>

<template>
  <div class="layout">
    <aside class="sidebar">
      <div class="logo">🏞️ 客流分析系统</div>
      <nav>
        <router-link to="/"><span>📊</span>总览驾驶舱</router-link>
        <router-link to="/map"><span>🗺️</span>客流地图</router-link>
        <router-link to="/flow"><span>📈</span>分时客流</router-link>
        <router-link to="/sales"><span>💰</span>销售分析</router-link>
        <router-link to="/alerts">
          <span>🚨</span>告警中心
          <span v-if="alertCount > 0" class="badge">{{ alertCount > 99 ? '99+' : alertCount }}</span>
        </router-link>
        <router-link to="/spots"><span>🏞️</span>景点管理</router-link>
      </nav>
    </aside>
    <div class="main">
      <header class="topbar">
        <h1>{{ currentTitle }}</h1>
        <div class="status">
          <span>
            <span class="live-dot" :class="connected ? 'on' : 'off'"></span>
            {{ connected ? '实时推送已连接' : '实时推送未连接' }}
          </span>
          <span v-if="clients > 0" class="muted">在线客户端 {{ clients }}</span>
        </div>
      </header>
      <main class="content">
        <router-view />
      </main>
    </div>
  </div>
</template>
