// Build-time bridge to the checkout supplied alongside this project. These
// dependencies, the trainer and the archive readers never run in the Toy.
import { build } from 'esbuild'
import { readFileSync, mkdirSync, existsSync } from 'node:fs'
import { resolve, basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { inflateSync } from 'node:zlib'
import { createHash } from 'node:crypto'

export const root = resolve('KartSim')
export const client = join(root, 'client/src')
export const bench = join(root, 'kart-train/webclone/bench')
const cache = resolve('.cache')
mkdirSync(cache, {recursive:true})
export const read = path => readFileSync(path, 'utf8')
export const json = path => JSON.parse(read(path))

export const raw = {
  name: 'raw',
  setup(b) {
    b.onResolve({filter:/\?(raw|url)$/}, a=>({path:resolve(a.resolveDir,a.path.split('?')[0]), namespace:'raw'}))
    b.onLoad({filter:/.*/, namespace:'raw'}, a=>({contents:read(a.path),loader:'text'}))
  },
}
const benchPlugin = {
  name: 'bench',
  setup(b) {
    b.onResolve({filter:/^\.\/src\//}, (a)=>{
      if (!a.importer.startsWith(bench)) return
      let path=resolve(client,a.path.slice(6))
      if (!existsSync(path)) path += '.ts'
      return {path}
    })
    // kart-train normally applies its upstream/*.patch to a private build copy.
    b.onLoad({filter:/\/timeattack\/lifecycle\.ts$/}, ({path})=>{
      const text=read(path)
      const phase=read(join(bench,'../upstream/start-obstacle-phase.patch')).match(/^\+(export const START_OBSTACLE_PHASE_MS = \d+;)/m)[1]
      return {contents:text.includes(phase)?text:phase+'\n'+text,loader:'ts'}
    })
  }
}
export async function toolModule(name, contents) {
  const file = join(cache,name+'.mjs')
  await build({stdin:{contents,resolveDir:process.cwd(),loader:'ts'},target:'node22', bundle:true, platform:'node',format:'esm',
    outfile:file,plugins:[raw,benchPlugin], logLevel:'warning',loader:{'.csv':'text','.xml':'text','.kml':'text','.txt':'text'}})
  globalThis.document ??= {createElement:()=>({relList:{supports:()=>true}})}
  return import(pathToFileURL(file))
}

let index
export function archives(){
  return index ??= JSON.parse(inflateSync(readFileSync(join(root,'mirror/__p3553/archive-index'))).toString(),
    (_key,val)=>val?.$u8?Uint8Array.from(Buffer.from(val.$u8,'base64')):val)
}
function source(name) {
  const path = join(root, 'mirror/p3553',basename(name))
  let data = readFileSync(path)
  // A selective git lfs fetch is sufficient. Never alter the user's checkout.
  if (data.length < 192 && data.toString().startsWith('version https://git-lfs')) {
    const oid = data.toString().match(/oid sha256:([0-9a-f]{64})/)[1]
    const file = join(root,'.git/lfs/objects',oid.slice(0,2),oid.slice(2,4),oid)
    if (!existsSync(file)) throw new Error('Run git -C KartSim lfs fetch --include=mirror/p3553/'+name+' --exclude="" origin HEAD')
    data=readFileSync(file)
    if(createHash('sha256').update(data).digest('hex')!==oid) throw new Error('Bad LFS object '+name)
  }
  return Object.assign(new Blob([data]),{name})
}
export function archiveFor(track) {
  const match = archives().rho.find(o=>o.name==='track_'+track+'.rho')
  if(match)return {name:match.name,entry:match,path:'track.1s'}
  return packFile('track_/'+track+'/track.1s')
}
export function packFile(path) {
  for(const entry of archives().rho5){
    const file = entry.files.find(o=>o.path===path)
    if(file) return {name:entry.parts.find(p=>p.id===file.partId).name,entry,path}
  }
  throw new Error('Missing file '+path)
}
export function readProjectFile(lib,{name,entry,path}) {
  const reader = entry.parts ?
    new lib.Rho5Reader(entry, entry.parts.map(part=>part.name===name?source(name):{name:part.name,size:part.size})) :
    new lib.RhoReader(source(name),entry)
  return reader.read(path)
}
export const referenceImports = `
  export { RhoReader } from "./KartSim/client/src/codecs/rho"
  export { Rho5Reader } from "./KartSim/client/src/codecs/rho5"
  export { y9 as parse, L6 } from "./KartSim/client/src/generated/formats.js"
  export { J5 } from "./KartSim/client/src/generated/formats.js"
  export { el, v90, xa } from "./KartSim/client/src/generated/library.js"
  export { ModelBinaryCursor } from "./KartSim/client/src/resources/model-binary-cursor"
  export { ModelObjectReader } from "./KartSim/client/src/resources/model-object-reader"
  export { createModelRecordDecoders } from "./KartSim/client/src/resources/model-record-decoders"
  export { extractTrackRoute } from "./KartSim/client/src/resources/track-model-admission"
  export { bundledVehicleSpecCatalog } from "./KartSim/client/src/physics/bundled"
  export { vehiclePhysicsParameters } from "./KartSim/client/src/driving/physics-parameters"
  export { speedLevelStartForces } from "./KartSim/client/src/physics/body-param"
  export { cv } from "./KartSim/client/src/generated/vehicle.js"
  export { KartEnv, speedTypeSpec } from "./KartSim/kart-train/webclone/bench/kartenv"
`
