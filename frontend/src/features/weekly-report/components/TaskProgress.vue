<script setup lang="ts">
import { computed } from "vue"

const props = defineProps<{ percent?: number | null }>()
const value = computed(() => {
  if (props.percent == null || !Number.isFinite(Number(props.percent))) return null
  return Math.max(0, Math.min(100, Number(props.percent)))
})
const tone = computed(() => {
  const n = value.value
  if (!n) return "zero"
  if (n < 50) return "early"
  if (n < 100) return "active"
  return "done"
})
</script>
<template>
  <span v-if="value === null" aria-label="未填进度">—</span>
  <span v-else class="meter" :class="tone">
    {{ value }}%
    <progress aria-label="完成进度" :value="value" max="100" />
  </span>
</template>
<style scoped src="./TaskProgress.css"></style>
