// node tools/survey.mjs <comma-separated track ids, or all> <shots per track>
import {build} from 'esbuild'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {kartRuntime} from './engine-plugin.mjs'
import {json} from './kartsim.mjs'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
const all=json('assets/tracks.json')
const sel=process.argv[2]||'all'
const ids=sel==='all'?all.map(t=>t.id):sel==='sky'?[]:sel.split(',')
const count=Number(process.argv[3]||6)
const out=process.env.SURVEY||'.cache/survey'
mkdirSync(out,{recursive:true})
const files=Object.fromEntries(ids.map(id=>[id,readFileSync('assets/tracks/'+id+'.deflate').toString('base64')]))
await build({entryPoints:['tests/scene.ts'],outfile:out+'/app.js',bundle:true,target:'es2020',
  plugins:[kartRuntime()],loader:{'.webp':'dataurl'},define:{TRACK_PACKS:JSON.stringify(files),TRACK_MAPS:'{}'}})
writeFileSync(out+'/index.html','<!doctype html><html><meta charset="utf-8"><title>Survey</title><body><script src="./app.js"></script></body></html>')
const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--enable-gpu','--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--use-angle='+(process.env.ANGLE||'gl'),'--ozone-platform=x11']})
try{
 const width=Number(process.env.WIDTH||672),height=Math.round(width*9/16)
 const p=await b.newPage({viewport:{width,height}})
 p.on('pageerror',e=>console.log('ERROR',e.message,e.stack?.slice(0,260)))
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,500))})
 await p.goto(pathToFileURL(process.cwd()+'/'+out+'/index.html').href+'?quality='+(process.env.QUALITY??'auto')+'&camera='+(process.env.CAMERA??'chase'))
 if(sel==='sky'){
   const result=await p.evaluate(()=>window.skyCheck())
   console.log('Sky meridian',result)
   if(result.contrast<40||result.peak>5||result.mean>.1)throw Error('Sky seam or blank frame')
 }
 for(const id of ids){
  const sample=await p.evaluate(([id,sky])=>window.choose(id,sky),[id,process.env.WEATHER])
  const records=[]
  const locations=process.env.METRES?process.env.METRES.split(',').map(Number):Array.from({length:count},(_,j)=>j*sample.length/count)
  for(const [j,distance] of locations.entries()){
    const {frame,...meta}=await p.evaluate(args=>args.drive?window.inspectRace(args):window.photograph(args),{distance,drive:!!process.env.DRIVE,showCar:!!process.env.CAR,elevation:Number(process.env.HEIGHT||2.5),offset:Number(process.env.SHIFT||0),reverse:!!process.env.REVERSE})
    writeFileSync(out+'/'+id+'-'+String(j).padStart(2,'0')+'.jpg',Buffer.from(frame.slice(frame.indexOf(',')+1),'base64'))
    records.push(meta)
  }
  writeFileSync(out+'/'+id+'.json',JSON.stringify(records,null,2))
  console.log(id,Math.round(sample.length),'m',Math.round(Math.max(...records.map(r=>r.tris))/1000)+'k tris',Math.max(...records.map(r=>r.draws))+' calls')
 }
}finally{await b.close()}
