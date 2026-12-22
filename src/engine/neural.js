import {Driver} from '../../KartSim/kart-train/webclone/live/live-driver.ts'
import {Policy} from '../../KartSim/kart-train/webclone/live/live-policy.ts'
import {Observer,buildLiveTrack} from '../../KartSim/kart-train/webclone/live/live-observe.ts'

export class NeuralPilot {
  constructor(r,file){
    const {road,world}=r
    const track=buildLiveTrack(road.sections,world.surface,road.id,road.firstSection)
    this.driver=new Driver(new Policy(file),new Observer(world.surface,track,82,road.laps,false))
    this.keys=0
    this.usePulse=file.name==='pulse'
    this.pulses=0
    if(this.usePulse)r.v.setDualBoostAuto(false,0)
  }
  tick(r){
    const k=this.driver.beforeTick(r.v,r.route.section,r.route)
    const events=[]
    this.pulse=this.usePulse && !k.up && !k.down && !!(this.keys&4)
    if(this.pulse){
      // The extended actuator emits two edges on this single tick. Both
      // reach the normal accumulator. The next observation sees the final key.
      events.push({action:2,down:false},{action:2,down:true})
      k.up=true
      this.driver.prev[1]=1
      this.pulses++
    }
    const rt=r.v.runtime
    if(this.usePulse&& (rt.physicsState===3||rt.physicsState===4)&&rt.dualBoosterState===8){
      const held=!!(this.keys&32)
      if(held||!k.boost)events.push({action:5,down:!held},{action:5,down:held})
    }
    const bits=+k.left|k.right<<1|k.up<<2|k.down<<3|k.drift<<4|k.boost<<5|k.exceed<<8
    for(const action of [2,3,0,1,4,5,8])if((this.keys^bits)&(1<<action))events.push({action,down:!!(bits&(1<<action))})
    this.keys=bits
    r.step(events,this.usePulse)
    this.driver.afterTick(r.v)
  }
}
