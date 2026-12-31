<script setup lang="ts">
import { computed, ref } from "vue"
import TaskProgress from "@/features/weekly-report/components/TaskProgress.vue"
import { useRouter } from "vue-router"

import type { DashboardReport, DashboardGroupStats, DashboardMemberStats, DashboardSummary, DashboardTeamTask } from "@/features/dashboard/types"
import { isWorkTaskCompleted } from "@/features/dashboard/task-metrics"

import { currentTasks, partners, taskName, timing } from "../composables/useOverview"

const props = defineProps<{ menu: string[]; data: DashboardSummary; plans: DashboardTeamTask[]; planError: boolean }>()
const router = useRouter()
const taskMaximized = ref(false)
const maximized = ref(false)
const overviewDialog = ref<HTMLDialogElement>()
const detail = ref<HTMLDialogElement>()
const active = ref(0)
const team = ref<DashboardGroupStats>()
const person = ref<DashboardMemberStats>()
const task = ref<DashboardTeamTask>()
const filter = ref("全部")
const members = computed(() => props.data.member_stats.filter(m => !team.value ||
  (team.value.group_id ? m.group_id === team.value.group_id : m.group_name === team.value.group_name)))
const work = computed(() => currentTasks(props.data))
const time = computed(() => timing(props.data))
const reports = computed(() => props.data.reports.filter(r => r.employee_id === person.value?.employee_id &&
  r.period_start.slice(0,10) === props.data.period.start && r.period_end.slice(0,10) === props.data.period.end))
const items = computed(() => {
  if (person.value) return work.value.filter(t => t.employee_id === person.value?.employee_id)
  if (active.value === 1) {
    const { overdue, todayTasks } = time.value
    if (filter.value === "逾期") return overdue
    if (filter.value === "今日到期") return todayTasks
    return [...overdue, ...todayTasks]
  }
  if (active.value === 3) return props.data.team_output_items ?? work.value.filter(t => t.output_description)
  if (active.value === 4) return props.plans
  if (active.value === 5) return work.value.filter(t => partners(t).length)
  return work.value.filter(t => filter.value === "全部" || t.group_name === filter.value)
})

