import {createServer} from 'vite'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const server=await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',optimizeDeps:{noDiscovery:true}})
const {Duel,starter,tideDeck,balancedTide,units,validDeck}=await server.ssrLoadModule('/src/duel.ts')
const {strategies}=await server.ssrLoadModule('/src/strategy.ts')
const {Match}=await server.ssrLoadModule('/src/engine/match.ts')
await server.close()
const next=process.argv.includes('--v06')
const dir=next?'reports/v0.6/':'reports/v0.5/'
mkdirSync(dir,{recursive:true})
function csv(file,rows){
  writeFileSync(dir+file+'.csv','\ufeff'+rows.map(row=>row.join(',')).join('\r\n')+'\r\n')
}
function rng(seed){
  return ()=>{
    let t=seed+=0x6D2B79F5
    t=Math.imul(t^t>>>15,t|1)
    t^=t+Math.imul(t^t>>>7,t|61)
    return ((t^t>>>14)>>>0)/4294967296
  }
}
const decks=['阿卡姆','深潮']
const schedule=[]
// 7×28 + 2×27 blocks, removing one block from two diagonal matchups.
for(let k=0;k<28;k++)for(const a of strategies)for(const b of strategies){
  if(k===27&&a===b&&a!==strategies[1])continue
  const seed=56000000+schedule.length/4
  for(const first of [0,1])for(const arthur of [0,1])schedule.push({seed,styles:[a,b],first,arthur})
}
assert.equal(schedule.length,1000)
function run(legacy,classic=true,offset=0,deck=balancedTide){
  const opponent=legacy?tideDeck:deck
  assert.ok(validDeck(opponent)&&validDeck(starter))
  return schedule.map(({seed,styles,first,arthur})=>{
    seed+=offset
    const g=new Duel(rng(seed),arthur===0?'亞瑟':'伊萊亞斯',starter,{opponent,first,legacy,classic,v06:true},styles).game
    assert.equal(g.phase,'終局')
    assert.equal(g.history.filter(h=>h.action.startsWith('後攻補償')).length,
      legacy?0:Number(g.turn>=2)+Number(g.turn>=6))
    const actions=g.history.map(h=>h.action)
    const stats=g.seats.map((p,s)=>{
      assert.equal(p.field.length+p.supports.length+p.deck.length+p.asylum.length+p.hand.length,40)
      return {
        sin:p.sin,
        attacks:g.history.filter(h=>h.seat===s&&h.action.startsWith('宣告侵蝕')).reduce((n,h)=>n+Number(h.action.match(/\d+/)[0]),0),
        reflect:g.history.filter(h=>h.seat===s&&h.action.includes('自省')).length,
        react:actions.filter(n=>n.startsWith('座位 '+s+' 打出')).length,
        ritual:g.history.filter(h=>h.seat===s&&h.action.startsWith('完成 ')).length,
        play:g.history.filter(h=>h.seat===s&&h.action.startsWith('打出 ')).map(h=>h.action.slice(3)).join('、')
      }
    })
    const blocked=actions.filter(x=>x.startsWith('安定 ')).reduce((n,x)=>n+Number(x.slice(3)),0)
    const compensation=actions.filter(x=>x.startsWith('代償 ')).length
    return {seed,styles,first,arthur,blocked,compensation,w:g.winner,t:g.turn,end:g.history.at(-2).phase,stats}
  })
}
const current=run(false,!next)
// Isolated baseline in this CLI process. Earlier card values, same strategy code.
const changes=[['守燈人','attack',1],['魂燈水母','attack',2],['沉船潛水員','cost',4]]
const baselineValues=changes.map(([n,k])=>units.get(n)[k])
let earlier,control
if(next){
  earlier=run(false)
  // Keep the v0.5 AI decisions. Encounter reads the actual rules directly from config.
  const descriptor=Object.getOwnPropertyDescriptor(Match.prototype,'fullIntercept')
  try{
    Object.defineProperty(Match.prototype,'fullIntercept',{get:()=>false,configurable:true})
    control=run(false,false)
  }finally{Object.defineProperty(Match.prototype,'fullIntercept',descriptor)}
}else try{
  changes.forEach(([n,k,v])=>units.get(n)[k]=v)
  earlier=run(true)
}finally{
  changes.forEach(([n,k],i)=>units.get(n)[k]=baselineValues[i])
}
const count=(rs,f)=>rs.filter(f).length
const avg=(rs,f)=>+(rs.reduce((s,r)=>s+f(r),0)/rs.length).toFixed(3)
const outcomes=[['規則','分組','場次','阿卡姆勝','深潮勝','平手','先攻勝','後攻勝','平均回合','中位數','最短','最長','進入第13回合']]
const performance=[['規則','策略','對方策略','出戰','勝','負','和','先攻勝','後攻勝','每場侵蝕單位數','每場自省','每場反應','每場儀式完成']]
const sets=next?[['v0.5',earlier],['v0.6',current],['intercept-only',control]]:[['v0.5',current],['v0.4',earlier]]
for(const [version,rs] of sets){
  const summarize=(group,rows)=>{
    const t=rows.map(r=>r.t).sort((x,y)=>x-y)
    const n=t.length
    assert.equal(count(rows,r=>r.first===0),n/2)
    outcomes.push([version,group,n,...[0,1,'draw'].map(w=>count(rows,r=>r.w===w)),
      count(rows,r=>r.first===r.w),count(rows,r=>1-r.first===r.w),avg(rows,r=>r.t),
      (t[n/2-1]+t[n/2])/2,t[0],t.at(-1),count(rows,r=>r.t>=13)])
  }
  summarize('合計',rs)
  for(const a of strategies)for(const b of strategies)
    summarize(a+' × '+b,rs.filter(r=>r.styles[0]===a&&r.styles[1]===b))
  for(const a of strategies){
    for(const i of [0,1])summarize(decks[i]+a,rs.filter(r=>r.styles[i]===a))
    for(const b of ['全部',...strategies]){
      const entries=rs.flatMap(r=>[0,1].filter(s=>r.styles[s]===a&&(b==='全部'||r.styles[1-s]===b)).map(s=>({
        ...r.stats[s],w:r.w===s,l:r.w===1-s,d:r.w==='draw',first:s===r.first})))
      performance.push([version,a,b,entries.length,...['w','l','d'].map(k=>count(entries,e=>e[k])),
        count(entries,e=>e.first&&e.w),count(entries,e=>!e.first&&e.w),
        ...['attacks','reflect','react','ritual'].map(k=>avg(entries,e=>e[k]))])
    }
  }
  csv(version+'-games',[['場次','種子','阿卡姆策略','深潮策略','先攻','亞瑟','勝方','回合','結束階段',
    ...decks.flatMap(n=>['SIN','侵蝕','自省','反應','儀式完成','活動出牌'].map(k=>n+k))],
    ...rs.map((r,i)=>[i+1,r.seed,...r.styles,decks[r.first],decks[r.arthur],decks[r.w]??'平手',r.t,r.end,...r.stats.flatMap(x=>Object.values(x))])])
  if(next&&version==='v0.5')assert.equal(readFileSync(dir+'v0.5-games.csv','utf8')===readFileSync('reports/v0.5/v0.5-games.csv','utf8'),true,'v0.5 baseline mismatch')
  if(next)csv(version+'-combat',[['場次','攔截','代償','阿卡姆登場','深潮登場'],...rs.map((r,i)=>[i+1,r.blocked,r.compensation,...r.stats.map(s=>s.play.split('、').filter(n=>units.has(n)).length)])])
  if(next)console.log(version,'blocks/comp/attacks',...['blocked','compensation','attacks'].map(k=>rs.reduce((n,r)=>n+(r[k]??r.stats[0].attacks+r.stats[1].attacks),0)))
  for(const k of ['first','arthur','end'])for(const v of new Set(rs.map(r=>r[k]))){
    const part=rs.filter(r=>r[k]===v)
    console.log(version,k,v,part.length,...[0,1,'draw'].map(w=>count(part,r=>r.w===w)))
  }
}
if(next){
  const swap=(from,to)=>{const d=balancedTide.slice()
    from.forEach((name,i)=>{const j=d.indexOf(name);assert.ok(j>=0);d[j]=to[i]})
    assert.ok(validDeck(d));return d}
  const four=['迷航羅盤','迷航羅盤','禁書殘頁','禁書殘頁']
  const early=['報社記者','狂熱信徒','老練的警探','老練的警探']
  const six=[...four,'深淵屏障','蝕日之環']
  const trials=[['原版',balancedTide],['換兩張羅盤',swap(four.slice(0,2),early)],
    ['換四張',swap(four,early)],['換六張',swap(six,[...early,'深潛者','深潛者'])]]
  const tests=[['批次','方案','阿卡姆勝','深潮勝','平手','先攻勝','後攻勝','平均回合','第13回合','深潮進攻勝','深潮防守勝','深潮控制勝']]
  for(const offset of [0,1000000])for(const [name,deck] of trials){
    const rows=offset===0&&deck===balancedTide?current:run(false,false,offset,deck)
    tests.push([offset?'獨立種子':'原種子',name,...[0,1,'draw'].map(w=>count(rows,r=>r.w===w)),count(rows,r=>r.w===r.first),count(rows,r=>r.w===1-r.first),avg(rows,r=>r.t),count(rows,r=>r.t>=13),...strategies.map(s=>count(rows,r=>r.styles[1]===s&&r.w===1))])
  }
  csv('trials',tests)
}
csv('matchups',outcomes)
csv('strategies',performance)
console.log(outcomes.slice(0,18).map(r=>r.join(' ')).join('\n'))
console.log(performance.slice(0,13).map(r=>r.join(' ')).join('\n'))


