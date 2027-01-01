import type {Strike} from './duel'

export type Cue = 'card'|'sweep'|'impact'|'taint'|'whisper'|'awaken'|'blood'|'madness'
type Entry = {action:string,phase:string,awakening:number}
export function turnSounds(entries:Entry[],initial:number){
  let level=initial
  const cues:Cue[]=[]
  for(const e of entries){
    if(e.action.startsWith('血潮加速')) cues.push('blood')
    if(e.action.includes('打出 ')) cues.push('card')
    if(e.action.startsWith('代償 ')) cues.push('taint')
    if(e.phase==='低語' && e.action.startsWith('低語')){
      cues.push('whisper')
      if(Math.min(3,Math.floor(e.awakening/4))>Math.min(3,Math.floor(level/4))) cues.push('awaken')
      level=e.awakening
    }
  }
  return cues
}

const defaults={music:32,fx:55,muted:false}
const key='unnameable.audio.v1'
function preferences(){
  if(typeof window==='undefined') return defaults
  try{
    const v=JSON.parse(localStorage.getItem(key)??'null')
    if(typeof v?.muted==='boolean' && [v.music,v.fx].every(n=>Number.isInteger(n)&&n>=0&&n<=100))
      return v as typeof defaults
  }catch{ /* private browsing */ }
  return defaults
}

// A shared, softly limited stereo mix. Every voice has a finite lifetime.
class Soundscape {
  settings=preferences()
  private ctx?:AudioContext
  private music!:GainNode
  private fx!:GainNode
  private noise!:AudioBuffer
  private next=0
  private bar=0
  private stage=0
  private timer?:number
  private running=false

