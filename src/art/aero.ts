import * as T from 'three'
import {Kit,smooth,range,mix,type P} from './mesh'
import type {Finishes} from './finishes'

// Two-stage active aero. The struts pivot with their links, and the blade
// rotates about the upper hinge so the assembly never separates from the car.
export class Airfoil{
  readonly group=new T.Group()
  private frame:T.Group
  private wing:T.Group
  private lift=0
  private angle=0
  private readonly width:number
  constructor(m:Finishes,private gt:boolean){
    const support=new Kit(),blade=new Kit()
    const gap=gt?.43:.51
    this.width=gt?.849:.959
    const upper=(x:number,t:number):P=>[this.width*x,.038-.035*t+.019*t*t+.024*x*x,
      mix(-.15,.166,t)-x*x*(gt?.121:.093)]
    const lower=(x:number,t:number):P=>{
      const v=upper(x,t)
      v[1]-=.012+.029*Math.sqrt(Math.max(0,4*t*(1-t)))
      return v
    }
    for(const side of [-1,1]){
      const x=side*gap
      support.box(m.graphite,[x,-.012,0],[.112,.047,.247],.012)
      for(const direction of [-1,1]){
        const offset=x+direction*.021
        support.panel(m.black,[[offset,0,-.083],[offset,0,.088],
          [offset,.194,.093],[offset,.262,.056],[offset,.262,-.025],[offset,.114,-.032]])
        support.pipe(m.satin,[offset,0,.045],[offset,.24,-.018],.011,.009)
      }
      support.box(m.carbon,[x,.124,.072],[.059,.25,.016],.003)
      support.pipe(m.graphite,[x-.045,.254,0],[x+.045,.254,0],.023,.023,12)
      blade.pipe(m.chrome,[x-.048,0,0],[x+.048,0,0],.013,.013,12)
      blade.grid(m.carbon,10,1,(t,u)=>u?upper(side,t):lower(side,t))
      blade.line(m.satin,range(16,i=>upper((.839+.152*i)*side,.99)),.004,5)
    }
    for(const t of [0,1])blade.grid(m.graphite,36,1,(u,v)=>v?upper(2*u-1,t):lower(2*u-1,t))
    blade.grid(m.carbon,40,12,(x,v)=>upper(2*x-1,v))
    blade.grid(m.black,40,12,(x,v)=>lower(2*x-1,v))
    blade.line(m.black,range(36,t=>upper(t*2-1,1)),.0069,6)
    blade.line(m.taillight,range(14,t=>upper((t-.5)*.324,1)),.0065,6)
    this.frame=support.finish()
    this.wing=blade.finish()
    this.group.add(this.frame,this.wing)
    this.group.position.set(0,.799,2.013)
    this.update(0,false,1)
  }
  update(speed:number,braking:boolean,dt:number){
    const extension=smooth((speed-71)/66)
    const k=1-Math.exp(-dt*5.9)
    this.lift+=k*(extension-this.lift)
    this.angle+=k*((braking?.35:.089)*extension-this.angle)
    const h=.078+this.lift*(this.gt?.084:.184)
    this.frame.scale.y=h/.254
    this.wing.position.y=h
    this.wing.rotation.x=-this.angle
  }
}
