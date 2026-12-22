import {rng,texture} from './mesh'
import type {Rect} from './batch'

export const plaques:Rect[]=[]
export const buildings:Rect[]=[]
const W=2048,H=1024
function rect(x:number,y:number,w:number,h:number){
  return {l:(x+2)/W,b:1-(y+h-2)/H,r:(x+w-2)/W,t:1-(y+2)/H}
}
const rand=rng(36)
export const atlas=texture(W,H,g=>{
  g.fillStyle='#ffffff';g.fillRect(0,0,W,H)
  const text=(word:string,x:number,y:number,size:number,color='#ffffff',italic=false)=>{
    g.fillStyle=color;g.font=(italic?'italic ':'')+'900 '+size+'px Arial,"Noto Sans CJK SC",sans-serif';g.fillText(word,x,y)
  }
  const box=(x:number,y:number,w:number,h:number,c:string)=>{
    g.fillStyle=c;g.fillRect(x,y,w,h)
  }
  const poly=(fill:string,...ps:number[])=>{
    g.fillStyle=fill;g.beginPath();for(let i=0;i<ps.length;i+=2)g.lineTo(ps[i],ps[i+1]);g.closePath();g.fill()
  }
  for(let i=0;i<16;i++){
    const x=i%4*512,y=(i>>2)*128
    plaques.push(rect(x,y,512,128))
    if(!i)continue
    g.save();g.translate(x,y);g.beginPath();g.rect(0,0,512,128);g.clip()
    if(i<=2){
      box(0,0,512,128,'#0d1218')
      box(0,3,512,4,'#ede0c1');box(0,120,512,4,'#ede0c1')
      if(i===2){g.translate(512,0);g.scale(-1,1)}
      for(let j=-1;j<5;j++){
        const d=j*128
        poly('#ffbc15',d+7,9,d+70,9,d+118,64,d+70,119,d+7,119,d+55,64)
      }
    }else if(i===3||i===4||i===5){
      const bg=['#eceff2','#111725','#ed034f'][i-3]
      const fg=i===3?'#071126':'#ffffff'
      box(0,0,512,128,bg)
      for(let j=0;j<3;j++)poly(['#ffad03','#ff5122','#e90060'][j],10+25*j,97,52+25*j,26,74+25*j,26,32+25*j,97)
      text('S O L A R',159,94,78,fg,true)
    }else if(i===6){
      box(0,0,512,128,'#142336')
      for(let j=0;j<10;j++)poly('#e7ecf2',j*52-60,0,j*52-27,0,j*52+48,128,j*52+15,128)
    }else if(i===7){
      box(0,0,512,128,'#151e2c')
      for(let j=0;j<2;j++)for(let k=0;k<3;k++)for(let a=0;a<4;a++)if((a+k)%2)box((j?412:8)+k*31,3+a*31,31,31,'#e9e9ec')
      text('F I N I S H',121,90,56,'#fff',true)
    }else if(i<=11){
      const t=i-8
      box(0,0,512,128,'#d8e7df')
      box(6,6,500,116,t===3?'#075696':'#057459')
      box(18,26,96,72,'#ffffff')
      box(21,29,90,66,'#0b559d')
      box(21,29,90,12,'#e03741')
      text(['S1','S2','S3','G4'][t],34,86,43)
      text(['海湾大道','滨海新区','临港出口','中央环路'][t],137,64,46)
      text(['COSTA BAY','RIVIERA','PORT EXIT','CIRCUIT'][t],139,103,27)
      g.translate(434,66)
      if(i===8||i===10)g.rotate(Math.PI*.25)
      if(i===9)g.rotate(-Math.PI*.25)
      poly('#ffffff',-8,44,8,44,8,-8,28,11,35,4,0,-41,-35,4,-28,11,-8,-8)
    }else if(i===12){
      box(0,0,512,128,'#eae6dc')
      for(let z=0;z<2;z++)for(let j=0;j<8;j++)if((z+j)%2)box(j*64,z*64,64,64,'#181b22')
    }else if(i===13){
      box(0,0,512,128,'#ffd020');text('APEX',19,99,96,'#121923',true)
      for(let a=0;a<4;a++)poly('#161d27',316+a*54,0,344+a*54,0,280+a*54,128,252+a*54,128)
    }else if(i===14){
      const grad=g.createLinearGradient(0,0,512,0);grad.addColorStop(0,'#ffb000');grad.addColorStop(1,'#e30471')
      g.fillStyle=grad;g.fillRect(0,0,512,128)
      text('ROAD  FEST',32,90,69,'#ffffff',true)
    }else{
      box(0,0,512,128,'#edece3');text('M O T O R',39,86,65,'#202329',true)
    }
    g.restore()
  }
  for(let j=0;j<4;j++){
    g.save();g.translate(j*512,512)
    buildings.push(rect(j*512,512,512,512))
    g.beginPath();g.rect(0,0,512,512);g.clip()
    const palette=['#cbbca4','#526978','#e3e1d6','#b8b6b1']
    const glass=['#193847','#274660','#48667d','#405963','#628299','#2c4045']
    box(0,0,512,512,palette[j])
    const count=[10,16,8,11][j],floors=[12,20,10,14][j]
    const sw=512/count,sh=512/floors
    const blur=g.createLinearGradient(0,0,0,512)
    blur.addColorStop(0,'#aacbe5');blur.addColorStop(.5,'#48758a');blur.addColorStop(1,'#344857')
    if(j===1){g.fillStyle=blur;g.fillRect(0,0,512,512)}
    for(let i=0;i<floors;i++){
      const y=Math.round(sh*i)
      for(let n=0;n<count;n++){
        const x=Math.round(sw*n),w=sw*(j===1?.967:j===0?.53:.83),h=sh*(j===1?.938:.7)
        const l=x+(sw-w)*.5,t=y+sh*.045
        box(l,t,w+1,h+1,'#213037')
        const color=glass[Math.trunc(rand()*glass.length)]
        g.globalAlpha=j===1?.48:.95
        box(l+1,t+2,w-2,h-2,color)
        g.globalAlpha=1
        if(rand()>.65&&j!==1)box(l+2,t+2,w*.36,h-2,'#f5f6e668')
        if(rand()>.95)box(l+1,t+1,w-2,h-2,'#eabe765f')
        box(l+w*.49,t,1,h,'#283942')
        if(j===1||j===2)box(x,y,1,sh,'#acc8d7')
        if(j===3)box(x-2,y,6,sh,'#4d4643')
      }
      if(j===2||j===0){
        box(0,y+sh*.68,512,sh*.13,'#e5e2d9')
        box(0,y+sh*.82,512,sh*.25,'#26202e67')
        box(0,y+sh*.54,512,1,'#e8e4df')
        for(let l=0;l<512;l+=7)box(l,y+sh*.54,1,sh*.15,'#dcd7cb')
      }
      if(j===1)box(0,y+sh-4,512,4,'#263847')
    }
    const ao=g.createLinearGradient(0,0,0,512)
    ao.addColorStop(0,'#ffffff26');ao.addColorStop(.38,'#fefbe307');ao.addColorStop(1,'#0a182691')
    g.fillStyle=ao;g.fillRect(0,0,512,512);g.restore()
  }
})
atlas.userData.shared=true
