import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {networkInterfaces} from 'node:os'
import {extname} from 'node:path'
const port=Number(process.env.PORT||4817)
const host=process.env.HOST||'127.0.0.1'
const root=process.env.DIST||'dist'
const types={
  '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8',
  '.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp',
  '.m4a':'audio/mp4','.wav':'audio/wav','.flac':'audio/flac',
}
const safe=/^[a-z0-9_./-]+$/i
const server=createServer(async(req,res)=>{
  const path=req.url.split('?')[0].replace(/^\/toy\/[a-z0-9_-]+\//i,'/').slice(1)||'index.html'
  const type=types[extname(path)]
  if(!type||!safe.test(path)||path.includes('..')||!['GET','HEAD'].includes(req.method))return res.writeHead(404).end()
  try{
    const body=await readFile(root+'/'+path)
    res.writeHead(200,{'Cache-Control':'no-store','Content-Type':type,'Content-Length':body.length})
    res.end(req.method==='HEAD'?undefined:body)
  } catch {res.writeHead(404).end()}
})
server.listen(port,host,()=>{
  console.log('http://127.0.0.1:'+port+'/')
  if(host==='0.0.0.0') for(const [name,entries] of Object.entries(networkInterfaces()))
    for(const e of entries)if(e.family==='IPv4'&&/^(wl|en|eth)/.test(name))console.log('http://'+e.address+':'+port+'/')
})
