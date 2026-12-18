import {readFileSync,writeFileSync} from 'node:fs'
import {fromState} from './open-policy.mjs'
const [checkpoint='open-80',dest='open.bin']=process.argv.slice(2)
const nets=JSON.parse(readFileSync(new URL(checkpoint+'.json',import.meta.url))).map(fromState)
const data=nets.flatMap(net=>Object.values(net).map(a=>Buffer.from(a.buffer)))
writeFileSync(new URL(dest,import.meta.url),Buffer.concat(data))
