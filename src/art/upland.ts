import * as T from 'three'
import {Districts,V,up,type V3,type Faces} from './batch'
import {Site,lift,level,sideAt,column} from './site'
import {type RoadLine,width} from './route'
import {clamp,smooth} from './mesh'
import {texture} from './materials'
import {placard} from './verge'
import {crag} from './landscape'
import firs from '../../assets/art/canopy.webp'
import brush from '../../assets/art/undergrowth.webp'
import pine from '../../assets/art/grove.webp'

function pennant(b:Faces,p:V3,axis:V3,flip:number,phase:number){
  b.bar(lift(p,-.39),lift(p,4.55),.046,0xa9a89d)
  const local=(i:number,x:number)=>{
    const f=i/16
    const bow=.87*Math.sqrt(Math.max(0,1-((f-.8)/.2)**2))
    const w=f<.795?.07+.79*smooth(f*1.165):.36+.487*bow
    return lift(p,1.07+3.51*f).addScaledVector(axis,flip*(.12+x*w+.088*Math.cos(f*6+phase)))
      .addScaledVector(new V().crossVectors(up,axis),Math.sin(f*9+phase+x)*.115)
  }
  for(let i=0;i<16;i++){
    const hue=i===3||i===4||i===7||i===9||i===15?0x211a1c:0xce242a
    b.quad(local(i,0),local(i,1),local(i+1,1),local(i+1,0),hue)
    b.bar(local(i,1),local(i+1,1),.032,0x29282a)
  }
  b.bar(lift(p,4.5),local(16,1),.05,0x192326)
}
function lamps(b:Faces,p:V3,axis:V3){
  const at=(x:number,y:number)=>lift(p,y).addScaledVector(axis,x)
  column(b,at(0,-.17),1.2,.154,.098,0x656561)
  b.bar(at(0,.84),at(0,6.43),.087,0x626461)
  for(let k=0;k<6;k++){
    const sample=(t:number)=>at(1.47-1.47*Math.cos(t*Math.PI/12),6.43+1.47*Math.sin(t*Math.PI/12))
    b.bar(sample(k),sample(k+1),.082,0x626461)
  }
  b.block(at(1.63,7.9),.76,.119,.281,0x51565a,axis)
  b.block(at(1.67,7.815),.63,.064,.24,0xffedbf,axis)
}
function cable(b:Faces,a:V3,c:V3){
  let last=a
  for(let j=1;j<=7;j++){
    const t=j/7
    const q=a.clone().lerp(c,t)
    q.y-=2.1*t*(1-t)
    b.bar(last,q,.034,0x201d1a)
    last=q
  }
}
// An optional rural treatment of the same physical road. All verge props
// use the verified wall foot, and vegetation is kept outside every deck.
export function upland(group:T.Group,line:RoadLine){
  const site=new Site(group,line),rand=site.random
  site.ground('turf',4.7,12)
  site.foundations('slate',0xa7a99f,19)
  const forest=[new Districts(),new Districts()],bushes=new Districts()
  const grass=site.surface('turf'),rock=site.surface('slate'),dirt=site.surface('scree')
  const trees=(p:V3,h:number,choice:number)=>{
    const atlas=rand()<.6?0:1
    const b=forest[atlas].at(p),x=choice%2,y=choice>>1
    const rect={l:x*.5+.003,b:y?.003:.511,r:x*.5+.497,t:y?.499:.999}
    const tint=h>14?0x9bafa3:choice===1?0xffbe52:0xb5bcb3
    const scale=choice===3?.59:.73
    const angle=rand()*Math.PI
    for(let j=0;j<2;j++){
      const dir=new V(1,0,0).applyAxisAngle(up,angle+j*Math.PI*.5)
      placard(b,lift(p,h*.435),dir.multiplyScalar(h*scale),new V(0,h*.5,0),rect,tint)
    }
    if(h>6)site.architecture.at(p).bar(lift(p,-8),lift(p,h*.48),.179,0x443825)
  }
  const hedge=(p:V3,h:number,t:number)=>{
    const axis=new V(Math.sin(t),0,Math.cos(t))
    const type=rand()<.66?1:0
    const rect={l:type*.5+.004,b:.512,r:type*.5+.495,t:.998}
    const tint=rand()<.52?0xfeb52f:0xc49d4d
    for(let j=0;j<2;j++){
      placard(bushes.at(p),lift(p,h*.36),axis.clone().applyAxisAngle(up,j*1.53).multiplyScalar(h*.712),
        new V(0,h*.5,0),rect,j===1?tint:0xac9538)
    }
  }
  const nextFlag=[8,8],nextLight=[91,33],nextPole=[0,27]
  let previous:V3[]=[]
  for(const edge of line.borders){
    const {a,b,out,station:s,sign,length,main}=edge
    if(!main||length<.83)continue
    const i=sign===1?1:0
    const p=a.clone().lerp(b,.5)
    const m=s.m,g=site.detail.at(p)
    const fwd=level(s.fwd)
    const axis=level(out)
    if(m>=nextLight[i]&&Math.sin(m*.0085+i)<.47){
      lamps(g,p,axis.clone().negate())
      nextLight[i]=m+69
    }
    const unit=(m+82*i)%283
    if(m>=nextFlag[i]&&unit>92&&unit<171){
      pennant(g,p,axis.clone().multiplyScalar(.74).addScaledVector(fwd,-.67),1,rand()*5)
      nextFlag[i]=m+11.6
    }
    if(sign===1&&m>nextPole[i]){
      const foot=p.clone().addScaledVector(axis,.21)
      const point=(x:number,y:number)=>lift(foot,y).addScaledVector(axis,x)
      g.bar(point(0,-.43),point(0,8.5),.158,0x50432f)
      g.bar(point(-1,8.08),point(1,8.08),.126,0x342d25)
      const connections=[]
      for(const [k,d] of [-.78,0,.78].entries()){
        const joint=point(d,8.31)
        g.bar(point(d,8.05),joint,.09,0x444345)
        if(previous[k]&&previous[k].distanceTo(joint)<59)cable(g,previous[k],joint)
        connections.push(joint)
      }
      previous=connections;nextPole[i]=m+42+rand()*8
    }
    if(rand()<.46){
      const position=p.clone().addScaledVector(axis,1.65)
      if(line.clear(position,.38))hedge(lift(position,-.56),.86+rand()*1.68,rand()*3.14)
    }
  }

  for(const sign of [-1,1]){
    const section=(m:number)=>{
      const s=line.at(m)
      const liftFactor=.52+.26*Math.cos(m*.017+sign*1.64)+sign*.22
      const height=clamp(liftFactor,.02,1)
      const base=sideAt(s,sign,.21,-.24)
      const points=[base]
      for(const [k,d] of [2.1,5.3,11.2,22.3,42].entries()){
        const p=sideAt(s,sign,d)
        const rough=rand()-.5
        const h=([-1.12,-2.1,-2.7,-4.4,-10][k]+[1.55,4.1,8.85,17.65,22][k]*height)+rough*d*.13
        const safe=line.clear(p,Math.min(12,d*.48))
        p.y=safe?base.y+h:Math.min(site.low-4,base.y-4)
        points.push(p)
      }
      return {s,height,points}
    }
    let last=section(0)
    for(let m=4;m<line.length;m+=4){
      const here=section(m)
      const {s,height,points}=here
      if(s.supported&&last.s.supported&&Math.abs(width(last.s,sign)-width(s,sign))<4){
        for(let i=0;i<5;i++){
          const a=last.points[i],b=points[i],c=points[i+1],d=last.points[i+1]
          if(d.distanceTo(c)>17||a.distanceTo(b)>15)continue
          const steep=c.y-b.y>(i===1?1.46:3.8)
          const material=i===0?dirt:steep?rock:grass
          const u=m/6

          material.quad(a,b,c,d,0xebebdb,{l:u-.667,r:u,b:0,t:b.distanceTo(c)/6},i===0?.57:.91,.96)
          if(i===0&&Math.abs(c.y-d.y)<1.95&&line.clear(c,.37)&&rand()<.84){
            const q=d.clone().lerp(c,rand())
            hedge(lift(q,-.18),.61+rand()*2.39,rand()*3)
          }
          if((i===2||i===3)&&Math.abs(d.y-c.y)<4&&Math.abs(c.y-s.pos.y)<17&&line.clear(c,3)&&rand()<height*.96){
            trees(lift(c,-1.05),8+rand()**1.47*18,rand()<.87?3:0)
          }
        }
      }
      if(s.supported&&rand()<.38){
        const pos=sideAt(s,sign,7+rand()*10)
        if(line.clear(pos,3.8)){
          const r=rand()*3+2.6
          if(rand()<.37)crag(site,lift(pos,-12),r,12.7+height*rand()*6,'slate','turf',.56,1.44)
          else trees(lift(pos,-2.81),6.3+rand()*6.2,rand()<.4?1:3)
        }
      }
      last=here
    }
  }
  for(const [i,image] of [firs,pine,brush].entries()){
    const material=new T.MeshBasicMaterial({map:texture(image),alphaTest:i===2?.49:.362,vertexColors:true,side:T.DoubleSide})
    const buckets=i===2?bushes:forest[i]
    buckets.add(group,material,true)
  }
  return site.finish()
}
