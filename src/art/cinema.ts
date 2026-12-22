import * as T from 'three'
import {clamp} from './mesh'
import type {Race} from '../engine/core.js'
import type {WeatherState} from './weather'

const fullscreen=`
  varying vec2 uvFilm;
  void main(){
    uvFilm=position.xy*.5+.5;
    gl_Position=vec4(position.xy,0.,1.);
  }
`
const prefix=`
  varying vec2 uvFilm;
  uniform sampler2D colorMap;
  uniform vec2 texel;
  float luma(vec3 c){ return dot(c,vec3(.252,.689,.059)); }
`
const lightPass=prefix+`
  uniform float cutoff;
  // Filter before taking the bright component. Multiple small regions in
  // the reduced image preserve thin headlamp strips and solar glints.
  vec3 highlight(vec2 delta){
    vec3 c=texture2D(colorMap,uvFilm+texel*delta).rgb;
    if(cutoff<0.)return min(c,vec3(1.78));
    float v=max(max(c.r,c.g),c.b);
    return min(c,vec3(7.))*(smoothstep(cutoff*.76,cutoff*1.8,v));
  }
  void main(){
    vec3 c=highlight(vec2(-1.,-1.))+highlight(vec2(1.,-1.))
          +highlight(vec2(1.,1.))+highlight(vec2(-1.,1.));
    gl_FragColor=vec4(c*.25,1.);
  }
`
const bloomPass=prefix+`
  void main(){
    vec3 c=.227027*texture2D(colorMap,uvFilm).rgb;
    vec2 a=texel*1.384615,b=texel*3.230769;
    c+=.316216*(texture2D(colorMap,uvFilm+a).rgb+texture2D(colorMap,uvFilm-a).rgb);
    c+=.07027*(texture2D(colorMap,uvFilm+b).rgb+texture2D(colorMap,uvFilm-b).rgb);
    gl_FragColor=vec4(c,1.);
  }
`
const develop=prefix+`
  uniform sampler2D depthMap,halation;
  uniform vec2 zPlanes;
  uniform mat4 previous,unproject;
  uniform vec3 viewer,carPosition,forward,lateral,roof;
  uniform float shutter,radius,cloud,warm,lighting;
  uniform int quality;

  float depthAt(vec2 p){
    float d=texture2D(depthMap,p).r;
    return zPlanes.x/(zPlanes.y-d);
  }
  vec3 worldAt(vec2 p,float d){
    vec4 world=unproject*vec4(p*2.-1.,d*2.-1.,1.);
    return world.xyz/world.w;
  }

  // Depth discontinuities throw off hardware derivatives. Bound the
  // result to avoid black fringes around wires and individual leaves.
  float contact(vec2 p,vec3 origin,vec3 n,float depth){
    float span=min(.78+.024*depth,2.85);
    float r=clamp(span*radius/depth,2.,42.);
    float sum=0.;
    const mat2 stepAngle=mat2(-.73737,.67549,-.67549,-.73737);
    vec2 dir=vec2(.949,.315);
    int samples=quality==2?10:5;
    for(int i=0;i<10;i++){
      if(i>=samples)break;
      vec2 q=p+dir*texel*(1.5+r*(float(i)+.27)/float(samples));
      dir=stepAngle*dir;
      vec3 delta=worldAt(q,texture2D(depthMap,q).r)-origin;
      float len=max(.001,length(delta));
      float factor=max(0.,dot(n,delta)/len-.106);
      sum+=factor*(1.-smoothstep(.02,span,len));
    }
    return clamp(1.-2.06*sum/float(samples),.47,1.);
  }

  // Edge-aware reconstruction of high contrast subpixel details. Work in
  // linear colour before performing a single display transform at the end.
  vec3 resolve(vec2 p,vec3 c){
    vec3 n=texture2D(colorMap,p+vec2(0.,texel.y)).rgb;
    vec3 s=texture2D(colorMap,p-vec2(0.,texel.y)).rgb;
    vec3 w=texture2D(colorMap,p-vec2(texel.x,0.)).rgb;
    vec3 e=texture2D(colorMap,p+vec2(texel.x,0.)).rgb;
    float a=luma(n),b=luma(s),d=luma(w),f=luma(e);
    float hi=max(max(a,b),max(d,f)),lo=min(min(a,b),min(d,f));
    if(hi-lo<max(.019,hi*.26))return c;
    vec2 edge=vec2(a-b,f-d);
    edge*=.68/max(.025,max(abs(edge.x),abs(edge.y)));
    vec3 filtered=(texture2D(colorMap,p+texel*edge).rgb+texture2D(colorMap,p-texel*edge).rgb)*.5;
    return mix(c,filtered,.47);
  }
  vec3 streak(vec2 p,float d,float depth,vec3 c){
    vec4 old=previous*vec4(p*2.-1.,d*2.-1.,1.);
    if(old.w<.02)return c;
    vec2 velocity=(old.xy/old.w*.5+.5-p)*shutter;
    float len=length(velocity);
    if(len<.00092)return c;
    velocity*=min(1.,.048/len);
    int span=quality==2?5:(quality==1?3:2);
    vec3 color=c;
    float count=1.;
    for(int i=-5;i<=5;i++){
      if(i==0||abs(i)>span)continue;
      vec2 q=p+velocity*(.5*float(i)/float(span));
      // Reject brighter or darker silhouettes at unrelated depths. The
      // car is excluded separately in object space, not by a screen box.
      float ratio=depthAt(q)/depth;
      float weight=smoothstep(.65,.91,ratio)*(1.-smoothstep(1.16,1.55,ratio));
      color+=texture2D(colorMap,q).rgb*weight;
      count+=weight;
    }
    return color/count;
  }

  void main(){
    vec2 p=uvFilm;
    vec3 c=texture2D(colorMap,p).rgb;
    float d=texture2D(depthMap,p).r;
    float z=zPlanes.x/(zPlanes.y-d);
    vec3 at=worldAt(p,d);
    vec3 n=normalize(cross(dFdx(at),dFdy(at))+vec3(1.e-12));
    if(dot(n,viewer-at)<0.)n=-n;
    vec3 delta=at-carPosition;
    vec3 body=abs(vec3(dot(delta,lateral),dot(delta,roof)-.44,dot(delta,forward)));
    bool paint=body.x<.89&&body.y<.45&&body.z<1.82;
    if(quality>0)c=resolve(p,c);
    if(quality>0&&z<48.&&d<.99999){
      float ao=contact(p,at,n,z);
      c*=mix(ao,1.,smoothstep(29.,48.,z));
    }
    if(!paint&&shutter>.0)c=streak(p,d,z,c);
    if(quality>0)c+=texture2D(halation,p).rgb*lighting;
    vec2 aperture=(p-.5)*vec2(1.12,.98);
    c*=1.-.245*dot(aperture,aperture);
    // A cool bounce is visible in the shade even when the sun is low.
    float shade=1.-smoothstep(.028,.55,luma(c));
    c*=mix(vec3(1.029,1.006,.983),vec3(.953,.992,1.071),shade);
    c+=vec3(.0017,.0021,.0035)*shade;
    c=mix(vec3(luma(c)),c,1.018-cloud*.137+warm*.036);
    gl_FragColor=vec4(max(c,vec3(0.)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function stage(fragmentShader:string,uniforms:Record<string,T.IUniform>,toneMapped=false){
  return new T.ShaderMaterial({fragmentShader,vertexShader:fullscreen,uniforms,toneMapped,
    depthTest:false,depthWrite:false})
}

export class Cinema {
  private readonly plane=new T.Mesh(new T.BufferGeometry().setAttribute('position',
    new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3)),new T.ShaderMaterial())
  private readonly layer=new T.Scene()
  private readonly lens=new T.Camera()
  private readonly previous=new T.Matrix4()
  private readonly vp=new T.Matrix4()
  private readonly size=new T.Vector2()
  private readonly buffer:T.WebGLRenderTarget
  private readonly a:T.WebGLRenderTarget
  private readonly b:T.WebGLRenderTarget
  private readonly lensField=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
  private readonly u={
    colorMap:{value:null as T.Texture|null},texel:{value:new T.Vector2()},cutoff:{value:.98},
    depthMap:{value:null as T.DepthTexture|null},halation:{value:null as T.Texture|null},
    zPlanes:{value:new T.Vector2()},previous:{value:new T.Matrix4()},unproject:{value:new T.Matrix4()},
    viewer:{value:new T.Vector3()},carPosition:{value:new T.Vector3()},forward:{value:new T.Vector3()},
    lateral:{value:new T.Vector3()},roof:{value:new T.Vector3()},
    shutter:{value:0},lighting:{value:0},radius:{value:1},cloud:{value:0},warm:{value:0},quality:{value:1},
  }
  private readonly bright=stage(lightPass,this.u)
  private readonly blur=stage(bloomPass,this.u)
  private readonly result=stage(develop,this.u,true)
  private moving=false
  private lastView=-1
  constructor(private gl:T.WebGLRenderer){
    const float=gl.extensions.has('EXT_color_buffer_float')
    const type=float?T.HalfFloatType:T.UnsignedByteType
    this.buffer=new T.WebGLRenderTarget(1,1,{type,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
    this.a=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false})
    this.b=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false})
    if(!float)this.u.cutoff.value=.69
    this.layer.add(this.plane)
    this.plane.frustumCulled=false
  }
  reset(){this.moving=false}
  release(){
    for(const resource of [this.buffer,this.a,this.b,this.lensField,this.plane.geometry,this.bright,this.blur,this.result])resource.dispose()
  }
  get frame(){return this.lensField.texture}
  private pass(m:T.ShaderMaterial,output:T.WebGLRenderTarget|null){
    this.plane.material=m
    this.gl.setRenderTarget(output)
    this.gl.render(this.layer,this.lens)
  }
  capture(scene:T.Scene,camera:T.PerspectiveCamera,r:Race,w:WeatherState,garage:boolean,quality:number,motion:number,mode:number){
    const {gl,u,buffer,a,b}=this
    const {x,y}=gl.getDrawingBufferSize(this.size)
    buffer.setSize(x,y)
    gl.setRenderTarget(buffer)
    gl.render(scene,camera)
    const dt=w.dt
    this.vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    u.unproject.value.copy(this.vp).invert()
    u.previous.value.multiplyMatrices(this.previous,u.unproject.value)
    const moving=!garage&&!r.resetPhase&&dt>0&&dt<.085
    u.shutter.value=moving&&this.moving&&mode===this.lastView&&motion?
      Math.min(.94,(motion===1?.00375:.0093)/dt)*clamp((r.speed-16)/86):0
    this.moving=moving
    this.lastView=mode
    this.previous.copy(this.vp)
    u.viewer.value.setFromMatrixPosition(camera.matrixWorld)
    u.carPosition.value.copy(r.body.position)
    u.forward.value.copy(r.body.forward)
    u.lateral.value.copy(r.body.right)
    u.roof.value.copy(r.body.up)
    if(garage)u.carPosition.value.set(0,-50,0)
    const den=camera.far/(camera.far-camera.near)
    u.zPlanes.value.set(den*camera.near,den)
    u.radius.value=.5*y*camera.projectionMatrix.elements[5]
    u.depthMap.value=buffer.depthTexture
    u.quality.value=quality
    u.cloud.value=garage?0:w.current.cloud
    u.warm.value=garage?0:w.current.sunset
    u.lighting.value=garage?.143:.178+.108*w.current.cloud+.12*w.current.sunset
    if(quality){
      const width=Math.max(1,Math.floor(x/4)),height=Math.max(1,Math.floor(y/4))
      a.setSize(width,height);b.setSize(width,height)
      u.texel.value.set(1/x,1/y)
      u.colorMap.value=buffer.texture
      this.pass(this.bright,a)
      u.texel.value.set(1/width,0)
      u.colorMap.value=a.texture
      this.pass(this.blur,b)
      u.texel.value.set(0,1/height)
      u.colorMap.value=b.texture
      this.pass(this.blur,a)
      u.halation.value=a.texture
    }
    u.texel.value.set(1/x,1/y)
    u.colorMap.value=buffer.texture
    this.pass(this.result,null)
    if(!garage&&w.lens&&(w.current.rain>.001||w.wet>.002)){
      const threshold=u.cutoff.value
      const scale=clamp(Math.min(x,y)/47,4,64)
      this.lensField.setSize(Math.ceil(x/scale),Math.ceil(y/scale))
      u.cutoff.value=-1
      u.texel.value.set(.28*scale/x,.28*scale/y)
      this.pass(this.bright,this.lensField)
      gl.setRenderTarget(null)
      u.cutoff.value=threshold
    }
  }
}
