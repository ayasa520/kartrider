import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {gameModule} from '../tools/test-kit.mjs'

// Independent of the optional neural weights. Inspect the actual tyres'
// path through the game world using controls only, including jumps and forks.
const {Race,RoadLine,decodeTrack,tracks,drive,visibleSupport,landingMat,mirrorPlanes}=await gameModule(`
  export * from './src/art/route.ts'
  export * from './src/art/surfaces.ts'
  export * from './src/art/mirrors.ts'
  export * from './tests/drive.ts'
`)
const results=[]
let checks=0
let slopeViews=0,flyingViews=0
for(const {id} of tracks){
  const race=new Race(decodeTrack(readFileSync('assets/tracks/'+id+'.deflate')))
  const line=new RoadLine(race.road,race.world)
  const deck=visibleSupport(line)
  const holes=new Set()
  let sampled=0,hits=0,air=0
  for(let frame=0;frame<10000&&race.lap===1;frame++){
    drive(race,58)
    if(race.wall)hits++
    const {x,y,z}=race.body.position
    if(id==='village_R01'){
      const {m}=line.nearest(x,y,z)
      if((m>928&&m<962)||!race.grounded){
        const planes=mirrorPlanes(race,line,new Vector3().copy(race.camera.position))
        if(m>928&&m<962){
          assert.equal(planes.length,2,'missing preview of uphill surface at '+m)
          assert(planes.some(v=>v.normal.y<.973)&&planes.some(v=>v.normal.y>.999))
          slopeViews++
        }
        if(!race.grounded){
          assert(planes.length,'lost reflection on takeoff at '+m)
          flyingViews++
        }
      }
    }
    if(!race.grounded){air++;continue}
    if(race.resetPhase)continue
    const hit=race.world.rayQuery({x,y:y+.35,z},{x:0,y:-1.35,z:0},false)
    if(!hit||hit.normal.y<.43)continue
    sampled++
    if(!deck(hit.point,.1)&&!(id==='china_I04'&&landingMat(hit.point))){
      holes.add(Math.round(line.nearest(x,y,z).m))
    }
  }
  checks+=sampled
  results.push({id,lap:race.lap,resets:race.resets,sampled,holes:[...holes]})
  console.log(id,'lap',race.lap,'time',race.elapsed,'resets',race.resets,'contact frames',hits,
    'air frames',air,'road samples',sampled,'missing',holes.size,[...holes].slice(0,8).join(','))
}
for(const {id,lap,resets,sampled,holes} of results){
  assert(lap>1,id+' did not complete the circuit')
  assert.equal(resets,0,id+' reset while completing the lap')
  assert(sampled>1000,id+' insufficient road contacts')
  assert.deepEqual(holes,[],id+' missing road beneath vehicle')
}
assert(slopeViews>20&&flyingViews>25)
console.log(results.length,'complete laps,',checks,'surface checks,',slopeViews,'grade and',flyingViews,'airborne views')
