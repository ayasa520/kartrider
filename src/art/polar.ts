import * as T from 'three'
import {Faces,V,up,type V3} from './batch'
import {texture,clamp,mix} from './mesh'
import {Site,lift,level,sideAt,column,oval,offset} from './site'
import {crag,tyreWear,water} from './landscape'
import {type Station} from './route'
import {groundAt,bank} from './borders'
import {iceStructure} from './ice-structure'
import {visibleSupport} from './surfaces'

// Ice-tunnel rings are separate masonry blocks, including a snow cornice
// over both portals. All cross sections are in the local horizontal frame.
function iceVault(site:Site,from:number,to:number,w:number,h:number){
  const icy=site.surface('igloo'),snow=site.surface('snow'),blue=site.surface('glacier')
  const count=Math.ceil((to-from)/4.4)
  const samples=Array.from({length:count+1},(_,i)=>site.line.at(mix(from,to,i/count)))
  const n=24
  function pt(s:Station,i:number,grow:number,d=0){
    const a=mix(-1.84,1.84,i/n)
    return s.pos.clone().addScaledVector(level(s.right),(w+grow)*Math.sin(a))
      .addScaledVector(up,1.38+(h+grow)*Math.cos(a))
      .addScaledVector(level(s.fwd),d)
  }
  for(let j=0;j<=count;j++){
    const s=samples[j],q=samples[j+1],batch=site.detail.at(s.pos)
    for(let i=0;i<n;i++){
      if(j<count){
        icy.quad(pt(s,i,0),pt(s,i+1,0),pt(q,i+1,0),pt(q,i,0),0xa7dbf9,
         {l:j*.54,b:i*.28,r:(j+1)*.54,t:(i+1)*.28},.76,.94)
        const outside=i<5||i>=n-5?blue:snow
        outside.quad(pt(s,i,3.6),pt(s,i+1,3.6),pt(q,i+1,3.6),pt(q,i,3.6),0xfffaff,
          {l:j*.67,b:i*.29,r:(j+1)*.67,t:(i+1)*.29},.96)
      }
      if(j===0||j===count){
        const protrude=j===0?-.64:.64
        const p=(k:number,v:number,r=0)=>pt(s,k,v,protrude*r)
        blue.quad(p(i,0),p(i+1,0),p(i+1,3.65),p(i,3.65),0x91d6ff,{l:i*.34,r:i*.34+.34,b:.1,t:.95})
        icy.quad(p(i+.017,-.08,1),p(i+.981,-.08,1),p(i+.981,2.86,1),p(i+.017,2.86,1),0xccefff,
          {l:i*.14,b:0,r:(i+1)*.14,t:.56})
        for(const y of [-.08,2.86])snow.quad(p(i,y,1),p(i+1,y,1),p(i+1,y),p(i,y),0xe5feff,{l:0,r:.3,b:.1,t:.32})
        if(i<4||i>=n-4)continue
        const peak=3.75+.35*Math.sin(i*1.35)
        const next=3.75+.35*Math.sin((i+1)*1.35)
        snow.quad(p(i,2.69,1.56),p(i+1,2.69,1.56),p(i+1,next,.22),p(i,peak,.22),0xfaffff,{l:.24,r:.7,b:.36,t:.8})
        const head=p(i+.46,2.63,1.32)
        const depth=1+site.random()*2.6
        column(batch,lift(head,-depth),depth,.03,.225,0xa9e4fb,6)
      }
      if(j%4===1){
        const a=pt(s,i,-.09),b=pt(s,i+1,-.09)
        batch.bar(a,b,.22,i>6&&i<17?0xdff8ff:0x86cee8,.54)
      }
    }
  }
}

