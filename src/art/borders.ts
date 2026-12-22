import {visibleSupport} from './surfaces'
import {Vector3 as V} from 'three'
import type {RoadLine,Station} from './route'
import {place,width} from './route'
import {clamp} from './mesh'
import type {Vec} from '../engine/track'

const vec=(p:Vec)=>new V(p.x,p.y,p.z)
export interface Border{
  a:V,b:V,out:V,station:Station,sign:number,length:number,main:boolean,embedded:boolean
}

// Work from the *feet* of the collision walls. A section's nominal half-width
// can move by many metres in one step at a fork, a bank, or a jumping ramp.
// It cannot tell us whether a rail would actually touch the pavement.
export function findBorders(line:RoadLine){
  const spans:Border[]=[]
  const used=new Set<string>()
  const visible=visibleSupport(line)
  const key=(p:V)=>Math.round(p.x*20)+','+Math.round(p.y*20)+','+Math.round(p.z*20)
  const hit=(p:V,n:V)=>{
    const q=p.clone().addScaledVector(n,.16)
    // A wall may extend *into* the pavement. Accept contact when a real
    // surface crosses it, never drop a suspended upper lip onto the lane.
    const local=line.nearest(q.x,p.y,q.z).pos.y
    const high=local-p.y>1.2?local-p.y+1.76:2.85
    for(const rise of [.65,high]){
      q.y=p.y+rise
      const ray=line.world.rayQuery(q,{x:0,y:-Math.min(4.3,rise+.37),z:0},false)
      if(!ray||ray.normal.y<.43||!visible(ray.point))continue
      return ray.point.y
    }
  }
  for(const tri of line.track.collisionTriangles){
    if(Math.abs(tri.normal.y)>.54)continue
    const points=[tri.a,tri.b,tri.c].map(vec)
    const n=vec(tri.normal).setY(0).normalize()
    for(let k=0;k<3;k++){
      let a=points[k],b=points[(k+1)%3]
      const c=points[(k+2)%3]
      const x=b.x-a.x,z=b.z-a.z,d=Math.hypot(x,z)
      if(d<.25||Math.abs(a.y-b.y)>d*.72)continue
      const t=clamp(((c.x-a.x)*x+(c.z-a.z)*z)/(d*d))
      // Ignore diagonals, top edges, and shallow decorative ledges.
      if(c.y<a.y+(b.y-a.y)*t+.27)continue
      const mid=a.clone().lerp(b,.5)
      const station=line.nearest(mid.x,mid.y,mid.z)
      if(b.clone().sub(a).dot(station.fwd)<0)[a,b]=[b,a]
      const count=Math.ceil(d/4.35)
      for(let j=0;j<count;j++){
        const p=a.clone().lerp(b,j/count),q=a.clone().lerp(b,(j+1)/count)
        const center=p.clone().lerp(q,.5)
        const my=hit(center,n)
        if(my===undefined)continue
        const inset=.07
        const ay=hit(p.clone().lerp(q,inset),n)
        const by=hit(q.clone().lerp(p,inset),n)
        if(ay===undefined||by===undefined||Math.abs(.5*(ay+by)-my)>.28)continue
        const buried=my-center.y
        const clearance=c.y-(points[k].y+(points[(k+1)%3].y-points[k].y)*t)
        if(clearance-buried<.27||Math.abs(ay-p.y-buried)>.65||Math.abs(by-q.y-buried)>.65)continue
        const embedded=buried>.47
        if(Math.abs(ay-p.y)>.065||Math.abs(by-q.y)>.065){
          // Reconstruct both terminal elevations from interior samples.
          const pad=(by-ay)*inset/(1-2*inset)
          p.y=ay-pad
          q.y=by+pad
        }
        // Reject faces where the actual post (including any interpolated
        // elevation) would miss the visible surface or bridge a deck seam.
        if([.07,.25,.5,.75,.93].some(t=>!visible(p.clone().lerp(q,t).addScaledVector(n,.16),.106)))continue
        if(!visible(p,.22)||!visible(q,.22))continue
        center.y=my
        const id=[key(p),key(q)].sort().join('/')
        if(used.has(id))continue
        const s=line.nearest(center.x,center.y,center.z)
        const delta=center.clone().sub(s.pos)
        const side=delta.dot(s.right)
        const sign=side<0?-1:1
        const height=delta.dot(s.up)
        const offset=Math.abs(side)-width(s,side)
        if(Math.abs(height)>Math.max(5,.32*Math.abs(side)))continue
        if(offset>.59&&height>.56||offset>5&&Math.abs(side)>18)continue
        // Select signs in each segment's own frame. A long edge may span
        // several local half-widths, forks or even a pair of turns.
        const main=Math.abs(offset)<.82&&n.dot(s.right)*sign<-.59&&Math.abs(height)<2.5
        used.add(id)
        spans.push({a:p,b:q,out:n.clone().negate(),length:p.distanceTo(q),station:s,main,sign,embedded})
      }
    }
  }
  return spans.sort((a,b)=>a.station.m-b.station.m||a.sign-b.sign)
}

