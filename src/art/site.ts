import * as T from 'three'
import {Faces,Districts,V,east,up,type V3} from './batch'
import {type RoadLine,type Station,width,place} from './route'
import {finish,type Finish} from './materials'
import {atlas} from './atlas'
import {clamp,rng} from './mesh'

export type Motion=(time:number)=>void
export const level=(v:V3)=>new V(v.x,0,v.z).normalize()
export function offset(v:V3,x:number,y:number,z:number){return new V(v.x+x,v.y+y,v.z+z)}
export const lift=(v:V3,y:number)=>new V(v.x,v.y+y,v.z)
export const sideAt=(s:Station,sign:number,d:number,h=0,z=0)=>place(s,(width(s,sign)+d)*sign,h,z)
export function tile(b:Faces,a:V3,c:V3,d:V3,e:V3,color=0xffffff,metres=6,shade=.8){
  b.quad(a,c,d,e,color,{l:0,b:0,r:a.distanceTo(c)/metres,t:c.distanceTo(d)/metres},shade,1)
}
export function block(b:Faces,center:V3,w:number,h:number,d:number,axis=east,color=0xffffff,scale=6){
  const x=level(axis),z=new V().crossVectors(x,up)
  const p=(a:number,c:number,f:number)=>center.clone().addScaledVector(x,a*w*.5).addScaledVector(z,f*d*.5).addScaledVector(up,c*h*.5)
  for(const i of [-1,1]){
    tile(b,p(-i,-1,i),p(i,-1,i),p(i,1,i),p(-i,1,i),color,scale)
    tile(b,p(i,-1,i),p(i,-1,-i),p(i,1,-i),p(i,1,i),color,scale)
    tile(b,p(-1,i,-i),p(-1,i,i),p(1,i,i),p(1,i,-i),color,scale,.96)
  }
}
export function column(b:Faces,pos:V3,height:number,r1:number,r2:number,color:number,n=10,twist=0){
  const at=(i:number,r:number,h:number)=>offset(pos,Math.cos(twist+i*2*Math.PI/n)*r,h,Math.sin(twist+i*2*Math.PI/n)*r)
  const top=lift(pos,height)
  for(let i=0;i<n;i++){
    const c=at(i,r2,height),d=at(i+1,r2,height)
    b.quad(at(i,r1,0),at(i+1,r1,0),d,c,color,undefined,.67,1)
    b.quad(c,d,top,top,color)
  }
}

