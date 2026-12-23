// The generated vehicle is an untyped JS object. Keep the integration boundary
// here and expose only typed observations to presentation and input code.
import { AL, Oo, di0 } from '../../KartSim/client/src/generated/driving.js'
import { Ol, zB } from '../../KartSim/client/src/generated/formats.js'
import { pr, mL, wL, gL } from '../../KartSim/client/src/generated/vehicle.js'
import { createTrackWorld } from '../../KartSim/client/src/world/create-track-world.ts'
import { installWorldOverrides } from '../../KartSim/client/src/world/install.ts'
import { StaticTrackSurface } from '../../KartSim/client/src/world/static-track-surface.ts'
import { roadRail, staticRoadIssue, movingRoadIssue } from '../../KartSim/client/src/resources/track-road-descriptor.ts'
import { NormalRaceCoordinator } from '../../KartSim/client/src/vehicle/normal-race-coordinator.ts'
import { raceStartPosition } from '../../KartSim/client/src/vehicle/race-start-slots.ts'
import { DrivingInputAccumulator } from '../../KartSim/client/src/input/driving-input.ts'
import { checkAutomaticReset, checkLowHeightReset, initiateSpeedReset } from '../../KartSim/client/src/timeattack/automatic-reset.ts'
import { advanceCheckpointReset } from '../../KartSim/client/src/timeattack/checkpoint-reset.ts'
import { KartAnimation } from '../../KartSim/kart-train/webclone/bench/kartenv.ts'
import { attachClient } from './client.js'
export { presentFrames,browserControls } from './client.js'
import {cars,modelFor} from './cars'

const STEP = 16
const START = 10480
class World {}
installWorldOverrides(World)
const group = () => ({add(){}})
const solo={isSoloMode:()=>true,isMultiplayerMode:()=>false}
const resetRules={racingPhase:1,isRaceFinished:()=>false,beginResetState:mL,advanceState:wL,kartVisible:gL}

export function makeWorld(road) {
  const noMovers=()=>{throw Error('赛道包含未导出的动态路面')}
  return createTrackWorld(World,{
    resourceVersion:'p3553',trackId:road.id,sections:road.sections,firstSection:road.firstSection,lastSection:road.lastSection,
    roadIssues:[],deferredRoadTriangles:[],runtimeIssues:[],collisionTriangles:road.collisionTriangles,
    start:road.start,lapTarget:road.laps,railCaptureDistance:4,
  },group(),undefined,undefined,undefined,{
    makeGroup:group,p3553ObbQuery:Oo,legacyObbQuery:Oo,
    isRailDescriptor:d=>!!roadRail(d),movingDescriptorIssue:movingRoadIssue,
    makeStaticSurface:(triangles,query)=>new StaticTrackSurface(triangles,query,{
      p3553ObbQuery:Oo,p3553ObbBounds:di0,roadDescriptorIssue:staticRoadIssue,
    }),makeMovingSurface:noMovers,makeObstacleSurface:noMovers,
  })
}

export class Race {
  constructor(road, world=makeWorld(road), slot=0, kart=cars[0].spec.itemId) {
    this.road=road
    this.world=world
    this.slot=slot
    this.spec=cars[modelFor(kart)].spec
    this.reset()
  }

