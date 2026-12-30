import {dt,step} from './env.mjs'

export const timePenalty=.045,timeoutPenalty=20

// Score one physics frame. Keep step's collision and goal rewards intact.
export function scoredStep(s,tilt,push){
  if(s.done)return 0
  const lean=s.tilt,rate=s.rollRate
  const reward=step(s,tilt,push,60/dt)
  const penalty=s.done==='timeout'?timeoutPenalty:s.done==='hole'?1:0
  return reward-timePenalty*dt-.004*Math.abs(s.tilt-lean)
    -.00065*Math.abs(s.rollRate-rate)-penalty
}

// The launch covers both automatic strokes. Attribute the entire fall to
// the action that caused it, even when it crosses a decision boundary.
export function scoredDecision(s,heading,tilt,push,onFrame){
  const launch=s.steps===0
  if(launch)s.heading=heading
  const end=launch?30:s.steps+2
  let reward=0
  while(!s.done&&(s.steps<end||s.falling)){
    reward+=scoredStep(s,launch?0:tilt,!launch&&push)
    onFrame?.()
  }
  return reward
}
