import {createServer} from 'vite'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const server=await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',optimizeDeps:{noDiscovery:true}})
const {Duel,starter,tideDeck,catalogue,units,notes}=await server.ssrLoadModule('/src/duel.ts')
const {costOf,spellMap}=await server.ssrLoadModule('/src/data/tides.ts')
const {Match}=await server.ssrLoadModule('/src/engine/match.ts')
await server.close()
// Reproduce the archived 0.4 study within this isolated script only.
units.get('守燈人').attack=1
units.get('魂燈水母').attack=2
units.get('沉船潛水員').cost=4
const decks=[starter,tideDeck],names=['阿卡姆檔案','深潮密儀']
const count=(xs,x)=>xs.filter(v=>v===x).length
const sum=xs=>xs.reduce((a,b)=>a+b,0)
const pct=(a,b)=>b?+(a*100/b).toFixed(2):null
const mean=xs=>sum(xs)/xs.length
let base=20261219; const seedFor=i=>base+i
function rng(seed){
  return ()=>{
    let t=seed+=0x6D2B79F5
    t=Math.imul(t^t>>>15,t|1)
    t^=t+Math.imul(t^t>>>7,t|61)
    return ((t^t>>>14)>>>0)/4294967296
  }
}
function play(seed,first,arthur){
  const g=new Duel(rng(seed),arthur?'伊萊亞斯':'亞瑟',starter,{opponent:tideDeck,first,legacy:true}).game
  assert.equal(g.phase,'終局')
  const used=[[],[]],trigger=[[],[]]
  for(const {action,seat} of g.history){
    const m=action.match(/^(?:座位 ([01]) )?打出 (.+)$/u)
    if(m)used[m[1]??seat].push(m[2])
    const proc=action.match(/^(?:完成|遺物) (.+)$/u)
    if(proc)trigger[seat].push(proc[1])
  }
  const seen=g.seats.map((p,s)=>{
    const copy=[...decks[s]]
    for(const n of p.deck){
      const i=copy.indexOf(n)
      assert.ok(i>=0)
      copy.splice(i,1)
    }
    assert.equal(copy.length,p.hand.length+p.field.length+p.supports.length+p.asylum.length)
    for(const n of new Set(used[s]))assert.ok(count(used[s],n)<=count(copy,n))
    return copy
  })
  return {seed,first,arthur,w:g.winner,t:g.turn,sin:g.seats.map(p=>p.sin),end:g.history.at(-2).phase,used,seen,trigger}
}
function series(){
  const games=[]
  for(let i=0;i<250;i++)for(const arthur of [0,1])for(const first of [0,1])games.push(play(seedFor(i),first,arthur))
  return games
}
const games=series()
const scenarios=[]
function compare(label,swaps=[],changes=[]){
  const saved=[...tideDeck]
  const undo=[]
  try{
    for(const [a,b] of swaps){
      const idx=tideDeck.indexOf(a)
      assert.ok(idx>=0&&count(tideDeck,b)<3)
      tideDeck[idx]=b
    }
    for(const [n,k,value] of changes){
      const c=units.get(n)??spellMap.get(n)
      assert.ok(c&&k in c)
      undo.push(()=>c[k]=prior)
      const prior=c[k]
      c[k]=value
    }
    const rs=label==='原始'?games:series()
    const wins=s=>rs.filter(r=>r.w===s).length
    const row=[label,wins(0),wins(1),wins('draw'),rs.filter(r=>r.w===r.first).length,mean(rs.map(r=>r.t)),rs.filter(r=>r.first===1&&r.w===1).length,rs.filter(r=>r.first===0&&r.w===1).length]
    console.log(row.join(' '))
    scenarios.push(row)
  }finally{
    tideDeck.splice(0,tideDeck.length,...saved)
    undo.reverse().forEach(f=>f())
  }
}
function summary(group,rows){
  const turns=rows.map(r=>r.t).sort((a,b)=>a-b)
  const w=rows.map(r=>r.w)
  return [group,w.length,count(w,0),count(w,1),count(w,'draw'),pct(count(w,0),w.length),pct(count(w,1),w.length),mean(turns),turns[0],(turns[w.length/2-1]+turns[w.length/2])/2,turns.at(-1)]
}
const stats=[summary('全體',games)]
for(const i of [0,1]){
  stats.push(summary(names[i]+'先攻',games.filter(r=>r.first===i)))
  stats.push(summary(names[i]+'使用亞瑟',games.filter(r=>r.arthur===i)))
  for(const a of [0,1])stats.push(summary(names[i]+'先攻／'+names[a]+'使用亞瑟',games.filter(r=>r.first===i&&r.arthur===a)))
}
console.log(stats.map(r=>r.join(' ')).join('\n'))
console.log('first',games.filter(r=>r.first===r.w).length,'turns',Object.fromEntries([...new Set(games.map(r=>r.t))].map(t=>[t,games.filter(r=>r.t===t).length])))
console.log('end',Object.fromEntries([...new Set(games.map(r=>r.end))].map(t=>[t,games.filter(r=>r.end===t).length])))
const rows=[]
for(const s of [0,1])for(const n of catalogue.filter(x=>decks[s].includes(x))){
  const seen=sum(games.map(r=>count(r.seen[s],n)))
  const plays=sum(games.map(r=>count(r.used[s],n)))
  const played=games.filter(r=>r.used[s].includes(n))
  const type=units.get(n)?.type??notes[n].split(' · ')[0]
  const row=[names[s],n,type,costOf(n),count(decks[s],n),seen,plays,pct(plays,seen),played.length,pct(played.length,games.length),sum(games.map(r=>count(r.trigger[s],n)))]
  rows.push(row)
  console.log(s,n,...row.slice(5))
}
const dir='reports/balance'
mkdirSync(dir,{recursive:true})
function csv(file,header,data){
  writeFileSync(dir+'/'+file+'.csv','\ufeff'+[header,...data].map(r=>r.join(',')).join('\r\n')+'\r\n')
}
csv('summary',['分組','場次','阿卡姆勝','深潮勝','平手','阿卡姆勝率%','深潮勝率%','平均回合','最短','中位數','最長'],stats)
csv('usage',['牌組','卡名','類型','費用','每副張數','入手張次','打出張次','入手使用率%','使用場數','對局使用率%','儀式完成或遺物觸發次數'],rows)
csv('games',['場次','牌序種子','先攻','亞瑟所屬','勝方','回合數','終局階段','阿卡姆剩餘SIN','深潮剩餘SIN','阿卡姆入手清單非順序','深潮入手清單非順序','阿卡姆打出','深潮打出','阿卡姆觸發','深潮觸發'],games.map((r,i)=>[i+1,r.seed,names[r.first],names[r.arthur],names[r.w]??'平手',r.t,r.end,...r.sin,...[...r.seen,...r.used,...r.trigger].map(a=>a.join('、'))]))

