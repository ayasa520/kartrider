import {PaintWeather} from './paint'
import * as T from 'three'
import {rng, texture} from './mesh'

const side=T.DoubleSide
function standard(color:number,metalness=0,roughness=.7,extra:Partial<T.MeshStandardMaterialParameters>={}){
  return new T.MeshStandardMaterial({color,metalness,roughness,side,...extra})
}
const light=(color:number)=>new T.MeshBasicMaterial({color,side,toneMapped:false})
function weave(){
  const map=texture(128,128,g=>{
    g.fillStyle='#111317';g.fillRect(0,0,128,128)
    for(let a=-1;a<17;a++)for(let b=-1;b<17;b++){
      const grad=g.createLinearGradient(0,b*8,0,b*8+8)
      const h=(a+b)%2===0
      grad.addColorStop(0,'#101112')
      grad.addColorStop(.65,h?'#42474c':'#242632')
      grad.addColorStop(1,'#14151d')
      g.fillStyle=grad;g.fillRect(a*8,b*8,8,7)
    }
  })
  map.rotation=Math.PI/4
  map.repeat.set(11,11)
  return map
}
function matrix(){
  const map=texture(256,222,g=>{
    g.fillStyle='#05070a';g.fillRect(0,0,256,222)
    for(let i=-1;i<18;i++)for(let j=-1;j<18;j++){
      const x=i*16+8*(j&1),y=j*13.875
      g.beginPath()
      for(let k=0;k<6;k++){
        const a=k*Math.PI/3
        g.lineTo(x+Math.sin(a)*9.4,y+Math.cos(a)*9.4)
      }
      g.closePath()
      g.lineWidth=2.4;g.strokeStyle='#232629';g.stroke()
      g.lineWidth=1;g.strokeStyle='#4a5156';g.stroke()
    }
  })
  map.repeat.set(3.25,3.75)
  return map
}
function flakes(){
  const rand=rng(87)
  const t=texture(256,256,g=>{
    const d=g.createImageData(256,256)
    for(let i=0;i<d.data.length;i+=4){
      const x=(rand()-.5)*18
      d.data.set([128+x,128+(rand()-.5)*18,255,255],i)
    }
    g.putImageData(d,0,0)
  },true)
  t.repeat.set(13,5)
  return t
}
export class Finishes {
  paint=new T.MeshPhysicalMaterial({color:0xff7b00,roughness:.23,metalness:.5,clearcoat:1,clearcoatRoughness:.085,
    side,normalMap:flakes(),normalScale:new T.Vector2(.4,.4),envMapIntensity:1.05})
  glass=new T.MeshPhysicalMaterial({color:0x0b1820,roughness:.085,metalness:.43,clearcoat:1,
    clearcoatRoughness:.042,side,envMapIntensity:.58})
  graphite=standard(0x232a31,.68,.28)
  black=standard(0x0a0e13,.42,.28)
  chrome=standard(0xb7bfc7,.98,.19)
  satin=standard(0x5e6670,.87,.33)
  split=standard(0x10131b,.32,.63)
  rubber=standard(0x202125,.08,.73)
  recess=standard(0x030407,.1,.88,{envMapIntensity:.12})
  carbon=standard(0xd6d6d6,.4,.31,{map:weave()})
  grille=standard(0xf3f5f7,.4,.46,{map:matrix()})
  reflector=standard(0x90030b,.55,.23,{emissive:0x510204})
  lamp=light(0xe2fcff)
  lightCore=light(0xffffff)
  taillight=light(0xff202d)
  innerTail=light(0xff7458)
  indicator=light(0xef660b)
  caliper=standard(0xf52110,.16,.38)
  rotor=standard(0x919493,.84,.46)
  plate=new T.MeshBasicMaterial({
    color:0xffffff,side,toneMapped:false,map:texture(512,120,c=>{
      c.fillStyle='#060a0e';c.fillRect(0,0,512,120)
      c.strokeStyle='#3b4651';c.lineWidth=4;c.strokeRect(5,5,502,110)
      c.fillStyle='#faffff'
      c.textAlign='center'
      c.font='italic 900 79px Arial, sans-serif'
      c.fillText('S O L A R',258,89)
      c.fillStyle='#ffd331'
      for(const x of [22,458])c.fillRect(x,55,32,8)
    })
  })
  readonly weather=new PaintWeather()
  constructor(){
    for(const m of [this.paint,this.carbon,this.grille,this.graphite])this.weather.bind(m)
    this.weather.bind(this.glass,true)
    this.lamp.color.multiplyScalar(3.6)
    this.lightCore.color.multiplyScalar(6.1)
  }
  finish(color:number){
    this.paint.color.setHex(color)
    this.caliper.color.setHex(color===0xc91319?0xfca600:0xf32a16)
  }
}
