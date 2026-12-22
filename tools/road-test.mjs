// Run the same standing start on the highway before bundling. A phone only
// needs the results, never a second simulation or an extra network request.
export function runRoadTest(race){
  let hundred, twoHundred, brakingDistance=0
  const samples=[0]
  for(let tick=0;tick<400;tick++){
    const {x,z}=race.body.position
    const previous=race.speed
    const braking=tick>=200
    race.step(tick===0?[{action:2,down:true}]:
      tick===200?[{action:2,down:false},{action:3,down:true}]:[])
    if(race.wall||race.resets)throw new Error('Road test left the start straight')
    if(!braking){
      if(race.speed>=100)hundred??=race.elapsed
      if(race.speed>=200)twoHundred??=race.elapsed
      // One sample every 80 ms until the brake is applied at 3.2 seconds.
      if((tick+1)%5===0)samples.push(+race.speed.toFixed(2))
    }else if(race.speed<100){
      // Only count the part of the crossing tick below 100 km/h.
      const fraction=previous<=100?1:(100-race.speed)/(previous-race.speed)
      brakingDistance+=fraction*Math.hypot(race.body.position.x-x,race.body.position.z-z)
      if(race.speed<.01&&hundred&&twoHundred){
        return {hundred,twoHundred,peak:+race.maxSpeed.toFixed(2),stop:+brakingDistance.toFixed(2),samples}
      }
    }
  }
  throw new Error('Incomplete road test for '+race.spec.itemId)
}
