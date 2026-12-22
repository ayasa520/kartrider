import {qualityMode} from '../src/art/quality'
import {drive} from './drive'
// Development-only photography rig. The race bundle does not import it.
import * as T from 'three'
import {Race} from '../src/engine/core.js'
import {readRoad} from '../src/ui/data'
import {WorldView} from '../src/art/view'
import {weatherMode} from '../src/art/weather'
import {panorama} from '../src/art/materials'
import {place} from '../src/art/route'
const canvas=document.createElement('canvas')
document.body.style.margin='0'
document.body.appendChild(canvas)
const view=new WorldView(canvas,false,0xff8504)
view.cameraMode=new URLSearchParams(location.search).get('camera')==='close'?2:0
const {renderer,camera,lighting,scene}=view
renderer.info.autoReset=false
let race:Race
function draw(ms:number){
  renderer.info.reset()
  view.draw(race,ms,'race')
}
async function choose(id:string,weather?:string){
  view.weather.mode=weatherMode(weather??'clear')
  view.qualityMode(qualityMode(new URLSearchParams(location.search).get("quality")))
  race=new Race(readRoad(id))
  view.circuit(race)
  view.marks.reset()
  const line=view.line!
  draw(0)
  const pending=new Set<HTMLImageElement>()
  scene.traverse(o=>{
    if(o instanceof T.Mesh&&o.material?.map?.image instanceof HTMLImageElement)pending.add(o.material.map.image)
  })
  await Promise.all([...pending].map(i=>i.decode()))
  return {length:line.length,samples:line.stations.length}
}
function photograph({distance=0,elevation=2.05,offset=0,reverse=false,showCar=false}){
  const line=view.line!
  const s=line.at(((distance%line.length)+line.length)%line.length)
  const dir=reverse?-1:1
  const p=place(s,offset,0,0)
  Object.assign(race.body,{position:p,forward:s.fwd,right:s.right.clone().negate(),up:s.up})
  draw(2000+distance*16)
  view.car.root.visible=showCar
  scene.environmentRotation.y=.52
  if(camera.view?.enabled)camera.clearViewOffset()
  camera.matrixAutoUpdate=true
  camera.up.copy(s.up)
  camera.fov=61
  camera.near=.088
  camera.far=435
  camera.position.copy(place(s,offset,elevation,-dir*(showCar?5.1:0)))
  camera.lookAt(place(s,offset,elevation-(showCar?3.3:2.25),dir*15))
  camera.updateProjectionMatrix()
  lighting.sun.target.position.copy(p)
  renderer.info.reset()
  renderer.render(scene,camera)
  return {distance:Math.round(distance),section:s.section,height:Math.round(s.pos.y),draws:renderer.info.render.calls,tris:renderer.info.render.triangles,frame:canvas.toDataURL('image/jpeg',.91)}
}
// Repeatable live physics input in the actual chase camera. The regular
// survey camera should not be used to assess the height of jump trajectories.
function inspectRace({distance=0}){
  const line=view.line!
  let s=line.stations[0]
  let frames=0
  const advance=()=>{
    drive(race,58)
    const {x,y,z}=race.body.position
    s=line.nearest(x,y,z)
    frames++
  }
  if(race.elapsed===0)advance()
  else {
    const {x,y,z}=race.body.position
    s=line.nearest(x,y,z)
  }
  while(s.m<distance&&race.lap===1&&frames<12000&&race.resets<3){
    advance()
    if(distance-s.m<37&&distance>s.m)draw(race.elapsed)
  }
  draw(race.elapsed)
  return {distance:Math.round(s.m),section:s.section,height:Math.round(race.body.position.y),
    elapsed:race.elapsed,speed:Math.round(race.speed),grounded:race.grounded,resets:race.resets,
    draws:renderer.info.render.calls,tris:renderer.info.render.triangles,frame:canvas.toDataURL('image/jpeg',.93)}
}
// Render two columns of rays less than a ten-thousandth of a degree
// to either side of atan's branch cut. A genuine texture seam remains
// visible at this spacing. Normal gradients should be almost identical.
async function skyCheck(){
  const s=new T.Scene(),sky=lighting.sky.clone()
  s.add(sky)
  const v=sky.material.uniforms
  const eyes=new T.PerspectiveCamera(69,.000003,.1,100)
  eyes.lookAt(-1,.46,0)
  const height=320
  const image=new T.WebGLRenderTarget(2,height,{depthBuffer:false})
  const pixels=new Uint8Array(2*height*4)
  const maps=['village','forest','ice','desert'].map(panorama)
  for(const map of [...maps,v.weather.value,v.upland.value]){
    for(let i=0;!map.image&&i<240;i++)await new Promise(ok=>setTimeout(ok,20))
    if(!map.image)throw Error('sky texture unavailable')
  }
  let peak=0,sum=0,compared=0,cases=0,contrast=0
  v.haze.value.setHex(0x7c8f92)
  renderer.setRenderTarget(image)
  for(const map of maps)for(const [cloud,rain,sunset,hills] of [[0,0,0,0],[.6,0,0,0],[0,0,1,0],[.77,.7,0,0],[1,1,0,0],[1,1,0,1]]){
    for(const phase of [0,.031,.102,.15,.87,2.47]){
      v.picture.value=map
      v.cloud.value=cloud
      v.downpour.value=rain
      v.sunset.value=sunset
      v.highland.value=hills
      v.phase.value=phase
      renderer.render(s,eyes)
      renderer.readRenderTargetPixels(image,0,0,2,height,pixels)
      for(let row=0;row<height;row++)for(let j=0;j<3;j++){
        const idx=row*8+j
        const dev=Math.abs(pixels[idx]-pixels[idx+4])
        sum+=dev
        peak=Math.max(peak,dev)
        contrast=Math.max(contrast,Math.abs(pixels[idx]-pixels[j]))
        compared++
      }
      cases++
    }
  }
  renderer.setRenderTarget(null)
  image.dispose()
  return {cases,compared,peak,mean:sum/compared,contrast}
}
Object.assign(window,{choose,photograph,inspectRace,skyCheck})
