import * as T from 'three'
import {landingMat} from './surfaces'
import {Faces,V,up,east,south,type V3} from './batch'
import {Site,level,offset,lift,oval,column,block} from './site'
import {atlas,plaques} from './atlas'
import {texture} from './materials'
import {texture as paint,mix} from './mesh'
import {placard} from './verge'
import spectators from '../../assets/art/stands.webp'

interface SeatLine {foot:V3,out:V3}
const steel=0x778793,porcelain=0xe2e7e7,slate=0x222e40,orange=0xff5722
// Each section shares both end profiles with its neighbours. The crowd is
// laid on stepped decks with real stair aisles, not a vertical panorama.
function stands(site:Site,nodes:SeatLine[],tiers:number){
  const people=new Faces(),b=site.medium
  const steelwork=new Faces()
  const upper=4.8+9.6*tiers
  for(let i=0;i+1<nodes.length;i++){
    const a=nodes[i],c=nodes[i+1]
    const w=a.foot.distanceTo(c.foot)
    const p=(x:number,d:number,y:number)=>a.foot.clone().lerp(c.foot,x)
      .addScaledVector(a.out,d*(1-x)).addScaledVector(c.out,d*x).addScaledVector(up,y)
    const tierColor=i%5===2?0xf43e46:0x1f50a0
    const panel=(d:number,y:number,d1:number,y1:number,color:number,m=0,sign=0)=>{
      const sheet=sign?plaques[sign]:undefined
      b.quad(p(m,d,y),p(1-m,d,y),p(1-m,d1,y1),p(m,d1,y1),color,sheet,.74,.96)
    }
    panel(0,-7,0,3.4,0xc1c2bd)
    panel(-.4,2,-.4,3.22,0xffffff,.001,[5,4,14,3][i%4])
    panel(-.26,3.22,.61,3.65,porcelain)
    for(let j=0;j<tiers;j++){
      const y=3.61+j*9.6,d=j*12.3
      const start=i*.372+j*.291
      const repeats=w/34
      const warm=[0xffe2da,0xdde8ff,0xe1eaff,0xffe7d1][(i+j)%4]
      for(let k=0;k<4;k++){
        const t=k/4,t1=t+.25
        const r=d+12.3*t,r1=r+12.3*.25,h=y+t*7.6
        const bottom=h+.24,top=h+1.9
        panel(r,h-.18,r,bottom,0x415066)
        people.quad(p(.033,r,bottom),p(.967,r,bottom),p(.967,r1,top),p(.033,r1,top),warm,
          {l:start,r:start+repeats*(1+j*.11),b:t,t:t1},.84,1)
        for(const s of [0,.967]){
          b.quad(p(s,r,h-.2),p(s+.033,r,h-.2),p(s+.033,r1,top),p(s,r1,top),0xa4a39d)
        }
      }
      b.bar(p(0,d,y+.84),p(0,d+12.3,y+8.41),.096,porcelain)
      for(const a of [0,.5,1])b.bar(p(0,d+a*12.3,y-.22+7.6*a),p(0,d+a*12.3,y+.86+7.6*a),.075,porcelain)
      panel(d+12.3,y+7.55,d+12.3,y+10,slate)
      panel(d+11.78,y+7.85,d+11.78,y+9.38,tierColor)
      panel(d+11.66,y+9.23,d+11.66,y+9.5,porcelain)
      panel(d+11.65,y+7.61,d+11.65,y+7.85,j===0?0xff871b:0x37e3ee)
      if((j+i)%4<2)panel(d+11.55,y+7.97,d+11.55,y+9.18,0xffffff,.15,(i+j)%2?5:4)
      b.bar(p(.5,d+4.6,y+2.8),p(.5,d+7.26,y+4.63),w*.103,slate,.41)
    }
    const back=tiers*12.3
    panel(back+.05,upper-2,back+.05,upper+3,0x567187)
    panel(back,upper+2.64,back,upper+3.03,porcelain)
    // Swept canopy and a triangular open steel truss at each seam.
    const nose=tiers===3?-11:-4
    const crown=upper+6.95
    const roof=(x:number,t:number)=>p(x,mix(back+2,nose,t),upper+3.3+3.65*t+Math.sin(t*Math.PI)*1.65)
    for(let k=0;k<8;k++){
      const lo=k/8,hi=(k+1)/8
      const a=roof(0,lo),c=roof(0,hi)
      steelwork.quad(a,roof(1,lo),roof(1,hi),c,i%3===1?0x9caebe:0xe2ebf2,undefined,.54,.84)
      steelwork.bar(a,c,.33,porcelain)
      steelwork.bar(lift(a,-2.15),lift(c,-2.15),.22,steel)
      steelwork.bar(k%2?a:lift(a,-2.15),k%2?lift(c,-2.15):c,.16,steel)
    }
    steelwork.bar(p(0,nose,crown),p(1,nose,crown),.62,porcelain,1.12)
    steelwork.bar(p(0,nose,crown-1.88),p(1,nose,crown-1.88),.26,steel,.4)
    const rear=p(0,back+1,-5)
    steelwork.bar(rear,roof(0,0),1.36,steel)
    steelwork.bar(p(0,back+1,upper-4),lift(roof(0,.25),-1.8),.62,porcelain)
    for(let k=0;k<5;k++){
      const x=k/5
      steelwork.bar(p(x,nose,crown-1.82),p(x+.2,nose,crown-.12),.123,steel)
      steelwork.bar(p(x+.05,nose-.31,crown-.8),p(x+.17,nose-.31,crown-.8),.44,0xfffbe2,.39)
    }
  }
  const map=texture(spectators)
  map.wrapS=map.wrapT=T.RepeatWrapping
  site.parent.add(people.mesh(new T.MeshBasicMaterial({map,vertexColors:true,side:T.DoubleSide})))
  const roof=steelwork.mesh(new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}))
  roof.castShadow=true
  site.parent.add(roof)
}
function lights(site:Site,pos:V3,face:V3){
  const b=site.medium,axis=new V().crossVectors(up,level(face)).normalize()
  const pt=(x:number,y:number,d:number)=>pos.clone().addScaledVector(axis,x).addScaledVector(up,y).addScaledVector(level(face),d)
  column(b,lift(pos,-4),50,.99,.55,steel,10)
  b.block(pt(0,47,0),15,5.64,.82,slate,axis)
  for(let i=-6;i<7;i++)for(let j=-2;j<=2;j++)b.block(pt(i*1.12,47+j*1.07,.61),.89,.83,.42,0xfffbde,axis)
  for(const i of [-1,1])b.bar(pt(0,40,0),pt(6.5*i,45,0),.245,steel)
}
function stadiumBowl(site:Site){
  const nodes:SeatLine[]=[]
  const center=new V(403,20,-268)
  const r=97
  for(let corner=0;corner<4;corner++){
    const sx=corner<2?1:-1,sz=corner===0||corner===3?-1:1
    const origin=offset(center,135*sx,0,113*sz)
    const start=(corner-1)*Math.PI/2
    for(let j=0;j<=7;j++){
      const a=start+Math.PI/2*j/7
      const out=new V(Math.cos(a),0,Math.sin(a))
      nodes.push({foot:origin.clone().addScaledVector(out,r),out})
    }
    const {foot,out}=nodes.at(-1)!
    const dest=offset(foot,corner%2?-270*sx:0,0,corner%2?0:-226*sz)
    const count=corner%2?13:11
    for(let j=1;j<count;j++)nodes.push({foot:foot.clone().lerp(dest,j/count),out})
    const flood=origin.clone().addScaledVector(new V(sx,0,sz).normalize(),r-8)
    lights(site,flood,center.clone().sub(flood))
  }
  nodes.push(nodes[0])
  stands(site,nodes,3)
}

