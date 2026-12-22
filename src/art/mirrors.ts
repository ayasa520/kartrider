import * as T from 'three'
import type {Race} from '../engine/core.js'
import type {RoadLine} from './route'
import type {WeatherState} from './weather'

interface Surface {point:T.Vector3,normal:T.Vector3}

// The plane under the camera and the next grade can both fill the frame.
// Trace down from the car in flight as well. Wheel contact is only relevant
// to tyre spray, never to whether an outdoor stretch of road reflects light.
export function mirrorPlanes(r:Race,line:RoadLine,eye:T.Vector3){
  const planes:Surface[]=[]
  const sample=(p:T.Vector3,above:number,below:number)=>{
    const hit=r.world.rayQuery({x:p.x,y:p.y+above,z:p.z},{x:0,y:-above-below,z:0},false)
    if(!hit||hit.normal.y<.57||hit.roadDescriptor.road.attributes.some(a=>a.value.includes('리셋')))return
    const point=new T.Vector3().copy(hit.point),normal=new T.Vector3().copy(hit.normal).normalize()
    if(normal.dot(eye.clone().sub(point))<.085)return
    for(const other of planes){
      if(Math.abs(other.normal.dot(point.clone().sub(other.point)))<.38&&
         other.normal.dot(normal)>.9994)return
    }
    planes.push({point,normal})
  }
  const car=new T.Vector3().copy(r.body.position)
  sample(car,.74,r.grounded?2.8:36)
  // Sample the same level of the course across a flyover, not the deck
  // crossing above it. A nearby landing can be lower than the vehicle.
  const station=line.nearest(car.x,car.y,car.z)
  const progress=station.m+car.sub(station.pos).dot(station.fwd)
  const side=car.dot(station.right)
  for(const z of [6,-3,14,24,40,65,95]){
    const s=line.at((progress+z+line.length)%line.length)
    const x=Math.max(-s.left*.81,Math.min(s.rightWidth*.81,side*(1-z*.01)))
    sample(s.pos.addScaledVector(s.right,x),1.51,4.7)
    if(planes.length===2)break
  }
  return planes
}

function mirror(){
  return {
    image:new T.WebGLRenderTarget(1,1,{depthBuffer:true}),
    view:new T.Matrix4(),plane:new T.Vector4(),
  }
}
export class RoadMirrors{
  private main=mirror()
  private next=mirror()
  private camera=new T.PerspectiveCamera()
  private last=-100
  private eye=new T.Vector3()
  private size=new T.Vector2()
  private corner=new T.Vector4()
  private clip=new T.Plane()
  private near=new T.Vector4()
  readonly uniforms={
    reflected:{value:this.main.image.texture},reflectedView:{value:this.main.view},roadPlane:{value:this.main.plane},
    reflectedNext:{value:this.next.image.texture},nextView:{value:this.next.view},nextPlane:{value:this.next.plane},
    nextActive:{value:0},mirrorCount:{value:0},mirrorStrength:{value:0},rainProbe:{value:null as T.CubeTexture|null},probeWeight:{value:0},
  }
  release(){
    this.main.image.dispose()
    this.next.image.dispose()
  }
  reset(){
    this.last=-100
    this.uniforms.mirrorCount.value=this.uniforms.mirrorStrength.value=0
    this.probe(null,0)
  }
  probe(texture:T.CubeTexture|null,weight:number){
    // Never sample the environment while it is itself being rendered.
    this.uniforms.rainProbe.value=texture
    this.uniforms.probeWeight.value=weight
  }
  private render(target:ReturnType<typeof mirror>,surface:Surface,gl:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,resolution:number){
    const {point:p,normal:n}=surface
    const {camera:c,clip,near,corner}=this
    c.position.copy(this.eye).sub(p).reflect(n).add(p)
    c.up.setFromMatrixColumn(camera.matrixWorld,1).reflect(n)
    c.lookAt(new T.Vector3().setFromMatrixColumn(camera.matrixWorld,2).negate().reflect(n).add(c.position))
    c.updateMatrixWorld(true)
    c.projectionMatrix.copy(camera.projectionMatrix)
    target.view.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)
    target.plane.set(n.x,n.y,n.z,-p.dot(n))
    // Clip each view at its own surface, so buildings below the crest
    // cannot overwrite the reflection on the top of the bridge.
    clip.setFromNormalAndCoplanarPoint(n,p).applyMatrix4(c.matrixWorldInverse)
    near.set(clip.normal.x,clip.normal.y,clip.normal.z,clip.constant)
    const a=c.projectionMatrix.elements
    corner.set((Math.sign(near.x)+a[8])/a[0],(Math.sign(near.y)+a[9])/a[5],-1,(1+a[10])/a[14])
    near.multiplyScalar(2/near.dot(corner))
    a[2]=near.x;a[6]=near.y;a[10]=near.z+1-.001;a[14]=near.w
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
    const size=Math.min(1,resolution/Math.max(this.size.x,this.size.y))
    target.image.setSize(Math.max(1,Math.round(this.size.x*size)),Math.max(1,Math.round(this.size.y*size)))
    gl.setRenderTarget(target.image)
    gl.render(scene,c)
  }
  update(gl:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,r:Race,line:RoadLine,w:WeatherState,ground:T.Mesh[],budget:number,resolution:number){
    const u=this.uniforms
    if(w.wet<.015){
      u.mirrorCount.value=0
      u.mirrorStrength.value=0
      return
    }
    if(this.last>w.seconds)this.last=-100
    if(this.last===w.seconds||w.seconds-this.last<(budget>32?1/15:budget===0?0:1/34))return
    camera.updateMatrixWorld(true)
    this.eye.setFromMatrixPosition(camera.matrixWorld)
    const planes=mirrorPlanes(r,line,this.eye)
    u.mirrorCount.value=planes.length
    if(!planes.length)return
    gl.getDrawingBufferSize(this.size)
    const output=gl.getRenderTarget(),shadows=gl.shadowMap.autoUpdate
    for(const mesh of ground)mesh.visible=false
    gl.shadowMap.autoUpdate=false
    try{
      this.render(this.main,planes[0],gl,scene,camera,resolution)
      const next=planes[1]
      u.nextActive.value=Number(!!next&&budget<=32)
      if(next){
        if(u.nextActive.value)this.render(this.next,next,gl,scene,camera,Math.round(resolution*.72))
        else this.next.plane.set(next.normal.x,next.normal.y,next.normal.z,-next.point.dot(next.normal))
      }
    }finally{
      gl.setRenderTarget(output)
      gl.shadowMap.autoUpdate=shadows
      for(const mesh of ground)mesh.visible=true
    }
    u.mirrorStrength.value=budget>32?.76:.98
    this.last=w.seconds
  }
}
