import {RoadLine,type Station,width} from './route'
import {Vector3 as V,Triangle} from 'three'
import type {Vector3 as V3} from 'three'
import type {Vec} from '../engine/track'

// Ends of the straight deck at the two highway ramp junctions.
export const baySpan={north:-1080,south:-436}

// Presentation only. All physics triangles remain available to the vehicle.
// Keep this filter independent of DOM and WebGL for coverage checks.
export function* roadFaces(line:RoadLine){
  const id=line.track.id
  const stadium=id==='china_I04',ice=id.startsWith('ice'),sand=id.startsWith('desert')
  const cache=new Map<string,Station>()
  const near=(p:V3)=>{
    const key=Math.round(p.x*10)+'/'+Math.round(p.z*10)+'/'+Math.round(p.y*10)
    let s=cache.get(key)
    if(!s){s=line.nearest(p.x,p.y,p.z);cache.set(key,s)}
    return s
  }
  for(const {a,b,c,normal,roadDescriptor} of line.track.collisionTriangles){
    if(normal.y<.425||stadium&&landingMat(a)&&landingMat(b)&&landingMat(c)&&Math.max(a.y,b.y,c.y)>20.32)continue
    const attrs=roadDescriptor.road.attributes.map(v=>v.value).join(' ')
    if(attrs.includes('리셋'))continue
    const pts=[new V().copy(a),new V().copy(b),new V().copy(c)]
    if(id==='village_R01'){
      // Two closed exits extend out over the bay beyond the last joint.
      if(pts.every(p=>p.x>703&&(p.z< -1255||p.z> -263)))continue
      // The main span also overshoots its ramp junctions by 30 m at
      // both ends. Trim only the render vertices behind the barricades.
      if(pts.every(p=>p.x>850))for(const p of pts){
        p.z=Math.max(baySpan.north,Math.min(baySpan.south,p.z))
      }
    }
    const stations=pts.map(near)
    const relative=pts.map((p,i)=>p.y-stations[i].pos.y)
    const height=Math.min(...relative)
    const bank=normal.y<.856
    // These ice runs have a second physical lane high above the route
    // samples. The low path also has DF0.5 banking, so require separation.
    const ramp=id==='ice_R04'&&attrs.includes('DF0.1')
    const bridge=(id==='ice_R04'||id==='ice_I05')&&attrs.includes('DF0.5')&&height>8
    if(ramp||bridge){
      yield {pts,stations,relative,attrs,bank,deck:bridge?'bridge' as const:'ramp' as const}
      continue
    }
    if(height>(ice&&bank?10:bank?3.2:1.8))continue
    if(ice&&normal.y>.963&&height>.8&&Math.max(...relative)>4)continue
    if(!bank&&height>.52&&pts.every((p,i)=>{
      const s=stations[i],side=p.clone().sub(s.pos).dot(s.right)
      return Math.abs(side)>=width(s,side)-.32
    }))continue
    // Some collision fans run far up the outside scenery. They define
    // a reset boundary, not a paper-thin extension of the running surface.
    if(!ice&&!attrs.includes('dust')&&normal.y<.978&&pts.some((p,i)=>{
      const s=stations[i],v=p.clone().sub(s.pos),side=v.dot(s.right)
      const outer=Math.abs(side)>width(s,side)+2.4
      return outer&&v.dot(s.up)>8&&relative[i]>6&&Math.abs(side)>40
    }))continue
    if(sand&&!attrs.includes('dust')&&Math.max(...relative)>8&&normal.y<.83)continue
    yield {pts,stations,relative,attrs,bank,deck:null}
  }
}

// Collision meshes also contain ledges above the rendered pavement.
// Index the *visible* decks, so a correct collision hit alone can never
// support a floating rail, flag or sign. The index lives only during assembly.
export function visibleSupport(line:RoadLine){
  const index=new Map<number,Triangle[]>()
  const cell=(n:number)=>Math.floor(n/12)
  for(const {pts:[a,b,c]} of roadFaces(line)){
    const face=new Triangle(a,b,c)
    const l=cell(Math.min(a.x,b.x,c.x)),r=cell(Math.max(a.x,b.x,c.x))
    const near=cell(Math.min(a.z,b.z,c.z)),far=cell(Math.max(a.z,b.z,c.z))
    for(let i=l;i<=r;i++)for(let j=near;j<=far;j++){
      const key=i*65536+j
      if(!index.has(key))index.set(key,[])
      index.get(key)!.push(face)
    }
  }
  const closest=new V(),q=new V()
  return (p:Vec,tolerance=.05)=>{
    q.copy(p)
    for(let i=cell(p.x-tolerance);i<=cell(p.x+tolerance);i++){
      for(let j=cell(p.z-tolerance);j<=cell(p.z+tolerance);j++){
        const faces=index.get(i*65536+j)
        if(faces?.some(face=>face.closestPointToPoint(q,closest).distanceToSquared(q)<=tolerance*tolerance))return true
      }
    }
    return false
  }
}

// The stadium jump lands on a padded, solid platform above a second
// collision floor. Its faces are rendered as a single closed athletic mat.
export function landingMat(p:Vec){
  return p.x>196&&p.x<229.6&&p.z>=-280.1&&p.z<-211.25&&p.y>19.66&&p.y<23.1
}
