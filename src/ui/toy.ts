// Only the Bilibili archive loads the official Toy SDK. The web player does
// not expose native container methods, so the normal browser UI stays usable.
interface ContainerState{
  immersive:boolean
  safeArea:Record<'top'|'bottom'|'left'|'right',number>
}
interface ToySDK{
  getContainerState():Promise<ContainerState>
  onContainerChange(handler:(state:ContainerState)=>void):()=>void
  setContainerMode?(options:{immersive:boolean,orientation:'auto'}):Promise<void>
}
export interface ToyScreen{
  immersive:boolean
  toggle:()=>Promise<void>
}
export function connectToy(update:(screen:ToyScreen)=>void){
  const root=document.documentElement
  // The phone mock-up in the publishing tool draws a header over the
  // iframe but does not have an App bridge to report its bounds.
  if(window.self!==window.top)root.classList.add('toyFrame')
  async function connect(){
    const sdk=(window as Window & {toy?:ToySDK}).toy
    if(!sdk?.getContainerState)return
    const toy=sdk,setMode=toy.setContainerMode?.bind(toy)
    try{
      const first=await toy.getContainerState()
      let latest=first
      function apply(state:ContainerState){
        if(!state?.safeArea)return
        latest=state
        const area=state.safeArea
        for(const edge of ['top','bottom','left','right'] as const){
          root.style.setProperty('--toy-'+edge,Math.max(0,area[edge]||0)+'px')
        }
        root.classList.add('inToy')
        const usable=root.clientHeight-area.top-area.bottom
        root.classList.toggle('shortToy',usable<375)
        root.classList.toggle('compactToy',usable<316)
        root.classList.toggle('tightToy',usable<265)
        if(setMode){
          update({
            immersive:!!state.immersive,
            async toggle(){
              await setMode({immersive:!latest.immersive,orientation:'auto'})
              // Mode changes are asynchronous. The listener remains the
              // authority if the request resolves before the transition.
              apply(await toy.getContainerState())
            },
          })
        }
      }
      apply(first)
      const off=toy.onContainerChange?.(apply)
      window.addEventListener('resize',()=>apply(latest))
      window.addEventListener('pagehide',e=>{if(!e.persisted)off?.()})
    }catch{
      // Browser playback, preview and older clients can lack this capability.
    }
  }
  if((window as Window & {toy?:ToySDK}).toy)void connect()
  else document.getElementById('toy-sdk')?.addEventListener('load',connect,{once:true})
}
