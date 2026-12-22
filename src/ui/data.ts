import {tracks,decodeTrack,type TrackInfo} from '../engine/track'
declare const TRACK_PACKS:Record<string,string>
declare const TRACK_MAPS:Record<string,{path:string,x:number,z:number,scale:number,start:string}>
export const maps=TRACK_MAPS
export const readRoad=(id:string)=>decodeTrack(Uint8Array.from(atob(TRACK_PACKS[id]),c=>c.charCodeAt(0)))
export const el=(id:string)=>document.getElementById(id)!
export function setText(id:string,value:string|number){
  const target=el(id),v=String(value)
  if(target.textContent!==v)target.textContent=v
}
export function time(ms:number){
  const n=Math.max(0,Math.floor(ms))
  return Math.floor(n/60000).toString().padStart(2,'0')+':'+Math.floor(n%60000/1000).toString().padStart(2,'0')+'.'+(n%1000).toString().padStart(3,'0')
}
export const km=(t:TrackInfo)=>(t.distance/1000).toFixed(2)+' km'
export function get(key:string){
  try{return localStorage.getItem('solar.gt.'+key)}catch{return null}
}
export function save(key:string,v:string|number){
  try{localStorage.setItem('solar.gt.'+key,String(v));return true}catch{return false}
}
export function record(id:string,klass:number){
  const ms=Number(get('time.'+id+'.'+klass))
  return Number.isFinite(ms)&&ms>0?ms:0
}
export const matchTrack=(id:string|null)=>tracks.find(t=>t.id===id)??tracks[0]
export function mapSvg(id:string){
  const t=maps[id]
  const [x,y]=t.start.split(' ')
  return '<svg viewBox="0 0 200 200" class="route" aria-hidden="true"><path d="'+t.path+'" stroke="currentColor" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" fill="none"/><circle cx="'+x+'" cy="'+y+'" r="11" fill="#ff2e76" stroke="white" stroke-width="5"/></svg>'
}
