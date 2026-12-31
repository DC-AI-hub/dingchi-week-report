<script setup lang="ts">
import { ref, watch, useId } from "vue"
import { blankRow, formatGoal, parseGoal, totals, type GoalRow } from "./monthlyGoal"

const props=defineProps<{itoFirst?:boolean;value?:string;readonly?:boolean;customers?:{name:string}[]}>()
const emit=defineEmits<{"change":[value:string]}>()
const list=useId()
const table=ref(false)
const text=ref("")
const draft=ref({net:"",hires:"",limit:"",rows:[blankRow()]})
let last:string|undefined
watch(()=>props.value, value=>{
  if (last!==undefined && value===last) return
  const parsed=parseGoal(value || "")
  table.value=!!parsed || (!props.readonly && !!props.itoFirst && !value?.trim())
  text.value=parsed ? parsed.notes : value || ""
  draft.value=parsed || {net:"",hires:"",limit:"",rows:[blankRow()]}
  if (!draft.value.rows.length) draft.value.rows.push(blankRow())
},{immediate:true})
function save() {
  const {rows,net,hires,limit}=draft.value
  last=table.value ? formatGoal(rows,net,hires,limit,text.value) : text.value
  emit("change",last)
}
function switchTo(next:boolean) {
  if (next===table.value) return
  table.value=next
  save()
}
const demand=[["stock","存量需求"],["added","新增需求"],["planned","月计划需求数"],["rate","需求满足率"],["hit","简历命中率"],["resumes","简历需求数"]] as const
const losses=[["loss","流失"],["replacement","离职替补"],["net","净流失"]] as const
const goals=[["net","净增"],["hires","增量入职"],["limit","流失控制"]] as const
function numeric(event:Event,percent=false,signed=false) {
  const el=event.target as HTMLInputElement
  const raw=el.value
  const digits=raw.replace(/[^0-9.]/g,"").split(".")
  let value=digits[0].slice(0,7)
  if (percent && digits.length>1) value=(value||"0")+"."+digits[1].slice(0,2)
  if (percent && Number(value)>100) value="100"
  if (signed && raw.startsWith("-")) value="-"+value
  el.value=value
  return value
}
function customer(event:Event,row:GoalRow) {
  const el=event.target as HTMLInputElement
  row.customer=el.value=el.value.replaceAll("｜","|")
  save()
}
function remove(index:number) {
  draft.value.rows.splice(index,1)
  if (!draft.value.rows.length) draft.value.rows.push(blankRow())
  save()
}
</script>

<template>
  <div class="monthly-goal">
    <div v-if="!readonly" class="goal-tools">
      <div class="types">
        <button v-for="ito in (itoFirst ? [true,false] : [false,true])" :key="String(ito)"
          type="button" :aria-pressed="table===ito" @click="switchTo(ito)">{{ito?'ITO模板':'文字模板'}}</button>
      </div>
      <button v-if="table" type="button" @click="draft.rows.push(blankRow())">＋ 添加客户</button>
    </div>
    <template v-if="table">
      <datalist :id="list"><option v-for="c in customers" :key="c.name" :value="c.name"/></datalist>
      <div class="targets">
        <label v-for="[key,label] in goals" :key="key">{{label}}
          <strong v-if="readonly">{{draft[key] || '—'}}</strong>
          <input v-else :aria-label="label" :value="draft[key]" placeholder="填写" inputmode="numeric"
            @input="draft[key]=numeric($event,false,key==='net');save()" />
          人
        </label>
      </div>
      <template v-for="(fields,section) in [demand,losses]" :key="section">
        <h4>{{section?'02　流失控制':'01　需求与入职'}}</h4>
        <div class="goal-scroll">
          <table class="goal-grid">
            <thead><tr><th>客户</th><th v-for="[key,label] in fields" :key="key">{{label}}
              <small v-if="key==='stock'">截至上月末</small><small v-if="key==='added'">本月计划新增</small>
            </th><th v-if="!readonly && !section">操作</th></tr></thead>
            <tbody><tr v-for="(row,i) in draft.rows" :key="i">
              <td><span v-if="readonly || section">{{row.customer || '客户 '+(i+1)}}</span>
                <input v-else :list="list" :aria-label="'客户 '+(i+1)" maxlength="100" :value="row.customer" placeholder="选择或输入客户" @input="customer($event,row)" /></td>
              <td v-for="[key,label] in fields" :key="key">
                <strong v-if="key==='planned'||key==='resumes'||key==='net'">{{totals(row)[key]}}</strong>
                <template v-else>
                  <span v-if="readonly">{{row[key] || '—'}}</span>
                  <input v-else :aria-label="label+' '+(i+1)" :value="row[key]" inputmode="decimal" placeholder="—"
                    @input="row[key]=numeric($event,key==='rate'||key==='hit');save()" />
                  <span v-if="(key==='rate'||key==='hit') && (!readonly || row[key])">%</span>
                </template>
              </td>
              <td v-if="!readonly && !section"><button type="button" @click="remove(i)">移除</button></td>
            </tr></tbody>
          </table>
        </div>
        <small v-if="!section && !readonly">月计划需求数 = 存量 + 新增　 ·　简历需求数 = 月计划需求数 × 需求满足率 ÷ 简历命中率，向上取整</small>
      </template>
      <h4 v-if="!readonly || text">补充说明</h4>
    </template>
    <p v-if="readonly && (!table || text)" class="user-content">{{text || '—'}}</p>
    <textarea v-else-if="!readonly" class="user-content" :aria-label="table?'补充说明':'月度目标'" :required="!table"
      :placeholder="table?'可补充本月其他目标':'请输入本月工作目标'" :rows="table?2:5" maxlength="10000"
      :value="text" @input="text=($event.target as HTMLTextAreaElement).value;save()" />
  </div>
</template>
<style scoped src="./MonthlyGoal.css"></style>
