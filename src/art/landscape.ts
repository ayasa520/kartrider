import * as T from 'three'
import {Faces,V,up,type V3} from './batch'
import {type Station} from './route'
import {clamp,mix} from './mesh'
import {Site,lift,level,offset,sideAt} from './site'
import {texture,type Finish} from './materials'
import {groundAt} from './borders'
import {placard} from './verge'
import brush from '../../assets/art/undergrowth.webp'

// Irregular overlapping strata, with a separate cap for snow or turf.
// Keeping continuous UVs across the rings preserves sediment layering.
export function crag(site:Site,pos:V3,radius:number,height:number,kind:Finish,cap?:Finish,flat=.6,stretch=1){
  const sides=radius>18?12:8
  const rand=site.random,a=rand()*1.6
  const strata=kind==='bluff'?[0,.35,.43,.65,.69,.93,1]:[0,.39,.73,.94,1]
  const widths=Array.from({length:sides},()=>.82+.18*rand())
  const lean=rand()*.18-.09
  const layer=site.surface(kind)
  const step=kind==='glacier'?11:kind==='bluff'?14:8.1
  const rings=strata.map((t,j)=>widths.map((w,i)=>{
    const angle=a+Math.PI*2*i/sides
    const profile=mix(1,flat,t**1.8)+(kind==='bluff'&&j%2===1?.038:0)
    const d=radius*profile*w*(.94+.06*rand())
    const y=t+(j===0?0:(rand()-.5)*(flat>.94&&t===1?.12/height:.072))
    return offset(pos,d*Math.cos(angle)+t*radius*lean,y*height,d*Math.sin(angle)*stretch)
  }))
  const peak=lift(pos,height)
  let u=rand()
  for(let i=0;i<sides;i++){
    const next=(i+1)%sides
    const right=u+rings[0][i].distanceTo(rings[0][next])/step
    for(let j=1;j<rings.length;j++){
      const row=rings[j-1],top=rings[j]
      const rim=!!cap&&j===rings.length-1
      const b=rim?site.surface(cap):layer
      const p=top[i],q=top[next],a=row[i],c=row[next]
      const shade=kind==='glacier'?0xe2f5ff:0xfff7ed
      b.quad(a,c,q,p,shade,{l:u,r:right,b:strata[j-1]*height/step,t:strata[j]*height/step},.54+strata[j-1]*.4,.57+strata[j]*.41)
      if(j===rings.length-1){
        const k=b.xyz.length/3
        for(const v of [p,q,peak])b.point(v,0xffffff,v.x/7,v.z/7)
        b.index.push(k,k+1,k+2)
      }
    }
    u=right
  }
}