function penguin(b:Faces,p:V3,h:number,axis:V3){
  const right=level(axis),front=new V().crossVectors(right,up)
  const at=(x:number,y:number,z:number)=>p.clone().addScaledVector(right,h*x).addScaledVector(up,h*y).addScaledVector(front,h*z)
  const egg=(x:number,y:number,z:number,a:number,c:number,d:number,tint:number,tilt=0)=>
    oval(b,at(x,y,z),a*h,c*h,d*h,tint,right,10,7,tilt*h)
  egg(0,.477,0,.232,.449,.214,0x131c2c,-.025)
  egg(0,.416,.082,.2,.379,.172,0xf5f6ed,-.016)
  egg(0,.86,.026,.157,.159,.167,0x112234)
  egg(0,.716,.129,.134,.111,.084,0xffd877)
  for(const side of [-1,1]){
    egg(side*.109,.048,.085,.1,.05,.143,0x263341)
    egg(side*.211,.51,-.058,.068,.226,.073,0x151e2a,.112)
    egg(side*.108,.895,.131,.015,.016,.016,0xfdf4d9)
    egg(side*.148,.801,.012,.023,.067,.064,0xffbd36)
  }
  b.bar(at(0,.851,.145),at(0,.832,.302),h*.051,0xcc7729,h*.055)
}
function igloo(site:Site,pos:V3,r:number){
  const mat=site.surface('igloo'),snow=site.surface('snow')
  const n=24
  function pt(x:number,y:number){
    const t=y*.5*Math.PI,axis=x*Math.PI*2/n
    return offset(pos,Math.cos(t)*Math.cos(axis)*r,Math.sin(t)*r*.88,Math.cos(t)*Math.sin(axis)*r)
  }
  for(let i=0;i<n;i++)for(let j=0;j<9;j++){
    const from=j/9,to=(j+1)/9
    const tile=j>=6?snow:mat
    tile.quad(pt(i,from),pt(i+1,from),pt(i+1,to),pt(i,to),0xdff7ff,{l:i*.29,r:(i+1)*.29,b:j*.24,t:j*.24+.24})
  }
}

function balloon(site:Site,pos:V3,r:number,index:number){
  const group=new T.Group(),b=new Faces()
  const colors=index%3===0?[0xda3620,0xffaa23,0xffd95a]:index%3===1?[0x106bc6,0x19bed2,0xf4e2b7]:[0x982454,0xe83e33,0xf4c531]
  const steps=56,levels=18
  const ring=(i:number,j:number)=>{
    const a=2*Math.PI*i/steps,t=(j/levels)*Math.PI
    const y=-1.31*Math.cos(t)
    const w=r*(Math.sin(t)*(.624+.346*j/levels)+.142*(1-j/levels))*(i%4===0?.969:1)
    return new V(Math.cos(a)*w,y*r,Math.sin(a)*w)
  }
  for(let j=0;j<levels;j++)for(let i=0;i<steps;i++){
    const k=Math.floor(i/4)
    const a=j+(k%2?1:-1)
    const band=a===6||a===7||a===12||a===13
    const color=j===0||j===17?0x744033:band?colors[2]:colors[k%2]
    b.quad(ring(i,j),ring(i+1,j),ring(i+1,j+1),ring(i,j+1),color,undefined,.82,.97)
  }
  for(let i=0;i<4;i++){
    const top=ring(i*14,0),foot=lift(top,-r*.34)
    b.bar(top,foot,.063,0x392622)
  }
  b.block(new V(0,-1.64*r,0),.24*r,.174*r,.24*r,0x694529)
  b.block(new V(0,-1.55*r,0),.254*r,.035*r,.254*r,0xd58c40)
  b.block(new V(0,-1.39*r,0),.085*r,.17*r,.085*r,0xffc441)
  const mesh=b.mesh(new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}))
  group.add(mesh)
  group.position.copy(pos)
  site.parent.add(group)
  site.actions.push(time=>{
    group.position.y=pos.y+Math.sin(index+time*.41)*1.2
    group.rotation.y=index*1.78+time*.037
    group.position.x=pos.x+Math.sin(time*.12+index)*3.74
  })
}

