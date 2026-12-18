import test from 'node:test'
import assert from 'node:assert/strict'
import {game,teamSight} from './direct_world.mjs'

test('the second seeker has an independent route, pose and action channel',()=>{
  const duo=game(8012000,false,true)
  const x=duo.initial()
  assert.equal(x.length,337)
  assert.equal(x[4],-.175)
  assert.equal(x[318],.175)
  assert.equal(game(8012000,false).initial().length,318)
  const row=duo.run([[0,0,0,0],[0,0,0,0]],[2,6])
  assert.deepEqual(row.slice(334,336),[2,6])
})

test('second seeker sightings count and overlapping views earn only one tick',()=>{
  for(const a of [false,true])for(const b of [false,true]){
    let updates=0
    const pair=[a,b].map(hit=>({detect(){updates++;return hit}}))
    assert.equal(teamSight(pair),a||b)
    assert.equal(updates,2)
  }
})
