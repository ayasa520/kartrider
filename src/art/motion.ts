import type {WeatherState} from "./weather"
import * as T from 'three'
import type {Race} from '../engine/core.js'

const x=new T.Vector3(),y=new T.Vector3(),z=new T.Vector3(),basis=new T.Matrix4()
export function positionKart(target:T.Object3D,race:Race){
  const {right,up,forward,position}=race.body
  basis.makeBasis(x.copy(right).negate(),y.copy(up),z.copy(forward).negate())
  target.quaternion.setFromRotationMatrix(basis).normalize()
  target.position.copy(position)
  target.visible=race.visible
}

// Two contact ribbons, broken at a reset, large frame gap or jump. A tread
// sign is stored per sample so a wet wake can fade as the puddle refills,
// while the next corner keeps its own longer-lived dry rubber marks.
const capacity=6*2*544
const vertex=`
  attribute vec4 response;
  varying vec4 mark;
  varying float dist;
  void main(){
    vec4 mv=modelViewMatrix*vec4(position,1.);
    dist=-mv.z;
    mark=response;
    gl_Position=projectionMatrix*mv;
  }
`
const fragment=`
  varying vec4 mark;
  varying float dist;
  uniform float elapsed;
  uniform vec3 dirt;
  uniform float refill;
  void main(){
    float lateral=abs(mark.x);
    float treadS=mark.y;
    float age=max(0.,elapsed-mark.z);
    float life=mark.w<0.?mix(8.1,2.65,refill):32.;
    float opacity=abs(mark.w)*(1.-smoothstep(.0,life,age))*(1.-smoothstep(23.,81.,dist));
    if(opacity<=.002)discard;
    float grooves=1.-smoothstep(.013,.115,abs(lateral-.54));
    float wave=treadS*6.82-lateral*.41;
    float grooveWidth=max(.043,fwidth(wave));
    float block=1.-smoothstep(.02,.073+grooveWidth,abs(fract(wave)-.5));
    float blades=mix(grooves*.47+.38*block,.22,smoothstep(.26,.78,grooveWidth));
    float taper=1.-smoothstep(.67,.986,lateral);
    float speckle=.89+.11*sin(34.*treadS+sin(mark.x*17.-treadS*9.));
    vec3 paint=mark.w<0.?dirt:vec3(.019,.016,.014);
    gl_FragColor=vec4(paint,taper*opacity*speckle*(1.-blades));
    #include <colorspace_fragment>
  }
`
export class TyrePrints {
  private prev:T.Vector3[]=[]
  private cursor=0
  private length=0
  private position=new T.BufferAttribute(new Float32Array(3*capacity),3).setUsage(T.DynamicDrawUsage)
  private response=new T.BufferAttribute(new Float32Array(4*capacity),4).setUsage(T.DynamicDrawUsage)
  private uniforms={elapsed:{value:0},dirt:{value:new T.Color()},refill:{value:0}}
  private geometry=new T.BufferGeometry()
  readonly mesh:T.Mesh
  constructor(){
    this.geometry.setAttribute('position',this.position)
    this.geometry.setAttribute('response',this.response)
    this.geometry.setDrawRange(0,0)
    const mat=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:this.uniforms,
      transparent:true,side:T.DoubleSide,depthWrite:false,forceSinglePass:true,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
    this.mesh=new T.Mesh(this.geometry,mat)
    this.mesh.frustumCulled=false
    this.mesh.renderOrder=2
  }
  reset(){
    this.prev=[]
    this.cursor=this.length=0
    this.geometry.setDrawRange(0,0)
  }
  draw(r:Race,w:WeatherState){
    const u=this.uniforms
    u.elapsed.value=w.seconds
    u.refill.value=w.current.rain
    const id=r.road.id,snow=id.startsWith('ice')||w.current.snow>.53
    const mud=id.startsWith('forest')||id==='desert_I03'
    const wet=w.wet*w.exposure
    u.dirt.value.setHex(snow?0x436983:mud?0x41210f:0x172233)
    if(!w.dt)return
    if(!r.grounded||r.resetPhase||r.speed<6||!(r.sliding||mud||snow||wet>.088)){
      this.prev=[];return
    }
    const center=x.copy(r.body.position).addScaledVector(y.copy(r.body.forward),-.974)
    const half=r.sliding?.138:.107
    const next:T.Vector3[]=[]
    for(const a of [-.636-half,-.636+half,.636-half,.636+half]){
      const p=center.clone().addScaledVector(y.copy(r.body.right),a)
      p.y+=.6
      const hit=r.world.rayQuery(p,{x:0,y:-1.6,z:0},false)
      if(!hit||hit.normal.y<.47){this.prev=[];return}
      p.copy(hit.point).addScaledVector(y.copy(hit.normal),.014)
      next.push(p)
    }
    if(this.prev.length){
      const gap=next[0].distanceTo(this.prev[0])
      if(gap<.136)return
      const ink=r.sliding&&!snow&&!mud?.58:-Math.min(.68,(snow?.44:mud?.295:.017)+wet*.285+(r.sliding?.14:0))
      if(gap<5.7&&Math.abs(this.prev[0].y-next[0].y)<gap*.69+.017){
        for(const i of [0,2])for(const k of [0,2,3,0,3,1]){
          const p=(k<2?this.prev:next)[i+(k%2)]
          this.position.setXYZ(this.cursor,p.x,p.y,p.z)
          this.response.setXYZW(this.cursor,k%2?1:-1,this.length+(k>=2?gap:0),w.seconds,ink)
          this.cursor=(this.cursor+1)%capacity
        }
        this.position.needsUpdate=this.response.needsUpdate=true
        this.geometry.setDrawRange(0,Math.max(this.geometry.drawRange.count,this.cursor||capacity))
        this.length+=gap
      }
    }
    this.prev=next
  }
}
