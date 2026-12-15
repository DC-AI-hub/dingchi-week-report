import { computed, ref, watch } from "vue"

import { useAuthStore } from "@/features/auth/store"
import { getDashboardNextWeek, getDashboardSummary } from "@/features/dashboard/api"
import type { DashboardSummary, DashboardTeamTask } from "@/features/dashboard/types"
import { useDashboardStore } from "@/features/dashboard/store"
import { isWorkTaskCompleted } from "@/features/dashboard/task-metrics"

export function shift(start: string, weeks: number) {
  const date = new Date(start.slice(0, 10) + "T00:00:00Z")
  date.setUTCDate(date.getUTCDate() + 7 * weeks)
  return date.toISOString().slice(0, 10)
}

export function currentTasks(s: DashboardSummary) {
  return s.team_work_tasks ?? s.team_tasks.filter(t => t.report_period_start === s.period.start)
}

export const partners = (t: DashboardTeamTask) =>
  (t.collaborator_names || "").split(/[、,，;/；]/).map(v => v.trim()).filter(Boolean)

export function taskName(t: DashboardTeamTask) {
  return t.task_name_snapshot || t.work_content || t.customer_name_snapshot || "未命名任务"
}

export function timing(s: DashboardSummary) {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(new Date())
  const cutoff = s.period.end < today ? s.period.end : today
  const tasks = currentTasks(s)
  const due = tasks.filter(t => t.planned_completion_date && t.planned_completion_date <= cutoff)
  const onTime = due.filter(t => isWorkTaskCompleted(t) && !["late", "overdue"].includes(t.on_time_status))
  const pending = tasks.filter(t => !isWorkTaskCompleted(t))
  // 已完成的延期任务计入按期率分母，但不再作为待办。
  const overdue = pending.filter(t => t.on_time_status === "overdue" || (t.planned_completion_date && t.planned_completion_date < today))
  const todayTasks = pending.filter(t => t.planned_completion_date === today && !overdue.includes(t))
  return { due, onTime, overdue, todayTasks, rate: due.length ? Math.round(onTime.length * 100 / due.length) : null }
}

function values(s: DashboardSummary) {
  const tasks = currentTasks(s)
  return [
    s.kpis.planned_tasks, s.output_count ?? s.team_output_items?.length ?? 0,
    s.kpis.planned_tasks ? Math.round(s.kpis.completion_rate) : null,
    tasks.length ? Math.round(tasks.filter(t => t.planned_completion_date).length * 100 / tasks.length) : null,
    new Set(tasks.flatMap(partners)).size,
  ]
}

export function metrics(s: DashboardSummary, previous?: DashboardSummary) {
  const prior = previous && values(previous)
  return values(s).map((value, i) => {
    const before = prior?.[i]
    const delta = value === null || before === null || before === undefined ? null : value - before
    const percent = i === 2 || i === 3
    return {
      label: ["本周任务", "成果输出", "整体完成率", "计划覆盖率", "协同人数"][i],
      value: value == null ? "—" : value + (percent ? "%" : ""),
      hint: delta == null ? "暂无可比数据" : delta === 0 ? "与上周持平" :
        "较上周 " + (delta > 0 ? "+" : "") + delta + (percent ? " 个百分点" : i === 4 ? " 人" : " 项"),
    }
  })
}

export function useOverview() {
  const auth = useAuthStore()
  const store = useDashboardStore()
  const data = ref<DashboardSummary>()
  const history = ref<(DashboardSummary | undefined)[]>([])
  const plans = ref<DashboardTeamTask[]>([])
  const error = ref("")
  const busy = ref(true)
  const planError = ref(false)
  let generation = 0
  async function load(start?: string) {
    // 切换周次或职位后，丢弃较早发出的响应。
    const id = ++generation
    if (start) store.selectedPeriodStart = start
    busy.value = true
    error.value = ""
    data.value = undefined
    history.value = []
    plans.value = []
    planError.value = false
    try {
      const summary = await getDashboardSummary(start || undefined)
      if (id !== generation) return
      data.value = summary
      store.selectedPeriodStart = summary.period.start
      busy.value = false
      const [next, ...weeks] = await Promise.allSettled([
        getDashboardNextWeek(summary.period.start),
        ...[-3, -2, -1].map(n => getDashboardSummary(shift(summary.period.start, n))),
      ] as const)
      if (id !== generation) return
      history.value = weeks.map(w => w.status === "fulfilled" ? w.value : undefined)
      if (next.status === "fulfilled") plans.value = next.value.team_work_tasks ?? next.value.team_tasks
      else planError.value = true
    } catch (e) {
      if (id === generation) error.value = e instanceof Error ? e.message : "总览加载失败"
    } finally {
      if (id === generation) busy.value = false
    }
  }
  watch(() => auth.effectiveRole?.role_code, () => load(store.selectedPeriodStart), { immediate: true })
  const period = computed(() => data.value?.period ?? { start: store.selectedPeriodStart, end: "" })
  return { data, history, plans, planError, period, busy, error, load }
}
