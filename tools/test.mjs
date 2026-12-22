import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {toolModule,referenceImports,json} from './kartsim.mjs'
import {gameModule} from './test-kit.mjs'
import {runRoadTest} from './road-test.mjs'

const {Race,tracks,decodeTrack,NeuralPilot,DrivingStats,LivePilot,cars,modelFor}=await gameModule(`
 export * from './src/engine/cars.ts'
 export * from './src/engine/neural.js'
 export * from './src/engine/skills.ts'
 export * from './src/engine/pilot.ts'
`)
const road=id=>decodeTrack(readFileSync('assets/tracks/'+id+'.deflate'))
const highway=road('village_R01')
for(const [id,key,ms,peak,stop] of [['v12',1587,480,244.63,16.25],['gt',0,528,234.33,16.23]]){
  const car=cars[modelFor(key)]
  const race=new Race(highway,undefined,0,car.spec.itemId)
  assert.equal(car.id,id)
  assert.equal(race.spec,car.spec)
  const run=runRoadTest(race)
  assert.equal(run.hundred,ms)
  assert.equal(run.peak,peak)
  assert.equal(run.stop,stop)
  assert.equal(run.samples.length,41)
  console.log(car.name,run.hundred,'ms to 100 km/h,',run.peak,'km/h launch,',run.stop,'m stop')
}
const actions=[2,3,0,1,4,5,8,11]
function edges(from,to){
  return actions.filter(a=>(from^to)&(1<<a)).map(a=>({action:a,down:!!(to&(1<<a)),sourceKind:'keyboard'}))
}
function keySet(bits){
  return {up:!!(bits&4),down:!!(bits&8),left:!!(bits&1),right:!!(bits&2),drift:!!(bits&16),boost:!!(bits&32),exceed:!!(bits&256)}
}
function queue(){
  return {edges:[],drain(){const transitions=this.edges;this.edges=[];return {transitions,cancelled:false}}}
}
function verifyFinite(r){
  for(const v of [r.body.position,r.body.forward,r.body.linearVelocity,r.body.up])for(const n of [v.x,v.y,v.z])assert(Number.isFinite(n))
  for(const n of [r.speed,r.gauge,r.exceed,r.steer,r.camera.horizontalFovDegrees])assert(Number.isFinite(n))
}
const props=['a','b','c','normal','auxiliaryDirection']
const haveOriginal=existsSync('.cache/kart-profiles.json')&&tracks.every(t=>existsSync('.cache/'+t.id+'.1s'))
if(process.argv.includes('--reference'))assert(haveOriginal,'Run npm run tracks before comparing original data')
const oracle=haveOriginal?await toolModule('oracle',referenceImports):null
let compared=0,total=0
for(const info of tracks){
  const data=road(info.id)
  assert.equal(info.laps,data.laps)
  assert.equal(info.id,data.id)
  assert.equal(info.triangles,data.collisionTriangles.length)
  for(const k of [1587,0]){
    const r=new Race(data,undefined,0,k)
    const ref=oracle&&new oracle.KartEnv({track:'.cache/'+data.id+'.1s',trackId:data.id,laps:data.laps,kartItemId:k})
    if(ref){
      ref.reset(undefined,0)
      if(k===1587){
        assert.equal(ref.obstacles?.count??0,0,info.id+' moving obstacles')
        assert.deepEqual(data.start,ref.road.start)
        assert.deepEqual(data.sections,ref.road.sections)
        assert.equal(data.collisionTriangles.length,ref.road.collisionTriangles.length)
        for(const [idx,tri] of data.collisionTriangles.entries()){
          const source=ref.road.collisionTriangles[idx]
          for(const key of props)assert.deepEqual(tri[key],source[key],info.id+' '+idx+' '+key)
          assert.deepEqual(tri.roadDescriptor.road.attributes,source.roadDescriptor.road.attributes)
          total++
        }
      }
      assert.deepEqual(r.body,ref.v.body)
    }
    let prev=0
    for(const [bits,count] of [[4,105],[6,5],[22,12],[5,14],[4,13],[0,3],[4,42],[260,8],[36,6],[4,18],[8,22],[4,12]]){
      for(let i=0;i<count;i++){
        if(ref?.done)break
        const input=edges(prev,bits)
        prev=bits
        ref?.step(keySet(bits))
        r.step(input)
        verifyFinite(r)
        if(ref){
          assert.deepEqual(r.body,ref.v.body,info.id+' item '+k+' ms '+r.elapsed)
          assert.equal(r.v.runtime.committedGauge,ref.v.runtime.committedGauge)
          assert.equal(r.v.runtime.physicsState,ref.v.runtime.physicsState)
          assert.equal(r.v.runtime.instantGauge,ref.v.runtime.instantGauge)
          assert.equal(r.v.state.nitro,ref.v.state.nitro)
          compared++
        }
      }
    }
  }
}
console.log(tracks.length,'tracks,',total,'reference triangles,',compared,'matched vehicle ticks')
if(!haveOriginal)console.log('Reference comparisons skipped, run npm run tracks to enable them')

for(const [name,time,sprays] of [['fastest',98128,46],['best',102640,11],['pulse',95904,24]]){
  const file='.cache/ai/'+name+'.json'
  if(!existsSync(file)){console.log(name,'weights unavailable, skipping neural test');continue}
  const r=new Race(highway,undefined,0,0)
  const net=new NeuralPilot(r,json(file)),s=new DrivingStats()
  while(!r.finished&&r.elapsed<120000){
    net.tick(r)
    s.observe(r,net.keys)
    verifyFinite(r)
  }
  assert.equal(r.elapsed,time)
  assert.equal(r.times.length,2)
  assert.equal(r.finished,true)
  assert.equal(r.times[0]+r.times[1],r.elapsed)
  assert.equal(r.resets,0)
  assert.equal(s.hits,0)
  assert.equal(s.sprays.length,sprays)
  if(name==='best')assert.deepEqual(s.links.map(l=>l.second-l.first),[576,544])
  console.log(name,r.times,'ms',net.driver.decisions,'decisions',sprays,'sprays',s.links.length,'links')
}
// Exercise actual client transition dispatch, not just the training environment.
for(const step of [1,16]){
  const r=new Race(highway),q=queue(),bot=new LivePilot()
  r.startLive(q)
  assert.equal(r.elapsed,-3000)
  let last=0
  while(!r.finished&&r.elapsed<175000){
    const bits=bot.decide(r,step)
    q.edges.push(...edges(last,bits))
    last=bits
    r.advance(step)
    bot.observe(r)
  }
  assert(r.finished&&r.times.length===2)
  assert.equal(r.resets,0)
  assert.equal(bot.hits,0)
  assert(bot.longestDrag>=2100)
  assert(bot.links.length>0)
  console.log('live',step,'ms',r.times,'longest drag',bot.longestDrag,'Link gaps',bot.links.map(l=>l.second-l.first))
}
