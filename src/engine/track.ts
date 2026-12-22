import { inflateSync, strFromU8 } from 'fflate'
import catalog from '../../assets/tracks.json'
export const tracks = catalog
export type TrackInfo = typeof tracks[number]
export type Vec = { x:number, y:number, z:number }
export interface Frame { position:Vec, forward:Vec, up:Vec }
interface Gate { triangles:Vec[][], normal:Vec, final:boolean, name:string }
interface Edge { gate:Gate, section:number }
export interface Section {
  sequenceIndex:number, frames:Frame[], length:number, surface:string, outgoing:Edge[], incoming:Edge[]
}
type Attribute = {name:string,value:string}
export interface Triangle {
  a:Vec, b:Vec, c:Vec, normal:Vec, auxiliaryDirection:Vec
  roadDescriptor: {road:{attributes:Attribute[],text:string,children:unknown[]}}
}
export interface Road {
  id:string, laps:number, firstSection:number, lastSection:number, start:Frame
  sections:Section[], collisionTriangles:Triangle[]
}

export function decodeTrack(packed: Uint8Array): Road {
  const bytes = inflateSync(packed)
  const offset = new DataView(bytes.buffer,bytes.byteOffset).getUint32(0,true)
  const data = JSON.parse(strFromU8(bytes.subarray(4,offset)),(_k,v)=>v==='~neg0'?-0:v)
  const descriptors = (data.attributes as Attribute[][]).map(attributes=>({road:{attributes,text:'',children:[]}}))
  const f = new Float32Array(bytes.buffer,bytes.byteOffset+offset,(bytes.byteLength-offset)/4)
  const vec = (k:number) => ({x:f[k],y:f[k+1],z:f[k+2]})
  const collisionTriangles:Triangle[] = []
  for(let i=0;i<f.length;i+=16){
    collisionTriangles.push({a:vec(i),b:vec(i+3),c:vec(i+6),normal:vec(i+9),
      auxiliaryDirection:vec(i+12),roadDescriptor:descriptors[f[i+15]]})
  }
  const info=tracks.find(t=>t.id===data.id)
  if(!info || info.triangles!==collisionTriangles.length || data.sections.length!==info.sections) throw Error('赛道数据不完整')
  return {...data,collisionTriangles}
}
