import {cars} from '../engine/cars'
import {el,setText} from './data'

type RoadTest={hundred:number,twoHundred:number,peak:number,stop:number,samples:number[]}
declare const ROAD_TESTS:Record<string,RoadTest>
const tests=ROAD_TESTS
type Car=typeof cars[number]
type Setup=Car['spec']['tuning']
const seconds=(ms:number)=>(ms/1000).toFixed(2)+' s'
const percent=(x:number)=>Math.round(x*100)+'%'
const factor=(x:number)=>x.toFixed(2)+'×'

// A shared axis per quantity, in the vehicle's own units. The small white
// marker locates the other car on the same scale, even after a paint swap.
const meters:[string,(t:Setup)=>number,number,(n:number)=>string][]=[
  ['漂移脱离力',t=>t.driftEscapeForce,6000,String],
  ['集气保留',t=>t.driftGaguePreservePercent,1,percent],
  ['小喷加成',t=>t.driftBoostMulAccelFactor-1,.6,n=>'+'+percent(n)],
  ['氮气时长',t=>t.normalBoosterTime,4000,seconds],
  ['超越加成',t=>t.instAccelFactor-1,.3,n=>'+'+percent(n)],
]
function performanceBars(){
  return meters.map(([name])=>{
    const row=document.createElement('div')
    row.innerHTML='<span>'+name+'</span><b></b><i aria-hidden="true"></i>'
    el('ratings').appendChild(row)
    return row
  })
}

// Each curve spans 3.2 seconds on the same 0–260 km/h scale.
function speedPlot(car:Car){
  const points=tests[car.id].samples.map((v,i)=>i*10+','+(260-v).toFixed(1)).join(' ')
  return '<polyline points="'+points+'"/>'
}
function comparison(){
  const cell=(value:(c:Car)=>string|number)=>cars.map(c=>'<td>'+value(c)+'</td>').join('')
  const group=(label:string)=>'<tr class="section"><th colspan="3">'+label+'</th></tr>'
  const row=(label:string,read:(c:Car)=>string|number)=>'<tr><th scope="row">'+label+'</th>'+cell(read)+'</tr>'
  const param=(label:string,read:(t:Setup)=>string|number)=>row(label,c=>read(c.spec.tuning))
  el('comparison').innerHTML=
    '<thead><tr><th scope="col">车辆</th>'+cars.map(c=>'<th scope="col">'+c.name+'</th>').join('')+'</tr></thead>'+
    '<tbody><tr class="plot"><th scope="row">起步曲线<small>0 – 3.2 s</small></th><td colspan="2">'+
    '<svg viewBox="0 0 400 260" preserveAspectRatio="none" role="img" aria-label="两车起步速度曲线">'+
    '<path d="M0 60H400M0 160H400M0 259H400M125 0V260M250 0V260M375 0V260"/>'+cars.map(speedPlot).join('')+'</svg></td></tr>'+
    row('0–100 km/h',c=>seconds(tests[c.id].hundred))+
    row('0–200 km/h',c=>seconds(tests[c.id].twoHundred))+
    row('起步峰值',c=>tests[c.id].peak.toFixed(1)+' km/h')+
    row('100–0 km/h',c=>tests[c.id].stop.toFixed(2)+' m')+
    group('漂移与小喷')+
    param('漂移脱离力',t=>t.driftEscapeForce)+
    param('集气保留',t=>percent(t.driftGaguePreservePercent))+
    param('集气上限',t=>t.driftMaxGauge)+
    param('小喷倍率',t=>factor(t.driftBoostMulAccelFactor))+
    param('小喷时长',t=>seconds(t.driftBoostTick))+
    group('起步与氮气')+
    param('起步加速力',t=>t.startForwardAccelSpeed.toFixed(1))+
    param('起步加速时长',t=>seconds(t.startBoosterTimeSpeed))+
    param('氮气时长',t=>seconds(t.normalBoosterTime))+
    param('氮气倍率',t=>t.boostAccelFactor.toFixed(3)+'×')+
    param('双重加速倍率',t=>factor(t.dualMulAccelFactor))+
    param('氮气槽位',t=>t.speedSlotCapacity)+
    group('超越加速')+
    param('超越倍率',t=>factor(t.instAccelFactor))+
    param('最低能量',t=>percent(t.instAccelGaugeMinUsable/t.instAccelGaugeLength))+
    param('满槽时长',t=>seconds(t.instAccelGaugeLength))+
    param('冷却时间',t=>seconds(t.instAccelGaugeCooldownTime))+
    group('操控与制动')+
    param('最大转向角',t=>t.maxSteerDeg+'°')+
    param('转向约束',t=>t.steerConstraint.toFixed(3))+
    param('弯道牵引系数',t=>t.cornerDrawFactor.toFixed(3))+
    param('空气阻力系数',t=>t.dragFactor.toFixed(3))+
    param('抓地制动力',t=>t.gripBrake)+
    param('滑行制动力',t=>t.slipBrake)+'</tbody>'
}

let bars:HTMLElement[]|undefined
export function showPerformance(model:number){
  if(!bars){bars=performanceBars();comparison()}
  const car=cars[model],test=tests[car.id],other=cars[1-model]
  setText('garageIndex','0'+(model+1)+' / 0'+cars.length)
  setText('garageModel',car.name)
  setText('accel100',(test.hundred/1000).toFixed(2))
  setText('launchPeak',Math.round(test.peak))
  el('comparison').dataset.selected=car.id
  bars.forEach((row,i)=>{
    const [,read,max,format]=meters[i],value=read(car.spec.tuning)
    row.querySelector('b')!.textContent=format(value)
    row.style.setProperty('--bar',String(value/max))
    row.style.setProperty('--other',read(other.spec.tuning)/max*100+'%')
  })
}