export function boardFrame(s:Station,side:number){
  // Front normal = horizontal × vertical. It faces both the oncoming
  // driver and the inside of the track on either side of a bend.
  const horizontal=s.right.clone().setY(0).normalize().multiplyScalar(.63)
    .addScaledVector(s.fwd.clone().setY(0).normalize(),-side*.78).normalize()
  const normal=new V().crossVectors(horizontal,new V(0,1,0))
  return {horizontal,normal,turn:Math.sign(s.curvature)}
}

export function groundAt(line:RoadLine,s:Station,offset:number,along=0){
  const p=place(s,offset,0,along)
  const h=line.world.rayQuery({x:p.x,y:p.y+1.16,z:p.z},{x:0,y:-2.48,z:0},false)
  if(!h||h.normal.y<.43||Math.abs(p.y-h.point.y)>1.12)return
  p.y=h.point.y
  return p
}

// Keep sign clearances tied to the same arc lengths as the architecture.
export const tombLayout={start:914,end:1434,count:141,every:4}
function clearOfPillar(id:string,m:number){
  const {start,end,count,every}=tombLayout
  if(id!=='desert_I02'||m<start-2||m>end+2)return true
  const step=(end-start)/count*every
  const nearest=start+Math.round((m-start)/step)*step
  return Math.abs(m-nearest)>3.29
}

// Snow slopes lack a vertical wall in the bowls. Follow the bank from the
// inside to a pole footing, stopping before any discontinuity.
export function bank(line:RoadLine,s:Station,sign:number){
  const axis=s.right.clone().setY(0).normalize().multiplyScalar(sign)
  let last:V|undefined
  for(let d=3;d<28;d+=1.05){
    const q=s.pos.clone().addScaledVector(axis,d)
    q.y=(last?.y??s.pos.y)+2.16
    const h=line.world.rayQuery(q,{x:0,y:-4.5,z:0},false)
    if(!h||h.normal.y<.43||Math.abs(h.point.y-(last?.y??s.pos.y))>1.76)break
    last=vec(h.point)
    if(last.y-s.pos.y>3.16)break
  }
  if(!last||last.distanceTo(s.pos)<Math.min(width(s,sign)*.65,7))return
  return last
}

export function chevrons(line:RoadLine){
  const id=line.track.id,spacing=id.startsWith('forest')?10.7:11.6
  const boards:{s:Station,sign:number,foot:V}[]=[]
  let next=0
  for(const {a,b,station:s,sign,length,main} of line.borders){
    if(!main||s.m<next||s.curvature*sign>=-.105||length<=.76||!clearOfPillar(id,s.m))continue
    boards.push({s,sign,foot:a.clone().lerp(b,.5)})
    next=s.m+spacing
  }
  if(id==='ice_I05'||id==='ice_R04'){
    next=0
    for(const s of line.stations){
      if(!s.supported||s.m<next||Math.abs(s.curvature)<.106||Math.abs(s.fwd.y)>.55)continue
      if(boards.some(other=>Math.abs(s.m-other.s.m)<spacing))continue
      const sign=-Math.sign(s.curvature)
      const foot=bank(line,s,sign)
      if(!foot)continue
      boards.push({s,sign,foot})
      next=s.m+14.5
    }
  }
  return boards.map(({s,sign,foot})=>{
    const frame=boardFrame(s,sign)
    return {...frame,s,sign,foot,plaque:frame.turn>0?1:2}
  })
}
