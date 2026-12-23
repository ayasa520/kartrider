import {modes,skies,weatherMode,type Weather} from './art/weather'
import {profiles as graphicsModes,qualityMode,choices,motionOptions} from './art/quality'
import {WorldView} from './art/view'
import {paints} from './art/car'
import {cars,modelFor} from './engine/cars'
import {Race,browserControls,presentFrames} from './engine/core.js'
import {tracks} from './engine/track'
import {DrivingStats} from './engine/skills'
import {LiveShow,defaultDriver} from './live'
import {el,get,km,mapSvg,matchTrack,readRoad,record,save,setText,time} from './ui/data'
import {showPerformance} from './ui/garage'
import {setupFullscreen} from './ui/fullscreen'
import {TouchControls,inspect} from './ui/input'
import {Hud} from './ui/hud'
import {DriveSound} from './ui/sound'

const query=new URLSearchParams(location.search)
const mobile=matchMedia('(pointer:coarse)').matches
const paintNames=['落日橙','竞速红','珍珠白','海湾蓝','石墨黑','青柠绿']
const savedCar=query.get('car')??get('car')
let model=Math.max(0,cars.findIndex(car=>car.id===savedCar))
const colors=cars.map((_,i)=>{
  const color=Number(get('paint'+i)??i)
  return Number.isInteger(color)&&paints[color]!==undefined?color:i
})
let course=matchTrack(query.get('track')??get('track'))
let touch=get('touch')===null?mobile:get('touch')==='1'
let auto=get('auto')!=='0'
type Mode='home'|'garage'|'race'|'pause'|'finish'
type Panel='graphics'|'climate'|'tracks'|'guide'|'options'|'paused'|'result'|'specs'|'fullscreenHelp'
let mode:Mode='home'
let dialog:Panel|undefined
const queue=browserControls()
const touchInput=new TouchControls(queue)
const audio=new DriveSound()
audio.enabled=get('sound')!=='0'
audio.kart=query.get('audio')==='kartsim'||(query.get('audio')!=='synth'&&get('kartAudio')==='1')
const hud=new Hud()
const canvas=el('screen') as HTMLCanvasElement
el('reload').onclick=()=>location.reload()
function boot(){
  try{return new WorldView(canvas,cars[model].id==='gt',paints[colors[model]])}
  catch(error){
    setText('bootText','无法启动 3D 画面。请开启浏览器硬件加速，或换用支持 WebGL 2 的浏览器。')
    el('reload').hidden=false
    throw error
  }
}
const view=boot()
view.qualityMode(qualityMode(query.get('quality')??get('quality')))
const blurMode=Number(query.get('blur')??get('blur')??(matchMedia('(prefers-reduced-motion:reduce)').matches?0:1))
view.motion=motionOptions[blurMode]===undefined?1:blurMode
view.air=get('spray')!=='0'
// Always open the original town on a fresh visit, including bookmarks
// from earlier rain previews. The alternative set is a session-only opt-in.
let perf=get('perf')==='1'
const counter=document.createElement('output')
counter.id='fps'
counter.hidden=!perf
el('hud').appendChild(counter)
let perfTime=0,perfFrames=0
const perspectives=['追车视角','原始视角','低位追车']
view.cameraMode=query.get('camera')==='close'?2:query.get('camera')==='stock'?1:query.get('camera')==='chase'?0:
  get('view')==='2'?2:Number(get('view')==='1')