export class Site{
  readonly random:()=>number
  readonly stone=new Map<Finish,Faces>()
  readonly detail=new Districts()
  readonly architecture=new Districts()
  readonly medium=new Faces()
  readonly actions:Motion[]=[]
  readonly low:number
  readonly high:number
  readonly id:string
  constructor(readonly parent:T.Group,readonly line:RoadLine){
    this.id=line.track.id
    this.random=rng(line.stations.length*29+881)
    this.low=Math.min(...line.stations.map(t=>t.pos.y))
    this.high=Math.max(...line.stations.map(t=>t.pos.y))
  }
  surface(name:Finish){
    if(!this.stone.has(name))this.stone.set(name,new Faces())
    return this.stone.get(name)!
  }
  // Terrain is below the drivable surface even when a track crosses itself.
  // Each grid vertex uses the lowest nearby road deck, never the highest.
  ground(name:Finish,depth:number,relief:number,tint=0xffffff){
    const ss=this.line.stations
    const xs=ss.map(p=>p.pos.x),zs=ss.map(p=>p.pos.z)
    const x0=Math.min(...xs)-145,z0=Math.min(...zs)-145
    const x1=Math.max(...xs)+145,z1=Math.max(...zs)+145
    const d=12
    const cols=Math.ceil((x1-x0)/d)+1,rows=Math.ceil((z1-z0)/d)+1
    const y=new Float32Array(cols*rows).fill(Infinity)
    const rough=new Float32Array(cols*rows).fill(1)
    for(const t of ss){
      const x=(t.pos.x-x0)/d,z=(t.pos.z-z0)/d
      const wide=Math.min(45,Math.max(t.left,t.rightWidth))
      const r=Math.ceil((wide+30)/d)
      for(let i=Math.floor(z)-r;i<=z+r;i++)for(let j=Math.floor(x)-r;j<=x+r;j++){
        const dist=Math.sqrt((j-x)**2+(i-z)**2)*d
        const index=i*cols+j
        const weight=clamp((dist-wide-d*1.6)/21)
        const limit=t.pos.y-depth-Math.abs(t.fwd.y)*d*1.6+weight*relief
        y[index]=Math.min(y[index],limit)
        rough[index]=Math.min(rough[index],weight)
      }
    }
    const ground=new Faces()
    for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
      const k=i*cols+j,x=x0+j*d,z=z0+i*d
      const t=.32*Math.sin(x*.092+z*.023)+.28*Math.cos(z*.088)+.21*Math.sin(x*.014-z*.045)+.19*this.random()
      const h=Number.isFinite(y[k])?y[k]:this.low-depth
      const height=h+rough[k]*relief*(t-.13)
      ground.point(new V(x,height,z),tint,x/11,z/11,.88+.24*t)
      if(i>0&&j>0)ground.index.push(k-cols-1,k-1,k,k-cols-1,k,k-cols)
    }
    const mesh=ground.mesh(finish(name))
    mesh.receiveShadow=true
    this.parent.add(mesh)
  }
  // Extend the real wall foot into the terrain. Stop at the underside of
  // overpasses, leaving the lower road's vehicle clearance unobstructed.
  foundations(name:Finish,color=0xffffff,depth=12){
    const f=this.surface(name)
    for(const {a,b,out,station:s,sign} of this.line.borders){
      if(!s.supported)continue
      const p=a.clone().lerp(b,.5)
      const t=p.clone().sub(s.pos)
      if(Math.abs(t.dot(s.right))>width(s,sign)+4)continue
      const q=lift(p,-.38)
      const hit=this.line.world.rayQuery(q,new V(0,-depth,0),false)
      const h=hit&&hit.point.y<q.y-3?1.67:depth
      const a0=lift(a,-.04).addScaledVector(out,.094),b0=lift(b,-.04).addScaledVector(out,.094)
      const bottomA=lift(a0,-h),bottomB=lift(b0,-h)
      const u=s.m/9
      f.quad(bottomA,bottomB,b0,a0,color,{l:u,b:0,r:u+a.distanceTo(b)/9,t:h/9},.46,1)
    }
  }
  finish(){
    const mat=new T.MeshLambertMaterial({vertexColors:true,map:atlas,side:T.DoubleSide})
    this.detail.add(this.parent,mat,true)
    this.architecture.add(this.parent,mat)
    if(this.medium.index.length)this.parent.add(this.medium.mesh(mat))
    for(const [kind,faces] of this.stone){
      if(!faces.index.length)continue
      const mesh=faces.mesh(finish(kind))
      mesh.castShadow=kind==='wood'||kind==='bark'||kind==='lapis'||kind==='tiles'
      mesh.receiveShadow=true
      this.parent.add(mesh)
    }
    return (time:number)=>{for(const action of this.actions)action(time)}
  }
}

// Rounded solids are batched in vertex colours so a whole colony of wildlife
// or a row of carved ornaments adds no extra draw calls.
export function oval(b:Faces,p:V3,x:number,y:number,z:number,tint:number,axis=east,n=10,rings=7,lean=0){
  const right=level(axis),front=new V().crossVectors(right,up)
  const point=(i:number,j:number)=>{
    const lat=(j/rings-.5)*Math.PI,lon=i/n*Math.PI*2
    const h=Math.sin(lat)
    return p.clone().addScaledVector(right,x*Math.cos(lat)*Math.cos(lon))
      .addScaledVector(up,y*h).addScaledVector(front,z*Math.cos(lat)*Math.sin(lon)+lean*h)
  }
  const start=b.xyz.length/3
  for(let j=0;j<=rings;j++)for(let i=0;i<n;i++){
    b.point(point(i,j),tint,.015,.995,.63+.36*j/rings)
    if(j===rings)continue
    const l=start+n*j+i,r=start+n*j+(i+1)%n
    if(j>0)b.index.push(l,r,l+n)
    if(j<rings-1)b.index.push(l+n,r,r+n)
  }
}