const dead=[['沉沒聖堂','魂燈水母'],['沉沒聖堂','裂顎海鰻']]
const tempo=[...dead,['紫晶顱骨','沉船潛水員'],['紫晶顱骨','玄武岩巨像'],['凝視深淵','低語的肉塊'],['凝視深淵','無面的訪客']]
const speed=[['血潮祭典','delay',1],['凝視深淵','delay',1]]
const nerf=[['無面的訪客','attack',4],['低語的肉塊','attack',3]]
compare('原始')
compare('換聖堂',dead)
compare('換六張',tempo)
compare('兩儀式提速',[],speed)
compare('肉塊降攻',[],nerf.slice(1))
compare('訪客降攻',[],nerf.slice(0,1))
compare('雙降攻',[],nerf)
compare('換聖堂與提速',dead,speed)
compare('換六張與雙降攻',tempo,nerf)
compare('換聖堂提速雙降攻',dead,[...speed,...nerf])
const diver=[['沉船潛水員','cost',3]]
const jelly=[['魂燈水母','attack',3]]
const scholar=[['密考學者','cost',2]]
const ward=[['守燈人','attack',2]]
const giant=[['玄武岩巨像','cost',4]]
const boosts=[...diver,...jelly,...scholar,...ward,...giant]
for(const change of boosts)compare(change[0]+'單改',[],[change])
compare('五張強化',[],boosts)
compare('換聖堂五張強化',dead,boosts)
compare('換六張五張強化',tempo,boosts)
const defensive=[...dead,['紫晶顱骨','守燈人'],['紫晶顱骨','沉船潛水員'],['赤月碎裂','守夜燭陣'],['赤月碎裂','密考學者'],['凝視深淵','玄武岩巨像'],['凝視深淵','老練的警探']]
compare('防守八換',defensive)
compare('防守八換五強化',defensive,boosts)
compare('防守八換三強化',defensive,[...diver,...jelly,...ward])
const originalWake=Match.prototype.wake
for(const turn of [2,4,6]){
  try{
    Match.prototype.wake=function(){
      originalWake.call(this)
      if(this.turn===turn&&this.winner===null)this.seats[this.actor].cognition++
    }
    compare('原始後攻加一T'+turn)
    compare('防守八換三強化後攻加一T'+turn,defensive,[...diver,...jelly,...ward])
  }finally{Match.prototype.wake=originalWake}
}
for(const turns of [[2,4],[4,6],[2,6]]){
  try{
    Match.prototype.wake=function(){
      originalWake.call(this)
      if(turns.includes(this.turn)&&this.winner===null)this.seats[this.actor].cognition++
    }
    compare('防守八換三強化後攻加一T'+turns.join('+'),defensive,[...diver,...jelly,...ward])
  }finally{Match.prototype.wake=originalWake}
}
for(const start of [20261219,31000000]){
  base=start
  const group=base===20261219?'基準牌序':'獨立複驗'
  if(base!==20261219)compare('複驗原始')
  for(const [turns,amount] of [[[2,6],1],[[4],2],[[2],2]]){
    try{
      Match.prototype.wake=function(){
        originalWake.call(this)
        if(turns.includes(this.turn)&&this.winner===null)this.seats[this.actor].cognition+=amount
      }
      if(start!==20261219||amount===2) compare(group+'防守八換三強化後攻加'+amount+'T'+turns.join('+'),defensive,[...diver,...jelly,...ward])
    }finally{Match.prototype.wake=originalWake}
  }
}
csv('variants',['每組1000場','阿卡姆勝','深潮勝','平手','先攻勝','平均回合','深潮先攻勝場','深潮後攻勝場'],scenarios)





