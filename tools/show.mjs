// Open an isolated game window, only monitoring this game's race HUD.
import {chromium} from 'playwright'
const url=process.env.DEMO_URL||'http://127.0.0.1:4817/?live'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:false,
  ignoreDefaultArgs:['--enable-automation'],args:['--window-size=1370,814','--ozone-platform-hint=auto',
  '--no-first-run','--enable-gpu','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']})
const p=await browser.newPage({viewport:null})
p.on('pageerror',e=>{if(p.url()===url)console.log('ERROR',e.message,e.stack?.slice(0,300))})
p.on('close',()=>browser.close())
browser.on('disconnected',()=>process.exit())
await p.goto(url)
await p.bringToFront()
console.log('started',new Date().toISOString())
let count=0
const timer=setInterval(async()=>{
  if(p.isClosed()||p.url()!==url||++count>180){clearInterval(timer);return}
  if(await p.locator('#result').isVisible()){
    console.log('finish',await p.locator('#result').innerText())
    clearInterval(timer)
    return
  }
  const state=await p.locator('#show').innerText({timeout:600}).catch(()=>'')
  if(!state)return
  if(count%5===0||count<5){
    console.log(count,await p.locator('#stats').innerText({timeout:400}).catch(()=>''),state.replaceAll('\n',' '))
  }
},1000)
