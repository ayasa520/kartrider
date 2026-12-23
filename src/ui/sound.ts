import type {WeatherState} from '../art/weather'
import type {Race} from '../engine/core.js'
import {clamp,rng} from '../art/mesh'
import {KartAudio,type AudioScene} from './kart-audio'

// The exhaust note is synthesised locally. Virtual ratios affect sound only.
class Motor{
  private main:GainNode
  private exhaust:GainNode
  private body:BiquadFilterNode
  private voices:OscillatorNode[]=[]
  private hiss:GainNode
  private tyres:GainNode
  private whoosh:GainNode
  private contact:GainNode
  private rainfall:GainNode
  private spray:GainNode
  private gust:GainNode
  private hit=false
  private countdown=4
  constructor(readonly ctx:AudioContext){
    this.main=ctx.createGain()
    this.main.gain.value=0
    this.main.connect(ctx.destination)
    this.body=ctx.createBiquadFilter()
    this.body.type='lowpass'
    this.body.Q.value=.48
    this.exhaust=ctx.createGain()
    this.exhaust.gain.value=0
    this.exhaust.connect(this.body).connect(this.main)
    const wave=ctx.createPeriodicWave(new Float32Array(14),new Float32Array([0,.54,.33,.1,.24,.09,.44,.19,.09,.18,.1,.07,.1,.08]))
    for(let i=0;i<2;i++){
      const v=ctx.createOscillator()
      v.setPeriodicWave(wave)
      const voice=ctx.createGain()
      voice.gain.value=i?.45:.78
      v.connect(voice).connect(this.exhaust)
      v.start()
      this.voices.push(v)
    }
    const noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
    const d=noise.getChannelData(0),rand=rng(83)
    for(let i=0;i<d.length;i++)d[i]=rand()*2-1
    const breeze=ctx.createBufferSource()
    breeze.buffer=noise;breeze.loop=true
    const filtered=(frequency:number,q:number)=>{
      const filter=ctx.createBiquadFilter()
      filter.type='bandpass';filter.frequency.value=frequency;filter.Q.value=q
      const amp=ctx.createGain()
      amp.gain.value=0
      breeze.connect(filter).connect(amp).connect(this.main)
      return amp
    }
    this.hiss=filtered(610,.46)
    this.tyres=filtered(1670,4.5)
    this.whoosh=filtered(3150,.83)
    this.contact=filtered(146,.58)
    this.rainfall=filtered(5290,.53)
    this.spray=filtered(1230,.54)
    this.gust=filtered(268,.69)
    breeze.start()
  }
  private tone(freq:number,secs:number){
    const t=this.ctx.currentTime
    const osc=this.ctx.createOscillator(),g=this.ctx.createGain()
    osc.frequency.value=freq
    g.gain.value=.0001
    g.gain.exponentialRampToValueAtTime(.27,t+.012)
    g.gain.exponentialRampToValueAtTime(.0001,t+secs)
    osc.connect(g).connect(this.main)
    osc.start(t);osc.stop(t+secs+.025)
    osc.onended=()=>{osc.disconnect();g.disconnect()}
  }
  private ramp(p:AudioParam,to:number,k=.06){p.setTargetAtTime(to,this.ctx.currentTime,k)}
  mute(){this.ramp(this.main.gain,0,.012)}
  update(r:Race,ms:number,w:WeatherState){
    const launch=Math.max(0,Math.ceil(-ms/1000))
    if(launch!==this.countdown){
      if(ms<350)this.tone(launch?537:1074,launch?.21:.51)
      this.countdown=launch
    }
    this.ramp(this.main.gain,.29,.023)
    const v=clamp(r.speed,0,390)
    const ratio=[67,119,171,221,278,332,418].find(top=>v<top)!
    const power=r.throttle?1:r.braking?.16:.32
    const frequency=40+159*v/ratio+6*power+(r.boosting?8:0)
    this.ramp(this.voices[0].frequency,frequency,.065)
    this.ramp(this.voices[1].frequency,frequency*1.506,.088)
    this.ramp(this.exhaust.gain,.135+.27*power+(r.boosting?.052:0),.058)
    this.ramp(this.body.frequency,237+4.9*v+power*484)
    const weather=w.current
    const open=w.exposure*.87+.13
    const gust=.81+.19*Math.sin(.91*w.seconds+Math.sin(w.seconds*.72))
    this.ramp(this.rainfall.gain,weather.rain*open*(.11+.028*gust),.14)
    this.ramp(this.gust.gain,weather.wind*open*gust*.23,.21)
    this.ramp(this.spray.gain,w.splash*.44,.051)
    this.ramp(this.hiss.gain,(.22+w.wet*.047)*clamp(v/305)**1.3)
    this.ramp(this.tyres.gain,r.sliding&&r.grounded?.44:0,.045)
    this.ramp(this.whoosh.gain,r.boosting||r.exceedActive?.105:r.boostState===2?.18:0,.044)
    if(r.wall&&!this.hit){
      this.contact.gain.setValueAtTime(1.62,this.ctx.currentTime)
      this.ramp(this.contact.gain,0,.094)
    }
    this.hit=r.wall
  }
}

