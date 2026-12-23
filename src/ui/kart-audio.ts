import manifest from '../../assets/audio.json'
import type {Race} from '../engine/core.js'
import {audioUrls} from './kart-audio-assets'

export type AudioScene='home'|'garage'|'race'|'pause'|'finish'
export interface RaceAudioEvents{
  collision:number
  steeringCollision:number
  landing:boolean
  landingShock:number
  reset:boolean
  slotChanger:boolean
}

interface RoadEntry{
  name:string
  key:string
  spacing:boolean
  spacingLen:number
  volume0:number
  volume100:number
  buffer:AudioBuffer
}
interface PlayingBgm{
  source:AudioBufferSourceNode
  gain:GainNode
  key:string
}
interface EngineBank{
  motor?:AudioBuffer
  states:Map<number,AudioBuffer>
  dualBoosterReady?:AudioBuffer
  dualBooster?:AudioBuffer
  charger?:AudioBuffer
  exceed?:AudioBuffer
  transforming?:AudioBuffer
}
interface CommonFx{
  crash?:AudioBuffer
  shock?:AudioBuffer
  drift?:AudioBuffer
  reset?:AudioBuffer
  countN?:AudioBuffer
  countGo?:AudioBuffer
  lap?:AudioBuffer
  finalLap?:AudioBuffer
  slotChanger?:AudioBuffer
  click?:AudioBuffer
  startButton?:AudioBuffer
}

const FX_VOLUME=.68
const BGM_VOLUME=.48
const BGM_PAUSE_SCALE=.42

// DirectSound-style log-dB volume curve matching KartSim's VR().
function dbGain(level:number):number{
  const v=Math.fround(Math.max(0,Math.min(1,level)))
  if(v===0)return 0
  const mb=Math.trunc(-Math.fround(Math.fround(Math.log(Math.fround(1/v)))*1000))
  return mb<-10000?0:mb>0?1:10**(mb/2000)
}
function motorLevel(speed:number){
  const value=Math.max(0,speed)
  return {
    pitch:value<128?Math.fround(Math.fround(value*0.01171875)+0.25):1.5,
    gain:value<64?Math.fround(Math.fround(value*0.01171875)+0.25):1,
  }
}
function collisionLevel(strength:number){
  return Math.min(1,Math.max(.1,Math.fround(strength*.1)))
}
function roadLevel(speed:number,zero:number,full:number){
  return speed>=zero
    ?speed<full?Math.fround(Math.fround(speed-zero)/Math.fround(full-zero)):1
    :0
}
function collisionCooldownElapsed(now:number,previous:number|undefined){
  return previous===undefined||(((now>>>0)-(previous>>>0))>>>0)>2000
}
function decodeDataUrl(url:string):ArrayBuffer{
  const b64=url.slice(url.indexOf(',')+1)
  const raw=atob(b64)
  const out=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i)
  return out.buffer
}
function safeStop(source?:AudioBufferSourceNode){
  if(!source)return
  source.onended=null
  try{source.stop()}catch{/* Source may already have ended. */}
  source.disconnect()
}

export class KartAudio{
  private master:GainNode
  private fxBus:GainNode
  private bgmBus:GainNode
  private cache=new Map<string,Promise<AudioBuffer|undefined>>()
  private fx:CommonFx={}
  private fxLoaded=false
  private fxPromise?:Promise<void>
  private roadMap=new Map<string,RoadEntry>()
  private roadPromise?:Promise<void>
  private engineKey?:string
  private engine?:EngineBank
  private engineToken=0

