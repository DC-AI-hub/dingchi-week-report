import { computed, ref, watch } from "vue"
import { useRoute } from "vue-router"
import { useReaderState } from "./useReaderState"
import { listMonths, getMonth } from "@/features/monthly-weekly-report/api"
import type { MonthRow, MonthDetail } from "@/features/monthly-weekly-report/types"
import { getErrorMessage } from "@/shared/api/errors"

export function useReader(department: (r: MonthRow) => string) {
  const route = useRoute()

  const now = new Date()
  const month = ref(`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`)
  const rows = ref<MonthRow[]>([])
  const selected = ref("")
  const person = computed(() => rows.value.find(r => r.employee_id === selected.value))
  const detail = ref<MonthDetail>()
  const search = ref("")
  const filter = ref("全部")
  const loading = ref(false)
  const busy = ref(false)
  const error = ref("")
  const { preferences,warning, read, mark, markAll, unreadCount, restore, explicitlyUnread } = useReaderState(rows,month)
  const visible = computed(() => rows.value.filter(r =>
    (r.employee_name+" "+r.role_name+" "+department(r)).includes(search.value.trim()) &&
    (filter.value === "全部" || (filter.value === "未读" ? !read(r) : r.completed_count < r.week_count))))
  // 切换月份同时作废列表和详情请求，切换人员只作废详情。
  let generation = 0
  let request = 0
  // 月份切换时必须清空旧详情，但要保留连续切月的目标人员。
  let preferredId = ""
  async function select(id: string, automatic=false) {
    const token = ++request
    preferredId = id
    selected.value = id
    detail.value = undefined
    error.value = ""
    busy.value = true
    try {
      const result = await getMonth(id,month.value)
      if (token !== request) return
      detail.value = result
      // 只有当前人员的详情成功返回才更新该月版本的阅读状态。
      if (person.value && !read(person.value) && !(automatic && explicitlyUnread(person.value))) mark(person.value,true)
    } catch (e) {
      if (token === request) error.value = getErrorMessage(e)
    } finally {
      if (token === request) busy.value = false
    }
  }
  async function load(preferred = preferredId) {
    preferences.ready.value=false
    preferredId = preferred
    const token = ++generation
    ++request
    selected.value = ""
    rows.value = []
    detail.value = undefined
    error.value = ""
    loading.value = busy.value = false
    if (!month.value) return
    loading.value = true
    try {
      for (let page = 1; ; page++) {
        const result = await listMonths({view:"members",month_key:month.value,page,page_size:30})
        if (token !== generation) return
        rows.value.push(...result.items)
        if (page >= result.total_pages || !result.items.length) break
      }
      await restore(month.value,()=>token===generation)
      if (token !== generation) return
      const initial = preferred ? rows.value.find(r => r.employee_id === preferred) : visible.value[0]
      if (initial) void select(initial.employee_id,true)
      else if (preferred) error.value = "该人员本月没有可查看的周报，请选择其他人员或月份。"
    } catch (e) {
      if (token === generation) { rows.value = []; error.value = getErrorMessage(e) }
    } finally {
      if (token === generation) loading.value = false
    }
  }
  watch(() => route.fullPath, () => {
    const value = String(route.query.month_key || route.query.period_end || "").slice(0,7)
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) month.value = value
    search.value = ""
    filter.value = "全部"
    void load(typeof route.query.employee_id === "string" ? route.query.employee_id : "")
  }, { immediate:true })
  return { ...preferences,month, person, visible, selected, detail, loading, busy, search, filter, error, warning,
    read, mark, markAll, unreadCount, select, load }
}
