import * as T from 'three'
import {type RoadLine,type Station,width,place} from './route'
import {Districts,Faces,type V3,V,up,type Rect} from './batch'
import {atlas,plaques} from './atlas'
import {rng} from './mesh'
import {chevrons} from './borders'
import {landingMat} from './surfaces'

const steel=0x849196, metal=0xbcc3c5, frame=0x323a41, ink=0x18222f
export function placard(b:Faces,center:V3,x:V3,y:V3,tile:Rect,color=0xffffff){
  b.quad(center.clone().sub(x).sub(y),center.clone().add(x).sub(y),center.clone().add(x).add(y),center.clone().sub(x).add(y),color,tile)
}
function streetLamp(b:Faces,t:Station,s:number,foot:V3){
  const p=(d:number,h:number,z=0)=>foot.clone().addScaledVector(t.right,s*(.17-d)).addScaledVector(up,h).addScaledVector(t.fwd,z)
  const height=8.9
  b.block(p(0,1.09),.45,1.69,.49,frame)
  b.bar(p(0,1.37),p(0,height),.146,steel)
  b.bar(p(0,height-.08),p(.65,height+.63),.14,steel)
  b.bar(p(.61,height+.6),p(3.05,height+1),.115,metal)
  b.bar(p(2.72,height+.952),p(4.05,height+1.079),.214,frame,.43)
  b.bar(p(2.89,height+.836),p(4.01,height+.951),.052,0xfff5cf,.37)
}
function gantry(batch:Faces,t:Station,finish:boolean,turn:number){
  const ahead=(x:number,h:number,d:number)=>place(t,x,h,d)
  const left=-t.left-.77,right=t.rightWidth+.77,len=right-left
  const h=finish?7.65:7.9
  const center=(right+left)*.5
  const p=(x:number,y:number,z=0)=>ahead(x,h+y,z)
  for(const x of [left,right]){
    batch.block(ahead(x,1.18,0),1.22,2.38,1.45,frame,t.right)
    for(const z of [-.36,.36])batch.bar(ahead(x,.5,z),p(x,1.12,z),finish?.38:.29,finish?ink:steel)
    if(finish){
      batch.block(ahead(x,3.96,0),1,h-.92,1.06,ink,t.right)
      for(let j=0;j<3;j++){
        const mid=ahead(x,3.4+j*1.07,-.555)
        placard(batch,mid,new V().copy(up).multiplyScalar(.49),t.right.clone().multiplyScalar(.48),plaques[14-j])
      }
    }
  }
  for(const z of [-.35,.35])for(const y of [-.83,.93])batch.bar(p(left,y,z),p(right,y,z),.162,metal)
  const n=Math.ceil(len/1.7)
  for(let j=0;j<=n;j++){
    const u=left+j*len/n
    batch.bar(p(u,-.83,.33),p(u,.95,.33),.089,steel)
    if(j<n)batch.bar(p(u,-.82,.32),p(u+len/n,.97,.32),.11,steel)
  }
  if(finish){
    batch.block(p(center,0,0),len+1.4,2.25,1.22,ink,t.right)
    for(const s of [-1,1]){
      const face=t.right.clone().multiplyScalar(s)
      placard(batch,p(center,0,-.629*s),face.clone().multiplyScalar(len*.2),new V(0,1.056,0),plaques[7])
      for(const k of [-1,1])placard(batch,p(center+len*.35*k,0,-.63*s),face.clone().multiplyScalar(len*.148),new V(0,1.06,0),plaques[4])
    }
    batch.bar(p(left,-1.08,-.659),p(right,-1.08,-.659),.12,0xff2054)
    for(let j=-2;j<=2;j++){
      batch.block(p(j*.68,-1.59,-.08),.62,.92,.5,frame,t.right)
      batch.block(p(j*.68,-1.65,-.345),.296,.27,.043,0x63ffb4,t.right)
    }
  }else{
    const size=Math.min(4.13,len*.185)
    for(const s of [-1,1]){
      const x=center+size*s*1.1
      batch.block(p(x,0,-.403),size*2+.105,2.32,.15,frame,t.right)
      placard(batch,p(x,0,-.487),t.right.clone().multiplyScalar(size),new V(0,1.11,0),plaques[turn>.075?8:turn<-.075?9:11])
      for(const j of [-1,1])batch.bar(p(x+size*.676*j,1.26,-.3),p(x+size*.676*j,1.26,-.93),.095,steel,.28)
    }
  }
}
export function roadside(group:T.Group,line:RoadLine,uplands=false){
  const urban=!uplands&&line.track.id.startsWith('village')
  const woods=line.track.id.startsWith('forest')
  const track=line.track.id
  const stadium=track==='china_I04'
  const racing=track==='village_R08'
  const coast=!uplands&&track==='village_R01'
  const canal=track==='village_I04'
  const ss=line.stations,random=rng(847)
  const details=new Districts(),infrastructure=new Districts()
  const low=Math.min(...ss.map(t=>t.pos.y))
  let nextGate=168,nextPillar=18
  const lamps=[0,0],flags=[6,6]
  const build=(t:Station)=>details.at(t.pos)
  gantry(build(ss[0]),line.at(4.9),true,0)
  for(const [i,span] of line.borders.entries()){
    if(!span.main)continue
    const {a,b,sign,station:s,out}=span
    if(stadium&&landingMat(a)&&landingMat(b))continue
    const m=s.m
    const batch=build(s)
    const rail=(offset:number,h1:number,h2:number,color:number,material?:Rect)=>{
      const at=(v:V3,x:number,y:number)=>v.clone().addScaledVector(out,x).addScaledVector(up,y)
      const arr=[at(a,offset,h1),at(b,offset,h1),at(b,offset,h2),at(a,offset,h2)]
      if(sign>0)batch.quad(arr[1],arr[0],arr[3],arr[2],color,material,.8)
      else batch.quad(arr[0],arr[1],arr[2],arr[3],color,material,.82)
    }
    const side=sign===1?1:0
    const foot=a.clone().lerp(b,.5)
    const p=(x:number,h:number,z=0)=>foot.clone().addScaledVector(out,x).addScaledVector(up,h).addScaledVector(s.fwd,z)
    if(woods){
      for(const v of [a,b])batch.bar(v.clone().addScaledVector(out,.13),v.clone().addScaledVector(out,.13).addScaledVector(up,1.34),.179,0x58402c)
      for(const h of [.56,1.11]){
        batch.bar(a.clone().addScaledVector(up,h),b.clone().addScaledVector(up,h),.177,0x875732,.13)
        rail(-.073,h+.026,h+.069,0xbd8652)
      }
    }
    if(urban||stadium){
      const hue=canal?0xf2f0e2:metal
      rail(-.016,.976,1.046,frame)
      for(const y of [1.21,1.5]){
        const u=.15
        const q=(pos:V3,d:number,lift:number)=>pos.clone().addScaledVector(out,d).addScaledVector(up,lift)
        rail(u,y,y+.067,hue)
        batch.quad(q(a,u,y+.067),q(b,u,y+.067),q(b,.26,y+.067),q(a,.26,y+.067),0xe0e1df)
      }
      for(const v of [a,b]){
        const t=v.clone().addScaledVector(out,.193)
        batch.bar(t.clone().addScaledVector(up,.97),t.addScaledVector(up,1.57),.092,canal?0xf6f2e0:frame)
      }
      if(canal){
        for(let j=1;j<Math.ceil(span.length/.42);j++){
          const foot=a.clone().lerp(b,j/Math.ceil(span.length/.42)).addScaledVector(out,.21)
          batch.bar(foot.clone().addScaledVector(up,1),foot.addScaledVector(up,1.53),.053,hue)
        }
      }
      if(i%3===0)rail(-.024,.963,1.029,sign>0?0xfac12f:0xf2f5ff)
      if(m<165||m>line.length-86||racing||stadium){
        if(span.length>1.9)rail(-.031,.16,.969,0xffffff,plaques[[4,5,3,14][Math.floor(m/11)%4]])
      }else if((i+17)%61<3)rail(-.031,.192,.98,0xffffff,plaques[13])
    }
    if(urban&&m>=lamps[side]){
      streetLamp(batch,s,sign,foot)
      lamps[side]=m+(canal?29:46)
    }
    if(m>=flags[side]&&(m<146||line.length-m<90)&&(urban||stadium)){
      flags[side]=m+11
      batch.bar(p(.16,.27),p(.16,5.99),.069,ink)
      const z=-sign*.78
      const r=p(.16,1.95,z*.09)
      const u=p(.22,1.91,z*1.62)
      const v=p(.22,5.84,z*1.62)
      const w=p(.16,5.99,z*.09)
      batch.quad(u,v,w,r,0xffffff,plaques[(i%4===0)?14:sign>0?4:5])
    }
  }
  for(const {s,horizontal,normal,plaque,foot} of chevrons(line)){
    const batch=build(s),center=foot.clone().addScaledVector(up,uplands?1.78:2.34)
    const dx=uplands?1.28:woods?1.83:2.19,dy=uplands?.367:woods?.488:.584
    batch.box(center,horizontal.clone().multiplyScalar(dx+.06),new V(0,dy+.065,0),normal.clone().multiplyScalar(.089),woods?0x6c3e1f:frame)
    placard(batch,center.clone().addScaledVector(normal,.098),horizontal.clone().multiplyScalar(dx),new V(0,dy,0),plaques[plaque])
    batch.bar(foot.clone().addScaledVector(up,-.36),center,woods?.225:.13,woods?0x654328:metal)
  }
  // Bridge decks need continuous supports. Split them at deliberate gaps,
  // sharp width changes, and landing ramps. No extruded plate above a track.
  for(let i=0;i<ss.length;i++){
    const a=ss[i],b=ss[(i+1)%ss.length],m=a.m
    const len=a.pos.distanceTo(b.pos)
    if(len<.15||len>9||Math.abs(a.pos.y-b.pos.y)>2.9)continue
    if(m>=nextGate&&m<line.length-84&&urban&&!canal&&!racing&&Math.abs(a.curvature)<.08&&Math.min(a.left,a.rightWidth)>6){
      gantry(build(a),a,false,line.at(m+72).curvature)
      nextGate=m+385+random()*221
    }
    if(!urban)continue
    const h=line.world.rayQuery(place(a,0,.48),new V(0,-1.22,0),false)
    if(!h)continue
    const base=infrastructure.at(a.pos)
    const high=a.pos.y>low+3.5
    const pillar=m>=nextPillar
    if(pillar)nextPillar=m+48
    if(Math.abs(a.left-b.left)>4||Math.abs(a.rightWidth-b.rightWidth)>4)continue
    const tint=0x929a9c
    for(const sign of [-1,1]){
      const x=width(a,sign),y=width(b,sign)
      const p=(d:number,h:number,z=0)=>place(a,(x+d)*sign,h,z)
      const q=(d:number,h:number,z=0)=>place(b,(y+d)*sign,h,z)
      const offset=.37
      base.quad(p(offset,-2.38),q(offset,-2.38),q(offset,-.09),p(offset,-.09),tint,undefined,.38,.95)
      base.quad(p(offset,-.49),q(offset,-.49),q(offset,-.06),p(offset,-.06),0xcccbc1)
      if(high&&pillar){
        const pivot=p(-x*.52,-3.19)
        const depth=coast?pivot.y-low+5:48
        if(!line.world.rayQuery(pivot,new V(0,-depth,0),false)){
          if(coast){
            const foot=pivot.clone().setY(pivot.y-depth)
            base.bar(foot,pivot,2.55,0xbab7ae,3.2)
            base.block(foot.addScaledVector(up,.7),5.6,1.5,6.5,0x8c9394,a.right)
          }else base.block(p(-x*.52,-23.6),1.75,43,2.1,0xbab7ae,a.right)
          base.block(p(-x*.52,-3.19),Math.max(x*.82,4),2.64,2.66,0xabaaa8,a.right)
        }
      }
    }
    base.quad(place(a,-a.left-.33,-2.33),place(b,-b.left-.33,-2.33),place(b,b.rightWidth+.33,-2.33),
      place(a,a.rightWidth+.33,-2.33),0x3b414a)
  }
  const mat=new T.MeshLambertMaterial({map:atlas,vertexColors:true,side:T.DoubleSide})
  details.add(group,mat,true)
  infrastructure.add(group,mat)
}