  reset() {
    const world=this.world,spec=this.spec
    const v=this.v=new AL(spec.tuning,spec.box,false,false)
    v.resetFromRouteFrame(world.getStart())
    v.body.position=raceStartPosition(v.body.position,v.body.right,this.slot,
      (origin,dir)=>world.rayQuery(origin,dir,false)?.point)
    world.resetRouteState(v,v.body.position)
    v.state.trackProgress=world.getRouteState(v).distance
    v.setRaceMotionLocked(true)
    this.input=new DrivingInputAccumulator()
    this.coord=new NormalRaceCoordinator('solo',world,v,undefined,solo)
    this.anim=new KartAnimation(spec.clipMs)
    this.animationSlot=0
    this.lastPhysicsState=0
    this.pendingCollision=0
    this.pendingSteeringCollision=0
    this.pendingLanding=false
    this.pendingLandingShock=0
    this.pendingReset=false
    this.pendingSlotChanger=false
    this.times=[]
    this.lastLapAt=0
    this.elapsed=0
    this.maxSpeed=0
    this.finished=false
    this.resets=0
    this.countedLap=1
    this.drive=new Ol(zB)
    this.drive.configureP3528ResolutionMode()
    this.drive.reset()
    this.stage={
      host:{resourceVersion:'p3553',
        audio:{
          kartAudio:{playReset:()=>{this.pendingReset=true}},
          interfaceAudio:{playSlotChanger:()=>{this.pendingSlotChanger=true}},
        },
        kartView:{root:{visible:true}},
        session:{coordinator:this.coord,speedResetState:pr(),lifecycle:{phase:1,countdownSubstate:4,startAtMs:START}},
        getPhysics:()=>this.v,getTrack:()=>this.world,getDrivingSnapshot:()=>this.input.snapshot()},
      lowSpeedResetStartedAtMs:0,
      handleRouteSurfaceTag:tag=>v.handleRouteSurfaceTag(tag),
      initiateSpeedReset:manual=>{
        const session=this.stage.host.session
        if(session.speedResetState.phase) return
        initiateSpeedReset(this.stage,manual,resetRules)
        if(session.speedResetState.phase) this.resets++
      },
    }
    // Identical 30 locked suspension ticks to KartSim's 16 ms solo harness.
    for(let now=10000+STEP;now<=START;now+=STEP)this.coord.run(now,this.input.snapshot())
    v.setRaceMotionLocked(false)
    v.synchronizeClock(START)
    this.readState()
  }

  startLive(queue,options={}) {
    this.reset()
    this.advance=attachClient(this,queue,options)
  }

  takeOver(queue) {
    this.advance=attachClient(this,queue,{takeover:true})
  }

  // The learning agents observe the current state once per training tick.
  step(events,stampAtStart=false) {
    if(this.finished)return
    this.elapsed+=STEP
    const v=this.v, now=START+this.elapsed
    if(events?.length)this.input.dispatch(events,e=>{
      if(e.kind==='reset')this.stage.initiateSpeedReset(true)
      else {
        v.handleDrivingCommand(e,this.input.snapshot())
        if((e.kind==='forward-down'||e.kind==='forward-up')&&this.elapsed-(stampAtStart?STEP:0)<=100)v.startRaceBooster()
      }
    })
    this.coord.run(now,this.input.snapshot())
    v.updateModeInventory()
    this.updateAnimation(now)
    this.recordLaps()
    if(!this.finished) {
      checkLowHeightReset(this.stage,now,resetRules)
      checkAutomaticReset(this.stage,now,resetRules)
      if(v.consumeRailResetRequest())this.stage.initiateSpeedReset(false)
      advanceCheckpointReset(this.stage,now,resetRules)
    }
    this.readState()
  }

  updateAnimation(now) {
    const v=this.v,spec=this.spec
    const input=v.consumeKartAnimationInput()
    if(input){
      const charging=(spec.isTransformAutoCharge&&input.displaySpeedKmh>spec.tuning.autoChargeLowSpeed)||
        (input.physicsState>2&&input.physicsState<12)
      const slot=this.anim.update(now,charging,spec.transformTime,input.dualMode,input.physicsState)
      v.setAnimationSlot(slot)
      this.animationSlot=slot
    }
    if(v.runtime.physicsState!==this.lastPhysicsState){
      this.lastPhysicsState=v.runtime.physicsState
      if(this.lastPhysicsState===10&&v.runtime.dualBoosterMode===3){
        const slot=this.anim.enterDualUse()
        v.setAnimationSlot(slot)
        this.animationSlot=slot
      }
    }
  }

