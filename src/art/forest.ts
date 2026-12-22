import {up,type V3} from './batch'
import {place,type Station} from './route'
import {Site,level,lift,sideAt,block,column} from './site'
import {crag,shrubs,tyreWear,wornLine} from './landscape'
import {mix} from './mesh'

function timberTunnel(site:Site,start:number,end:number,r:number){
  const bark=site.surface('bark'),cut=site.surface('endgrain'),inner=site.surface('wood')
  const iron=0x392c23
  const n=28,steps=Math.ceil((end-start)/8)
  const wave=Array.from({length:n+1},()=>site.random()*.98)
  const ring=(s:Station,index:number,outer:boolean,shift=0,thick=0)=>{
    const angle=(index/n-.5)*3.96
    const d=r+thick+(outer?2.8+wave[index]:.17*Math.sin(index*9))
    const axis=level(s.right)
    return s.pos.clone().addScaledVector(axis,d*Math.sin(angle))
      .addScaledVector(up,d*.88*Math.cos(angle)+2.26)
      .addScaledVector(level(s.fwd),shift)
  }
  const stations=Array.from({length:steps+1},(_,j)=>site.line.at(mix(start,end,j/steps)))
  for(const [j,s] of stations.entries()){
    const trim=site.detail.at(s.pos)
    for(let i=0;i<n;i++){
      const a=ring(s,i,false),b=ring(s,i+1,false),c=ring(s,i,true),d=ring(s,i+1,true)
      if(j===0||j===steps){
        cut.quad(a,b,d,c,0xffead1,{l:i*.43,r:(i+1)*.43,b:.2,t:.88},.75,1)
        trim.bar(c,d,.14,0x6f4022)
        if(i%2===0)trim.bar(b,b.clone().lerp(d,.64),.061,0x503522)
        trim.bar(a,b,.31,iron)
      }
      if(j<steps){
        const next=stations[j+1]
        bark.quad(c,d,ring(next,i+1,true),ring(next,i,true),0xffead6,
          {l:i*.59,b:j*.66,r:i*.59+.59,t:j*.66+.66})
        inner.quad(a,b,ring(next,i+1,false),ring(next,i,false),0xb9855b,
          {l:i*.542,b:j*.58,r:i*.542+.542,t:j*.58+.58},.64,.78)
      }
      if(j%2===0){
        trim.bar(ring(s,i,false,0,-.09),ring(s,i+1,false,0,-.09),.19,iron,.42)
        trim.bar(ring(s,i,true,0,.05),ring(s,i+1,true,0,.05),.59,0x414041,.218)
      }
    }
    for(const sign of [-1,1]){
      const p=place(s,sign*(r-.62),2.2)
      trim.block(p,.65,1.92,.7,iron,s.right)
      trim.block(p.clone().addScaledVector(s.right,-sign*.36),.22,1.5,.59,0xffd153,s.right)
      trim.block(p.clone().addScaledVector(s.fwd,-.37),.51,1.29,.1,0xffd657,s.right)
      column(trim,lift(p,-3),3.33,.27,.21,0x392b1b,7)
    }
    if(j%2===0){
      const p=ring(s,n/2,false,0,-.4)
      trim.block(p,2.29,.23,.66,0x242428,s.right)
      trim.block(lift(p,-.15),2.08,.15,.48,0xffebb2,s.right)
    }
  }
}