  // Live kart voice state (mirrors KartSim's KartAudioRuntime)
  private raceActive=false
  private motorSource?:AudioBufferSourceNode
  private motorGain?:GainNode
  private motorInterrupted=false
  private lastMotorMs=0
  private collisionSource?:AudioBufferSourceNode
  private collisionGain?:GainNode
  private lastCollisionMs?:number
  private stateSource?:AudioBufferSourceNode
  private stateGain?:GainNode
  private state=0
  private dualSource?:AudioBufferSourceNode
  private dualGain?:GainNode
  private dualSourceMode=0
  private dualBoosterState=0
  private chargerSource?:AudioBufferSourceNode
  private exceedSource?:AudioBufferSourceNode
  private transformingSource?:AudioBufferSourceNode
  private driftSource?:AudioBufferSourceNode
  private roadSource?:AudioBufferSourceNode
  private roadGain?:GainNode
  private roadName?:string
  private roadSpacingElapsed?:number
  private landingShockSource?:AudioBufferSourceNode
  private landingShockGain?:GainNode
  private oneShots=new Set<AudioBufferSourceNode>()
  private activeClick?:AudioBufferSourceNode
  private activeStart?:AudioBufferSourceNode
  private activeSlot?:AudioBufferSourceNode

  // Countdown & lap edge tracking
  private countdown=-1
  private lastLap=1
  private syncedRace?:Race

  // BGM state (mirrors KartSim's RaceBgm)
  private currentBgm?:PlayingBgm
  private retiringBgm?:PlayingBgm
  private fadeTimer?:number
  private fadeStep=0
  private bgmToken=0
  private bgmDuck=1
  private lastThemeTrack=new Map<string,string>()
  private activeRaceTrack?:string

  constructor(readonly ctx:AudioContext){
    this.master=ctx.createGain()
    this.master.gain.value=1
    this.master.connect(ctx.destination)
    this.fxBus=ctx.createGain()
    this.fxBus.gain.value=FX_VOLUME
    this.fxBus.connect(this.master)
    this.bgmBus=ctx.createGain()
    this.bgmBus.gain.value=BGM_VOLUME
    this.bgmBus.connect(this.master)
  }

  private load(key:string):Promise<AudioBuffer|undefined>{
    const existing=this.cache.get(key)
    if(existing)return existing
    const url=audioUrls[key]
    if(!url)return Promise.resolve(undefined)
    const pending=(async()=>{
      try{
        const raw=url.startsWith('data:')
          ?decodeDataUrl(url)
          :await(await fetch(url)).arrayBuffer()
        if(this.ctx.state==='closed')return undefined
        return await this.ctx.decodeAudioData(raw)
      }catch{
        this.cache.delete(key)
        return undefined
      }
    })()
    this.cache.set(key,pending)
    return pending
  }

  private ensureCommonFx():Promise<void>{
    if(this.fxLoaded)return Promise.resolve()
    this.fxPromise??=(async()=>{
      const entries=Object.entries(manifest.fx) as [keyof CommonFx,string][]
      const decoded=await Promise.all(entries.map(([,key])=>this.load(key)))
      entries.forEach(([name],i)=>{if(decoded[i])this.fx[name]=decoded[i]})
      this.fxLoaded=true
    })()
    return this.fxPromise
  }

  private ensureRoadFx():Promise<void>{
    if(this.roadPromise)return this.roadPromise
    this.roadPromise=(async()=>{
      const decoded=await Promise.all(manifest.road.map(r=>this.load(r.key)))
      manifest.road.forEach((cfg,i)=>{
        const buffer=decoded[i]
        if(buffer)this.roadMap.set(cfg.name,{...cfg,buffer})
      })
    })()
    return this.roadPromise
  }

  private ensureEngine(itemId:number):void{
    const id=itemId===0?'V1':'12'
    if(this.engineKey===id&&this.engine)return
    this.engineKey=id
    this.engine=undefined
    const token=++this.engineToken
    const cfg=manifest.engines[id]
    const statePairs:readonly [number,string|undefined][]=[
      [1,cfg.boosterStart],
      [2,cfg.boosterDrift],
      [3,cfg.booster],
      [4,cfg.booster],
      [13,cfg.boosterZone],
      [14,cfg.boosterJumpZone],
      [15,cfg.boosterDelivery],
      [18,cfg.boosterPlay],
    ]
    void Promise.all([
      this.load(cfg.motor),
      this.load(cfg.dualBoosterReady),
      this.load(cfg.dualBooster),
      'charger' in cfg?this.load(cfg.charger):Promise.resolve(undefined),
      this.load(cfg.exceed),
      this.load(cfg.transforming),
      ...statePairs.map(([,k])=>k?this.load(k):Promise.resolve(undefined)),
    ]).then(([motor,dualBoosterReady,dualBooster,charger,exceed,transforming,...stateBufs])=>{
      if(token!==this.engineToken)return
      const states=new Map<number,AudioBuffer>()
      statePairs.forEach(([code],i)=>{if(stateBufs[i])states.set(code,stateBufs[i]!)})
      this.engine={motor,states,dualBoosterReady,dualBooster,charger,exceed,transforming}
      if(this.raceActive)this.startMotor()
    })
  }

