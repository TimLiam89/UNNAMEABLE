import {sound} from './audio'

export async function deal(root:HTMLElement,mode:'opening'|0|1){
  if(document.documentElement.classList.contains('reduce')||matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const cards=Array.from(root.querySelectorAll<HTMLElement>('.hand .card'))
  const pending=mode===1?[]:mode===0?cards.slice(-1):cards
  const flights:Promise<void>[]=[]
  const restore: (()=>void)[]=[]
  for(const card of pending)card.style.visibility='hidden'
  try{
    for(const seat of [0,1]){
      if(mode!=='opening'&&mode!==seat)continue
      const row=root.querySelector<HTMLElement>('[data-seat="'+seat+'"]')!
      const top=row.querySelector<HTMLElement>('.watcher')!
      const held=row.querySelector<HTMLElement>('.held')!
      const deck=row.querySelector<HTMLElement>('[data-count=deck]')!
      const hand=row.querySelector<HTMLElement>('[data-count=hand]')!
      const n=Number(hand.textContent),left=Number(deck.textContent)
      const total=mode==='opening'?n:1
      restore.push(()=>{delete deck.dataset.amount;delete hand.dataset.amount})
      deck.dataset.amount=String(left+total)
      hand.dataset.amount=String(n-total)
      for(let i=0;i<total;i++){
        flights.push((async()=>{
          const delay=mode==='opening'?i*205+seat*97:0
          if(delay)await new Promise(done=>setTimeout(done,delay))
          const dest=seat?held:pending[i]
          const a=top.getBoundingClientRect(),b=dest.getBoundingClientRect()
          const dx=b.left+b.width/2-a.left-a.width/2,dy=b.top+b.height/2-a.top-a.height/2
          const back=top.cloneNode(true) as HTMLElement
          back.className='watcher flying'
          Object.assign(back.style,{left:a.left+'px',top:a.top+'px',width:a.width+'px',height:a.height+'px'})
          root.append(back)
          try{
            deck.dataset.amount=String(left+total-i-1)
            if(!seat)sound.cue('card')
            const duration=seat?445:600
            const end=seat?'scale(.36)':'scale('+b.width/a.width+','+b.height/a.height+') rotateY(90deg)'
            await back.animate([
              {transform:'none'},
              {transform:'translate(-9px,-22px) rotate(-7deg) scale(1.13)',offset:.2},
              {transform:'translate('+dx*.55+'px,'+(dy*.55-30)+'px) rotate(-4deg) scale(1.52)',offset:.59},
              {transform:'translate('+dx+'px,'+dy+'px) '+end,opacity:seat?0:1}
            ],{duration,easing:'ease-in-out'}).finished
            back.remove()
            hand.dataset.amount=String(n-total+i+1)
            if(!seat){
              dest.style.visibility=''
              await dest.animate([{transform:'perspective(550px) rotateY(-90deg)'},{transform:'perspective(550px) rotateY(0deg)'}],165).finished
            }
          }finally{back.remove()}
        })())
      }
    }
    await Promise.allSettled(flights)
  }finally{
    for(const card of pending)card.style.visibility=''
    for(const reset of restore)reset()
  }
}
