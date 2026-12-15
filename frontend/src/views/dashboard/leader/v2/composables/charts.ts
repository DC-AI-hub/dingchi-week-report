import type { EChartsOption } from "echarts"

import type { DashboardGroupStats, DashboardSummary } from "@/features/dashboard/types"

const colors = ["#2879f7", "#07ad99", "#8b65e5", "#ffb439", "#44b5eb", "#ef785d"]
const tip = { renderMode: "richText" as const, confine: true }

export function trendOption(s: DashboardSummary, history: (DashboardSummary | undefined)[], multi: boolean): EChartsOption {
  const weeks = [...history, s]
  const labels = multi ? weeks.map((w, i) => w?.period.start.slice(5) ?? (3-i) + "周前") : s.trend.map(t => t.label)
  const done = multi ? weeks.map(w => w?.kpis.planned_tasks ? w.kpis.completion_rate : null) : s.trend.map(t => t.completion)
  const progress = multi ? weeks.map(w => w?.kpis.planned_tasks ? w.trend.at(-1)?.progress ?? null : null) : s.trend.map(t => t.progress)
  return {
    color: colors, tooltip: { ...tip, trigger: "axis", valueFormatter: v => v + "%" },
    legend: { top: 4, itemWidth: 15, itemHeight: 8 },
    grid: { left: 43, right: 25, top: 37, bottom: 28 },
    xAxis: { type: "category", boundaryGap: false, data: labels, axisLine: { show: false }, axisTick: { show: false } },
    yAxis: { type: "value", max: 100, min: 0, interval: 25, axisLabel: { formatter: "{value}%" }, splitLine: { lineStyle: { type: "dashed", color: "#deebfa" } } },
    series: [progress, done].map((data, i) => ({
      type: "line", data, name: i ? "完成率" : "任务进度", symbol: "circle", symbolSize: 6,
      lineStyle: { width: 3 }, areaStyle: { opacity: .09 },
    })),
  }
}

export function departmentOption(groups: DashboardGroupStats[], rate: number): EChartsOption {
  return {
    grid: { left: 68, right: 43, top: 28, bottom: 5 },
    xAxis: { type: "value", max: 100, show: false },
    yAxis: [
      { type: "category", inverse: true, data: groups.map(g => g.group_name), axisLabel: { width: 60, overflow: "truncate" }, axisLine: { show: false }, axisTick: { show: false } },
      { type: "category", inverse: true, data: groups.map(g => Math.round(g.completion_rate) + "%"), axisTick: { show: false }, axisLine: { show: false } },
    ],
    series: [{ type: "bar", data: groups.map(g => g.completion_rate), barMaxWidth: 12,
      showBackground: true, backgroundStyle: { color: "#ebf3fc", borderRadius: 8 },
      itemStyle: { borderRadius: 8, color: p => Number(p.value) < rate ? "#f38a42" : colors[p.dataIndex % colors.length] },
      markLine: { silent: true, symbol: "none", label: { formatter: "公司 " + Math.round(rate) + "%", position: "start" },
        lineStyle: { color: "#54749e", type: "dashed" }, data: [{ xAxis: rate }] } }],
  }
}

export function outputOption(s: DashboardSummary): EChartsOption {
  const names: Record<string, string> = { overall: "总体事项", recruitment: "招聘", delivery: "交付", sales: "销售", risk: "风险", weekly_tasks: "周报任务", other: "其他" }
  const data = (s.output_distribution ?? []).map(d => ({ name: (names[d.section_code] || d.section_code) + " " + d.value, value: d.value }))
  return {
    color: colors, tooltip: { ...tip, formatter: "{b} 项（{d}%）" },
    legend: { type: "scroll", orient: "vertical", right: 0, top: "middle", icon: "circle", itemWidth: 9, itemHeight: 9 },
    series: [{ type: "pie", radius: ["49%", "72%"], center: ["30%", "50%"],
      itemStyle: { borderColor: "#fff", borderWidth: 3, borderRadius: 4 },
      label: { position: "center", formatter: s.output_count + " 项", fontSize: 18, fontWeight: "bold", color: "#15376b" }, data }],
  }
}

export function gaugeOption(rate: number, last: number | null): EChartsOption {
  return { series: [{ type: "gauge", radius: "83%", center: ["50%", "57%"], startAngle: 210, endAngle: -30,
    axisLine: { roundCap: true, lineStyle: { width: 12, color: [[1, "#d7e9ff"]] } },
    progress: { show: true, roundCap: true, width: 12, itemStyle: { color: "#258cf6" } },
    axisTick: { show: false }, pointer: { show: false }, splitLine: { length: 4, distance: 3 }, axisLabel: { show: false },
    title: { fontSize: 12, offsetCenter: [0,"36%"] }, detail: { formatter: "{value}%", fontSize: 28, color: "#165ec8", offsetCenter: [0,"-6%"] },
    data: [{ value: rate, name: last === null ? "按期完成率" : "上周 " + last + "%" }] }] }
}