  setMuted(muted:boolean){
    this.master.gain.setTargetAtTime(muted?0:1,this.ctx.currentTime,.015)
  }

  private setBgmDuck(scale:number){
    if(this.bgmDuck===scale)return
    this.bgmDuck=scale
    this.bgmBus.gain.setTargetAtTime(BGM_VOLUME*scale,this.ctx.currentTime,.06)
  }

  preloadUi(){
    void this.ensureCommonFx()
  }

  playClick(){
    void this.ensureCommonFx().then(()=>{
      this.playInterface('activeClick',this.fx.click)
    })
  }

  playStart(){
    void this.ensureCommonFx().then(()=>{
      this.playInterface('activeStart',this.fx.startButton)
    })
  }

  private playInterface(slot:'activeClick'|'activeStart'|'activeSlot',buffer?:AudioBuffer){
    if(!buffer||this[slot])return
    const source=this.ctx.createBufferSource()
    source.buffer=buffer
    source.connect(this.fxBus)
    source.onended=()=>{
      source.disconnect()
      if(this[slot]===source)this[slot]=undefined
    }
    this[slot]=source
    source.start()
  }

  private playOneShot(buffer?:AudioBuffer,level=1){
    if(!buffer)return
    const source=this.ctx.createBufferSource()
    source.buffer=buffer
    if(level<1){
      const gain=this.ctx.createGain()
      gain.gain.setValueAtTime(dbGain(level),this.ctx.currentTime)
      source.connect(gain).connect(this.fxBus)
      source.onended=()=>{
        source.disconnect();gain.disconnect()
        this.oneShots.delete(source)
      }
    }else{
      source.connect(this.fxBus)
      source.onended=()=>{
        source.disconnect()
        this.oneShots.delete(source)
      }
    }
    this.oneShots.add(source)
    source.start()
  }

  // --- BGM management (mirrors KartSim RaceBgm) ---

  private pickThemeTrack(trackId:string):string{
    const prefix=trackId.split('_')[0] as keyof typeof manifest.bgm.themes
    const list=manifest.bgm.themes[prefix]??manifest.bgm.themes.village
    if(list.length<=1)return list[0]
    const prev=this.lastThemeTrack.get(prefix)
    const pool=prev?list.filter(k=>k!==prev):list
    const chosen=pool[Math.floor(Math.random()*pool.length)]
    this.lastThemeTrack.set(prefix,chosen)
    return chosen
  }

  setScene(scene:AudioScene,trackId:string,itemId:number,won:boolean,freshRace:boolean){
    void this.ensureCommonFx()
    if(scene==='race'){
      this.raceActive=true
      this.setBgmDuck(1)
      this.ensureEngine(itemId)
      void this.ensureRoadFx()
      if(freshRace||!this.activeRaceTrack){
        this.activeRaceTrack=this.pickThemeTrack(trackId)
        this.playBgm(this.activeRaceTrack,true,true,true)
      }else if(this.currentBgm?.key!==this.activeRaceTrack){
        this.playBgm(this.activeRaceTrack,true,true,false)
      }
      this.startMotor()
      return
    }
    this.stopRaceSources()
    if(scene==='pause'){
      this.setBgmDuck(BGM_PAUSE_SCALE)
      this.activeRaceTrack??=this.pickThemeTrack(trackId)
      if(this.currentBgm?.key!==this.activeRaceTrack){
        this.playBgm(this.activeRaceTrack,true,true,false)
      }
      return
    }
    this.activeRaceTrack=undefined
    this.syncedRace=undefined
    this.setBgmDuck(1)
    if(scene==='home')this.playBgm(manifest.bgm.home,true,true,false)
    else if(scene==='garage')this.playBgm(manifest.bgm.garage,true,true,false)
    else if(scene==='finish')this.playBgm(won?manifest.bgm.win:manifest.bgm.lose,false,false,true)
  }

