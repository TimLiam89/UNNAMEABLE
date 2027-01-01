import {useLayoutEffect,useState,useRef} from 'react'
import {flushSync} from 'react-dom'
import {deal} from '../deal'
import '../deal.css'
import {bloodThreshold,costOf,entry,spellMap} from '../data/tides'
import {Duel, units, notes,catalogue} from '../duel'
import type {Unit} from '../engine/state'

import {animateTurn} from '../effects'
import {Explore} from './Explore'
import type {Site} from '../data/locations'
import {Clash} from './Clash'
import {sound,turnSounds} from '../audio'
import {Breakdown,FaceGuide,MadArt,type Turnover} from './Madness'
import {forced,reverse} from '../data/madness'
import {Mixer} from './Mixer'

const names=[...catalogue.slice(0,14),'亞瑟','伊萊亞斯',...catalogue.slice(14)]
export function Art({id}:{id:number}){
  if(id>=16){
    const index=id-16,row=Math.floor(index/4)
    const y=[0,289,575,830,1050,1254]
    const x=row===4?[0,625,1254]:[0,313,627,940,1254]
    const col=index%4
    const w=x[col+1]-x[col]-10,h=y[row+1]-y[row]-10
    return <div className="art" aria-hidden="true"><svg width="100%" height="100%" viewBox={[x[col]+5,y[row]+5,w,h].join(' ')} preserveAspectRatio="xMidYMid slice">
      <image href="./tides.png" width="1254" height="1254"/>
    </svg></div>
  }
  return <div aria-hidden="true" className="art"><div style={{
    backgroundPosition:(id%4)*100/3+'% '+Math.floor(id/4)*100/3+'%'
  }}/></div>
}
export function Table({contact,deck,home,strategy,opponent}:{opponent:string[],strategy:import('../strategy').Strategy,contact:import('../duel').Contact,deck:string[],home:()=>void}){
  const create=()=>new Duel(Math.random,contact,deck,undefined,['進攻型',strategy],opponent)
  const [d,reset]=useState(create)
  const portrait=contact==='亞瑟'?14:15
  const rival=contact==='亞瑟'?'伊萊亞斯':'亞瑟'
  const [,render]=useState(0)
  const [site,selectSite]=useState<Site>()
  const [flip,setFlip]=useState<Turnover>()
  const finishFlip=useRef<()=>void>(()=>{})
  const [step,setStep]=useState(-1)
  const [surge,notifySurge]=useState('')
  useLayoutEffect(()=>{
    if(!surge)return
    const id=setTimeout(()=>notifySurge(''),2400)
    return ()=>clearTimeout(id)
  },[surge])
  const [paused,setPaused]=useState(false)
  const hold=useRef(false)
  const resume=useRef<(()=>void)|undefined>(undefined)
  function togglePause(){
    hold.current=!hold.current
    setPaused(hold.current)
    if(!hold.current)resume.current?.()
  }
  useLayoutEffect(()=>{
    const root=document.querySelector('main')!
    const atlas=new Image()
    atlas.src='./madness.png'
    d.stepTurns=true
    root.inert=true
    void deal(root,'opening').finally(()=>{root.inert=false})
  },[d])
  const run=async(fn:()=>void)=>{
    const root=document.querySelector('main')!
    if(root.inert) return
    sound.start()
    try{
      let action=fn
      while(true){
        const initial=d.game.awakening
        const before=d.game.seats.map(x=>x.sin)
        const start=d.game.history.length
        const resolving=d.game.stage==='ready'&&d.attacks.length>0
        root.inert=true
        const beforeFlip=new Set(d.game.seats.flatMap(x=>x.field.filter(c=>c.original)))
        action()
        const entries=d.game.history.slice(start)
        if(entries.some(e=>e.action.startsWith('瘋狂翻面'))){
          for(const [i,seat] of d.game.seats.entries())for(const card of seat.field){
            if(!card.original||beforeFlip.has(card))continue
            sound.cue('madness')
            await new Promise<void>(done=>{
              const timer=setTimeout(done,3200)
              finishFlip.current=()=>{clearTimeout(timer);done()}
              flushSync(()=>setFlip({card,owner:i?'電腦':'你'}))
            })
            flushSync(()=>setFlip(undefined))
          }
        }
        const triggered=entries.filter(h=>h.action.startsWith('血潮加速'))
        if(triggered.length)notifySurge((triggered[0].seat?'電腦':'你')+' · 血潮祭典加速'+(triggered.length>1?' × '+triggered.length:'')+'　倒數 2 → 1')
        for(const h of entries){
          if(h.action.startsWith('瘋狂翻面'))d.report.unshift(h.action)
          else if(/^(瘋狂能力|血潮加速|調查 |完成 |遺物 )/.test(h.action))d.report.unshift((h.seat?'電腦':'你')+' · '+h.action)
        }
        const cues=turnSounds(entries,initial)
        const whispers=entries.filter(h=>h.action.startsWith('低語 ')).map(h=>h.action)
        let delay=0
        for(const cue of cues){
          if(cue==='card'||cue==='taint'||cue==='blood'){
            sound.cue(cue,delay)
            delay+=.11
          }
        }
        await animateTurn([],d.game.seats.map((p,i)=>p.sin-before[i]),whispers)
        if(d.game.stage==='ready'&&d.attacks.length){
          const hits=d.strikes
          for(const [i,hit] of hits.entries()){
            flushSync(()=>{setStep(i);render(x=>x+1)})
            await animateTurn([[hit]],[0,0],[])
            if(hold.current)await new Promise<void>(done=>{resume.current=done})
            resume.current=undefined
          }
          setStep(-1)
          action=()=>d.continueTurn()
          continue
        }
        sound.level(d.game.awakening)
        delay=.12
        for(const cue of cues){
          if(cue==='whisper'||cue==='awaken'){
            sound.cue(cue,delay,d.game.awakening>=12)
            delay+=.6
          }
        }
        const drew=entries.at(-1)?.action==='抽牌'
        if(resolving){
          flushSync(()=>{setStep(-1);render(x=>x+1)})
          if(d.game.phase!=='結束'||(!d.game.actor&&d.human.hand.length>7))break
          action=()=>d.continueTurn()
          continue
        }
        if(!drew && d.game.phase!=='清醒')break
        flushSync(()=>render(x=>x+1))
        if(drew)await deal(root,d.game.actor)
        else if(root.querySelector('.spent')&&!document.documentElement.classList.contains('reduce')&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
          await new Promise(done=>setTimeout(done,440))
        action=()=>d.continueTurn()
      }
    } finally {
      root.inert=false
      hold.current=false
      setPaused(false)
      setStep(-1)
      render(x=>x+1)
    }
  }
  const g=d.game,p=d.human, s=g.stage, over=g.winner!==null
  const discard=g.phase==='結束'&&!g.actor&&p.hand.length>7, pair=s==='pairing', comp=s==='compensation', rx=s==='reaction'
  const need=p.hand.length-7
  const sources=g.history.flatMap((e,i)=>{
    const prior=g.history[i-1]
    if(!prior)return []
    return e.sin.flatMap((v,j)=>{
      const loss=prior.sin[j]-v
      if(loss<=0)return []
      const name=e.action==='交鋒結算'?'未攔截直擊':e.action.startsWith('代償 ')?e.action.split(' 污染')[0]:e.action
      return ['第 '+e.turn+' 回合 · '+(j?'電腦':'你')+' SIN −'+loss+' ｜ '+name]
    })
  })
  const recent=sources.filter(line=>line.split(' · ')[0]===sources.at(-1)?.split(' · ')[0])
  const ready=p.field.some(c=>!c.tapped&&!c.fresh)
  const exploring=g.phase==='活動'&&!g.actor&&!d.declaring
  const label=over?'再玩一局':discard?'棄牌並結束':pair?'確認防守':comp?'不代償':rx?'放棄反應':d.declaring?
    (d.attacks.length?'發動侵蝕 × '+d.attacks.length:'確認保留') :ready?'進入交鋒':'結束回合'
  const hint=over?'雙方結算完畢':site?'點選發光單位前往'+site.name+'，花 1 認知並橫置。':discard?'選擇要棄掉的手牌 '+d.discarded.size+' / '+need:
    pair?'點攻擊者，再點己方直立卡。配對即擋住全部傷害，未配對會直擊。':
    comp?'可跳過。代償支付 1 SIN、污染 +1、安定 +3。剩 1 SIN 時會落敗。':
    rx?d.reaction?'點己方場上的目標套用「'+d.reaction+'」。':'可打出反應牌，或放棄反應。':
    d.declaring?p.field.some(forced)?'偏執警探必須出擊，每名失去 1 SIN。仍可選擇其他單位。':'點己方卡選擇侵蝕，也能選一人自省。未選的卡保留防守。':
    p.hand.some(n=>d.canPlay(n))?'點亮起的手牌出牌。新登場的卡下回合才能侵蝕。':'可保留認知用於反應，或派直立單位探索地點。'
  function row(enemy:boolean){
    const side=enemy?d.bot:p
    return <><section data-seat={enemy?1:0}>
      <div className="identity"><Art id={enemy?29-portrait:portrait}/><small>{enemy?'電腦　'+rival+' · '+strategy:'你　'+contact} · {d.routes[enemy?1:0]}型</small>
      <b>{side.sin} <small>SIN</small></b>
      <div className="meter"><div style={{width:side.sin/30*100+'%'}}/></div>
      認知 {side.cognition} / {side.limit}{enemy&&[1,3].includes(side.turns)&&<small>（後攻 +1）</small>}<br/><span className="held">手牌 <span data-count="hand">{side.hand.length}</span></span>
      <div className="objectives">線索 {side.clues}/12　儀式 {side.rituals}/3</div>
      <details><summary>精神病院 {side.asylum.length}</summary>{side.asylum.map(c=>typeof c==='string'?c:c.name).join('、')||'空'}</details></div>
      <div className="slots">{Array.from({length:5},(_,i)=>{
        const c=side.field[i]
        if(!c) return <div className="empty" key={i}><i>✧</i></div>
        const attack=d.attacks.indexOf(c)
        const block=d.attacks.findIndex(a=>d.blocks.get(a)===c)
        const can=!over && (enemy?pair&&attack>=0:
          site?g.canSearch(c,site):pair?!c.tapped:comp?block>=0&&c.type==='人物':rx?!!d.reaction&&d.targets.includes(c):d.declaring&&!c.tapped&&!c.fresh)
        return <div key={i+c.name} title={c.original?reverse.get(c.original)?.text:undefined} className={"piece "+(c.original?"insane ":"")+(c.tapped?"spent ":"")+(c.pollution?"tainted":"")}>
          <button disabled={!can} onClick={()=>run(()=>{
              if(site){g.investigate(c,site);selectSite(undefined);sound.cue('card')}
              else d.choose(c)
            })}
            className={d.focus===c?'focus':attack>=0||block>=0||d.reflect===c?'selected':''}>
            {c.original?<MadArt base={c.original}/>:<Art id={names.indexOf(c.name)}/>}<small>{c.original?'狂 · ':''}{attack>=0?'侵蝕 '+(attack+1):block>=0?'安定 '+(block+1):d.reflect===c?'自省':c.tapped?'已行動':c.fresh?'登場':c.type}</small>
            <strong>{c.name}</strong>{stats(c)}
          </button>
          {!enemy&&can&&d.declaring&&c.type==='人物'&&c.defense>=2&&
            <button className="tiny" onClick={()=>run(()=>{d.attacks=d.attacks.filter(a=>a!==c);d.reflect=d.reflect===c?undefined:c})}>{d.reflect===c?'取消':'自省'}</button>}
        </div>
      })}</div>
      <div className="draw-stack">
        <div className={'watcher'+(side.deck.length?'':' depleted')} aria-hidden="true"><i><b/></i></div>
        牌庫 <span data-count="deck">{side.deck.length}</span>
      </div>
    </section>
    {side.field.some(c=>c.original)&&<div className="supports">
      <b>{enemy?'敵方':'己方'} · 瘋狂</b>
      {side.field.map((c,i)=>c.original&&<FaceGuide key={i+c.name} base={c.original} open/>)}
    </div>}
    {side.supports.length>0&&<div className="supports">
      <b>{enemy?'敵方':'己方'} · {side.supports.length}/3</b>
      {side.supports.map((card,i)=><div key={i+card.name} className={card.accelerated?"blood-active":""}>
        <Art id={names.indexOf(card.name)}/><div><strong>{card.accelerated?'加速 · ':''}{card.name} · {card.delay===undefined?'遺物':'倒數 '+card.delay}</strong>
        <p>{card.name==='血潮祭典'?'完成時對手失去 4 SIN':spellMap.get(card.name)?.text}</p></div>
      </div>)}
    </div>}</>
  }
  function stats(c:Unit){return <span className="stats"><b>◆ {c.attack}</b><b>◇ {c.defense}</b><b>○ {c.pollution}/{c.mind}</b></span>}
  const restart=()=>{notifySurge('');selectSite(undefined);sound.level(0);sound.start();reset(create())}
  return <><Mixer/>{flip&&<Breakdown event={flip} front={<Art id={names.indexOf(flip.card.original!)}/>} done={()=>finishFlip.current()}/>}{surge&&<div role="status" className="blood-notice">{surge}</div>}{step>=0&&<button className="pause-clash" onClick={togglePause}>{paused?'繼續結算':'暫停結算'}</button>}<main>
    <header><i>✧</i><strong>UNNAMEABLE</strong><small>不可名狀之物</small>
      <div className="round">第 {g.turn} 回合</div><button onClick={()=>{if(confirm('離開後將結束本局，返回主選單？'))home()}}>主選單</button><button onClick={()=>{if(confirm('放棄本局並重新洗牌？'))restart()}}>重新開局</button></header>
    <div className="mobile-god">克蘇魯　·　甦醒 {g.awakening} / 12 <small>{g.peek(0)??"深海的低語"}</small></div>
    <div className="layout"><div><div className={s&&d.attacks.length?"arena engaged":"arena"}>
    {row(true)}
    {!s&&!over&&<Explore duel={d} active={exploring} site={site} select={selectSite}
      reveal={()=>run(()=>{selectSite(undefined);g.revealTruth();sound.cue('awaken')})}/>}

    <div className="action"><div><b>✦　{over?'終局':s==='ready'?'交鋒結算':discard?'棄牌':pair?'防守配對':comp?'代償':rx?'反應':d.declaring?'宣告侵蝕':'你的活動階段'}</b>
      <p>{s==='ready'?'全部交鋒結束後同步更新污染與 SIN':hint}</p></div>
      {d.declaring&&<button onClick={()=>run(()=>{d.declaring=false;d.attacks=[];d.reflect=undefined})}>返回</button>}
      {pair&&<button onClick={()=>run(()=>{d.blocks.clear();d.focus=d.attacks[0]})}>清除</button>}
      {site?<button onClick={()=>selectSite(undefined)}>取消調查</button>:s!=='ready'&&<button className="gold" disabled={discard&&d.discarded.size!==need} onClick={()=>over?restart():run(()=>d.next())}>{label}</button>}</div>
    {row(false)}
    <Clash duel={d} step={step}/>
    </div>
    {(d.lastClash.length>0||sources.length>0)&&<div className="ledger">
      {d.lastClash.length>0&&<details open={g.history.slice(-9).some(x=>x.action==='交鋒結算')&&!s}><summary>上次交鋒 · {d.lastClash.length} 組　查看污染與直擊來源</summary>
        {d.lastClash.map((line,i)=><div key={i}>{line}</div>)}</details>}
      {sources.length>0&&<strong>最近 SIN 損失</strong>}
      {recent.map((line,i)=><em key={i}>{line}</em>)}
      {sources.length>recent.length&&<details><summary>全部 SIN 損失</summary>{sources.slice().reverse().map((line,i)=><div key={i}>{line}</div>)}</details>}
    </div>}
    <h3>你的手牌　{p.hand.length}　 <small>左上角為認知費用　 ◆ 侵蝕　◇ 安定　○ 污染／心智</small></h3>
    <div className="hand">{p.hand.map((n,i)=>{
      const fast=n==='血潮祭典'&&d.bot.clues>=bloodThreshold
      const c=units.get(n)
      return <button key={i+n} className={'card '+(fast?'blood-ready ':'')+(c?.type==='異常'?'odd ':!c?'spell ':'')+(d.discarded.has(i)||d.reaction===n?'selected':'')}
        disabled={!!site||over||(!discard&&!d.canPlay(n))} onClick={()=>run(()=>d.hand(i))}>
        <small><em>{costOf(n)}</em> {c?.type??notes[n].split(' ·')[0]}</small>
        <Art id={names.indexOf(n)}/><strong>{n}</strong>{entry[n]&&<span className="ability">{entry[n].text}</span>}
        {c?stats({...c,tapped:false,pollution:0}):<span>{fast?'血潮加速 · 倒數 1，下次清醒對手失去 4 SIN':notes[n].split(' · ')[1]}</span>}
      </button>
    })}</div></div>
    <aside><div className="god" key={g.awakening}><small>C T H U L H U</small><h2>克蘇魯</h2></div>
      <b>{['沉睡','夢囈','躁動','甦醒'][Math.min(3,Math.floor(g.awakening/4))]}　{g.awakening} / 12</b>
      <div className="meter"><div style={{width:Math.min(100,g.awakening/12*100)+'%'}}/></div>
      <p>{["每回合結束，揭開一張低語。","每次低語後，當前玩家失去 1 SIN。","夢囈持續，所有恢復量減少 1。","躁動持續，雙方額外失去 3 SIN。"][Math.min(3,Math.floor(g.awakening/4))]}</p>
      {g.peek(0)&&<p className="vision">直覺 · 下一張低語<br/>{g.peek(0)}</p>}
      <p>勝利目標 · 對手 SIN 歸零、12 線索後揭露真相，或完成 3 次儀式。</p><details><summary>瘋狂卡面與能力</summary>
      {[...new Set(g.seats.flatMap(x=>x.field.map(c=>c.original??c.name).filter(n=>reverse.has(n))))].map(n=><FaceGuide base={n} key={n}/>)}
      <p>人物第一次污染滿時翻面，第二次入院。異常直接入院。</p></details>
      <h3>近期紀錄</h3>{d.report.slice(0,4).map((x,i)=><p key={i}>{x}</p>)}
      <details><summary>完整對局紀錄</summary>{g.history.slice().reverse().map((x,i)=><p key={i}>{x.turn} · {x.seat?'電腦回合':'你的回合'} · {x.action}　{x.sin.join(' / ')}</p>)}</details>
      <details><summary>玩法與試玩規則</summary><p>勝利條件為對手 SIN 歸零、集滿 12 線索後花 2 認知揭露真相，或完成 3 次儀式。每回合可選一處地點並橫置一名符合安定要求的非新登場單位，調查花 1 認知。</p><p>每回合補滿認知，上限逐次增加至 8。侵蝕後無法在對手回合防守。自省恢復安定的一半，向下取整。比較侵蝕與安定，敗者受 1 污染，平手雙方各受 1。完全攔截後不扣 SIN，人物污染第一次達心智上限時翻成瘋狂面，污染歸零，再次達上限時入院。異常直接入院。未攔截才會直擊。代償另付 1 SIN。</p>
      <p>甦醒值 4 起當前玩家每次低語後扣 1，8 起恢復量減 1。血之契約、深呼吸及低語為試玩內容。伊萊亞斯每回合首次主動支付 SIN 獲得 1 認知。</p></details>
    </aside></div>
    {over&&<div className="veil"><article><Art id={g.winner===0?portrait:g.winner===1?29-portrait:10}/><h1>{g.winner==='draw'?'雙雙沉淪':g.winner===0?'你贏了':'電腦勝利'}</h1><b>{g.victory}</b><p>線索　你 {p.clues} ｜ 電腦 {d.bot.clues}<br/>完成儀式　你 {p.rituals} ｜ 電腦 {d.bot.rituals}</p><p>{d.lastClash.map((line,i)=><small style={{display:'block'}} key={i}>{line}</small>)}</p><p>{recent.join("　")}</p><p>第 {g.turn} 回合　你 {p.sin} ｜ 電腦 {d.bot.sin}</p><button onClick={home}>主選單</button> <button className="gold" onClick={restart}>再玩一局</button></article></div>}
  </main></>
}



