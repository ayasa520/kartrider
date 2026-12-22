import {Vector3} from 'three'
import {findBorders,type Border} from './borders'
import type {Frame,Vec,Road} from '../engine/track'
import type {World} from '../engine/core.js'
import {clamp,mix} from './mesh'
const toVec=(v:Vec)=>new Vector3(v.x,v.y,v.z)
const sky=new Vector3(0,1,0)
export interface Station {
  pos:Vector3, right:Vector3, fwd:Vector3, up:Vector3
  supported:boolean, left:number, rightWidth:number, m:number, section:number, curvature:number
}
export function place(s:Station,x=0,y=0,z=0){
  return s.pos.clone().addScaledVector(s.right,x).addScaledVector(s.fwd,z).addScaledVector(s.up,y)
}
export function width(s:Station,sign:number){return sign<0?s.left:s.rightWidth}
export const cellId=(x:number,z:number,size=40)=>(Math.floor(x/size)+16384)*32768+Math.floor(z/size)+16384
export class RoadLine{
  stations:Station[]=[]
  readonly borders:Border[]
  length=0
  cells=new Map<number,Station[]>()
  constructor(readonly track:Road,readonly world:World){
    const chain:{f:Frame,s:number}[]=[]
    const seen=new Set<number>()
    let section=track.firstSection
    while(!seen.has(section)){
      seen.add(section)
      const node=track.sections[section]
      for(const f of node.frames){
        if(!chain.length||toVec(chain[chain.length-1].f.position).distanceTo(f.position)>.22)chain.push({f,s:section})
      }
      if(section===track.lastSection||!node.outgoing.length)break
      section=node.outgoing[0].section
    }
    for(let i=0;i<chain.length;i++){
      const {f:a,s}=chain[i],b=chain[(i+1)%chain.length].f
      const p=toVec(a.position),q=toVec(b.position),dist=q.distanceTo(p)
      if(dist<.22)continue
      const n=Math.ceil(dist/4.1)
      const tangent=(v:Vec)=>toVec(v).normalize().multiplyScalar(dist)
      const f=tangent(a.forward),g=tangent(b.forward)
      const at=(u:number)=>p.clone().lerp(q,u*u*(3-2*u)).addScaledVector(f,u*(1-u)*(1-u)).addScaledVector(g,u*u*(u-1))
      for(let j=0;j<n;j++){
        const u=j/n,pos=at(u)
        const fwd=at(u+.001).sub(at(u-.001)).normalize()
        const hit=world.rayQuery({x:pos.x,y:pos.y+2.4,z:pos.z},{x:0,y:-6,z:0},false)
        const up=hit&&hit.normal.y>.55?toVec(hit.normal):toVec(a.up).lerp(b.up,u).normalize()
        if(hit)pos.y=hit.point.y
        if(up.y<.3)up.copy(sky)
        const right=new Vector3().crossVectors(fwd,up).normalize()
        if(!right.lengthSq())right.set(1,0,0)
        const last=this.stations[this.stations.length-1]
        if(last)this.length+=pos.distanceTo(last.pos)
        const station={pos,fwd,right,up,supported:!!hit&&hit.normal.y>.43,m:this.length,section:s,left:0,rightWidth:0,curvature:0}
        const side=(x:number)=>{
          const h=world.rayQuery(place(station,0,.37),right.clone().multiplyScalar(x*43),true)
          if(h&&Math.abs(h.normal.y)<.7&&h.fraction*43>2.45)return 43*h.fraction
          // Snow bowls can curve continuously up from the track. Trace
          // their cross-section instead of treating a bank as a vertical rail.
          if(!station.supported)return 0
          let prev=pos.y
          for(let d=3;d<=37;d+=1.8){
            const p=place(station,d*x)
            const floor=world.rayQuery({x:p.x,y:prev+2.8,z:p.z},{x:0,y:-5,z:0},false)
            if(!floor||floor.normal.y<.53||Math.abs(floor.point.y-prev)>1.65||Math.abs(floor.point.y-p.y)>2.6)return d-.88
            prev=floor.point.y
          }
          return 34
        }
        station.left=side(-1)
        station.rightWidth=side(1)
        this.stations.push(station)
        const key=cellId(pos.x,pos.z)
        if(!this.cells.has(key))this.cells.set(key,[])
        this.cells.get(key)!.push(station)
      }
    }
    const ss=this.stations
    this.length+=ss[0].pos.distanceTo(ss[ss.length-1].pos)
    for(const [i,t] of ss.entries()){
      const near=(n:number)=>ss[(i+n+ss.length)%ss.length]
      t.curvature=near(3).fwd.clone().sub(near(-3).fwd).dot(t.right)
      for(const k of ['left','rightWidth'] as const){
        if(t[k]>2.5&&t[k]<42)continue
        let total=0,div=0
        for(let j=-7;j<=7;j++)if(near(j)[k]>2.5&&near(j)[k]<42){
          total+=near(j)[k]/(Math.abs(j)+1)
          div+=1/(Math.abs(j)+1)
        }
        t[k]=div?total/div:10
      }
    }
    this.borders=findBorders(this)
  }
  nearest(x:number,y:number,z:number){
    let best=this.stations[0],d=Infinity
    const id=cellId(x,z)
    const check=(t:Station)=>{
      const p=t.pos
      const ds=(p.x-x)**2+(p.z-z)**2+(p.y-y)**2*.33
      if(ds<d){best=t;d=ds}
    }
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const list=this.cells.get(id+32768*i+j)
      if(list)for(const t of list)check(t)
    }
    if(!Number.isFinite(d))for(const t of this.stations)check(t)
    return best
  }
  // 2D clearance protects every level of a crossing. This prevents a
  // building or a hillside on the upper loop leaking into the lower lane.
  clear(p:Vec,pad:number){
    const id=cellId(p.x,p.z)
    const range=Math.max(1,Math.ceil((38+pad)/40))
    for(let i=-range;i<=range;i++)for(let j=-range;j<=range;j++){
      const group=this.cells.get(id+32768*i+j)
      if(!group)continue
      for(const s of group){
        const x=p.x-s.pos.x,z=p.z-s.pos.z
        if(x*x+z*z>(44+pad)**2)continue
        const across=s.right.x*x+s.right.z*z
        const along=s.fwd.x*x+s.fwd.z*z
        if(Math.abs(along)>4.3+pad)continue
        const margin=Math.abs(across)-width(s,across)
        if(margin<pad&&along*along+Math.max(margin,0)**2<(pad+4.3)**2)return false
      }
    }
    return true
  }
  ground(s:Station,x:number,z:number,lift=.021){
    const p=place(s,x,0,z)
    const h=this.world.rayQuery({x:p.x,y:p.y+1.1,z:p.z},{x:0,y:-2.5,z:0},false)
    if(h&&Math.abs(h.point.y-p.y)<.92)p.y=h.point.y
    p.y+=lift
    return p
  }
  at(metre:number){
    const a=this.stations
    let l=0,r=a.length-1
    while(l<r){
      const idx=Math.ceil((l+r)*.5)
      if(a[idx].m>metre)r=idx-1
      else l=idx
    }
    const p=a[l],q=a[(l+1)%a.length]
    const t=clamp((metre-p.m)/Math.max(.01,(q.m||this.length)-p.m))
    return {...p,pos:p.pos.clone().lerp(q.pos,t),fwd:p.fwd.clone().lerp(q.fwd,t).normalize(),
      right:p.right.clone().lerp(q.right,t).normalize(),left:mix(p.left,q.left,t),rightWidth:mix(p.rightWidth,q.rightWidth,t)}
  }
}