const weather=view.weather
weather.mode=weatherMode(query.get('weather')??get('weather'))
weather.lens=get('lens')!=='0'
let weatherFrom:'options'|'race'|'home'='home'
let race=new Race(readRoad(course.id),undefined,0,cars[model].spec.itemId)
let show:LiveShow|undefined
let stats=new DrivingStats()
let assisted=false
let lastStart=0
let refresh=true
let toastTimer=0
let lastDraw=0
const reduced=matchMedia('(prefers-reduced-motion:reduce)')
const label=(on:boolean)=>on?'已开启':'已关闭'
const icon=(name:string)=>'<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>'
function bind(id:string,fn:()=>void){el(id).onclick=fn}
function toast(text:string){
  clearTimeout(toastTimer)
  setText('toast',text)
  el('toast').hidden=false
  toastTimer=window.setTimeout(()=>{el('toast').hidden=true},1500)
}
function changeMode(next:Mode){
  mode=next
  document.body.dataset.mode=next
  el('home').hidden=next!=='home'
  el('garage').hidden=el('apply').hidden=el('back').hidden=next!=='garage'
  el('top').hidden=el('selector').hidden=next!=='home'&&next!=='garage'
  el('hud').hidden=next==='home'||next==='garage'
  el('toast').hidden=true
  refresh=true
  if(next!=='race')audio.mute()
  if(next==='home'||next==='garage')updateCar()
}
const titles:Record<Panel,[string,string]>={
  specs:['PERFORMANCE','车辆数据对比'],
  fullscreenHelp:['FULLSCREEN','全屏游玩'],
  graphics:['GRAPHICS','画质与特效'],
  climate:['WEATHER','赛道天气'],tracks:['CIRCUITS','选择赛道'],
  options:['DRIVING','驾驶设置'],guide:['HOW TO PLAY','操作指南'],
  paused:['PAUSED','比赛暂停'],result:['FINISH','比赛完赛'],
}
function panel(key?:Panel){
  dialog=key
  el('modal').hidden=!key
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
  if(!key)return
  el('panel').dataset.panel=key
  for(const id of Object.keys(titles))el(id).hidden=key!==id
  setText('tag',titles[key][0])
  setText('dialogTitle',titles[key][1])
  el('close').hidden=key==='result'
  el(key).scrollTop=0
  if(key==='tracks')el('tracks').querySelector('.current')?.scrollIntoView({block:'nearest'})
  if(key==='options')setOptions()
  if(key==='graphics')updateGraphics()
}
function dismiss(){
  if(!dialog)return
  if(dialog==='graphics'){panel('options');return}
  if(dialog==='climate'){
    if(weatherFrom==='race')resume()
    else panel(weatherFrom==='options'?'options':undefined)
    return
  }
  if(dialog==='result'){home();return}
  if(dialog==='paused'){resume();return}
  panel(mode==='pause'?'paused':undefined)
}
bind('close',dismiss)
el('modal').onclick=e=>{if(e.target===el('modal')&&dialog!=='result')dismiss()}

