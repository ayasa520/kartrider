import * as T from 'three'
import {clamp,rng} from './mesh'
import {texture,type Finish} from './materials'
import scree from '../../assets/art/gravel.webp'

export type Floor=Finish|'asphalt'

// A seamless aggregate field in physical space. RG is the tangent slope,
// B the local height, A the mineral porosity. Build it once and reuse
// at different densities on packed earth, frost and tarmac.
function composite(){
  const n=512,rand=rng(47124)
  const heights=new Float32Array(n*n),absorb=new Float32Array(n*n)
  const pixels=new Uint8Array(n*n*4)
  const pos=(i:number,j:number)=>(i&(n-1))+(j&(n-1))*n
  for(let k=0;k<n*n;k++){
    heights[k]=.27+rand()*.24
    absorb[k]=.29+rand()*.68
  }
  for(let i=0;i<10700;i++){
    const x=rand()*n,y=rand()*n
    const dx=1+rand()**4*6,dz=dx*(.4+rand()*.7)
    const t=rand()*Math.PI,c=Math.cos(t),s=Math.sin(t)
    const top=.42+.52*rand(),pores=.09+rand()*.6
    const r=Math.ceil(Math.max(dx,dz))
    for(let j=Math.floor(y)-r;j<y+r;j++)for(let k=Math.floor(x)-r;k<x+r;k++){
      const u=(c*(k-x)+s*(j-y))/dx,v=(-s*(k-x)+c*(j-y))/dz
      const d=u*u+v*v
      if(d>1)continue
      const f=pos(k,j)
      heights[f]=Math.max(heights[f],top-.24*d)
      absorb[f]=pores
    }
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=j*n+i
    const dx=heights[pos(i-1,j)]-heights[pos(i+1,j)]
    const dz=heights[pos(i,j-1)]-heights[pos(i,j+1)]
    pixels[k*4]=clamp(.5+dx*.89)*255
    pixels[k*4+1]=clamp(.5+dz*.89)*255
    pixels[k*4+2]=heights[k]*255
    pixels[k*4+3]=absorb[k]*255
  }
  const t=new T.DataTexture(pixels,n,n)
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipMapLinearFilter
  t.generateMipmaps=true
  t.anisotropy=4
  t.needsUpdate=true
  t.userData.shared=true
  return t
}
export const particles=composite()
export function gravel(){
  const image=texture(scree)
  image.wrapS=image.wrapT=T.MirroredRepeatWrapping
  return image
}
export function roadDetail(kind:Floor){
  const soil=kind==='soil',sand=kind==='silt'||kind==='dune'
  const offroad=soil||sand
  const stone=kind==='stone'||kind==='sandstone'
  const asphalt=kind==='asphalt'
  const cold=kind==='ice'||kind==='snow'
  const size=asphalt?1.78:offroad?3.21:2.1
  const amplitude=asphalt?.121:soil?.284:sand?.192:cold?.076:.108
  return `
    float metres=length(vGround-cameraPosition);
    float nearField=1.-smoothstep(10.,43.,metres);
    vec4 grit=texture2D(surfaceGrain,vGround.xz/${size});
    float finer=(grit.b-.477)*nearField;
    float saturation=clamp(wet*(.73+.54*grit.a),0.,1.);
    vec2 uneven=(grit.rg-.5)*${amplitude}*nearField*(1.-.962*water);
    vec3 bumpWorld=vec3(uneven.x,0.,uneven.y);
    float verge=min(vCross.y+vCross.x,vCross.z-vCross.x);
    float variation=texture2D(puddles,poolUV*vec2(1.27,1.58)+.4).r;
    float edgeFade=1.-smoothstep(-.24,2.36,verge+(variation-.5)*2.15);
    // Large irregular patches stay legible when coarse mip levels take over.
    float blanket=.6*variation+.4*texture2D(puddles,poolUV*.33).r;
    diffuseColor.rgb*=1.+(blanket-.52)*${asphalt?'.36':'.54'};
    diffuseColor.rgb*=1.+finer*${offroad?'.45':'.22'};
    diffuseColor.rgb*=1.-.17*edgeFade;
    ${offroad?`
      vec2 closeUv=mat2(.373,.177,-.177,.373)*vGround.xz;
      vec3 toEye=normalize(cameraPosition-vGround);
      closeUv-=toEye.xz*grit.b*.006*nearField;
      vec3 rawChip=texture2D(aggregate,closeUv).rgb;
      float chip=dot(rawChip,vec3(.27,.54,.19));
      float chips=smoothstep(.235,.555,chip)*nearField;
      float shoulder=clamp((variation-.37)*.74+edgeFade,0.,1.);
      vec3 gravel=rawChip*vec3(${soil?'1.04,.903,.76':'1.88,1.43,.91'});
      float crushed=mix(${soil?'.34':'.148'},.86,shoulder);
      diffuseColor.rgb=mix(diffuseColor.rgb,gravel,nearField*crushed);
      diffuseColor.rgb*=1.+(chip-.21)*nearField*.61;
      diffuseColor.rgb*=1.-.12*nearField*grit.a*wet;
      water*=1.-.57*chips;
      ${soil?`
        vec2 mixUv=vGround.xz*.244;
        vec2 gradientX=dFdx(mixUv)*.48,gradientY=dFdy(mixUv)*.48;
        vec2 turfUv=vec2(.51,.51)+.48*(1.-abs(mod(mixUv,2.)-1.));
        vec3 turf=textureGrad(map,turfUv,gradientX,gradientY).rgb;
        float terrace=verge+1.85*(variation-.5)+1.11*(depression-.5)+.43*finer;
        float moss=1.-smoothstep(-1.2,1.31,terrace);
        diffuseColor.rgb=mix(diffuseColor.rgb,turf*vec3(.66,.79,.55),moss*.89);
        water*=1.-.85*moss;
      `:''}
    `:''}
    ${asphalt?`
      float aggregateWear=texture2D(surfaceGrain,vGround.xz*.087).a;
      float pigment=smoothstep(.37,.59,blanket)*smoothstep(.44,.91,aggregateWear);
      diffuseColor.rgb*=1.-.23*pigment-.11*edgeFade;
      float band=abs(abs(vCross.x)-.72+sin(vGround.z*.216+vGround.x*.032)*.212);
      diffuseColor.rgb*=1.-(1.-smoothstep(.0,.32,band))*.082*variation;
    `:''}
    ${stone?`
      float groove=1.-smoothstep(.019,.151,diffuseColor.g);
      diffuseColor.rgb*=1.-.32*groove;
      water=max(water,wet*.55*groove);
    `:''}
    ${cold?`
      float frost=smoothstep(.38,.72,variation)*saturation*.38;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.59,.76,.88),frost);
    `:''}
  `
}