// Ripples are animated in world space. The water plane sits below the
// physical reset surface, so the original jump and landing rules still apply.
export function water(site:Site,height:number,cold=false){
  const ss=site.line.stations
  const xs=ss.map(t=>t.pos.x),zs=ss.map(t=>t.pos.z)
  const bay=site.id==='village_R01'
  const geometry=new T.PlaneGeometry(Math.max(...xs)-Math.min(...xs)+940,Math.max(...zs)-Math.min(...zs)+940)
  const material=new T.ShaderMaterial({
    transparent:bay,forceSinglePass:true,
    uniforms:{phase:{value:0},cold:{value:cold?1:0}},side:T.DoubleSide,
    vertexShader:`
      varying vec3 wp;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        wp=world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }
    `,fragmentShader:`
      varying vec3 wp;
      uniform float phase,cold;
      float wave(vec2 p,float t){
        return sin(p.x*2.73+t*1.61+sin(p.y*.87))
               +sin(p.y*4.14-p.x*1.32-t*2.16+cos(p.x*1.12+t*.56))*.71
               +sin((p.x+p.y)*11.2+t*2.9)*.32;
      }
      void main(){
        vec2 p=wp.xz;
        vec3 viewDir=normalize(cameraPosition-wp);
        vec3 n=normalize(vec3(wave(p,phase)*.06,1.,wave(p.yx,phase+3.)*.052));
        ${bay?`
        // Fade subpixel ripples to keep the high bridge view stable.
        float footprint=length(fwidth(p));
        n=normalize(mix(n,vec3(0.,1.,0.),smoothstep(.5,3.5,footprint)));`:''}
        float rim=pow(1.-clamp(dot(viewDir,n),0.,1.),3.);
        vec3 blue=mix(vec3(.012,.233,.252),vec3(.006,.128,.259),cold);
        vec3 c=mix(blue,vec3(.41,.71,.95),rim*.77);
        float highlight=pow(max(dot(reflect(-viewDir,n),normalize(vec3(.62,.52,.58))),0.),185.);
        c+=vec3(.96,.94,.91)*highlight*2.65;
        float distanceToEye=length(cameraPosition-wp);
        ${bay?`
        // Blend into the lake in the panorama before the far clip plane.
        float horizon=smoothstep(75.,330.,distanceToEye);
        float lake=1.-smoothstep(.15,.23,viewDir.y);
        c=mix(c,vec3(.062,.218,.396),.35+.58*horizon);
        gl_FragColor=vec4(c,1.-lake*horizon);`:`
        c=mix(c,vec3(.5,.688,.78),smoothstep(115.,385.,distanceToEye));
        gl_FragColor=vec4(c,1.);`}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const surface=new T.Mesh(geometry,material)
  surface.rotation.x=-Math.PI/2
  surface.position.set((Math.max(...xs)+Math.min(...xs))/2,height,(Math.max(...zs)+Math.min(...zs))/2)
  site.parent.add(surface)
  site.actions.push(time=>{material.uniforms.phase.value=time})
}

export function shrubs(site:Site,desert:boolean){
  const layer=new Faces()
  const rand=site.random
  const {line}=site
  for(let m=0;m<line.length;m+=desert?7+rand()*9:2.18+rand()*2){
    const s=line.at(m)
    if(!s.supported||site.id==='forest_I01'&&m>842&&m<1116||site.id==='desert_I02'&&m>811&&m<1560)continue
    const sign=rand()<.5?1:-1
    const position=sideAt(s,sign,.5+rand()*(desert?9:4))
    if(!line.clear(position,.41))continue
    const type=desert?(rand()<.63?2:3):(rand()<.56?0:1)
    const height=(type===0?2.3:type===1?1.45:type===2?2.75:3.42)*(.7+rand()*.97)
    const l=(type%2)*.5,t=type<2?1:.5
    position.y+=height*.355-.2
    const angle=rand()*3
    for(const side of [-1,1]){
      const axis=level(s.right).applyAxisAngle(up,angle+side*.69)
      placard(layer,position,axis.multiplyScalar(height*.69),new V(0,height*.5,0),{l:l+.005,r:l+.495,b:t-.494,t:t-.006},side===1?0xeedfb6:0xc3c588)
    }
  }
  if(layer.index.length){
    const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,alphaTest:.53,map:texture(brush)})
    const mesh=layer.mesh(mat)
    site.parent.add(mesh)
  }
}

// Surface-following marks taper to the edge. Every sample is projected back
// to a driveable face and gaps in the track terminate the strip.
export function wornLine(site:Site,offset:(s:Station)=>number,halfWidth:number,tint:number,opacity:number){
  const faces=new Faces()
  let prev:V3[]|undefined
  let last=0
  const r=site.random
  for(const s of site.line.stations){
    if(!s.supported){prev=undefined;continue}
    const center=offset(s)
    const left=groundAt(site.line,s,center-halfWidth)
    const middle=groundAt(site.line,s,center)
    const right=groundAt(site.line,s,center+halfWidth)
    if(!left||!middle||!right){prev=undefined;continue}
    const pts=[left,middle,right]
    const start=faces.xyz.length/3
    for(const [i,v] of pts.entries())faces.point(lift(v,.011),tint,i/2,s.m/14,i===1?.72+r()*.3:.38)
    if(prev&&prev[1].distanceTo(middle)<6&&Math.abs(prev[1].y-middle.y)<1.67){
      for(let j=0;j<2;j++)faces.index.push(last+j,last+j+1,start+j,start+j,last+j+1,start+j+1)
    }
    prev=pts
    last=start
  }
  if(!faces.index.length)return
  const mat=new T.MeshBasicMaterial({side:T.DoubleSide,transparent:true,opacity,vertexColors:true,
    depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  mat.onBeforeCompile=s=>{
    s.vertexShader='varying vec2 vDirt;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvDirt=uv;')
    s.fragmentShader='varying vec2 vDirt;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float fade=1.-smoothstep(.0,.49,abs(vDirt.x-.5));
      diffuseColor.a*=fade*(.91+.09*sin(vDirt.y*7.+vDirt.x*.7));
    `)
  }
  const mesh=faces.mesh(mat)
  mesh.renderOrder=-2
  site.parent.add(mesh)
}
export function tyreWear(site:Site,toSnow=false){
  for(const sign of [1,-1]){
    wornLine(site,s=>Math.sin(s.m*.037)*.64+sign*.75+clamp(s.curvature*3.7,-3.8,3.8),
      toSnow?.87:.65,toSnow?0x6692ab:0x4e341c,toSnow?.18:.235)
  }
}
