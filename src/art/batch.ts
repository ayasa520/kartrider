import * as T from 'three'
import {cellId} from './route'

export const V=T.Vector3
export type V3=T.Vector3
export const up=new V(0,1,0),east=new V(1,0,0),south=new V(0,0,1)
const cols=new Map<number,T.Color>()
export function rgb(c:number){
  if(!cols.has(c))cols.set(c,new T.Color(c))
  return cols.get(c)!
}
export interface Rect { l:number,b:number,r:number,t:number }
export const white={l:.014,b:.994,r:.016,t:.996}
export const full={l:0,b:0,r:1,t:1}

export class Faces {
  xyz:number[]=[]
  uv:number[]=[]
  color:number[]=[]
  index:number[]=[]
  point(a:V3,c:number,u:number,v:number,shade=1){
    this.xyz.push(a.x,a.y,a.z)
    const tone=rgb(c)
    this.color.push(tone.r*shade,tone.g*shade,tone.b*shade)
    this.uv.push(u,v)
  }
  quad(a:V3,b:V3,c:V3,d:V3,col=0xffffff,tile:Rect=white,lower=1,upper=1){
    const i=this.xyz.length/3
    this.point(a,col,tile.l,tile.b,lower)
    this.point(b,col,tile.r,tile.b,lower)
    this.point(c,col,tile.r,tile.t,upper)
    this.point(d,col,tile.l,tile.t,upper)
    this.index.push(i,i+1,i+2,i,i+2,i+3)
  }
  box(center:V3,x:V3,y:V3,z:V3,color:number,facade?:Rect){
    const a=center.clone().sub(x).sub(y).add(z)
    const b=center.clone().add(x).sub(y).add(z)
    const c=center.clone().add(x).add(y).add(z)
    const d=center.clone().sub(x).add(y).add(z)
    const e=center.clone().sub(x).sub(y).sub(z)
    const f=center.clone().add(x).sub(y).sub(z)
    const g=center.clone().add(x).add(y).sub(z)
    const h=center.clone().sub(x).add(y).sub(z)
    const shadow=facade?.48:.92
    this.quad(a,b,c,d,color,facade,shadow)
    this.quad(f,e,h,g,color,facade,shadow)
    this.quad(b,f,g,c,color,facade,shadow)
    this.quad(e,a,d,h,color,facade,shadow)
    this.quad(d,c,g,h,color)
    if(!facade)this.quad(e,f,b,a,color)
  }
  block(p:V3,w:number,h:number,d:number,color:number,right=east,facade?:Rect){
    this.box(p,right.clone().multiplyScalar(w/2),new V(0,h/2,0),new V().crossVectors(right,up).multiplyScalar(d/2),color,facade)
  }
  bar(a:V3,b:V3,size:number,color:number,depth=size){
    const y=b.clone().sub(a).multiplyScalar(.5)
    const x=new V().crossVectors(y,(Math.abs(y.y)<y.length()*.95?up:south)).normalize()
    const z=new V().crossVectors(x,y).normalize()
    this.box(a.clone().add(y),x.multiplyScalar(size/2),y,z.multiplyScalar(depth/2),color)
  }
  mesh(mat:T.Material){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.color,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setIndex(this.index)
    if(!(mat instanceof T.MeshBasicMaterial))g.computeVertexNormals()
    const mesh=new T.Mesh(g,mat)
    g.computeBoundingSphere()
    return mesh
  }
}

// Group by district and material. Frustum culling can now discard whole
// blocks, while tiny details do not each cost a GPU draw.
export class Districts {
  tables=new Map<number,Faces>()
  at(p:V3){
    const cell=cellId(p.x,p.z,146)
    let batch=this.tables.get(cell)
    if(!batch){batch=new Faces();this.tables.set(cell,batch)}
    return batch
  }
  add(group:T.Group,mat:T.Material,shadows=false){
    for(const b of this.tables.values()){
      if(!b.index.length)continue
      const mesh=b.mesh(mat)
      mesh.castShadow=shadows;mesh.receiveShadow=shadows
      group.add(mesh)
    }
    this.tables.clear()
  }
}
