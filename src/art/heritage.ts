import * as T from 'three'
import {Faces,V,up,east,south,type V3} from './batch'
import {Site,lift,level,offset,sideAt,column,oval,tile,block} from './site'
import {mix} from './mesh'
import {width} from './route'
import {crag,tyreWear} from './landscape'

const vermilion=0xa93625,rosewood=0x542622,bronze=0x7c4a26,brass=0xd49b4c,
  stone=0xbba582,black=0x243237,teal=0x226261
const locator=(pos:V3,axis:V3)=>{
  const side=level(axis)
  const front=new V().crossVectors(side,up)
  return (x:number,y:number,z:number)=>pos.clone().addScaledVector(side,x).addScaledVector(up,y).addScaledVector(front,z)
}

// Hipped roof. The hip and eave meet at lifted corners, with a separate
// glazed ridge, underside, carved fascia and shadow line under the tiles.
function roof(site:Site,base:V3,axis:V3,width:number,depth:number,height:number){
  const b=site.architecture.at(base),tiles=site.surface('tiles')
  const w=width*.5,d=depth*.5
  const at=locator(base,axis)
  const ridge=Math.max(.24,w-d*.9)
  for(let face=0;face<4;face++){
    const long=face%2===0
    const s=face<2?1:-1
    const half=long?w:d
    const count=long?14:6
    const pt=(i:number,j:number,extra=0)=>{
      const t=i/count*2-1,r=j*.25
      const y=height*(r**1.6+.287*(1-r)*Math.abs(t)**4)+extra
      return long?at(s*t*mix(w,ridge,r),y,s*d*(1-r)):at(s*mix(w,ridge,r),y,-s*d*t*(1-r))
    }
    for(let i=0;i<count;i++){
      const l=i*2*half/count/3.13,r=(i+1)*2*half/count/3.13
      b.quad(pt(i,0,-.57),pt(i+1,0,-.57),pt(i+1,0),pt(i,0),rosewood)
      b.bar(pt(i,0,-.14),pt(i+1,0,-.14),.106,brass)
      b.quad(pt(i,0,-.55),pt(i+1,0,-.55),pt(i+1,4,-.44),pt(i,4,-.44),rosewood,undefined,.5,.88)
      for(let j=0;j<4;j++){
        tiles.quad(pt(i,j),pt(i+1,j),pt(i+1,j+1),pt(i,j+1),0xaebbc1,
          {l,r,b:j*d*.25/3.8,t:(j+1)*d*.25/3.8},.76+j*.06,1)
        if(i===0)b.bar(pt(0,j,.11),pt(0,j+1,.11),.32,black)
      }
    }
    b.bar(pt(0,0),pt(0,0,.87),.27,brass)
  }
  b.bar(at(-ridge-.82,height+.25,0),at(ridge+.82,height+.25,0),.46,black,.64)
  b.bar(at(-ridge-.78,height+.49,0),at(ridge+.78,height+.49,0),.14,brass,.61)
}

function lantern(b:Faces,top:V3,scale:number){
  const p=(h:number)=>lift(top,-h*scale)
  b.bar(top,p(.76),.066*scale,bronze)
  oval(b,p(1.58),.747*scale,.91*scale,.747*scale,0xdd281a,east,12,9)
  for(const y of [.82,2.49])column(b,p(y),.143*scale,.37*scale,.37*scale,brass,10)
  b.bar(p(2.32),p(3.12),.143*scale,0xd32a1e)
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4
    const q=(r:number,y:number)=>offset(p(y),Math.cos(a)*r*scale,0,Math.sin(a)*r*scale)
    b.bar(q(.35,.81),q(.765,1.54),.034*scale,brass)
    b.bar(q(.765,1.54),q(.35,2.4),.034*scale,brass)
  }
}
function brackets(b:Faces,p:V3,axis:V3,scale:number){
  const pt=locator(p,axis)
  for(let i=0;i<4;i++){
    const a=.4+.43*i
    b.block(pt(0,(i-3)*.39*scale,0),scale*a*1.86,.36*scale,scale*.78,i%2?teal:brass,axis)
    b.block(pt(0,(i-3)*.39*scale+.13,0),scale*.78,.37*scale,scale*a*1.96,i%2?rosewood:teal,axis)
  }
}

