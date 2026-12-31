import { computed, ref } from "vue"
import { inject, type InjectionKey, type Ref } from "vue"
import type { ReaderSettings } from "@/features/monthly-weekly-report/types"
import type { ReadingTask } from "@/features/monthly-weekly-report/reading"

type Field = keyof ReadingTask
export interface Column {
  key: Field
  label: string
  group: string
  width: number
  show: boolean
}
export interface Settings {
  columns: Column[]
  pinned: string
  density: string
}
const definitions: [Field,string,string,number][] = [
  ["customer","客户 / 维度","任务信息",175],
  ["name","工作任务","任务信息",255],
  ["output","输出成果","任务信息",235],
  ["progress","工作进展","执行情况",310],
  ["percent","进度 / 状态","执行情况",165],
  ["reason","延迟原因","执行情况",210],
  ["content","主要工作内容","任务信息",285],
  ["date","计划完成日期","时间安排",165],
  ["actual","实际完成日期","时间安排",165],
  ["quality","完成质量","执行情况",135],
  ["rate","完成率","执行情况",130],
  ["next","下一步","执行情况",225],
  ["owner","责任人","人员与材料",135],
  ["partners","协作人","人员与材料",170],
  ["links","文档链接","人员与材料",260],
]
export function defaults(): Settings {
  return {
    columns: definitions.map(([key,label,group,width],i)=>({key,label,group,width,show:i<6})),
    pinned:"",density:"标准",
  }
}
export function normalize(value: ReaderSettings | null) {
  const base = defaults()
  try {
    if (!Array.isArray(value?.columns)) return base
    const map = new Map(base.columns.map(c=>[c.key,c]))
    const columns: Column[] = []
    for (const saved of value.columns) {
      const col = map.get(saved.key as Field)
      if (!col) continue
      map.delete(saved.key as Field)
      columns.push({...col,show:saved.show===true,
        width:Number.isInteger(saved.width) && saved.width>=100 && saved.width<=600 ? saved.width : col.width})
    }
    columns.push(...map.values())
    if (!columns.some(c=>c.show)) return base
    return {columns,pinned:columns.some(c=>c.show && c.key===value.pinned)?value.pinned:"",
      density:["标准","紧凑","宽松"].includes(value.density)?value.density:"标准"}
  } catch { return base }
}
export const columnContext: InjectionKey<{settings:Ref<Settings>;save:(s:Settings)=>Promise<void>}> = Symbol()
export function useColumns() {
  const {settings,save}=inject(columnContext)!
  const editing = ref(false)
  const saving = ref(false)
  const failed = ref(false)
  const columns = computed(()=>settings.value.columns.filter(c=>c.show)
    .sort((a,b)=>Number(b.key===settings.value.pinned)-Number(a.key===settings.value.pinned)))
  const width = computed(()=>columns.value.reduce((sum,c)=>sum+c.width,0))
  async function apply(next: Settings) {
    if (saving.value) return
    saving.value=true
    failed.value=false
    try {
      await save(next)
      editing.value=false
    } catch { failed.value=true }
    finally { saving.value=false }
  }
  return { settings, columns, width, editing, apply, saving, failed }
}
export function fieldValue(task:ReadingTask,key:Field) {
  const value = task[key]
  if (value === undefined || value === null || value === "") return "—"
  return key==="rate" || key==="quality" ? value+"%" : value
}
