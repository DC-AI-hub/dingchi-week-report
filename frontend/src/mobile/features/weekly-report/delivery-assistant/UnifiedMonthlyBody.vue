<script setup lang="ts">
import MonthlyGoal from "@/features/monthly-plan/components/MonthlyGoal.vue"
import {deliveryAssistantTaskTemplates} from "./task-templates"
import ExamplePreviewButton from "@/mobile/components/feedback/ExamplePreviewButton.vue"
import {deliveryAssistantMonthlyPlanSampleFields} from "./samples"
import type {SubmissionPart,MonthlyPayload} from "@/mobile/features/submissions/types"
import CustomerTaskTabs from "@/mobile/features/submissions/components/CustomerTaskTabs.vue"
import MonthlyPlanTaskPanel from "@/mobile/features/monthly-plan/components/MonthlyPlanTaskPanel.vue"
const props=defineProps<{part:SubmissionPart;monthKey:string;readonly?:boolean;progressEditable?:boolean}>()
const emit=defineEmits<{"update:payload":[value:MonthlyPayload]}>()
</script>
<template>
<section class="dashboard-card goal-card"><header class="goal-heading"><h2>月度目标<span v-if="!readonly" class="required" aria-hidden="true"> *</span></h2><ExamplePreviewButton v-if="!readonly" content="" :fields="deliveryAssistantMonthlyPlanSampleFields" panel-title="月度目标填写样例" /></header><MonthlyGoal ito-first :key="part.role_code+monthKey" :readonly="readonly" :customers="part.customers" :value="part.payload.summary" @change="emit('update:payload',{...props.part.payload,summary:$event})" /></section>
<CustomerTaskTabs :tasks="part.payload.tasks || []" :customers="part.customers" name-field="scope_name" @update:tasks="emit('update:payload',{...props.part.payload,tasks:$event})" v-slot="scope">
<MonthlyPlanTaskPanel :tasks="scope.tasks" @update:tasks="scope.update($event)" :templates="deliveryAssistantTaskTemplates" :month-key="monthKey" template-code="delivery_assistant_v1" :readonly="readonly" :progress-editable="progressEditable" />
</CustomerTaskTabs>
</template>
<style scoped src="./UnifiedMonthlyBody.css"></style>