export class DriveSound{
  private ctx?:AudioContext
  private engine?:Motor
  private classic?:KartAudio
  private scene:AudioScene='home'
  private trackId='village_R01'
  private itemId=1587
  private won=true
  private hidden=false
  private lastPlayAt=0
  enabled=true
  kart=false

  private ensureContext():AudioContext|undefined{
    if(!window.AudioContext||navigator.userActivation?.hasBeenActive===false)return
    try{
      this.ctx??=new AudioContext()
      if(this.ctx.state==='suspended')void this.ctx.resume().catch(()=>{})
      return this.ctx
    }catch{/* Some embedded browsers disable audio contexts. */}
  }

  private ensureMotor():Motor|undefined{
    const ctx=this.ensureContext()
    if(!ctx)return
    return this.engine??=new Motor(ctx)
  }

  private ensureKart():KartAudio|undefined{
    const ctx=this.ensureContext()
    if(!ctx)return
    return this.classic??=new KartAudio(ctx)
  }

  unlock(){
    if(!this.enabled||this.hidden)return
    if(this.kart){
      const k=this.ensureKart()
      if(!k)return
      k.setMuted(false)
      k.setScene(this.scene,this.trackId,this.itemId,this.won,false)
    }else{
      this.ensureMotor()
    }
  }

  setEnabled(on:boolean){
    this.enabled=on
    if(!on){
      this.engine?.mute()
      this.classic?.setMuted(true)
      this.classic?.stopAll()
      return
    }
    if(this.hidden)return
    this.unlock()
  }

  setKart(on:boolean){
    if(this.kart===on)return
    this.kart=on
    if(on){
      this.engine?.mute()
      if(this.enabled&&!this.hidden){
        const k=this.ensureKart()
        if(k){
          k.setMuted(false)
          k.setScene(this.scene,this.trackId,this.itemId,this.won,this.scene==='race')
        }
      }
    }else{
      this.classic?.stopAll()
      if(this.enabled&&!this.hidden)this.ensureMotor()
    }
  }

  setHidden(hidden:boolean){
    if(this.hidden===hidden)return
    this.hidden=hidden
    if(hidden){
      this.engine?.mute()
      this.classic?.setMuted(true)
      this.classic?.stopRaceSources()
      if(this.ctx?.state==='running')void this.ctx.suspend().catch(()=>{})
      return
    }
    if(!this.enabled)return
    if(this.ctx?.state==='suspended')void this.ctx.resume().catch(()=>{})
    if(this.kart&&this.classic){
      this.classic.setMuted(false)
      this.classic.setScene(this.scene,this.trackId,this.itemId,this.won,false)
    }
  }

  setScene(scene:AudioScene,options?:{trackId?:string,itemId?:number,won?:boolean,freshRace?:boolean}){
    this.scene=scene
    if(options?.trackId)this.trackId=options.trackId
    if(options?.itemId!==undefined)this.itemId=options.itemId
    if(options?.won!==undefined)this.won=options.won
    if(scene!=='race'){
      this.engine?.mute()
      this.lastPlayAt=0
    }
    if(!this.enabled||!this.kart||this.hidden)return
    const k=this.ensureKart()
    if(!k)return
    k.setMuted(false)
    k.setScene(scene,this.trackId,this.itemId,this.won,!!options?.freshRace)
  }

  ui(kind:'click'|'start'){
    if(!this.enabled||!this.kart||this.hidden)return
    const k=this.ensureKart()
    if(!k)return
    k.setMuted(false)
    if(kind==='start')k.playStart()
    else k.playClick()
  }

  mute(){
    this.engine?.mute()
    this.classic?.stopRaceSources()
  }

  play(r:Race,elapsed:number,w:WeatherState,now=performance.now()){
    // Always drain one-shot physics audio events so they never replay stale after unmuting/toggling.
    const events=r.consumeAudioEvents()
    const dtSec=this.lastPlayAt?Math.min(.1,Math.max(0,(now-this.lastPlayAt)*.001)):1/60
    this.lastPlayAt=now
    if(!this.enabled||this.hidden)return
    if(this.kart){
      this.engine?.mute()
      this.ensureKart()?.updateRace(r,elapsed,dtSec,events)
    }else{
      this.ensureMotor()?.update(r,elapsed,w)
    }
  }
}
