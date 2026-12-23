// Exercise the three-file build without a dev server. The Bilibili package
// also runs against a local stand-in for the optional native container.
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
const root=process.env.DIST||'dist'
const entry=pathToFileURL(resolve(root,'index.html')).href
const toy=readFileSync(resolve(root,'index.html'),'utf8').includes('id="toy-sdk"')
const sdkUrl='https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js'
const tracks=JSON.parse(readFileSync('assets/tracks.json','utf8'))
assert(existsSync(resolve(root,'game.js')),'Build the game before running the browser checks')
const output='.cache/browser-'+root.split('/').pop()
mkdirSync(output,{recursive:true})
const native=process.env.CHROMIUM||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)
const browser=await chromium.launch({
  executablePath:native,
  args:['--enable-gpu','--ignore-gpu-blocklist','--enable-unsafe-swiftshader',
    ...(process.env.ANGLE?['--use-angle='+process.env.ANGLE]:
      process.platform==='linux'&&process.env.DISPLAY?['--ozone-platform=x11','--use-angle=gl']:[])],
})
const errors=[]
async function open(width,height,touch=false,query=''){
  const page=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch,deviceScaleFactor:touch?2:1})
  page.setDefaultTimeout(25000)
  page.on('pageerror',error=>errors.push((error.stack||error.message).slice(0,640)))
  page.on('console',m=>{
    if(m.type()==='error'||/INVALID_|feedback loop|shader error|GL_OUT_OF_MEMORY/i.test(m.text()))errors.push(m.text().slice(0,380))
  })
  if(toy)await page.route(sdkUrl,route=>route.fulfill({contentType:'application/javascript',body:touch?`
    let state={immersive:false,safeArea:{top:57,bottom:48,left:40,right:40}}
    window.toy={
      getContainerState:async()=>state,
      onContainerChange(notify){
        window.changeContainer=next=>{state={...state,...next};notify(state)}
        return ()=>{delete window.changeContainer}
      },
      async setContainerMode({immersive,orientation}){
        if(orientation!=='auto')throw Error('Rotation locked')
        changeContainer({immersive})
      }
    }
  `:'window.toy={async getContainerState(){throw Error("unsupported")}}'}))
  page.on('request',req=>{
    if(toy&&req.url()===sdkUrl)return
    if(/^https?:/.test(req.url()))errors.push('network dependency '+req.url())
  })
  await page.goto(entry+query)
  await page.waitForSelector('#app')
  return page
}
const check=()=>assert.deepEqual([...new Set(errors)],[])
const capture=(p,name)=>p.screenshot({path:output+'/'+name+'.png',animations:'disabled'})
const pressed=(p,s)=>p.getAttribute(s,'aria-pressed')
const raceReady=p=>p.waitForFunction(()=>document.body.dataset.mode==='race'&&Number(document.getElementById('speed').textContent)>20)
async function graphics(p){
  await p.click('#settings')
  assert.equal(await p.locator('#profile,#profileRow').count(),0)
  await p.click('#qualityChoice')
  assert.equal(await p.textContent('#landscape'),'原生城镇')
}
async function desktop(){
  const p=await open(1136,638,false,'?scene=highland')
  await capture(p,'menu')
  assert.equal(await p.locator('[data-course]').count(),tracks.length)
  const initial=await p.textContent('#model')
  assert.equal(initial,'VORTEX 12')
  await p.evaluate(()=>{
    localStorage.setItem('solar.gt.time.village_R01.0','98800')
    localStorage.setItem('solar.gt.time.village_R01.1587','93000')
    localStorage.setItem('solar.gt.tuning','1587')
  })
  await p.keyboard.press('g')
  assert.equal(await p.textContent('#garageModel'),initial)
  assert.equal(await p.textContent('#accel100'),'0.48')
  await capture(p,'garage')
  await p.click('.next')
  assert.equal(await p.textContent('#model'),'ROSSA GT')
  assert.equal(await p.textContent('#garageModel'),'ROSSA GT')
  assert.equal(await p.textContent('#accel100'),'0.53')
  await p.click('#details')
  assert.equal(await p.getAttribute('#comparison','data-selected'),'gt')
  assert.equal(await p.locator('#comparison polyline').count(),2)
  assert.match(await p.innerText('#comparison'),/漂移脱离力\s+4916\s+4200/)
  await capture(p,'comparison')
  await p.keyboard.press('Escape')
  assert(await p.isVisible('#performance'))
  await p.click('.paints button:nth-child(3)')
  await p.mouse.move(515,321)
  await p.mouse.down()
  await p.mouse.move(701,382,{steps:4})
  await p.mouse.up()
  await p.mouse.wheel(0,93)
  await p.click('#apply')
  assert.match(await p.textContent('#pb'),/ROSSA GT.*01:38.800/)
  await p.click('.prev')
  assert.match(await p.textContent('#pb'),/VORTEX 12.*01:33.000/)
  await p.click('.next')
  await graphics(p)
  for(const n of ['low','auto','ultra','high']){
    const s='[data-quality='+n+']'
    await p.click(s)
    assert.equal(await pressed(p,s),'true')
  }
  await p.click('#landscape')
  assert.equal(await p.textContent('#landscape'),'雾岭山道')
  for(const s of ['#lensChoice','#spray','#perf','#motion'])await p.click(s)
  const blur=await p.textContent('#motion')
  await p.click('#saveGraphics')
  await p.click('#camera')
  assert.equal(await p.textContent('#camera'),'低位追车')
  assert.equal(await pressed(p,'#kartAudio'),'false')
  assert.equal(await p.textContent('#kartAudio'),'已关闭')
  await p.click('#kartAudio')
  assert.equal(await pressed(p,'#kartAudio'),'true')
  assert.equal(await p.textContent('#kartAudio'),'已开启')
  await p.click('#close')
  await p.click('#conditions')
  await p.click('[data-sky=storm]')
  await p.reload()
  await p.waitForSelector('#app')
  assert.equal(await p.textContent('#model'),'ROSSA GT')
  assert.equal(await pressed(p,'.paints button:nth-child(3)'),'true')
  await graphics(p)
  assert.equal(await pressed(p,'[data-quality=high]'),'true')
  assert.equal(await p.textContent('#motion'),blur)
  for(const s of ['#lensChoice','#spray']){
    assert.equal(await pressed(p,s),'false')
    await p.click(s)
  }
  assert.equal(await pressed(p,'#perf'),'true')
  await p.click('#saveGraphics')
  assert.equal(await p.textContent('#camera'),'低位追车')
  assert.equal(await pressed(p,'#kartAudio'),'true')
  await p.click('#close')
  assert.equal((await p.textContent('#conditions')).trim(),'暴雨')
  await p.click('#go')
  await p.keyboard.down('ArrowUp')
  await raceReady(p)
  await p.keyboard.up('ArrowUp')
  await p.waitForFunction(()=>document.getElementById('fps').value.includes('FPS'))
  await capture(p,'storm')
  await p.keyboard.press('v')
  await p.keyboard.press('c')
  await p.keyboard.press('t')
  await p.waitForFunction(()=>document.getElementById('forecast').dataset.phase==='snow')
  await p.click('#forecast')
  await p.click('#lensToggle')
  assert.equal(await pressed(p,'#lensToggle'),'false')
  await p.click('#lensToggle')
  await p.click('[data-sky=rain]')
  await p.keyboard.press('Escape')
  await p.waitForSelector('#paused')
  assert.match(await p.textContent('#pauseNote'),/ROSSA GT/)
  const timer=await p.textContent('#timer')
  await p.click('#pauseSetup')
  assert.equal(await pressed(p,'#kartAudio'),'true')
  await p.click('#kartAudio')
  assert.equal(await pressed(p,'#kartAudio'),'false')
  await p.click('#kartAudio')
  assert.equal(await pressed(p,'#kartAudio'),'true')
  await p.click('#qualityChoice')
  for(const s of ['#landscape','#landscape','[data-quality=low]','#spray','#spray','#saveGraphics','#close']){
    await p.click(s)
  }
  assert.equal(await p.textContent('#timer'),timer)
  await p.click('#resume')
  await p.waitForFunction(before=>document.getElementById('timer').textContent!==before,timer)
  await p.click('#pause')
  await p.click('#paused .toHome')
  check()
  console.log('Desktop, original scenery on reload, preferences, weather, pause and live changes passed')
  for(const t of tracks){
    await p.click('#track')
    await p.click('[data-course='+t.id+']')
    await p.click('#go')
    await p.waitForFunction(title=>document.getElementById('course').textContent===title,t.region+' · '+t.title)
    await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))))
    await p.click('#pause')
    await p.click('#paused .toHome')
    check()
  }
  console.log('All',tracks.length,'circuits loaded offline and rendered')
  await p.click('.prev')
  await p.click('#watch')
  assert.equal(await p.getAttribute('body','data-mode'),'race')
  assert(!await p.isVisible('#modal'))
  assert(!await p.locator('#drivers').count())
  const hasNet=!await p.isVisible('#show')
  await raceReady(p)
  assert(await p.isVisible('#take'))
  assert(!/推理|双喷/.test(await p.innerText('#hud')))
  await p.keyboard.down('w')
  await p.waitForSelector('#take',{state:'hidden'})
  await p.keyboard.up('w')
  assert(await p.isVisible('#reset'))
  await p.click('#pause')
  assert((await p.textContent('#pauseNote')).includes(hasNet?'ROSSA GT':'VORTEX 12'))
  await p.click('#resume')
  check()
  console.log('Live',hasNet?'neural driver':'lesson','and keyboard takeover passed')
  const canLose=await p.evaluate(()=>{
    const gl=document.getElementById('screen').getContext('webgl2')
    const ext=gl.getExtension('WEBGL_lose_context')
    if(!ext)return false
    ext.loseContext()
    setTimeout(()=>ext.restoreContext(),750)
    return true
  })
  if(canLose){
    await p.waitForSelector('#reload')
    await p.waitForSelector('#boot',{state:'hidden'})
    await p.click('#resume')
    await raceReady(p)
    await capture(p,'restored')
    console.log('WebGL pause and recovery passed')
  }
  await p.click('#pause')
  await p.click('#paused .toHome')
  assert.equal(await p.textContent('#model'),'VORTEX 12')
  await p.close()
  check()
}
async function phone(){
  const p=await open(844,390,true,'?quality=low')
  async function container(width,height,top,bottom,left=0,right=left){
    await p.setViewportSize({width,height})
    await p.evaluate(safeArea=>window.changeContainer({safeArea}),{top,bottom,left,right})
    // Chromium can deliver the emulator's viewport change after the
    // container notification. Wait until both layouts agree.
    await p.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h,[width,height])
    await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))))
    const buttons=await p.locator('button:visible').evaluateAll(nodes=>nodes.map(el=>{
      const r=el.getBoundingClientRect()
      return [el.id||el.getAttribute('aria-label')||el.textContent,r.toJSON()]
    }))
    for(const [name,r] of buttons){
      assert(r.left>=left-1&&r.right<=width-right+1&&r.top>=top-1&&r.bottom<=height-bottom+1,
        name+' outside Toy safe area at '+width+'x'+height+' '+JSON.stringify(r))
    }
  }
  if(toy){
    await p.waitForSelector('html.inToy',{state:'attached'})
    await p.tap('#top .full')
    await p.waitForSelector('#top .full[aria-label="退出全屏"]')
    await p.tap('#top .full')
    await p.waitForSelector('#top .full[aria-label="全屏"]')
    await container(375,812,98,78)
    await container(844,390,57,48,40)
  }
  await capture(p,'landscape')
  await p.tap('#car')
  if(toy){
    await container(568,320,53,42,10)
    const data=await p.locator('#details').boundingBox()
    assert(data.y+data.height<=(await p.locator('#selector').boundingBox()).y)
    await capture(p,'compact-garage')
    await container(844,390,57,48,40)
  }
  await p.tap('#details')
  assert(await p.isVisible('#specs'))
  await p.tap('#close')
  await p.tap('#apply')
  for(const s of ['#settings','#qualityChoice','#perf','#saveGraphics','#close'])await p.tap(s)
  await p.tap('#conditions')
  await p.tap('[data-sky=storm]')
  await p.tap('#track')
  await p.tap('[data-course=forest_I01]')
  await p.tap('#go')
  await raceReady(p)
  assert(await p.isHidden('#throttleKey'))
  assert(await p.isVisible('#miniKey'))
  assert.equal(await p.getAttribute('#miniKey','aria-disabled'),'true')
  async function checkInstruments(){
    await p.waitForFunction(()=>document.querySelector('#fps').value.includes('FPS'))
    const boxes=await p.locator('#fps,#stats,#mapBox,#dash,#raceMenu,#pedals,#steer').evaluateAll(nodes=>
      nodes.map(node=>({id:node.id,...node.getBoundingClientRect().toJSON()})))
    for(const a of boxes)for(const b of boxes)if(a.id<b.id){
      const x=Math.min(a.right,b.right)-Math.max(a.left,b.left)
      const y=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)
      assert(x<=0||y<=0,a.id+' overlaps '+b.id)
    }
  }
  await checkInstruments()
  const cdp=await p.context().newCDPSession(p)
  const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  async function button(n){
    const b=await p.locator('[data-key="'+n+'"]').boundingBox()
    assert(b&&b.x>=0&&b.y>=0&&b.x+b.width<=p.viewportSize().width+1&&b.y+b.height<=p.viewportSize().height+1,'key clipped: '+n)
    return {x:b.x+b.width*.5,y:b.y+b.height*.5,id:n==='mini'?12:n+1}
  }
  for(const n of [0,1,3,4,5,8,'mini'])await button(n)
  const left=await button(0),drift=await button(4),right=await button(1)
  await touch('touchStart',[left,drift])
  assert.equal(await p.locator('#touch .down').count(),2)
  await touch('touchMove',[{...right,id:left.id},drift])
  assert(await p.locator('[data-key="1"].down').count())
  await touch('touchEnd',[])
  assert.equal(await p.locator('#touch .down').count(),0)
  await capture(p,'multi')
  await p.touchscreen.tap(352,118)
  await p.tap('#pause')
  await p.tap('#pauseSetup')
  await p.tap('#auto')
  await p.tap('#close')
  await p.tap('#resume')
  assert.equal(await p.textContent('#throttleKey'),'油门')
  if(toy)await container(390,844,98,78)
  else await p.setViewportSize({width:390,height:844})
  await p.waitForFunction(()=>document.getElementById('screen').width<document.getElementById('screen').height)
  await checkInstruments()
  for(const n of [0,1,2,3,4,5,8,'mini'])await button(n)
  await capture(p,'portrait')
  await p.tap('#pause')
  await p.tap('#retry')
  await touch('touchStart',[await button(2)])
  await raceReady(p)
  await touch('touchCancel',[])
  assert.equal(await p.locator('#touch .down').count(),0)
  await p.close()
  check()
  console.log('Touch, steering transfer, simultaneous drift, cancel, auto/manual throttle and rotation passed')
}
try{
  await desktop()
  await phone()
}finally{
  if(errors.length)console.log('Browser errors',[...new Set(errors)].slice(0,5))
  await browser.close()
}
