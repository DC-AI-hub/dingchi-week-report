<script setup lang="ts">
import MonthlyGoal from "@/features/monthly-plan/components/MonthlyGoal.vue"
import { computed, ref, watch } from "vue"
import type { MonthDetail } from "@/features/monthly-weekly-report/types"
import { periods, groupTasks, type ReadingTask } from "@/features/monthly-weekly-report/reading"
import ScrollableTabs from "@/components/navigation/ScrollableTabs.vue"
import TaskProgress from "@/features/weekly-report/components/TaskProgress.vue"
import TaskDetail from "./TaskDetail.vue"

import ColumnSettings from "./ColumnSettings.vue"
import { useColumns, fieldValue } from "../composables/useColumns"
import { useTopScroll } from "../composables/useTopScroll"

const { settings, columns, width, editing, apply, saving, failed } = useColumns()
const props = defineProps<{data:MonthDetail;tracking:boolean;exceptions:boolean;expanded:boolean}>()
const role = ref(props.data.monthly_parts[0]?.role_code || "")
const periodsForRole = computed(() => periods(props.data,role.value))
const customer = ref("")
const customerName = (task:ReadingTask) => task.customer?.trim() || "未分配客户"
const customers = computed(() => {
  const tasks = periodsForRole.value.flatMap(block => block.tasks)
  // 旧月度快照可能只有客户名，只有名称唯一时才关联到已有客户 ID。
  const ids = new Map<string, Set<string>>()
  for (const task of tasks) {
    if (!task.customerId) continue
    const name = customerName(task)
    if (!ids.has(name)) ids.set(name,new Set())
    ids.get(name)!.add(task.customerId)
  }
  const keys = new Map<ReadingTask,string>()
  const labels = new Map<string,string>()
  for (const task of tasks) {
    const name = customerName(task)
    const matches = ids.get(name)
    const id = task.customerId || (matches?.size === 1 && task.customer?.trim() ? [...matches][0] : undefined)
    const key = id ? "id:"+id : "name:"+name
    keys.set(task,key)
    labels.set(key,name)
  }
  return { keys, tabs:[{id:"",name:"全部客户"}, ...Array.from(labels,([id,name]) => ({id,name}))] }
})
const blocks = computed(() => periodsForRole.value.map(block => ({
  ...block,
  tasks: block.tasks.filter(task => !customer.value || customers.value.keys.get(task) === customer.value),
})))
watch(role, () => { customer.value = "" })
const plan = computed(() => blocks.value[0].tasks)
const groups = computed(() => groupTasks(blocks.value).filter(g =>
  !props.exceptions || g.cells.some(cell => cell.some(t => t.alert))))
