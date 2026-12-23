import * as T from 'three'
import type {Race} from '../engine/core.js'
import {clamp,smooth} from './mesh'

// Small integration steps keep the fast wheel springs stable on slower displays.
export class Spring {
  value=0
  velocity=0
  reset(){
    this.value=this.velocity=0
  }
  step(target:number,frequency:number,damping:number,dt:number){
    const steps=Math.max(1,Math.ceil(dt*240)),h=dt/steps
    for(let i=0;i<steps;i++){
      this.velocity+=h*frequency*(frequency*(target-this.value)-2*damping*this.velocity)
      this.value+=h*this.velocity
    }
    return this.value
  }
}

export class RideMotion {
  private lastVelocity=new T.Vector3()
  private local=new T.Vector3()
  private lastTime=-1
  private air=0
  private falling=0
  private boost=false
  private surge=new Spring()
  private sway=new Spring()
  private impact=new Spring()
  private counter=new Spring()
  private longitudinal=0
  private lateral=0
  private slip=0
  readonly cameraOffset=new T.Vector3()
  // Brief contact losses on a curved deck should not trigger a jump cycle.
  get extension(){return smooth((this.air-.08)/.12)}
  pitch=0
  roll=0

  update(r:Race,inverse:T.Quaternion,dt:number,reset:boolean){
    const velocity=r.body.linearVelocity
    const elapsed=(r.elapsed-this.lastTime)*.001
    const boosting=r.boosting||r.exceedActive||r.smallBoost
    if(reset||this.lastTime<0||elapsed<0||elapsed>.2){
      this.lastTime=reset?-1:r.elapsed
      this.lastVelocity.copy(velocity)
      this.air=this.falling=this.longitudinal=this.lateral=this.slip=0
      this.surge.reset()
      this.sway.reset()
      this.impact.reset()
      this.counter.reset()
      this.boost=boosting
    }else if(elapsed>0){
      // Differentiate in world space first, so yaw alone cannot create load.
      const a=this.local.copy(velocity).sub(this.lastVelocity).multiplyScalar(1/elapsed).applyQuaternion(inverse)
      this.longitudinal=r.grounded?clamp(-a.z/22,-1,1):0
      this.lateral=r.grounded?clamp(a.x/42,-1,1):0
      this.lastVelocity.copy(velocity)
      this.lastTime=r.elapsed
      const v=this.local.copy(velocity).applyQuaternion(inverse)
      this.slip=r.grounded&&(r.sliding||r.drifting)?clamp(-v.x/Math.max(12,-v.z)*.46,-.31,.31):0
      if(!r.grounded){
        this.air+=elapsed
        this.falling=Math.max(0,-v.y)
      }else{
        if(this.extension>0&&this.falling>1){
          this.impact.velocity=-1.65*this.extension*clamp((this.falling-1)/10)
        }
        this.air=this.falling=0
      }
      if(boosting&&!this.boost)this.surge.velocity+=4
      this.boost=boosting
    }
    const forward=clamp(this.surge.step(this.longitudinal,14,.61,dt),-1.1,1.14)
    const side=clamp(this.sway.step(this.lateral,12,.58,dt),-1.1,1.1)
    this.pitch=forward*.031
    this.roll=side*.024
    this.cameraOffset.set(-side*.104,this.impact.step(0,24,.46,dt),forward*.19)
    return this.counter.step(this.slip,19,.76,dt)
  }
}