function gate(site:Site,m:number){
  const s=site.line.at(m),axis=level(s.right)
  const b=site.detail.at(s.pos)
  const x0=-s.left-2.34,x1=s.rightWidth+2.34
  const mid=(x0+x1)*.5,len=x1-x0
  const pos=locator(s.pos,axis)
  const height=10.8
  const base=site.surface('stone')
  for(const x of [x0,x1]){
    const a=x===x0?-1:1
    for(const z of [-2.36,2.36]){
      block(base,pos(x,-3,z),3.58,9.5,3.53,axis,0xbdb197,3.14)
      column(b,pos(x,1.5,z),height-2.15,1.11,.87,vermilion,16)
      for(const y of [1.54,2.21,7.58,8.32])column(b,pos(x,y,z),.31,1.19,1.12,y>2?brass:stone,16)
      brackets(b,pos(x,height-.39,z),axis,1.22)
    }
    for(let i=0;i<2;i++)lantern(b,pos(x-a*(3.65+2.55*i),height-1.86,3.32),1.12)
    const q=pos(x+5.13*a,0,0)
    block(base,lift(q,-3.5),7.6,19.8,8.28,axis,0xc1ab87,4.63)
    b.block(lift(q,6.18),8.23,.47,9.06,rosewood,axis)
    roof(site,lift(q,7.48),axis,12.56,11.17,3.55)
  }
  b.block(pos(mid,height-.92,0),len+4.36,1.53,6.11,vermilion,axis)
  for(const h of [-1.68,-1.41,-.64,-.24])b.block(pos(mid,height+h,0),len+4.69,.16,6.39,brass,axis)
  for(let i=-4;i<=4;i++){
    const x=mid+i*len*.09
    b.block(pos(x,height-.95,3.17),.53,.99,.33,teal,axis)
  }
  b.block(pos(mid,height-.89,3.29),7.62,2.79,.55,rosewood,axis)
  b.block(pos(mid,height-.89,3.58),7.19,2.48,.11,brass,axis)
  b.block(pos(mid,height-.89,3.67),6.94,2.22,.11,teal,axis)
  for(const j of [-1,0,1]){
    const p=pos(mid+1.98*j,height-.86,3.8)
    const at=(a:number,d:number)=>p.clone().addScaledVector(axis,Math.cos(a)*d).addScaledVector(up,Math.sin(a)*d)
    for(let i=0;i<8;i++)b.bar(at(i*Math.PI/4,.78),at((i+1)*Math.PI/4,.78),.091,brass)
    for(let i=0;i<4;i++)b.bar(at(i*Math.PI/2,.48),at((i+1)*Math.PI/2,.48),.124,brass)
  }
  roof(site,pos(mid,height+.58,0),axis,len+8.03,11.85,4.42)
}

function pagoda(site:Site,p:V3,w:number,levels:number){
  const plinth=site.surface('stone'),b=site.architecture.at(p),axis=east
  block(plinth,lift(p,-9),w*.9,23,w*.9,axis,0xbeb090)
  const h=levels===1?7:5.52
  for(let i=0;i<levels;i++){
    const wide=w*(1-.48*i/levels)
    const a=lift(p,2.14+i*h),top=lift(a,h)
    b.block(lift(a,h*.47),wide*.57,h,wide*.57,rosewood)
    b.block(lift(a,.76),wide*.79,.41,wide*.79,stone)
    b.block(lift(top,-.34),wide*.71,.84,wide*.71,teal)
    for(const dir of [east,south,east.clone().negate(),south.clone().negate()]){
      const place=locator(a,dir)
      for(let j=-2;j<=2;j++)b.block(place(j*wide*.142,h*.5,wide*.306),.53,h,.53,vermilion,dir)
      b.block(place(0,h*.56,wide*.292),wide*.54,h*.49,.31,0x242128,dir)
      b.block(place(0,1.79,wide*.365),wide*.75,.16,.28,vermilion,dir)
      for(const x of [-1,1])b.block(place(x*.366*wide,1.38,wide*.365),.31,1.6,.31,brass)
    }
    roof(site,lift(top,.35),axis,wide+1.41,wide*.93,i===levels-1?4.23:2.4)
  }
  if(levels>1)column(b,lift(p,levels*h+5.26),5.38,.7,.06,brass)
}

