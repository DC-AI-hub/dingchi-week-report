import type { Role } from "./types"

export function previewOnly(roles: Role[]) {
  // 线上总裁职位为 a01，历史环境仍使用 president。其他全员职位保留填报入口。
  return roles.some(role => ["president", "a01", "system_admin"].includes(role.role_code))
}

export function canReadTeam(roles: Role[]) {
  return previewOnly(roles) || roles.some(role => ["team", "all"].includes(role.scope))
}
