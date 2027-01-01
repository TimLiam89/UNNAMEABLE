import {useLayoutEffect,useRef} from 'react'
import {createPortal} from 'react-dom'
import type {Duel} from '../duel'
import './clash.css'

export function Clash({duel,step}:{duel:Duel,step:number}){
  const svg=useRef<SVGSVGElement>(null)
  const hits=duel.strikes
  const g=duel.game
  useLayoutEffect(()=>{
    const layer=svg.current
    if(!layer)return
    const board=layer.parentElement!
    const row=(i:number)=>board.querySelector('[data-seat="'+i+'"]')!
    function draw(){
      const origin=board.getBoundingClientRect()
      hits.forEach((h,i)=>{
        const source=row(h.side).querySelector('.slots')!.children[h.from]
        const target=h.blocked?row(1-h.side).querySelector('.slots')!.children[h.to]:row(1-h.side).querySelector('.identity')
        const line=layer!.querySelectorAll('path')[i]
        if(!source||!target||!line)return
        const rect=(node:Element)=>{
          const box=node.getBoundingClientRect()
          if(!node.classList.contains('spent'))return box
          const half=Math.min(box.width*.85,box.width*box.width*.96/box.height)/2
          return {left:box.left,width:box.width,top:box.top+box.height/2-half,bottom:box.top+box.height/2+half}
        }
        const a=rect(source),b=rect(target)
        const x=a.left+a.width/2-origin.left,y=(h.side?a.bottom:a.top)-origin.top
        const u=b.left+b.width/2-origin.left,v=(h.side?b.top:b.bottom)-origin.top
        const m=(y+v)/2
        line.setAttribute('d',`M ${x} ${y} C ${x} ${m}, ${u} ${m}, ${u} ${v}`)
      })
    }
    draw()
    const observer=new ResizeObserver(draw)
    observer.observe(board)
    board.addEventListener('scroll',draw,true)
    return ()=>{observer.disconnect();board.removeEventListener('scroll',draw,true)}
  })
  if(!hits.length)return null
  const total=hits.reduce((n,h)=>n+h.damage,0)
  const current=hits[step]
  return <>
    <svg className="threads" ref={svg} aria-hidden="true">
      {hits.map((h,i)=><path key={i} stroke={h.blocked?'#60ffe0':'#ff8569'}
        strokeDasharray={h.blocked?undefined:'6 5'} opacity={current && step!==i ? .12 : .83}
        strokeWidth={step===i||duel.focus===duel.attacks[i]?4:2}/>)}
    </svg>
    <div className="forecast" aria-live="polite">
      <strong>{g.stage==='ready'?'結算':'預覽'} · {g.actor?'你':'電腦'}受直擊 {total?'−'+total:0} SIN</strong>
      <small>{g.stage==='ready'?'逐組顯示，最後同時生效':'綠線攔截，紅虛線直擊。已計入打出的反應，後續反應仍可改變結果。'}</small>
      {hits.map((h,i)=><div key={i} className={step===i?'playing':''}>
        <b>{h.label}</b><span className={h.blocked?'safe':'danger'}>{h.effect}</span>
      </div>)}
    </div>
    {current&&createPortal(<div className="caption">交鋒 {step+1} / {hits.length}　{current.label}<br/>{current.effect}</div>,document.body)}
  </>
}
