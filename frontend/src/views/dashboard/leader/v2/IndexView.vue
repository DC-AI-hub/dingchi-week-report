<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue"

import WeekPeriodPicker from "@/components/form/WeekPeriodPicker.vue"
import motto from "@/assets/dashboard/personal-progress-motto.png"

import OverviewBoard from "./components/OverviewBoard.vue"
import { useOverview } from "./composables/useOverview"

const { data, history, plans, planError, period, busy, error, load } = useOverview()
const full = ref(false)
const fullError = ref("")
function syncFullscreen() { full.value = !!document.fullscreenElement }
onMounted(() => document.addEventListener("fullscreenchange", syncFullscreen))
onBeforeUnmount(() => document.removeEventListener("fullscreenchange", syncFullscreen))
async function toggle() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
    fullError.value = ""
  } catch { fullError.value = "请按 F11 切换全屏" }
}
</script>
<template>
  <div class="overview">
    <header>
      <div class="title"><h1>智能周报 · 总览</h1><p>总览执行进展 · 聚焦输出成果 · 统筹下周重点</p></div>
      <img :src="motto" alt="持续进步，遇见更好的自己！">
      <div class="tools">
        <WeekPeriodPicker class="picker" :start="period.start" :end="period.end" :disabled="busy" @update:start="load" />
        <button type="button" @click="toggle">{{ fullError || (full ? "退出全屏" : "全屏") }}</button>
      </div>
    </header>
    <div v-if="busy" class="state">正在加载周报数据…</div>
    <div v-else-if="error" class="state">{{ error }} <button @click="load(period.start)">重试</button></div>
    <OverviewBoard v-else-if="data" :data="data" :history="history" :plans="plans" :plan-error="planError" />
  </div>
</template>
<style scoped src="./IndexView.css"></style>
