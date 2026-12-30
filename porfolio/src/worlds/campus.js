import { prepareCampus, campusFlag, campusTeam, resetTeam, poseTeam } from '../../../environments/campus/visualization/stage.js'
import { animateBridge } from '../../../environments/campus/visualization/purnell.js'
import { victoryLaps, victorySeconds } from '../../../environments/campus/visualization/victory.mjs'
import { installGraph, network } from '../../../environments/campus/sim/routing.mjs'
import { campusRound } from './campusRound.js'
import { selfPlay } from '../../../environments/campus/sim/selfplay.mjs'
import policy from '../../../environments/agents/campus/routes.json'

export function* create(scene, renderer, camera, dragon, firstRound) {
  let shadows = true
  function startMatch({ seed, graph }) {
    if (graph) installGraph(graph)
    const match = selfPlay(policy, seed)
    // Apply this round's movable obstacles before the first frame.
    network(match.game)
    return match
  }

  let match = startMatch(firstRound)
  yield
  const team = campusTeam(scene, dragon)
  const showFlag = campusFlag(scene)
  yield
  const campus = yield* prepareCampus(scene, renderer, () => { shadows = true })
  let laps, victoryTime, pendingRound

  function placePlayers() {
    campus.placeMap(match.game)
    resetTeam(team, match.game)
    laps = null
    victoryTime = 0
  }
  placePlayers()

  function update(dt) {
    if (shadows) {
      renderer.shadowMap.needsUpdate = true
      shadows = false
    }
    if (laps) {
      victoryTime = Math.min(victorySeconds, victoryTime + dt)
      if (victoryTime >= victorySeconds && pendingRound) {
        match = startMatch(pendingRound)
        placePlayers()
        pendingRound = null
      }
    }
    const { game, poses } = match
    match.tick(dt)
    if (game.done) {
      if (!laps) {
        laps = victoryLaps(game)
        // Use the victory lap to fetch the next match's map.
        campusRound().then(round => { pendingRound = round })
      }
      laps(victoryTime, poses)
    }
    const time = game.time + victoryTime
    poseTeam(team, game, poses, time, dt, camera)
    animateBridge(time)
    showFlag(laps ? null : game)
  }
  return { scene, update, dispose: campus.dispose }
}
