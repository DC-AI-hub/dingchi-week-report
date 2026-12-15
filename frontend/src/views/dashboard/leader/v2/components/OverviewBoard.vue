<script setup lang="ts">
import { computed, ref } from "vue"

import type { DashboardSummary, DashboardTeamTask } from "@/features/dashboard/types"

import { departmentOption, gaugeOption, outputOption, trendOption } from "../composables/charts"
import { currentTasks, metrics, taskName, timing } from "../composables/useOverview"
import OverviewChart from "./OverviewChart.vue"
import OverviewDetails from "./OverviewDetails.vue"

const props = defineProps<{ data: DashboardSummary; history: (DashboardSummary | undefined)[]; plans: DashboardTeamTask[]; planError: boolean }>()
const details = ref<InstanceType<typeof OverviewDetails>>()
const previous = computed(() => props.history[2])
const cards = computed(() => metrics(props.data, previous.value))
const groups = computed(() => props.data.group_stats.filter(g => g.task_count).sort((a,b) => b.completion_rate - a.completion_rate))
const time = computed(() => timing(props.data))
const multi = ref(false)
const today = ref(false)
const alerts = computed(() => today.value ? time.value.todayTasks : time.value.overdue)
const hasTasks = computed(() => props.data.kpis.planned_tasks > 0)
const trend = computed(() => trendOption(props.data, props.history, multi.value))
const departments = computed(() => departmentOption(groups.value, props.data.kpis.completion_rate))
const output = computed(() => outputOption(props.data))
const gauge = computed(() => gaugeOption(time.value.rate ?? 0, previous.value ? timing(previous.value).rate : null))
const menu = ["人员与团队","跟进任务","重点工作","本周成果","下周计划","协同关系"]
const attention = computed(() => {
  if (!hasTasks.value) return "本周暂无任务记录，可切换到其他周查看执行情况。"
  const unplanned = currentTasks(props.data).filter(t => !t.planned_completion_date).length
  const late = time.value.overdue
  if (late.length) {
    const counts = new Map<string, number>()
    for (const t of late) counts.set(t.group_name || "未分组", (counts.get(t.group_name || "未分组") ?? 0) + 1)
    const [name, count] = [...counts].sort((a, b) => b[1] - a[1])[0]
    return name + "有 " + count + " 项逾期，占逾期任务的 " + Math.round(count * 100 / late.length) + "%。未排期 " + unplanned + " 项。"
  }
  const worst = groups.value[groups.value.length - 1]
  const gap = Math.round(props.data.kpis.completion_rate - (worst?.completion_rate ?? 0))
  return "已完成 " + props.data.kpis.completed_tasks + " 项，未排期 " + unplanned + " 项。" +
    (worst && gap > 0 ? worst.group_name + "完成率低于公司 " + gap + " 个百分点。" : "")
})
</script>
<template>
  <div class="metrics">
    <div v-for="card in cards" :key="card.label" class="metric">
      {{ card.label }}<strong>{{ card.value }}</strong><small>{{ card.hint }}</small>
    </div>
  </div>
  <div class="brief"><strong>本周关注</strong><p>{{ attention }}</p>
    <button @click="details?.open(1)">逾期 {{ time.overdue.length }} 项 · 今日到期 {{ time.todayTasks.length }} 项 ›</button>
  </div>
  <div class="wall">
    <section>
      <div class="split"><h2>执行趋势</h2><div class="tabs">
        <button :class="{on:!multi}" @click="multi=false">本周</button><button :class="{on:multi}" @click="multi=true">近四周</button>
      </div></div>
      <OverviewChart v-if="hasTasks || (multi && history.some(w => w?.kpis.planned_tasks))" class="chart" :option="trend" />
      <div v-else class="empty">暂无任务趋势</div>
      <p>{{ multi ? "按周汇总，缺少数据的周留空" : "综合完成率同时考虑进度和质量" }}</p>
    </section>
    <section>
      <div class="split"><h2>部门完成率</h2><button @click="details?.open(0)">团队明细 ›</button></div>
      <OverviewChart v-if="groups.length" class="chart" :option="departments" @select="i => details?.open(0,groups[i])" />
      <div v-else class="empty">暂无可比较的部门</div>
    </section>
    <section class="gauge"><h2>按期完成率</h2>
      <OverviewChart v-if="time.rate !== null" class="chart" :option="gauge" />
      <div v-else class="empty">本周暂无到期任务</div>
      <p v-if="time.due.length">到期 {{ time.due.length }} 项中，{{ time.onTime.length }} 项按期完成</p>
    </section>
    <section>
      <div class="split"><h2>团队任务监控</h2><button @click="details?.open(0)">{{ data.member_stats.length }} 人 · {{ data.kpis.planned_tasks }} 项任务 ›</button></div>
      <div class="matrix">
        <div><span>团队</span><span>任务</span><span>已完成</span><span>进行中</span><span>风险</span></div>
        <button v-for="g in data.group_stats" :key="g.group_id || g.group_name" @click="details?.open(0,g)">
          <span>{{ g.group_name }} ›</span><span>{{ g.task_count }}</span><b>{{ g.completed_task_count }}</b>
          <span>{{ g.in_progress_task_count }}</span><strong :class="{hot:g.risk_task_count}">{{ g.risk_task_count }}</strong>
        </button>
        <p v-if="!data.group_stats.length">暂无团队</p>
      </div>
    </section>
    <section>
      <div class="split"><h2>风险跟进</h2><div class="tabs">
        <button :class="{on:!today}" @click="today=false">逾期 {{ time.overdue.length }}</button>
        <button :class="{on:today}" @click="today=true">今日到期 {{ time.todayTasks.length }}</button>
      </div></div>
      <div v-if="alerts.length" class="alerts">
        <button v-for="t in alerts" :key="t.id" @click="details?.inspect(t)"><span>{{ taskName(t) }}</span><span>{{ t.employee_name }}</span><em>{{ t.planned_completion_date?.slice(5) || "逾期" }}</em></button>
      </div><div v-else class="empty">{{ today ? "今日没有待完成的到期任务" : "暂无逾期任务" }}</div>
      <button class="all" @click="details?.open(1)">全部跟进事项 ›</button>
    </section>
    <section><div class="split"><h2>成果构成</h2><button @click="details?.open(3)">重点成果 ›</button></div>
      <OverviewChart v-if="data.output_distribution?.length" class="chart" :option="output" />
      <div v-else class="empty">本周暂无成果分布</div>
    </section>
  </div>
  <div class="dock"><button v-for="(item,i) in menu" :key="item" @click="details?.open(i)">{{ item }}</button></div>
  <OverviewDetails ref="details" :data="data" :plans="plans" :plan-error="planError" :menu="menu" />
</template>
<style scoped src="./OverviewBoard.css"></style>
