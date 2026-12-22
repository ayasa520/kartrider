import * as T from 'three'
import {Faces, V, east,up} from './batch'
import {buildings,atlas,plaques} from './atlas'
import {placard} from './verge'
import {pavement} from './daylight'
import {grove} from './region'
import {rng} from './mesh'

// A separate car selection terrace. All views still use the same real
// vehicle geometry, right down to the tyre and brake detail.
export function plaza(){
  const terrace=new T.Group()
  const t=new Faces(),prop=new Faces(),foliage=new Faces()
  const top=new T.MeshStandardMaterial({color:0xaba7a0,roughness:.64,map:pavement,metalness:.04})
  const ground=new T.CircleGeometry(10.06,96)
  const uv=ground.getAttribute('uv')
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*5.03,uv.getY(i)*5.03)
  const floor=new T.Mesh(ground,top);floor.receiveShadow=true
  floor.rotation.x=-Math.PI*.5
  terrace.add(floor)
  const random=rng(86)
  const pole=0x888b8b
  const corner=(angle:number,r:number,y=0)=>new V(r*Math.cos(angle),y,r*Math.sin(angle))
  for(let i=0;i<48;i++){
    const a=i/48*Math.PI*2,b=(i+1)/48*Math.PI*2
    if(i%3===0)t.bar(corner(a,9.85),corner(a,9.85,.568),.048,pole)
    for(let j=0;j<3;j++){
      const y=.205+j*.17
      t.bar(corner(a,9.85,y),corner(b,9.85,y),j===2?.049:.016,j===2?0xcac7bb:0x7d8185)
    }
    for(const [r,w,h,color] of [[9.74,.25,.105,0xd4cec1],[9.45,.1,.006,0xeeebdc],[9.08,.17,.004,0xe09522],[8.52,.047,.004,0xfaf2dd]]){
      t.quad(corner(a,r,h),corner(b,r,h),corner(b,r+w,h),corner(a,r+w,h),color)
      if(h>.1)t.quad(corner(a,r),corner(b,r),corner(b,r,h),corner(a,r,h),0x5d5c58)
    }
  }
  function palm(x:number,z:number,h:number){
    for(let i=0;i<2;i++){
      const off=new V(Math.sin(i*Math.PI*.5+.42),0,Math.cos(i*Math.PI*.5+.42))
      placard(foliage,new V(x,h*.5-1.2,z),off.multiplyScalar(h*.74),new V(0,h/2,0),
      {l:.001,b:.001,r:.499,t:.5},i?0xd4be8a:0xe4e1ce)
    }
    t.bar(new V(x,-2,z),new V(x,h*.57,z),.315,0x6d4c38)
  }
  for(const [x,z,h] of [[12,2,6.2],[11.3,3.5,5.5],[14,5,8],[3,12,7.9],[0,13,7],[.7,11.7,5],[-8,13,10],[-11,-8,7],[1,-13,6],[11,-6,9]])palm(x,z,h)
  for(let i=0;i<32;i++){
    const angle=i*.163+1.46
    const h=18+random()*50
    const p=corner(angle,92+random()*64,h*.5-17)
    prop.block(p,13+random()*15,h,18,0xf4f2e7,east,buildings[i%4])
    prop.block(p.clone().addScaledVector(up,h*.5+.1),16,1,19,0xc9c4af)
  }
  // The suspension crossing sits on the far side of the water.
  for(const z of [66,149]){
    for(const sign of [1,-1]){
      const x=95+sign*6
      prop.bar(new V(x,-35,z),new V(x,22,z),1.62,0xe6ddbd)
      for(let j=0;j<8;j++)for(const d of [-1,1]){
        prop.bar(new V(x,21-j*1.3,z),new V(x,-1.1,z+d*(39-j*4.36)),.136,0xfff8e2)
      }
    }
    prop.block(new V(95,17.3,z),12,1.5,1.3,0xd4d5c6)
    prop.block(new V(95,5,z),12,1.5,1.3,0xf3e3d4)
  }
  prop.block(new V(95,-1.8,93),13,1.85,282,0xa8a7a0)
  // Trackside flags and pavement paint at the edge of the hero framing.
  for(let j=0;j<4;j++){
    const x=-7.1+j*1.86
    const h=4.9
    t.bar(new V(x,-2.8,8.9),new V(x,h,8.9),.064,pole)
    t.quad(new V(x,.81,8.9),new V(x,h,8.9),new V(x+1.25,h-.19,8.81),new V(x+1.05,.71,8.84),0xffffff,plaques[(j%2)?5:3])
  }
  for(const s of [-1,1])for(let j=0;j<3;j++){
    const z=s*(2.51+.135*j)
    t.quad(new V(-8,.004,z),new V(8,.004,z),new V(8,.004,z+.076),new V(-8,.004,z+.076),[0xe1c379,0xa48245,0xccc6bd][j])
  }
  const mat=new T.MeshLambertMaterial({map:atlas,side:T.DoubleSide,vertexColors:true})
  const fixtures=t.mesh(mat)
  fixtures.castShadow=fixtures.receiveShadow=true
  const trees=foliage.mesh(new T.MeshBasicMaterial({map:grove,alphaTest:.43,side:T.DoubleSide,vertexColors:true}))
  trees.castShadow=true
  terrace.add(fixtures,trees,prop.mesh(mat))
  return terrace
}
