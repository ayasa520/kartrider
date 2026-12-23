import * as T from 'three'
import type {Race} from '../engine/core.js'
import {cars,modelFor} from '../engine/cars'
import {RideMotion} from './ride-motion'
import {clamp} from './mesh'

const inverse=new T.Quaternion()

export interface Wheel {
  mount:T.Group
  spin:T.Group
  z:number
  rest:number
  scaleY:number
  probe:number
  travel:number
}

export class Suspension {
  shadowLift=0
  shadowPitch=0
  roll=0
  clearance=0
  readonly motion=new RideMotion()

  update(r:Race,root:T.Group,wheels:Wheel[],steer:number,dt:number,garage:boolean){
    const reset=garage||!r.visible||r.resetPhase===2
    const motion=this.motion
    const counter=motion.update(r,inverse.copy(root.quaternion).invert(),dt,reset)
    this.clearance=garage?0:.022
    // KartSim's wheel-probe.ts casts one metre along body up from +0.5 m.
    // Zero means no support. Convert the simulated stroke into model units
    // once and limit it to the available space inside the wheel arches.
    const scale=root.scale.y
    const {box,tuning}=cars[modelFor(r.spec.itemId)].spec
    const halfTrack=box.rawHalfWidth*tuning.wheelPosition*box.scaleY
    const blend=1-Math.exp(-dt*48)
    for(const wheel of wheels){
      const compression=r.compression[wheel.probe]
      const target=clamp((compression-.5)/scale,-.068,.047)
      wheel.travel=reset?0:wheel.travel+(target-wheel.travel)*blend
    }

    // Keep the body on KartSim's trajectory. Use only the left/right
    // differential to compensate roll; the average stroke is for the shadow.
    const [lf,lr,rf,rr]=wheels
    const front=(lf.travel+rf.travel)*.5,rear=(lr.travel+rr.travel)*.5
    const slope=(rf.travel+rr.travel-lf.travel-lr.travel)*scale/(4*halfTrack)
    this.roll=Math.atan(slope)
    this.shadowLift=(front+rear)*.5
    this.shadowPitch=Math.atan((front-rear)/(lr.z-lf.z))
    for(const {mount,z,rest,scaleY,travel} of wheels){
      const x=mount.position.x
      const load=clamp((travel-slope*x+motion.pitch*z-motion.roll*x)/.075)
      const squash=.005*load
      mount.scale.y=scaleY-squash/.353
      mount.position.y=rest+travel-squash
      const angle=z<0?clamp(steer*(1-.58*Math.min(1,Math.abs(counter)*5))+counter,-.48,.48):0
      mount.rotation.set(0,angle,this.roll+Math.sign(x)*load*.018,'ZXY')
    }
  }
}
