import {Cinema} from './cinema'
import {Precipitation,Spray} from './particles'
import {Reflections} from './paint'
import {budgets,type Quality} from './quality'
import {WetRoad} from './wet'
import {CameraGlass} from './lens'
import * as T from 'three'
import {WeatherState} from './weather'
import {TyrePrints} from './motion'
import {Supercar} from './car'
import {daylight} from './daylight'
import {paving} from './paving'
import {scenery} from './region'
import {upland} from './upland'
import {roadside} from './verge'
import {disposeTree,releaseResources,clamp} from './mesh'
import {RoadLine} from './route'
import {plaza} from './plaza'
import {panorama} from './materials'
import {coast} from './daylight'
import type {Race} from '../engine/core.js'
const eye=new T.Vector3(),point=new T.Vector3(),shade=new T.Color()
const look=new T.Matrix4(),local=new T.Vector3(),rot=new T.Matrix4()
export class WorldView{
  readonly renderer:T.WebGLRenderer
  readonly scene=new T.Scene()
  private wet=new WetRoad()
  private cinema:Cinema
  private reflection=new Reflections()
  private foliage=new Set<T.MeshBasicMaterial>()
  private wind={value:new T.Vector2()}
  readonly weather=new WeatherState()
  private glass=new CameraGlass()
  private flurry=new Precipitation()
  private spray=new Spray()
  readonly marks=new TyrePrints()
  readonly camera=new T.PerspectiveCamera(45,1,.07,460)
  readonly lighting:ReturnType<typeof daylight>
  readonly terrace=plaza()
  car:Supercar
  road?:T.Group
  line?:RoadLine
  orbit=-.86
  tilt=.166
  zoom=1
  private reducedMotion=matchMedia('(prefers-reduced-motion:reduce)')
  cameraMode=0
  hills=false
  private uplandActive=false
  quality:Quality='auto'
  motion=1
  air=true
  private level=budgets.high
  private preview=true
  private background=coast
  private animate?:(time:number)=>void
  private radius=0
  private frameMs=16
  private lastNow=0
  private samples=0
  private resolution=1
  private maxResolution=1
  constructor(readonly canvas:HTMLCanvasElement,gt:boolean,color:number){
    const renderer=this.renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'})
    this.cinema=new Cinema(renderer)
    this.lighting=daylight(renderer,this.scene)
    const {sun}=this.lighting
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFSoftShadowMap
    sun.castShadow=true
    sun.shadow.normalBias=.01;sun.shadow.bias=-.00027
    this.car=new Supercar(gt,color)
    this.scene.add(this.spray.wake.mesh,this.spray.mesh,this.flurry.mesh,this.terrace,this.car.root,this.marks.mesh,sun.target)
    this.scene.fog=new T.FogExp2(0xbdd3df,.0044)
    this.resize()
  }
  qualityMode(level:Quality){
    this.quality=level
    this.resize()
  }
  contextLost(){
    // Detach the old renderer's disposal listeners while its context is
    // lost. Keep the CPU scene, so restoration can re-upload it on demand.
    releaseResources(this.scene,true)
    this.scene.environment?.dispose()
    this.lighting.sun.shadow.map?.dispose()
    this.reflection.target.dispose()
    this.cinema.release()
    this.wet.mirrors.release()
  }
  restored(){
    this.reflection.reset()
    this.cinema.reset()
    this.wet.mirrors.reset()
    this.resize()
  }
  resize(){
    const {renderer,camera}=this
    const level=this.level=budgets[this.quality==='auto'?'high':this.quality]
    const shadow=this.lighting.sun.shadow
    if(shadow.mapSize.x!==level.shadow){
      shadow.map?.dispose()
      shadow.map=null
      shadow.mapSize.setScalar(Math.min(renderer.capabilities.maxTextureSize,level.shadow))
    }
    this.reflection.size(level.cube)
    // Supersample the scene without a multisampled swapchain. Some ANGLE
    // drivers sporadically resolve individual meshes to the clear colour.
    const pixelRatio=Math.min(level.scale*1.235,Math.max(level.scale,window.devicePixelRatio))
    const width=this.canvas.clientWidth||innerWidth,height=this.canvas.clientHeight||innerHeight
    const cap=Math.min(8192,renderer.capabilities.maxTextureSize)/Math.max(width,height)
    this.resolution=this.maxResolution=Math.min(pixelRatio,cap,Math.sqrt(level.limit/(width*height)))
    renderer.setPixelRatio(this.resolution)
    renderer.setSize(width,height,false)
    camera.aspect=width/height
    camera.updateProjectionMatrix()
    this.samples=0
  }
  setCar(gt:boolean,color:number){
    if(this.car.gt===gt){this.car.m.finish(color);return}
    this.car.dispose()
    this.car=new Supercar(gt,color)
    this.scene.add(this.car.root)
  }
  wipe(){this.glass.clear(true)}
  circuit(r:Race){
    this.glass.clear()
    this.spray.clear()
    this.weather.start(r.road.id)
    this.reflection.reset()
    this.cinema.reset()
    this.layout(r)
  }
  layout(r:Race){
    const uplands=this.hills&&r.road.id.startsWith('village')
    if(this.line?.track===r.road&&this.uplandActive===uplands)return
    this.uplandActive=uplands
    this.reflection.reset()
    if(this.road)disposeTree(this.road)
    this.background=panorama(uplands?'forest_I01':r.road.id)
    this.line=new RoadLine(r.road,r.world)
    const road=this.road=new T.Group()
    paving(road,this.line,this.wet,uplands)
    roadside(road,this.line,uplands)
    this.animate=uplands?upland(road,this.line):scenery(road,this.line)
    this.foliage.clear()
    road.traverse(o=>{
      if(o instanceof T.Mesh&&o.material instanceof T.MeshBasicMaterial&&o.material.alphaTest>0)this.foliage.add(o.material)
    })
    for(const mat of this.foliage){
      mat.onBeforeCompile=shader=>{
        shader.uniforms.breeze=this.wind
        shader.vertexShader='uniform vec2 breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          float crown=smoothstep(.055,.935,fract(uv.y*2.));
          float gust=sin(breeze.x*1.9+dot(position.xz,vec2(.053,.098)))+.24*sin(breeze.x*5.1+position.z);
          transformed.xz+=crown*vec2(.86,-.28)*(.021+(.49+gust*.29)*breeze.y);
        `)
      }
    }
    this.scene.add(road)
  }
  showRoom(){
    this.orbit=-.845
    this.tilt=.144
    this.zoom=1
  }
  private sun(position:T.Vector3,radius:number){
    const {sun}=this.lighting
    if(radius!==this.radius){
      const cam=sun.shadow.camera
      cam.left=cam.bottom=-radius
      cam.right=cam.top=radius
      cam.updateProjectionMatrix()
      sun.shadow.normalBias=radius<10?.008:.033
      sun.shadow.bias=radius<10?-.00012:-.00024
      this.radius=radius
    }
    sun.target.position.copy(position)
    const golden=radius>10?this.weather.current.sunset:0
    sun.position.set(position.x+64,position.y+86-golden*62,position.z+50)
  }
  draw(r:Race,now:number,area:'garage'|'home'|'race',still=false){
    const garage=area!=='race'
    const {camera,renderer,car,scene}=this
    if(!garage&&this.preview){
      if(camera.view?.enabled)camera.clearViewOffset()
      this.samples=0
    }
    this.preview=garage
    this.terrace.visible=garage
    this.marks.mesh.visible=!garage
    if(this.road)this.road.visible=!garage
    const dt=now-this.lastNow
    if(dt>0&&dt<200)this.frameMs=.96*this.frameMs+.04*dt
    this.lastNow=now
    if(this.quality==='auto'&&!garage&&!still&&++this.samples>95){
      const scale=this.resolution
      if(this.frameMs>28&&scale>.79)this.resolution=Math.max(.78,scale*.85)
      else if(this.frameMs<18&&this.samples>270)this.resolution=Math.min(this.maxResolution,scale*1.08)
      if(this.resolution!==scale){
        renderer.setPixelRatio(this.resolution)
        this.samples=0
      }
    }
    if(!still)car.update(r,now,garage)
    const w=this.weather
    if(!garage&&this.line)w.update(r,this.line,still?0:dt*.001)
    const sky=this.lighting.sky.material.uniforms
    sky.picture.value=garage?coast:this.background
    sky.offset.value=garage?.439:.14
    const desert=!garage&&r.road.id.startsWith('desert')
    const ice=!garage&&r.road.id.startsWith('ice')
    const woods=!garage&&r.road.id.startsWith('forest')
    const arena=!garage&&r.road.id==='china_I04'
    const fog=scene.fog as T.FogExp2
    fog.color.setHex(desert?0xf4cb9b:ice?0xb2d9f8:woods?0xb9cfd1:0xbdd3df)
    fog.density=desert?.0043:ice?.0046:woods?.006:arena?.00281:.00435
    this.lighting.sun.color.setHex(desert?0xffdc9d:ice?0xfafaff:0xffefcf)
    this.lighting.fill.color.setHex(desert?0xffedd5:ice?0xd7fcff:0xcde9ff)
    this.lighting.fill.groundColor.setHex(desert?0xeac391:ice?0xbbdeff:woods?0xa4ac75:0xcabcae)
    this.lighting.fill.intensity=ice?1.22:.88
    const cloud=garage?0:w.current.cloud,sunset=garage?0:w.current.sunset
    const rain=garage?0:w.current.rain
    const highland=!garage&&this.uplandActive
    const dust=garage?0:w.current.dust,mist=garage?0:w.current.fog
    fog.color.lerp(shade.setHex(0x859daf),cloud)
      .lerp(shade.setHex(0xffbd8d),sunset)
      .lerp(shade.setHex(0xbdcfd6),mist*.71)
      .lerp(shade.setHex(0xe3a769),dust)
    fog.density+=.00745*mist+.0027*cloud+.003*dust
    fog.color.lerp(shade.setHex(highland?0x626761:0x828989),rain*.92)
    if(highland)fog.density*=.571
    this.lighting.sun.color.lerp(shade.setHex(0xc0d7ef),cloud).lerp(shade.setHex(0xffa650),sunset)
    this.lighting.fill.color.lerp(shade.setHex(highland?0xbec3bf:0xacbbd3),cloud).lerp(shade.setHex(0xfec2a0),sunset)
    this.lighting.fill.groundColor.lerp(shade.setHex(0x6b7485),cloud)
    this.lighting.sun.intensity=3.2-2.61*cloud+.35*sunset
    this.lighting.fill.intensity+=.21*cloud
    sky.cloud.value=cloud
    sky.highland.value=Number(highland)
    sky.downpour.value=Math.sqrt(rain)
    sky.sunset.value=sunset
    sky.haze.value.copy(fog.color)
    sky.veil.value=clamp(mist*.72+dust*.49)
    sky.phase.value=garage?0:w.seconds*.0025
    this.lighting.sun.shadow.intensity=1-cloud*.76
    if(!garage){
      this.wind.value.set(w.seconds,w.current.wind)
      for(const mat of this.foliage)mat.color.setRGB(.79,.91,.88)
        .lerp(highland?shade.setRGB(.218,.227,.185):shade.setRGB(.198,.237,.247),cloud)
        .lerp(shade.setRGB(.97,.47,.238),sunset)
        .lerp(shade.setRGB(.58,.42,.32),dust)
    }
    scene.environmentIntensity=.85-.48*cloud-.19*sunset
    renderer.toneMappingExposure=(ice?.91:.96)-cloud*.05
    car.m.paint.envMapIntensity=garage?1.05:.94-.52*cloud
    car.m.glass.envMapIntensity=garage?.58:.64-.24*cloud
    if(garage){
      car.root.position.set(0,0,0)
      car.root.quaternion.identity()
      car.root.visible=true
      this.sun(point.set(0,0,0),5.8)
      scene.environmentRotation.y=.34
      const portrait=camera.aspect<=1.14
      const idle=area==='home'
      const a=idle?-.844+.08*Math.sin(now*.000199):this.orbit
      const h=idle?.17+.014*Math.sin(now*.00027):this.tilt
      if(idle){
        const d=portrait?Math.max(7.75,8.89/camera.aspect):Math.max(6.43,13.36/camera.aspect)
        car.frame(camera,a,h,d,portrait?0:.184,portrait?-.104:.044)
      }else{
        const d=portrait?Math.max(11.4,9.35/camera.aspect):Math.max(5.95,13.8/camera.aspect)
        car.frame(camera,a,h,clamp(d*this.zoom,3.64,34),portrait?.016:.17,portrait?-.19:-.015)
      }
    }else{
      this.animate?.(r.elapsed*.001)
      this.marks.draw(r,w)
      const p=r.body.position
      this.sun(point.copy(p).addScaledVector(eye.copy(r.body.forward),11),32)
      scene.environmentRotation.y=0
      r.applyCamera(camera)
      camera.near=.093;camera.far=422
      if(this.cameraMode===2){
        // Low bonnet-height chase shot. Move only along the camera arm.
        // The heading still comes from the drive rig, including drift yaw.
        const wide=clamp(camera.aspect,1.13,2.12)
        const h=clamp(72+(r.camera.horizontalFovDegrees-90)*.21,69,81)
        const tan=Math.tan(h*Math.PI/360)/wide
        camera.fov=2*Math.atan(tan)*180/Math.PI
        const up=point.copy(r.body.up)
        eye.setFromMatrixPosition(camera.matrix).sub(p)
        const height=eye.dot(up)
        eye.addScaledVector(up,-height)
        const dist=4.47+.17*w.speed+Math.max(0,1.47-camera.aspect)*1.72
        eye.setLength(Math.min(eye.length(),dist))
        const level=1.14+.128*w.speed+clamp(height-2.7,-1.3,1.3)*.154
        eye.addScaledVector(up,level).add(p)
        camera.matrix.setPosition(eye)
        local.copy(p).addScaledVector(up,.386).applyMatrix4(look.copy(camera.matrix).invert())
        const pitch=Math.atan2(local.y,-local.z)+Math.atan(tan*(camera.aspect<1?.165:.239))
        camera.matrix.multiply(rot.makeRotationX(clamp(pitch,-.26,.295)*.96))
        camera.matrixWorldNeedsUpdate=true
      }else if(this.cameraMode===0){
        // Keep the physical chase rig's yaw, roll and inertia. Compress the
        // wide boost FOV so the rear wheels stay readable when nitro starts.
        const horizontal=clamp(84+(r.camera.horizontalFovDegrees-90)*.39,76,100)
        const tan=Math.tan(horizontal*Math.PI/360)/clamp(camera.aspect,1.17,2.16)
        camera.fov=2*Math.atan(tan)*180/Math.PI
        eye.setFromMatrixPosition(camera.matrix).lerp(point.copy(p),.245)
        eye.y-=.685
        camera.matrix.setPosition(eye)
        local.copy(p).addScaledVector(point.copy(r.body.up),.35).applyMatrix4(look.copy(camera.matrix).invert())
        const pitch=Math.atan2(local.y,-local.z)+Math.atan(tan*(camera.aspect<.92?.13:.257))
        camera.matrix.multiply(rot.makeRotationX(clamp(pitch,-.1,.135)*.84))
        camera.matrixWorldNeedsUpdate=true
      }else if(camera.aspect<1.25)camera.fov=2*Math.atan(Math.tan(r.camera.horizontalFovDegrees*Math.PI/360)/Math.max(1.14,camera.aspect))*180/Math.PI
      if(this.cameraMode!==1&&!this.reducedMotion.matches){
        const offset=car.suspension.motion.cameraOffset
        const gain=this.cameraMode===2?.72:1
        camera.matrix.multiply(rot.makeTranslation(offset.x*gain,offset.y*gain,offset.z*gain))
        camera.matrixWorldNeedsUpdate=true
      }
      camera.updateProjectionMatrix()
    }
    this.spray.wake.mesh.visible=this.spray.mesh.visible=this.flurry.mesh.visible=false
    const cost=this.quality==='auto'?this.frameMs:this.level.detail===2?0:this.level.detail===1?16:36
    this.wet.mirrors.probe(null,0)
    this.reflection.update(renderer,scene,car,w,cost,garage)
    if(!garage){
      this.wet.mirrors.probe(this.reflection.target.texture,this.reflection.readiness)
      this.wet.reflect(renderer,scene,camera,r,this.line!,w,cost,this.level.reflection)
      this.flurry.tick(r,w)
      this.spray.tick(renderer,r,w,this.wet.pools,this.glass,this.level.detail,this.air)
    }
    this.cinema.capture(scene,camera,r,w,garage,this.quality==='auto'&&cost>32?0:this.level.detail,this.motion,this.cameraMode)
    if(!garage)this.glass.render(renderer,r,w,this.cinema.frame)
  }
}
