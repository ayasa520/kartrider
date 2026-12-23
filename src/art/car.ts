import {Airfoil} from './aero'
import * as T from 'three'
import {Coachwork,front,rear} from './body'
import {Finishes} from './finishes'
import {wheelAssembly} from './wheel'
import {clamp,texture,disposeTree} from './mesh'
import type {Race} from '../engine/core.js'
import {Suspension,type Wheel} from './suspension'
import {positionKart} from './motion'

export const paints=[0xff8504,0xd41114,0xe9eef1,0x0083bb,0x303339,0x84b914]
const tmp=new T.Vector3()
function contactMap(){
  const map=texture(512,768,c=>{
    c.clearRect(0,0,512,768)
    c.fillStyle='#07080a'
    for(const [blur,size,alpha] of [[30,1.05,.34],[13,1,.54],[6,.88,.75]]){
      c.globalAlpha=alpha
      c.filter='blur('+blur+'px)'
      c.beginPath()
      c.roundRect(256-136*size,384-294*size,272*size,588*size,43)
      c.fill()
    }
    c.globalAlpha=.96;c.filter='blur(5px)'
    for(const x of [134,378])for(const y of [196,575])c.fillRect(x-28,y-33,56,66)
  })
  return map
}
function jetTexture(){
  return texture(128,128,c=>{
    const gr=c.createRadialGradient(64,64,0,64,64,64)
    for(const [t,a] of [[0,1],[.14,.92],[.35,.29],[.65,.11],[1,0]])gr.addColorStop(t,'rgba(255,255,255,'+a+')')
    c.fillStyle=gr;c.fillRect(0,0,128,128)
  })
}

