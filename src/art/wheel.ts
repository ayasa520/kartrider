import * as T from 'three'
import {Kit,texture,rng,type P} from './mesh'
import type {Finishes} from './finishes'

const tau=Math.PI*2
function tyreTread(){
  return texture(512,1024,g=>{
    g.fillStyle='#242629';g.fillRect(0,0,512,1024)
    const rand=rng(1)
    for(let n=0;n<54000;n++){
      g.fillStyle=n%2?'#05080a55':'#ffffff0b'
      g.fillRect(rand()*512,rand()*1024,rand()*2+1,rand()*2+1)
    }
    for(const x of [93,199,311,417]){
      g.fillStyle='#0b0d0f';g.fillRect(x-11,0,22,1024)
      g.fillStyle='#41454a';g.fillRect(x+11,0,3,1024)
    }
    for(let i=-1;i<=24;i++)for(const s of [-1,1]){
      const y=1024*i/24
      g.beginPath()
      g.moveTo(256+s*162,y+18);g.lineTo(256+s*220,y-8);g.lineTo(256+s*258,y-10)
      g.lineWidth=10;g.strokeStyle='#0c0e13';g.stroke()
      g.beginPath();g.moveTo(256+s*70,y+7);g.lineTo(256+s*125,y-9)
      g.lineWidth=5;g.stroke()
    }
  })
}
function tyreFace(){
  return texture(768,768,g=>{
    g.fillStyle='#1c1f24';g.fillRect(0,0,768,768);g.translate(384,384)
    for(const [r,c,w] of [[319,'#33363a',4],[330,'#111419',1],[361,'#0a0c0f',3],[367,'#32363b',1]] as const){
      g.strokeStyle=c;g.lineWidth=w
      g.beginPath();g.arc(0,0,r,0,tau);g.stroke()
    }
    for(const a of [0,Math.PI]){
      g.save();g.rotate(a-.395)
      g.font='italic 900 32px Arial';g.textAlign='center';g.fillStyle='#6a6c6c'
      for(const letter of 'V E C T O R'){
        g.fillText(letter,0,-331)
        g.rotate(.071)
      }
      g.rotate(.34);g.font='bold 19px Arial';g.fillStyle='#4b4d4d'
      for(const letter of 'UHP   305 / 30  ZR20    103Y'){
        g.fillText(letter,0,-336);g.rotate(.04)
      }
      g.restore()
    }
  })
}
export function wheelAssembly(m:Finishes,gt:boolean){
  // Wheel axis is X. The opposite side uses the same buffers with a mirror.
  const k=new Kit(),fixed=new Kit()
  const tread=m.rubber.clone();tread.map=tyreTread()
  const tyre=m.rubber.clone();tyre.map=tyreFace()
  for(const t of [tread,tyre])t.color.setHex(0xffffff)
  const at=(x:number,r:number,a:number):P=>[x,r*Math.sin(a),r*Math.cos(a)]
  const tireProfile=[[.24,.14],[.26,.146],[.292,.153],[.32,.151],[.338,.14],[.346,.125],[.35,.109]]
  for(const s of [-1,1]){
    k.grid(tyre,64,tireProfile.length-1,(u,_v,_x,j)=>at(tireProfile[j][1]*s,tireProfile[j][0],tau*u),
      (u,v)=>[.5-.494*(.69+.31*v)*Math.cos(u*tau),.5+.494*(.69+.31*v)*Math.sin(u*tau)])
  }
  k.grid(tread,64,4,(u,v)=>at((v-.5)*.22,.35+.003*Math.sin(v*Math.PI),u*tau),(u,v)=>[v,3*u])
  const ring=(x:number,r:number,w:number,mat:T.Material,n=48)=>
    k.add(mat,new T.TorusGeometry(r,w,6,n).rotateY(Math.PI/2).translate(x,0,0))
  k.pipe(m.black,[-.13,0,0],[.125,0,0],.253,.253,48,true)
  k.pipe(m.recess,[-.14,0,0],[-.13,0,0],.247,.247,48)
  ring(.137,.254,.012,m.graphite)
  ring(.146,.259,.0034,m.chrome)
  ring(.118,.24,.005,m.satin)
  k.pipe(m.rotor,[.036,0,0],[.062,0,0],.212,.212,48)
  for(let j=0;j<3;j++)ring(.063,.143+j*.027,.0017,m.satin)
  for(let j=0;j<28;j++){
    const a=tau*j/28
    for(const r of [.165,.19]){
      const b=a+r*2.7
      k.pipe(m.black,at(.062,r,b),at(.064,r,b),.0048,.0048,5)
    }
  }
  fixed.box(m.caliper,[.085,.026,.173],[.065,.247,.086],.023,[-.095,0,0])
  fixed.box(m.recess,[.119,.028,.181],[.004,.09,.015],.001)
  const count=gt?7:5
  for(let j=0;j<count;j++){
    const a=tau*j/count
    for(const s of [-1,1]){
      const edge=a+s*(gt?.135:.36)+.045
      const p0=at(.122,.052,a+s*.085),p1=at(.115,.119,a+s*.115),p2=at(.141,.253,edge)
      k.pipe(m.graphite,p0,p1,.025,.017,6)
      k.pipe(m.graphite,p1,p2,.017,.013,6)
      const face=[at(.145,.049,a+s*.28),at(.13,.121,a+s*.235),at(.15,.25,edge+s*.078),
        at(.15,.253,edge-s*.039),at(.137,.114,a+s*.064),at(.143,.048,a-s*.04)]
      k.panel(gt?m.chrome:m.graphite,face)
      k.bars(m.chrome,face.slice(0,3),.004)
    }
  }
  k.pipe(m.graphite,[.067,0,0],[.144,0,0],.095,.069,18)
  ring(.147,.038,.0035,m.chrome,18)
  k.pipe(m.black,[.144,0,0],[.149,0,0],.036,.036,20)
  for(const s of [-1,1])k.pipe(m.paint,[.152,-.02,0],[.152,.02,s*.019],.004,.003,6)
  for(let j=0;j<5;j++){
    const a=tau*j/5
    k.pipe(m.black,at(.14,.053,a),at(.147,.053,a),.012,.012,8)
    k.pipe(m.chrome,at(.146,.053,a),at(.152,.053,a),.007,.007,6)
  }
  return {spin:k.finish(),fixed:fixed.finish()}
}
