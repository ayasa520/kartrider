import * as T from 'three'
import panorama from '../../assets/art/bay.webp'
import weatherURL from '../../assets/art/weather.webp'
import moor from '../../assets/art/upland.webp'
import asphaltURL from '../../assets/art/tarmac.webp'
import {rng,clamp} from './mesh'

export const pavement=load(asphaltURL)
export const coast=load(panorama)
function load(url:string){
  const t=new T.TextureLoader().load(url)
  t.colorSpace=T.SRGBColorSpace
  t.anisotropy=8
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.userData.shared=true
  return t
}

// A linear HDR light probe. Broad cloud reflections and fine vertical breaks
// in a low skyline give clearcoat, polished aluminium and glass different reads.
function lightProbe(){
  const w=768,h=384, data=new Uint16Array(w*h*4)
  const rand=rng(41)
  const skyline=Array.from({length:128},()=>rand()**1.6*.27+.023)
  for(let i=0;i<w;i++){
    const a=i/w*Math.PI*2
    const line=skyline[Math.floor(i/6)]+.018*Math.cos(131*a)+.1*Math.max(0,Math.cos(3*a))
    for(let j=0;j<h;j++){
      const y=Math.sin((j/h-.5)*Math.PI)
      let r=.12,g=.122,b=.128
      if(y>0){
        const v=(1-y)**3
        r=.21+1.42*v;g=.48+1.27*v;b=.94+1.04*v
        if(y<line&&Math.sin(7*a)>-.23){
          r=.039;g=.065;b=.084
          if(i%6<1||j%12===0){r+=.18;g+=.24;b+=.34}
        }
        const st=Math.cos(9*a+y*2)+Math.cos(a*3)
        if((y>.31&&y<.41&&st>-.5)||(y>.69&&y<.737&&Math.sin(a*5)<-.32)){
          r+=2.8;g+=2.74;b+=2.69
        }
        const spot=55*Math.exp(-((Math.cos(a-.23)-1)**2*400+(y-.6)**2*250))
        r+=spot;g+=spot*.91;b+=spot*.75
      }else{
        const h=clamp((y+.18)/.2)
        r+=h*.13;g+=h*.146;b+=h*.19
        if(y>-.12&&y<-.094&&Math.sin(a*3)<.11){r+=1.02;g+=1.02;b+=1.04}
      }
      const p=(j*w+i)*4
      data[p]=T.DataUtils.toHalfFloat(r)
      data[p+1]=T.DataUtils.toHalfFloat(g)
      data[p+2]=T.DataUtils.toHalfFloat(b)
      data[p+3]=T.DataUtils.toHalfFloat(1)
    }
  }
  const t=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType)
  t.mapping=T.EquirectangularReflectionMapping
  t.magFilter=t.minFilter=T.LinearFilter
  t.needsUpdate=true
  return t
}
export function daylight(renderer:T.WebGLRenderer,scene:T.Scene){
  renderer.outputColorSpace=T.SRGBColorSpace
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=.96
  scene.background=new T.Color(0xb8dcfe)
  scene.fog=new T.FogExp2(0xbbd4e4,.0048)
  const sun=new T.DirectionalLight(0xffefcf,3.2)
  sun.position.set(64,86,50)
  const fill=new T.HemisphereLight(0xcde9ff,0xcabcae,.88)
  scene.add(sun,fill)
  scene.environment=lightProbe()
  scene.environmentIntensity=.85
  const sky=new T.Mesh(new T.SphereGeometry(1,38,20),new T.ShaderMaterial({
    uniforms:{picture:{value:coast},offset:{value:.14},weather:{value:load(weatherURL)},
      highland:{value:0},upland:{value:load(moor)},downpour:{value:0},
      cloud:{value:0},sunset:{value:0},haze:{value:new T.Color()},veil:{value:0},phase:{value:0}},
    depthWrite:false,side:T.BackSide,toneMapped:false,
    vertexShader:`
      varying vec3 vDir;
      void main(){
        vDir=position;
        vec4 q=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=q.xyww;
      }
    `,
    fragmentShader:`
      varying vec3 vDir;
      uniform sampler2D picture,upland;
      uniform float highland,downpour;
      uniform float offset,cloud,sunset,phase,veil;
      uniform sampler2D weather;
      uniform vec3 haze;
      void main(){
        vec3 d=normalize(vDir);
        float turn=atan(d.z,d.x)*.15915494309189535;
        float u=turn*2.+offset;
        u=1.0-abs(mod(u,2.)-1.);
        float h=asin(d.y);
        float v=.248+h*1.02;
        vec3 c=texture2D(picture,vec2(clamp(u,.002,.998),clamp(v,.01,.99))).rgb;
        c=mix(c,vec3(.016,.119,.384),smoothstep(.82,1.26,v));
        // atan wraps from +0.5 to -0.5 turns at the west meridian.
        // A mirrored tile spans two units. All sky layers must cover an
        // integer number of those periods, even while the clouds move.
        float s=1.-abs(mod(turn*4.+.366+phase,2.)-1.);
        float level=clamp(.027+h*.691,.003,.492);
        vec3 storm=texture2D(weather,vec2(s,.5+level)).rgb;
        vec3 dusk=texture2D(weather,vec2(s,level)).rgb;
        storm=mix(storm,vec3(.086,.13,.2),smoothstep(.75,1.35,h));
        dusk=mix(dusk,vec3(.033,.084,.195),smoothstep(.64,1.31,h));
        float blend=smoothstep(-.052,.107,h);
        c=mix(c,storm,cloud*(.63+.37*blend));
        c=mix(c,dusk,sunset*(.53+.47*blend));
        c=mix(c,haze,(.17+.54*cloud)*(1.-smoothstep(-.028,.134,h)));
        c=mix(c,haze,veil*(.24+.76*(1.-smoothstep(-.21,.28,h))));
        float angle=1.-abs(mod(turn*2.+.775+phase*.043,2.)-1.);
        // Only sample clouds above the native skyline on the original
        // circuits. Mountain silhouettes belong to the alternate set.
        float altitude=mix(.486+max(0.,h)*.67,.214+h*1.22,highland);
        vec2 hillUV=vec2(clamp(angle,.002,.998),clamp(altitude,.006,.997));
        vec3 range=textureLod(upland,hillUV,1.36).rgb;
        float mountain=smoothstep(.091,.58,dot(range,vec3(.3,.61,.09)));
        range*=mix(.89,3.55,mountain);
        float farVeil=1.-smoothstep(-.043,.165,h);
        range=mix(range,mix(haze,vec3(.249,.263,.252),.41),(.48+.48*farVeil)*(1.-mountain*.86));
        range=mix(range,haze,1.-smoothstep(-.022,.058,h));
        float regional=mix(smoothstep(.019,.131,h)*.85,1.,highland);
        c=mix(c,range,clamp(downpour*regional+.13*highland,0.,1.));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }
    `,
  }))
  sky.frustumCulled=false;sky.renderOrder=200
  scene.add(sky)
  return {sky,sun,fill}
}