// Model one life-sized clay figure per armour variant. Nearby rows use
// individual greaves, pauldrons and hair knots. Repeated rows are instanced.
function warrior(detailed:boolean){
  const b=new Faces(),clay=0xac7451,fired=0x835137,ash=0x684734
  const p=(x:number,y:number,z:number)=>new V(x,y,z)
  const ball=(x:number,y:number,z:number,w:number,h:number,d:number,c=clay)=>
    oval(b,p(x,y,z),w,h,d,c,east,detailed?9:6,detailed?6:4)
  b.block(p(0,.055,0),.75,.11,.52,ash)
  for(const i of [-1,1]){
    const x=.183*i
    b.block(p(x,.16,.037*i+.063),.183,.136,.35,fired)
    b.bar(p(x,.2,.036*i),p(x,.77,0),.156,fired,.19)
    b.bar(p(i*.333,1.43,0),p(i*.396,1.12,.068),.208,fired,.224)
    b.bar(p(i*.396,1.15,.068),p(i*.216,1.09,.259),.146,clay,.166)
    b.block(p(i*.163,1.1,.27),.138,.144,.152,clay)
    if(detailed){
      column(b,p(x,.26,.038*i),.298,.083,.115,clay,7)
      ball(i*.324,1.426,0,.135,.121,.174,fired)
      ball(i*.135,1.75,.023,.033,.065,.042)
    }
  }
  column(b,p(0,.62,0),.45,.397,.27,fired,8,.393)
  b.block(p(0,1.253,0),.575,.51,.383,clay)
  b.block(p(0,1.029,0),.61,.083,.43,ash)
  b.block(p(0,1.491,0),.686,.083,.46,fired)
  column(b,p(0,1.48,0),.19,.135,.11,fired,7)
  ball(0,1.756,0,.154,.204,.162)
  ball(0,1.897,-.018,.17,.108,.173,ash)
  b.block(p(.044,2.031,-.065),.147,.11,.142,ash)
  if(detailed){
    for(let j=0;j<3;j++)for(let i=-2;i<=2;i++){
      const x=.11*i,y=1.145+j*.122
      b.block(p(x,y,.21),.104,.11,.054,(i+j)%2?0x946040:0x9d6948)
      b.block(p(x,y+.036,.241),.021,.018,.012,clay)
    }
    b.block(p(0,1.756,.161),.043,.081,.076,clay)
    b.block(p(0,1.66,.13),.12,.012,.033,fired)
    b.block(p(0,1.05,.224),.11,.108,.066,clay)
    for(const k of [-1,1])b.bar(p(k*.104,1.798,.134),p(k*.02,1.789,.16),.024,ash)
    b.bar(p(.194,.154,.346),p(.194,2.34,.346),.033,ash)
    column(b,p(.194,2.34,.346),.215,.049,.002,0x6c7056,5)
  }
  return b.mesh(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
}

function ranks(site:Site){
  const close:T.Matrix4[]=[],far:T.Matrix4[]=[]
  const {random}=site
  const earth=site.surface('loess'),blocks=site.surface('stone')
  for(const sign of [-1,1]){
    const axis=sign===1?-.98:.98
    for(let i=0;i<19;i++){
      const z=-731-i*13.1
      const s=site.line.nearest(1140,36,z)
      if(!s.supported||s.m<1980||s.m>2310)continue
      const y=s.pos.y-1.41
      for(let j=0;j<3;j++){
        const x=1140+sign*(15.6+11.45*j)
        const p=new V(x,y+j*.8,z)
        block(earth,lift(p,-7.95),11.52,15.9,13.32,east,0xd5b68c,8)
        block(earth,offset(p,sign*4.95,.42,0),2.05,1.16,13.42,east,0xffcca2,6)
        if(j===0)block(blocks,offset(p,-sign*5.16,.39,0),1.35,1.69,13.4,east,0xd4a373)
        const rows=j===0?2:1
        for(let k=0;k<rows;k++){
          const pos=offset(p,(random()-.5)*.65+sign*.86,-.045,rows===1?0:3.31*(k*2-1))
          const size=(j===0?2.23:2.55)*(.93+.105*random())
          const mat=new T.Matrix4().makeRotationY(axis+(random()-.5)*.29)
          mat.scale(new V(size,size,size))
          mat.setPosition(pos)
          ;(j===0&&i%2===0?close:far).push(mat)
        }
      }
    }
  }
  for(const batch of [close,far]){
    const model=warrior(batch===close)
    const mesh=new T.InstancedMesh(model.geometry,model.material,batch.length)
    for(const [i,matrix] of batch.entries()){
      mesh.setMatrixAt(i,matrix)
      mesh.setColorAt(i,new T.Color([0xf6dbc0,0xf4e4cb,0xffe9d9,0xdfdacc][i%4]))
    }
    mesh.instanceMatrix.needsUpdate=true
    mesh.receiveShadow=true
    site.parent.add(mesh)
  }
}

function excavation(site:Site){
  const clay=site.surface('loess'),stonework=site.surface('stone')
  const x0=1055,x1=1201,cx=(x0+x1)/2
  const north=-990,southEnd=-698
  const frame=0x373f42,rib=0x808580
  const N=21,arcs=18
  const glass=new Faces()
  for(let i=0;i<=N;i++){
    const z=mix(southEnd,north,i/N),next=mix(southEnd,north,(i+1)/N)
    const b=site.architecture.at(new V(cx,50,z))
    const pt=(j:number,z:number,r=0)=>{
      const a=j/arcs*Math.PI
      return new V(cx+((x1-x0)/2+r)*Math.cos(a),49+(18+r)*Math.sin(a),z)
    }
    for(let j=0;j<arcs;j++){
      const p=pt(j,z),q=pt(j+1,z)
      b.bar(p,q,1.01,frame,1.15)
      b.bar(pt(j,z,-2),pt(j+1,z,-2),.47,frame)
      b.bar(pt(j,z,j%2?-1.98:0),pt(j+1,z,j%2?0:-1.98),.23,rib)
      if(i===N){
        b.bar(pt(j,z,-1.8),new V(pt(j,z,-1.8).x,48,z),.32,rib)
      }else{
        const skylight=j>=2&&j<arcs-2&&j%3!==1
        if(skylight)glass.quad(p,q,pt(j+1,next),pt(j,next),0xc2e2ee,undefined,.88,.98)
        else b.quad(p,q,pt(j+1,next),pt(j,next),i%2?0x858b86:0x777d7e)
        b.bar(p,pt(j,next),.33,rib,.52)
        b.bar(pt(j+.5,z,-.11),pt(j+.5,next,-.11),.182,rib,.28)
        for(let k=1;k<3;k++){
          const v=mix(z,next,k/3)
          b.bar(pt(j,v,-.07),pt(j+1,v,-.07),.172,rib,.248)
        }
      }
    }
    for(const [x,sign] of [[x0,-1],[x1,1]]){
      const p=(d:number,y:number,z1=z)=>new V(x+sign*d,y,z1)
      b.bar(p(0,21),p(0,49.72),1.68,frame)
      if(i===N)continue
      tile(stonework,p(.31,20),p(.31,20,next),p(.31,42,next),p(.31,42),0xd2ae8a,10)
      tile(clay,p(.45,41.87),p(.45,41.87,next),p(.45,49.76,next),p(.45,49.76),0xdeb387,11)
      b.bar(p(-.92,41.8),p(-.92,41.8,next),.96,brass)
      b.bar(p(-.65,45.76),p(-.65,45.76,next),2.67,black,1.64)
      b.bar(p(-1.53,45.14),p(-1.53,45.14,next),.39,0xffcf79)
    }
  }
  for(const z of [north,southEnd]){
    const front=z===southEnd?1:-1,b=site.architecture.at(new V(cx,50,z))
    const columns=z===southEnd?[1055,1089,1118,1161,1201]:[1055,1103,1173,1201]
    for(let i=0;i<columns.length;i++){
      const x=columns[i]
      block(stonework,new V(x,35,z),3.9,28.8,3.2,east,0xbfa983,6)
      b.block(new V(x,47.5,z),5.2,2.36,4.4,bronze)
      if(i===0)continue
      const left=columns[i-1]
      const gate=left<1140&&x>1140
      if(!gate)block(clay,new V((x+left)/2,32.4,z),x-left,26,2.8,east,0xcba477,11)
    }
    b.block(new V(cx,48,z),x1-x0,3.89,2.61,frame)
    b.block(new V(cx,49.9,z),x1-x0+1.22,.44,2.81,brass)
    b.bar(new V(x0,46,z+front*1.51),new V(x1,46,z+front*1.51),.31,bronze)
  }
  const panes=glass.mesh(new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,transparent:true,opacity:.58}))
  site.parent.add(panes)
  ranks(site)
}

