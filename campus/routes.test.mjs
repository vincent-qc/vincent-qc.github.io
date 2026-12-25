import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { random } from '../ski/env.mjs'
import { exitAxis, level, line, layouts } from './layout.mjs'
import { bodyContact, reach } from './bodies.mjs'
import { tile } from '../race-themes/grid.mjs'
import {
  match,
  advance,
  drive,
  coinSites,
  coinSitesFor,
  frames,
  seconds,
} from './game.mjs'
import {
  nodes,
  network,
  passable,
  nearest,
  route,
  field,
  clearBody,
} from './graph.mjs'
import {
  menu,
  scan,
  routeSpeed,
  choose,
  logits,
  planTick,
  follow,
  patrolReward,
  rolloutStep,
  features,
  choices,
} from './routes.mjs'
import { selfPlay } from './selfplay.mjs'
const policy = JSON.parse(
  readFileSync(new URL('./routes.json', import.meta.url)),
)
const base = network({ hiders: [] })
const at = (x, z, y = 0) => ({ x: line(x), y, z: line(z) })

test('all coin sites connect, and every directed edge is physically traversable', () => {
  for (const map of layouts) {
    const net = network({ ...map, hiders: [] })
    const { nodes } = net
    assert.ok(field(net, 0).distance.every(Number.isFinite))
    for (const p of coinSitesFor(map)) {
      const n = nodes[nearest(p, net)]
      assert.deepEqual([p.x, p.y, p.z], [n.x, n.y, n.z])
    }
    for (const a of nodes)
      for (const { id } of net.edges[a.id]) {
        assert.ok(passable(a, nodes[id]))
        assert.ok(net.edges[id].some((e) => e.id === a.id))
      }
  }
})

test('Gates leaves room to turn by the glass and crosses both openings straight', () => {
  for (const map of layouts) {
    const net = network({ ...map, hiders: [] })
    const { nodes } = net
    const { solids } = map
    const glass = solids.filter((b) => b.kind === 'glass')
    for (const p of nodes.filter((n) => n.y === level)) {
      for (const b of glass) {
        const dx = Math.max(b.x - p.x, 0, p.x - b.X)
        const dz = Math.max(b.z - p.z, 0, p.z - b.Z)
        assert.ok(Math.hypot(dx, dz) >= reach)
      }
    }
    const balcony = nearest(at(6, 2, level), net)
    for (const [start, axis, value] of [
      [at(map.axis, 3.5, level), 'x', line(map.axis)],
      [at(4.5, exitAxis, level / 3), 'z', line(exitAxis)],
    ]) {
      const path = route(net, nearest(start, net), balcony)
      const i = path.findIndex((p) => p.x > line(5) && p.z < line(3))
      assert.ok(i > 0)
      assert.equal(path[i - 1][axis], value)
      assert.equal(path[i][axis], value)
    }
  }
})

test('clear bridge crossings keep cruising speed between replans in both directions', () => {
  for (const { fenceUp, bridgeRight, hallsSwapped, axis, deck } of layouts) {
    const net = network({ fenceUp, bridgeRight, hallsSwapped, hiders: [] })
    for (const role of ['hider', 'seeker']) {
      const cap = routeSpeed(role)
      for (const uphill of [true, false]) {
        const goal = nearest(uphill ? at(6, 2, level) : at(axis, 5.5), net)
        const p = {
          ...(uphill ? at(axis, 5.5) : at(axis, 2.67, level)),
          fenceUp,
          bridgeRight,
          hallsSwapped,
          role,
          speed: cap,
          yawRate: 0,
          heading: uphill ? Math.PI : 0,
        }
        let path
        for (let tick = 0; tick < 180; tick++) {
          if (planTick(tick)) path = route(net, nearest(p, net), goal, 5)
          assert.equal(
            drive(p, role, follow(p, path), seconds / frames, [], cap),
            false,
          )
          if (uphill ? p.z < deck.z : p.z > deck.Z) break
          if (p.z >= deck.z && p.z <= deck.Z) {
            assert.ok(p.speed >= cap * 0.99)
            assert.ok(clearBody(p, p.heading))
          }
        }
        assert.ok(uphill ? p.z < deck.z : p.z > deck.Z)
      }
    }
  }
})

