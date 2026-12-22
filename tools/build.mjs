import {build} from 'esbuild'
import {existsSync,writeFileSync,readFileSync,mkdirSync,renameSync} from 'node:fs'
import {inflateRawSync} from 'node:zlib'
import {dirname,relative} from 'node:path'
import {createHash} from 'node:crypto'
import {zipSync} from 'fflate'
import {kartRuntime} from './engine-plugin.mjs'
import {json} from './kartsim.mjs'
import {gameModule} from './test-kit.mjs'
import {runRoadTest} from './road-test.mjs'

// Generate a small vector outline from the same track coordinates at build
// time. The selection screen never has to inflate all of the collision meshes.
function plan(bytes){
  const raw=inflateRawSync(bytes)
  const road=JSON.parse(raw.subarray(4,raw.readUInt32LE(0)),(_,v)=>v==='~neg0'?-0:v)
  const frames=road.sections.flatMap(s=>s.frames)
  const axis=key=>frames.map(f=>f.position[key])
  const xs=axis('x'),zs=axis('z')
  const x=(Math.max(...xs)+Math.min(...xs))*.5
  const z=(Math.max(...zs)+Math.min(...zs))*.5
  const scale=170/Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...zs)-Math.min(...zs))
  const xy=p=>[100+(p.x-x)*scale,100+(p.z-z)*scale].map(n=>Number(n.toFixed(1))).join(' ')
  let last='',path=''
  for(const section of road.sections){
    for(const [i,f] of section.frames.entries()){
      const pos=xy(f.position)
      if(pos!==last)path+=(i===0?'M':'L')+pos
      last=pos
    }
  }
  for(const sec of road.sections){
    const a=sec.frames.at(-1).position
    for(const edge of sec.outgoing){
      const b=road.sections[edge.section].frames[0].position
      if(Math.hypot(a.x-b.x,a.z-b.z)>1)path+='M'+xy(a)+'L'+xy(b)
    }
  }
  return {path,x,z,scale,start:xy(road.start.position)}
}
const staging=process.argv.includes('--staging'),compact=process.argv.includes('--no-weights')
const pages=process.argv.includes('--pages')
const out=pages?'dist-pages':staging?'.cache/preview':compact?'dist-lite':'dist'
const packed={},maps={}
for(const {id} of json('assets/tracks.json')){
  const data=readFileSync('assets/tracks/'+id+'.deflate')
  packed[id]=data.toString('base64')
  maps[id]=plan(data)
}
const ai={}
for(const name of pages?['pulse']:['fastest','best','pulse']){
  const file='.cache/ai/'+name+'.json'
  if(!compact&&existsSync(file))ai[name]=json(file)
}
if(pages&&!ai.pulse)throw Error('Run npm run weights before building the Pages version')
const {Race,decodeTrack,cars}=await gameModule("export {cars} from './src/engine/cars'",'road-test')
const highway=decodeTrack(Buffer.from(packed.village_R01,'base64'))
const roadTests=Object.fromEntries(cars.map(({id,spec})=>[id,runRoadTest(new Race(highway,undefined,0,spec.itemId))]))
const notices=['three','fflate','pako'].map(name=>readFileSync('node_modules/'+name+'/LICENSE','utf8'))
const result=await build({entryPoints:['src/main.ts'],bundle:true,write:false,target:'es2020',format:'iife',
  outfile:out+'/game.js',assetNames:'art/[name]-[hash]',banner:{js:'/*!\n'+notices.join('\n')+'*/'},
  minify:true,loader:{'.webp':pages?'file':'dataurl'},plugins:[kartRuntime()],legalComments:'inline',
  define:{DRIVER_WEIGHTS:JSON.stringify(ai),TRACK_PACKS:JSON.stringify(packed),TRACK_MAPS:JSON.stringify(maps),
    ROAD_TESTS:JSON.stringify(roadTests)}})
const files=Object.fromEntries(result.outputFiles.map(file=>[relative(out,file.path),file.contents]))
files['style.css']=readFileSync('src/style.css')
let html=readFileSync('src/index.html','utf8')
if(pages){
  // Keep URLs relative to the repository's Pages subpath. The Toy build
  // remains self contained, while the site can stream textures per theme.
  for(const file of ['manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png']){
    files[file]=readFileSync('web/'+file)
  }
  files['.nojekyll']=Buffer.alloc(0)
  const coast=Object.keys(files).find(path=>path.startsWith('art/bay-'))
  html=html.replace('</head>',[
    '<link rel="manifest" href="./manifest.webmanifest">',
    '<link rel="apple-touch-icon" sizes="180x180" href="./icon-180.png">',
    '<link rel="preload" as="image" crossorigin href="./'+coast+'">',
    '</head>',
  ].join('\n'))
  for(const name of ['game.js','style.css']){
    const version=createHash('sha256').update(files[name]).digest('hex').slice(0,12)
    html=html.replace('./'+name,'./'+name+'?v='+version)
  }
}
files['index.html']=Buffer.from(html)
for(const [name,data] of Object.entries(files)){
  mkdirSync(dirname(out+'/'+name),{recursive:true})
  writeFileSync(out+'/'+name+'.tmp',data)
  renameSync(out+'/'+name+'.tmp',out+'/'+name)
}
console.log('Built',out,'with',Object.keys(ai).length,'neural drivers')
if(!staging&&!pages){
  const archive=zipSync(files,{level:9})
  const name=compact?'solar-gt-lite-toy.zip':'solar-gt-toy.zip'
  writeFileSync(name,archive)
  console.log(name,(archive.length/1048576).toFixed(2),'MiB')
}
if(process.argv.includes('--serve'))await import('./serve.mjs')
