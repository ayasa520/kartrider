import {DrivingStats} from './skills'
import type { Race } from './core.js'

// A feedback driver for the highway and the two bends after the highway start. It reads only
// public car observations. The only outputs are ordinary game key presses.
export const keyCodes = ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','ShiftLeft','ControlLeft','','','KeyX'] as const
const L=1, R=2, A=4, S=16, N=32
const deg = (v:{x:number,z:number})=>Math.atan2(v.x,-v.z)*180/Math.PI
export class LivePilot extends DrivingStats {
  stage=0
  keys=0
  started=0
  hint='等待起跑'
  title='起步加速'
  ended=false
  private lastAdjust=-Infinity

  observe(r:Race,keys=this.keys){
    super.observe(r,keys)
    this.ended=r.finished
  }

  // Closed loop, with velocity-scaled look-ahead. Keep driving after the
  // example bends and recover from a missed exit by steering back to the road.
  private follow(r:Race){
    if(r.elapsed-this.lastAdjust<15)return
    this.lastAdjust=r.elapsed
    const v=r.speed/3.6, p=r.body.position, f=r.body.forward
    const target=r.look(Math.max(10,v*.56+6))
    const ahead=r.look(Math.max(24,v*.94+3))
    const heading=Math.atan2(f.x,-f.z)
    const relative=(x:number,z:number)=>Math.atan2(Math.sin(Math.atan2(x,-z)-heading),Math.cos(Math.atan2(x,-z)-heading))
    const delta=relative(target.point.x-p.x,target.point.z-p.z)
    const curve=Math.abs(relative(ahead.direction.x,ahead.direction.z))
    const turn=Math.abs(relative(target.direction.x,target.direction.z))
    const speed=curve>1.45?25:curve>.92?31:curve>.7?39:turn>.45?43:56
    const straight=r.route.section===32&&p.z< -850
    this.keys=(speed>v-1||v<20||straight?A:v>speed+4?8:0)|
      (delta>.022?R:delta<-.022?L:0)|(straight&&r.nitro&&!r.boosting?N:0)
    this.title=r.lap===2?'最后一圈':'高速公路'
    this.hint=r.boosting?'直道开氮气':this.keys&8?'入弯减速':this.keys&L?'左转':this.keys&R?'右转':'沿直道加速'
  }

  decide(r:Race,dt:number){
    const {x,z}=r.body.position
    const heading=deg(r.body.forward), travel=deg(r.body.linearVelocity)
    const now=r.elapsed+dt, held=now-this.started
    const move=(keys:number,hint:string)=>{
      this.keys=keys
      this.hint=hint
      this.started=now
      this.stage++
    }
    switch(this.stage){
      case 0: if(now>=0)move(A,'起步喷射 · 保持油门');break
      case 1:
        if(-z>640){this.title='连续出弯';this.hint='观察右弯 · 靠中线入弯'}
        if(-z>=718)move(A|R,'向右预转')
        break
      case 2: if(-z>=725.5)move(A|R|S,'第一漂 · 向右入弯');break
      case 3: if(heading>=27 || held>=258)move(A|L,'反打拉车头 · 等待小喷');break
      case 4: if(r.smallBoost&&!r.sliding)move(A|L,'保留第一喷');break
      case 5: if(held>=45)move(R|S,'松油门 · 第二漂');break
      case 6: if(held>=175)move(L,'反打 · 先不加油');break
      case 7: if(held>=62)move(A|L,'按下油门 · 第一喷');break
      case 8: if(!r.sliding&&r.smallBoost&&held>398)move(L,'松油门 · 衔接第二喷');break
      case 9: if(held>=76)move(A|L,'再按油门 · 第二喷');break
      case 10: if(heading<=98.8 || held>=220)move(A,'回正 · 直线提速');break
      case 11:
        // Settle onto the next straight. Aim slightly down-track to
        // compensate for the car's residual yaw after countersteering.
        if(x>211){
          const err=89-(z+821)*.53-heading
          this.keys=A|(err>1.4?R:err< -1.4?L:0)
        }
        if(x>=237&&r.nitro>0){
          this.title='氮气拖漂'
          move(A|N,'开氮气 · 准备左弯')
        }
        break
      case 12:
        if(held>=125)this.keys=A
        if(x>=304)move(A|L,'向左预转')
        break
      case 13: if(x>=314)move(A|L|S,'带氮气起漂');break
      case 14: if(held>=239)move(A,'松开方向和 Shift · 只按油门');break
      case 15: if(travel<=39)move(A|L,'同向补方向 · 延长拖漂');break
      case 16: if(heading<=-53)move(A,'松方向 · 继续拖漂');break
      case 17: if(heading<=-91 || r.smallBoost)move(A|R,'反打收漂');break
      case 18: if(held>=145)move(A,'摆正车头');break
      case 19: if(r.smallBoost&&!r.sliding)move(0,'松油门');break
      case 20: if(held>=64)move(A,'按下油门 · 出弯小喷');break
      case 21:
        if(x<340&&travel< -77){
          const err=-90+(z+981)*.5-heading
          this.keys=A|(err>1.5?R:err< -1.5?L:0)
        }
        if(x<334)this.stage=22
        break
      case 22: this.follow(r);break
    }
    if(this.hits||r.resets||now>14500)this.stage=22
    return this.keys
  }
}