test('Gates flag U-turn clears the glass and returns through either entrance within two seconds', () => {
  for (const { fenceUp, bridgeRight, hallsSwapped, axis } of layouts)
    for (const bridge of [true, false]) {
      const g = match(random(37), { fenceUp, bridgeRight, hallsSwapped })
      const net = network(g)
      const p = g.hiders[0]
      const start = bridge ? at(axis, 5.5) : at(fenceUp ? 4 : 3.75, exitAxis)
      Object.assign(p, start, {
        speed: routeSpeed('hider'),
        heading: bridge ? Math.PI : Math.PI / 2,
      })
      Object.assign(g.hiders[1], at(1, 3.5))
      Object.assign(g.seeker, at(7.5, 7.5))
      g.coin = coinSites.find((q) => q.y === level)
      // Fix only the destination. Use the regular waypoint cadence, steering,
      // braking and collision checks on both legs.
      let path, pickup, returned
      while (g.time < 7 && !returned) {
        if (planTick(g.ticks))
          path = route(
            net,
            nearest(p, net),
            nearest(pickup ? start : g.coin, net),
            5,
          )
        advance(g, [follow(p, path), [0, 0], [0, 0]], routeSpeed)
        assert.ok(clearBody(p, p.heading))
        if (p.coins) pickup ??= g.time
        if (pickup && (bridge ? p.z > line(3) : p.x < line(5)))
          returned = g.time
      }
      assert.ok(pickup && returned && returned - pickup < 2)
      assert.equal(p.impacts, 0)
    }
})

test('all directed paths leave clearance for the head, torso and tail between nodes', () => {
  for (const a of nodes) {
    for (const { id } of base.edges[a.id]) {
      const b = nodes[id]
      const heading = Math.atan2(b.x - a.x, b.z - a.z)
      for (let k = 0; k <= 16; k++) {
        const t = k / 16
        const p = {
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          z: a.z + (b.z - a.z) * t,
        }
        assert.ok(
          clearBody(p, heading, 0.02),
          'blocked link ' + a.id + ' to ' + b.id,
        )
      }
    }
  }
})

test('both Purnell gaps and the outer alleys still allow through travel', () => {
  for (const i of [5.75, 6.75]) {
    const path = route(base, nearest(at(i, 5.25)), nearest(at(i, 6.5)))
    assert.ok(path.every((p) => p.x === line(i)))
  }
  const north = nearest(at(1, 0.25)),
    west = nearest(at(0.25, 1))
  assert.ok(field(base, north).distance[west] < 2 * tile)
})

test('deck and underpass connect only via a flight, with an alternate route around a sleeping dragon', () => {
  const lower = nearest(at(5.75, 3.5)),
    upper = nearest(at(5.75, 3.5, level))
  assert.notEqual(lower, upper)
  const climb = route(base, lower, upper)
  assert.ok(climb.length > 5)
  assert.ok(climb.some((q) => q.y > 0 && q.y < level))
  const g = match(random(9), {
      fenceUp: false,
      bridgeRight: false,
      hallsSwapped: false,
    }),
    s = g.hiders[0]
  Object.assign(s, at(5.75, 3.5, level), { caught: true })
  const detour = network(g)
  assert.equal(detour.closed[lower], 0)
  assert.equal(detour.closed[upper], 1)
  const start = nearest(at(5.75, 5.5)),
    goal = nearest(at(6, 2, level))
  assert.ok(route(base, start, goal).includes(nodes[upper]))
  const around = route(detour, start, goal)
  assert.equal(around.at(-1), nodes[goal])
  assert.ok(around.some((q) => q.x < line(5) && q.y > 0))
  assert.ok(!around.includes(nodes[upper]))
  assert.equal(network(g), detour)
  assert.ok(base.edges[upper].length)
})

