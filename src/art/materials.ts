import * as T from 'three'
import woodland from '../../assets/art/woodland.webp'
import glacier from '../../assets/art/glacier.webp'
import sahara from '../../assets/art/sahara.webp'
import empire from '../../assets/art/heritage.webp'
import alpine from '../../assets/art/alpine.webp'
import polar from '../../assets/art/polar.webp'
import dunes from '../../assets/art/dunes.webp'
import {coast} from './daylight'
import details from '../../assets/art/details.webp'
import hillside from '../../assets/art/brae.webp'

// A material atlas contains four independent scans. Texture coordinates repeat
// within one cell. The small inset keeps WebP edge pixels out of adjacent cells.
const families={forest:woodland,ice:glacier,desert:sahara,china:empire,details,hill:hillside}
const skies={forest:alpine,ice:polar,desert:dunes,china:alpine}
type Family=keyof typeof families
const sources=new Map<string,T.Texture>()
export const texture=(url:string)=>{
  let image=sources.get(url)
  if(!image){
    image=new T.TextureLoader().load(url)
    image.colorSpace=T.SRGBColorSpace
    image.anisotropy=6
    image.userData.shared=true
    sources.set(url,image)
  }
  return image
}
export function theme(id:string){
  return id.split('_')[0] as keyof typeof skies|'village'
}
export function panorama(id:string){
  const name=theme(id)
  return name==='village'?coast:texture(skies[name])
}
export type Finish='slate'|'concrete'|'scree'|'turf'|'bark'|'endgrain'|'lotus'|'lapis'|'soil'|'grass'|'cliff'|'wood'|'silt'|'dune'|'bluff'|'sandstone'|'ice'|'snow'|'glacier'|'igloo'|'rubber'|'stone'|'loess'|'tiles'
const swatch:Record<Finish,[Family,number,number,number]>={
  slate:['hill',0,.735,0xeaeaea],scree:['hill',1,.79,0xe3d8c6],turf:['hill',2,.89,0xe4e0ce],concrete:['hill',3,.658,0xd3d1c9],
  lotus:['details',0,.52,0xffe4bb],lapis:['details',1,.44,0xffedc6],bark:['details',2,.94,0xf5e0cb],endgrain:['details',3,.88,0xe7b978],
  soil:['forest',0,.92,0xcdb899],grass:['forest',1,.97,0xe0e6c1],cliff:['forest',2,.91,0xffefdc],wood:['forest',3,.78,0xe5c293],
  silt:['desert',0,.89,0xefd7ae],dune:['desert',1,.89,0xf8dfbd],bluff:['desert',2,.87,0xffe5c0],sandstone:['desert',3,.78,0xead3b0],
  ice:['ice',0,.275,0x98c9dd],snow:['ice',1,.79,0xd7effc],glacier:['ice',2,.38,0xb2eaff],igloo:['ice',3,.46,0xc5e8ff],
  rubber:['china',0,.9,0xd3ced3],stone:['china',1,.7,0xe6d5c3],loess:['china',2,.92,0xeebb98],tiles:['china',3,.56,0xcaccd0],
}
export function finish(id:Finish,tint?:number){
  const [set,tile,roughness,color]=swatch[id]
  const material=new T.MeshStandardMaterial({
    map:texture(families[set]),roughness,metalness:id==='ice'?.13:.015,
    vertexColors:true,color:tint??color,side:T.DoubleSide,
  })
  const x=(tile%2)*.5+.009
  const y=tile>=2?.009:.509
  const grain=id==='soil'||id==='grass'||id==='silt'||id==='snow'||id==='ice'||id==='rubber'
  const reflective=id==='ice'||id==='glacier'
  material.customProgramCacheKey=()=>id
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 cellOrigin=vec2(${x},${y});
      vec2 folded=vec2(1.)-abs(mod(vMapUv,2.)-1.);
      vec2 gradX=clamp(dFdx(vMapUv)*.482,vec2(-.012),vec2(.012));
      vec2 gradY=clamp(dFdy(vMapUv)*.482,vec2(-.012),vec2(.012));
      vec3 albedo=textureGrad(map,cellOrigin+.482*folded,gradX,gradY).rgb;
      ${grain?`
      mat2 twist=mat2(.42,.91,-.91,.42);
      vec2 second=vec2(1.)-abs(mod(twist*vMapUv*.397+vec2(.318,.76),2.)-1.);
      vec3 irregular=textureGrad(map,cellOrigin+.482*second,gradX*.397,gradY*.397).rgb;
      albedo=mix(albedo,irregular,.29);
      `:''}
      diffuseColor.rgb*=albedo;
    `)
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+(albedo.g-.35)*${reflective?'.37':'.16'},.14,1.);
    `)
  }
  return material
}
