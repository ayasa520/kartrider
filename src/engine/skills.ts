import type {Race} from './core.js'

// Detect motor states after each physics tick. In particular, the drift-exit
// window and an actually firing small boost are different signals.
export class DrivingStats {
  hits=0
  sprays:number[]=[]
  links:{first:number,second:number}[]=[]
  drag=0
  longestDrag=0
  wasSliding=false
  private wasSpraying=false
  private wasHit=false
  private slidingSince=0
  private driftDirection=0
  private wasDrifting=false
  private available=false
  private forward=false
  private lastDrift=-Infinity
  private lastFire=-Infinity
  private reserved=0
  private linkedAt=-Infinity
  private countered=false

  observe(r:Race,keys:number){
    const now=r.elapsed
    if(r.wall&&!this.wasHit)this.hits++
    this.wasHit=r.wall
    const up=!!(keys&4)
    if(r.drifting&&!this.wasDrifting){
      this.reserved=Number(!up&&this.available&&this.countered&&r.steering!==0&&
        this.driftDirection===r.steering&&this.lastDrift>this.lastFire&&now-this.lastDrift<2400)
      this.lastDrift=now
      this.driftDirection=r.steering
      this.countered=false
    }
    if(this.driftDirection&&r.steering===-this.driftDirection)this.countered=true
    if(r.wall||r.resetPhase){
      this.reserved=0
      this.linkedAt=-Infinity
    }
    if(r.boostState===2&&!this.wasSpraying){
      this.sprays.push(now)
      this.lastFire=now
      if(up&&!this.forward&&this.reserved&&now-this.lastDrift<=510){
        this.linkedAt=now
      }else if(up&&!this.forward&&now-this.linkedAt<=850&&this.lastDrift<this.linkedAt){
        this.links.push({first:this.linkedAt,second:now})
        this.linkedAt=-Infinity
      }
      this.reserved=0
    }
    this.wasSpraying=r.boostState===2
    this.available=r.smallBoost
    this.wasDrifting=r.drifting
    this.forward=up
    const dragging=r.sliding&&!r.drifting&&up&&r.grounded&&!r.wall
    if(dragging){
      if(!this.wasSliding)this.slidingSince=now
      this.drag=now-this.slidingSince
      this.longestDrag=Math.max(this.drag,this.longestDrag)
    }else this.drag=0
    this.wasSliding=dragging
  }
}
