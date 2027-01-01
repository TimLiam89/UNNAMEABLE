import {createServer} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
const server=await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',optimizeDeps:{noDiscovery:true}})
const {Duel,starter,inquiry,covenant,validDeck}=await server.ssrLoadModule('/src/duel.ts')
const {strategies}=await server.ssrLoadModule('/src/strategy.ts')
const {spellMap}=await server.ssrLoadModule('/src/data/tides.ts')
const {Match}=await server.ssrLoadModule('/src/engine/match.ts')
await server.close()
const names=['阿卡姆檔案','霧城調查局','深淵聖約'],decks=[starter,inquiry,covenant]
const ways=['精神崩潰','揭露真相','禁忌儀式','雙雙沉淪']
const patched=process.argv.includes('--v071')
const bloodCard=spellMap.get('血潮祭典')
assert.equal(bloodCard.accelerateAt,6)
if(!patched)delete bloodCard.accelerateAt
const dir=patched?'reports/v0.7.1/':'reports/v0.7/'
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
const groups=[[0,1],[0,2],[1,2]]
function run(base,trial=false){
  const rows=[]
  for(const [j,[a,b]] of groups.entries()){
    if(trial&&b!==2)continue
    for(let k=0;k<(trial?90:[83,83,84][j]);k++){
      const seed=base+j*1000+k
      const styles=[strategies[k%3],strategies[(Math.floor(k/3)+k+j)%3]]
      for(const first of [0,1])for(const arthur of [0,1]){
        const g=new Duel(rng(seed),arthur===0?'亞瑟':'伊萊亞斯',decks[a],{opponent:decks[b],first,v071:true},styles).game
        assert.equal(g.phase,'終局')
        assert.ok(g.fullIntercept&&g.places.length===3&&ways.includes(g.victory))
        const w=g.winner==='draw'?-1:[a,b][g.winner]
        const stats=g.seats.map((p,i)=>{
          assert.equal(p.deck.length+p.hand.length+p.asylum.length+p.field.length+p.supports.length,40)
          const actions=g.history.filter(e=>e.seat===i).map(e=>e.action)
          const ritual=n=>spellMap.get(n)?.type==='儀式'
          const played=actions.filter(n=>n.startsWith('打出 ')&&ritual(n.slice(3))).length
          const left=p.supports.filter(x=>ritual(x.name)).length
          const lost=played-p.rituals-left
          assert.ok(lost>=0)
          return [p.sin,p.clues,p.rituals,played,left,lost,p.hand.filter(ritual).length,actions.filter(n=>n.startsWith('調查 ')).length]
        })
        const fast=g.history.filter(e=>e.action.startsWith('血潮加速')).length
        rows.push({fast,j,a,b,seed,styles,f:[a,b][first],arthur:[a,b][arthur],w,t:g.turn,v:g.victory,phase:g.history.at(-2).phase,stats})
      }
    }
  }
  return rows
}
const count=(rs,f)=>rs.filter(f).length
const mean=(rs,f)=>+(rs.reduce((n,r)=>n+f(r),0)/rs.length).toFixed(3)
const byWay=rs=>ways.map(v=>count(rs,r=>r.v===v))
const main=run(71000000)
assert.equal(main.length,1000)
const cols=['SIN','線索','儀式完成','儀式打出','倒數中','遭摧毀','手中儀式','調查次數']
csv('cross-games',[['序號','種子','甲','乙','甲策略','乙策略','先攻','亞瑟','勝者','勝因','終局階段','回合',...['甲','乙'].flatMap(x=>cols.map(c=>x+c))],
 ...main.map((r,i)=>[i+1,r.seed,names[r.a],names[r.b],...r.styles,names[r.f],names[r.arthur],names[r.w]??'平手',r.v,r.phase,r.t,...r.stats.flat()])])
