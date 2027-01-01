import {FaceGuide} from './Madness'
import {strategies} from '../strategy'
import {useState,useEffect} from 'react'
import {Art,Table} from './Table'
import {Mixer} from './Mixer'
import {key,load,writeSlot,type Profile} from '../profiles'
import {costOf,entry,tides} from '../data/tides'
import {sound} from '../audio'
import {route,presets,catalogue,notes,starter,units,validDeck,tideDeck,balancedTide} from '../duel'

const contacts=[
  {name:'亞瑟',role:'私家偵探',skill:'直覺',text:'每個自己的回合開始時，查看下一張古神低語。'},
  {name:'伊萊亞斯',role:'邪教祭司',skill:'虔誠',text:'每回合第一次主動支付 SIN 時獲得 1 點認知。污染與代償不觸發。'}
] as const
const rules=[
  ['三條勝利路線','讓對手 SIN 歸零，或集滿 12 線索並在活動時花 2 認知揭露真相，或完成 3 次儀式。同名儀式也計入，遺物和被摧毀的儀式不計。儀式路線需在牌組中放入儀式卡。揭露真相是獨立行動，不必打出同名反應牌。'],
  ['地點探索','雙方共用 3 個地點，調查後補上下一處。每個己方活動階段可調查一次。先選地點，再選安定符合門檻、未橫置且非本回合登場的單位。調查會橫置，不能同時侵蝕或留守。調查花 1 認知，若會使 SIN 歸零就不能前往。'],
  ['預組策略','阿卡姆檔案以侵蝕突破。霧城調查局用高安定單位調查，最後記得保留 2 認知。深淵聖約可從沉沒教堂搜尋儀式，等倒數結束才算完成。沉沒聖堂可摧毀對手最早的支援。'],
  ['勝負與開局','雙方各有 30 SIN，歸零立即落敗。同一批結算使雙方歸零時平手。每副牌 40 張，同名最多 3 張。起手 5 張，試玩版牌組有一費單位時起手保證至少一張，你先攻。'],
  ['清醒與活動','重置己方卡牌並補滿認知。首回合 1 點，此後每個自己的回合增加 1，上限 8。後攻在自己的第 1、3 個清醒階段各額外獲得 1 認知，基本上限不變。先攻首回合跳抽，其餘回合抽 1 張。點手牌支付費用，場上可放 5 名人物或異常。剩餘認知可留給反應。'],
  ['侵蝕與自省','點「進入交鋒」，選擇任意數量的進攻者。每次可讓一名安定至少 2 的人物自省，恢復安定的一半，向下取整。剛登場不能侵蝕或自省。行動後橫置，到下次清醒才能再行動。保留直立的卡可防守。'],
  ['安定與代償','點進攻者，再點己方直立的卡，一對一配對。放行時承受全部侵蝕。每次最多讓一名防守人物代償，立即支付 1 SIN 並增加 1 污染，本次安定 +3。即使達到心智上限仍完成交鋒，但 SIN 歸零會立即落敗。'],
  ['反應與結算','進攻方先反應，雙方連續放棄後，後打先結算，途中不能再出牌。修正可累加，目標消失不退費。沒有進攻時通常跳過。卡面優先於通則，禁止優先於允許。'],
  ['污染與崩潰','完全攔截會擋住全部侵蝕。比較 ◆ 侵蝕與 ◇ 安定，較低的卡受 1 污染，平手各受 1。污染不扣 SIN。異常與已翻面的人物達 ○ 心智上限即入院。逐組演出，最後同時結算。'],
  ['精神崩潰與瘋狂','人物首次污染滿時，在整批交鋒後翻成瘋狂面，污染歸零並保留橫置狀態。翻面不算登場。清醒能力在儀式前依場上順序生效，強制侵蝕則在宣告時計算。淨化無法翻回正面。可在牌組編輯展開人物查看另一面。'],
  ['古神與低語','回合結束棄至 7 張，結算一張低語及當前古神效果，最後甦醒值 +1。效果累積，4 起當前玩家失去 1 SIN，8 起恢復量減 1，12 起雙方每次再失去 3 SIN。第 13 次低語首次套用完全甦醒。'],
  ['血潮祭典 · 加速','打出時若對手已有至少 6 枚線索，初始倒數從 2 改為 1。只在入場時判定，已在場的祭典不追溯。費用仍為 2，完成時對手失去 4 SIN。'],
  ['儀式與遺物','每方共用三格，活動階段點手牌放置。己方清醒時依入場順序觸發，儀式倒數至零自動完成並入院。遺物持續留場，同名效果可疊加。沉沒聖堂摧毀對方最先放置的儀式或遺物。'],
  ['本機試玩裁定','自省於宣告時恢復，古神扣血合併結算。空抽扣 3 SIN，低語耗盡重新洗牌，額外認知可超過上限。深呼吸、血之契約與低語內容供試玩。']
]
const pages=['開始遊戲','接觸者選擇','牌組編輯','遊戲規則','設定'] as const
type Page=typeof pages[number]|'主選單'
export function Lobby(){
  const [profile,setProfile]=useState(load)
  const [page,setPage]=useState<Page>('主選單')
  const active=profile.slots[profile.active]
  const [draft,edit]=useState(active.deck)
  const [title,rename]=useState(active.name)
  const [filter,filterBy]=useState('全部')
  const [error,fail]=useState('')
  const [notice,tell]=useState('')
  const [temporary,warn]=useState(false)
  const selected=contacts.find(c=>c.name===profile.contact)!
  function save(p:Partial<Profile>){
    const next={...profile,...p}
    setProfile(next)
    try{localStorage.setItem(key,JSON.stringify(next));warn(false)}catch{warn(true)}
  }
  function go(to:Page){
    sound.start()
    if(to==='牌組編輯'){edit(active.deck);rename(active.name);fail('');filterBy('全部')}
    if(to==='主選單')sound.level(0)
    tell('')
    setPage(to)
    window.scrollTo(0,0)
  }
  useEffect(()=>{document.documentElement.classList.toggle('reduce',profile.reduce)},[profile.reduce])
  const dirty=title.trim()!==active.name||catalogue.some(n=>draft.filter(x=>x===n).length!==active.deck.filter(x=>x===n).length)
  function switchSlot(index:number,remove=false){
    if(remove){
      if(profile.slots.length<=1||!confirm('確定刪除「'+active.name+'」及其未儲存變更？'))return
    }else if(dirty&&!confirm('捨棄未儲存的變更並切換牌組？'))return
    const slots=profile.slots.filter((_,i)=>!remove||i!==profile.active)
    save({slots,active:index})
    rename(slots[index].name)
    edit(slots[index].deck)
    tell('已套用')
    fail('')
  }
  function commit(copy:boolean){
    try{
      const next=writeSlot(profile,title,draft,copy)
      save(next)
      rename(title.trim())
      fail('')
      tell('已套用')
      sound.cue('card')
    }catch(e){fail((e as Error).message)}
  }
  function back(){
    if(page==='牌組編輯'&&dirty&&!confirm('捨棄尚未儲存的牌組變更？'))return
    go('主選單')
  }
  if(page==='開始遊戲')return <Table contact={profile.contact} deck={active.deck} strategy={profile.strategy} opponent={presets[profile.opponent]} home={back}/>
  return <div className="lobby">
    {temporary&&<p role="alert">瀏覽器儲存空間不可用，本次選擇僅保留到重新整理。</p>}
    {page==='主選單'?<div className="title-screen">
      <div className="title-panel">
        <div className="sigil">✧</div>
        <h1>UNNAMEABLE</h1><div className="subtitle">不可名狀之物</div>
        <nav>{pages.map((name,i)=><button key={name} className={i===0?'gold':''} onClick={()=>go(name)}>
          <span aria-hidden="true">{['✦','◉','▤','✧','⚙'][i]}</span>{name}<i>›</i>
        </button>)}</nav>
        <div className="ai-pick"><label>你的牌組　<select value={profile.active} onChange={e=>save({active:Number(e.target.value)})}>
          {profile.slots.map((slot,i)=><option key={i} value={i}>{slot.name} · {route(slot.deck)}</option>)}
        </select></label><label>電腦牌組　<select value={profile.opponent} onChange={e=>save({opponent:e.target.value})}>{Object.entries(presets).map(([name,deck])=><option key={name} value={name}>{name} · {route(deck)}</option>)}</select></label>
          <div>{strategies.map(strategy=><button key={strategy} aria-pressed={strategy===profile.strategy}
            onClick={()=>save({strategy})}>{strategy}</button>)}</div>
          <p>{profile.strategy==='進攻型'?'優先高侵蝕單位，全力進攻。':profile.strategy==='防守型'?'保留安定與反應資源，利用自省續戰。':'優先布置儀式與遺物，保留侵蝕反應。'}</p>
        </div>
        <div className="profile"><Art id={profile.contact==='亞瑟'?14:15}/>
          <div>{selected.role} · {selected.name}<p>{active.name}　／　{active.deck.length} 張牌</p></div>
        </div>
      </div>
      <small className="edition">TEST　0.8　 ◇　 克蘇魯</small>
    </div>:<div className={'folio '+(page==='牌組編輯'?'wide':'')}>
      <div className="folio-top"><button onClick={back}>‹ 主選單</button><h2>{page}</h2></div>
      {page==='接觸者選擇'&&<>
        <div className="portraits">{contacts.map((c,i)=><button key={c.name} aria-pressed={profile.contact===c.name}
          onClick={()=>{save({contact:c.name});sound.cue('card')}}>
          <Art id={14+i}/><small>{c.role}</small><h2>{c.name}</h2>
          <b>{c.skill}</b><p>{c.text}</p><strong>{profile.contact===c.name?'◆ 已選擇':'選擇接觸者'}</strong>
        </button>)}</div>
        <div className="folio-foot"><p>電腦將使用另一位接觸者。</p><button className="gold" onClick={()=>go('開始遊戲')}>開始遊戲</button></div>
      </>}
      {page==='牌組編輯'&&<>
        <div className="archive">
          <label>出戰牌組<select value={profile.active} onChange={e=>switchSlot(+e.target.value)}>
            {profile.slots.map((slot,i)=><option value={i} key={i}>{slot.name}</option>)}
          </select></label>
          <label>牌組名稱<input maxLength={24} value={title} onChange={e=>{rename(e.target.value);fail('')}}/></label>
          <button disabled={!validDeck(draft)} onClick={()=>commit(true)}>另存新牌組</button>
          <button disabled={profile.slots.length===1} onClick={()=>switchSlot(0,true)}>刪除</button>
        </div>
        <p>切換後立即套用。改名後按「另存新牌組」保留原版，按「儲存牌組」則更新目前存檔。</p>
        <div className="templates">載入草稿
          {Object.entries(presets).map(([name,deck])=><button key={name} onClick={()=>{edit(deck);tell('')}}>{name}</button>)}
          <button onClick={()=>{edit(tideDeck);tell('')}}>原版展示</button>
        </div>
        <p>同名最多 3 張。先按 − 移出一張，再按 ＋ 補入另一張。◆ 侵蝕　◇ 安定　○ 心智</p>
        <div className="folio-foot deck-tools"><b aria-live="polite">{draft.length} / 40　{draft.length<40?'還差 '+(40-draft.length)+' 張':dirty?'尚未儲存':notice||'可用於對戰'}</b>
          <button onClick={()=>{edit(active.deck);rename(active.name);fail('');tell('')}}>復原</button>
          <button className="gold" disabled={!validDeck(draft)} onClick={()=>commit(false)}>儲存牌組</button>
        </div>
        {error&&<p role="alert">{error}</p>}
        <div className="filters">{['全部','已選','新卡','人物','異常','事件','反應','儀式','遺物'].map(t=>
          <button key={t} aria-pressed={filter===t} onClick={()=>filterBy(t)}>{t}</button>)}</div>
        <div className="library">{catalogue.map((name,i)=>{
          const c=units.get(name), count=draft.filter(x=>x===name).length
          const type=c?.type??notes[name].split(' · ')[0]
          if(filter!=='全部'&&(filter==='已選'?!count:filter==='新卡'?!tides.includes(name):type!==filter))return null
          return <div className="library-row" key={name}>
            <Art id={i<14?i:i+2}/><div><b>{name}</b><p>{costOf(name)} 費 · {c?c.type+'　◆ '+c.attack+'　◇ '+c.defense+'　○ '+c.mind:notes[name]}</p>{entry[name]&&<p>{entry[name].text}</p>}<FaceGuide base={name}/></div>
            <button aria-label={'移除'+name} disabled={!count} onClick={()=>{edit(draft.filter((_,j)=>j!==draft.indexOf(name)));tell('')}}>−</button>
            <strong>{count}</strong>
            <button aria-label={'加入'+name} disabled={count>=3||draft.length>=40} onClick={()=>{edit([...draft,name]);tell('')}}>＋</button>
          </div>
        })}</div>
      </>}
      {page==='遊戲規則'&&rules.map(([title,body],i)=><div key={title} className="rule"><h3>0{i+1}　{title}</h3><p>{body}</p></div>)}
      {page==='設定'&&<><Mixer inline/><label className="motion"><input type="checkbox" checked={profile.reduce}
        onChange={e=>save({reduce:e.target.checked})}/> 減少戰鬥動畫</label><p>設定會自動保存在此瀏覽器。系統開啟減少動態效果時會優先套用。</p></>}
    </div>}
  </div>
}


