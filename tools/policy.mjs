import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { unzipSync } from 'fflate'

// Published actor checkpoints contain float arrays in torch ZIPs. Pickle and
// optimizer members are deliberately ignored. Only the pinned layouts below
// may be converted, and no code from the downloaded repository is executed.
const models={
  fastest:['475a2c40ed97f9dac17c5710091ed881bc8bb2521e97ec25203d2de0698b1f58',1,98.128],
  pulse:['2f681e9818c34419dfab3979ba910e27f04beca3d50d03d4bce08eba3d9c891a',1,95.904],
  ppo:['f6d19ac410beca5b6ec63668b3f9a77edbfafa3bcbd1814b9f6c460e22499b09',2,100.064],
  best:['d9617f69f783bd870f939f7bf28c637234ac54dab313a6f84be69e813c2462fd',2,102.64]
}
const folder='.cache/ai'
mkdirSync(folder,{recursive:true})
for(const name of process.argv.length>2?process.argv.slice(2):Object.keys(models)){
  const [digest,repeat,seconds]=models[name]
  const url=name==='best'?'https://huggingface.co/daviddwlee84/kartsim-ppo-village_R01/resolve/7d966a396e762c86a2761e47824badfea8580575/best.pt':
    'https://raw.githubusercontent.com/xyxjxyxj11-stack/kartsim-rl/d79e086d5069e116894cacc6b531c5bc5aa5d235/checkpoints/'+name+'.pt'
  const file=folder+'/'+name+'.pt'
  if(!existsSync(file)){
    const res=await fetch(url)
    if(!res.ok)throw Error(res.status+' '+url)
    writeFileSync(file,new Uint8Array(await res.arrayBuffer()))
  }
  const zip=readFileSync(file)
  if(createHash('sha256').update(zip).digest('hex')!==digest)throw Error('Unknown model '+name)
  const arrays=unzipSync(zip,{filter:f=>/\/data\/[0-8]$/.test(f.name)})
  const get=(i,len)=>{
    const data=arrays[Object.keys(arrays).find(k=>k.endsWith('/data/'+i))]
    if(data.length!==len*4)throw Error('Incompatible tensor '+i)
    return Buffer.from(data)
  }
  const b64=b=>b.toString('base64')
  const scale=get(1,82)
  for(let i=0;i<82;i++)scale.writeFloatLE(Math.fround(Math.sqrt(scale.readFloatLE(i*4)))+Math.fround(1e-6),i*4)
  const layers=[[82,256],[256,256],[256,13]].map(([cols,rows],i)=>({
    rows,cols,w:b64(get(3+2*i,cols*rows)),b:b64(get(4+2*i,rows))}))
  const actor={format:1,name,track:'village_R01',laps:2,seconds,source:url,repeat,tickMs:16,obsDim:82,heads:[4,3,2,2,2],
    mean:b64(get(0,82)),scale:b64(scale),layers}
  writeFileSync(folder+'/'+name+'.json',JSON.stringify(actor))
}