test('a tag between the Gates exits leaves a usable stair route during self-play', () => {
  for (let i = 0; i < 16; i++) {
    const g = match(random(i), { bridgeRight: false })
    const [sleeper, hider] = g.hiders
    Object.assign(sleeper, at(5.67, 2.52, level), {
      heading: (i * Math.PI) / 8,
    })
    Object.assign(hider, at(6.15, 1.42, level), { heading: -2.25 })
    Object.assign(g.seeker, at(5.75, 3.24, level), { heading: Math.PI })
    advance(
      g,
      g.players.map(() => [0, 0]),
      routeSpeed,
    )
    assert.ok(sleeper.caught && !hider.caught)
    const blocked = network(g)
    const goal = nearest(at(4, exitAxis), blocked)
    assert.equal(
      field(blocked, goal).distance[nearest(hider, blocked)],
      Infinity,
    )

    // The seeker holds the bridge. Use the real replanning cadence and
    // controller to verify that the other hider can walk all the way down.
    let path
    while (g.time < 6 && hider.y > 0 && !g.done) {
      if (!path || planTick(g.ticks)) {
        const net = network(g)
        path = route(net, nearest(hider, net), goal, 5)
      }
      const { x, z } = sleeper
      advance(g, [null, follow(hider, path, sleeper), [0, 0]], routeSpeed)
      assert.ok(Math.hypot(sleeper.x - x, sleeper.z - z) < 0.1)
      assert.equal(bodyContact(hider, sleeper), null)
      assert.equal(bodyContact(g.seeker, sleeper), null)
      assert.ok(clearBody(sleeper, sleeper.heading))
    }
    assert.equal(hider.y, 0)
    assert.ok(hider.x < line(5) && !hider.caught)
    assert.notEqual(network(g), blocked)
  }
})

test('a tag at the bridge entrance leaves the sleeper in place when the stairs are open', () => {
  const g = match(random(20), { bridgeRight: false })
  const [sleeper, hider] = g.hiders
  const spot = at(5.75, 2.92, level)
  Object.assign(sleeper, spot, { heading: 0 })
  Object.assign(hider, at(6, 1.5, level))
  Object.assign(g.seeker, at(5.75, 3.62, level), { heading: Math.PI })
  for (let i = 0; i < 35; i++)
    advance(
      g,
      g.players.map(() => [0, 0]),
      routeSpeed,
    )
  assert.ok(sleeper.caught)
  assert.deepEqual([sleeper.x, sleeper.z], [spot.x, spot.z])
})

test('route choices have valid edges and seeker input is independent of flag and pickup count', () => {
  const g = match(random(81))
  const before = menu(g, g.seeker)
  for (const coin of coinSitesFor(g)) {
    g.coin = coin
    g.hiders[0].coins++
    const after = menu(g, g.seeker)
    assert.deepEqual(after.paths, before.paths)
    assert.deepEqual(after.data, before.data)
    assert.deepEqual(after.tokens, before.tokens)
  }
  for (const p of g.players) {
    const m = menu(g, p)
    assert.ok(m.paths.length > 0 && m.paths.length <= choices)
    assert.equal(m.data.length, features * choices)
    assert.ok(m.data.every(Number.isFinite))
    for (const path of m.paths) {
      assert.ok(path.length <= 5)
      for (let j = 1; j < path.length; j++)
        assert.ok(
          network(g).edges[path[j - 1].id].some((e) => e.id === path[j].id),
        )
      assert.ok(follow(p, path).every((x) => Math.abs(x) <= 1))
    }
  }
})

test('plans are held for a quarter second on average and do not depend on render rate', () => {
  assert.deepEqual(
    Array.from({ length: 51 }, (_, i) => i).filter(planTick),
    [0, 13, 25, 38, 50],
  )
  const a = selfPlay(policy, 920),
    b = selfPlay(policy, 920)
  a.tick(seconds / frames)
  const first = a.paths
  a.tick((12 * seconds) / frames)
  assert.equal(a.paths, first)
  a.tick(seconds / frames)
  assert.notEqual(a.paths, first)
  a.tick(3.72)
  b.tick(4)
  assert.deepEqual(a.game, b.game)
  assert.deepEqual(a.paths, b.paths)
})

test('search bonuses halve per tile after three distinct intervening tiles', () => {
  const p = match(random(5)).seeker
  const visit = (i, searching = true) =>
    patrolReward(Object.assign(p, at(i + 0.5, 6.5)), searching)
  assert.equal(visit(3), 0) // spawn
  assert.equal(visit(4), 0.1)
  assert.equal(visit(4), 0)
  assert.deepEqual(
    [5, 6, 5, 6, 4].map((i) => visit(i)),
    [0.1, 0.1, 0, 0, 0],
  )
  for (const expected of [0.05, 0.025, 0.0125, 0.00625]) {
    for (const i of [5, 6, 7]) visit(i)
    assert.equal(visit(4), expected)
  }
  const fresh = match(random(5))
  assert.equal(patrolReward(Object.assign(fresh.seeker, at(3.5, 6.5)), true), 0)
  assert.equal(
    patrolReward(Object.assign(fresh.seeker, at(4.5, 6.5)), true),
    0.1,
  )
  assert.equal(patrolReward(fresh.hiders[0], true), 0)
  assert.equal(
    patrolReward(Object.assign(fresh.hiders[0], at(4.5, 6.5)), true),
    0,
  )
})

