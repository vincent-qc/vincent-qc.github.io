import { dt } from './physics.mjs'

// Count impacts on every physics tick. A brief break in a rubbing contact
// does not count as a fresh crash, but continued pushing still costs time.
export function impactCost(history, car, now, costs) {
  let cost = 0
  if (car.wall) {
    if (now - (history.wall ?? -1) > 0.2) cost += costs.wall
    history.wall = now
  }
  if (car.contact) {
    if (now - (history.kart ?? -1) > 0.25) cost += costs.kart
    history.kart = now
    cost += costs.contact * dt
  }
  return cost
}
