import {readFileSync,writeFileSync} from 'node:fs'
import {fromState} from './open-policy.mjs'
const nets=JSON.parse(readFileSync(new URL('./open-80.json',import.meta.url))).map(fromState)
const data=nets.flatMap(net=>Object.values(net).map(a=>Buffer.from(a.buffer)))
writeFileSync(new URL('./open.bin',import.meta.url),Buffer.concat(data))