export function heritage(site:Site){
  const {line,random}=site
  site.ground('loess',6.6,9,0xffe0b8)
  site.foundations('loess',0xcca17e,26)
  for(const m of [88,604,1465,3340])gate(site,m)
  excavation(site)
  precinct(site)
  const towers:V3[]=[]
  for(let m=12;m<line.length;m+=59+random()*56){
    const s=line.at(m)
    if(!s.supported||m>1810&&m<2445)continue
    for(const sign of [-1,1]){
      const tower=random()<.32
      const w=tower?20+random()*9:16+random()*11
      const p=sideAt(s,sign,w*.93+random()*27)
      if(!line.clear(p,w*.76)||towers.some(a=>p.distanceTo(a)<36))continue
      if(p.x>1015&&p.x<1230&&p.z<-668&&p.z>-1040)continue
      towers.push(p)
      if(tower||random()<.45)pagoda(site,p,w,tower?3+Math.floor(random()*3):1)
      else crag(site,lift(p,-23),w*.68,36+random()*18,'cliff','grass')
    }
  }
  let last=0
  for(const s of line.stations){
    if(!s.supported||s.m<last||s.m>1900&&s.m<2500)continue
    last=s.m+19
    for(const sign of [-1,1]){
      if(width(s,sign)>32)continue
      const p=sideAt(s,sign,1.62)
      if(!line.clear(p,.82))continue
      const b=site.detail.at(p)
      const base=lift(p,-Math.max(9,p.y-site.low+8))
      b.bar(base,lift(p,5.56),.283,rosewood)
      b.bar(lift(p,5.38).addScaledVector(level(s.right),.62*sign),lift(p,5.38).addScaledVector(level(s.right),-1.76*sign),.234,vermilion)
      column(b,lift(p,5.54),.41,.21,.04,brass)
      lantern(b,lift(p,5.3).addScaledVector(level(s.right),-1.02*sign),.84)
    }
  }
  tyreWear(site)
}

