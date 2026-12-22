import * as T from 'three'
import type {Supercar} from './car'
import type {WeatherState} from './weather'
import {rng,texture,clamp} from './mesh'

// One tile in body space. R stores fine grit, G the irregular fringes of
// thrown clay, B the convex caps of beads on clearcoat. Unlike a screen-space
// overlay the deposits travel with the panel, including during a drift.
function sprayMap(){
  const random=rng(91213)
  const size=512
  const map=texture(size,size,g=>{
    g.fillStyle='#000'
    g.fillRect(0,0,size,size)
    g.globalCompositeOperation='lighter'
    for(const [count,radius,channel] of [[3400,2,0],[185,10,1],[1700,3.2,2]]){
      for(let i=0;i<count;i++){
        const r=(.38+random()**2)*radius,x=random()*size,y=random()*size
        const color=[0,0,0]
        color[channel]=Math.floor((.34+.66*random())*255)
        const rgb=color.join(',')
        for(const u of [x-size,x,x+size])for(const v of [y-size,y,y+size]){
          if(u+r<0||v+r<0||u-r>size||v-r>size)continue
          const grad=g.createRadialGradient(u,v,0,u,v,r)
          grad.addColorStop(0,'rgb('+rgb+')')
          grad.addColorStop(channel===2?.75:.62,'rgba('+rgb+',.75)')
          grad.addColorStop(1,'rgba('+rgb+',0)')
          g.fillStyle=grad
          g.fillRect(u-r,v-r,r*2,r*2)
        }
      }
    }
  },true)
  map.userData.shared=true
  return map
}
const flecks=sprayMap()

// Standard diffuse lighting still uses the convolved HDR environment.
// Sample a second, local cube for the sharper paint and window reflections.
// It is updated a face at a time, without rebuilding a PMREM each frame.
const radiance=T.ShaderChunk.envmap_physical_pars_fragment.replace(
  'return envMapColor.rgb * envMapIntensity;',`
  vec3 glossy=envMapColor.rgb*envMapIntensity;
  if(localLight>0.){
    vec3 live=textureLod(trackReflection,reflectVec,clamp(roughness*8.-.38,0.,5.)).rgb;
    glossy=mix(glossy,live*localLight,min(.91,.96-roughness*.41));
  }
  return glossy;`)

