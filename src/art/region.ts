import {heritage} from './heritage'
import {stadium,raceStands} from './arena'
import {polarScene} from './polar'
import {desertScene} from './desert'
import {forestScene} from './forest'
import * as T from 'three'
import {Districts,V,up,east,south,type V3,type Faces} from './batch'
import {type RoadLine,type Station,width,place} from './route'
import {atlas,plaques} from './atlas'
import {texture} from './materials'
import facadesURL from '../../assets/art/facades.webp'
import canopyURL from '../../assets/art/canopy.webp'
import {placard} from './verge'
import {rng,mix} from './mesh'
import {waterfront} from './waterfront'
import {Site,lift} from './site'
import groveURL from '../../assets/art/grove.webp'

export const grove=new T.TextureLoader().load(groveURL)
grove.colorSpace=T.SRGBColorSpace
grove.anisotropy=4
grove.userData.shared=true
const xz=(v:V3)=>new V(v.x,0,v.z).normalize()
const palettes=[
  [0xdbd2bb,0x5e533d,0x40594d],
  [0xd8d7d1,0xa0b0b8,0xb9bcc3],
  [0xefe6cf,0xa25a43,0x3b3837],
  [0xd0c6ae,0x968879,0x444b4d],
]

function hotel(b:Faces,p:V3,w:number,d:number,h:number,type:number,angle:number){
  const right=new V(Math.cos(angle),0,Math.sin(angle))
  const front=new V().crossVectors(right,up)
  const [wall,edge,roof]=palettes[type]
  const point=(x:number,y:number,z:number)=>p.clone().addScaledVector(right,x).addScaledVector(front,z).addScaledVector(up,y)
  const office=type===1
  // Match photographed bays to the scale of the street. Cut partial
  // storeys at the foundation, never through a balcony at the roof line.
  const storeys=Math.max(3,Math.round(h/(office?3.69:3.14)))
  const step=h/storeys,rows=type===2?5:6
  const left=(type%2)*.5+.003,top=type<2?.997:.497
  for(let i=0;i<storeys;i+=rows){
    const count=Math.min(rows,storeys-i),y=h-step*(i+count)
    const front={l:left,r:left+.494,b:top-.494*count/rows,t:top}
    b.block(point(0,y+count*step*.5,0),w,count*step,d,0xffffff,right,front)
    b.block(point(0,y,0),w+.33,.23,d+.35,edge,right)
  }
  if(!office){
    for(let i=1;i<storeys;i++){
      const y=h-i*step
      b.block(point(0,y,0),w+.55,.115,d+.58,wall,right)
    }
  }else if(h>34){
    for(const s of [-1,1]){
      for(const k of [-1,0,1])b.block(point(.252*w*k,h*.5,d*.5*s),.112,h,.27,edge,right)
    }
  }
  for(const s of [-1,1])for(const t of [-1,1]){
    b.block(point(w*s*.485,h*.5,d*t*.485),w*.046,h+.5,d*.046,wall,right)
  }
  b.block(point(0,h+.18,0),w+.97,.62,d+.97,wall,right)
  b.block(point(-w*.18,h+.83,0),w*.41,1.47,d*.6,roof,right)
  if(h>52){
    b.block(point(w*.12,h+2,0),w*.43,3.98,d*.44,edge,right)
    b.block(point(w*.15,h+3.65,0),w*.393,1.4,d*.391,roof,right)
    b.bar(point(w*.24,h+4,0),point(w*.24,h+12,0),.257,0xa0a6ab)
    b.block(point(w*.24,h+12,0),.53,.54,.53,0xf5442c)
  }
}
function pylon(b:Faces,s:Station,scale:number,sea:number){
  const w=Math.max(s.left,s.rightWidth)+1.9
  const h=scale*48
  const shell=0xebe5d9,inner=0xb1b3b2
  for(const sign of [1,-1]){
    const p=(x:number,y:number,z=0)=>place(s,x*sign,y,z)
    const foot=p(w+2.1,0).setY(sea)
    b.block(lift(foot,1),7.5,2.2,10,0x9a9d99,s.right)
    b.bar(foot,p(w+.4,10),2.23,inner,3.57)
    b.bar(p(w+.4,10),p(w*.52,h),2.21,shell,3.55)
    b.bar(p(w-.58,9.92,-1.84),p(w*.52-.73,h,-1.84),.29,0xfbb315,.14)
    b.block(p(w*.52,h+.05),2.43,.44,3.83,shell,s.right)
    b.block(p(w*.52,h+.48),.56,.53,.56,0xbe2f17,s.right)
    for(const dir of [-1,1])for(let i=0;i<9;i++){
      const t=i/9
      b.bar(p(mix(w*.52,w*.73,t),h-2-13*t,dir*1.5),
        p(w-1.31,.62,dir*(60-5.8*i)*scale),.114,0xbec6c6,.127)
    }
  }
  b.block(place(s,0,10),w*2+2.55,1.05,3.26,shell,s.right)
  b.block(place(s,0,h-6),w*1.22,1.6,2.6,inner,s.right)
  b.block(place(s,0,10.26,-1.68),w*2+.47,.26,.12,0xb1b5af,s.right)
}
export function scenery(group:T.Group,line:RoadLine){
  const site=new Site(group,line)
  const low=site.low
  const random=rng(4502+line.stations.length)
  const draw=new Districts(),leaves=new Districts(),canopy=new Districts(),towns=new Districts()
  const coast=line.track.id==='village_R01'
  const sea=low-5
  const frost=line.track.id.startsWith('ice'),dunes=line.track.id.startsWith('desert')
  const forest=line.track.id.startsWith('forest'),eastAsia=line.track.id.startsWith('china')
  const urban=site.id.startsWith('village')
  const arena=site.id==='china_I04',raceway=site.id==='village_R08'
  if(forest){
    site.ground('grass',2.8,8.4)
    site.foundations('cliff',0xf5eee0,17)
    forestScene(site)
  }else if(dunes){
    site.ground('dune',2.6,9.6)
    site.foundations('bluff',0xe8bc88,27)
    desertScene(site)
  }else if(frost){
    site.ground('ice',8,1)
    site.foundations('glacier',0xb5d5ed,32)
    polarScene(site)
  }else if(arena){
    site.ground('grass',.98,.8)
    site.foundations('stone',0xa3a6ac,6)
    stadium(site)
    return site.finish()
  }else if(eastAsia){
    heritage(site)
  }else if(coast){
    site.foundations('concrete',0xa2a7a8,2.35)
  }else{
    if(raceway)raceStands(site)
    site.ground(site.id==='village_I04'?'ice':'grass',3,2.2,0xb1b697)
    site.foundations('stone',0xb1ad9f,10)
  }
  const layout=new Set<number>()
  const free=(p:V3,pad:number)=>line.clear(p,pad)
  function tree(p:V3,h:number,kind:number,right:V3,angle:number){
    if(coast)p.y=low-1
    const other=(Math.sin(p.x*1.32+p.z*.439)+Math.cos(p.z*.201))>-.025&&h>5.9
    const x=kind%2,y=kind>>1
    const tile={l:.5*x+.003,r:.5*x+.497,t:y?.499:.999,b:y?.001:.509}
    const b=(other?canopy:leaves).at(p)
    const mid=p.clone().addScaledVector(up,h*.5)
    const lean=other&&kind===2
    for(let i=0;i<(lean?1:2);i++){
      const axis=xz(right).applyAxisAngle(up,angle+Math.PI*i/2)
      const anchor=lean?mid.clone().addScaledVector(axis,.101*h):mid
      placard(b,anchor,axis.multiplyScalar(h*.754),new V(0,h*.5,0),tile,
        eastAsia?(i?0xe39348:0xffc26c):i?0xb6c3af:frost?0xd7e9ff:0xc9c990)
    }
    if(h>5){
      const base=lift(p,-Math.max(6,p.y-low+4))
      const trunk=lift(p,h*(kind===2?.61:.47))
      if(lean)trunk.addScaledVector(xz(right).applyAxisAngle(up,angle),h*.114)
      draw.at(p).bar(base,trunk,h*(kind===2?.019:.023),0x795739)
    }
  }
  if(coast){
    for(const m of [92,197])pylon(draw.at(line.at(m).pos),line.at(m),.95,sea)
    const s=line.stations.findIndex(t=>t.section===32)
    if(s>0)for(const m of [103,252,378]){
      const t=line.at(line.stations[s].m+m)
      pylon(draw.at(t.pos),t,1.3,sea)
    }
  }
  let nextTree=4,skyline=0
  for(let i=0;i<line.stations.length;i++){
    const t=line.stations[i],q=line.stations[(i+1)%line.stations.length]
    if(raceway&&(t.m<226||t.m>line.length-198)||eastAsia&&t.m>1810&&t.m<2480)continue
    const high=t.pos.y-low>7
    const elevated=coast&&(high||t.m>39&&t.m<250)
    const trees=t.m>nextTree,towers=!coast&&t.m>=skyline
    if(trees)nextTree=t.m+(urban?10:5)+random()*5
    if(towers)skyline=t.m+22+random()*23
    for(const sign of [1,-1]){
      const w=width(t,sign),w2=width(q,sign)
      const outside=(d:number,h:number,z=0)=>place(t,(w+d)*sign,h,z)
      const smallPark=!(elevated||Math.abs(w-w2)>7||!t.supported||frost)
      if(trees&&smallPark&&!(site.id==='forest_I01'&&t.m>808&&t.m<1140)&&!(site.id==='desert_I02'&&t.m>875&&t.m<1615)){
        const p=outside(urban?3.8+random()*3:4+random()*7,-.64)
        if(free(p,3.35)&&(!dunes||random()<.26)){
          const kind=dunes?2:frost?3:forest?random()<.72?3:0:eastAsia?1:coast?Math.sin(t.m*.051+sign)>.63?0:2:random()>.55?2:1
          tree(p,kind===3?10+random()*15:kind===2?9.1+random()*6.7:6+random()*7,kind,t.right,random()*.4+.19)
          if(!dunes)for(let j=0;j<(forest?4:2);j++){
            const bush=outside(1.9+random()*8,-.72,random()*11-5.5)
            if(free(bush,2.25))tree(bush,3+random()*(forest?8:1.98),frost?3:1,t.right,random())
          }
        }
      }
      if(urban&&towers){
        const chance=sign<0?.6:.9
        for(let j=0;j<2;j++){
          if(random()>chance)continue
          const dist=j===0?25+random()*23:85+random()*37
          const p=outside(dist,0,random()*21)
          const key=Math.round(p.x/17)*32000+Math.round(p.z/17)
          const w=12+random()*16,d=13+random()*18
          if(layout.has(key)||!free(p,Math.max(w,d)*.69+4))continue
          layout.add(key)
          p.y=Math.min(t.pos.y-3.4,low-6.8)
          const h=j?23+random()**1.59*78:11+random()*24
          const type=j===1&&h>44?1:Math.floor(random()*4)
          const angle=Math.atan2(t.right.z,t.right.x)
          hotel(towns.at(p),p,w,d,h,type,angle)
        }
      }
    }
  }
  if(coast){
    const start=line.stations[0]
    waterfront(site,sea,(p,w,d,h,type)=>{
      const batch=towns.at(p)
      batch.block(p,w+5,.4,d+5,0xc3beaf)
      hotel(batch,p,w,d,h,type,0)
    },(p,h,kind)=>tree(p,h,kind,east,site.random()*Math.PI))
    const poster=place(start,19.5,4.5,-26)
    const billboard=draw.at(poster)
    billboard.block(poster,13.03,3.62,.35,0x222732,south)
    placard(billboard,poster.clone().addScaledVector(east,-.19),new V(0,0,6.4),new V(0,1.65,0),plaques[14])
  }
  const mat=new T.MeshLambertMaterial({map:atlas,vertexColors:true,side:T.DoubleSide})
  draw.add(group,mat,true)
  if(urban){
    const building=new T.MeshStandardMaterial({map:texture(facadesURL),vertexColors:true,roughness:.81,side:T.DoubleSide})
    building.onBeforeCompile=s=>{
      s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
        vec3 facade=texture2D(map,vMapUv).rgb;
        if(vMapUv.y>.993&&vMapUv.x<.021)facade=vec3(1.);
        diffuseColor.rgb*=facade;
        float glazed=smoothstep(.006,.084,facade.b-facade.r);
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(.84,.247,glazed);
      `)
    }
    towns.add(group,building,true)
  }
  const foliage=new T.MeshBasicMaterial({map:grove,alphaTest:.41,vertexColors:true,side:T.DoubleSide})
  leaves.add(group,foliage,true)
  if(canopy.tables.size)canopy.add(group,new T.MeshBasicMaterial({
    map:texture(canopyURL),alphaTest:.385,vertexColors:true,side:T.DoubleSide,
  }),true)
  return site.finish()
}