const summary=[['分組','場數','甲勝','乙勝','平手','先攻勝','後攻勝','平均回合','中位數','最短','最長',...ways]]
for(let j=-1;j<3;j++){
  const rs=main.filter(r=>j===-1||r.j===j),ts=rs.map(r=>r.t).sort((a,b)=>a-b)
  summary.push([j===-1?'全部':groups[j].map(n=>names[n]).join(' × '),rs.length,...(j===-1?['','']:[count(rs,r=>r.w===r.a),count(rs,r=>r.w===r.b)]),count(rs,r=>r.w<0),count(rs,r=>r.w===r.f),count(rs,r=>r.w>=0&&r.w!==r.f),mean(rs,r=>r.t),(ts[ts.length/2-1]+ts[ts.length/2])/2,ts[0],ts.at(-1),...byWay(rs)])
}
const details=[['牌組','策略','出戰','勝','負','平','先攻場','先攻勝','後攻勝','平均回合',...ways.slice(0,3)]]
for(const [i,name] of names.entries())for(const s of ['全部',...strategies]){
  const rs=main.filter(r=>(r.a===i||r.b===i)&&(s==='全部'||r.styles[Number(r.b===i)]===s)),wins=rs.filter(r=>r.w===i)
  assert.equal(count(rs,r=>r.f===i),rs.length/2)
  details.push([name,s,rs.length,wins.length,count(rs,r=>r.w>=0&&r.w!==i),count(rs,r=>r.w<0),rs.length/2,count(wins,r=>r.f===i),count(wins,r=>r.f!==i),mean(rs,r=>r.t),...byWay(wins).slice(0,3)])
}
const diagnostic=[['對手','結果','場數','完成0','完成1','完成2','完成3','打出不足3','已完成2且倒數中','有被摧毀','完成2且手牌有儀式',...cols.map(c=>'平均'+c)]]
for(const a of [-1,0,1])for(const win of [true,false]){
  const rs=main.filter(r=>r.b===2&&(a===-1||r.a===a)&&(win?r.w===2:r.w===r.a)).map(r=>r.stats[1])
  diagnostic.push([names[a]??'全部',win?'勝':'負',rs.length,...[0,1,2,3].map(n=>count(rs,x=>x[2]===n)),count(rs,x=>x[3]<3),count(rs,x=>x[2]===2&&x[4]>0),count(rs,x=>x[5]>0),count(rs,x=>x[2]===2&&x[6]>0),...cols.map((_,i)=>mean(rs,x=>x[i]))])
}
for(const [key,rows] of Object.entries({summary,details,diagnostic})){
  csv(key,rows)
  console.log(rows.map(x=>x.join(' ')).join('\n'))
}
for(const v of ways){
 const rs=main.filter(r=>r.v===v)
 console.log(v,mean(rs,r=>r.t),count(rs,r=>r.f===r.w))
}
const paired=[]
if(!patched){
const trials=[['起始種子','方案','場數','深淵勝','對阿卡姆勝','對霧城勝','平手','深淵先攻勝','深淵後攻勝','禁忌儀式勝','平均回合']]
const abyss=spellMap.get('凝視深淵'),blood=spellMap.get('血潮祭典'),book=spellMap.get('禁書殘頁')
const display=Match.prototype.play
for(const base of [72000000,73000000])for(const [title,card,patch,threshold] of [['原版',abyss,{}],['凝視深淵費用2',abyss,{cost:2}],['凝視深淵倒數1',abyss,{delay:1}],['血潮祭典倒數1',blood,{delay:1}],['禁書殘頁代價1',book,{sinCost:1}],['凝視深淵倒數1且抽2',abyss,{delay:1,completeDraw:2}],['追趕血潮6',blood,{},6],['追趕雙儀式6',null,{},6],['追趕雙儀式9',null,{},9]]){
 const original={...card}
 try{
  if(card)Object.assign(card,patch)
  if(threshold)Match.prototype.play=function(name){
    const short=this.seats[1-this.actor].clues>=threshold&&
      (card?name===card.name:['凝視深淵','血潮祭典'].includes(name))
    const out=display.call(this,name)
    if(short){
      const placed=this.seats[this.actor].supports.at(-1)
      assert.equal(placed.name,name)
      placed.delay=1
    }
    return out
  }
  assert.ok(decks.every(validDeck))
  const rs=run(base,true),wins=rs.filter(r=>r.w===2)
  if(title==='原版'||title==='追趕血潮6')paired.push(rs.filter(r=>r.a===1))
  trials.push([base,title,rs.length,wins.length,...[0,1].map(a=>count(wins,r=>r.a===a)),count(rs,r=>r.w<0),count(wins,r=>r.f===2),count(wins,r=>r.f!==2),count(wins,r=>r.v==='禁忌儀式'),mean(rs,r=>r.t)])
 }finally{Match.prototype.play=display;if(card)Object.assign(card,original)}
}
csv('variants',trials)
console.log(trials.map(x=>x.join(' ')).join('\n'))
}
const random=rng(7700000)
function interval(rows,score){
 const cells=new Map()
 for(let i=0;i<rows.length;i+=4){
  const key=rows[i].j+'-'+rows[i].styles.join('-')
  if(!cells.has(key))cells.set(key,[])
  cells.get(key).push(rows.slice(i,i+4).reduce((v,r)=>v+score(r),0))
 }
 const values=Array.from({length:5000},()=>{
  let n=0
  for(const blocks of cells.values())for(let i=0;i<blocks.length;i++)n+=blocks[Math.floor(random()*blocks.length)]
  return +(n*100/rows.length).toFixed(1)
 }).sort((a,b)=>a-b)
 return [values[125],values[4874]]
}
if(patched){
  const old=readFileSync('reports/v0.7/cross-games.csv','utf8').trim().split(/\r?\n/).slice(1)
  assert.equal(old.length,main.length)
  const compared=main.map((r,i)=>{
    const x=old[i].split(',')
    assert.deepEqual(x.slice(1,8),[String(r.seed),names[r.a],names[r.b],...r.styles,names[r.f],names[r.arthur]])
    const prior=names.indexOf(x[8])
    if(!r.fast)assert.deepEqual([r.w,r.v,r.t],[prior,x[9],Number(x[11])])
    return {...r,prior,oldTurn:Number(x[11]),oldWay:x[9],change:Number(r.w===2)-Number(prior===2)}
  })
  csv('paired',[['場次','版本前勝方','版本後勝方','前勝因','後勝因','前回合','後回合','加速次數'],...compared.map((r,i)=>[i+1,names[r.prior]??'平手',names[r.w]??'平手',r.oldWay,r.v,r.oldTurn,r.t,r.fast])])
  const changed=compared.filter(r=>r.a===1&&r.b===2)
  console.log('affected',count(compared,r=>r.fast),compared.reduce((s,r)=>s+r.fast,0),'flips',count(changed,r=>r.change>0),count(changed,r=>r.change<0))
  csv('uncertainty',[['指標','下界','上界'],['先減後百分點',...interval(main,r=>r.w<0?0:r.f===r.w?1:-1)],
    ...[0,1,2].map(i=>[names[i]+'勝率%',...interval(main.filter(r=>r.a===i||r.b===i),r=>Number(r.w===i))]),
    ['深淵對霧城提升百分點',...interval(changed,r=>r.change)]])
}else{
const delta=paired[0].concat(paired[2]).map((r,i)=>{
 const other=paired[i<360?1:3][i%360]
 assert.equal(other.seed,r.seed)
 return {...r,change:Number(other.w===2)-Number(r.w===2)}
})
csv('uncertainty',[['指標','下界','上界'],['先減後百分點',...interval(main,r=>r.w<0?0:r.f===r.w?1:-1)],
 ...[0,1,2].map(i=>[names[i]+'勝率%',...interval(main.filter(r=>r.a===i||r.b===i),r=>Number(r.w===i))]),
 ['追趕血潮6對霧城提升百分點',...interval(delta,r=>r.change)]])
}

