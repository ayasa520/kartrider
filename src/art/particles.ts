import {Wake} from './wake'
import * as T from 'three'
import {clamp,rng} from './mesh'
import type {WeatherState} from './weather'
import type {Race} from '../engine/core.js'
import type {Pools} from './wet'
import type {CameraGlass} from './lens'

const count=13000
const flurry={
  vertexShader:`
    attribute vec4 seed;
    uniform vec3 drift;
    uniform vec3 relative;
    uniform vec3 precipitation;
    uniform float time;
    varying float strength;
    varying vec2 vLocal;
    void main(){
      float snow=precipitation.y,dust=precipitation.z;
      float rain=precipitation.x;
      float amt=rain+snow+dust;
      float cold=snow/max(.001,amt);
      float sand=dust/max(.001,amt);
      vec3 span=mix(vec3(56.,28.,56.),vec3(34.,23.,34.),cold);
      vec3 pos=seed.xyz*span+drift*(.8+.4*seed.w);
      pos.xz+=cold*vec2(sin(time*2.+seed.z*53.),cos(time*1.5+seed.w*22.))*.69;
      vec3 loc=mod(pos-cameraPosition+.5*span,span)-.5*span;
      vec4 cam=viewMatrix*vec4(cameraPosition+loc,1.);
      vec3 v=mat3(viewMatrix)*relative;
      float depth=max(.1,-cam.z);
      float farAway=1.-smoothstep(9.,27.-cold*10.,length(loc));
      strength=smoothstep(.55,2.6,depth)*farAway*(.42+.58*seed.w);
      vec2 start=cam.xy;
      vec2 projected=v.xy+cam.xy*v.z/depth;
      vec2 dir=normalize(projected+vec2(.001,.001));
      vec2 ortho=vec2(dir.y,-dir.x);
      float wide=(.00231+depth*.00053)*(1.+.54*seed.w);
      wide=mix(wide,.021+seed.w*.036,cold);
      wide=mix(wide,.012+seed.w*.016,sand);
      float speed=min(length(projected),92.);
      float tail=speed*(.0035+.0069*seed.w);
      float stretch=wide+tail*mix(1.,.084,cold+sand);
      cam.xy=start+ortho*position.x*wide+dir*position.y*stretch;
      gl_Position=projectionMatrix*cam;
      vLocal=position.xy;
    }`,
  fragmentShader:`
    uniform vec3 precipitation;
    varying float strength;
    varying vec2 vLocal;
    void main(){
      vec2 p=vLocal;
      float a=1.-smoothstep(.36,1.,length(p));
      float rain=precipitation.x,snow=precipitation.y,dust=precipitation.z;
      vec3 color=vec3(.82,.916,.998)*(rain+snow)+vec3(.97,.72,.4)*dust;
      color/=max(.001,rain+snow+dust);
      gl_FragColor=vec4(color,strength*a*(rain*(.171+.085*p.y)+snow*.83+dust*.29));
      #include <colorspace_fragment>
    }`,
}
export class Precipitation{
  private uniforms={drift:{value:new T.Vector3()},relative:{value:new T.Vector3()},
    precipitation:{value:new T.Vector3()},time:{value:0}}
  private geometry=new T.InstancedBufferGeometry()
  readonly mesh:T.Mesh
  private wind=new T.Vector3()
  constructor(){
    const g=this.geometry,rand=rng(1471)
    const starts=new Float32Array(count*4)
    for(let i=0;i<starts.length;i++)starts[i]=rand()
    g.setAttribute('seed',new T.InstancedBufferAttribute(starts,4))
    g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
    g.setIndex([0,1,2,0,2,3])
    this.mesh=new T.Mesh(g,new T.ShaderMaterial({...flurry,uniforms:this.uniforms,side:T.DoubleSide,
      transparent:true,depthWrite:false,toneMapped:false,forceSinglePass:true}))
    this.mesh.frustumCulled=false
    this.mesh.renderOrder=7
    this.mesh.visible=false
  }
  tick(r:Race,w:WeatherState){
    const {rain,snow,dust,wind}=w.current
    const intensity=rain+snow+dust
    this.mesh.visible=intensity*w.exposure>.025
    if(!this.mesh.visible)return
    const u=this.uniforms
    u.time.value=w.seconds
    this.wind.set(wind*(5.13+12*dust),-(rain*23+snow*3+dust*.56)/intensity,wind*(-1.5+2.1*Math.sin(w.seconds*.47)))
    u.drift.value.addScaledVector(this.wind,w.dt)
    u.relative.value.copy(this.wind).sub(r.body.linearVelocity)
    u.precipitation.value.set(rain,snow,dust).multiplyScalar(w.exposure)
    this.geometry.instanceCount=Math.floor(count*(.44+.56*intensity)*(1-.51*snow-.67*dust))
  }
}

