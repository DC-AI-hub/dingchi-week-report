import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import ts from "typescript"

async function load(domain) {
  const path = new URL("../src/features/"+domain+"/reading.ts",import.meta.url)
  const {outputText} = ts.transpileModule(readFileSync(path,"utf8"), {
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022},
  })
  return import("data:text/javascript;base64,"+Buffer.from(outputText).toString("base64"))
}
const {previewOnly,canReadTeam} = await load("auth")
const {periods,groupTasks} = await load("monthly-weekly-report")

test("总裁及系统管理员免填，有团队或全员权限可阅报",()=>{
  assert.equal(canReadTeam([{scope:"self"}]),false)
  assert.equal(canReadTeam([{scope:"self"},{scope:"team"}]),true)
  assert.equal(previewOnly([{role_code:"system_admin",scope:"all"}]),true)
  assert.equal(previewOnly([{role_code:"president",scope:"all"}]),true)
  assert.equal(previewOnly([{role_code:"a01",scope:"all"}]),true)
  assert.equal(previewOnly([{role_code:"a02",scope:"all"}]),false)
  assert.equal(canReadTeam([{role_code:"a02",scope:"all"}]),true)
})

test("隔离职位及未审批计划，保留每日正文、同名多项和不同客户",()=>{
  const item={customer_id:"1",task_name_snapshot:"交付",on_time_status:"late"}
  const part={role_code:"a",monthly_approved:true,payload:{tasks:[{customer_id:"1",work_task:"交付"}]},
    detail:{report:{},daily_tasks:[{work_date:"周一",work_content:"跟进"}],items:[item,item,{...item,customer_id:"2"}]}}
  const input={monthly_parts:[part],weeks:[{plan:{},parts:[part,{...part,role_code:"b"}]}]}
  const blocks=periods(input,"a")
  assert.equal(blocks[1].tasks.length,3)
  assert.ok(blocks[1].notes.includes("周一　跟进"))
  assert.equal(blocks[1].tasks[0].alert,true)
  const groups=groupTasks(blocks)
  assert.equal(groups.length,2)
  assert.deepEqual(groups[0].cells.map(c=>c.length),[1,2])
  part.monthly_approved=false
  assert.equal(periods(input,"a")[0].tasks.length,0)
})