  start(){
    if(this.settings.muted || typeof AudioContext==='undefined') return
    try{
      if(!this.ctx){
        const c=new AudioContext()
        const limiter=c.createDynamicsCompressor()
        limiter.threshold.value=-14
        limiter.ratio.value=8
        limiter.connect(c.destination)
        this.music=c.createGain()
        this.fx=c.createGain()
        this.music.gain.value=0
        this.fx.gain.value=0
        this.music.connect(limiter)
        this.fx.connect(limiter)
        this.noise=c.createBuffer(1,c.sampleRate*3,c.sampleRate)
        const samples=this.noise.getChannelData(0)
        for(let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1
        this.ctx=c
        this.volume()
        document.addEventListener('visibilitychange',()=>{
          if(document.hidden) void c.suspend().catch(()=>{})
          else if(!this.settings.muted) this.start()
        })
      }
      if(this.ctx.state==='suspended') void this.ctx.resume().catch(()=>{})
      if(!this.running){
        this.running=true
        this.score()
        this.timer=window.setInterval(()=>this.score(),350)
      }
    }catch{ /* Keep the board playable when audio devices are unavailable. */ }
  }
  private volume(){
    if(!this.ctx) return
    for(const k of ['music','fx'] as const){
      this[k].gain.setTargetAtTime(this.settings.muted?0:this.settings[k]/100,this.ctx.currentTime,.025)
    }
  }
  set(change:Partial<typeof defaults>){
    const silent=!this.settings.music
    this.settings={...this.settings,...change}
    try{localStorage.setItem(key,JSON.stringify(this.settings))}catch{ /* optional storage */ }
    this.volume()
    if(this.settings.muted){
      window.clearInterval(this.timer)
      this.running=false
    }else {
      this.start()
      if(silent && this.settings.music && this.ctx) this.score()
    }
  }
  level(value:number){ this.stage=Math.min(3,Math.floor(value/4)) }

  private voice(bus:GainNode,t:number,duration:number,from:number,to:number,
    volume:number,attack:number,pan=0,type:OscillatorType|'air'='sine',q=2){
    const c=this.ctx!
    const env=c.createGain(), stereo=c.createStereoPanner()
    stereo.pan.value=pan
    env.connect(stereo).connect(bus)
    env.gain.setValueAtTime(0,t)
    env.gain.linearRampToValueAtTime(volume,t+attack)
    env.gain.exponentialRampToValueAtTime(.00001,t+duration)
    const end=t+duration+.02
    if(type==='air'){
      const n=c.createBufferSource(), f=c.createBiquadFilter()
      n.buffer=this.noise
      n.loop=true
      f.type='bandpass'
      f.Q.value=q
      f.frequency.setValueAtTime(from,t)
      f.frequency.exponentialRampToValueAtTime(to,t+duration)
      n.connect(f).connect(env)
      n.start(t,Math.random()*2)
      n.stop(end)
    }else{
      const osc=c.createOscillator()
      osc.type=type
      osc.frequency.setValueAtTime(from,t)
      osc.frequency.exponentialRampToValueAtTime(to,t+duration)
      osc.connect(env)
      osc.start(t)
      osc.stop(end)
    }
  }

  // Eight slow measures in D Phrygian. A detuned fifth, surf, distant bells
  // and a second pulse enter progressively as the old god wakes.
  private score(){
    const now=this.ctx!.currentTime
    if(!this.settings.music || document.hidden) return
    if(this.next<now) this.next=now+.04
    if(this.next>now+.65) return
    const t=this.next, i=this.bar++%8, bus=this.music
    const root=[73.42,73.42,77.78,65.41,73.42,58.27,55,77.78][i]
    this.next+=4.8
    for(const [ratio,pan] of [[1,0],[1.5,-.5],[2.006,.55],[3.003,.25]]){
      this.voice(bus,t,10,root*ratio,root*ratio*.994,.31/ratio,2.2,pan,'triangle')
    }
    this.voice(bus,t,9,230,720,.24,2.6,i%2?.65:-.65,'air',.8)
    const melody=[293.66,220,311.13,261.63,146.83,174.61,164.81,155.56]
    const bell=melody[i]
    for(const [delay,ratio,amp] of [[0,1,.15],[0,2.71,.045],[.61,1,.056],[1.22,1,.026]]){
      this.voice(bus,t+.5+delay,5,bell*ratio,bell*ratio*.998,amp,.018,delay?-.5:.5)
    }
    if(this.stage>=1) this.voice(bus,t+1,6,root*4,root*4.04,.085,1.8,-.3)
    if(this.stage>=2) for(let j=0;j<4;j++){
      this.voice(bus,t+1.2*j,.68,94,44,.28,.035)
      if(this.stage===3) this.voice(bus,t+1.2*j+.28,.5,84,42,.2,.025)
    }
  }

  cue(name:Cue,delay=0,full=false){
    if(!this.ctx || this.settings.muted || !this.settings.fx) return
    const t=this.ctx.currentTime+delay,b=this.fx
    const v=this.voice.bind(this,b)
    switch(name){
      case 'card':
        v(t,.29,3900,690,.44,.035,-.25,'air',.7)
        v(t+.09,.26,190,66,.4,.006,0,'triangle')
        v(t+.1,.13,1300,250,.55,.003,.2,'air')
        break
      case 'madness':
        // Inward breath, glass splitting at the turn, then a submerged double pulse.
        v(t,.62,250,4100,.42,.42,-.48,'air',1.4)
        v(t,.6,1600,300,.29,.38,.52,'air',4)
        for(const [i,f] of [1720,2354,3221,5102].entries()){
          v(t+.43+i*.018,.85,f,f*.7,.075,.003,i%2?.55:-.55)
        }
        v(t+.43,1.1,152,32,.62,.007)
        v(t+.83,.75,95,42,.4,.021)
        v(t+.48,1.75,970,190,.42,.15,.26,'air',3)
        break
      case 'blood':
        // Rising surf, two pulses and a fading metallic resonance.
        v(t,.72,175,2350,.42,.32,-.3,'air',1.4)
        for(const offset of [.26,.52]){
          v(t+offset,.56,128,42,.61,.012)
          v(t+offset,.44,640,110,.27,.018,.26,'air',1)
        }
        v(t+.51,1.75,612,493,.13,.02,.32,'triangle')
        v(t+.51,1.72,617,499,.09,.018,-.32)
        break
      case 'sweep':
        v(t,.49,180,3200,.45,.34,-.3,'air',1)
        v(t,.42,94,330,.14,.28,.4,'triangle')
        break
      case 'impact':
        v(t,.86,168,34,.78,.008)
        v(t,.65,1700,115,.72,.005,0,'air',.6)
        v(t,1.45,429,388,.12,.006,.4,'triangle')
        break
      case 'taint':
        for(let j=0;j<5;j++) v(t+j*.079,.55,490-j*56,79,.2,.018,(j-2)*.28,'triangle')
        v(t,1.5,2200,370,.36,.14,0,'air')
        break
      case 'whisper':
        // Breath articulated by changing vowel formants, without speech samples.
        for(const [i,formants] of [[510,1340,2450],[320,900,2150],[660,1160,2630]].entries()){
          const when=t+i*.32,pan=(i-1)*.64
          v(when,.58,5600,1600,.12,.09,pan,'air',2)
          for(const f of formants) v(when,.82,f,f*.8,.34,.15,pan,'air',8)
          v(when,.85,106,82,.063,.14,pan,'triangle')
        }
        break
      case 'awaken':
        v(t,3.5,112,31,.64,.05)
        v(t,3,890,90,.42,.36,0,'air',.6)
        for(const f of [73,109,147,155]) v(t+.1,full?5:2.6,f*.8,f,.15,.48,0,'triangle')
        if(full) for(const f of [49,74,99,148]) v(t+1,5,f,f*.8,.18,.6,-.35,'triangle')
    }
  }
  impact(batch:Strike[]){
    this.cue('impact')
    if(batch.some(s=>s.counter||s.taint)) this.cue('taint',.12)
  }
}
export const sound=new Soundscape()

