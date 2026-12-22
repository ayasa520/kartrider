import {clamp,mix,smooth} from './mesh'
import type {RoadLine,Station} from './route'
import type {Race} from '../engine/core.js'

export const skies={
  dynamic:['动态天气','随赛程变化','dynamic'],
  clear:['晴朗','日光 · 干燥','sun'],
  dusk:['落日','暖光 · 长影','dusk'],
  mist:['薄雾','山岚 · 低能见度','fog'],
  rain:['阵雨','细雨 · 湿路','rain'],
  storm:['暴雨','积水 · 强风','storm'],
  snow:['飘雪','雪花 · 冷雾','snow'],
  dust:['沙尘','扬沙 · 侧风','dust'],
} as const
export type Weather=keyof typeof skies
export const modes=Object.keys(skies) as Weather[]
export function weatherMode(input:string|null):Weather{return modes.find(m=>m===input)??'dynamic'}
type Phase=Exclude<Weather,'dynamic'>
const tracks:Record<'desert'|'ice'|'forest'|'other',[number,Phase][]> = {
  other:[[0,'clear'],[6,'clear'],[14,'rain'],[27,'storm'],[38,'storm'],[48,'rain'],[59,'dusk'],[72,'dusk'],[80,'clear']],
  forest:[[0,'mist'],[7,'rain'],[17,'storm'],[32,'storm'],[42,'rain'],[52,'mist'],[66,'dusk'],[78,'clear'],[91,'mist']],
  desert:[[0,'clear'],[9,'clear'],[20,'dust'],[36,'dust'],[51,'dusk'],[61,'dusk'],[78,'clear']],
  ice:[[0,'clear'],[6,'clear'],[16,'snow'],[43,'snow'],[53,'mist'],[68,'dusk'],[83,'clear']],
}
const keys=['cloud','rain','wind','fog','sunset','snow','dust'] as const
type Sky=Record<typeof keys[number],number>
const state=(cloud=0,rain=0,wind=0,fog=0,sunset=0,snow=0,dust=0):Sky=>({cloud,rain,wind,fog,sunset,snow,dust})
const presets:Record<Phase,Sky>={
  clear:state(),dusk:state(.02,0,.1,.06,1),
  mist:state(.53,0,.1,.92),rain:state(.77,.5,.39,.18),
  storm:state(1,1,1,.42),snow:state(.85,0,.56,.53,0,1),
  dust:state(.25,0,.97,.76,.13,0,1),
}
export const covered:Record<string,readonly [number,number][]>={
  forest_I01:[[851,924],[966,1110]],desert_I02:[[914,1434]],
  ice_I03:[[310,389],[938,1013]],ice_R04:[[196,279],[2430,2578]],
  china_R01:[[1980,2273]],
}
export function outside(id:string,s:Station){
  let k=1
  for(const [a,b] of covered[id]??[])k=Math.min(k,smooth((Math.max(a-s.m,s.m-b)+.2)/5.5))
  return k
}
export class WeatherState{
  mode:Weather='dynamic'
  lens=true
  current=state()
  phase:Phase='clear'
  private target=state()
  private sequence=tracks.other
  wet=0
  film=0
  deposit=[0,0]
  exposure=1
  seconds=0
  dt=0
  speed=0
  splash=0
  private choose(){
    if(this.mode!=='dynamic'){
      this.phase=this.mode
      Object.assign(this.target,presets[this.mode])
      return
    }
    const q=this.sequence
    const t=this.seconds%q[q.length-1][0]
    let i=0
    while(i<q.length-2&&q[i+1][0]<t)i++
    const [a,l]=q[i],[b,r]=q[i+1],k=smooth((t-a)/(b-a))
    this.phase=k>.5?r:l
    for(const key of keys)this.target[key]=mix(presets[l][key],presets[r][key],k)
  }
  start(id:string){
    this.sequence=id.startsWith('ice')?tracks.ice:id.startsWith('desert')?tracks.desert:id.startsWith('forest')?tracks.forest:tracks.other
    this.seconds=this.dt=this.speed=this.splash=0
    this.exposure=1
    this.choose()
    Object.assign(this.current,this.target)
    this.wet=this.current.rain**.57
    this.film=this.wet
    this.deposit.fill(0)
  }
  update(r:Race,line:RoadLine,dt:number){
    this.dt=clamp(dt,0,.1)
    this.seconds+=this.dt
    this.speed=clamp(r.speed/265)
    this.choose()
    const p=r.body.position,s=line.nearest(p.x,p.y,p.z)
    this.exposure=outside(line.track.id,s)
    const f=1-Math.exp(-2.1*this.dt)
    for(const key of keys)this.current[key]=mix(this.current[key],this.target[key],f)
    const target=this.current.rain**.57
    // Roads stay damp after the rain has passed. Water accumulates faster
    // than it evaporates, with an accelerated dry-down in fixed modes.
    const rate=target>this.wet?1.33:this.mode==='dynamic'?.077:.52
    this.wet=mix(this.wet,target,1-Math.exp(-rate*this.dt))
    const film=this.current.rain*this.exposure
    this.film=mix(this.film,film,1-Math.exp(-this.dt*(film>this.film?1.67:.16)))
    for(let i=0;i<2;i++)this.deposit[i]*=Math.exp(-this.dt*(.008+.14*film))
    this.splash*=Math.exp(-this.dt*6.5)
  }
}
