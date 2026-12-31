import { onMounted, shallowRef, ref } from "vue"
import { listGroups, listUserOptions } from "@/features/directory/api"
import type { MonthRow } from "@/features/monthly-weekly-report/types"

export function useOrganization() {
  const paths = shallowRef(new Map<string,string>())
  const unavailable = ref(false)
  const collapsed = ref(new Set<string>())
  onMounted(async () => {
    try {
      const [groups, people] = await Promise.all([listGroups(), listUserOptions()])
      const byId = new Map(groups.items.map(g => [g.id,g]))
      const next = new Map<string,string>()
      for (const user of people.items) {
        const names: string[] = []
        const visited = new Set<string>()
        let id = user.group_id
        while (id && !visited.has(id)) {
          visited.add(id)
          const group = byId.get(id)
          if (!group) break
          names.unshift(group.group_name)
          id = group.parent_group_id
        }
        next.set(user.id,names.join(" / ") || user.group_name || "未分组")
      }
      paths.value = next
    } catch {
      unavailable.value = true
    }
  })
  const department = (row: MonthRow) => paths.value.get(row.employee_id) || "未分组"
  // 目录只补充分组，人员集合始终取自月报接口。
  function groupRows(rows: MonthRow[]) {
    const groups = new Map<string,MonthRow[]>()
    for (const row of rows) {
      const name = department(row)
      if (!groups.has(name)) groups.set(name,[])
      groups.get(name)!.push(row)
    }
    return [...groups].sort(([a],[b]) => a.localeCompare(b,"zh-CN"))
  }
  function toggle(name: string) {
    if (collapsed.value.has(name)) collapsed.value.delete(name)
    else collapsed.value.add(name)
  }
  return { department, groupRows, collapsed, toggle, unavailable }
}