test('PPO pays for crossing a tile only while searching, including after memory expires', () => {
  for (const state of ['search', 'visible', 'remembered', 'expired']) {
    const g = match(random(5)),
      p = g.seeker
    Object.assign(p, at(4.5, 3.95), { heading: 0, speed: 4 })
    Object.assign(g.hiders[0], at(4.5, 5.5))
    Object.assign(g.hiders[1], at(3.5, 2))
    if (state === 'remembered' || state === 'expired') {
      assert.equal(scan(g, p).enemies.length, 1)
      g.time = state === 'expired' ? 2 : 1
      g.ticks = Math.round((g.time * frames) / seconds)
    }
    if (state !== 'visible') Object.assign(g.hiders[0], at(4.5, 1.5))
    const searching = state === 'search' || state === 'expired'
    const menus = g.players.map((q) => menu(g, q))
    const m = menus[2]
    assert.equal(m.rivals.length, searching ? 0 : 1)
    const paths = [[g.hiders[0]], [g.hiders[1]], [at(4.5, 5.5)]]
    const start = g.time
    const reward = rolloutStep(g, paths, menus)[2]
    assert.ok(p.z > line(4))
    const progress = searching
      ? 0
      : m.current - m.rivals[0].distance[nearest(p)]
    const expected =
      0.4 * progress - 0.1 * (g.time - start) + (searching ? 0.1 : 0)
    assert.ok(Math.abs(reward - expected) < 1e-8, state)
  }
})

test('PPO charges active hiders by elapsed time across uneven planning intervals', () => {
  const g = match(random(81))
  const paths = g.players.map((p) => [{ x: p.x, y: p.y, z: p.z }])
  // Check both interval lengths before the one-second stall penalty starts.
  for (const elapsed of [0.26, 0.24]) {
    const menus = g.players.map((p) => menu(g, p))
    const reward = rolloutStep(g, paths, menus)[0]
    // Remaining stationary also incurs the existing 0.36 per second movement cost.
    assert.ok(Math.abs(reward + (0.36 + 0.05) * elapsed) < 1e-8)
  }
})

test('PPO sampling matches the browser simulator through pickups, sleeps and terminal transitions', () => {
  const training = { ...policy, temperature: 1 }
  let pickups = 0,
    tags = 0
  for (const seed of [31, 85, 901, 4201]) {
    const rand = random(seed)
    const g = match(rand),
      demo = selfPlay(training, seed)
    for (let t = 0; t < 160 && !g.done; t++) {
      const menus = g.players.map((p) =>
        p.caught ? null : menu(g, p, training.retention),
      )
      const paths = menus.map((m, j) =>
        m ? choose(policy.models[g.players[j].role], m, rand, 1).path : null,
      )
      const before = g.ticks
      const rewards = rolloutStep(g, paths, menus)
      assert.ok(rewards.every(Number.isFinite))
      demo.tick(((g.ticks - before) * seconds) / frames)
      assert.deepEqual(demo.game, g)
      assert.deepEqual(demo.paths, paths)
    }
    pickups += g.hiders.reduce((a, h) => a + h.coins, 0)
    tags += g.hiders.filter((h) => h.caught).length
  }
  assert.ok(pickups > 0 && tags > 0)
})

