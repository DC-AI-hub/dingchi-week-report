<script setup lang="ts">
import * as echarts from "echarts"
import { onBeforeUnmount, onMounted, ref, watch } from "vue"

const props = defineProps<{ option: echarts.EChartsOption }>()
const emit = defineEmits<{ select: [index: number] }>()
const el = ref<HTMLElement>()
let chart: echarts.ECharts | undefined
let observer: ResizeObserver | undefined
function render() {
  chart?.setOption({ animation: false, textStyle: { fontFamily: "Microsoft YaHei", color: "#4a658b" }, ...props.option }, true)
}
onMounted(() => {
  chart = echarts.init(el.value!)
  chart.on("click", e => emit("select", e.dataIndex))
  render()
  observer = new ResizeObserver(() => chart?.resize())
  observer.observe(el.value!)
})
watch(() => props.option, render)
onBeforeUnmount(() => { observer?.disconnect(); chart?.dispose() })
</script>
<template><div ref="el" /></template>