export function raceStands(site:Site){
  const nodes:SeatLine[]=[]
  const s=site.line.stations[0]
  const out=level(s.right).negate()
  for(let j=-8;j<10;j++){
    const foot=s.pos.clone().addScaledVector(level(s.fwd),j*20).addScaledVector(out,43)
    nodes.push({foot,out})
    if(j%7===0)lights(site,foot.clone().addScaledVector(out,-4),out.clone().negate())
  }
  stands(site,nodes,2)
}

export function stadium(site:Site){
  stadiumBowl(site)
  infield(site)
  jumbotron(site)
  takeoffs(site)
  jumpMat(site)
  slalom(site)
  airship(site)
}

function jumbotron(site:Site){
  const board=new Faces(),b=site.medium
  const map=paint(512,256,c=>{
    c.fillStyle='#111829';c.fillRect(0,0,512,256)
    c.fillStyle='#ea1356';c.fillRect(0,0,512,78)
    c.font='italic 900 48px Arial';c.fillStyle='#fff'
    c.fillText('SOLAR    /    LIVE',58,56)
    c.font='800 21px Arial';c.fillStyle='#92c4de'
    c.fillText('D R A G O N      A R E N A',115,235)
  })
  const ctx=map.image.getContext('2d')!
  let last=-1
  site.actions.push(time=>{
    const sec=Math.max(0,Math.floor(time))
    if(last===sec)return
    last=sec
    const str=(n:number)=>String(n).padStart(2,'0')
    ctx.fillStyle='#111829';ctx.fillRect(0,78,512,130)
    ctx.fillStyle='#ffce49';ctx.font='bold 122px monospace'
    ctx.textAlign='center'
    ctx.fillText(str(Math.floor(sec/60))+':'+str(sec%60),256,192)
    map.needsUpdate=true
  })
  for(const [p,axis] of [[new V(177,20,-284),south.clone().negate()],[new V(617,20,-285),south],
      [new V(425,20,-69),east.clone().negate()],[new V(341,20,-469),east]]){
    const out=new V().crossVectors(axis,up)
    const at=(x:number,d:number,h:number)=>p.clone().addScaledVector(axis,x).addScaledVector(out,d).addScaledVector(up,h)
    for(const x of [-8.6,8.6]){
      b.block(at(x,0,8.5),1.45,21,2.02,steel,axis)
      b.bar(at(x,0,3),at(-x,0,14),.31,slate)
    }
    b.block(at(0,0,18),31.1,15.93,1.38,slate,axis)
    placard(board,at(0,.713,18),axis.clone().multiplyScalar(15),new V(0,7.5,0),{l:0,r:1,b:0,t:1})
  }
  site.parent.add(board.mesh(new T.MeshBasicMaterial({map,side:T.DoubleSide,toneMapped:false})))
}

