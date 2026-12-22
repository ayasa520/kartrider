import type {Race} from '../src/engine/core.js'
import {RoadLine,place} from '../src/art/route'
import {clamp,mix,smooth} from '../src/art/mesh'

const guides:Record<string,number[][]>={
  ice_R04:[[875,0],[1035,14],[1256,14],[1340,0]],
  china_I04:[[1080,0],[1144,-3],[1198,8],[1235,8],[1270,0],[1304,-10],[1338,-11],[1382,0],[1490,0],[1555,-11],[1580,-11],[1614,-1],[1650,0],[1685,10],[1710,10],[1735,0]],
  village_I03:[[296,0],[373,-8.53],[410,-8.3],[441,-11.3],[850,-11.2],[904,-7.9],[981,-8.2],[1040,0]],
  forest_I01:[[1205,0],[1310,-8.5],[1400,-9],[1450,0]],
}
function lateral(id:string,m:number){
  const points=guides[id]??[]
  for(let j=1;j<points.length;j++){
    const [start,a]=points[j-1],[end,b]=points[j]
    if(m>=start&&m<=end)return mix(a,b,smooth((m-start)/(end-start)))
  }
  return 0
}
const roads=new WeakMap<Race,RoadLine>()
// Route follower for inspecting real-time vehicle transitions in development.
// Uses only throttle, steering and brake. Never writes a vehicle pose.
export function drive(r:Race,limit=57){
  const p=r.body.position,f=r.body.forward,v=r.speed/3.6
  const delta=(x:number,z:number)=>Math.atan2(x*-f.z+z*f.x,x*f.x+z*f.z)
  let line=roads.get(r)
  if(!line){line=new RoadLine(r.road,r.world);roads.set(r,line)}
  const s=line.nearest(p.x,p.y,p.z),id=r.road.id
  const m=s.m+clamp((p.x-s.pos.x)*s.fwd.x+(p.z-s.pos.z)*s.fwd.z,-2.1,2.1)
  const where=(d:number)=>(m+d+line.length)%line.length
  const near=where(7+v*.43)
  const target=id==='china_R01'?r.look(7+v*.47).point:place(line.at(near),lateral(id,near))
  const angle=delta(target.x-p.x,target.z-p.z)
  const dir=id==='china_R01'?r.look(Math.max(31,v*1.17)).direction:line.at(where(Math.max(30,v*1.09))).fwd
  const bend=Math.abs(delta(dir.x,dir.z))
  if(id==='china_I04'&&m>846)limit=m>1490?35:32
  if(id==='ice_R04'&&m>875&&m<1335)limit=44
  const speed=Math.min(limit,bend>1.4?24:bend>.91?31:bend>.72?39:bend>.5?46:limit)
  const steer=angle>.018?2:angle<-.018?1:0
  const key=(speed>v-1||v<18?4:v>speed+5?8:0)|steer
  const edges=[2,3,0,1].filter(a=>(r.keyMask^key)&(1<<a)).map(action=>({action,down:!!(key&(1<<action)),sourceKind:'keyboard'}))
  r.step(edges)
}