function updateWeather(){
  const [title,,symbol]=skies[weather.mode]
  el('conditions').innerHTML=icon(symbol)+'<span>'+title+'</span>'
  el('conditions').title=title+' · 选择天气 T'
  setText('weatherChoice',title)
  setText('lensToggle',label(weather.lens))
  el('lensToggle').setAttribute('aria-pressed',String(weather.lens))
  for(const b of document.querySelectorAll<HTMLButtonElement>('[data-sky]'))b.setAttribute('aria-pressed',String(b.dataset.sky===weather.mode))
  refresh=true
}
function selectWeather(key:Weather){
  weather.mode=key
  save('weather',key)
  updateWeather()
}
function weatherPanel(){
  weatherFrom=mode==='race'?'race':dialog==='options'?'options':'home'
  if(mode==='race')pause()
  panel('climate')
}
function quickWeather(){
  if(mode!=='race'){weatherPanel();return}
  selectWeather(modes[(modes.indexOf(weather.mode)+1)%modes.length])
  toast(skies[weather.mode][0]+'　·　V 擦镜头')
}
for(const key of modes){
  const b=document.createElement('button')
  const [title,detail,symbol]=skies[key]
  b.dataset.sky=key
  b.innerHTML=icon(symbol)+'<strong>'+title+'</strong><small>'+detail+'</small>'
  b.onclick=()=>{selectWeather(key);dismiss();toast(title)}
  el('weatherGrid').appendChild(b)
}
bind('conditions',weatherPanel)
bind('forecast',weatherPanel)
bind('weatherChoice',weatherPanel)
function toggleLens(){
  weather.lens=!weather.lens
  save('lens',Number(weather.lens))
  view.wipe()
  updateWeather()
  updateGraphics()
}
bind('lensToggle',toggleLens)
bind('lensChoice',toggleLens)
bind('qualityChoice',()=>panel('graphics'))
bind('landscape',()=>{
  view.hills=!view.hills
  if(mode==='pause')view.layout(race)
  updateGraphics()
})
bind('saveGraphics',dismiss)
bind('motion',()=>{view.motion=(view.motion+1)%motionOptions.length;save('blur',view.motion);updateGraphics()})
bind('spray',()=>{view.air=!view.air;save('spray',+view.air);updateGraphics()})
bind('perf',()=>{
  perf=!perf
  save('perf',+perf)
  counter.hidden=!perf
  perfTime=perfFrames=0
  updateGraphics()
})
for(const name of graphicsModes){
  const button=document.createElement('button')
  button.dataset.quality=name
  button.textContent=choices[name][0]
  button.onclick=()=>{
    view.qualityMode(name)
    save('quality',name)
    updateGraphics()
  }
  el('qualityGrid').appendChild(button)
}
function updateGraphics(){
  const [labelText,detail]=choices[view.quality]
  setText('qualityChoice',labelText)
  setText('qualityHint',detail)
  setText('landscape',view.hills?'雾岭山道':'原生城镇')
  setText('motion',motionOptions[view.motion])
  setText('resolution',canvas.width+' × '+canvas.height+' 像素')
  for(const b of document.querySelectorAll<HTMLButtonElement>('[data-quality]'))b.setAttribute('aria-pressed',String(b.dataset.quality===view.quality))
  for(const [id,value] of [['lensChoice',weather.lens],['spray',view.air],['perf',perf]] as const){
    setText(id,label(value))
    el(id).setAttribute('aria-pressed',String(value))
  }
  refresh=true
}
canvas.addEventListener('pointerdown',()=>{if(mode==='race'&&weather.lens)view.wipe()})
updateWeather()
updateGraphics()
function setOptions(){
  document.body.classList.toggle('touch',touch)
  setText('camera',perspectives[view.cameraMode])
  setText('touchToggle',label(touch))
  setText('auto',label(auto))
  el('autoRow').hidden=!touch
  setText('sound',label(audio.enabled))
  el('sound').setAttribute('aria-pressed',String(audio.enabled))
  setText('kartAudio',label(audio.kart))
  el('kartAudio').setAttribute('aria-pressed',String(audio.kart))
  const button=document.querySelector<HTMLButtonElement>('.audio')!
  button.innerHTML=icon(audio.enabled?'sound':'mute')
  button.title=audio.enabled?'关闭声音':'打开声音'
  button.setAttribute('aria-pressed',String(audio.enabled))
  setText('zoomHint',touch?'双指缩放':'滚轮缩放')
}
function sound(){
  audio.setEnabled(!audio.enabled)
  save('sound',+audio.enabled)
  setOptions()
}
function toggleKartAudio(){
  const next=!audio.kart
  audio.setKart(next)
  save('kartAudio',+next)
  setOptions()
  if(next){
    if(audio.enabled)audio.ui('click')
    else toast('声音已关闭，开启声音后生效')
  }
}
function camera(){
  view.cameraMode=(view.cameraMode+2)%3
  save('view',view.cameraMode)
  setOptions()
  if(mode==='race')toast(perspectives[view.cameraMode])
  refresh=true
}
bind('settings',()=>panel('options'))
bind('help',()=>panel('guide'))
bind('sound',sound)
bind('kartAudio',toggleKartAudio)
document.querySelector<HTMLButtonElement>('.audio')!.onclick=sound
bind('camera',camera)
bind('view',camera)
bind('touchToggle',()=>{touch=!touch;save('touch',+touch);setOptions()})
bind('auto',()=>{auto=!auto;save('auto',+auto);setOptions()})
setupFullscreen(apple=>{
  if(document.documentElement.classList.contains('inToy')){
    toast('当前客户端无法切换全屏')
    return
  }
  el('appleHelp').hidden=!apple
  el('browserHelp').hidden=apple
  panel('fullscreenHelp')
})
bind('gotIt',dismiss)