function speedStripes(site:Site,locations:number[]){
  const b=new Faces()
  for(const m of locations){
    const s=site.line.at(m)
    const radius=clamp(Math.min(s.left,s.rightWidth)*.57,2.55,8.9)
    for(let j=-3;j<4;j++){
      const pts=[-1,-.5,0,.5,1].map(x=>[-.98,0,.98].map(z=>{
        const t=site.line.at(m+j*2.24+z)
        const p=groundAt(site.line,t,x*radius)
        return p&&lift(p,.026)
      }))
      for(let i=0;i<4;i++)for(let k=0;k<2;k++){
        const a=pts[i][k],c=pts[i+1][k],d=pts[i+1][k+1],e=pts[i][k+1]
        if(!a||!c||!d||!e||Math.abs(a.y-d.y)>1.61||Math.abs(a.y-e.y)>1.21)continue
        const v=(k+2*j)*.208,u=i*.25
        b.quad(a,c,d,e,0xffffff,{l:u,r:u+.25,b:v,t:v+.208})
      }
    }
  }
  if(!b.index.length)return
  const map=texture(512,256,c=>{
    c.fillStyle='#d24321'
    c.fillRect(0,0,512,256)
    for(const k of [-1,0,1]){
      const y=k*256
      c.beginPath()
      c.moveTo(0,y+149);c.lineTo(256,y+21);c.lineTo(512,y+149)
      c.strokeStyle='#fff3be';c.lineWidth=102;c.stroke()
      c.strokeStyle='#ffb823';c.lineWidth=84;c.stroke()
    }
  })
  const mat=new T.MeshBasicMaterial({map,vertexColors:true,toneMapped:false,side:T.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2})
  site.parent.add(b.mesh(mat))
}

export function polarScene(site:Site){
  const {line,id,random:rand}=site
  const penguins=id==='ice_I03',slide=id==='ice_R04'
  const sea=site.low-4.2
  water(site,sea,true)
  const clear=iceStructure(site)
  if(penguins){
    iceVault(site,310,389,20.8,14.8)
    iceVault(site,938,1013,21.8,16)
  }else if(slide){
    iceVault(site,196,279,17.5,13.8)
    iceVault(site,2430,2578,18.9,15)
    speedStripes(site,[1037,1252,1737,1813,1970,2134,2383])
  }else{
    speedStripes(site,[733,819,974,1050,1158,1291,1371])
  }
  const num=slide?11:penguins?0:4
  for(let i=0;i<num;i++){
    const s=line.at((i+.26)*line.length/num)
    const p=sideAt(s,i%2?-1:1,43+rand()*44,27+rand()*19)
    p.y=Math.max(p.y,site.high+16)
    balloon(site,p,6+rand()*4.8,i)
  }
  for(let m=0;m<line.length;m+=10+rand()*14){
    const s=line.at(m)
    if(!s.supported)continue
    for(const sign of [-1,1]){
      const r=6+rand()*12
      const p=sideAt(s,sign,r+rand()*8+1)
      if(!line.clear(p,r*.98)||!clear(p,r*1.12))continue
      const ledge=penguins?rand()<.35:rand()<.22
      const h=ledge?1.54+rand()*2:rand()<.55?8+rand()*24:3+rand()*4
      const top=p.y+h
      p.y=sea-4
      crag(site,p,r,top-p.y,'glacier','snow',ledge?.97:.57+rand()*.29)
      if(ledge&&penguins&&rand()<.72){
        const b=site.detail.at(p)
        const axis=level(s.fwd).multiplyScalar(-sign)
        const center=p.clone().setY(top-.12)
        for(let i=-1;i<=1;i++)penguin(b,center.clone().addScaledVector(axis,i*2.6),2.18+rand()*.98,axis.clone().applyAxisAngle(up,i*.26-sign*.45))
      }else if(ledge&&penguins){
        igloo(site,p.clone().setY(top-.72),r*.56)
      }
      if(rand()<.47){
        const distant=sideAt(s,sign,r+55+rand()*47)
        distant.y=sea-9
        if(line.clear(distant,24)&&clear(distant,39))crag(site,distant,26+rand()*11,top-distant.y+12+rand()*18,'glacier','snow',.49)
      }
    }
  }
  const visible=penguins?undefined:visibleSupport(line)
  if(visible)for(let m=17;m<line.length;m+=16){
    const s=line.at(m)
    if(!s.supported||Math.abs(s.fwd.y)>.6)continue
    for(const sign of [-1,1]){
      const p=bank(line,s,sign)
      if(!p||!visible(p,.15))continue
      const b=site.detail.at(p)
      const tint=sign>0?0x1461c7:0xff4916
      b.bar(lift(p,-.45),lift(p,2.67),.11,tint)
      b.bar(lift(p,1.7),lift(p,1.93),.122,0xeffeff)
      const dir=level(s.right).multiplyScalar(sign*1.23)
      b.quad(lift(p,2.64),lift(p,2.51).add(dir),lift(p,1.96).add(dir),lift(p,2.04),tint)
    }
  }
  tyreWear(site,true)
}
