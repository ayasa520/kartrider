import {particles} from './relief'
import * as T from 'three'
import {clamp,rng,smooth} from './mesh'
import type {WeatherState} from './weather'
import type {Race} from '../engine/core.js'

interface Bead{
  x:number,y:number,r:number,born:number,ttl:number,salt:number
  vx:number,vy:number,mud:boolean,trail:boolean,slide:number
}
const limit=188
// An instanced second pass draws only the pixels occupied by water and dirt.
// It samples the live colour buffer, so the road, trees and lamps bend inside
// each bead. The interface is separate from the lens and remains readable.
const glassShader={
  vertexShader:`
    attribute vec4 placement;
    attribute vec4 optics;
    uniform vec2 scale;
    varying vec2 local;
    varying vec2 uvScene;
    varying vec2 anchor;
    varying vec4 spec;
    varying float radius;
    void main(){
      local=position.xy;
      spec=optics;
      anchor=placement.xy;
      radius=placement.z;
      float a=placement.w;
      vec2 v=vec2(local.x,local.y*optics.z);
      vec2 turned=mat2(cos(a),sin(a),-sin(a),cos(a))*v;
      uvScene=anchor+scale*turned*radius;
      gl_Position=vec4(uvScene*2.-1.,0.,1.);
    }
  `,fragmentShader:`
    uniform sampler2D frame,grit;
    uniform vec2 scale;
    varying vec2 local;
    varying vec2 uvScene;
    varying vec2 anchor;
    varying vec4 spec;
    varying float radius;
    vec3 blurField(vec2 p,vec2 r){
      vec3 c=texture2D(frame,p).rgb*2.;
      c+=texture2D(frame,p+r*vec2(.94,.08)).rgb;
      c+=texture2D(frame,p+r*vec2(.36,.85)).rgb;
      c+=texture2D(frame,p+r*vec2(-.54,.71)).rgb;
      c+=texture2D(frame,p+r*vec2(-.87,-.19)).rgb;
      c+=texture2D(frame,p+r*vec2(-.26,-.93)).rgb;
      c+=texture2D(frame,p+r*vec2(.59,-.68)).rgb;
      return c*.125;
    }
    void main(){
      vec2 p=local;
      bool muddy=spec.w>.08;
      float salt=spec.x;
      float a=atan(p.y,p.x)+salt;
      float noise=sin(a*3.)+.48*sin(a*5.-salt)+.31*cos(a*7.+salt);
      // The focal plane is several metres down the road. At a lens cover
      // a few centimetres away neither grit nor a drop rim is in focus.
      float distanceField=length(p*vec2(1.+.205*p.y,1.))-.614;
      distanceField+=noise*(muddy?.044:.023);
      if(muddy){
        float tail=length((p-vec2(.18,-.42))*vec2(1.15,1.))-.348;
        float lobe=length((p-vec2(-.426,.056))*vec2(1.,.95))-.246;
        distanceField=min(distanceField,min(tail,lobe)+.033*noise);
      }
      float softness=clamp(.0057/radius+.067,muddy?.156:.236,.47);
      float coverage=1.-smoothstep(-softness,softness,distanceField);
      coverage*=1.-smoothstep(.86,.999,max(abs(p.x),abs(p.y)));
      if(coverage<=.002)discard;
      vec2 imageNormal=(uvScene-anchor)/scale/radius;
      imageNormal.y/=mix(1.,spec.z,.55);
      vec2 air=scale*(.014+radius*.45);
      vec3 spread=blurField(uvScene,air);
      // A convex drop inverts a wide, defocused portion of the actual
      // sky and track. Its lower highlight changes between sun and trees.
      vec2 ray=mix(anchor,vec2(.5,.63),.48)-imageNormal*vec2(.215,.49);
      vec3 scene=blurField(ray,vec2(.056,.084));
      scene=mix(scene,vec3(dot(scene,vec3(.24,.62,.14))),.65);
      vec3 sky=blurField(vec2(anchor.x,.905),vec2(.099,.054));
      float bottom=exp(-dot(imageNormal+vec2(.145,.274),imageNormal+vec2(.145,.274))*10.);
      float upper=exp(-dot(imageNormal-vec2(.048,.25),imageNormal-vec2(.048,.25))*10.);
      float f=clamp(distanceField+.62,.0,1.);
      vec3 liquid=mix(scene,spread,.21+f*.31);
      liquid=mix(liquid,sky*.96+vec3(.14),bottom*.72);
      liquid*=1.-.68*upper;
      liquid+=sky*(1.-smoothstep(.0,.25,abs(distanceField)))*max(0.,-.31*imageNormal.y);
      float alpha=coverage*spec.y*mix(.36,.85,smoothstep(.002,.018,radius));
      if(muddy){
        vec3 fleck=texture2D(grit,p*.017+salt).rgb;
        float core=1.-smoothstep(-.38,.08,distanceField+.053*(fleck.g-.5));
        float edge=1.-smoothstep(-.09,.22,abs(distanceField));
        vec3 pigment=mix(vec3(.029,.016,.009),vec3(.135,.066,.028),.46+.22*noise+fleck.b*.15);
        vec3 earth=mix(spread*vec3(.66,.433,.28),pigment,core*.94);
        earth+=bottom*edge*sky*.13;
        liquid=mix(liquid,earth,clamp(spec.w*(1.-.24*edge),0.,1.));
        alpha*=.91;
      }
      gl_FragColor=vec4(liquid,alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
}
export class CameraGlass{
  private water:Bead[]=[]
  private random=rng(874159)
  private positions=new T.InstancedBufferAttribute(new Float32Array(limit*4),4).setUsage(T.DynamicDrawUsage)
  private optics=new T.InstancedBufferAttribute(new Float32Array(limit*4),4).setUsage(T.DynamicDrawUsage)
  private layer=new T.Scene()
  private camera=new T.Camera()
  private geometry=new T.InstancedBufferGeometry()
  private uniforms={frame:{value:null as T.Texture|null},grit:{value:particles},scale:{value:new T.Vector2(1,1)}}
  private remainder=0
  private wait=0
  private join=0
  private size=new T.Vector2()
  constructor(){
    const g=this.geometry
    g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
    g.setIndex([0,1,2,0,2,3])
    g.setAttribute('placement',this.positions)
    g.setAttribute('optics',this.optics)
    const m=new T.ShaderMaterial({...glassShader,uniforms:this.uniforms,
      transparent:true,depthTest:false,depthWrite:false,toneMapped:true})
    const screen=new T.Mesh(g,m)
    screen.frustumCulled=false
    this.layer.add(screen)
  }
  clear(wipe=false){
    this.water.length=0
    this.remainder=0
    this.join=0
    this.wait=wipe?1.35:0
  }
  private add(w:WeatherState,x:number,y:number,r:number,mud=false,trail=false){
    const rand=this.random
    if(!w.lens||this.wait>0||this.water.length>=limit)return
    if(Math.abs(x-.5)<.14&&y>.21&&y<.6){
      if(mud||rand()<.89)return
      r*=.54
    }
    // Larger drops capture smaller ones; conserve approximate fluid volume.
    if(!mud&&!trail)for(const a of this.water){
      if(a.mud||a.trail)continue
      const scale=this.uniforms.scale.value
      const d=((a.x-x)/scale.x)**2+((a.y-y)/scale.y)**2
      if(d<(a.r+r)**2*.44){
        a.r=Math.min(.031,Math.cbrt(a.r**3+r**3))
        a.vy-=.021
        a.ttl+=.14
        return
      }
    }
    this.water.push({x,y,r,mud,trail,salt:rand()*6.28,born:w.seconds,ttl:trail?.37+rand()*.44:mud?2.45+rand()*2.3:1.83+rand()*4.26,
      vx:0,vy:0,slide:rand()})
  }
  impact(w:WeatherState,side:number,strength:number,mud:boolean){
    if(!w.lens||this.wait>0)return
    const rand=this.random
    const x=.5+side*(.143+rand()*.255)
    const y=.122+rand()*.515
    const n=2+Math.ceil(strength*(mud?5:9))
    for(let i=0;i<n;i++){
      const angle=rand()*6.28,dist=i?rand()**2*.128:0
      const r=(i?.003+rand()**2*.012:.018+strength*.014)*(mud?1.25:1)
      this.add(w,x+Math.sin(angle)*dist,y+Math.cos(angle)*dist,r,mud)
    }
  }
  render(gl:T.WebGLRenderer,r:Race,w:WeatherState,frame:T.Texture){
    if(!w.lens)return
    const {dt,seconds:t,speed}=w,rand=this.random
    this.wait=Math.max(0,this.wait-dt)
    this.remainder+=dt*w.exposure*w.current.rain*(19+speed*27)
    while(this.remainder>=1){
      this.remainder--
      this.add(w,rand(),rand()**.76,.0043+rand()**1.71*.0187)
    }
    if(!this.water.length)return
    gl.getDrawingBufferSize(this.size)
    const {x,y}=this.size
    const unit=Math.min(x,y)
    const scale=this.uniforms.scale.value.set(unit/x,unit/y)
    // Merge drops which meet while flowing, conserving fluid volume.
    if(dt>0&&t>this.join){
      this.join=t+.052
      for(let i=0;i<this.water.length;i++){
        const a=this.water[i]
        if(a.mud||a.trail)continue
        for(let j=this.water.length-1;j>i;j--){
          const b=this.water[j]
          if(b.mud||b.trail)continue
          if(((a.x-b.x)/scale.x)**2+((a.y-b.y)/scale.y)**2>(a.r+b.r)**2*.334)continue
          const vol=a.r**3+b.r**3,f=b.r**3/vol
          a.r=Math.min(.032,Math.cbrt(vol))
          a.x+=f*(b.x-a.x);a.y+=f*(b.y-a.y)
          a.vy+=f*(b.vy-a.vy)-.019
          a.ttl=Math.max(a.ttl,t-a.born+.97)
          this.water.splice(j,1)
        }
      }
    }
    let k=0
    for(let i=this.water.length-1;i>=0;i--){
      const d=this.water[i]
      const age=t-d.born,wet=age/d.ttl
      if(wet>=1||d.x<-.04||d.x>1.04||d.y<-.04||d.y>1.04){
        this.water.splice(i,1)
        continue
      }
      if(!d.mud&&!d.trail&&dt>0){
        const mass=clamp((d.r-.006)*61)
        const drift=speed*speed*mass
        const ax=drift*((d.x-.5)*.82+w.current.wind*.038+.058*clamp(r.body.angularVelocity.y,-1,1))
        const ay=drift*((d.y-.42)*.71+.115)-mass**1.5*.13
        const pinned=d.slide>.72&&mass<.85
        const f=1-Math.exp(-dt*6)
        d.vx+=((pinned?0:ax+.009*Math.sin(t*9+d.salt)*mass)-d.vx)*f
        d.vy+=((pinned?0:ay)-d.vy)*f
        const dist=Math.hypot(d.vx,d.vy)
        if(dist>.069&&rand()<dt*12)this.add(w,d.x,d.y,d.r*.316,false,true)
        d.x+=dt*d.vx*scale.x;d.y+=dt*d.vy*scale.y
      }
      if(d.mud)d.y-=dt*scale.y*.012*w.current.rain*wet
      const flow=Math.hypot(d.vx,d.vy)
      const angle=flow>.006?Math.atan2(-d.vx,d.vy):d.mud?d.salt:.31*Math.sin(d.salt)
      const grow=smooth((age+.026)/.066)
      const alpha=grow*(1-smooth((wet-.67)/.33))
      const radius=d.r*(.76+.24*grow)*(1-.31*wet*wet)
      this.positions.setXYZW(k,d.x,d.y,radius,angle)
      this.optics.setXYZW(k,d.salt,alpha,d.mud?1+d.slide*.77:1.09+flow*1.82,d.mud?1-.87*wet*wet:0)
      k++
    }
    if(!k)return
    this.optics.needsUpdate=this.positions.needsUpdate=true
    this.geometry.instanceCount=k
    this.uniforms.frame.value=frame
    const clear=gl.autoClear
    gl.autoClear=false
    gl.render(this.layer,this.camera)
    gl.autoClear=clear
  }
}
