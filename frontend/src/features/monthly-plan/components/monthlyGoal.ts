export function blankRow(customer = "") {
  return { customer, stock:"", added:"", rate:"", hit:"", loss:"", replacement:"" }
}
export type GoalRow = ReturnType<typeof blankRow>
export function totals(row:GoalRow) {
  const planned = Number(row.stock) + Number(row.added)
  const resumes = row.rate && Number(row.hit)>0
    ? Math.ceil(planned * Number(row.rate) / Number(row.hit) - 1e-9) : "—"
  return {planned,resumes,net:Number(row.loss)-Number(row.replacement)}
}
const title = "【月度目标 · 客户明细】"
const demand = "客户｜存量需求｜新增需求｜月计划需求数｜需求满足率｜简历命中率｜简历需求数"
const attrition = "客户｜流失｜离职替补｜净流失"
const val = (s:string) => s || "—"
const percent = (s:string) => s ? Number(s).toFixed(2)+"%" : "—"
export function formatGoal(rows:GoalRow[], net:string, hires:string, limit:string, notes:string) {
  const active = rows.filter(row=>Object.values(row).some(v=>v.trim()))
  if (!active.length && !net && !hires && !limit && !notes.trim()) return ""
  return [
    title, `1、净增 ${val(net)} 人　增量入职 ${val(hires)} 人`, demand,
    ...active.map(r=>{
      const {planned,resumes}=totals(r)
      return [val(r.customer.trim()),val(r.stock),val(r.added),planned,percent(r.rate),percent(r.hit),resumes].join("｜")
    }),
    `2、流失控制 ${val(limit)} 人`, attrition,
    ...active.map(r=>[val(r.customer.trim()),val(r.loss),val(r.replacement),totals(r).net].join("｜")),
    ...(notes.trim()?["补充说明",notes.trim()]:[]),
  ].join("\n")
}
export function parseGoal(text:string) {
  const lines=text.split(/\r?\n/)
  if (lines[0]!==title || lines[2]!==demand) return
  const split=lines.indexOf(attrition)
  const head=lines[1]?.match(/^1、净增 (\S+) 人\s+增量入职 (\S+) 人$/)
  const limit=lines[split-1]?.match(/^2、流失控制 (\S+) 人$/)
  if (!head || !limit || split<4) return
  const rows:GoalRow[]=[]
  const end=split+1+split-4
  if (lines.length!==end && lines[end]!=="补充说明") return
  const read=(s:string)=>s==="—"?"":s.replace(/%$/,"")
  for (let i=3;i<split-1;i++) {
    const a=lines[i].split("｜"), b=lines[split+i-2]?.split("｜")
    if (a.length!==7 || b?.length!==4 || a[0]!==b[0]) return
    rows.push({customer:read(a[0]),stock:read(a[1]),added:read(a[2]),rate:read(a[4]),
      hit:read(a[5]),loss:read(b[1]),replacement:read(b[2])})
  }
  const result={rows,net:read(head[1]),hires:read(head[2]),limit:read(limit[1]),notes:lines.slice(end+1).join("\n")}
  if (formatGoal(rows,result.net,result.hires,result.limit,result.notes)===lines.join("\n")) return result
}