// Synthetic pair for checking legacy teammate channels without changing real rounds.
function pairedFixture() {
  const g = match(random(2))
  const partner = structuredClone(g.seeker)
  g.players.push(partner)
  g.seekers.push(partner)
  return g
}
test('each seeker sees teammate state through walls and neither gets coin inputs', () => {
  const g = pairedFixture()
  assert.equal(g.seekers.length, 2)
  for (const [i, s] of g.seekers.entries()) {
    const partner = g.seekers[1 - i]
    Object.assign(s, at(4, 4), { heading: 0 })
    Object.assign(partner, at(2, 4), { heading: 0, vx: 0, vz: 0 })
    const before = menu(g, s)
    assert.equal(before.data[32], 1)
    assert.equal(before.data[34], -0.25)
    Object.assign(partner, at(2.25, 4), { vx: 2.2 })
    const after = menu(g, s)
    assert.equal(after.data[34], -1.75 / 8)
    assert.equal(after.data[37], 0.5)
    g.coin = coinSites.at(-1)
    assert.deepEqual(menu(g, s).data, after.data)
  }
  const solo = match(random(1))
  assert.deepEqual(
    [...menu(solo, solo.seeker).data.slice(32, 40)],
    Array(8).fill(0),
  )
})
test('a second seeker moves at 1.1x and can independently tag both hiders', () => {
  const g = pairedFixture()
  const s = g.seekers[1]
  assert.equal(routeSpeed('seeker'), 1.1 * routeSpeed('hider'))
  Object.assign(g.seeker, at(2, 3), { heading: 0 })
  Object.assign(s, at(4, 3), { heading: 0 })
  Object.assign(g.hiders[0], at(4, 5.5), { heading: 0 })
  Object.assign(g.hiders[1], at(4.5, 5.5), { heading: 0 })
  for (let t = 0; t < 30; t++)
    advance(
      g,
      g.players.map(() => [0, 1]),
      routeSpeed,
    )
  for (const p of g.players)
    assert.ok(Math.abs(p.speed - routeSpeed(p.role)) < 1e-8)
  for (const [i, h] of g.hiders.entries())
    Object.assign(h, { x: s.x + i * 0.5, z: s.z + 1 })
  advance(
    g,
    g.players.map(() => [0, 0]),
    routeSpeed,
  )
  assert.equal(g.end, 'tagged')
  assert.ok(g.hiders.every((h) => h.caught))
})
test('hiders see both flanks up to 90 degrees while seekers keep their 60-degree half-angle', () => {
  const g = pairedFixture()
  const [h, other] = g.hiders
  Object.assign(h, at(5, 7), { heading: 0 })
  Object.assign(other, at(5, 6))
  for (const [i, seeker] of g.seekers.entries()) {
    Object.assign(seeker, at(4 + 2 * i, 7), { heading: 0 })
    assert.equal(scan(g, seeker, 0).enemies.length, 0)
  }
  assert.equal(scan(g, h, 0).enemies.length, 2)
  for (const seeker of g.seekers) seeker.z -= 0.01
  assert.equal(scan(g, h, 0).enemies.length, 0)
})

test('waypoint rays respect role range, cross-floor visibility, occlusion and individual sightlines', () => {
  const g = pairedFixture()
  const [s, other] = g.seekers,
    [h, h2] = g.hiders
  Object.assign(s, at(4, 2), { heading: 0 })
  Object.assign(other, at(4.5, 2), { heading: Math.PI })
  Object.assign(h, at(4, 5.1), { heading: Math.PI })
  Object.assign(h2, at(4, 6))
  assert.equal(scan(g, s).enemies.length, 0)
  assert.equal(scan(g, h).enemies.length, 2)
  Object.assign(h, at(4, 4))
  Object.assign(h2, at(4, 4.5))
  assert.equal(scan(g, s).enemies.length, 1)
  assert.equal(scan(g, other).enemies.length, 0)
  Object.assign(other, at(4, 3.5), { heading: -Math.PI / 2 })
  Object.assign(h, at(3, 3.5))
  Object.assign(h2, at(2, 3.5))
  const hidden = menu(g, other)
  assert.equal(hidden.rivals.length, 0)
  Object.assign(h, at(2.5, 3.5))
  assert.deepEqual(menu(g, other).data, hidden.data)
  assert.deepEqual(menu(g, other).paths, hidden.paths)
  Object.assign(other, at(5.75, 3.25, level), { heading: 0 })
  Object.assign(h, at(5.75, 3.75))
  assert.equal(scan(g, other).enemies.length, 1)
})
test('hidden motion does not change proposals, scores or the last seen snapshot, which expires after two seconds', () => {
  const g = match(random(1))
  const [h, h2] = g.hiders,
    s = g.seeker
  Object.assign(s, at(4, 4), { heading: 0 })
  Object.assign(h, at(4, 5))
  Object.assign(h2, at(4, 2))
  assert.equal(menu(g, s).rivals.length, 1)
  g.time = 1
  Object.assign(h, at(4, 3))
  const remembered = menu(g, s)
  assert.equal(s.tracks[0].z, line(5))
  Object.assign(h, at(4.25, 2))
  const moved = menu(g, s)
  assert.deepEqual(moved.paths, remembered.paths)
  assert.deepEqual(moved.data, remembered.data)
  assert.deepEqual(moved.tokens, remembered.tokens)
  assert.equal(moved.rivals.length, 1)
  g.time = 2
  assert.equal(menu(g, s).rivals.length, 0)
  assert.ok(menu(g, s).data.every(Number.isFinite))
})

