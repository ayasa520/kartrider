import type {PerspectiveCamera} from 'three'
import type {Road, Vec, Frame, Triangle} from './track'
export interface KeyEdge {action:number,down:boolean}
export interface World {
  rayQuery(point:Vec,dir:Vec,walls:boolean):{point:Vec,normal:Vec,fraction:number,roadDescriptor:Triangle['roadDescriptor']}|undefined
}
export function makeWorld(road:Road):World
export class Race {
  constructor(road:Road, world?:World, slot?:number,kart?:number)
  spec:{itemId:number,tuning:{chargeBoostBySpeed:number}}
  road:Road
  world:World
  reset():void
  takeOver(q:Keys):void
  startLive(queue:Keys,options?:{auto?:boolean,dual?:boolean,seamless?:"auto"|"manual"|"off"}):void
  advance(dt:number):void
  sliding:boolean
  smallBoost:boolean
  smallBoostSeconds:number
  steering:number
  braking:boolean
  throttle:boolean
  keyMask:number
  boostState:number
  compression:number[]
  step(events?:KeyEdge[]):void
  body:Frame & {right:Vec,linearVelocity:Vec,angularVelocity:Vec}
  route:{section:number,lap:number,distance:number,localDistance:number}
  look(metres:number):{sampled:boolean,point:Vec,direction:Vec}
  applyCamera(camera:PerspectiveCamera):void
  camera:{position:Vec,basis:[Vec,Vec,Vec],horizontalFovDegrees:number}
  lap:number
  elapsed:number
  times:number[]
  maxSpeed:number
  speed:number
  gauge:number
  exceed:number
  exceedAvailable:boolean
  exceedActive:boolean
  nitro:number
  boosting:boolean
  boostMs:number
  drifting:boolean
  steer:number
  wall:boolean
  grounded:boolean
  visible:boolean
  resetPhase:number
  resets:number
  finished:boolean
  animationSlot:number
  audioSpeed:number
  dualBoosterState:number
  chargerActive:boolean
  roadSound:string|undefined
  consumeAudioEvents():{
    collision:number
    steeringCollision:number
    landing:boolean
    landingShock:number
    reset:boolean
    slotChanger:boolean
  }
}
export interface Keys {
  tapThrottle():void
  appendKeyboardRecord(code:string,down:boolean):void
  setEnabled(on:boolean):void
  setTouchAction(action:number,down:boolean):void
  cancelAll():void
  dispose():void
}
export function browserControls():Keys
export function presentFrames(advance:(now:number,dt:number)=>void,paint:(now:number)=>void,unlocked:()=>boolean):()=>void
