import {outside as exposureAt} from './weather'
import type {WetRoad} from './wet'
import * as T from 'three'
import {RoadLine,width,type Station} from './route'
import {roadFaces,landingMat} from './surfaces'
import {Faces,V,up,type V3} from './batch'
import {rng,texture,clamp} from './mesh'
import {pavement} from './daylight'
import {finish,type Finish} from './materials'
import {texture as loadSurface} from './materials'
import rockAsphalt from '../../assets/art/macadam.webp'
import {groundAt} from './borders'

const roadWhite=0xfbf9ea, safety=0xffba37
function barrierMap(){
  const rand=rng(823)
  return texture(1024,192,g=>{
    const bg=g.createLinearGradient(0,0,0,192)
    for(const [f,c] of [[0,'#fdf9f4'],[.07,'#c9c9c4'],[.32,'#a0a4a7'],[.38,'#b4b6b5'],[.94,'#757777'],[1,'#464955']] as const)bg.addColorStop(f,c)
    g.fillStyle=bg;g.fillRect(0,0,1024,192)
    for(let i=0;i<67000;i++){
      g.fillStyle=rand()>.5?'#2526341a':'#fffbef20'
      g.fillRect(rand()*1024,rand()*192,rand()*3,rand()*2.1)
    }
    for(let n=0;n<4;n++){
      const x=n*256
      g.fillStyle='#42454c';g.fillRect(x,0,3,192)
      g.fillStyle='#eeeeeebb';g.fillRect(x+3,0,2,192)
      for(const a of [28,229])for(const y of [62,158]){
        g.fillStyle='#56555a';g.beginPath();g.arc(x+a,y,3,0,7);g.fill()
        g.fillStyle='#b4b5b9';g.fillRect(x+a-1,y-2,3,2)
      }
    }
    g.fillStyle='#333842';g.fillRect(0,16,1024,27)
    g.fillStyle='#ffc246'
    for(let a=-1;a<4;a++)for(let j=0;j<4;j++){
      const x=58+a*256+j*23
      g.beginPath();g.moveTo(x,19);g.lineTo(x+15,19);g.lineTo(x+1,40);g.lineTo(x-14,40);g.fill()
    }
    for(let n=0;n<150;n++){
      g.fillStyle='#29272e0c';g.fillRect(rand()*1024,0,rand()*3,rand()**2*150)
    }
  })
}
const wear=()=>{
  const rand=rng(213)
  return texture(768,768,g=>{
    g.fillStyle='#ebebeb';g.fillRect(0,0,768,768)
    for(let j=0;j<1700;j++){
      g.fillStyle=rand()<.5?'#2222220d':'#ffffff3d'
      const x=rand()*768,y=rand()*768,r=rand()**2*84
      for(const i of [-768,0,768])for(const k of [-768,0,768]){
        if(x+i+r<0||y+k+r<0||x+i-r>768||y+k-r>768)continue
        g.beginPath();g.arc(x+i,y+k,r,0,7);g.fill()
      }
    }
    function split(x:number,y:number,a:number,n:number,size:number){
      g.beginPath();g.moveTo(x,y)
      for(let i=0;i<n;i++){
        a+=(rand()-.5)*.96;x+=Math.cos(a)*5;y+=Math.sin(a)*5
        if(x<7||x>761||y<7||y>761)break
        g.lineTo(x,y)
      }
      g.strokeStyle='#201f2844';g.lineWidth=size;g.stroke()
    }
    for(let i=0;i<34;i++)split(rand()*768,rand()*768,rand()*6,rand()*38,rand()*1.8)
    g.fillStyle='#171e2773';g.fillRect(0,0,768,1.4);g.fillRect(0,0,1,768)
  },true)
}
const railTexture=barrierMap(),macro=wear()
railTexture.userData.shared=macro.userData.shared=true

