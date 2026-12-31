import { request } from "@/shared/api/http";
import type { MonthPage, MonthDetail, ReaderState, ReaderPatch } from "./types";
/** 月度周报只读查询：GET v1接口；默认members按账号最大有效数据范围查询（本人/团队/全员），mine仅本人；月份/职位/姓名筛选、分页；人员+月详情。
 * Bearer与X-Trace-ID由公共客户端附加；ID为字符串；400参数/401登录/403权限/404无数据。
 * 只聚合所属月度，保留历史职位与模板；响应字段只增不改。 */
export function listMonths(params: Record<string, string | number>) { return request<MonthPage>({ url: "/v1/monthly-weekly-reports/", method: "GET", params }); }
export function getMonth(employee: string, month: string) { return request<MonthDetail>({ url: `/v1/monthly-weekly-reports/${employee}/${month}/`, method: "GET" }); }

/** GET /v1/reader-state/{YYYY-MM}/ 读取本人列配置及可见员工月报状态。
 * POST 同路径提交增量，settings 含列宽100~600px、显隐、冻结与密度；
 * reads 按员工字符串ID提交带时区版本及布尔已读值，最多500人；import_only 默认false。
 * 返回 {settings:null或配置,reads:{}}，兼容新增字段。统一 Bearer / X-Trace-ID。
 * 400参数、401登录、403越权、404版本变化。 */
export function readerState(month:string, patch?:ReaderPatch) {
  return request<ReaderState>({url:"/v1/reader-state/"+month+"/",method:patch?"POST":"GET",data:patch})
}
