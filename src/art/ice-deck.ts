import {Triangle,Vector3 as V} from 'three'
import type {RoadLine} from './route'
import {roadFaces} from './surfaces'

interface Edge {a:V,b:V,center:V,faces:number[]}
export interface Support {center:V,cross:V,pier:V,stayed:boolean}
const key=(v:V)=>[v.x,v.y,v.z].map(x=>Math.round(x*40)).join(',')
function panels(){
  const edges=new Map<string,Edge>()
  const faces:V[][]=[]
  const adjacency:Edge[][]=[]
  function add(pts:V[]){
    const id=faces.length
    faces.push(pts)
    adjacency.push(pts.map((a,i)=>{
      const b=pts[(i+1)%3],hash=[key(a),key(b)].sort().join('/')
      let edge=edges.get(hash)
      if(!edge){edge={a,b,center:a.clone().lerp(b,.5),faces:[]};edges.set(hash,edge)}
      edge.faces.push(id)
      return edge
    }))
  }
  return {edges,faces,adjacency,add}
}
// Unroll the strip along the shared triangle edges. This works even where
// the upper path leaves the lower centreline completely at a hairpin.
function sections(line:RoadLine,span:ReturnType<typeof panels>){
  const external=(edge:Edge)=>edge.faces.length===1
  const twin=span.adjacency.filter(face=>face.filter(external).length===2)
  function endCap(face:Edge[]){
    const sample=face[0].center
    const axis=line.nearest(sample.x,sample.y,sample.z).fwd
    const score=(e:Edge)=>Math.abs(e.a.clone().sub(e.b).normalize().dot(axis))
    return face.filter(external).sort((a,b)=>score(a)-score(b))[0]
  }
  if(twin.length!==2)return []
  const start=endCap(twin[0]),end=endCap(twin[1])
  const stations=[start]
  let edge=start
  const seen=new Set<number>()
  while(seen.size<span.faces.length){
    const id=edge.faces.find(index=>!seen.has(index))
    if(id===undefined)break
    seen.add(id)
    const next=span.adjacency[id].find(v=>v!==edge&&v.faces.length===2)
    if(!next)break
    if(seen.size%2===0)stations.push(next)
    edge=next
  }
  stations.push(end)
  return stations
}
function supports(line:RoadLine,stations:Edge[]){
  const piers:Support[]=[]
  const headroom=(center:V,pier:V)=>{
    const intervals=Math.ceil(center.distanceTo(pier)/.52)
    const p=new V()
    for(let j=0;j<=intervals;j++){
      p.copy(center).lerp(pier,j/Math.max(1,intervals))
      p.y-=1.14
      const h=line.world.rayQuery(p,{x:0,y:-5.91,z:0},false)
      if(h&&!h.roadDescriptor.road.attributes.some(a=>a.value.includes('리셋')))return false
    }
    return true
  }
  const clear=(p:V)=>{
    if(!line.clear(p,2.4))return false
    const hit=line.world.rayQuery({x:p.x,y:p.y-2.2,z:p.z},{x:0,y:-95,z:0},false)
    return !hit||hit.normal.y<.31||hit.roadDescriptor.road.attributes.some(a=>a.value.includes('리셋'))
  }
  let next=4
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1],b=stations[i]
    const axis=b.center.clone().sub(a.center).setY(0).normalize()
    const cross=new V(-axis.z,0,axis.x)
    const length=a.center.distanceTo(b.center)
    while(next<length){
      const center=a.center.clone().lerp(b.center,next/length)
      let pier:V|undefined,stayed=false
      if(clear(center)&&headroom(center,center))pier=center.clone()
      for(let d=8;d<=72&&!pier;d+=2){
        for(const angle of d<=16?[0]:[0,.42,-.42,.78,-.78]){
          for(const sign of [1,-1]){
            const p=center.clone().addScaledVector(cross,d*sign*Math.cos(angle))
              .addScaledVector(axis,d*sign*Math.sin(angle))
            if(clear(p)&&piers.every(t=>t.pier.distanceToSquared(p)>7**2)){
              // A tall bank can rise too close to the crossbar. Hang the
              // outer girder from a mast in this case, leaving the bank open.
              stayed=!headroom(center,p)
              pier=p
              break
            }
          }
          if(pier)break
        }
      }
      if(pier)piers.push({center,cross,pier,stayed})
      next+=pier?32:4
    }
    next-=length
  }
  return piers
}
export function iceDeck(line:RoadLine){
  const span=panels(),jumps=panels()
  if(line.track.id!=='ice_I03')for(const {deck,pts} of roadFaces(line)){
    if(deck==='bridge')span.add(pts)
    if(deck==='ramp')jumps.add(pts)
  }
  const stations=sections(line,span)
  const piers=supports(line,stations)
  const shadow=[...span.faces,...jumps.faces].map(([a,b,c])=>
    new Triangle(a.clone().setY(0),b.clone().setY(0),c.clone().setY(0)))
  const test=new V(),closest=new V()
  function clear(p:V,pad:number){
    test.copy(p).setY(0)
    return !shadow.some(t=>t.closestPointToPoint(test,closest).distanceToSquared(test)<pad*pad)
  }
  return {span,jumps,stations,piers,clear}
}