function asphaltMaterial(){
  const ground=new T.MeshStandardMaterial({vertexColors:true,map:pavement,roughness:.784,side:T.DoubleSide})
  ground.onBeforeCompile=s=>{
    s.uniforms.wearTex={value:macro}
    s.uniforms.macadam={value:loadSurface(rockAsphalt)}
    s.fragmentShader='uniform sampler2D wearTex,macadam;\n'+s.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        vec3 stains=texture2D(wearTex,vMapUv*0.192).rgb;
        vec2 detailUv=mat2(1.396,.712,-.712,1.396)*vMapUv;
        vec3 rock=texture2D(macadam,1.-abs(mod(detailUv,2.)-1.)).rgb;
        float aggregateLayer=1.-smoothstep(6.,39.,length(vViewPosition));
        diffuseColor.rgb=mix(diffuseColor.rgb,rock*1.31,.46*aggregateLayer);
        diffuseColor.rgb*=stains*(.815+texture2D(map,vMapUv.yx*.384).rgb*1.78);
      `)
  }
  return ground
}
export function paving(target:T.Group,line:RoadLine,rain:WetRoad,uplands=false){
  rain.reset()
  const exposure=new Map<Faces,number[]>()
  const id=line.track.id
  const town=id.startsWith('village')
  const forest=id.startsWith('forest'),ice=id.startsWith('ice'),sand=id.startsWith('desert')
  const stadium=id==='china_I04'
  const plotted=new Map<Finish|'asphalt',Faces>()
  const shadow=(s:Station)=>{
    if(id==='forest_I01'&&((s.m>850&&s.m<923)||(s.m>965&&s.m<1111)))return .52
    if(id==='desert_I02'&&s.m>918&&s.m<1430)return .6
    if(id==='china_R01'&&s.m>1987&&s.m<2268)return .68+.11*Math.sin(s.m*.425)
    return 1
  }
  const material=(attrs:string,bank:boolean):[Finish|'asphalt',number]=>{
    if(uplands)return ['asphalt',4.57]
    if(attrs.includes('나무다리')||attrs.includes('그물다리'))return ['wood',4.4]
    if(attrs.includes('돌다리')||attrs.includes('돌바닥'))return ['stone',5.6]
    if(forest)return bank||attrs.includes('수풀바닥')?['grass',4.2]:['soil',6.9]
    if(sand){
      if(id==='desert_I02'&&!attrs.includes('dust'))return ['sandstone',6.5]
      return bank?['dune',8]:['silt',7.8]
    }
    if(ice&&bank)return ['glacier',13]
    if(ice)return attrs.includes('DF')||!attrs.includes('눈바닥')&&!bank?['ice',8.5]:['snow',8.8]
    if(stadium)return ['rubber',4.5]
    if(!town||id==='village_I04')return ['stone',6.28]
    return ['asphalt',4.7]
  }
  // Weld the ice shell at physical face boundaries. Only unmatched edges
  // need a skirt. A centreline approximation leaves daylight under bowls.
  const rim=new Map<string,[V3,V3]|null>()
  const pointKey=(v:V3)=>[v.x,v.y,v.z].map(x=>Math.round(x*40)).join(',')
  const seaBed=Math.min(...line.stations.map(v=>v.pos.y))-5
  // No ceiling or elevated invisible wall is ever rendered as a floating
  // polygon. Rock, bridge and tunnel undersides are modelled independently.
  for(const {pts,stations,relative,attrs,bank,deck} of roadFaces(line)){
    if(ice&&!deck)for(let i=0;i<3;i++){
      const a=pts[i],b=pts[(i+1)%3]
      const key=[pointKey(a),pointKey(b)].sort().join('/')
      rim.set(key,rim.has(key)?null:[a,b])
    }
    const [kind,scale]=material(attrs,bank)
    if(!plotted.has(kind))plotted.set(kind,new Faces())
    const batch=plotted.get(kind)!
    const start=batch.xyz.length/3
    if(!exposure.has(batch))exposure.set(batch,[])
    for(const [j,p] of pts.entries()){
      const station=stations[j]
      const rel=p.clone().sub(station.pos)
      const d=rel.dot(station.right)
      exposure.get(batch)!.push(exposureAt(id,station),d,station.left,station.rightWidth)
      const w=width(station,d)
      const outside=Math.abs(d)>w+.8&&relative[j]>.4
      const asphalt=kind==='asphalt'
      const col=asphalt?outside?0xb8b5ac:0xc5c5c9:stadium&&Math.abs(d)>w+1?0xb1ad9b:0xffffff
      const tone=asphalt?outside?1.38:1:1-.155*clamp((Math.abs(d)-w+2.6)/2.6)
      batch.point(p,col,p.x/scale,p.z/scale,tone*shadow(station))
    }
    batch.index.push(start,start+1,start+2)
  }
  if(ice){
    const cliff=plotted.get('glacier')??new Faces()
    plotted.set('glacier',cliff)
    for(const pair of rim.values()){
      if(!pair)continue
      const [a,b]=pair
      const c=a.clone().lerp(b,.5)
      const down=line.world.rayQuery(c.clone().addScaledVector(up,-.46),new V(0,-80,0),false)
      // A ramp can pass over another deck. Keep the underpass clear.
      const depth=down&&down.point.y>seaBed&&c.y-down.point.y>4?1.75:Math.max(c.y-seaBed,2)
      const p=a.clone().addScaledVector(up,-depth),q=b.clone().addScaledVector(up,-depth)
      cliff.quad(p,q,b,a,0xb0dbf8,{l:0,r:a.distanceTo(b)/11,b:0,t:depth/11},.26,.91)
    }
  }
  for(const [kind,batch] of plotted){
    const ground=kind==='asphalt'?asphaltMaterial():finish(kind)
    const mesh=batch.mesh(ground) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
    if(kind!=='glacier'&&kind!=='grass'&&exposure.has(batch))rain.attach(mesh,exposure.get(batch)!,kind)
    mesh.receiveShadow=true
    target.add(mesh)
  }
  const edge=new Faces()
  const timber=new Faces()
  for(const {a,b,out,length,main} of line.borders){
    if(stadium&&landingMat(a)&&landingMat(b))continue
    const isRail=main&&forest
    const h=uplands?.82:isRail?.25:ice?.85:main&&sand?.82:1.03
    const p=(v:V3,y:number,f=0)=>v.clone().addScaledVector(out,f).addScaledVector(up,y)
    const weight=main?1:.93
    const face=(batch:Faces,y:number,to:number,span:number,color=0xffffff)=>{
      const i=batch.xyz.length/3
      batch.point(p(a,y),color,0,0,.71*weight)
      batch.point(p(b,y),color,length/span,0,.71*weight)
      batch.point(p(b,to),color,length/span,1,weight)
      batch.point(p(a,to),color,0,1,weight)
      batch.index.push(i,i+1,i+2,i,i+2,i+3)
    }
    if(town&&!uplands){
      face(edge,-.1,h,8.6,0xe0e3e6)
    }else{
      face(timber,-.21,h,5.84)
    }
    const mat=town&&!uplands?edge:timber
    const cap=town?0xbcbdb9:0xffffff
    mat.quad(p(a,h),p(b,h),p(b,h,.34),p(a,h,.34),cap,{l:0,b:.95,r:.8,t:.99})
    mat.quad(p(a,h,.34),p(b,h,.34),p(b,-.57,.34),p(a,-.57,.34),cap,{l:0,b:.06,r:.82,t:.93},.95,.54)
    for(const v of [a,b])mat.quad(p(v,h),p(v,h,.34),p(v,-.14,.34),p(v,-.14),cap,{l:.2,b:.1,r:.235,t:.96})
  }
  if(edge.index.length){
    const sides=edge.mesh(new T.MeshLambertMaterial({map:railTexture,vertexColors:true,side:T.DoubleSide}))
    sides.receiveShadow=true
    target.add(sides)
  }
  if(timber.index.length){
    const sides=timber.mesh(finish(uplands?'concrete':forest?'cliff':ice?'igloo':sand?'sandstone':stadium?'stone':'loess',stadium?0x33508c:undefined))
    sides.receiveShadow=true
    target.add(sides)
  }
  const paint=new Faces(),rubber=new Faces()
  const ss=line.stations
  for(let i=0;i<ss.length;i++){
    const a=ss[i],b=ss[(i+1)%ss.length],len=a.pos.distanceTo(b.pos)
    if(len<.15||len>10||Math.abs(a.pos.y-b.pos.y)>2.5)continue
    if(!(town||stadium))break
    function band(f:Faces,x:number,to:number,w:number,color:number,from=0,end=1,high=.013){
      if(Math.abs(x-to)>3.4)return
      const baseA=groundAt(line,a,x),baseB=groundAt(line,b,to)
      if(!baseA||!baseB||Math.abs(baseA.y-baseB.y)>len*.52) return
      const p=(z:Station,offset:number)=>line.ground(z,offset,0,high)
      const get=(shift:number,t:number)=>p(a,x+shift).lerp(p(b,to+shift),t)
      f.quad(get(-w/2,from),get(w/2,from),get(w/2,end),get(-w/2,end),color)
    }
    for(const side of [-1,1]){
      const x=width(a,side),y=width(b,side)
      const curb=side*a.curvature<-.18
      if(uplands){
        band(paint,(x-.43)*side,(y-.43)*side,.142,0xcac9b9)
        if(x>9&&y>9)band(paint,6.41*side,6.41*side,.133,0xd6d6cc)
        if(side===1){
          for(let m=Math.floor(a.m/9)*9;m<a.m+len;m+=9){
            const u=clamp((m-a.m)/len),v=clamp((m+3.8-a.m)/len)
            if(v>u)band(paint,0,0,.19,0xdcdccc,u,v)
          }
        }
        continue
      }
      if(stadium){
        for(let j=side<0?0:1;j<=4;j++)band(paint,j*4.1*side,j*4.1*side,.128,roadWhite)
        continue
      }
      band(paint,(x-.93)*side,(y-.93)*side,.156,roadWhite)
      band(paint,(x-.46)*side,(y-.46)*side,curb?.64:.121,curb?(i%2?0xd7291c:roadWhite):safety)
      band(rubber,(x-.46)*side,(y-.46)*side,.85,0x1a1716,0,1,.007)
      if(id==='village_I04')continue
      for(const n of [.21,.626]){
        const ax=Math.min(a.rightWidth,a.left),bx=Math.min(b.rightWidth,b.left)
        if(n<.3&&ax<10)continue
        const start=side*n*ax,end=side*n*bx
        const dash=11.3
        for(let p=Math.floor(a.m/dash)*dash;p<a.m+len;p+=dash){
          const m0=clamp((p-a.m)/len),m1=clamp((p+4.6-a.m)/len)
          if(m1>m0)band(paint,start,end,.16,roadWhite,m0,m1)
        }
      }
      const bend=clamp(a.curvature,-.4,.4),bend2=clamp(b.curvature,-.4,.4)
      const tire=.65*side
      if(Math.abs(a.curvature)>.05){
        band(rubber,tire+bend*6,tire+bend2*6,.29,0x302e31)
        band(rubber,tire+1.68+bend*6,tire+1.68+bend2*6,.13,0x252226)
      }
    }
  }
  const s=ss[0]
  for(let i=0;i<2;i++)for(let j=-Math.floor(s.left/.63);j<Math.floor(s.rightWidth/.63);j++){
    const p=(x:number,z:number)=>line.ground(s,x*.63,4.35+z*.63,.028)
    paint.quad(p(j,i),p(j+1,i),p(j+1,i+1),p(j,i+1),(i+j)%2?0x131920:roadWhite)
  }
  for(let i=0;i<4;i++)for(const side of [-1,1]){
    const x=side*2.8,z=-i*7
    const q=(dx:number,dz:number)=>line.ground(s,x+dx,z+dz,.024)
    paint.quad(q(-1.4,.98),q(1.4,.98),q(1.4,1.15),q(-1.4,1.15),roadWhite)
    for(const f of [-1,1])paint.quad(q(1.4*f,1),q(1.25*f,1),q(1.25*f,-.5),q(1.4*f,-.5),roadWhite)
  }
  const markings=(f:Faces,opacity:number)=>{
    if(!f.index.length)return
    const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,opacity,depthWrite:false,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
    const mesh=f.mesh(mat);mesh.receiveShadow=true;mesh.renderOrder=-1
    target.add(mesh)
  }
  markings(paint,.8);markings(rubber,.21)
}
