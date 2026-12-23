import {connectToy,type ToyScreen} from './toy'
declare const BILIBILI_TOY:boolean

// Request the root, so the HUD, touch controls and the pause menu stay
// above WebGL. Older iPads only expose the WebKit-prefixed interface.
type WebKitDocument=Document & {
  webkitFullscreenElement?:Element|null
  webkitFullscreenEnabled?:boolean
  webkitExitFullscreen?:()=>void
}
type WebKitRoot=HTMLElement & {webkitRequestFullscreen?:()=>void}

export function setupFullscreen(help:(apple:boolean)=>void){
  const doc=document as WebKitDocument,root=doc.documentElement as WebKitRoot
  const buttons=doc.querySelectorAll<HTMLButtonElement>('button.full')
  const apple=/iPad|iPhone|iPod/.test(navigator.userAgent)||
    (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
  const app=matchMedia('(display-mode: standalone), (display-mode: fullscreen)')
  let host:ToyScreen|undefined
  const active=()=>host?.immersive??!!(doc.fullscreenElement||doc.webkitFullscreenElement)
  function update(){
    const on=active()
    const launchedAsApp=app.matches||(navigator as Navigator & {standalone?:boolean}).standalone
    for(const b of buttons){
      b.hidden=!host&&!!launchedAsApp&&!on
      const title=on?'退出全屏':'全屏'
      b.title=title
      b.setAttribute('aria-label',title)
      b.querySelector('span')!.textContent=title
      b.querySelector('use')!.setAttribute('href',on?'#i-small':'#i-full')
    }
  }
  async function toggle(){
    try{
      if(host){
        await host.toggle()
      }else if(active()){
        if(doc.exitFullscreen)await doc.exitFullscreen()
        else doc.webkitExitFullscreen?.()
      }else if(root.requestFullscreen&&doc.fullscreenEnabled!==false){
        await root.requestFullscreen({navigationUI:'hide'})
      }else if(root.webkitRequestFullscreen&&doc.webkitFullscreenEnabled!==false){
        root.webkitRequestFullscreen()
      }else help(apple)
    }catch{help(apple)}
    update()
  }
  for(const b of buttons)b.onclick=toggle
  doc.addEventListener('fullscreenchange',update)
  doc.addEventListener('webkitfullscreenchange',update)
  doc.addEventListener('webkitfullscreenerror',()=>help(apple))
  app.addEventListener?.('change',update)
  if(BILIBILI_TOY)connectToy(next=>{host=next;update()})
  update()
}