const maxSpray=460
const effects={
  vertexShader:`
    attribute vec4 shape;
    attribute vec3 shade;
    varying vec4 tint;
    varying vec2 uvFx;
    varying float seed;
    varying float mode;
    void main(){
      vec4 point=modelViewMatrix*vec4(position,1.);
      float dist=max(.1,-point.z);
      gl_Position=projectionMatrix*point;
      gl_PointSize=clamp(shape.x*projectionMatrix[1][1]/dist,1.,160.);
      tint=vec4(shade,shape.y*smoothstep(.64,1.64,dist)*(1.-smoothstep(18.,39.,dist)));
      mode=shape.z;
      seed=shape.w;
    }
  `,
  fragmentShader:`
    varying vec4 tint;
    varying float seed;
    varying float mode;
    float noise(vec2 p){
      vec2 i=floor(p);
      vec2 f=fract(p); f=f*f*(3.-2.*f);
      vec4 n=fract(sin(dot(i,vec2(25.521,74.63))+vec4(0.,25.521,74.63,100.151))*43262.91);
      return mix(mix(n.x,n.y,f.x),mix(n.z,n.w,f.x),f.y);
    }
    void main(){
      vec2 p=gl_PointCoord*2.-1.;
      float f=length(p);
      if(f>=1.)discard;
      vec3 c=tint.rgb;
      float a=tint.a;
      if(mode<.5){
        float mist=noise(p*3.1+seed*12.)*.64+noise(p*7.4-seed*24.)*.36;
        a*=smoothstep(.18,.86,mist)*(1.-smoothstep(.11,.97,f));
      }else if(mode<1.5){
        a*=1.-smoothstep(.53,.99,f);
        c*=.69+.45*(1.-gl_PointCoord.y);
      }else{
        a*=1.-smoothstep(.58,.89,f+.13*sin(3.*atan(p.x,p.y)+seed*5.));
        c*=.61+.72*(1.-gl_PointCoord.y);
      }
      gl_FragColor=vec4(c,a);
      #include <colorspace_fragment>
    }
  `,
}

interface Puff{
  position:T.Vector3,velocity:T.Vector3,age:number,ttl:number,size:number,
  alpha:number,tint:T.Color,kind:number,seed:number,floor:number
}
const createPuff=():Puff=>({position:new T.Vector3(),velocity:new T.Vector3(),age:0,ttl:0,
  size:0,alpha:0,tint:new T.Color(),kind:0,seed:0,floor:0})