  private playBgm(key:string,loop:boolean,fade:boolean,restartSame:boolean){
    if(!restartSame&&this.currentBgm?.key===key)return
    const token=++this.bgmToken
    void this.load(key).then(buffer=>{
      if(token!==this.bgmToken||!buffer)return
      this.startBgmBuffer(key,buffer,loop,fade)
    })
  }

  private startBgmBuffer(key:string,buffer:AudioBuffer,loop:boolean,fade:boolean){
    this.clearFade()
    this.stopBgmOwner(this.retiringBgm)
    this.retiringBgm=fade?this.currentBgm:undefined
    if(!fade)this.stopBgmOwner(this.currentBgm)
    const source=this.ctx.createBufferSource()
    const gain=this.ctx.createGain()
    source.buffer=buffer
    source.loop=loop
    gain.gain.setValueAtTime(fade?0:1,this.ctx.currentTime)
    source.connect(gain).connect(this.bgmBus)
    source.start()
    this.currentBgm={source,gain,key}
    if(fade){
      this.fadeStep=0
      this.fadeTimer=window.setInterval(()=>this.advanceFade(),100)
    }
  }

  private advanceFade(){
    if(!this.currentBgm){this.clearFade();return}
    if(this.fadeStep>=16){
      this.currentBgm.gain.gain.setValueAtTime(1,this.ctx.currentTime)
      this.stopBgmOwner(this.retiringBgm)
      this.retiringBgm=undefined
      this.clearFade()
      return
    }
    const step=this.fadeStep++
    const incoming=Math.fround(step*Math.fround(.0625))
    const outgoing=Math.fround((15-step)*Math.fround(.0625))
    const t=this.ctx.currentTime
    this.currentBgm.gain.gain.setValueAtTime(dbGain(incoming),t)
    this.retiringBgm?.gain.gain.setValueAtTime(dbGain(outgoing),t)
  }

  private clearFade(){
    if(this.fadeTimer!==undefined){
      clearInterval(this.fadeTimer)
      this.fadeTimer=undefined
    }
  }

  private stopBgmOwner(owner?:PlayingBgm){
    if(!owner)return
    safeStop(owner.source)
    owner.gain.disconnect()
  }

  stopBgm(){
    this.bgmToken++
    this.clearFade()
    this.stopBgmOwner(this.retiringBgm)
    this.stopBgmOwner(this.currentBgm)
    this.retiringBgm=undefined
    this.currentBgm=undefined
  }

  // --- Live race SFX (mirrors KartSim KartAudioRuntime + CountdownAudio) ---

  private startMotor(){
    if(!this.raceActive||this.motorSource||!this.engine?.motor)return
    this.motorInterrupted=false
    const source=this.ctx.createBufferSource()
    const gain=this.ctx.createGain()
    source.buffer=this.engine.motor
    source.loop=true
    source.playbackRate.value=.25
    gain.gain.setValueAtTime(0,this.ctx.currentTime)
    source.connect(gain).connect(this.fxBus)
    source.start()
    this.motorSource=source
    this.motorGain=gain
    this.lastMotorMs=0
  }

  private stopMotor(){
    if(this.motorSource){
      safeStop(this.motorSource)
      this.motorSource=undefined
    }
    if(this.motorGain){
      this.motorGain.disconnect()
      this.motorGain=undefined
    }
  }