const body = ref<HTMLElement>()
const { topBar, overflow, fromTop, fromBody } = useTopScroll(body)
const current = ref<ReadingTask>()
function jump(i:number) {
  const target = body.value?.querySelectorAll("section")[i]
  if (target && body.value) body.value.scrollTop = target.offsetTop
}
watch([role,customer,()=>props.tracking,()=>props.exceptions], () => body.value?.scrollTo(0,0))
</script>
<template>
  <div class="tools">
    <select v-if="data.monthly_parts.length>1" v-model="role" aria-label="职位">
      <option v-for="p in data.monthly_parts" :key="p.role_code" :value="p.role_code">{{ p.role_name }}</option>
    </select>
    <span>月度任务 <b>{{ plan.length }}</b></span>
    <span>已完成 <b>{{ plan.filter(t=>t.complete).length }}</b></span>
    <span>需关注 <b title="延期或有原因说明">{{ plan.filter(t=>t.alert).length }}</b></span>
    <template v-if="!tracking">
    <button v-for="(block,i) in blocks" :key="i" :title="block.date" @click="jump(i)">{{ block.title }}</button>
    </template>
    <button v-if="!tracking" @click="failed=false;editing=true">列设置</button>

    <slot />
  </div>
  <ScrollableTabs v-if="customers.tabs.length>2" v-model="customer" :items="customers.tabs" aria-label="按客户筛选任务" />
  <ColumnSettings v-if="editing" :saving="saving" :failed="failed" :settings="settings" @close="editing=false" @apply="apply" />
  <div v-show="overflow>0" ref="topBar" class="top-bar" tabindex="0" role="region"
    aria-label="横向滚动表格" @scroll="fromTop">
    <div :style="{width:'calc(100% + '+overflow+'px)'}"></div>
  </div>
  <div ref="body" class="scroll" @scroll="fromBody" :data-density="settings.density" :class="{compact:!expanded}">
    <template v-if="tracking">

      <table v-if="groups.length" class="tracking" :style="{minWidth:(blocks.length+1)*155+'px'}">
        <thead><tr><th title="按同一职位、客户和任务名称归组，点击单元格查看明细">客户 / 任务</th><th v-for="b in blocks" :key="b.title">{{ b.title }}<small :title="b.date">{{ b.date.replace(/\d{4}-(\d{2}-\d{2})/g,'$1') }}</small></th></tr></thead>
        <tbody><tr v-for="(g,i) in groups" :key="i">
          <td>{{ g.first.customer }}<small>{{ g.first.name || g.first.content }}</small></td>
          <td v-for="(cell,j) in g.cells" :key="j">
            <button v-for="(t,k) in cell" :key="k" :class="{alert:t.alert}" @click="current=t">
              <TaskProgress :percent="t.percent" />
              <small v-if="t.alert || t.percent == null">{{ t.status }}</small>
              <span>{{ (j?t.progress:t.output) || t.content || t.name }}</span>
            </button>
            <template v-if="!cell.length">—</template>
          </td>
        </tr></tbody>
      </table>
      <p v-else>暂无匹配任务</p>
    </template>
    <template v-else>
      <section v-for="block in blocks" :key="block.title">
        <h3>{{ block.title }}　{{ block.date }} <b v-if="!customer && block.risk" class="alert">有阻塞</b></h3>
        <template v-if="!customer && (!exceptions || block.risk)">
          <template v-for="(note,n) in block.notes.filter(Boolean)" :key="n">
            <MonthlyGoal v-if="block.title==='月度计划'" readonly :value="note || ''"/>
            <p v-else>{{ note }}</p>
          </template>
        </template>
        <table v-if="block.tasks.some(t=>!exceptions || t.alert)" class="tasks"
          :style="{minWidth:width+'px'}">
          <colgroup><col v-for="c in columns" :key="c.key" :style="{width:c.width/width*100+'%'}"></colgroup>
          <thead><tr><th v-for="c in columns" :key="c.key" :class="{pinned:c.key===settings.pinned}">{{ c.label }}</th></tr></thead>
          <tbody><tr v-for="(t,k) in block.tasks.filter(t=>!exceptions || t.alert)" :key="k"
            tabindex="0" @click="current=t" @keydown.enter="current=t">
            <td v-for="c in columns" :key="c.key" :data-label="c.label"
              :class="{pinned:c.key===settings.pinned,alert:c.key==='percent' && t.alert}">
              <template v-if="c.key==='percent'">
                <TaskProgress :percent="t.percent" /><small>{{ t.status }}</small>
              </template>
              <template v-else-if="c.key==='name' && !columns.some(col=>col.key==='content')">
                <span>{{ t.name || t.content || '—' }}</span><small v-if="expanded && t.name">{{ t.content }}</small>
              </template>
              <span v-else>{{ fieldValue(t,c.key) }}</span>
            </td>
          </tr></tbody>
        </table>
        <p v-else>{{ exceptions?'无匹配的异常任务':'暂无任务明细' }}</p>
      </section>
    </template>
  </div>
  <TaskDetail v-if="current" :task="current" @close="current=undefined" />
</template>
<style scoped src="./ReaderBody.css"></style>
