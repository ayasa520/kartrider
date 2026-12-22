import {LivePilot,keyCodes} from './engine/pilot'
import {NeuralPilot} from './engine/neural.js'
import type {Keys,Race} from './engine/core.js'
declare const DRIVER_WEIGHTS:Record<string,unknown>
const drivers=DRIVER_WEIGHTS
export const defaultDriver=['pulse','fastest','best'].find(k=>drivers[k])??'lesson'

export class LiveShow{
  readonly bot=new LivePilot()
  readonly net?:NeuralPilot
  private last=0
  private clock=-3000
  time(r:Race){return this.net?this.clock:r.elapsed}
  constructor(private q:Keys,r:Race,readonly key:string){
    if(key!=='lesson'){
      this.net=new NeuralPilot(r,drivers[key])
      this.bot.stage=-1
      q.setEnabled(false)
    }else r.startLive(q)
  }
  update(r:Race,dt:number){
    if(this.bot.ended)return
    if(this.net){
      this.clock+=dt
      while(!r.finished&&r.elapsed+16<=this.clock){
        this.net.tick(r)
        this.bot.keys=this.net.keys
        this.bot.observe(r,this.bot.keys)
      }
      this.bot.ended=r.finished
      return
    }
    const bits=this.bot.decide(r,dt)
    for(const a of [2,3,0,1,4,5,8])if((this.last^bits)&(1<<a))this.q.appendKeyboardRecord(keyCodes[a],!!(bits&(1<<a)))
    this.last=bits
    r.advance(dt)
    this.bot.observe(r,this.bot.keys)
  }
  resume(){
    if(!this.net)this.last=0
  }
}
