import { computed, provide, ref, type Ref } from "vue"
import { useAuthStore } from "@/features/auth/store"
import { readerState } from "@/features/monthly-weekly-report/api"
import type { ReadingPreferences, MonthRow, ReaderPatch, ReaderSettings } from "@/features/monthly-weekly-report/types"
import { columnContext, defaults, normalize, type Settings } from "./useColumns"

function serialize(settings: Settings): ReaderSettings {
  const {density,pinned,columns} = settings
  return {density,pinned,columns:columns.map(({key,width,show})=>({key,width,show}))}
}

export function useReaderState(rows:Ref<MonthRow[]>, month:Ref<string>) {
  const auth = useAuthStore()
  const account = auth.user?.id
  const warning = ref("")
  const settings = ref(defaults())
  let explicitUnread = new Set<string>()
  const seen = ref(new Set<string>())
  const key = (r:MonthRow) => ["reader",account,r.employee_id,r.month_key,r.updated_at].join(":")
  const read = (r:MonthRow) => seen.value.has(key(r))
  const unreadCount = computed(()=>rows.value.filter(r=>!read(r)).length)
  const storage = "reader.columns.v1:"+account
  let pending = Promise.resolve()
  // 同一页面顺序提交增量，防止切换员工或月份时旧响应覆盖新状态。
  function send(target:string, patch?:ReaderPatch) {
    const result = pending.then(()=>{
      if (!account || auth.user?.id!==account) throw new Error("登录账号已切换")
      return readerState(target,patch)
    })
    pending = result.then(()=>undefined,()=>undefined)
    return result
  }
  const initial = {size:16,focus:false,tracking:false,expanded:false}
  const view = ref<ReadingPreferences>({...initial})
  const preferenceError = ref("")
  const ready = ref(false)
  function preference<K extends keyof ReadingPreferences>(key:K) {
    return computed({
      get:()=>view.value[key],
      set:(value:ReadingPreferences[K])=>{
        if (!ready.value || view.value[key]===value) return
        view.value[key]=value
        void send(month.value,{preferences:{[key]:value}}).catch(()=>{
          preferenceError.value="阅读偏好未保存，请刷新后重试。"
        })
      },
    })
  }
  const preferences = {
    size:preference("size"),focus:preference("focus"),tracking:preference("tracking"),
    expanded:preference("expanded"),ready,preferenceError,
  }
  async function restore(target:string, current:()=>boolean) {
    const legacy:ReaderPatch = {import_only:true,reads:{}}
    const oldKeys:string[] = []
    try {
      const size=Number(localStorage.getItem("report-reader.font"))
      if ([14,16,18].includes(size)) {
        legacy.preferences={size}
        oldKeys.push("report-reader.font")
      }
      const raw = localStorage.getItem(storage)
      if (raw) {
        legacy.settings=serialize(normalize(JSON.parse(raw)))
        oldKeys.push(storage)
      }
    } catch { /* 本地偏好不可用时仍读取账号设置 */ }
    try {
      for (const r of rows.value) {
        if (localStorage.getItem(key(r))!=="1") continue
        legacy.reads![r.employee_id]={read:true,version:r.updated_at}
        oldKeys.push(key(r))
      }
    } catch { /* 浏览器禁用本地存储 */ }
    const data = await send(target,oldKeys.length ? legacy : undefined)
    if (!current()) return
    view.value={...initial,...data.preferences}
    ready.value=true
    preferenceError.value=""
    settings.value=normalize(data.settings)
    explicitUnread=new Set(rows.value.filter(r=>data.reads[r.employee_id]?.read===false && data.reads[r.employee_id]?.version===r.updated_at).map(key))
    seen.value=new Set(rows.value.filter(r=>{
      const item=data.reads[r.employee_id]
      return item?.read && item.version===r.updated_at
    }).map(key))
    try { oldKeys.forEach(k=>localStorage.removeItem(k)) } catch { /* 重复导入不会覆盖 */ }
  }
  async function update(list:MonthRow[],value:boolean) {
    if (!list.length) return
    const target=list[0].month_key
    try {
      for (let i=0;i<list.length;i+=500) {
        const batch=list.slice(i,i+500)
        const reads=Object.fromEntries(batch.map(r=>[r.employee_id,{read:value,version:r.updated_at}]))
        await send(target,{reads})
        if (target===month.value) for (const r of batch) {
          if (value) seen.value.add(key(r))
          else seen.value.delete(key(r))
        }
      }
      warning.value=""
    } catch { warning.value="阅读状态未同步，请刷新后重试。" }
  }
  async function save(next:Settings) {
    const data=await send(month.value,{settings:serialize(next)})
    settings.value=normalize(data.settings)
  }
  provide(columnContext,{settings,save})
  return { preferences,warning,read,unreadCount,restore,
    explicitlyUnread:(r:MonthRow)=>explicitUnread.has(key(r)),
    mark:(r:MonthRow,value=!read(r))=>update([r],value),
    markAll:()=>update(rows.value.filter(r=>!read(r)),true) }
}
