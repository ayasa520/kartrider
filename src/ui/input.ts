import type {Keys,Race} from '../engine/core.js'
import type {WorldView} from '../art/view'
import {clamp} from '../art/mesh'
import {el} from './data'

// A pointer owns a key until release, cancellation or capture loss. Multiple
// fingers may overlap one key without spuriously releasing each other.
export class TouchControls{
  private down=new Map<number,HTMLButtonElement>()
  private active=new Set<number>()
  private buttons=[...document.querySelectorAll<HTMLButtonElement>('[data-key]')]
  private mini=el('miniKey') as HTMLButtonElement
  private miniHeld=false
  private ready=false
  private boostThrottle=false
  private launched=false
  auto=false
  constructor(private queue:Keys){
    for(const button of this.buttons){
      button.onpointerdown=e=>{
        e.preventDefault()
        button.setPointerCapture(e.pointerId)
        this.down.set(e.pointerId,button)
        this.commit()
      }
      button.onpointermove=e=>{
        if(!this.down.has(e.pointerId))return
        const other=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLButtonElement>('[data-key]')
        if(!other||other===this.down.get(e.pointerId))return
        this.down.set(e.pointerId,other)
        this.commit()
      }
      button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>{
        if(this.down.delete(e.pointerId))this.commit()
      }
    }
  }
  private setReady(on:boolean){
    if(on===this.ready)return
    this.ready=on
    this.mini.classList.toggle('ready',on)
    this.mini.setAttribute('aria-disabled',String(!on))
  }
  private commit(){
    const contacts=new Set(this.down.values()),pressed=new Set<number>()
    for(const b of this.buttons){
      if(b===this.mini)continue
      b.classList.toggle('down',contacts.has(b))
      if(contacts.has(b))pressed.add(Number(b.dataset.key))
    }
    const mini=contacts.has(this.mini)
    if(!mini)this.mini.classList.remove('down')
    if(pressed.has(3))this.boostThrottle=false
    else if(mini&&!this.miniHeld&&this.ready){
      this.setReady(false)
      this.mini.classList.add('down')
      this.queue.tapThrottle()
      this.boostThrottle=true
    }
    this.miniHeld=mini
    if(!pressed.has(3)&&(this.auto&&this.launched||this.boostThrottle))pressed.add(2)
    for(const a of this.active)if(!pressed.has(a))this.queue.setTouchAction(a,false)
    for(const a of pressed)if(!this.active.has(a))this.queue.setTouchAction(a,true)
    this.active=pressed
  }
  configure(visible:boolean,auto:boolean){
    this.reset()
    el('touch').hidden=!visible
    this.auto=auto&&visible
    el('throttleKey').hidden=this.auto
    el('pedals').classList.toggle('manual',!this.auto)
  }
  launch(){
    if(!this.launched){
      this.launched=true
      if(this.auto)this.commit()
    }
  }
  afterStep(r:Race){
    // A quick tap must also work with a released manual throttle. Give the
    // pedal back as soon as the engine ends the boost or the driver brakes.
    const racing=this.launched&&!r.finished&&!r.resetPhase
    if(this.boostThrottle&&(!racing||r.boostState!==2)){
      this.boostThrottle=false
      this.commit()
    }
    this.setReady(racing&&r.smallBoost&&!r.braking)
  }
  reset(){
    this.down.clear()
    this.launched=false
    this.boostThrottle=false
    this.setReady(false)
    this.commit()
  }
}

export function inspect(view:WorldView,enabled:()=>boolean){
  const contacts=new Map<number,{x:number,y:number}>()
  const distance=()=>{
    const [a,b]=[...contacts.values()]
    return b?Math.hypot(b.x-a.x,b.y-a.y):0
  }
  const zoom=(factor:number)=>{view.zoom=clamp(view.zoom*factor,.56,1.67)}
  const canvas=view.canvas
  canvas.onpointerdown=e=>{
    if(!enabled())return
    e.preventDefault()
    contacts.set(e.pointerId,{x:e.clientX,y:e.clientY})
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove=e=>{
    const prev=contacts.get(e.pointerId)
    if(!prev||!enabled())return
    const before=distance()
    contacts.set(e.pointerId,{x:e.clientX,y:e.clientY})
    if(contacts.size===1){
      view.orbit+=(e.clientX-prev.x)*5/Math.min(innerWidth,innerHeight*1.45)
      view.tilt=clamp(view.tilt+(e.clientY-prev.y)*1.7/innerHeight,.005,1.13)
    }else if(before>0&&distance()>0)zoom(before/distance())
  }
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{contacts.delete(e.pointerId)}
  canvas.onwheel=e=>{
    if(!enabled())return
    e.preventDefault()
    zoom(Math.exp(e.deltaY*.0013))
  }
  canvas.ondblclick=()=>{if(enabled())view.showRoom()}
}
