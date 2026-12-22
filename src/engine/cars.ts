import vortex from '../../assets/spec.json'
import rossa from '../../assets/practice.json'

// The body, physics and record key always travel together. Keep the order
// stable for the paint0 / paint1 preferences saved by earlier versions.
export const cars=[
  {id:'v12',name:'VORTEX 12',spec:vortex},
  {id:'gt',name:'ROSSA GT',spec:rossa},
] as const

export function modelFor(itemId:number){
  const index=cars.findIndex(car=>car.spec.itemId===itemId)
  if(index<0)throw new Error('Unknown vehicle '+itemId)
  return index
}