// The two upper courtyards join the approach at the last crossing. Replace
// the slanted collision guide faces with supported flights of stone steps.
function precinct(site:Site){
  const paving=site.surface('stone'),base=site.surface('loess')
  for(const sign of [-1,1]){
    const pos=new V(773.15,31.68,-884.65),b=site.architecture.at(pos)
    const p=(x:number,y:number,z:number)=>offset(pos,x,y,sign*z)
    for(let i=0;i<38;i++){
      const h=(i+1)*.43
      block(paving,p(0,h-1.02,20.6+i*1.03),10.8,2.04,1.06,east,0xe2c997,3.2)
    }
    for(const a of [-1,1]){
      const left=(x:number,y:number,z:number)=>p((5.38+x)*a,y,z)
      tile(base,left(0,-11,20),left(0,-11,60),left(0,16.8,60),left(0,.44,20),0xb78059)
      b.bar(left(0,.38,19.97),left(0,16.83,60),.81,stone,1.1)
      for(let j=0;j<=8;j++){
        const q=left(0,.26+j*2.05,20+5*j)
        column(b,q,1.32,.235,.193,stone,8)
        if(j<8)b.bar(lift(q,1.22),left(0,3.53+j*2.05,25+5*j),.163,stone)
      }
    }
    block(base,p(0,2.56,75),37.6,27.5,31.65,east,0xf2b488,11)
    pagoda(site,p(0,16.27,75),24.4,1)
  }
}