// Bootstrap whole seed blocks within each strategy cell, keeping all four matches together.
const cells=new Map()
for(let i=0;i<current.length;i+=4){
  const rs=current.slice(i,i+4),os=earlier.slice(i,i+4)
  const key=rs[0].styles.join('/')
  if(!cells.has(key))cells.set(key,[])
  cells.get(key).push([count(rs,r=>r.w===0),count(rs,r=>r.w===1),count(rs,r=>r.w===r.first),
    count(rs,r=>r.w===1)-count(os,r=>r.w===1),count(rs,r=>r.w===r.first)-count(os,r=>r.w===r.first),
    ...(next?[rs.reduce((s,r,j)=>s+r.t-os[j].t,0)/100,
    count(rs,r=>r.w===r.first)-count(rs,r=>r.w===1-r.first),
    count(rs,r=>r.w===0)-count(rs,r=>r.w===1),
    count(rs,r=>r.w===0)-count(os,r=>r.w===0),
    count(rs,r=>r.t>=13)-count(os,r=>r.t>=13)]:[])])
}
const sample=rng(31415926),values=Array.from({length:next?10:5},()=>[])
for(let k=0;k<5000;k++){
  const totals=values.map(()=>0)
  for(const blocks of cells.values())for(let i=0;i<blocks.length;i++){
    const v=blocks[Math.floor(sample()*blocks.length)]
    for(let j=0;j<v.length;j++)totals[j]+=v[j]
  }
  totals.forEach((n,j)=>values[j].push(n/10))
}
const limits=values.map((vs,i)=>{
  vs.sort((a,b)=>a-b)
  return [['阿卡姆勝率%','深潮勝率%','先攻勝率%','深潮勝率變化百分點','先攻勝率變化百分點','平均回合變化','先後攻勝率差百分點','牌組勝率差百分點','阿卡姆勝率變化百分點','進入第13回合變化百分點'][i],+vs[125].toFixed(3),+vs[4874].toFixed(3)]
})
console.log(limits)
csv('intervals',[['指標','95%下界','95%上界'],...limits])