export class PaintWeather{
  private uniforms={
    trackReflection:{value:null as T.CubeTexture|null},
    localLight:{value:0},film:{value:new T.Vector4()},sprayMap:{value:flecks},
  }
  bind(material:T.MeshStandardMaterial,window=false){
    material.customProgramCacheKey=()=>window?'track-glass':'track-paint'
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,this.uniforms)
      shader.vertexShader='varying vec3 panel;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        panel=position;
      `)
      shader.fragmentShader=`
        varying vec3 panel;
        uniform vec4 film;
        uniform float localLight;
        uniform samplerCube trackReflection;
        uniform sampler2D sprayMap;
      `+shader.fragmentShader
      .replace('#include <envmap_physical_pars_fragment>',radiance)
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 metalUv=panel.xy+vec2(.74,-.67)*panel.z;
        vec3 spr=texture2D(sprayMap,metalUv*.81).rgb;
        vec3 coarse=texture2D(sprayMap,metalUv*vec2(.43,.57)+.35).rgb;
        float rain=film.x;
        float grime=mix(film.y,film.z,smoothstep(-.35,.35,panel.x));
        float rear=smoothstep(1.3,2.18,panel.z);
        float side=smoothstep(.32,.94,abs(panel.x));
        float height=1.-smoothstep(.13,.93,panel.y-.15*coarse.g);
        float thrown=height*(.22+side*.7+rear*.35)*smoothstep(-1.76,-.94,panel.z);
        float clay=smoothstep(.21,.8,grime*thrown*(.4+spr.r*5.+spr.g*2.+coarse.g*2.3+coarse.r*4.));
        clay=clamp(clay+grime*thrown*.27,0.,.925)*${window?'.06':'1.'};
        vec3 dirt=mix(vec3(.227,.132,.064),vec3(.075,.033,.013),rain);
        dirt=mix(dirt,vec3(.53,.64,.75),film.w);
        diffuseColor.rgb=mix(diffuseColor.rgb*(1.-rain*.046),dirt*(.8+coarse.g*.61),clay);
        float bead=clamp((spr.b+coarse.b*.76)*1.64,0.,1.)*rain;
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor*(1.-.37*rain),.77-.18*rain,clay);
      `)
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        metalnessFactor*=1.-clay;
      `)
      .replace('#include <clearcoat_normal_fragment_maps>',`
        #include <clearcoat_normal_fragment_maps>
        vec2 slope=vec2(dFdx(bead),dFdy(bead));
        vec3 waterNormal=vec3(-slope.x,-slope.y,0.)*.191;
        normal=normalize(normal+waterNormal);
        #ifdef USE_CLEARCOAT
          clearcoatNormal=normalize(clearcoatNormal+waterNormal);
        #endif
      `)
      .replace('#include <lights_physical_fragment>',`
        #include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat*=1.-clay*.94;
          material.clearcoatRoughness=mix(material.clearcoatRoughness,.046,rain);
        #endif
      `)
    }
  }
  apply(w:WeatherState,garage:boolean,cube:T.CubeTexture,boost:number){
    const u=this.uniforms
    u.trackReflection.value=cube
    u.localLight.value=garage?0:boost
    if(garage)u.film.value.set(0,0,0,0)
    else u.film.value.set(w.film,w.deposit[0],w.deposit[1],w.current.snow)
  }
}

const dirs=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
const order=[0,1,4,5,2,3]
// Foreground-only reflection probe. A 128 px cube with mipmaps costs less
// than a single full resolution RGBA frame, and works on WebGL2 mobile GPUs.
export class Reflections{
  readonly target=new T.WebGLCubeRenderTarget(128,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  private readonly cameras=dirs.map(([x,y,z])=>{
    const camera=new T.PerspectiveCamera(90,1,.17,155)
    camera.up.set(0,y?0:1,-y)
    camera.lookAt(x,y,z)
    return camera
  })
  private next=0
  private last=-1
  private blend=0
  private prev=new T.Vector3()
  get readiness(){return this.blend}
  reset(){this.last=-1;this.blend=this.next=0}
  size(width:number){
    if(this.target.width===width)return
    this.target.setSize(width,width)
    this.reset()
  }
  update(gl:T.WebGLRenderer,scene:T.Scene,car:Supercar,w:WeatherState,ms:number,garage:boolean){
    if(!garage&&w.dt>0){
      const interval=ms>32?.123:ms>21?.051:ms===0?0:.016
      if(w.seconds-this.last>=interval||this.last<0){
        const camera=this.cameras[order[this.next%6]]
        camera.position.copy(car.root.position)
        camera.position.y+=.88
        const gap=this.prev.distanceTo(camera.position)
        this.prev.copy(camera.position)
        const save=gl.getRenderTarget(),visible=car.root.visible,cast=gl.shadowMap.autoUpdate
        car.root.visible=false
        gl.shadowMap.autoUpdate=false
        try{
          gl.setRenderTarget(this.target,order[this.next%6])
          gl.render(scene,camera)
        }finally{
          gl.setRenderTarget(save)
          car.root.visible=visible
          gl.shadowMap.autoUpdate=cast
        }
        if(this.last>=0&&gap>32)this.blend=0
        this.next++
        this.last=w.seconds
      }
      if(this.next>=6)this.blend=clamp(this.blend+w.dt*4)
    }
    const boost=this.blend*(1.78-.28*w.current.cloud+.31*w.current.sunset)
    car.m.weather.apply(w,garage,this.target.texture,boost)
  }
}
