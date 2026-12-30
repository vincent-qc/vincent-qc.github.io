import { neuralDriver } from './neural.mjs'
import blue from '../../agents/circuit/blue.json' with { type: 'json' }
import red from '../../agents/circuit/red.json' with { type: 'json' }

const drivers = { blue: neuralDriver(blue), red: neuralDriver(red) }

export function driveAI(obs, car) {
  return drivers[car.color](obs, car)
}

export const impactCosts = blue.costs