function updateBest(){
  const car=cars[model],ms=record(course.id,car.spec.itemId)
  setText('pb',car.name+'　·　个人最佳　'+(ms?time(ms):'--:--.---'))
}
function displayCar(which:number){
  view.setCar(cars[which].id==='gt',paints[colors[which]])
}
function updateCar(){
  const selected=colors[model]
  setText('model',cars[model].name)
  const switching=mode==='garage'
  const label=switching?'切换车辆':'我的车库'
  setText('carCaption',label)
  el('car').title=label
  el('car').dataset.car=cars[model].id
  el('paints').dataset.name=paintNames[selected]
  displayCar(model)
  updateBest()
  if(mode==='garage')showPerformance(model)
  document.querySelectorAll('.paints button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)))
  refresh=true
}
function swap(){
  model=1-model
  save('car',cars[model].id)
  updateCar()
}
for(const [i,color] of paints.entries()){
  const b=document.createElement('button')
  b.title=paintNames[i]
  b.setAttribute('aria-label',paintNames[i])
  b.style.setProperty('--paint','#'+color.toString(16).padStart(6,'0'))
  b.onclick=()=>{colors[model]=i;save('paint'+model,i);updateCar()}
  document.querySelector('.paints')!.appendChild(b)
}
function garage(){view.showRoom();changeMode('garage');audio.setScene('garage',{trackId:course.id,itemId:cars[model].spec.itemId})}
bind('car',()=>mode==='garage'?swap():garage())
bind('back',home)
bind('apply',home)
bind('details',()=>panel('specs'))
bind('recenter',()=>view.showRoom())
for(const b of document.querySelectorAll<HTMLButtonElement>('.prev,.next'))b.onclick=swap
inspect(view,()=>mode==='garage'&&!dialog)

function updateCourse(){
  setText('region',course.region)
  setText('trackName',course.title)
  setText('trackDetails',course.laps+' 圈　/　'+km(course)+' 每圈')
  el('stars').innerHTML=[1,2,3,4].map(n=>'<i class="'+(n<=course.difficulty?'on':'')+'"></i>').join('')
  el('stars').title='难度 '+course.difficulty+' / 4'
  el('routePreview').innerHTML=mapSvg(course.id)
  updateBest()
  for(const b of document.querySelectorAll<HTMLElement>('[data-course]')){
    b.classList.toggle('current',b.dataset.course===course.id)
    b.setAttribute('aria-pressed',String(b.dataset.course===course.id))
  }
}
for(const t of tracks){
  const b=document.createElement('button')
  b.dataset.course=t.id
  b.innerHTML='<div><small>'+t.region+' <b>'+'ⅠⅡⅢⅣ'[t.difficulty-1]+'</b></small><strong>'+t.title+'</strong><small>'+t.laps+' 圈　'+km(t)+'</small></div>'+mapSvg(t.id)
  b.onclick=()=>{course=t;save('track',t.id);updateCourse();panel()}
  el('tracks').appendChild(b)
}
bind('track',()=>panel('tracks'))
bind('watch',()=>start(defaultDriver))
bind('learn',()=>start('lesson'))

function home(){
  queue.setEnabled(false)
  touchInput.reset()
  show=undefined
  document.body.classList.remove('watch')
  panel()
  updateCourse()
  changeMode('home')
  audio.setScene('home',{trackId:course.id,itemId:cars[model].spec.itemId})
}
function restoreInput(){
  queue.setEnabled(!show?.net)
  touchInput.configure(!show&&touch,auto)
  perfTime=perfFrames=0
  lastStart=Math.trunc(performance.now())
  audio.unlock()
}
function start(driver?:string,chosen=course,which=model){
  panel()
  queue.setEnabled(false)
  touchInput.reset()
  if(driver){
    chosen=tracks[0]
    // The lesson and the trained drivers each need their original physics.
    // The player's saved car stays selected when they return home.
    which=modelFor(driver==='lesson'?1587:0)
  }
  const same=race.road.id===chosen.id
  const road=same?race.road:readRoad(chosen.id)
  displayCar(which)
  race=new Race(road,same?race.world:undefined,0,cars[which].spec.itemId)
  view.circuit(race)
  view.marks.reset()
  queue.setEnabled(true)
  show=driver?new LiveShow(queue,race,driver):undefined
  if(!show)race.startLive(queue)
  stats=show?.bot??new DrivingStats()
  assisted=!!show
  changeMode('race')
  audio.setScene('race',{trackId:chosen.id,itemId:cars[which].spec.itemId,freshRace:true})
  hud.start(race,show)
  restoreInput()
}
function retry(){start(show?.key,matchTrack(race.road.id),modelFor(race.spec.itemId))}
function pause(){
  if(mode!=='race')return
  queue.setEnabled(false)
  touchInput.reset()
  changeMode('pause')
  audio.setScene('pause',{trackId:race.road.id,itemId:race.spec.itemId})
  setText('pauseNote',cars[modelFor(race.spec.itemId)].name+'　·　'+matchTrack(race.road.id).title+'　·　第 '+race.lap+' 圈　/　'+time(race.elapsed))
  panel('paused')
}
function resume(){
  if(mode!=='pause')return
  panel()
  changeMode('race')
  audio.setScene('race',{trackId:race.road.id,itemId:race.spec.itemId,freshRace:false})
  show?.resume()
  restoreInput()
}
function takeOver(){
  if(!show||mode!=='race')return
  queue.cancelAll()
  if(show.net){
    if(show.time(race)<0)race.startLive(queue)
    else race.takeOver(queue)
  }
  show=undefined
  hud.start(race)
  restoreInput()
  toast('已接管驾驶')
}
function finish(){
  queue.setEnabled(false)
  touchInput.reset()
  changeMode('finish')
  const won=hud.finish(race,stats,show,assisted)
  audio.setScene('finish',{trackId:race.road.id,itemId:race.spec.itemId,won})
  panel('result')
  setText('dialogTitle',show?'实跑完赛':'完赛')
}
bind('take',takeOver)
bind('go',()=>start())
bind('pause',pause)
bind('pauseSetup',()=>panel('options'))
bind('resume',resume)
bind('retry',retry)
bind('again',retry)
bind('myturn',()=>start(undefined,matchTrack(race.road.id),modelFor(race.spec.itemId)))
bind('reset',()=>{queue.setTouchAction(11,true);queue.setTouchAction(11,false)})
for(const b of document.querySelectorAll<HTMLButtonElement>('.toHome'))b.onclick=home

const drivingKeys=/^(Arrow(Left|Right|Up|Down)|Key[WASDXR]|Numpad[2468]|Shift(Left|Right)|Control(Left|Right)|Space)$/
window.addEventListener('keydown',e=>{
  if(e.repeat||e.metaKey||e.altKey)return
  const k=e.code
  if(k==='Escape'){
    e.preventDefault()
    if(dialog)dismiss()
    else if(mode==='garage')home()
    else if(mode==='race')pause()
    return
  }
  if(dialog&&k==='Tab'){
    const buttons=[...el('panel').querySelectorAll('button')].filter(b=>b.offsetHeight>0)
    const i=buttons.indexOf(document.activeElement as HTMLButtonElement)
    const n=buttons.length
    e.preventDefault()
    buttons[(i<0?(e.shiftKey?n-1:0):(i+n+(e.shiftKey?-1:1))%n)]?.focus()
    return
  }
  if((k==='Enter'||k==='Space')&&e.target instanceof HTMLButtonElement&&mode!=='race')return
  if(dialog){
    if(dialog==='paused'&&(k==='KeyP'||k==='Enter'))resume()
    else if(dialog==='result'&&k==='Enter')retry()
    return
  }
  if(k==='KeyT'){quickWeather();return}
  if(mode==='race'){
    if(k==='KeyV'){view.wipe();return}
    if(k==='KeyP'){pause();return}
    if(k==='KeyC'){camera();return}
    if(show&&drivingKeys.test(k)){
      e.preventDefault()
      takeOver()
      queue.appendKeyboardRecord(k,true)
    }
    return
  }
  if(k==='KeyG'){if(mode==='garage')home();else garage()}
  if(k==='KeyM'&&mode==='home')panel('tracks')
  if(k==='ArrowLeft'||k==='ArrowRight'){e.preventDefault();swap()}
  if(k==='Enter'||k==='Space'){
    e.preventDefault()
    if(mode==='garage')home()
    else start()
  }
})
// On phones an ordinary visibility change can be minutes long. Do not advance
// the race on a stale clock, and never retain a held key across a focus loss.
window.addEventListener('blur',()=>{if(!show)pause()})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)pause()
  audio.setHidden(document.hidden)
})
el('app').addEventListener('click',e=>{
  const button=(e.target as Element|null)?.closest('button')
  if(!button||button.closest('#touch')||button.id==='sound'||button.id==='kartAudio'||button.classList.contains('audio'))return
  const isStart=/^(go|watch|learn|retry|again|myturn)$/.test(button.id)
  audio.ui(isStart?'start':'click')
})
window.oncontextmenu=e=>e.preventDefault()
// The address bar, rotation and fullscreen transitions can change the
// visible area in separate steps, even without a window resize on Safari.
function fitScreen(){
  const height=window.visualViewport?.height??innerHeight
  document.body.style.height=Math.round(height)+'px'
}
fitScreen()
window.visualViewport?.addEventListener('resize',fitScreen)
window.addEventListener('resize',fitScreen)
new ResizeObserver(()=>{view.resize();updateGraphics()}).observe(canvas)
window.addEventListener('pointerdown',()=>audio.unlock(),{passive:true})
window.addEventListener('keydown',()=>audio.unlock(),{passive:true})
let contextLost=false
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault()
  contextLost=true
  pause()
  view.contextLost()
  setText('bootText','正在恢复 3D 画面，比赛已暂停。长时间没有响应时可重新加载。')
  el('boot').hidden=el('reload').hidden=false
})
canvas.addEventListener('webglcontextrestored',()=>{
  view.restored()
  contextLost=false
  refresh=true
  el('reload').hidden=true
})
function advance(now:number,dt:number){
  if(contextLost||mode!=='race'||race.finished)return
  dt=Math.min(dt,now-lastStart)
  if(dt<=0)return
  if(show)show.update(race,dt)
  else{
    if(race.elapsed+dt>=0)touchInput.launch()
    race.advance(dt)
    if(touch)touchInput.afterStep(race)
    stats.observe(race,race.keyMask)
  }
}
function render(now:number){
  // WebGL can be unavailable for one animation frame before the browser
  // delivers webglcontextlost. A shader query in that frame returns null.
  if(contextLost||view.renderer.getContext().isContextLost())return
  if(mode==='race'){
    if(perf){
      if(!perfTime||now-perfTime>1250){perfTime=now;perfFrames=0}
      else if(++perfFrames&&now-perfTime>525){
        counter.value=Math.round(1000*perfFrames/(now-perfTime))+' FPS · '+canvas.width+'×'+canvas.height
        perfTime=now;perfFrames=0
      }
    }
    hud.draw(race,stats,show,touchInput.auto)
    const forecast=el('forecast')
    if(forecast.dataset.phase!==weather.phase){
      forecast.dataset.phase=weather.phase
      forecast.innerHTML=icon(skies[weather.phase][2])
      forecast.title=skies[weather.phase][0]+' · 切换天气 T'
    }
    audio.play(race,show?show.time(race):race.elapsed,weather,now)
    if(race.finished)finish()
  }
  const parked=mode==='home'||mode==='garage'
  const still=mode==='pause'||mode==='finish'
  if(!refresh&&(still||(parked&&dialog)||(mode==='home'&&now-lastDraw<32)))return
  try{
    view.draw(race,mode==='home'&&reduced.matches?0:now,parked?mode as 'home'|'garage':'race',still)
  }catch(error){
    if(view.renderer.getContext().isContextLost())return
    throw error
  }
  lastDraw=now
  refresh=false
  if(!el('boot').hidden){
    el('boot').hidden=true
    el('app').hidden=false
  }
}
setOptions()
home()
if(query.has('live'))start(defaultDriver)
else if(query.has('lesson'))start('lesson')
else if(query.has('race'))start()
else if(query.has('garage'))garage()
presentFrames(advance,render,()=>mode==='race'&&!show?.net)
