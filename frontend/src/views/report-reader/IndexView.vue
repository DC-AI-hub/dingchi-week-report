<script setup lang="ts">
import { computed, ref, watch } from "vue"
import { useReader } from "./composables/useReader"
import ReaderBody from "./components/ReaderBody.vue"

import { useOrganization } from "./composables/useOrganization"
import { useReadingMode } from "./composables/useReadingMode"

const { department, groupRows, collapsed, toggle, unavailable } = useOrganization()
const { fullscreen, toggleScreen } = useReadingMode()
const { size, focus, tracking, expanded, ready, preferenceError, month, person, visible, selected, detail, loading, busy, search, filter, error, warning,
  read, mark, markAll, unreadCount, select, load } = useReader(department)
const groups = computed(() => groupRows(visible.value))
// 路径仍用于检索和区分同名部门，仅展示末级名称。
const shortName = (path: string) => path.split(" / ").pop() || path
const allCollapsed = computed(() => groups.value.every(([name]) => collapsed.value.has(name)))
function toggleAll() {
  const hide = !allCollapsed.value
  for (const [name] of groups.value) {
    if (hide) collapsed.value.add(name)
    else collapsed.value.delete(name)
  }
}
const ordered = computed(() => groups.value.flatMap(([,rows])=>rows))
const index = computed(() => ordered.value.findIndex(row=>row.employee_id===selected.value))
watch(person, row => { if (row) collapsed.value.delete(department(row)) })
watch(search, () => collapsed.value.clear())
const exceptions = ref(false)
</script>

<template>
  <section class="dashboard-card reader" :class="{fullscreen}" :style="{'--reading-size':size+'px'}">
    <header>
      <h1>月报预览</h1>
      <template v-if="person">
        <h2>{{ person.employee_name }}</h2>
        <small>{{ shortName(department(person)) }} · {{ person.role_name }}</small>
      </template>
      <nav class="modes">
        <button :disabled="!ready" :aria-pressed="!tracking" @click="tracking=false">按周查看</button>
        <button :disabled="!ready" :aria-pressed="tracking" @click="tracking=true">任务追踪</button>
      </nav>
      <label><input v-model="exceptions" type="checkbox" />仅看异常</label>
      <label><input :disabled="!ready" v-model="expanded" type="checkbox" />展开正文</label>
      <input v-model="month" type="month" aria-label="所属月份" @change="load()" />
      <select aria-label="正文字号" :disabled="!ready" v-model.number="size">
        <option value="14">小号字</option><option value="16">标准字</option><option value="18">大号字</option>
      </select>
      <button class="ghost-button" :disabled="!ready" @click="focus=!focus">{{ focus?'显示组织架构':'隐藏组织架构' }}</button>
      <button class="primary-button" @click="toggleScreen">{{ fullscreen?'退出全屏':'全屏查看' }}</button>
    </header>
    <p v-if="preferenceError" role="alert">{{ preferenceError }}</p>
    <p v-if="warning">{{ warning }}</p>
    <div class="workspace">
      <aside v-show="!focus">
        <div class="org-heading">
          <h2>组织架构</h2>
          <button v-if="groups.length" type="button" @click="toggleAll">
            {{ allCollapsed ? '展开全部' : '收起全部' }}
          </button>
        </div>
        <p v-if="unavailable">组织加载失败，暂按人员显示</p>
        <input v-model="search" type="search" aria-label="搜索部门、姓名或职位" placeholder="搜索部门、姓名或职位" />
        <div class="choices">
          <button v-for="label in ['全部','未读','未完成']" :key="label"
            :aria-pressed="filter===label" @click="filter=label">{{ label }}</button>
        </div>
        <div class="org-heading">
          <small>本月未读 {{ unreadCount }} 人</small>
          <button :disabled="loading || !unreadCount" @click="markAll">本月全部已读</button>
        </div>
        <small>人员 {{ visible.length }} · 已完成周数 / 已有周数</small>
        <div class="members">
          <div v-for="[name,rows] in groups" :key="name">
            <button class="department" :aria-expanded="!collapsed.has(name)" @click="toggle(name)">
              <span>{{ collapsed.has(name)?'▸':'▾' }} {{ shortName(name) }}</span><b>{{ rows.length }}</b>
            </button>
            <div v-show="!collapsed.has(name)">
          <button v-for="row in rows" :key="row.employee_id" :aria-pressed="selected===row.employee_id"
            :disabled="loading" @click="select(row.employee_id)">
            <span>{{ row.employee_name }} <small :class="{seen:read(row)}">{{ read(row)?'已读':'未读' }}</small><small>{{ row.role_name }}</small></span>
            <b>{{ row.completed_count }}/{{ row.week_count }}</b>
          </button>
            </div>
          </div>
          <p v-if="!loading && !visible.length">没有匹配的人员</p>
        </div>
      </aside>
      <div class="content">
        <p v-if="loading || busy" role="status">正在加载{{ loading?'人员':'月报' }}…</p>
        <p v-else-if="error" role="alert">{{ error }} <button class="ghost-button" @click="person?select(selected):load()">重试</button></p>
        <ReaderBody v-else-if="detail" :key="selected" :data="detail"  :tracking="tracking"
          :exceptions="exceptions" :expanded="expanded">
          <div v-if="person" class="step">
            <button :disabled="index<=0" @click="select(ordered[index-1].employee_id)">上一人</button>
            <button :disabled="index+1>=ordered.length" @click="select(ordered[index+1].employee_id)">下一人</button>
            <button :class="{seen:read(person)}" @click="mark(person)" :title="read(person)?'点击标为未读':'点击标为已读'">{{ read(person)?'已读':'标为已读' }}</button>
          </div>
        </ReaderBody>
        <p v-else>{{ !month?'请选择月份':visible.length?'请从人员列表选择成员':'没有符合条件的周报' }}</p>
      </div>
    </div>
  </section>
</template>
<style scoped src="./IndexView.css"></style>