// Sawn stacks sit in clearings, including their ends and iron bindings.
function timberStack(site:Site,position:V3,s:Station){
  const fwd=level(s.fwd),right=level(s.right),b=site.detail.at(position)
  const bark=site.surface('bark'),cut=site.surface('endgrain')
  const radius=.58+site.random()*.4
  const foot=lift(position,-2.7)
  block(site.surface('cliff'),foot,radius*7.3,5.3,9.3,right,0xaca298)
  for(let j=0;j<3;j++)for(let l=0;l<3-j;l++){
    const center=lift(position,radius*(j*1.74+1)-.15).addScaledVector(right,radius*2*(l-1+j*.5))
    const len=4.62+site.random()*.67
    const pt=(i:number,t:number,rad=radius)=>center.clone().addScaledVector(fwd,t)
      .addScaledVector(right,Math.cos(i*.6283185)*rad).addScaledVector(up,Math.sin(i*.6283185)*rad)
    for(let i=0;i<10;i++){
      bark.quad(pt(i,-len),pt(i+1,-len),pt(i+1,len),pt(i,len),0xffeddc,{l:i/10,b:0,r:(i+1)/10,t:1.84})
      for(const d of [-len,len]){
        const index=cut.xyz.length/3
        for(const ang of [i,i+1,-1]){
          const q=ang<0?pt(0,d,0):pt(ang,d)
          cut.point(q,0xffe2c7,ang<0?.5:.5+.48*Math.cos(ang*.62832),ang<0?.5:.5+.48*Math.sin(ang*.62832))
        }
        cut.index.push(index,index+1,index+2)
      }
    }
  }
  for(const dir of [-1,1]){
    const end=foot.clone().addScaledVector(fwd,dir*3)
    for(const side of [-1,1]){
      const p=end.clone().addScaledVector(right,side*radius*3.1)
      b.bar(p,lift(p,2.7+radius*2.76),.225,0x312f2a)
      b.bar(lift(p,2.7+radius*2.51),lift(end,2.7+radius*5.49),.085,0x3c423f,.18)
    }
  }
}
function footbridge(site:Site,m:number){
  const s=site.line.at(m)
  if(!s.supported)return
  const axis=level(s.right)
  const b=site.detail.at(s.pos)
  const span=Math.max(s.left,s.rightWidth)+3.85
  const pt=(x:number,h:number,z=0)=>s.pos.clone().addScaledVector(axis,x).addScaledVector(up,h).addScaledVector(level(s.fwd),z)
  const wood=site.surface('wood')
  block(wood,pt(0,9.7),span*2+8,.73,4.6,axis)
  for(const z of [-2.19,2.19]){
    b.bar(pt(-span-4,11.68,z),pt(span+4,11.68,z),.16,0x5b4433)
    b.bar(pt(-span-4,10.86,z),pt(span+4,10.86,z),.11,0x96664a)
    for(let x=-span-4;x<=span+4;x+=1.6)b.bar(pt(x,9.82,z),pt(x,11.73,z),.125,0x4a362c)
    for(const dir of [-1,1]){
      const x=dir*span
      b.bar(pt(x,-12,z),pt(x,10,z),.76,0x664a30)
      b.bar(pt(x,4.1,z),pt(x-dir*5.15,9.68,z),.56,0x5d3925)
      b.bar(pt(x,9.11,z),pt(-x,9.11,z),.56,0x503421)
    }
  }
  for(const side of [-1,1]){
    const p=pt((span+7)*side,-6.8)
    crag(site,p,8.5,17.6,'cliff','grass',.89,1.34)
  }
}
export function forestScene(site:Site){
  const {random:rand,line,id}=site
  const barrel=id==='forest_I01',valley=id==='forest_I03'
  if(barrel){
    timberTunnel(site,851,924,16.8)
    timberTunnel(site,966,1110,13.24)
    footbridge(site,285)
  }else if(valley){
    footbridge(site,219);footbridge(site,1514)
  }else{
    for(const m of [127,694,2750,3762])footbridge(site,m)
  }
  const open=(m:number)=>!barrel||m<810||m>1150
  for(let m=24;m<line.length;m+=10+rand()*8){
    const s=line.at(m)
    if(!s.supported||!open(m))continue
    for(const sign of [-1,1]){
      const inside=s.curvature*sign>.074
      const sideWall=valley?(sign===1||Math.sin(m*.016)>.21):inside||Math.cos(m*.018+sign*1.6)>.44
      const r=sideWall?8+rand()*7:2+rand()*5
      const p=sideAt(s,sign,r+1.4+rand()*2)
      if(!line.clear(p,r*.96))continue
      const h=sideWall?(valley?22:12)+rand()*8:1.2+rand()*2.64
      crag(site,lift(p,-8.7),r,h+8.7,'cliff','grass',sideWall?.84:.41)
      if(sideWall&&rand()<.55){
        const rear=sideAt(s,sign,r*2+14,-9)
        if(line.clear(rear,13))crag(site,rear,14,15+h,'cliff','grass',.47)
      }
    }
  }
  for(let m=43;m<line.length;m+=barrel?61:147){
    const s=line.at(m)
    if(!s.supported||!open(m))continue
    const sign=rand()<.5?-1:1
    const p=sideAt(s,sign,6.17)
    if(line.clear(p,3.12))timberStack(site,p,s)
  }
  shrubs(site,false)
  tyreWear(site)
  if(valley)wornLine(site,s=>Math.sin(s.m*.028)*1.5,4.7,0xab7b52,.33)
}
