<script setup lang="ts">
import { onMounted, ref } from "vue"
import TaskProgress from "@/features/weekly-report/components/TaskProgress.vue"
import type { ReadingTask } from "@/features/monthly-weekly-report/reading"
const { task } = defineProps<{task:ReadingTask}>()
defineEmits<{close:[]}>()
const maximized = ref(false)
const dialog = ref<HTMLDialogElement>()
const pct = (v?:number|null) => v==null?"—":v+"%"
const fields = {
  "客户 / 维度":task.customer, 工作任务:task.name, 主要工作内容:task.content, 输出成果:task.output,
  计划完成日期:task.date, 工作进展:task.progress, 完成进度:pct(task.percent), 完成质量:pct(task.quality),
  完成率:pct(task.rate), 状态:task.status, 延迟原因:task.reason, 实际完成日期:task.actual,
  下一步:task.next, 责任人:task.owner, 协作人:task.partners, 文档链接:task.links,
}
onMounted(()=>dialog.value?.showModal())
</script>
<template>
  <dialog ref="dialog" :class="{maximized}" aria-label="任务详情" @close="$emit('close')">
    <header>任务详情<button class="ghost-button" @click="maximized=!maximized">{{ maximized?'退出全屏':'全屏查看' }}</button><button class="ghost-button" @click="dialog?.close()">关闭</button></header>
    <dl><template v-for="(value,label) in fields" :key="label"><dt>{{ label }}</dt><dd><TaskProgress v-if="label==='完成进度'" :percent="task.percent" /><template v-else>{{ value || '—' }}</template></dd></template></dl>
  </dialog>
</template>
<style scoped src="./TaskDetail.css"></style>