export class Supercar{
  readonly root=new T.Group()
  readonly shell:T.Group
  readonly aero:Airfoil
  readonly m=new Finishes()
  readonly wheels:Wheel[]=[]
  readonly suspension=new Suspension()
  readonly shadow:T.Mesh
  readonly jets=new T.Group()
  readonly fire=new T.MeshBasicMaterial({color:0x408bff,transparent:true,opacity:.5,depthWrite:false,side:T.DoubleSide,
    blending:T.AdditiveBlending,toneMapped:false})
  private last=0
  private steer=0
  private launch=0
  private flashes:T.Sprite[]=[]
  private flare=new T.SpriteMaterial({map:jetTexture(),color:0x86cfff,depthWrite:false,blending:T.AdditiveBlending,transparent:true,toneMapped:false})
  constructor(readonly gt:boolean,color=paints[gt?1:0]){
    this.m.finish(color)
    this.shell=new Coachwork(this.m,gt).kit.finish()
    this.root.add(this.shell)
    this.aero=new Airfoil(this.m,gt)
    this.shell.add(this.aero.group)
    const wheel=wheelAssembly(this.m,gt)
    for(const side of [-1,1]){
      for(const z of [front,rear]){
        const mount=new T.Group()
        const spin=wheel.spin.clone()
        mount.position.set(side*(z===front?.839:.877),z===front?.349:.357,z)
        mount.scale.set(side*(z===front?.937:1.055),z===front?.99:1.017,z===front?.99:1.017)
        mount.add(spin,wheel.fixed.clone());this.root.add(mount)
        // positionKart maps local +X to -body.right. KartSim orders probes
        // by +right then -right, front axle first.
        const probe=(z===front?0:2)+(side<0?0:1)
        this.wheels.push({mount,spin,z,rest:mount.position.y,scaleY:mount.scale.y,probe,travel:0})
      }
      for(const offset of (gt?[.595,.758]:[.51,.687])){
        const x=side*offset
        const nozzle=new T.Group();nozzle.position.set(x,.288,2.34-.1*offset**2)
        const core=new T.Mesh(new T.CylinderGeometry(.004,.063,1,10,1,true),this.fire)
        core.rotation.x=Math.PI/2
        core.position.z=.5;nozzle.add(core)
        const flash=new T.Sprite(this.flare)
        flash.scale.setScalar(.6);flash.position.z=.051
        this.flashes.push(flash)
        nozzle.add(flash)
        this.jets.add(nozzle)
      }
    }
    this.jets.visible=false;this.shell.add(this.jets)
    const pad=new T.Mesh(new T.PlaneGeometry(3.66,5.49),
      new T.MeshBasicMaterial({map:contactMap(),transparent:true,opacity:.92,depthWrite:false,
        polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-1}))
    pad.rotation.x=-Math.PI/2;pad.position.y=.015;pad.renderOrder=1
    this.shadow=pad;this.root.add(pad)
    this.root.scale.setScalar(.725)
  }
  dispose(){
    disposeTree(this.root)
  }
  update(r:Race,now:number,garage:boolean){
    positionKart(this.root,r)
    const dt=clamp((now-this.last)*.001,0,.05)
    this.last=now
    const speed=garage?0:r.speed/3.6
    const braking=!garage&&r.braking
    this.aero.update(speed*3.6,braking,garage?1:dt)
    this.m.taillight.color.setHex(braking?0xff3923:0xff0817).multiplyScalar(braking?6.4:1.67)
    this.m.innerTail.color.setHex(braking?0xffab8e:0xff5046).multiplyScalar(braking?4.6:1.39)
    const steer=garage?-.24:clamp(r.steer*4.25+r.steering*.103,-.4,.4)
    const smooth=garage||!r.visible?1:1-Math.exp(-dt*10)
    this.steer+=(steer-this.steer)*(garage?1:smooth)
    const ride=this.suspension
    ride.update(r,this.root,this.wheels,this.steer,dt,garage)
    this.shell.position.y=ride.clearance
    this.shell.rotation.set(ride.motion.pitch,0,ride.roll+ride.motion.roll)
    this.shadow.position.y=ride.shadowLift+.015
    this.shadow.rotation.set(ride.shadowPitch-Math.PI/2,0,ride.roll,'ZXY')
    for(const {spin} of this.wheels){
      spin.rotation.x-=(dt*speed/(.35*this.root.scale.x))%(2*Math.PI)
    }
    this.shadow.visible=garage||r.grounded
    this.jets.visible=!garage&&(r.boostState===2||r.boosting||r.exceedActive)
    if(this.jets.visible){
      const big=r.exceedActive||r.boostState===10
      const tint=r.boostState===2?0xff7610:big?0x3085ff:0x1557ff
      this.fire.color.setHex(tint)
      this.flare.color.setHex(r.boostState===2?0xffbb55:0x77eeff)
      this.launch+=dt
      for(let i=0;i<4;i++){
        const len=(big?.85:.5)*(.87+.19*Math.sin(this.launch*69+i*10))
        this.jets.children[i].scale.z=len
        this.flashes[i].scale.setScalar(.53+.19*len)
      }
    }
  }
  // Orbit in vehicle space so a different start-grid bearing does not
  // change the framing of the catalogue view.
  frame(camera:T.PerspectiveCamera,azimuth:number,elevation:number,radius:number,offset:number,lift:number){
    camera.matrixAutoUpdate=true
    camera.up.set(0,1,0)
    // On a narrow phone the camera would otherwise back through the rail
    // and into the palm canopies. Widen the vertical FOV inside the terrace.
    const safeRadius=Math.min(radius,10.45)
    const position=tmp.set(Math.sin(azimuth)*Math.cos(elevation),Math.sin(elevation),-Math.cos(azimuth)*Math.cos(elevation))
      .multiplyScalar(safeRadius*this.root.scale.x).applyQuaternion(this.root.quaternion)
    camera.position.copy(position).add(this.root.position)
    camera.position.y+=.5*this.root.scale.x
    tmp.copy(this.root.position);tmp.y+=.5*this.root.scale.x
    camera.lookAt(tmp)
    camera.clearViewOffset()
    camera.fov=2*Math.atan(Math.tan(16*Math.PI/180)*radius/safeRadius)*180/Math.PI
    camera.setViewOffset(camera.aspect*1000,1000,-offset*camera.aspect*1000,-lift*1000,1000*camera.aspect,1000)
    camera.updateProjectionMatrix()
  }
}
