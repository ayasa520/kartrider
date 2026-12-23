import {CatmullRomCurve3,ShapeUtils,Vector2} from 'three'
import {V,up,type V3} from './batch'
import {Site,lift,tile} from './site'
import {water} from './landscape'
import {rng} from './mesh'
import {baySpan} from './surfaces'
import {plaques} from './atlas'

// Village highway, in track coordinates. The starting straight crosses
// the mouth of a small inlet. The long eastern bridge spans the open bay.
const shoreline=[
  [-420,-1570],[350,-1570],[650,-1490],[794,-1370],[822,-1250],
  [763,-1110],[713,-959],[625,-843],[475,-753],[339,-700],
  [199,-708],[80,-714],[-12,-684],[-15,-611],[68,-570],
  [304,-563],[440,-512],[548,-436],[705,-437],[805,-360],
  [783,-232],[664,-119],[523,-51],[300,18],[-420,64],
]

type Building=(p:V3,w:number,d:number,h:number,type:number)=>void
type Tree=(p:V3,h:number,kind:number)=>void

export function waterfront(site:Site,sea:number,building:Building,tree:Tree){
  const rand=rng(146)
  const ground=site.low-1
  water(site,sea)
  // Both junctions cantilever beyond the narrower line of ramp piers.
  // Give the full-width deck its own end beam and supports.
  for(const [z,x,rise,dir] of [[baySpan.north,866.1,40,1],[baySpan.south,865.6,55,-1]]){
    const y=site.low+rise
    const end=site.architecture.at(new V(x,y,z))
    end.block(new V(x,y-1.46,z+dir*2.5),30.3,2.65,5,0x929a9c)
    end.block(new V(x,y-3.25,z+dir*3),27,2.1,4,0xa6a9a4)
    for(const side of [-1,1]){
      const base=new V(x+side*9,sea,z+dir*3)
      end.bar(base,base.clone().setY(y-3),3.6,0xbab7ae,3.6)
      end.block(lift(base,.85),7,1.8,7,0x8c9394)
    }
    for(let i=-2;i<=2;i++){
      const center=x+i*6
      end.quad(new V(center-3,y-.94,z-dir*.04),new V(center+3,y-.94,z-dir*.04),
        new V(center+3,y-.17,z-dir*.04),new V(center-3,y-.17,z-dir*.04),0xffd67c,plaques[6])
    }
  }
  const curve=new CatmullRomCurve3(shoreline.map(([x,z])=>new V(x,ground,z)))
  const coast=curve.getSpacedPoints(Math.ceil(curve.getLength()/10))
  const walk=site.surface('concrete'),wall=site.surface('stone'),park=site.surface('grass')
  const rows=coast.map((p,i)=>{
    const tangent=coast[Math.min(i+1,coast.length-1)].clone().sub(coast[Math.max(i-1,0)]).normalize()
    const inland=new V().crossVectors(tangent,up)
    return (d:number,y=0)=>lift(p,y).addScaledVector(inland,d)
  })
  // Share the same curve between the seawall, palm walk, local road and
  // park. Only the inland boundary is triangulated, with no overlapping lots.
  const inner=rows.map(at=>at(22))
  const triangles=ShapeUtils.triangulateShape(inner.map(p=>new Vector2(p.x,p.z)),[])
  for(const p of inner)park.point(p,0xe4eca8,p.x/14,p.z/14)
  for(const [a,b,c] of triangles)park.index.push(a,c,b)
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i]
    tile(wall,a(0,-5),b(0,-5),b(0),a(0),0xaaa9a5,7,.32)
    tile(walk,a(0),b(0),b(6),a(6),0xfff3dd,6,1)
    tile(park,a(6),b(6),b(11),a(11),0xcddb9f,10,1)
    tile(walk,a(11),b(11),b(19),a(19),0x67696e,9,1)
    tile(walk,a(19),b(19),b(22),a(22),0xf3ede3,6,1)
    const palm=a(8.5)
    if(site.line.clear(palm,3)&&!site.line.clear(palm,205))tree(palm,9+site.random()*5,2)
    const trim=site.medium
    trim.quad(a(0,.2),b(0,.2),b(.55,.2),a(.55,.2),0xffefd6)
    trim.quad(a(0),b(0),b(0,.2),a(0,.2),0xd6c7af)
    const dash=(offset:number)=>a(offset,.05).lerp(b(offset,.05),.4)
    trim.quad(a(14.9,.05),a(15.1,.05),dash(15.1),dash(14.9),0xffedb4)
  }

  // Test the whole footprint against the inner edge of the promenade.
  function inland(p:V3,radius:number){
    let inside=false
    for(let i=0,j=inner.length-1;i<inner.length;j=i++){
      const a=inner[j],b=inner[i]
      const dx=b.x-a.x,dz=b.z-a.z,x=p.x-a.x,z=p.z-a.z
      if((a.z>p.z)!==(b.z>p.z)&&x<dx*z/dz)inside=!inside
      const t=Math.max(0,Math.min(1,(x*dx+z*dz)/(dx*dx+dz*dz)))
      if((x-t*dx)**2+(z-t*dz)**2<radius**2)return false
    }
    return inside
  }
  // Clip the city streets to the inland edge of the coastal boulevard.
  const spacing=106,x0=-188,z0=-1440
  function street(axis:'x'|'z',at:number){
    const along=axis==='x'?'z':'x'
    const cuts:number[]=[]
    for(let i=0,j=inner.length-1;i<inner.length;j=i++){
      const a=inner[j],b=inner[i]
      if((a[axis]>at)===(b[axis]>at))continue
      cuts.push(a[along]+(b[along]-a[along])*(at-a[axis])/(b[axis]-a[axis]))
    }
    cuts.sort((a,b)=>a-b)
    for(let i=0;i<cuts.length;i+=2){
      const start=cuts[i],end=cuts[i+1]
      if(end-start<30)continue
      const p=(d:number,h:number,t:number)=>axis==='x'?new V(at+d,ground+h,t):new V(t,ground+h,at+d)
      const strip=(w:number,y:number,col:number)=>{
        const height=y+(axis==='x'?.025:0)
        tile(walk,p(-w,height,start),p(-w,height,end),p(w,height,end),p(w,height,start),col,9,1)
      }
      strip(9,.05,0xfff3df)
      strip(5.4,.12,0x686a71)
      for(let t=start+12;t<end-12;t+=19){
        const crossing=t-(axis==='x'?z0:x0)
        if(Math.abs(crossing-Math.round(crossing/spacing)*spacing)<12)continue
        for(const side of [-1,1]){
          const foot=p(side*10.5,0,t)
          if(!site.line.clear(foot,3)||site.line.clear(foot,135)||!inland(foot,3))continue
          tree(foot,6+site.random()*5,site.random()<.25?2:0)
        }
      }
    }
  }
  for(let x=x0;x<800;x+=spacing)street('x',x)
  for(let z=z0;z<60;z+=spacing)street('z',z)
  for(let x=x0;x<800;x+=spacing)for(let z=z0;z<60;z+=spacing){
    const downtown=rand()>.56
    for(const dx of [-1,1])for(const dz of [-1,1]){
      const p=new V(x+dx*29,ground,z+dz*29)
      const w=18+rand()*11,d=17+rand()*10,r=Math.hypot(w+5,d+5)*.5
      if(!inland(p,r)||!site.line.clear(p,r+3))continue
      if(rand()<.22){
        if(!site.line.clear(p,150))for(let j=0;j<5;j++){
          tree(new V(p.x+site.random()*23-11,ground,p.z+site.random()*21-10),6+site.random()*9,0)
        }
        continue
      }
      const tower=downtown&&rand()<.45&&site.line.clear(p,r+14)
      const h=tower?46+rand()*44:12+rand()*24
      const type=tower?1:Math.floor(rand()*4)
      if(!site.line.clear(p,265))building(p,w,d,h,type)
    }
  }
}
