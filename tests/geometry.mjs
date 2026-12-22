import {Vector3,Triangle} from 'three'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gameModule} from '../tools/test-kit.mjs'
const {decodeTrack,tracks,Race,RoadLine,place,width,roadFaces,chevrons,landingMat,iceDeck}=await gameModule(`
  export * from './src/art/route.ts'
  export * from './src/art/surfaces.ts'
  export * from './src/art/borders.ts'
  export * from './src/art/ice-deck.ts'
`)

function deckIndex(line){
  const index=new Map()
  const cell=n=>Math.floor(n/14)
  for(const {pts} of roadFaces(line)){
    const x=pts.map(p=>cell(p.x)),z=pts.map(p=>cell(p.z))
    const t=new Triangle(...pts)
    for(let i=Math.min(...x);i<=Math.max(...x);i++)for(let j=Math.min(...z);j<=Math.max(...z);j++){
      const key=i*65536+j
      if(!index.has(key))index.set(key,[])
      index.get(key).push(t)
    }
  }
  const closest=new Vector3()
  return (p,tolerance=.05)=>{
    for(let i=cell(p.x-tolerance);i<=cell(p.x+tolerance);i++)for(let j=cell(p.z-tolerance);j<=cell(p.z+tolerance);j++){
      const faces=index.get(i*65536+j)??[]
      if(faces.some(t=>t.closestPointToPoint(p,closest).distanceToSquared(p)<=tolerance**2))return true
    }
    return false
  }
}
let total=0,arrows=0,roadSamples=0
for(const {id} of tracks){
  const data=decodeTrack(readFileSync('assets/tracks/'+id+'.deflate')),race=new Race(data)
  const line=new RoadLine(data,race.world)
  const deck=deckIndex(line)
  const missing=[],unsupported=[],onLip=[]
  const up=new Vector3(0,1,0)
  if(id==='ice_I05'||id==='ice_R04'){
    const {span,jumps,piers,stations}=iceDeck(line)
    assert.equal(span.faces.length,id==='ice_I05'?60:42)
    assert.equal(jumps.faces.length,id==='ice_I05'?0:32)
    assert.equal(stations.length,span.faces.length/2+1)
    assert(piers.length>=12)
    let prev=stations[0].center
    for(const {center,pier,stayed} of piers){
      assert(prev.distanceTo(center)<35,id+' unsupported span')
      assert(deck(center,.08),id+' support misses upper deck')
      assert(line.clear(pier,2.4),id+' pier on lower lane')
      if(!stayed)for(let i=0;i<=65;i++){
        const p=center.clone().lerp(pier,i/65)
        p.y-=1.14
        const hit=race.world.rayQuery(p,{x:0,y:-5.45,z:0},false)
        assert(!hit||!deck(hit.point,.12),id+' low clearance under crossbar')
      }
      prev=center
    }
    assert(prev.distanceTo(stations.at(-1).center)<35,id+' unsupported end')
    console.log(id,piers.length,'piers,',span.faces.length,'upper faces,',jumps.faces.length,'jump faces')
  }
  for(const span of line.borders){
    const {a,b,out,station:s}=span
    // End posts are 22 cm wide including their concrete feet. A rail
    // also needs a deck behind its inward face across the whole segment.
    for(const t of [0,.07,.25,.5,.75,.93,1]){
      const foot=a.clone().lerp(b,t)
      if(!deck(foot,.22))unsupported.push(Math.round(s.m))
      if(t>0&&t<1&&!deck(foot.addScaledVector(out,-.16),.125))onLip.push(Math.round(s.m))
      total++
    }
  }
  for(const s of line.stations){
    if(!s.supported)continue
    for(const k of [-.65,0,.65]){
      const p=place(s,k*Math.min(15,width(s,k)))
      const h=line.world.rayQuery(p.clone().addScaledVector(up,1.1),{x:0,y:-2.25,z:0},false)
      if(!h||h.normal.y<.43||h.roadDescriptor.road.attributes.some(a=>a.value.includes('리셋')))continue
      roadSamples++
      if(!deck(h.point)&&!(id==='china_I04'&&landingMat(h.point)))missing.push(Math.round(s.m))
    }
  }
  const panels=chevrons(line)
  for(const {s,plaque,normal,horizontal,sign,foot} of panels){
    assert(deck(foot,.22),id+' unsupported direction board at '+Math.round(s.m))
    assert(horizontal.dot(s.right)>0,id+' mirrored UV basis')
    assert(normal.dot(s.fwd)<0,id+' panel faces away from traffic')
    assert(normal.dot(s.right)*sign<0,id+' panel faces away from the road')
    assert.equal(plaque,s.curvature>0?1:2)
    assert(s.curvature*sign<0,id+' board should sit outside bend')
    arrows++
  }
  assert(panels.length>0,id+" has no direction boards")
  assert.deepEqual(missing,[],id+" uncovered road")
  assert.deepEqual(unsupported,[],id+" unsupported guard rail")
  assert.deepEqual(onLip,[],id+" gap at the foot of the rail")
  const issues=list=>list.length+' '+[...new Set(list)].slice(0,9).join(',')
  console.log(id,panels.length,'arrows',line.borders.length,'rails | gap',issues(missing),'| foot',issues(unsupported),'| edge',issues(onLip))
}
console.log({arrows,total,roadSamples})
