import type {Strike} from './duel'
import {sound} from './audio'

const center=(el:Element)=>{
  const r=el.getBoundingClientRect()
  return {x:r.left+r.width/2,y:r.top+r.height/2}
}
function target(side:number,index:number){
  const row=document.querySelector('[data-seat="'+side+'"]')!
  return index<0 ? row.querySelector('.identity')! : row.querySelector('.slots')!.children[index]
}

function float(el:Element,text:string,color:string){
  const tag=document.createElement('div')
  tag.className='float'
  tag.textContent=text
  const {x,y}=center(el)
  Object.assign(tag.style,{left:x+'px',top:y+'px',color})
  document.body.append(tag)
  tag.animate([{opacity:0,transform:'translate(-50%,0)'},{opacity:1,offset:.18},
    {opacity:1,offset:.74},{opacity:0,transform:'translate(-50%,-76px)'}],
    {duration:1250,easing:'ease-out'}).onfinish=()=>tag.remove()
}

async function cast(batch:Strike[]){
  sound.cue('sweep')
  const canvas=document.createElement('canvas')
  canvas.className='battle'
  const scale=Math.min(2,devicePixelRatio)
  canvas.width=innerWidth*scale
  canvas.height=innerHeight*scale
  document.body.append(canvas)
  const ctx=canvas.getContext('2d')!
  ctx.scale(scale,scale)
  const paths=batch.map(hit=>{
    const source=target(hit.side,hit.from), dest=target(1-hit.side,hit.to)
    const a=center(source), b=center(dest)
    const color=hit.side?'#ff8973':'#67ffe6'
    const sparks=Array.from({length:32},()=>({
      angle:Math.random()*Math.PI*2,speed:30+Math.random()*130
    }))
    return {source,dest,a,b,color,sparks,hit}
  })
  let impacted=false
  await new Promise<void>(done=>{
    const start=performance.now()
    function paint(now:number){
      const t=Math.min(1,(now-start)/850)
      ctx.clearRect(0,0,innerWidth,innerHeight)
      ctx.globalCompositeOperation='lighter'
      for(const {source,dest,a,b,color,sparks,hit} of paths){
        ctx.save()
        ctx.shadowBlur=14
        ctx.shadowColor=color
        ctx.strokeStyle=color
        ctx.fillStyle=color
        ctx.lineCap='round'
        const u=Math.min(1,(t/.47)**2)
        for(let k=0;k<3;k++){
          ctx.beginPath()
          ctx.lineWidth=k===0?3:1
          ctx.globalAlpha=Math.max(0,1-Math.max(0,t-.47)*4)
          for(let i=0;i<=32;i++){
            const v=u*i/32
            const offset=Math.sin(v*12+k*2+t*8)*Math.sin(Math.PI*v)*(8+k*8)
            ctx.lineTo(a.x+(b.x-a.x)*v+offset,a.y+(b.y-a.y)*v)
          }
          ctx.stroke()
        }
        if(t>=.47){
          if(!impacted){
            dest.animate([{filter:'brightness(2.5)',translate:'-5px'},{translate:'6px'},{translate:'0px',filter:'brightness(1)'}],300)
            if(hit.counter) float(source,'污染 +1','#d2a3ff')
            if(hit.taint) float(dest,'污染 +1','#d2a3ff')
            else float(dest,hit.blocked?'安定':'直擊',color)
          }
          const f=(t-.47)/.53
          ctx.globalAlpha=1-f
          ctx.lineWidth=4*(1-f)
          ctx.beginPath()
          ctx.arc(b.x,b.y,8+Math.sqrt(f)*70,0,Math.PI*2)
          ctx.stroke()
          for(const {angle,speed} of sparks){
            const r=speed*f
            ctx.fillRect(b.x+Math.cos(angle)*r,b.y+Math.sin(angle)*r+45*f*f,3,3)
          }
        }
        ctx.restore()
      }
      if(t>=.47 && !impacted){
        impacted=true
        sound.impact(batch)
      }
      if(t<1) requestAnimationFrame(paint)
      else done()
    }
    requestAnimationFrame(paint)
  })
  canvas.remove()
}

export async function animateTurn(batches:Strike[][],delta:number[],whispers:string[]){
  if(document.documentElement.classList.contains('reduce')||matchMedia('(prefers-reduced-motion: reduce)').matches){
    for(const batch of batches) sound.impact(batch)
    return
  }
  for(const batch of batches) await cast(batch)
  delta.forEach((value,i)=>{
    if(value) float(target(i,-1),(value>0?'+':'')+value+' SIN',value>0?'#74efd3':'#ff9988')
  })
  if(whispers.length){
    const toast=document.createElement('div')
    toast.className='omen'
    toast.textContent=whispers.join('　✧　')
    document.body.append(toast)
    toast.animate([{opacity:0},{opacity:1,offset:.15},{opacity:1,offset:.8},{opacity:0}],2100)
      .onfinish=()=>toast.remove()
  }
}
