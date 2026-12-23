import type {Race} from '../engine/core.js'
import type {DrivingStats} from '../engine/skills'
import type {LiveShow} from '../live'
import {el,setText,time,maps,mapSvg,matchTrack,save,record} from './data'
import {cars,modelFor} from '../engine/cars'
import {clamp} from '../art/mesh'

function bar(id:string,v:number){el(id).style.transform='scaleX('+clamp(v)+')'}
const seconds=(t:number)=>(t*.001).toFixed(2)+' s'
export class Hud{
  private lap=1
  private lastLap=0
  private signals=[...document.querySelectorAll<HTMLElement>('[data-signal]')]
  constructor(){
    for(let i=0;i<=32;i++){
      const a=i*232/32
      const tick=document.createElementNS('http://www.w3.org/2000/svg','path')
      tick.setAttribute('transform','rotate('+a+' 100 100)')
      tick.setAttribute('d',i%4===0?'M171 100H181':'M177 100H181')
      el('marks').appendChild(tick)
    }
  }
  start(r:Race,show?:LiveShow){
    this.lastLap=this.lap=1
    const t=matchTrack(r.road.id)
    setText('course',t.region+' · '+t.title)
    setText('laps','/ '+r.road.laps)
    el('minimap').innerHTML=mapSvg(r.road.id)
    for(const id of ['take','watching'])el(id).hidden=!show
    el('show').hidden=show?.key!=='lesson'
    el('reset').hidden=!!show
    el('lesson').hidden=true
    document.body.classList.toggle('watch',!!show)
  }
  private skill(r:Race,s:DrivingStats){
    if(r.lap!==this.lap){
      this.lastLap=r.elapsed
      this.lap=r.lap
    }
    if(r.elapsed<650)return ''
    if(r.resetPhase)return '正在复位'
    if(r.times.length&&r.elapsed-this.lastLap<2100)return '单圈　'+time(r.times[r.times.length-1])
    if(r.elapsed-s.sprays[s.sprays.length-1]<570)return '小喷 × '+s.sprays.length
    if(s.wasSliding&&s.drag>300)return '拖漂　'+seconds(s.drag)
    if(r.smallBoost&&!r.sliding&&!r.braking)return '可小喷'
    if(r.sliding)return '漂移'
    if(r.exceedActive)return '超越加速'
    if(r.boostState===10)return '双重加速'
    if(r.boosting)return '氮气加速'
    return ''
  }
  draw(r:Race,s:DrivingStats,show:LiveShow|undefined,auto:boolean){
    const elapsed=show?show.time(r):r.elapsed
    const count=Math.ceil(-elapsed/1000)
    setText('message',count>0?count:elapsed<565?'GO!':'')
    el('message').classList.toggle('go',count<=0)
    const hint=el('startHint')
    hint.hidden=elapsed>=0
    if(!hint.hidden)setText('startHint',show?(show.net?'随时可接管':'实时驾驶教学'):auto?'自动油门已开启':
      document.body.classList.contains('touch')?'GO 时按下油门':'GO 时按 ↑ 起步加速')
    setText('lap',r.lap)
    setText('timer',time(r.elapsed))
    setText('speed',Math.round(r.speed))
    const fill=clamp(r.speed/360)*232
    el('arc').setAttribute('stroke-dasharray',fill.toFixed(1)+' 360')
    el('dash').classList.toggle('fast',r.boosting||r.exceedActive)
    setText('nitro',r.nitro)
    bar('gauge',r.gauge)
    bar('charge',r.exceed)
    setText('bottles',r.nitro?'氮气 '+r.nitro:'氮气')
    el('nitroKey').classList.toggle('ready',r.nitro>0)
    el('exceedKey').classList.toggle('ready',r.exceedAvailable)
    if(r.smallBoost&&!el('touch').hidden){
      // The engine's drift-exit window lasts half a second of race time.
      el('miniTime').style.strokeDashoffset=String(1-clamp(r.smallBoostSeconds*2))
    }
    const {x,z,scale}=maps[r.road.id],p=r.body.position,f=r.body.forward
    const pointer=el('pointer')
    pointer.style.left=(100+(p.x-x)*scale)*.5+'%'
    pointer.style.top=(100+(p.z-z)*scale)*.5+'%'
    pointer.style.transform='rotate('+Math.atan2(f.x,-f.z)+'rad)'
    const skill=show?.net?'':this.skill(r,s)
    setText('skill',skill)
    el('skill').dataset.effect=/拖漂|单圈/.test(skill)?'big':'small'
    if(!show||show.net)return
    for(const b of this.signals)b.classList.toggle('lit',!!(show.bot.keys&(1<<Number(b.dataset.signal))))
    const lesson=!show.net&&show.bot.stage<22&&elapsed>=550
    el('lesson').hidden=!lesson
    if(lesson){
      setText('lessonTitle',show.bot.title)
      setText('hint',show.bot.hint)
    }
    setText('proof','小喷 '+s.sprays.length+'　拖漂 '+seconds(s.longestDrag)+'　碰墙 '+s.hits)
  }
  finish(r:Race,s:DrivingStats,show:LiveShow|undefined,assisted:boolean){
    const info=matchTrack(r.road.id)
    setText('resultTitle',info.region+' · '+info.title+'　/　'+cars[modelFor(r.spec.itemId)].name)
    setText('total',time(r.elapsed))
    const old=record(info.id,r.spec.itemId)
    const best=!assisted&&(!old||r.elapsed<old)
    const stored=best&&save('time.'+info.id+'.'+r.spec.itemId,r.elapsed)
    const message=show?(show.net?'AI 实跑':'技巧教学 · 全程实跑'):
      assisted?'中途接管 · 本次不计入个人纪录':best?(stored?'个人最佳'+(old?'　快了 '+seconds(old-r.elapsed):''):'本次最佳 · 浏览器未保存'):
        '个人最佳　'+time(old)
    setText('summary',message)
    el('splits').replaceChildren(...r.times.map((t,i)=>{
      const cell=document.createElement('div')
      cell.innerHTML='第 '+(i+1)+' 圈<b>'+time(t)+'</b>'
      return cell
    }))
    el('report').innerHTML=[
      ['极速',Math.round(r.maxSpeed)+' km/h'],['最长拖漂',seconds(s.longestDrag)],
      ['碰墙',s.hits+' 次'],['复位',r.resets+' 次'],
    ].map(([k,v])=>'<span>'+k+'<b>'+v+'</b></span>').join('')
    el('myturn').hidden=!show
    setText('again',show?'再看一次':'再跑一次')
    return best||!!show
  }
}