function airship(site:Site){
  const b=new Faces()
  oval(b,new V(),15.4,5.35,5.35,0xfff6e9,east,30,18)
  for(const sign of [-1,1]){
    oval(b,new V(10.63*sign,0,0),4.92,3.98,3.98,0xe1262c,east,20,12)
    const tip=sign*6.45
    b.quad(new V(-14,0,0),new V(-16.9,tip,0),new V(-13,tip,0),new V(-7,0,0),0xc22126)
    b.quad(new V(-14,0,0),new V(-16.9,0,tip),new V(-13,0,tip),new V(-7,0,0),0xdf302a)
    for(let i=-4;i<5;i++){
      const at=(x:number,y:number)=>new V(x,y,sign*5.395*Math.sqrt(1-(x/15.4)**2-(y/5.35)**2))
      const x=i*1.48,z=x+1.48
      b.quad(at(x,-.98),at(z,-.98),at(z,.74),at(x,.74),0xffffff,{...plaques[5],
        l:mix(plaques[5].l,plaques[5].r,(i+4)/9),r:mix(plaques[5].l,plaques[5].r,(i+5)/9)})
    }
  }
  b.block(new V(1,-5.33,0),6.8,1.59,1.9,0x2e4056)
  b.block(new V(1,-5.85,0),6.98,.53,2.04,0xfdf7ee)
  const ship=b.mesh(new T.MeshLambertMaterial({vertexColors:true,map:atlas,side:T.DoubleSide}))
  site.parent.add(ship)
  site.actions.push(time=>{
    const t=time*.054+.28
    ship.position.set(406-126*Math.sin(t),63+Math.sin(t*2)*3.5,-256-94*Math.cos(t))
    ship.rotation.y=Math.PI+.82*t
  })
}
function infield(site:Site){
  const grass=site.surface('grass'),clay=site.surface('loess')
  for(const [left,right,bottom,top] of [[262,548,-227,-134],[332,529,-350,-308],[239,268,-361,-202],[605,622,-355,-240]]){
    for(let x=left;x<right;x+=10){
      const x1=Math.min(x+10,right)
      const p=(u:number,v:number)=>new V(u,20.031,v)
      grass.quad(p(x,bottom),p(x1,bottom),p(x1,top),p(x,top),Math.round((x-left)/10)%2?0xabce92:0x9dc799,
        {l:x/7,r:x1/7,b:bottom/7,t:top/7})
    }
  }
  const b=site.medium
  // Athletic field lines and two goals. The surrounding lanes stay clear.
  const p=(x:number,z:number)=>new V(405+x,20.065,z-180.5)
  const mark=(a:V3,d:V3,w=.24)=>b.bar(a,d,w,0xfffced,.017)
  for(const s of [-1,1]){
    mark(p(96*s,-40),p(96*s,40))
    mark(p(-96,40*s),p(96,40*s))
    mark(p(s*73,-22),p(s*73,22))
    for(const k of [-1,1])mark(p(73*s,22*k),p(96*s,22*k))
    for(const k of [-1,1])b.bar(p(96*s,9*k),lift(p(96*s,9*k),5.7),.24,porcelain)
    b.bar(lift(p(96*s,-9),5.7),lift(p(96*s,9),5.7),.24,porcelain)
  }
  mark(p(0,-40),p(0,40))
  const at=(i:number)=>p(14*Math.cos(i*Math.PI/24),14*Math.sin(i*Math.PI/24))
  for(let i=0;i<48;i++)mark(at(i),at(i+1))
  for(const [x,z,d] of [[249,-134,37],[555,-221,42]]){
    block(clay,new V(x,19.953,z+d*.5),7,.16,d,east,0xffecd5)
    for(const k of [-1,1])b.bar(new V(x+3.74*k,20,z),new V(x+3.74*k,20,z+d),.28,porcelain)
  }
}

