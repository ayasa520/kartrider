import {tombLayout} from './borders'
import {V,up,type V3} from './batch'
import {Site,block,column,level,lift,offset,sideAt,tile} from './site'
import {crag,shrubs,tyreWear,water} from './landscape'
import {mix} from './mesh'
import {place,width,type Station} from './route'

const gold=0xf4bd53,bronze=0x79411f,lapis=0x143352
function pyramid(site:Site,p:V3,w:number,h:number){
  const wall=site.surface('sandstone')
  const sparkle=site.surface('lotus')
  const point=(i:number,y:number,ledge:number)=>{
    const a=(i+.5)*Math.PI/2
    const radius=(w*(1-y)+ledge)*1.4142
    return offset(p,radius*Math.cos(a),h*y,radius*Math.sin(a))
  }
  const steps=32
  for(let j=0;j<steps;j++)for(let i=0;i<4;i++){
    const y0=j/steps,y1=(j+1)/steps
    const b=j>steps-3?sparkle:wall
    const uv={l:0,b:h*y0/7.3,r:2*w*(1-y0)/7.3,t:h*y1/7.3}
    const a=point(i,y0,0),d=point(i+1,y0,0),c=point(i+1,y1,.5),e=point(i,y1,.5)
    b.quad(a,d,c,e,j===steps-1?gold:0xfff0d3,uv,.81,1)
    b.quad(e,c,point(i+1,y1,0),point(i,y1,0),0xf9ce91,uv)
  }
}
function obelisk(site:Site,p:V3,size:number,axis:V3){
  const b=site.detail.at(p)
  const stone=site.surface('sandstone')
  const ornament=site.surface('lotus')
  const z=new V().crossVectors(axis,up)
  const pt=(i:number,t:number,r:number)=>p.clone().addScaledVector(up,size*t)
    .addScaledVector(axis,Math.sin(Math.PI*.5*i+.7854)*r*size)
    .addScaledVector(z,Math.cos(Math.PI*.5*i+.7854)*r*size)
  block(stone,lift(p,-2),size*.35,6.4,size*.35,axis,0xe6c58b,5.5)
  for(let i=0;i<4;i++){
    ornament.quad(pt(i,0,.142),pt(i+1,0,.142),pt(i+1,.91,.071),pt(i,.91,.071),
      0xf8da9c,{l:.27,b:0,r:.72,t:3})
    b.quad(pt(i,.91,.071),pt(i+1,.91,.071),pt(i+1,1,0),pt(i,1,0),gold)
  }
  for(const i of [.18,.82,.9]){
    const d=size*(.221-.106*i)
    b.block(lift(p,i*size),d,size*.023,d,i===.82?lapis:bronze,axis)
    b.block(lift(p,(i+.012)*size),d*1.03,size*.007,d*1.03,gold,axis)
  }
}
function arch(site:Site,station:Station,grand=false){
  const b=site.detail.at(station.pos)
  const axis=level(station.right),dir=level(station.fwd)
  const half=grand?13:Math.max(station.left,station.rightWidth)+1.52
  const y=grand?10.28:11.82
  const p=(x:number,h:number,z=0)=>station.pos.clone().addScaledVector(axis,x).addScaledVector(up,h).addScaledVector(dir,z)
  const wall=site.surface('sandstone'),carved=site.surface('lotus'),inlay=site.surface('lapis')
  for(const sign of [-1,1]){
    const x=sign*(half+1.5)
    block(wall,p(x,2.4),3.2,16.4,3.5,axis)
    block(carved,p(x,y*.49),3.37,7.22,3.64,axis,0xeaba7f,3.86)
    if(grand){
      block(wall,p(x+sign*7.16,3.81),11.4,24,8,axis)
      block(carved,p(x+sign*7.16,6.9,-4.03),11.4,9,.18,axis,0xffebb9,6.4)
      block(inlay,p(x+sign*7.16,14.29),11.7,1.37,8.37,axis,0xffefda,2.8)
      obelisk(site,p(x+sign*6.3,0,-8),18.3,axis)
    }
    for(const t of [1.4,y-1.6,y-.86])b.block(p(x,t),3.62,.32,3.72,gold,axis)
    b.block(p(x,y-1.25),3.52,.44,3.7,lapis,axis)
    b.block(p(x,y-.31),4.16,.83,3.91,bronze,axis)
  }
  block(wall,p(0,y+1),half*2+6.7,2.22,3.71,axis)
  block(carved,p(0,y+1.2,-1.89),half*2+6.89,1.68,.22,axis,0xffe1b2,5.35)
  block(inlay,p(0,y+2.74),half*2+7.66,1.72,4.85,axis,0xffefc1,4)
  b.block(p(0,y+2.01),half*2+7.8,.16,4.96,gold,axis)
  b.block(p(0,y+3.6),half*2+8.15,.41,5.31,0xe8b360,axis)
}
function tomb(site:Site){
  const {line}=site
  const carved=site.surface('lotus'),inlay=site.surface('lapis'),stone=site.surface('sandstone')
  const {start,end,count,every}=tombLayout
  function section(m:number){
    const s=line.at(m)
    const p=(x:number,h:number)=>s.pos.clone().addScaledVector(level(s.right),x).addScaledVector(up,h)
    return {s,p}
  }
  for(let i=0;i<count;i++){
    const m=mix(start,end,i/count),n=mix(start,end,(i+1)/count)
    const {s,p}=section(m),{p:q}=section(n)
    const b=site.detail.at(s.pos)
    const u=m/5,v=n/5
    const h=10.75
    for(const side of [-1,1]){
      const w=12.68*side
      const wall=(x:number,y0:number,y1:number,surface=stone,tone=0xdca568,scale=1)=>{
        const left=w-x*side
        surface.quad(p(left,y0),q(left,y0),q(left,y1),p(left,y1),tone,{l:u,r:v,t:scale,b:0},.65,.91)
      }
      wall(0,-2.2,11.56,stone,0xe9b06b,1.9)
      wall(.05,2.16,6.58,carved,0xffd388)
      wall(.092,7.21,8.86,inlay,0xffdeb1,.42)
      for(const y of [1.28,2.14,6.68,7.11,8.89,9.62]){
        b.bar(p(w-side*.12,y),q(w-side*.12,y),.18,y<2?bronze:gold,.3)
      }
      if(i%every===0){
        const pos=p(w-side*.27,-.76)
        column(b,pos,11.32,1.04,.85,0xb26a2a,12)
        for(const [y,r,tint] of [[1.21,1.22,bronze],[2,1.12,gold],[8.3,1.14,lapis],[9,1.25,gold],[9.55,1.51,0xb98545]]){
          column(b,lift(pos,y),.46,r,r+.08,tint,12)
        }
        const panel=p(w-side*.56,2.49)
        for(const y of [2.64,6.4])b.block(p(w-side*1.21,y),.45,.35,.65,gold,s.right)
        b.block(panel,1.72,1.34,1.78,bronze,s.right)
        b.block(p(w-side*1.45,2.5),.25,.94,.73,0xffde79,s.right)
      }
      tile(stone,p(w,h),q(w,h),q(side*5,h),p(side*5,h),0xb08251,5.25)
    }
    // A coffered ceiling with an inset lapis band.
    inlay.quad(p(-5,h),p(5,h),q(5,h),q(-5,h),0x975e3e,{l:0,b:m/6,r:1.6,t:n/6})
    if(i%4===0){
      block(carved,p(0,h-.44),25.8,.97,1.71,level(s.right),0xffdaa3,4.7)
      b.bar(p(-11.8,h-.99),p(11.8,h-.99),.11,gold,.25)
      b.block(p(0,h-1.14),3.6,.29,.69,0xffe9a4,s.right)
    }
  }
  arch(site,line.at(start),true)
  arch(site,line.at(end),true)
}
function footpath(site:Site,start:number,end:number){
  const line=site.line
  for(let m=start;m<end;m+=4.8){
    const a=line.at(m),b=line.at(m+4.8)
    if(!a.supported||!b.supported)continue
    const beam=site.detail.at(a.pos)
    for(const side of [-1,1]){
      const aw=width(a,side),bw=width(b,side)
      if(Math.abs(aw-bw)>1.86)continue
      const l=place(a,(aw+.3)*side),r=place(b,(bw+.3)*side)
      for(const v of [l,r]){
        beam.bar(lift(v,-6.7),lift(v,1.92),.39,0x533724)
        beam.bar(lift(v,1.53),lift(v,1.76),.42,0xd7aa70)
      }
      for(const h of [.66,1.37])beam.bar(lift(l,h),lift(r,h),.26,0x8e5e38)
    }
  }
}
export function desertScene(site:Site){
  const {line,random:rand,low}=site
  const oasis=site.id==='desert_I03'
  if(oasis){
    water(site,low-1.32)
    for(const d of [91,650,872,1340,1552]){
      const s=line.at(d)
      if(d===91||d===872||d===1552)arch(site,s)
      else for(const sign of [-1,1])obelisk(site,sideAt(s,sign,4.8),14.3,level(s.right))
    }
    for(const [a,b] of [[415,802],[1160,1423]])footpath(site,a,b)
    for(const [x,z,r,h] of [[715,-397,92,67],[909,-83,100,108],[553,-813,108,120]])pyramid(site,new V(x,low-3,z),r,h)
  }else{
    tomb(site)
    for(const [x,z,r,h] of [[142,-749,103,121],[362,-678,71,92],[562,-1120,117,142],[119,-220,111,100],[686,-633,132,129]]){
      pyramid(site,new V(x,low-5,z),r,h)
    }
    for(const m of [36,244,501,692,1610,1813,2120]){
      const s=line.at(m)
      for(const sign of [-1,1]){
        const p=sideAt(s,sign,5)
        if(line.clear(p,2.67))obelisk(site,p,15.88,level(s.right))
      }
    }
    arch(site,line.at(799))
    footpath(site,858,913)
  }
  for(let m=0;m<line.length;m+=19+rand()*14){
    const s=line.at(m)
    if(!s.supported||!oasis&&m>830&&m<1580)continue
    for(const sign of [-1,1]){
      if(oasis&&sign<0&&rand()>.24)continue
      const r=10+rand()*19
      const p=sideAt(s,sign,r+1.8+rand()*29)
      if(!line.clear(p,r+2))continue
      const high=(Math.cos(m*.019+sign*2)+1)*9.5
      const k=rand()<.61?'bluff':'dune'
      p.y=low-7
      crag(site,p,r,(k==='bluff'?high:high*.4)+11+rand()*9.3,k,k==='bluff'?'dune':undefined,k==='bluff'?.68:.12)
    }
  }
  shrubs(site,true)
  tyreWear(site)
}
