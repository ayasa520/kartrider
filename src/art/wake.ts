import * as T from 'three'
import type {Race} from '../engine/core.js'
import type {WeatherState} from './weather'
import {rng,clamp} from './mesh'

// Fine water entrained in the tyre wake. Each stream is anchored to a
// ground hit, while the older, heavier particles continue in world space.
// A small number of turbulent billboards gives the spray a dense core.
const streams=1650
const vertexShader=`
  uniform vec4 source[2];
  uniform vec3 axis[2],back,sky;
  uniform vec2 force;
  uniform float travel,speed;
  attribute vec4 path;
  varying vec2 st;
  varying float opacity,seed;
  varying vec3 paintTint;
  varying float haze;
  void main(){
    int lane=gl_InstanceID%2;
    float strength=force[lane];
    vec4 root=source[lane];
    float burst=root.a;
    vec3 outward=axis[lane];
    float s=path.y;
    haze=gl_InstanceID<54?1.:0.;
    float age=fract(travel*(.157+.085*s)+path.x);
    float reach=age*(2.49+1.75*path.w);
    float width=age*(.12+1.42*path.z)*(.63+.94*burst);
    float rise=age*(.17+s*(.52+speed*.66+burst*1.54))*(1.-age*.59);
    vec3 pt=root.xyz+back*reach+outward*(width-.087+path.w*.18)+sky*(.028+rise);
    vec3 tangent=back*2.86+outward*(1.89*path.z)+sky*(.21+s*1.55-age*.84);
    vec4 centre=viewMatrix*vec4(pt,1.);
    float dist=-centre.z;
    vec3 v=mat3(viewMatrix)*tangent;
    vec2 stretch=normalize(v.xy+centre.xy*v.z/max(dist,.2)+vec2(.0001));
    vec2 side=vec2(stretch.y,-stretch.x);
    float radius=mix(.0016+.0032*path.w,.196+.56*age+.29*path.z,haze);
    float lengthScale=mix(1.65+path.w*2.31,1.34,haze);
    centre.xy+=(side*position.x+stretch*position.y*lengthScale)*radius;
    gl_Position=projectionMatrix*centre;
    st=position.xy;
    seed=path.z*74.;
    opacity=strength*smoothstep(.003,.13,age)*(1.-smoothstep(.35,.97,age))*smoothstep(.89,2.34,dist);
    opacity*=mix(.358+burst*.35,.09+burst*.063,haze);
    paintTint=mix(vec3(.36,.48,.57),vec3(.91,.98,1.06),path.y);
  }
`
const fragmentShader=`
  varying vec2 st;
  varying float opacity,seed,haze;
  varying vec3 paintTint;
  uniform vec3 color;
  uniform sampler2D noiseMap;
  void main(){
    float d=dot(st,st);
    if(d>1.)discard;
    float k=1.-smoothstep(.025,.99,d);
    if(haze>.5){
      vec2 noiseUv=st*vec2(.032,.012)+seed;
      vec3 n=texture2D(noiseMap,noiseUv).rgb;
      float f=texture2D(noiseMap,noiseUv*vec2(3.39,2.4)).g*.31+n.g*.51+n.b*.18;
      k*=smoothstep(.22,.86,f)*k;
    }
    gl_FragColor=vec4(paintTint*color,opacity*k);
    #include <colorspace_fragment>
  }
`

export class Wake{
  private base=[new T.Vector4(),new T.Vector4()]
  private sides=[new T.Vector3(),new T.Vector3()]
  private target=[0,0]
  private force=new T.Vector2()
  private u={
    source:{value:this.base},axis:{value:this.sides},force:{value:this.force},
    back:{value:new T.Vector3()},sky:{value:new T.Vector3()},speed:{value:0},travel:{value:0},
    color:{value:new T.Color()},noiseMap:{value:null as T.Texture|null},
  }
  private geo=new T.InstancedBufferGeometry()
  readonly mesh:T.Mesh
  constructor(){
    const g=this.geo,rand=rng(43190)
    const seeds=new Float32Array(streams*4)
    for(let i=0;i<seeds.length;i++)seeds[i]=rand()
    g.setAttribute('path',new T.InstancedBufferAttribute(seeds,4))
    g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
    g.setIndex([0,1,2,0,2,3])
    this.mesh=new T.Mesh(g,new T.ShaderMaterial({
      vertexShader,fragmentShader,uniforms:this.u,depthWrite:false,transparent:true,toneMapped:false,
    }))
    this.mesh.visible=false
    this.mesh.renderOrder=4
    this.mesh.frustumCulled=false
  }
  reset(){
    this.mesh.visible=false
    this.target.fill(0);this.force.setScalar(0)
    this.u.travel.value=0
  }
  start(w:WeatherState){
    if(w.dt)this.target.fill(0)
  }
  at(i:number,root:T.Vector3,side:T.Vector3,damp:number,pool:number,impact:number,slip:number,mud:boolean,snow:boolean){
    this.base[i].set(root.x,root.y,root.z,Math.max(pool,impact))
    this.sides[i].copy(side)
    this.target[i]=clamp((snow?.47:0)+.51*damp+pool*.83+slip*.24*damp+impact*damp)
    this.u.color.value.setHex(mud?0xc6a582:snow?0xf1f9ff:0xc6dfef)
  }
  draw(r:Race,w:WeatherState,noise:T.Texture,quality:number){
    const u=this.u,dt=w.dt
    for(let i=0;i<2;i++){
      const current=this.force.getComponent(i)
      const goal=this.target[i]*clamp((w.speed-.065)*1.64)
      this.force.setComponent(i,current+(goal-current)*(1-Math.exp(-dt*(current>goal?12:33))))
    }
    this.mesh.visible=this.force.lengthSq()>.001&&r.visible&&!r.resetPhase
    if(!this.mesh.visible)return
    u.noiseMap.value=noise
    u.travel.value+=dt*r.speed/3.6
    u.speed.value=w.speed
    u.back.value.copy(r.body.linearVelocity).normalize().negate()
    u.sky.value.copy(r.body.up)
    this.geo.instanceCount=quality===2?streams:quality===1?1050:462
  }
}