// The two jump surfaces have different widths. Use the actual trigger
// triangles to bound each painted zone so the takeoff reads at speed.
function takeoffs(site:Site){
  const b=site.detail
  for(const [m,tint] of [[391,0x04b8e3],[682,0xf1375b]]){
    const s=site.line.at(m),f=b.at(s.pos)
    if(m===391)s.pos.set(212.44,20,-284.59)
    else s.pos.set(351.65,20.019,-101.63)
    const delta=m===391?17.28:12.36
    const pt=(x:number,y:number,z:number)=>s.pos.clone().addScaledVector(level(s.right),x)
      .addScaledVector(level(s.fwd),z).addScaledVector(up,y)
    for(const side of [-1,1]){
      const x=delta*side
      f.bar(pt(x,-2,-3),pt(x,6,-3),.26,steel)
      f.bar(pt(x,.34,-3),pt(x,2.97,-3),.34,orange)
      const mid=pt(x,4.79,-3)
      f.block(mid,2.57,2.53,.23,slate,level(s.right))
      for(let k=0;k<2;k++){
        const q=(u:number,v:number)=>pt(x+u,4.12+k*.9+v,-3.14)
        for(const j of [-1,1])f.quad(q(0,.42),q(j*.96,-.23),q(j*.96,.17),q(0,.82),k?porcelain:orange)
      }
    }
    const at=(x:number,z:number)=>pt(x,.053,z)
    f.quad(at(-delta,-3.32),at(delta,-3.32),at(delta,3.23),at(-delta,3.23),tint)
    for(const k of [-2,-1,0,1,2])for(const a of [-1,1]){
      const q=(x:number,z:number)=>lift(at(delta*(k*.39+a*x),z),.012)
      f.quad(q(0,1.17),q(.16,-2.26),q(.16,-.8),q(0,2.63),0xfff5c2)
    }
  }
}
function jumpMat(site:Site){
  const foam=new Faces()
  for(const {a,b,c,normal:n} of site.line.track.collisionTriangles){
    if(!landingMat(a)||!landingMat(b)||!landingMat(c)||Math.max(a.y,b.y,c.y)<20.32)continue
    const k=foam.xyz.length/3
    const upFace=n.y>.44
    for(const p of [a,b,c]){
      const s=upFace?(p.x-197.4)*.47:(p.x+p.z)*.47
      const t=upFace?(p.z+279.86)*.28:(p.y-19.9)/2.66
      foam.point(new V().copy(p),upFace?0x18b4f6:0x19468e,s,t,upFace?1:.84)
    }
    foam.index.push(k,k+1,k+2)
  }
  const map=paint(256,256,g=>{
    const r=g.createLinearGradient(0,0,0,256)
    r.addColorStop(0,'#677681');r.addColorStop(.021,'#e5ebf1');r.addColorStop(.21,'#fff')
    r.addColorStop(.91,'#e5e5ea');r.addColorStop(.99,'#92a2a9');r.addColorStop(1,'#293d52')
    g.fillStyle=r;g.fillRect(0,0,256,256)
    g.fillStyle='#141e3d9c';g.fillRect(0,0,3,256)
    g.fillStyle='#eee';g.fillRect(4,0,3,256)
  })
  const mesh=foam.mesh(new T.MeshStandardMaterial({map,side:T.DoubleSide,vertexColors:true,roughness:.62}))
  mesh.receiveShadow=mesh.castShadow=true
  site.parent.add(mesh)
}

