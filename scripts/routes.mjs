import {createServer} from 'vite'
import assert from 'node:assert/strict'
const server=await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',optimizeDeps:{noDiscovery:true}})
const {Duel,starter,inquiry,covenant}=await server.ssrLoadModule('/src/duel.ts')
await server.close()
const decks=[starter,inquiry,covenant],style=['進攻型','防守型','控制型']
for(const [a,b] of [[0,1],[0,2],[1,2]]){
  const wins=[0,0,0],reasons=[{},{}]
  let turns=0,flips=0,affected=0,abilities=0
  for(let i=0;i<200;i++){
    let seed=Number(process.argv[2]??702500)+Math.floor(i/4)
    const random=()=>{
      let t=seed+=0x6D2B79F5
      t=Math.imul(t^t>>>15,t|1)
      t^=t+Math.imul(t^t>>>7,t|61)
      return ((t^t>>>14)>>>0)/4294967296
    }
    const g=new Duel(random,i%4<2?'亞瑟':'伊萊亞斯',decks[a],{opponent:decks[b],first:i%2,v071:!process.argv.includes("--v08")},[style[a],style[b]]).game
    assert.equal(g.phase,'終局')
    assert.ok(g.fullIntercept)
    for(const p of g.seats)assert.equal(p.deck.length+p.hand.length+p.asylum.length+p.field.length+p.supports.length,40)
    const w=g.winner==='draw'?2:g.winner
    wins[w]++
    if(w<2)reasons[w][g.victory]=(reasons[w][g.victory]??0)+1
    const n=g.history.filter(h=>h.action.startsWith('瘋狂翻面')).length
    flips+=n
    affected+=Number(n>0)
    abilities+=g.history.filter(h=>h.action.startsWith('瘋狂能力')).length
    turns+=g.turn
  }
  console.log(style[a],style[b],wins,reasons,turns/200,{flips,affected,abilities})
}