  recordLaps() {
    const v=this.v
    const lap=this.world.getRouteState(v).lap
    if(lap>this.countedLap){
      this.times.push(this.elapsed-this.lastLapAt)
      this.lastLapAt=this.elapsed
      this.countedLap=lap
      if(lap>this.road.laps)this.finished=true
    }
  }

  readState(live=false) {
    const {v,world}=this
    this.body=v.body
    this.route=world.getRouteState(v)
    this.lap=Math.max(1,Math.min(this.road.laps,this.route.lap))
    this.speed=v.displaySpeedKmh()
    this.maxSpeed=Math.max(this.maxSpeed,this.speed)
    this.gauge=(v.runtime.committedGauge+(v.runtime.pendingGauge??0))/v.tuning.driftMaxGauge
    this.exceed=v.runtime.instantGauge/v.tuning.instAccelGaugeLength
    this.exceedAvailable=v.runtime.instantGauge>=v.tuning.instAccelGaugeMinUsable
    this.exceedActive=!!v.runtime.instantAccelerationActive
    this.nitro=v.state.nitro??0
    this.boosting=v.state.boostTime>0
    this.boostMs=v.state.boostTime*1000
    this.sliding=!!v.state.drifting
    this.smallBoostSeconds=v.runtime.driftLifecycleB50
    this.smallBoost=this.smallBoostSeconds>0
    this.steering=this.input.snapshot().steer
    this.braking=this.input.snapshot().reverse>0
    this.throttle=this.input.snapshot().forward>0
    this.keyMask=+this.input.leftHeld|(this.input.rightHeld<<1)|(this.throttle<<2)|(this.braking<<3)|(this.input.rawDriftHeld<<4)
    this.boostState=v.runtime.physicsState
    this.compression=v.wheels.compression
    this.drifting=!!(v.runtime.activeDrift??v.state.activeDrift)
    this.steer=v.runtime.steeringAngle
    this.wall=!!v.runtime.collisionMotionHit
    this.grounded=!!v.wheels.grounded
    this.visible=this.stage.host.kartView.root.visible
    this.resetPhase=this.stage.host.session.speedResetState.phase
    this.audioSpeed=Math.hypot(v.state.vx,v.state.vy,v.state.vz)
    this.dualBoosterState=v.dualBoosterState()
    this.chargerActive=!!v.timeAttackTachometerCharger().active
    this.roadSound=v.wheels.roadDescriptor?.road.attributes.find(a=>a.name==='sound')?.value
    const hit=v.consumeCollisionAudioStrength()
    if(hit>this.pendingCollision)this.pendingCollision=hit
    const steerHit=v.consumeSteeringCollisionAudioGain()
    if(steerHit>this.pendingSteeringCollision)this.pendingSteeringCollision=steerHit
    if(v.runtime.landingMotionTrigger){
      this.pendingLanding=true
      if(v.runtime.landingShockAudioStrength>this.pendingLandingShock){
        this.pendingLandingShock=v.runtime.landingShockAudioStrength
      }
    }
    if(live)return
    if(this.resetPhase===2)this.drive.reset()
    this.camera=this.drive.update({timestampMs:START+this.elapsed,body:v.body,
      routeSurface:world.currentRouteSurface(v),...v.driveCameraRuntime()})
  }
  consumeAudioEvents() {
    const events={
      collision:this.pendingCollision,
      steeringCollision:this.pendingSteeringCollision,
      landing:this.pendingLanding,
      landingShock:this.pendingLandingShock,
      reset:this.pendingReset,
      slotChanger:this.pendingSlotChanger,
    }
    this.pendingCollision=0
    this.pendingSteeringCollision=0
    this.pendingLanding=false
    this.pendingLandingShock=0
    this.pendingReset=false
    this.pendingSlotChanger=false
    return events
  }
  look(metres){return this.world.sampleRoute(this.v,metres,0)}
  applyCamera(camera){this.drive.apply(camera,this.camera)}
}
