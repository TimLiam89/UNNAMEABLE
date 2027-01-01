import {bloodThreshold} from '../data/tides'
import type {Duel} from '../duel'
import {locations,type Site} from '../data/locations'
import './explore.css'

// Silhouettes on the shared location cards, in location deck order.
const scenes=[
  'M8 78V44L48 19 88 44V78H79V48H69V78H58V48H39V78H28V48H18V78Z M1 44L48 12 95 44Z',
  'M10 78L22 27H39L52 78Z M15 27L30 13 46 27Z M19 30V18H42V30Z M50 72L68 58H95L86 72Z M74 55V21L93 55Z',
  'M5 80V32L20 16 35 32V46H59V32L75 16 91 32V80H55V57H41V80Z M45 44V6H50V44Z M35 16H60V21H35Z',
  'M9 80V49L25 27V49L45 4 61 49V35L85 54V80H56V62L46 49 36 62V80Z',
  'M0 80L17 31 29 16 20 62 39 48 55 4 68 21 54 50 77 38 94 10 87 73 96 80Z',
  'M6 80V42H90V80H80V48H70V80H60V48H51V80H41V48H32V80H22V48H15V80Z M3 40L20 22H74L94 40Z M29 22Q46 -12 65 22Z'
]
export function Explore({duel,active,site,select,reveal}:{
  duel:Duel,active:boolean,site?:Site,select:(site?:Site)=>void,reveal:()=>void
}){
  const g=duel.game,p=duel.human
  const threat=duel.bot.rituals+duel.bot.supports.filter(x=>x.type==='儀式'&&x.delay===1).length>=3
  const status=p.searched?'本回合已調查':!p.cognition?'認知不足':site?'選擇下方發光單位':!p.field.some(c=>!c.tapped&&!c.fresh)?'需非新登場的直立單位':'選地點，再選單位 · 每回合一次'
  return <div className="explore">
    <div className="expedition">
      <b>探索 · 1 認知</b>
      {p.clues>=bloodThreshold&&<small className="alert">敵方新打出的血潮祭典倒數 1</small>}
      {threat&&<small className="alert">敵方下次清醒可完成第三次儀式</small>}
      {duel.bot.clues>=9&&<small className="alert">敵方線索 {duel.bot.clues}/12</small>}
      <span>{active?status:'等待活動階段'}</span>
      {p.clues===12?<button disabled={!active||!g.canReveal} onClick={reveal}>揭露真相 · 2 認知</button>:<small>12 線索＋2 認知 或 3 次儀式獲勝</small>}
    </div>
    {g.places.map(s=>{
      const eligible=active&&p.field.some(c=>g.canSearch(c,s))
      const id=locations.indexOf(s)
      return <button key={s.name} disabled={!eligible} aria-pressed={s===site}
        onClick={()=>select(s===site?undefined:s)} className={'destination place'+id}>
        <svg viewBox="0 0 96 84" aria-hidden="true"><circle cx="60" cy="35" r="28"/><path d={scenes[id]}/></svg>
        <strong>{s.name}</strong>
        <span>◇ ≥ {s.need}　線索 +{s.clues}</span>
        {eligible&&p.clues<bloodThreshold&&p.clues+s.clues>=bloodThreshold&&<small className="threshold">⚠ 達 6 線索 · 敵方血潮可加速</small>}
        <small>{s.cost>=p.sin?'SIN 不足':s.effect}</small>
      </button>
    })}
  </div>
}