function slalom(site:Site){
  // These seven octagonal collision islands are the receiving pads for
  // the athletics equipment. Padded collars match the obstacle footprints.
  const pads=[[303.7,-218.6],[343.9,-271.6],[389.3,-225.7],[389.5,-302.2],
    [448.8,-258.8],[508.6,-285.5],[316.3,-316.6]]
  for(const [i,[x,z]] of pads.entries()){
    const b=site.detail.at(new V(x,20,z))
    const center=new V(x,19.54,z)
    const hue=i%2?0xd93528:0x16508e
    const band=(y:number,h:number,r:number,r1:number,color:number)=>column(b,lift(center,y),h,r,r1,color,8,Math.PI/8)
    band(0,1.94,6.52,6.45,0x192332)
    band(1.42,.27,6.54,6.53,orange)
    band(1.86,1.72,6.44,6.31,hue)
    band(3.52,.41,6.39,6.32,porcelain)
    band(3.91,.27,6.34,6,hue)
    for(let k=0;k<8;k++){
      const a=k*Math.PI/4
      const dir=new V(Math.sin(a),0,Math.cos(a))
      const axis=new V(Math.cos(a),0,-Math.sin(a))
      placard(b,lift(center,2.73).addScaledVector(dir,5.998),axis.multiplyScalar(2.16),new V(0,.555,0),plaques[i%2?5:4])
    }
  }
  // Alternating centre and outer hurdles leave two real slalom passages.
  for(const [x,z,w] of [[411.2,-382.49,10],[471.61,-400.61,15.21],[471.61,-365.06,10.08],[532.09,-382.47,10]]){
    const b=site.detail.at(new V(x,20,z))
    const p=(dx:number,h:number,dz:number)=>new V(x+dx,20+h,z+dz)
    b.block(p(0,1.43,0),1.43,4.41,w,slate)
    b.block(p(0,1.9,0),1.52,2.89,w+.02,0xc72a23)
    for(const y of [.52,3.38])b.block(p(0,y,0),1.65,.34,w+.14,porcelain)
    for(const sign of [-1,1]){
      const toward=(Math.abs(z+382)<2?sign:z< -382?1:-1)
      placard(b,p(-.78,1.92,w*sign*.246),south.clone().multiplyScalar(.239*w),new V(0,.823,0),plaques[toward>0?1:2])
      b.block(p(0,1.91,sign*(w*.5-.11)),1.56,3.56,.23,orange)
    }
  }
}