  updateRace(r:Race,elapsedMs:number,dtSec:number,events:RaceAudioEvents){
    if(!this.raceActive){
      this.raceActive=true
      this.ensureEngine(r.spec.itemId)
      void this.ensureCommonFx()
      void this.ensureRoadFx()
    }

    // Sync countdown & lap baselines when attaching to a new race or toggling on mid-race
    const launch=Math.max(0,Math.ceil(-elapsedMs/1000))
    if(this.syncedRace!==r){
      this.syncedRace=r
      this.countdown=elapsedMs<-2600?4:launch
      this.lastLap=r.lap
      this.lastCollisionMs=undefined
      this.lastMotorMs=0
    }

    // Countdown cues (3, 2, 1, GO!)
    if(launch!==this.countdown){
      if(elapsedMs<350){
        const cue=launch?'countN':'countGo'
        if(this.fx[cue])this.playOneShot(this.fx[cue])
        else void this.ensureCommonFx().then(()=>{if(this.raceActive)this.playOneShot(this.fx[cue])})
      }
      this.countdown=launch
    }

    // Lap / Final lap cues
    if(r.lap>this.lastLap&&!r.finished){
      this.playOneShot(r.lap>=r.road.laps?this.fx.finalLap:this.fx.lap)
    }
    this.lastLap=r.lap

    // Reset & slot changer
    if(events.reset)this.playOneShot(this.fx.reset)
    if(events.slotChanger)this.playInterface('activeSlot',this.fx.slotChanger)

    const effectiveMs=Math.max(0,Math.trunc(elapsedMs+10480))
    const speed=r.audioSpeed

    // Motor loop
    if(this.motorInterrupted&&!this.motorSource){
      this.motorInterrupted=false
      this.startMotor()
    }
    if(!this.motorSource&&this.engine?.motor)this.startMotor()
    if(this.motorSource&&this.motorGain){
      const now=effectiveMs>>>0
      if(((now-this.lastMotorMs)>>>0)>64||this.lastMotorMs===0){
        const {pitch,gain}=motorLevel(speed)
        const t=this.ctx.currentTime
        this.motorSource.playbackRate.setValueAtTime(pitch,t)
        this.motorGain.gain.setValueAtTime(dbGain(gain),t)
        this.lastMotorMs=now
      }
    }

    // Collisions & landing shock
    if(events.collision>0)this.playCollision(events.collision,effectiveMs)
    if(events.steeringCollision>0)this.playSteeringCollision(events.steeringCollision)
    if(events.landing)this.playLandingShock(events.landingShock)

    // Booster / dual booster / charger / exceed / transform / drift
    this.setBoosterState(r.boostState,r.dualBoosterState)
    this.setChargerActive(r.chargerActive)
    this.setExceedActive(r.exceedActive)
    this.setTransformingState(r.animationSlot,r.spec.tuning.chargeBoostBySpeed)
    this.setDriftActive(r.sliding)

    // Surface road sounds (road.bml)
    this.updateRoad(r.roadSound,speed,dtSec)
  }

  private playCollision(strength:number,timeMs:number){
    const now=timeMs>>>0
    if(!this.fx.crash||this.collisionSource||!collisionCooldownElapsed(now,this.lastCollisionMs))return
    const source=this.ctx.createBufferSource()
    const gain=this.ctx.createGain()
    source.buffer=this.fx.crash
    gain.gain.setValueAtTime(dbGain(collisionLevel(strength)),this.ctx.currentTime)
    source.connect(gain).connect(this.fxBus)
    source.onended=()=>{
      if(this.collisionSource===source){
        source.disconnect();gain.disconnect()
        this.collisionSource=undefined;this.collisionGain=undefined
      }
    }
    this.collisionSource=source;this.collisionGain=gain
    this.lastCollisionMs=now
    source.start()
  }

  private playSteeringCollision(gainValue:number){
    if(!this.fx.crash||!(gainValue>0))return
    if(this.motorSource){
      this.stopMotor()
      this.motorInterrupted=true
    }
    this.playOneShot(this.fx.crash,gainValue)
  }

