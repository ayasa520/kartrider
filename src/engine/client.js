import { createBrowserPresentationScheduler } from '../../KartSim/client/src/app/presentation-scheduler.ts'
import { GameplayInputQueue, isEditableTarget } from '../../KartSim/client/src/input/gameplay-input-queue.ts'
import { keyboardActionsForCode, DEFAULT_KEY_MAP } from '../../KartSim/client/src/input/action-bindings.ts'
import { AutoForwardAssist } from '../../KartSim/client/src/input/auto-forward.ts'
import { NitroSeamlessQueue } from '../../KartSim/client/src/input/nitro-seamless.ts'
import { TimeAttackLifecycle } from '../../KartSim/client/src/timeattack/lifecycle.ts'
import { updateTimeAttackRoute } from '../../KartSim/client/src/timeattack/stage-lifecycle.ts'
import { updateTimeAttackDriving } from '../../KartSim/client/src/timeattack/driving-loop.ts'
import {
  drainTimeAttackDrivingInput, routeBaseDrivingCommand, routeTimeAttackDrivingCommand,
  routeTimeAttackRaceCommand, timeAttackDrivingSnapshot,
} from '../../KartSim/client/src/timeattack/driving-input-bridge.ts'
import { checkAutomaticReset, checkLowHeightReset } from '../../KartSim/client/src/timeattack/automatic-reset.ts'
import { advanceCheckpointReset } from '../../KartSim/client/src/timeattack/checkpoint-reset.ts'
import { pr, mL, wL, gL } from '../../KartSim/client/src/generated/vehicle.js'

const rules={
  racingPhase:2,countdownPhase:1,finishAcceptedPhase:3,forwardAction:2,
  isRaceFinished:l=>l.finishAtMs!==0, activeRace:l=>!l.finishAtMs&&(l.phase===1||l.phase===2),
  isDrivingPhase:p=>p>=1&&p<=4, acceptsTimeAttackInput:l=>l.phase!==5,
  beginResetState:mL,advanceState:wL,kartVisible:gL,
}
const noop=()=>{}
const extra={KeyA:[0],KeyD:[1],KeyW:[2],KeyS:[3]}
// A tap is a new accelerator press. Re-press the merged pedal only if the
// player's other inputs did not already supply that edge in this batch.
class PlayerControls extends GameplayInputQueue {
  tapThrottle(){
    if(this.isEnabled)this.tapPending=true
  }
  cancelGameplayInput(){
    super.cancelGameplayInput()
    this.tapPending=false
  }
  drain(overrides){
    const batch=super.drain(overrides)
    if(this.tapPending){
      this.tapPending=false
      const held=a=>this.touchActions.has(a)||this.keyboardActions.has(a)
      if(held(2)&&!held(3)&&!batch.transitions.some(e=>e.action===2&&e.down)){
        const pedal={source:'touch:mini',sourceKind:'touch',action:2}
        batch.transitions.push({...pedal,down:false},{...pedal,down:true})
      }
    }
    return batch
  }
}
export function browserControls() {
  const q=new PlayerControls({keyMap:DEFAULT_KEY_MAP,editableTarget:isEditableTarget,
    resolveActions:(code,map)=>extra[code]??keyboardActionsForCode(code,map)})
  q.setEnabled(false)
  return q
}

// Same scheduler as a KartSim time attack. Desktop's default verticalSync=false
// also drains the queue BETWEEN paints. Never advance twice in one integer ms.
export function presentFrames(advance,paint,isUnlocked) {
  const scheduler=createBrowserPresentationScheduler()
  let prev=Math.trunc(performance.now())
  function frame() {
    const now=Math.trunc(performance.now())
    if(now!==prev)advance(now,now-prev)
    prev=now
    if(scheduler.lastFramePresents)paint(now)
    scheduler.request(frame,isUnlocked())
  }
  scheduler.request(frame,false)
  return ()=>scheduler.dispose()
}

export function attachClient(race,queue,options) {
  const {v,stage,world}=race, {host}=stage
  const life=new TimeAttackLifecycle()
  // Skip only the intro flyover, retaining the three actual countdown seconds.
  life.startAtMs=10480
  life.phase=options.takeover?2:1
  life.countdownSubstate=options.takeover?4:1
  host.session.lifecycle=life
  host.session.speedResetState=pr()
  const auto=new AutoForwardAssist()
  auto.setEnabled(!!options.auto)
  const nitro=new NitroSeamlessQueue()
  nitro.setMode(options.seamless??'off')
  v.setDualBoostAuto(options.dual??true,race.spec.itemId)
  if(!options.takeover){
    v.setRaceMotionLocked(true)
    v.synchronizeClock(life.startAtMs-3000)
    race.elapsed=-3000
  }
  const bridge={
    host,
    getDrivingSnapshot:()=>timeAttackDrivingSnapshot(bridge),
    handleBaseDrivingCommand:command=>routeBaseDrivingCommand(bridge,command),
    handleTimeAttackDrivingCommand:(command,now,time)=>routeTimeAttackRaceCommand(bridge,command,now,time,rules),
    handleDrivingCommand:(command,now,time)=>routeTimeAttackDrivingCommand(bridge,command,now,time,rules),
    resetTacho1InputMode:noop,
  }
  Object.assign(stage,{
    checkLowHeightReset:now=>checkLowHeightReset(stage,now,rules),
    checkAutomaticReset:now=>checkAutomaticReset(stage,now,rules),
    lastTeamGaugeSettledAtMs:0,
  })
  Object.assign(host,{
    input:queue,drivingInput:race.input,autoForward:auto,nitroSeamless:nitro,
    gamepad:{poll:()=>[],reset:noop},getGamepadMap:noop,getGamepadPads:noop,
    getLifecycle:()=>life,getLampFlares:noop,handleSpeedReset:stage.initiateSpeedReset,
    getDrivingSnapshot:bridge.getDrivingSnapshot,shell:{started:true,halted:false},
    warpNext:{tick:noop,presentationVisible:()=>true},applyWarpNextActions:noop,
    drainDrivingInput:(now,time)=>drainTimeAttackDrivingInput(bridge,now,time,rules),
    advanceResetCompletion:now=>advanceCheckpointReset(stage,now,rules),
    updateTimeAttackRoute:(...args)=>updateTimeAttackRoute(stage,...args),
    handleTimeAttackActions:actions=>{
      for(const action of actions) {
        if(action.kind==='switch-drive-camera')race.drive.reset()
        if(action.kind==='release-race'){
          v.setRaceMotionLocked(false)
          if(options.auto)queue.setTouchAction(2,true)
        }
        if(action.kind==='finish') race.finished=true
      }
    },
    updateActiveRaceCamera:now=>{
      race.camera=race.drive.update({timestampMs:now,body:v.body,routeSurface:world.currentRouteSurface(v),...v.driveCameraRuntime()})
    },
  })
  return dt=>{
    if(race.finished||dt<=0)return
    race.elapsed+=dt
    const now=life.startAtMs+race.elapsed
    nitro.update(v,now)
    updateTimeAttackDriving(stage,now,rules)
    race.updateAnimation(now)
    race.recordLaps()
    race.readState(true)
  }
}