function roleLabel(report: DashboardReport) {
  return "role_name" in report && typeof report.role_name === "string" ? report.role_name : report.role_code
}
function open(index: number, group?: DashboardGroupStats) {
  active.value = index
  filter.value = "全部"
  team.value = group
  person.value = undefined
  if (!overviewDialog.value?.open) overviewDialog.value?.showModal()
  if (overviewDialog.value) overviewDialog.value.scrollTop = 0
}
function inspect(t: DashboardTeamTask) {
  task.value = t
  detail.value?.showModal()
}
// 多职位员工以任务所属的 report_id 为准，不能用按人去重的首条报告替代。
function readReport(reportId: string) {
  if (reportId) void router.push({ name: "weekly-report-detail", params: { reportId } })
}
function status(t: DashboardTeamTask) {
  if (isWorkTaskCompleted(t)) return t.on_time_status === "late" ? "延期完成" : "已完成"
  if (time.value.overdue.includes(t)) return "逾期"
  if (time.value.todayTasks.includes(t)) return "今日到期"
  return t.planned_completion_date ? "进行中" : "待排期"
}
defineExpose({ open, inspect })
</script>
<template>
  <dialog ref="overviewDialog" class="overview-dialog" :class="{maximized}" @close="maximized=false" aria-label="总览明细">
    <header><div class="tabs"><button v-for="(name,i) in menu" :key="name" :class="{selected:i===active}" @click="open(i)">{{ name }}</button></div>
      <button class="maximize" @click="maximized=!maximized">{{ maximized?'退出全屏':'全屏查看' }}</button>
      <button aria-label="关闭明细" @click="overviewDialog?.close()">×</button>
    </header>
    <template v-if="active===0 && !person">
      <h2>本周人员与团队任务</h2>
      <div class="groups">
        <button v-for="g in data.group_stats" :key="g.group_id || g.group_name" :class="{selected:g===team}" @click="team=g">
          <strong>{{ g.group_name }}　{{ g.task_count ? Math.round(g.completion_rate)+'%' : '—' }}</strong>
          <span>{{ g.member_count }} 人 · {{ g.task_count }} 项任务</span>
          <span>完成 {{ g.completed_task_count }} · 进行中 {{ g.in_progress_task_count }} · 风险 {{ g.risk_task_count }}</span>
        </button>
      </div>
      <button v-for="m in members" :key="m.employee_id" class="row" @click="person=m">
        <strong>{{ m.employee_name }} · {{ m.role_name }}</strong><span>{{ m.group_name }}</span>
        <span>{{ m.task_count }} 项任务 · 完成 {{ m.completed_task_count }} · 风险 {{ m.risk_task_count }}</span>
        <b>查看周报 ›</b>
      </button>
      <p v-if="!members.length">暂无成员</p>
    </template>
    <template v-else>
      <template v-if="person">
        <button class="link" @click="person=undefined">‹ 返回团队</button>
        <h2>{{ person.employee_name }} · 本周周报</h2>
        <p>{{ person.group_name }}　{{ person.role_name }}　{{ person.task_count }} 项任务</p>
        <button v-for="r in reports" :key="r.id" class="link" @click="readReport(r.id)">
          查看{{ person.employee_name }}的完整周报{{ reports.length > 1 ? '（'+roleLabel(r)+'）' : '' }} ›
        </button>
        <p v-if="!reports.length && !items.length">该成员本周暂无周报记录</p>
      </template>
      <h2 v-else>{{ menu[active] }} · {{ items.length }} 项</h2>
      <div v-if="active===1 || active===2" class="tabs">
        <button v-for="f in active===1 ? ['全部','逾期','今日到期'] : ['全部',...data.group_stats.map(g=>g.group_name)]" :key="f" :class="{selected:filter===f}" @click="filter=f">{{ f }}</button>
      </div>
      <p v-if="active===4 && planError">下周计划加载失败，请重新加载总览。</p>
      <p v-else-if="!items.length && (!person || reports.length)">暂无对应任务</p>
      <button v-for="t in items" :key="t.id" class="row" @click="inspect(t)">
        <strong>{{ active===3 ? t.output_description : taskName(t) }}</strong>
        <span>{{ t.employee_name }}{{ active===5 ? ' ↔ '+t.collaborator_names : '' }}</span>
        <span>{{ t.planned_completion_date ? t.planned_completion_date + ' · ' : '' }}{{ status(t) }}</span>
        <TaskProgress class="task-progress" :percent="t.progress_percent" />
      </button>
    </template>
  </dialog>
  <dialog ref="detail" class="detail" :class="{maximized:taskMaximized}" @close="taskMaximized=false" aria-label="任务详情">
    <template v-if="task">
      <header><h2>{{ taskName(task) }}</h2><button class="maximize" @click="taskMaximized=!taskMaximized">{{ taskMaximized?'退出全屏':'全屏查看' }}</button><button aria-label="关闭任务" @click="detail?.close()">×</button></header>
      <p>{{ task.group_name }} · {{ task.employee_name }}　{{ status(task) }}</p>
      <TaskProgress :percent="task.progress_percent" />
      <dl>
        <dt>计划日期</dt><dd>{{ task.planned_completion_date || "待排期" }}</dd>
        <dt>工作内容</dt><dd>{{ task.work_content || task.progress_text || "—" }}</dd>
        <dt>输出成果</dt><dd>{{ task.output_description || "—" }}</dd>
        <dt>协作人</dt><dd>{{ task.collaborator_names || "—" }}</dd>
        <dt>延期原因</dt><dd>{{ task.delay_reason || "—" }}</dd>
        <dt>下一步</dt><dd>{{ task.next_action || "—" }}</dd>
      </dl>
      <button v-if="task.report_id" class="link" @click="readReport(task.report_id)">查看{{ task.employee_name }}的完整周报 ›</button>
    </template>
  </dialog>
</template>
<style scoped src="./OverviewDetails.css"></style>