  private playLandingShock(strength:number){
    if(!this.fx.shock||this.landingShockSource)return
    const source=this.ctx.createBufferSource()
    const gain=this.ctx.createGain()
    source.buffer=this.fx.shock
    gain.gain.setValueAtTime(dbGain(Math.min(1,Math.max(.1,Math.fround(strength*.04)))),this.ctx.currentTime)
    source.connect(gain).connect(this.fxBus)
    source.onended=()=>{
      if(this.landingShockSource===source){
        source.disconnect();gain.disconnect()
        this.landingShockSource=undefined;this.landingShockGain=undefined
      }
    }
    this.landingShockSource=source;this.landingShockGain=gain
    source.start()
  }

  private setBoosterState(state:number,dualState:number){
    if(state===this.state&&dualState===this.dualBoosterState)return
    if(!(this.state===10&&(state===3||state===4)&&dualState===4)){
      if(state!==this.state&&state!==10){
        this.stopStateSource()
        const buf=this.engine?.states.get(state)
        if(buf){
          const source=this.ctx.createBufferSource()
          const gain=this.ctx.createGain()
          source.buffer=buf
          source.connect(gain).connect(this.fxBus)
          source.onended=()=>{
            if(this.stateSource===source){
              source.disconnect();gain.disconnect()
              this.stateSource=undefined;this.stateGain=undefined
            }
          }
          source.start()
          this.stateSource=source;this.stateGain=gain
        }
      }
    }
    if(state===10){
      const prev=this.dualSourceMode===1?this.dualSource:undefined
      const prevGain=this.dualGain
      if(this.dualSourceMode!==3)this.startDual(this.engine?.dualBooster,3)
      if(prev)this.stopDual(prev,prevGain)
    }else{
      if(this.dualSourceMode===3)this.stopDual()
      else if(dualState!==6&&this.dualSourceMode===1)this.dualSourceMode=0
      if(dualState===6&&this.dualSourceMode===0)this.startDual(this.engine?.dualBoosterReady,1)
    }
    this.state=state
    this.dualBoosterState=dualState
  }

  private startDual(buffer:AudioBuffer|undefined,mode:number){
    if(!buffer)return
    const source=this.ctx.createBufferSource()
    const gain=this.ctx.createGain()
    source.buffer=buffer
    source.connect(gain).connect(this.fxBus)
    source.onended=()=>{
      source.disconnect();gain.disconnect()
      if(this.dualSource===source){
        this.dualSource=undefined;this.dualGain=undefined
        if(this.dualSourceMode===3)this.dualSourceMode=0
      }
    }
    source.start()
    this.dualSource=source;this.dualGain=gain;this.dualSourceMode=mode
  }

  private stopDual(source=this.dualSource,gain=this.dualGain){
    if(!source)return
    safeStop(source)
    gain?.disconnect()
    if(source===this.dualSource){
      this.dualSource=undefined;this.dualGain=undefined;this.dualSourceMode=0
    }
  }

  private stopStateSource(){
    if(!this.stateSource)return
    safeStop(this.stateSource)
    this.stateGain?.disconnect()
    this.stateSource=undefined;this.stateGain=undefined
  }

  private setChargerActive(active:boolean){
    if(active===!!this.chargerSource)return
    if(!active){safeStop(this.chargerSource);this.chargerSource=undefined;return}
    const buf=this.engine?.charger
    if(!buf)return
    const source=this.ctx.createBufferSource()
    source.buffer=buf
    source.connect(this.fxBus)
    source.onended=()=>{
      source.disconnect()
      if(this.chargerSource===source)this.chargerSource=undefined
    }
    source.start()
    this.chargerSource=source
  }

  private setExceedActive(active:boolean){
    if(active===!!this.exceedSource)return
    if(!active){safeStop(this.exceedSource);this.exceedSource=undefined;return}
    const buf=this.engine?.exceed
    if(!buf)return
    const source=this.ctx.createBufferSource()
    source.buffer=buf
    source.connect(this.fxBus)
    source.onended=()=>{
      source.disconnect()
      if(this.exceedSource===source)this.exceedSource=undefined
    }
    source.start()
    this.exceedSource=source
  }

