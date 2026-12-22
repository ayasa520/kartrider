import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {networkInterfaces} from 'node:os'
const port=Number(process.env.PORT||4817)
const host=process.env.HOST||'127.0.0.1'
const types={'index.html':'text/html; charset=utf-8','style.css':'text/css; charset=utf-8','game.js':'application/javascript; charset=utf-8'}
const server=createServer(async(req,res)=>{
  const path=req.url.split('?')[0].replace(/^\/toy\/[a-z0-9_-]+\//i,'/').slice(1)||'index.html'
  if(!Object.hasOwn(types,path)||!['GET','HEAD'].includes(req.method))return res.writeHead(404).end()
  try{
    const body=await readFile('dist/'+path)
    res.writeHead(200,{'Cache-Control':'no-store','Content-Type':types[path],'Content-Length':body.length})
    res.end(req.method==='HEAD'?undefined:body)
  } catch {res.writeHead(404).end()}
})
server.listen(port,host,()=>{
  console.log('http://127.0.0.1:'+port+'/')
  if(host==='0.0.0.0') for(const [name,entries] of Object.entries(networkInterfaces()))
    for(const e of entries)if(e.family==='IPv4'&&/^(wl|en|eth)/.test(name))console.log('http://'+e.address+':'+port+'/')
})
