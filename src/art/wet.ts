import * as T from 'three'
import {RoadMirrors} from './mirrors'
import type {RoadLine} from './route'
import type {Race} from '../engine/core.js'
import type {WeatherState} from './weather'
import {rng,clamp,mix,smooth} from './mesh'
import {particles,gravel,roadDetail,type Floor} from './relief'

// Tire spray and the pavement shader sample the same tileable depression
// field. Texel centres and linear interpolation match WebGL on both axes.
export class Pools{
  readonly size=192
  readonly period=47
  readonly pixels=new Uint8Array(this.size**2*4)
  readonly map=new T.DataTexture(this.pixels,this.size,this.size,T.RGBAFormat)
  constructor(){
    const n=this.size,rand=rng(67412)
    const noise=(k:number)=>{
      const samples=Array.from({length:k*k},rand)
      return (x:number,y:number)=>{
        const i=Math.floor(x*k),j=Math.floor(y*k),u=smooth(x*k-i),v=smooth(y*k-j)
        const at=(i:number,j:number)=>samples[(i%k)+(j%k)*k]
        return mix(mix(at(i,j),at(i+1,j),u),mix(at(i,j+1),at(i+1,j+1),u),v)
      }
    }
    const [a,b,c,d]=[6,11,28,59].map(noise)
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const k=4*(j*n+i)
      const x=i/n,y=j/n
      const broad=.52*a(x,y)+.268*b(x,y)+.138*c(x,y)+.074*d(x,y)
      this.pixels[k]=Math.round(clamp(.5+(broad-.5)*1.33)*255)
      this.pixels[k+1]=Math.round(rand()*255)
      this.pixels[k+2]=Math.round(rand()*255)
      this.pixels[k+3]=255
    }
    const t=this.map
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.magFilter=t.minFilter=T.LinearFilter
    t.userData.shared=true
    t.needsUpdate=true
  }
  depth(x:number,z:number,wet:number,normalY=1){
    const n=this.size,p=this.period
    const u=x/p*n-.5,v=z/p*n-.5
    const i=Math.floor(u),j=Math.floor(v),dx=u-i,dy=v-j
    const at=(i:number,j:number)=>this.pixels[(((j%n+n)%n)*n+((i%n+n)%n))*4]/255
    const value=mix(mix(at(i,j),at(i+1,j),dx),mix(at(i,j+1),at(i+1,j+1),dx),dy)
    const retained=1-.52*smooth((1-normalY-.002)/.163)
    return smooth((value+wet*.34-.884)/.158)*wet*retained
  }
}
const reflectionMath=`
  uniform sampler2D reflected,reflectedNext;
  uniform samplerCube rainProbe;
  uniform float probeWeight;
  uniform mat4 reflectedView,nextView;
  uniform vec4 roadPlane,nextPlane;
  uniform int mirrorCount;

  uniform float nextActive;
  // A short rounded transition in the optics only. Equal distance to both
  // planes defines the hinge, independently of which one the car is on.
  float gradeBlend(vec3 p){
    if(mirrorCount<2)return 0.;
    float here=abs(dot(roadPlane,vec4(p,1.)));
    float there=abs(dot(nextPlane,vec4(p,1.)));
    float turn=length(roadPlane.xyz-nextPlane.xyz);
    float width=.06+min(turn*5.7,1.84);
    return smoothstep(-width,width,here-there);
  }
  float fitSurface(vec3 p,vec3 n){
    vec4 pt=vec4(p,1.);
    float err=abs(dot(roadPlane,pt))+.72*length(roadPlane.xyz-n);
    if(mirrorCount>1)err=min(err,abs(dot(nextPlane,pt))+.72*length(nextPlane.xyz-n));
    return mirrorCount==0?0.:1.-smoothstep(.042,.57,err);
  }
  vec3 filmNormal(vec3 n,float blend,float fit){
    if(mirrorCount<2||fit<=.0)return n;
    return normalize(mix(n,mix(roadPlane.xyz,nextPlane.xyz,blend),fit));
  }
  vec3 streakReflection(sampler2D target,vec2 uv,vec2 blur){
    vec3 c=textureLod(target,uv,0.).rgb*.37;
    c+=(textureLod(target,uv+blur,0.).rgb+textureLod(target,uv-blur,0.).rgb)*.22;
    c+=(textureLod(target,uv+blur*1.87,0.).rgb+textureLod(target,uv-blur*1.87,0.).rgb)*.095;
    return c;
  }
  vec3 projectedWater(sampler2D target,vec4 screen,vec3 background,vec2 wave,vec2 blur){
    vec2 q=.5+.5*screen.xy/max(.001,screen.w)+wave;
    vec2 valid=min(q,1.-q);
    float fade=smoothstep(.001,.058,valid.x)*smoothstep(.001,.063,valid.y);
    return mix(background,streakReflection(target,q,blur),fade);
  }
  // Where neither local plane fits, retain a rough sky/skyline reflection
  // from the same live cube as the clearcoat. The wet film never depends
  // on wheel contact, the quality preset or the edge of a render target.
  vec3 roadRadiance(vec3 pos,vec3 surface,vec2 wave,vec2 blur,float water,float rain,float blend,float fit){
    vec3 ray=reflect(normalize(pos-cameraPosition),surface);
    ray.xy+=wave*1.3;
    vec3 overcast=mix(vec3(.208,.256,.291),vec3(.68,.74,.78),smoothstep(-.17,.24,ray.y));
    vec3 sky=mix(vec3(.32,.54,.82),overcast,.36+.64*rain);
    vec3 sampleColor=textureLod(rainProbe,ray,2.85-water*1.88).rgb;
    vec3 environment=mix(sky,sampleColor,probeWeight*.91);
    if(fit<.001)return environment;
    vec3 here=environment,there=environment;
    if(blend<.999)here=projectedWater(reflected,reflectedView*vec4(pos,1.),environment,wave,blur);
    if(blend>.001&&nextActive>.5)there=projectedWater(reflectedNext,nextView*vec4(pos,1.),environment,wave,blur);
    return mix(environment,mix(here,there,blend),fit);
  }
`