  private setTransformingState(slot:number,chargeBoostBySpeed:number){
    if(Math.fround(chargeBoostBySpeed)===0||slot!==1||this.transformingSource)return
    const buf=this.engine?.transforming
    if(!buf)return
    const source=this.ctx.createBufferSource()
    source.buffer=buf
    source.connect(this.fxBus)
    source.onended=()=>{
      if(this.transformingSource===source){
        source.disconnect();this.transformingSource=undefined
      }
    }
    this.transformingSource=source
    source.start()
  }

  private setDriftActive(active:boolean){
    if(active===!!this.driftSource)return
    if(!active){safeStop(this.driftSource);this.driftSource=undefined;return}
    if(!this.fx.drift)return
    const source=this.ctx.createBufferSource()
    source.buffer=this.fx.drift
    source.loop=true
    source.connect(this.fxBus)
    source.start()
    this.driftSource=source
  }

  private updateRoad(name:string|undefined,speed:number,dtSec:number){
    if(name!==this.roadName){
      this.stopRoad()
      this.roadName=name
    }
    const road=name?this.roadMap.get(name):undefined
    if(!road)return
    const positive=Math.fround(Math.max(0,speed))
    const volume=roadLevel(positive,road.volume0,road.volume100)
    if(!road.spacing){
      if(!this.roadSource)this.startRoad(road,true,volume)
      this.roadGain?.gain.setValueAtTime(dbGain(volume),this.ctx.currentTime)
      return
    }
    if(this.roadSource){
      this.roadGain?.gain.setValueAtTime(dbGain(volume),this.ctx.currentTime)
      return
    }
    if(this.roadSpacingElapsed===undefined){
      this.startRoad(road,false,volume)
      return
    }
    this.roadSpacingElapsed+=Math.max(0,dtSec)
    const samples=positive<1?1_048_576:Math.round((road.buffer.length*5)/positive)
    if(this.roadSpacingElapsed>=samples/road.buffer.sampleRate){
      this.startRoad(road,false,volume)
    }
  }

  private startRoad(road:RoadEntry,loop:boolean,volume:number){
    const source=this.ctx.createBufferSource()
    const gain=this.ctx.createGain()
    source.buffer=road.buffer
    source.loop=loop
    gain.gain.setValueAtTime(dbGain(volume),this.ctx.currentTime)
    source.connect(gain).connect(this.fxBus)
    source.onended=()=>{
      if(this.roadSource===source){
        source.disconnect();gain.disconnect()
        this.roadSource=undefined;this.roadGain=undefined
        this.roadSpacingElapsed=loop?undefined:0
      }
    }
    this.roadSource=source;this.roadGain=gain;this.roadSpacingElapsed=undefined
    source.start()
  }

  private stopRoad(){
    if(this.roadSource){
      safeStop(this.roadSource)
      this.roadGain?.disconnect()
    }
    this.roadSource=undefined;this.roadGain=undefined;this.roadSpacingElapsed=undefined
  }

  stopRaceSources(){
    this.raceActive=false
    this.stopMotor()
    this.motorInterrupted=false
    if(this.collisionSource){
      safeStop(this.collisionSource);this.collisionGain?.disconnect()
      this.collisionSource=undefined;this.collisionGain=undefined
    }
    this.stopStateSource()
    this.stopDual()
    safeStop(this.chargerSource);this.chargerSource=undefined
    safeStop(this.exceedSource);this.exceedSource=undefined
    safeStop(this.transformingSource);this.transformingSource=undefined
    safeStop(this.driftSource);this.driftSource=undefined
    this.stopRoad()
    if(this.landingShockSource){
      safeStop(this.landingShockSource);this.landingShockGain?.disconnect()
      this.landingShockSource=undefined;this.landingShockGain=undefined
    }
    for(const s of this.oneShots)safeStop(s)
    this.oneShots.clear()
    this.state=0
    this.dualBoosterState=0
  }

  stopAll(){
    this.stopRaceSources()
    this.stopBgm()
    safeStop(this.activeClick);this.activeClick=undefined
    safeStop(this.activeStart);this.activeStart=undefined
    safeStop(this.activeSlot);this.activeSlot=undefined
    this.activeRaceTrack=undefined
    this.syncedRace=undefined
  }
}
