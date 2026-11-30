<script setup>
import { ref, reactive, onMounted } from 'vue';
import api from '../api';

const list = ref([]);
const parks = ref([]);
const loading = ref(false);
const error = ref('');
const showForm = ref(false);
const editingId = ref('');

const form = reactive({
  code: '', name: '', park: '', category: '自然景观',
  lng: 116.4, lat: 39.9, capacity: 500, ticket_price: 0,
});

const CATEGORIES = ['自然景观', '人文景观', '演艺项目', '服务设施', '交通设施', '生态保育'];

function resetForm() {
  editingId.value = '';
  Object.assign(form, { code: '', name: '', park: parks.value[0]?._id || '', category: '自然景观', lng: 116.4, lat: 39.9, capacity: 500, ticket_price: 0 });
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const [s, p] = await Promise.all([api.get('/spots/search'), api.get('/parks')]);
    list.value = s || [];
    parks.value = p || [];
  } catch (e) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  resetForm();
  showForm.value = true;
}

function openEdit(spot) {
  editingId.value = spot._id;
  Object.assign(form, {
    code: spot.code, name: spot.name, park: spot.park?._id || spot.park,
    category: spot.category,
    lng: spot.location?.coordinates?.[0] || 116.4,
    lat: spot.location?.coordinates?.[1] || 39.9,
    capacity: spot.capacity?.instant || 500,
    ticket_price: spot.ticket_price || 0,
  });
  showForm.value = true;
}

async function save() {
  if (!form.code || !form.name || !form.park) {
    alert('编码、名称、景区必填');
    return;
  }
  const payload = {
    code: form.code, name: form.name, park: form.park, category: form.category,
    location: { type: 'Point', coordinates: [Number(form.lng), Number(form.lat)] },
    capacity: { instant: Number(form.capacity) },
    ticket_price: Number(form.ticket_price),
  };
  try {
    if (editingId.value) {
      await api.put(`/spots/${editingId.value}`, payload);
    } else {
      await api.post('/spots', payload);
    }
    showForm.value = false;
    await load();
  } catch (e) {
    alert('保存失败：' + e.message);
  }
}

async function remove(spot) {
  if (!confirm(`确认删除景点「${spot.name}」？`)) return;
  try {
    await api.delete(`/spots/${spot._id}`);
    await load();
  } catch (e) {
    alert('删除失败：' + e.message);
  }
}

onMounted(load);
</script>

<template>
  <div class="card">
    <div class="form-row">
      <button class="btn btn-primary" @click="openCreate">+ 新增景点</button>
      <button class="btn" @click="load">刷新</button>
      <span class="muted" style="margin-left:auto">共 {{ list.length }} 个景点</span>
    </div>
  </div>
  <div v-if="error" class="error">{{ error }}</div>
  <div class="card">
    <div v-if="loading" class="loading">加载中...</div>
    <div v-else-if="!list.length" class="empty">暂无数据</div>
    <table v-else>
      <thead>
        <tr><th>编码</th><th>名称</th><th>所属景区</th><th>类别</th><th>坐标</th><th>容量</th><th>票价</th><th>状态</th><th>操作</th></tr>
      </thead>
      <tbody>
        <tr v-for="s in list" :key="s._id">
          <td>{{ s.code }}</td>
          <td>{{ s.name }}</td>
          <td>{{ s.park?.name || '-' }}</td>
          <td>{{ s.category }}</td>
          <td class="muted">{{ s.location?.coordinates?.join(', ') }}</td>
          <td>{{ s.capacity?.instant }}</td>
          <td>¥{{ s.ticket_price }}</td>
          <td><span class="tag" :class="s.status === 'open' ? 'tag-normal' : 'tag-crowded'">{{ s.status }}</span></td>
          <td>
            <button class="btn btn-sm" @click="openEdit(s)">编辑</button>
            <button class="btn btn-sm btn-danger" @click="remove(s)" style="margin-left:4px">删除</button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>

  <div v-if="showForm" style="position:fixed;inset:0;background:rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;z-index:100" @click.self="showForm=false">
    <div class="card" style="width:480px">
      <h3>{{ editingId ? '编辑景点' : '新增景点' }}</h3>
      <div class="form-row"><label>编码</label><input v-model="form.code" style="flex:1" placeholder="如 BJ_GG_S5" /></div>
      <div class="form-row"><label>名称</label><input v-model="form.name" style="flex:1" /></div>
      <div class="form-row">
        <label>景区</label>
        <select v-model="form.park" style="flex:1">
          <option v-for="p in parks" :key="p._id" :value="p._id">{{ p.name }}</option>
        </select>
      </div>
      <div class="form-row">
        <label>类别</label>
        <select v-model="form.category" style="flex:1">
          <option v-for="c in CATEGORIES" :key="c" :value="c">{{ c }}</option>
        </select>
      </div>
      <div class="form-row"><label>经度</label><input type="number" step="0.0001" v-model.number="form.lng" style="flex:1" /><label>纬度</label><input type="number" step="0.0001" v-model.number="form.lat" style="flex:1" /></div>
      <div class="form-row"><label>瞬时容量</label><input type="number" v-model.number="form.capacity" style="flex:1" /><label>票价</label><input type="number" v-model.number="form.ticket_price" style="flex:1" /></div>
      <div style="text-align:right;margin-top:12px">
        <button class="btn" @click="showForm=false">取消</button>
        <button class="btn btn-primary" @click="save" style="margin-left:8px">保存</button>
      </div>
    </div>
  </div>
</template>
