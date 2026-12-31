import type { MonthDetail } from "./types"
import type { ReportItem } from "@/features/weekly-report/types"
import type { MonthlyPlanTask } from "@/features/weekly-report/monthly-plan/types"

const states: Record<string,string> = {
  pending:"待完成", in_progress:"进行中", on_time:"按时完成", late:"延期完成",
  overdue:"逾期未完成", completed:"已完成", not_applicable:"不适用",
}
function task(t: MonthlyPlanTask | ReportItem, role: string) {
  const weekly = "task_name_snapshot" in t
  const name = weekly ? t.task_name_snapshot : t.work_task
  const customer = weekly ? t.customer_name_snapshot : t.scope_name
  const status = t.on_time_status || ""
  const reason = t.delay_reason?.trim()
  const complete = t.progress_percent === 100 || ["completed","late","on_time"].includes(status)
  return {
    role, customer, name, customerId:t.customer_id, content:t.work_content, output:t.output_description,
    progress:t.progress_text, percent:t.progress_percent, quality:t.quality_percent, rate:t.completion_rate,
    date:weekly?t.planned_completion_date:t.planned_date, actual:t.actual_completion_date,
    owner:weekly?t.owner_name_snapshot:t.owner_name, partners:t.collaborator_names, links:t.document_links,
    next:weekly?t.next_action:"", reason, complete, status:states[status] || (complete?"已完成":"—"),
    alert:["late","overdue"].includes(status) || !!(reason && !["无","/","—","-"].includes(reason)),
  }
}
export type ReadingTask = ReturnType<typeof task>

export function periods(data: MonthDetail, role: string) {
  const monthly = data.monthly_parts.find(p => p.role_code === role)
  const plan = monthly?.monthly_approved ? monthly.payload : undefined
  return [{
    title:"月度计划", date:data.month_key, notes:[plan?.summary || (!plan?"暂无审批通过的月度计划。":"")],
    tasks:(plan?.tasks || []).map(t => task(t,role)), risk:false,
  }, ...data.weeks.map((week,i) => {
    const parts = week.parts.filter(p => p.role_code === role)
    const notes = parts.flatMap(({ detail:d, payload:p }) => {
      const report = d?.report || p
      return [report.summary, report.risk_reason && "风险："+report.risk_reason,
        report.support_needed && "需支持："+report.support_needed, report.next_action && "下一步："+report.next_action,
        ...(d?.daily_tasks || p.daily_tasks || []).map(day => day.work_date+"　"+day.work_content)]
    })
    if (!parts.length) notes.push("本周无该职位的周报。")
    return {
      title:"第"+(i+1)+"周", date:week.plan.period_start+" 至 "+week.plan.period_end,
      tasks:parts.flatMap(p => (p.detail?.items || []).map(t => task(t,role))),
      risk:parts.some(p => (p.detail?.report || p.payload).risk_blocked), notes,
    }
  })]
}

export function groupTasks(blocks: ReturnType<typeof periods>) {
  const groups = new Map<string,ReadingTask[][]>()
  blocks.forEach((block,i) => block.tasks.forEach((t,j) => {
    const key = t.name?.trim() && (t.customerId || t.customer?.trim())
      ? JSON.stringify([t.role,t.customerId || t.customer?.trim(),t.name.trim()]) : "single:"+i+":"+j
    if (!groups.has(key)) groups.set(key,blocks.map(() => []))
    groups.get(key)![i].push(t)
  }))
  return [...groups.values()].map(cells => ({ cells, first:cells.flat()[0] }))
}
