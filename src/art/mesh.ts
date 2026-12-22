import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export type P=[number,number,number]
export type Material=T.Material
const v=(p:P)=>new T.Vector3(...p)
export const clamp=(x:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x))
export const mix=(a:number,b:number,t:number)=>a+(b-a)*t
export const smooth=(x:number)=>{const y=clamp(x);return y*y*(3-2*y)}
export const lerp=(a:P,b:P,t:number):P=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]
export const range=(n:number,f:(t:number,i:number)=>P)=>Array.from({length:n+1},(_,i)=>f(i/n,i))

// Cubic interpolation with a zero tangent at local extrema. Stations can be
// very close together on a panel edge without overshooting at the next one.
export function profile(rows:number[][]){
  const slopes=rows.map((row,i)=>row.map((_,k)=>{
    const a=rows[Math.max(0,i-1)],b=rows[Math.min(rows.length-1,i+1)]
    const d1=(row[k]-a[k])/(row[0]-a[0]),d2=(b[k]-row[k])/(b[0]-row[0])
    return i===0?d2:i===rows.length-1?d1:d1*d2<=0?0:2*d1*d2/(d1+d2)
  }))
  return (x:number,k=1)=>{
    let i=0
    while(i+2<rows.length&&x>rows[i+1][0])i++
    const a=rows[i],b=rows[i+1],len=b[0]-a[0],t=clamp((x-a[0])/len)
    return mix(a[k],b[k],smooth(t))+len*t*(1-t)*((1-t)*slopes[i][k]-t*slopes[i+1][k])
  }
}

class BufferSet{
  xyz:number[]=[]
  normal:number[]=[]
  uv:number[]=[]
  index:number[]=[]
  add(g:T.BufferGeometry){
    const from=this.xyz.length/3
    const {position:p,normal:n,uv}=g.attributes
    for(let i=0;i<p.count;i++){
      this.xyz.push(p.getX(i),p.getY(i),p.getZ(i))
      this.normal.push(n.getX(i),n.getY(i),n.getZ(i))
      this.uv.push(uv?.getX(i)??0,uv?.getY(i)??0)
    }
    const index=g.index
    if(index)for(let i=0;i<index.count;i++)this.index.push(from+index.getX(i))
    else for(let i=0;i<p.count;i++)this.index.push(from+i)
    g.dispose()
  }
  geometry(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(this.normal,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setIndex(this.index)
    return g
  }
}

// Static details sharing one finish become one draw, including the tiny parts.
export class Kit {
  private buckets=new Map<Material,BufferSet>()
  add(m:Material,g:T.BufferGeometry){
    if(g.attributes.position.array.some(x=>!Number.isFinite(x)))throw Error('non-finite model surface')
    if(!this.buckets.has(m))this.buckets.set(m,new BufferSet())
    this.buckets.get(m)!.add(g)
  }
  finish(parent=new T.Group()){
    for(const [mat,set] of this.buckets){
      const mesh=new T.Mesh(set.geometry(),mat)
      mesh.castShadow=!mat.transparent
      mesh.receiveShadow=!mat.transparent
      parent.add(mesh)
    }
    this.buckets.clear()
    return parent
  }
  grid(m:Material,n:number,h:number,point:(u:number,v:number,x:number,y:number)=>P,
       uv?:(u:number,v:number)=>[number,number]){
    const g=new T.BufferGeometry(),arr=[],tex=[],idx=[]
    for(let y=0;y<=h;y++)for(let x=0;x<=n;x++){
      const u=x/n,v=y/h
      arr.push(...point(u,v,x,y))
      if(uv)tex.push(...uv(u,v))
      else tex.push(u,v)
      if(y<h&&x<n){
        const a=y*(n+1)+x,b=a+n+1
        idx.push(a,a+1,b,b,a+1,b+1)
      }
    }
    g.setAttribute('position',new T.Float32BufferAttribute(arr,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(tex,2))
    g.setIndex(idx)
    g.computeVertexNormals()
    this.add(m,g)
  }
  // 3D polygon projected onto its largest plane before ear clipping.
  panel(m:Material,pts:P[]){
    const n=new T.Vector3()
    for(let i=0;i<pts.length;i++)n.add(v(pts[i]).cross(v(pts[(i+1)%pts.length])))
    const axis=[Math.abs(n.x),Math.abs(n.y),Math.abs(n.z)]
    const i=axis.indexOf(Math.max(...axis))
    const a=(i+1)%3,b=(i+2)%3
    const flat=pts.map(p=>new T.Vector2(p[a],p[b]))
    const g=new T.BufferGeometry().setFromPoints(pts.map(v))
    g.setAttribute('uv',new T.Float32BufferAttribute(pts.flatMap(p=>[p[a],p[b]]),2))
    g.setIndex(T.ShapeUtils.triangulateShape(flat,[]).flat())
    g.computeVertexNormals()
    this.add(m,g)
  }
  box(m:Material,center:P,size:P,rad=0,rot:P=[0,0,0]){
    const g=rad>0?new RoundedBoxGeometry(...size,1,rad):new T.BoxGeometry(...size)
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot)))
    this.add(m,g.translate(...center))
  }
  orb(m:Material,center:P,radii:P,seg=12){
    this.add(m,new T.SphereGeometry(1,seg,Math.max(5,seg>>1)).scale(...radii).translate(...center))
  }
  pipe(m:Material,a:P,b:P,r1:number,r2=r1,n=8,open=false){
    const d=v(b).sub(v(a))
    const g=new T.CylinderGeometry(r2,r1,d.length(),n,1,open)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()))
    this.add(m,g.translate(...lerp(a,b,.5)))
  }
  line(m:Material,pts:P[],r:number,seg=6,closed=false,subdiv=2){
    const curve=new T.CatmullRomCurve3(pts.map(v),closed,'catmullrom',.28)
    this.add(m,new T.TubeGeometry(curve,Math.max(2,(pts.length-(closed?0:1))*subdiv),r,seg,closed))
  }
  bars(m:Material,pts:P[],radius:number,closed=false){
    for(let i=1;i<pts.length;i++)this.pipe(m,pts[i-1],pts[i],radius)
    if(closed)this.pipe(m,pts[pts.length-1],pts[0],radius)
  }
}
export function texture(width:number,height:number,draw:(c:CanvasRenderingContext2D)=>void,linear=false){
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  draw(canvas.getContext('2d')!)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=linear?T.NoColorSpace:T.SRGBColorSpace
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=4
  return map
}
export function rng(seed=137){
  let a=seed
  return ()=>{a=(Math.imul(a,1664525)+1013904223)>>>0;return a/4294967296}
}
export function releaseResources(root:T.Object3D,includeShared=false){
  const geometry=new Set<T.BufferGeometry>(),mats=new Set<T.Material>(),maps=new Set<T.Texture>()
  root.traverse(o=>{
    if(o instanceof T.Sprite){
      mats.add(o.material)
      if(includeShared)geometry.add(o.geometry)
    }
    if(o instanceof T.Mesh||o instanceof T.Points||o instanceof T.Line){
      if(o instanceof T.InstancedMesh)o.dispose()
      geometry.add(o.geometry)
      for(const m of Array.isArray(o.material)?o.material:[o.material])mats.add(m)
    }
  })
  for(const g of geometry)g.dispose()
  for(const m of mats){
    for(const value of Object.values(m))if(value instanceof T.Texture&&(includeShared||!value.userData.shared))maps.add(value)
    m.dispose()
  }
  for(const map of maps)map.dispose()
}
export function disposeTree(root:T.Object3D){
  releaseResources(root)
  root.removeFromParent()
}
