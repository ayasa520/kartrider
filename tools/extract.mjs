// Only numbers the simulation consumes leave the build machine. In particular
// do not serialise a triangle's origin, material, texture or source scene.
import { mkdirSync, writeFileSync } from 'node:fs'
import { deflateRawSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { toolModule, referenceImports, archiveFor, packFile, readProjectFile, json } from './kartsim.mjs'

const ids = [
  'village_R01','village_I03','village_I04','village_I02','village_R02','village_R08',
  'forest_I01','forest_I03','forest_R02','desert_I02','desert_I03',
  'ice_I03','ice_I05','ice_R04','china_I04','china_R01',
]
const clips=name=>Array.from({length:7},(_,i)=>packFile('kart_/'+name+'/f0'+i+'.1s'))
if(process.argv.includes('--list')){
  console.log([...new Set([...ids.map(archiveFor),...clips('zenithXUN'),...clips('practiceV1')].map(a=>'mirror/p3553/'+a.name))].join(','))
  process.exit(0)
}
mkdirSync('assets/tracks',{recursive:true})
const reference=await toolModule('oracle',referenceImports)
const vehicles=json('KartSim/server-go/internal/data/economy/vehicle-details.json').vehicles
const profiles={}
for(const internalId of ['zenithXUN','practiceV1']){
const cfg=vehicles.find(x=>x.identity.internalId===internalId)
const sequences=clips(internalId)
const {itemId,systemKey}=cfg.identity

const attrs = Object.entries(cfg.body).map(([name,value])=>({name,value}))
const visual = reference.cv({body:{attributes:attrs}})
const {autoChargeLowSpeed,driftGaugeReset,wheelPosition,transformTime,isTransformAutoCharge}=visual
const spec = reference.bundledVehicleSpecCatalog().createVehicleParameters({itemId,systemKey},7,cfg.body,'国服').spec
const params = reference.speedLevelStartForces(reference.speedTypeSpec(spec,'国服',7),cfg.body,'国服',7)
const bytesForBounds = await readProjectFile(reference,packFile(cfg.identity.path))
const {rootBounds}=reference.J5(reference.xa(bytesForBounds))
const {rawHalfWidth,rawHalfLength,scaleX,scaleY,rawHeight}=reference.v90(
  reference.el(rootBounds,spec.footprintExtent0,spec.footprintExtent1),{scaleX:1,scaleY:1,height:1})
const box={rawHalfWidth,rawHalfLength,scaleX,scaleY,rawHeight}
assert(box.rawHalfWidth>0&&box.rawHalfLength>0)
const tuning = reference.vehiclePhysicsParameters(params,visual,cfg.identity.engineGrade)
const clipMs = {}
// Timers are part of the physics. They control the instant at which the
// multiplier changes. Discard all transforms, visibility keys and model data.
for (const [i,entry] of sequences.entries()) {
  const bytes=await readProjectFile(reference,entry)
  const cursor=new reference.ModelBinaryCursor(new Uint8Array(bytes))
  const reader=new reference.ModelObjectReader(reference.createModelRecordDecoders(reference.L6))
  const sequence=reader.readObject(cursor).value
  assert.equal(sequence.className,'KartSequence')
  assert.equal(cursor.remaining,0)
  let duration=0
  for(const channel of sequence.channels){
    const prs=channel.prs.value
    for(const [key,j] of [['position',1],['rotation',3],['scale',5]]){
      if(prs[key])duration=Math.max(duration,prs.firstLastCache[j])
    }
    const vis=channel.visibility.value.visibility.value
    if(vis.kind==='fixed'&&vis.records.length>1){
      const record=vis.records.at(-1)
      duration=Math.max(duration,new DataView(record.buffer,record.byteOffset,record.byteLength).getUint32(0,true))
    }
  }
  clipMs[i]=duration
}
const profile={itemId,systemKey,internalId,engineGrade:cfg.identity.engineGrade,body:cfg.body,
  visual:{autoChargeLowSpeed,driftGaugeReset,wheelPosition,transformTime,isTransformAutoCharge},box,clipMs}
profiles[itemId]=profile
writeFileSync(itemId===0?'assets/practice.json':'assets/spec.json',JSON.stringify({itemId,tuning,box,clipMs,transformTime,isTransformAutoCharge},null,2)+'\n')
console.log(itemId,'CN 7',box,clipMs)
}
writeFileSync('.cache/kart-profiles.json',JSON.stringify({version:1,profiles}))
if(process.argv.includes('--karts'))process.exit(0)
const maps=json('KartSim/kart-train/webclone/rl/maps.json')
const tracks=[]
for (const id of ids) {
  const info=maps.find(m=>m.track===id)
  const raw = new Uint8Array(await readProjectFile(reference,archiveFor(id)))
  writeFileSync('.cache/'+id+'.1s',raw)
  const road=reference.extractTrackRoute(reference.parse(raw),'time-attack',{})
  const {sections,firstSection,lastSection,start,collisionTriangles:triangles}=road
  assert.equal(road.deferredRoadTriangles.length,0,id+' moving road')
  assert.deepEqual(road.roadIssues,[])
  assert.deepEqual(road.runtimeIssues,[])
  assert(!sections.some(s=>s.surface?.startsWith('rail')),id+' has a rail')
  assert(info.trainable&&!info.relaxedBlockers?.length,id+' requires extra logic')

  const descriptors=[]
  const data = new Float32Array(triangles.length*16)
  let i=0
  for (const tri of triangles) {
    for(const vec of [tri.a,tri.b,tri.c,tri.normal,tri.auxiliaryDirection]){
      for(const n of [vec.x,vec.y,vec.z]){
        assert.equal(Math.fround(n),n)
        data[i++]=n
      }
    }
    const desc=JSON.stringify(tri.roadDescriptor.road.attributes)
    let k=descriptors.indexOf(desc)
    if(k===-1) k=descriptors.push(desc)-1
    data[i++]=k
  }
  const head = {id, laps:info.laps, firstSection,lastSection, start, sections,
    attributes:descriptors.map(d=>JSON.parse(d))}
  // Preserve negative zero through JSON as well as the binary float buffer.
  const header=Buffer.from(JSON.stringify(head,(_k,val)=>Object.is(val,-0)?'~neg0':val))
  const prefix=Buffer.alloc(4+Math.ceil(header.length/4)*4,32)
  prefix.writeUInt32LE(prefix.length)
  header.copy(prefix,4)
  const packed=deflateRawSync(Buffer.concat([prefix,Buffer.from(data.buffer)]),{level:9})
  writeFileSync('assets/tracks/'+id+'.deflate',packed)
  let lap=0, s=firstSection
  const visited = new Set()
  while (!visited.has(s)){
    visited.add(s)
    lap+=sections[s].length
    if(s===lastSection)break
    s=sections[s].outgoing[0].section
  }
  assert.equal(s,lastSection)
  const [region,title]=info.name.split(' ')
  tracks.push({id,title,region,laps:info.laps,distance:Math.round(lap),difficulty:info.difficulty,triangles:triangles.length,sections:sections.length})
  console.log(id,title,sections.length,'sections',triangles.length,'triangles',Math.round(packed.length/1024)+' KiB')
}
writeFileSync('assets/tracks.json',JSON.stringify(tracks,null,2)+'\n')