export class WetRoad{
  readonly pools=new Pools()
  readonly mirrors=new RoadMirrors()
  private ground:T.Mesh[]=[]
  private uniforms={
    puddles:{value:this.pools.map},dampness:{value:0},rainfall:{value:0},clockS:{value:0},
    ...this.mirrors.uniforms,
    powder:{value:0},axle:{value:new T.Vector3()},heading:{value:new T.Vector3()},
    sideDir:{value:new T.Vector3()},lamps:{value:new T.Vector3()},
  }
  reset(){this.ground.length=0;this.mirrors.reset()}
  attach(mesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>,exposure:number[],kind:Floor){
    const soil=kind==='soil'||kind==='silt'||kind==='dune'
    this.ground.push(mesh)
    const mat=mesh.material
    const prev=mat.onBeforeCompile
    const key=mat.customProgramCacheKey()+(soil?'-soil':'-paving')
    mat.customProgramCacheKey=()=>key
    mesh.geometry.setAttribute('roadData',new T.Float32BufferAttribute(exposure,4))
    mat.onBeforeCompile=(shader,gl)=>{
      prev.call(mat,shader,gl)
      Object.assign(shader.uniforms,this.uniforms)
      shader.uniforms.surfaceGrain={value:particles}
      if(soil)shader.uniforms.aggregate={value:gravel()}
      shader.vertexShader='attribute vec4 roadData; varying vec3 vGround,vCross; varying float vOpen;\n'+
        shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vGround=(modelMatrix*vec4(position,1.)).xyz;
        vOpen=roadData.x;
        vCross=roadData.yzw;`)
      shader.fragmentShader=`
        varying vec3 vGround,vCross;
        varying float vOpen;
        uniform sampler2D puddles,surfaceGrain,aggregate;
        uniform float dampness,rainfall,clockS,mirrorStrength,powder;
        uniform vec3 axle,heading,sideDir,lamps;
        ${reflectionMath}
      `+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 poolUV=vGround.xz/${this.pools.period}.;
        float depression=texture2D(puddles,poolUV).r;
        vec3 surface=normalize(cross(dFdx(vGround),dFdy(vGround)));
        if(surface.y<0.)surface=-surface;
        float facing=surface.y;
        float transition=gradeBlend(vGround);
        float fit=fitSurface(vGround,surface);
        vec3 optics=filmNormal(surface,transition,fit);
        float wet=dampness*vOpen*(.55+.45*smoothstep(.72,.99,facing));
        float water=wet*smoothstep(.884,1.042,depression+wet*.34);
        // Drain deeper pools gradually on a grade. Rain still leaves a
        // continuous sheet of water, streaked along the fall line.
        float grade=smoothstep(.002,.165,1.-facing);
        water*=1.-.52*grade;
        ${roadDetail(kind)}
        float groundPowder=powder*vOpen*smoothstep(.21,.91,depression);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.68,.82),groundPowder*.73);
        diffuseColor.rgb*=1.-wet*${soil?'.52':kind==='asphalt'?'.62':'.36'}-water*.18;
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,mix(${soil?'.685':'.486'},.216,water),wet);
        roughnessFactor=clamp(roughnessFactor+(.54-grit.a)*(.21+.25*saturation)*nearField*(1.-water),.132,.984);
      `).replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        // Screen derivatives of the visible aggregate provide micro relief.
        // Fade it as it is submerged below a continuous water surface.
        float mineral=dot(diffuseColor.rgb,vec3(.28,.58,.14));
        vec2 gradient=vec2(dFdx(mineral),dFdy(mineral));
        normal=normalize(normal+mat3(viewMatrix)*bumpWorld-vec3(gradient,0.)*mix(${soil?'2.4':'1.67'},.23,water));
      `).replace('#include <opaque_fragment>',`
        vec3 delta=vGround-axle;
        float zAlong=dot(delta,heading);
        float lateral=abs(dot(delta,sideDir));
        float groundDistance=abs(dot(delta,cross(heading,sideDir)));
        // The overcast sky in the live mirror supersedes the sunny HDR
        // highlight on soaked ground. Clay retains very little sharp gloss.
        vec3 glint=totalSpecular/(1.+totalSpecular*${soil?'20.':'7.'});
        outgoingLight=totalDiffuse+mix(totalSpecular,glint,max(wet,${soil?'.85':'.23'}))+totalEmissiveRadiance;
        if(wet>.005){
          vec2 grain=texture2D(puddles,poolUV*4.91).gb-.5;
          vec2 field=mat2(1.351,.65,-.65,1.351)*vGround.xz;
          vec2 randomness=texture2D(puddles,(floor(field)+.5)/192.).gb;
          vec2 cell=fract(field)-.5+(randomness-.5)*.32;
          float seed=randomness.x;
          float cycle=fract(clockS*1.58+seed*16.);
          float radial=length(cell);
          float ripples=sin((radial-cycle*.47)*68.)*(1.-smoothstep(.0,.094,abs(radial-cycle*.42)));
          ripples*=rainfall*(1.-cycle)*(1.-smoothstep(.26,.35,radial))*smoothstep(.29,.39,seed);
          vec3 filmN=normalize(normal+mat3(viewMatrix)*(optics-surface));
          float angle=clamp(abs(dot(filmN,normalize(vViewPosition))),.0,1.);
          float grazing=1.-angle;
          float gloss=mix(.022,.0101,water)*(.69+angle*1.39);
          vec2 undulation=texture2D(puddles,poolUV*1.7).gb-.5;
          vec2 breakup=mix(grain,undulation,.19)+(grit.rg-.5)*1.76;
          vec2 wave=breakup*vec2(.67,1.97)*gloss+cell*ripples*.047;
          vec2 blur=vec2(.00048,.012)*(.96-water*.79)*(.52+angle);
          if(grade>.001){
            vec2 along=surface.xz*inversesqrt(max(.001,dot(surface.xz,surface.xz)));
            vec2 fall=vec2(dot(vGround.xz,along),dot(vGround.xz,vec2(-along.y,along.x)));
            vec2 flow=texture2D(puddles,(fall*vec2(1.99,14.)-vec2(1.86*clockS,0.))/192.).gb-.5;
            wave+=flow*grade*rainfall*vec2(.004,.009);
          }
          vec3 mirror=roadRadiance(vGround,optics,wave,blur,water,rainfall,transition,fit);
          float fresnel=pow(grazing,3.8);
          float film=wet*${soil?'(.054+.106*fresnel)':kind==='asphalt'?'(.065+.352*fresnel)': '(.061+.243*fresnel)'};
          float k=mix(film,.169+fresnel*.49,water);
          k*=.97-.47*nearField*(1.-grit.b)*(.93-.49*water);
          mirror*=.68+.16*grit.b;
          outgoingLight=mix(outgoingLight,mirror,k*mix(.94,mirrorStrength,float(mirrorCount>0)));
          outgoingLight+=vec3(.36,.46,.59)*water*abs(ripples)*.18;
        }
        float nearCar=(1.-smoothstep(.10,1.12,groundDistance))*lamps.z;
        if(nearCar>.002&&lateral<10.&&zAlong>-8.&&zAlong<24.){
          // Soft contact occlusion on the actual triangles follows the
          // driver over crowns and inclines, independent of direct sunlight.
          vec2 outside=max(vec2(lateral,abs(zAlong))-vec2(.56,1.23),0.);
          float contact=1.-smoothstep(.015,.49,length(outside));
          outgoingLight*=1.-contact*.76*nearCar;
          if(zAlong>1.39){
            float spread=.44+.21*zAlong;
            vec2 beam=vec2((lateral-.59)/spread,(zAlong-5.)*.103);
            float head=exp(-dot(beam,beam))*smoothstep(1.39,3.4,zAlong);
            outgoingLight+=(totalDiffuse+.028)*head*lamps.x*nearCar*vec3(.89,.95,1.);
          }else if(zAlong< -1.4){
            float band=(lateral-.493)/(.29-zAlong*.062);
            float red=exp(-band*band-abs(zAlong+1.85)*1.37);
            outgoingLight+=vec3(.23,.005,.002)*lamps.y*nearCar*red*(.18+wet*.62);
          }
        }
        #include <opaque_fragment>
      `)
    }
  }
  reflect(gl:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,r:Race,line:RoadLine,w:WeatherState,budget:number,resolution:number){
    const u=this.uniforms
    u.dampness.value=w.wet
    u.rainfall.value=w.current.rain
    u.clockS.value=w.seconds
    u.powder.value=w.current.snow
    u.axle.value.copy(r.body.position)
    u.heading.value.copy(r.body.forward)
    u.sideDir.value.copy(r.body.right)
    const darkness=clamp(.63*w.current.cloud+.4*w.current.sunset+1-w.exposure)
    u.lamps.value.set(darkness*1.67,r.braking?1.06:.105+.18*darkness,r.visible?1:0)
    this.mirrors.update(gl,scene,camera,r,line,w,this.ground,budget,resolution)
  }
}