const forward=new T.Vector3(),wheel=new T.Vector3(),carVel=new T.Vector3(),sideways=new T.Vector3(),size=new T.Vector2()
export class Spray{
  readonly wake=new Wake()
  private particles=Array.from({length:maxSpray},createPuff)
  private cursor=0
  private coords=new T.BufferAttribute(new Float32Array(maxSpray*3),3).setUsage(T.DynamicDrawUsage)
  private shape=new T.BufferAttribute(new Float32Array(maxSpray*4),4).setUsage(T.DynamicDrawUsage)
  private tint=new T.BufferAttribute(new Float32Array(maxSpray*3),3).setUsage(T.DynamicDrawUsage)
  private geometry=new T.BufferGeometry()
  private random=rng(26789)
  private leftOver=[0,0]
  private lastLevel=[0,0]
  private lastSpray=-1
  private lastGround=true
  private impacts:{time:number,strength:number,mud:boolean,side:number}[]=[]
  readonly mesh:T.Points
  constructor(){
    const g=this.geometry
    g.setAttribute('position',this.coords)
    g.setAttribute('shape',this.shape)
    g.setAttribute('shade',this.tint)
    this.mesh=new T.Points(g,new T.ShaderMaterial({...effects,transparent:true,depthWrite:false,toneMapped:false}))
    this.mesh.frustumCulled=false
    this.mesh.renderOrder=5
    this.mesh.visible=false
  }
  clear(){
    for(const p of this.particles)p.ttl=0
    this.wake.reset()
    this.leftOver.fill(0)
    this.lastLevel.fill(0)
    this.impacts.length=0
    this.lastGround=true
    this.lastSpray=-1
    this.mesh.visible=false
  }
  private enabled=true
  private emit(r:Race,w:WeatherState,pools:Pools,glass:CameraGlass){
    const rand=this.random,{dt,speed}=w
    if(dt<=0)return
    while(this.impacts.length&&this.impacts[0].time<=w.seconds){
      const e=this.impacts.shift()!
      glass.impact(w,e.side,e.strength,e.mud)
    }
    const landing=r.grounded&&!this.lastGround&&r.speed>70
    this.lastGround=r.grounded
    if(!r.grounded||r.resetPhase||speed<.026)return
    const id=r.road.id,forest=id.startsWith('forest'),desert=id.startsWith('desert')
    const sky=w.current
    const snowy=id.startsWith('ice')||sky.snow>.65
    const slip=r.sliding?.86:clamp(Math.abs(r.body.angularVelocity.y)*.31)
    const damp=w.wet*(.052+.948*w.exposure)
    forward.copy(r.body.forward)
    carVel.copy(r.body.linearVelocity)
    for(const i of [0,1]){
      const side=i?1:-1
      sideways.copy(r.body.right).multiplyScalar(-side)
      wheel.copy(r.body.position).addScaledVector(forward,-.97).addScaledVector(sideways,.674)
      wheel.y+=.68
      const hit=r.world.rayQuery(wheel,{x:0,y:-1.54,z:0},false)
      if(!hit||hit.normal.y<.42)continue
      wheel.copy(hit.point)
      const raw=hit.roadDescriptor.road.attributes
      const hard=raw.some(a=>/다리|돌바닥/.test(a.value))
      const earth=!hard&&(forest||desert&&(id==='desert_I03'||raw.some(a=>a.value.includes('dust'))))
      const pool=pools.depth(wheel.x,wheel.z,damp,hit.normal.y)
      const soaked=damp>.17
      const mud=earth&&soaked
      const crossing=pool>.48&&this.lastLevel[i]<.48
      this.lastLevel[i]=pool
      const splash=(.37*damp+.75*pool+slip*.44)*speed
      const impact=landing?.79:crossing?.66:0
      if(this.enabled)this.wake.at(i,wheel,sideways,damp,pool,impact,slip,mud,snowy)
      const dirt=mud?.24+.46*pool:earth?.034:sky.snow*.066
      w.deposit[i]=clamp(w.deposit[i]+dirt*speed*((1+slip)*dt+impact*.37))
      if(soaked){
        w.splash=Math.max(w.splash,clamp((pool+.16*slip+impact)*speed))
        const force=clamp(splash+impact)
        if(w.seconds-this.lastSpray>.46&&speed>.19&&
          (landing||crossing&&rand()<.77||rand()<dt*(.22+slip*1.41+(mud?.44:0))*force)){
          this.lastSpray=w.seconds
          this.impacts.push({time:w.seconds+.24-speed*.1,strength:force,side,mud})
        }
      }
      // Disabling tyre particles must not switch off the independent
      // lens, accumulated dirt or puddle sounds.
      if(!this.enabled)continue
      const airborne=soaked||snowy||earth
      const amount=airborne?(.22+speed*.78)*(snowy?.65:earth?.44:.3)+splash:slip*.83
      const budget=(soaked?224:snowy?129:87)*speed*amount
      this.leftOver[i]+=budget*dt+impact*(airborne?14:0)
      while(this.leftOver[i]>=1){
        this.leftOver[i]--
        const q=this.particles[this.cursor],a=rand(),s=rand(),t=rand()
        this.cursor=(this.cursor+1)%maxSpray
        const granular=airborne&&rand()<(soaked?.71:snowy?.57:.33)
        const clod=earth&&granular
        q.kind=clod?2:granular?1:0
        q.position.copy(wheel).addScaledVector(sideways,(rand()-.32)*.31)
        q.position.y+=.058+rand()*.114
        q.velocity.copy(carVel).multiplyScalar(.24+rand()*.47)
        q.velocity.addScaledVector(sideways,(.65+a*3.89+impact*4.6)*(1+slip*.74))
        q.velocity.addScaledVector(forward,-1.58-rand()*2.36)
        q.velocity.y=granular?1.1+s*(2.97+2.16*speed)+impact*3.06:.46+1.62*rand()+impact
        q.size=granular?(.019+t*t*(clod?.05:.032)):(.29+.38*rand())*(.77+speed*.68)
        q.tint.setHex(clod?(mud?0x653c20:0x966a4b):granular?0xe2f2ff:
          earth?(mud?0x99704c:desert?0xe5be87:0xd4af80):snowy?0xe9f8ff:soaked?0xc4dcea:0xc8ccd3)
        q.alpha=granular?clod?.92:.43+rand()*.37:earth?.45:soaked?.39:.31
        q.alpha*=clamp(.58+speed*.55)
        q.seed=rand()
        q.floor=wheel.y
        q.age=0
        q.ttl=granular?.37+rand()*.38:.49+rand()*.63
      }
    }
  }
  tick(renderer:T.WebGLRenderer,r:Race,w:WeatherState,pools:Pools,glass:CameraGlass,quality:number,enabled:boolean){
    if(!enabled&&this.enabled)this.clear()
    this.enabled=enabled
    this.wake.start(w)
    this.emit(r,w,pools,glass)
    if(!enabled)return
    this.wake.draw(r,w,pools.map,quality)
    const {dt}=w
    const pixelHeight=renderer.getDrawingBufferSize(size).y*.5
    let i=0
    for(const q of this.particles){
      if(q.age>=q.ttl)continue
      q.age+=dt
      q.velocity.y-=dt*(q.kind===0?.42:15.32)
      q.velocity.x+=dt*w.current.wind*1.34
      q.position.addScaledVector(q.velocity,dt)
      const drag=1-dt*(q.kind===0?2.01:1.25)
      q.velocity.x*=drag
      q.velocity.z*=drag
      const a=q.age/q.ttl
      if(q.position.y<q.floor-.13){q.ttl=0;continue}
      const grow=q.kind===0?.58+2.92*Math.sqrt(a):1
      const alpha=q.alpha*clamp((1-a)*1.55)*(q.kind===0?clamp(a*17):1)
      const {x,y,z}=q.position,{r:red,g,b}=q.tint
      this.coords.setXYZ(i,x,y,z)
      this.shape.setXYZW(i,q.size*grow*pixelHeight,alpha,q.kind,q.seed)
      this.tint.setXYZ(i,red,g,b)
      i++
    }
    this.coords.needsUpdate=this.shape.needsUpdate=this.tint.needsUpdate=true
    this.geometry.setDrawRange(0,i)
    this.mesh.visible=i>0
  }
}
