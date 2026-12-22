import {type V3,up} from './batch'
import {type Site,lift,tile,column,level,block} from './site'
import {iceDeck} from './ice-deck'

// Close the lower side of each piece without dropping a vertical ice wall
// through a second lane. The top is drawn once, by the usual wet road pass.
export function iceStructure(site:Site){
  const deck=iceDeck(site.line)
  const stone=site.surface('igloo')
  const steel=0x355366,edge=0xe7f8ff,blue=0x0b6a9e,safety=0xf69827
  for(const surface of [deck.span,deck.jumps]){
    const upper=surface===deck.span
    const depth=upper?1.16:1.82
    for(const face of surface.faces){
      const i=stone.xyz.length/3
      for(const p of face)stone.point(lift(p,-depth),0x5e829e,p.x/7,p.z/7)
      stone.index.push(i,i+2,i+1)
    }
    for(const e of surface.edges.values()){
      if(e.faces.length!==1)continue
      const {a,b,center}=e
      const batch=site.detail.at(center)
      tile(stone,lift(a,-depth),lift(b,-depth),b,a,0xadd4ec,4.4,.54)
      batch.bar(lift(a,-depth+.08),lift(b,-depth+.08),.22,steel,.216)
      batch.bar(lift(a,-.32),lift(b,-.32),.135,blue,.29)
      const span=a.distanceTo(b)
      const cap=upper?(e===deck.stations[0]||e===deck.stations.at(-1)):Math.abs(a.x-b.x)>8
      if(cap){
        const count=Math.ceil(span/.48)
        for(let j=0;j<count;j++){
          const x=a.clone().lerp(b,j/count),y=a.clone().lerp(b,(j+1)/count)
          batch.bar(lift(x,-.41),lift(y,-.41),.18,j%2?steel:safety,.57)
        }
        continue
      }
      const n=Math.ceil(span/3.66)
      if(upper){
        for(const y of [.31,.86])batch.bar(lift(a,y),lift(b,y),.15,y>.5?edge:blue,.16)
        for(let i=0;i<=n;i++){
          const p=a.clone().lerp(b,i/n)
          batch.bar(lift(p,-.58),lift(p,.93),.17,steel)
          batch.bar(lift(p,.63),lift(p,.85),.184,i%3?safety:edge)
        }
      }else{
        batch.bar(lift(a,-.056),lift(b,-.056),.22,safety,.15)
      }
    }
  }
  for(const {center,cross,pier,stayed} of deck.piers){
    const b=site.detail.at(center)
    const bottom=pier.clone().setY(site.low-9)
    const span=pier.distanceTo(center),long=span>20
    const cap=lift(pier,-1.4)
    const beam=(v:V3)=>lift(v,-1.47)
    const end=(side:number)=>center.clone().addScaledVector(cross,side*4.36)
    column(b,bottom,cap.y-bottom.y,1.32,.87,0x8bafbc,12)
    block(stone,lift(bottom,3.2),3.52,7.8,3.52,cross,0xb9dae7)
    b.block(cap,2.16,1.07,2.11,steel,cross)
    b.bar(beam(end(-1)),beam(end(1)),1.55,steel,.91)
    if(span===0)continue
    if(stayed){
      const side=Math.sign(pier.clone().sub(center).dot(cross))
      const tip=end(side),height=11.9+span*.24
      column(b,cap,height,.83,.52,0x476e80,10)
      b.block(lift(cap,height),1.24,.8,1.24,safety,cross)
      b.bar(beam(tip),lift(tip,.74),.37,steel)
      b.bar(lift(cap,height-.52),lift(tip,.69),.21,steel)
      b.bar(lift(cap,height*.67),lift(tip,-.38),.145,steel)
      continue
    }
    const direction=level(center.clone().sub(pier))
    const truss=(d:number,y:number)=>cap.clone().addScaledVector(direction,d).addScaledVector(up,y)
    const sections=Math.ceil(span/3.5)
    for(const y of [.06,-1.34])b.bar(truss(0,y),truss(span,y),.88,steel,.36)
    for(let j=0;j<sections;j++){
      const p=truss(span*j/sections,j%2?.11:-1.35)
      const q=truss(span*(j+1)/sections,j%2?-1.35:.11)
      b.bar(p,q,.53,0x79a5bd,.33)
    }
    b.bar(truss(0,-4.2),truss(Math.min(5.2,span*.47),-1.35),.82,steel,.78)
    if(long){
      const height=span*.49
      column(b,cap,height,.845,.499,0x517891,10)
      const peak=truss(0,height)
      b.block(peak,1.15,.79,1.15,safety,cross)
      for(const d of [.42,.61,.79])b.bar(peak,truss(span*d,.09),.109,0xcbdeeb)
    }
  }
  return deck.clear
}