test('history is causal, private, limited to 16 decisions, and reset on replay', () => {
  const g = match(random(2)),
    p = g.seeker
  const model = policy.models.seeker
  const first = menu(g, p)
  const initial = first.tokens[0].slice()
  assert.equal(initial.length, 72)
  assert.ok(initial.slice(-8).every((v) => v === 0))
  const a = choose(model, first, () => 0, 1)
  assert.deepEqual(initial, first.tokens[0])
  assert.equal(menu(g, g.hiders[0]).tokens.length, 1)
  const next = menu(g, p)
  assert.equal(next.tokens.length, 2)
  assert.deepEqual(
    [...next.tokens.at(-1).slice(-8)],
    [0, 1, 2, 3, 4, 7, 9, 11].map((i) => first.data[a.index * features + i]),
  )
  assert.deepEqual(menu(g, p).tokens, next.tokens)
  for (let i = 1; i < 20; i++) {
    p.heading += 0.2
    choose(model, menu(g, p), () => 0.2, 1)
  }
  const full = menu(g, p)
  assert.equal(full.tokens.length, 16)
  assert.ok(!full.tokens.includes(first.tokens[0]))
  const fresh = match(random(2))
  assert.deepEqual(menu(fresh, fresh.seeker).tokens, [initial])
})

test('past choices affect route preferences with identical current input', () => {
  const g = match(random(2)),
    p = g.hiders[0],
    model = policy.models.hider
  const a = menu(g, p)
  choose(model, a, () => 0, 1)
  const b = menu(g, p)
  choose(model, b, () => 0.99, 1)
  const m = menu(g, p)
  const full = logits(model, m)
  const one = logits(model, { ...m, tokens: m.tokens.slice(-1) })
  assert.ok(full.every(Number.isFinite))
  assert.ok(
    full.some((x, i) => Math.abs(x - full[0] - (one[i] - one[0])) > 1e-6),
  )
})

test('zero retention removes hidden targets immediately while preserving observation history', () => {
  const g = match(random(1)),
    s = g.seeker
  Object.assign(s, at(4, 4), { heading: 0 })
  Object.assign(g.hiders[0], at(4, 5))
  Object.assign(g.hiders[1], at(4, 2))
  const a = menu(g, s, 0)
  assert.equal(a.rivals.length, 1)
  choose(policy.models.seeker, a, () => 0, 1)
  g.time = 0.26
  Object.assign(g.hiders[0], at(4, 3))
  const b = menu(g, s, 0)
  assert.equal(b.rivals.length, 0)
  assert.equal(b.tokens.length, 2)
  assert.ok(b.tokens[0].slice(58, 64).some(Boolean))
  assert.ok(!b.tokens[1].slice(58, 64).some(Boolean))
})

test('waypoint actors can track opponents across the stair opening and through glass', () => {
  for (const bridgeRight of [false, true]) {
    const wallX = bridgeRight ? 5.75 : 6.6
    const g = match(random(1), { bridgeRight }),
      s = g.seeker,
      h = g.hiders[0]
    Object.assign(g.hiders[1], at(7.75, 7.5))
    Object.assign(s, at(4, exitAxis), { heading: Math.PI / 2 })
    Object.assign(h, at(5.5, exitAxis, level), { heading: -Math.PI / 2 })
    assert.equal(menu(g, s).rivals.length, 1)
    assert.equal(menu(g, h).rivals.length, 1)
    Object.assign(s, at(4, 1.5))
    Object.assign(h, at(5.5, 1.5, level))
    g.time = 1
    assert.equal(scan(g, s).enemies[0].z, line(1.5))
    assert.equal(scan(g, h).enemies[0].z, line(1.5))
    Object.assign(s, at(wallX, 5.3), { heading: Math.PI })
    Object.assign(h, at(wallX, 2.5, level), { heading: 0 })
    // Purnell lies between the glass and the seeker. Ignore remembered sightings.
    assert.equal(scan(g, s, 0).enemies.length, 0)
    assert.equal(scan(g, h, 0).enemies.length, 0)
  }
})
