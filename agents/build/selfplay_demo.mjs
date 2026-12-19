// Build a standalone preview without replacing the portfolio or existing demo.
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from '../../old/node_modules/esbuild/lib/main.js'
const dir = fileURLToPath(new URL('../../little-worlds/', import.meta.url))
const out = resolve(process.argv[2] ?? 'league-runs/selfplay-preview')
mkdirSync(out, { recursive: true })
const source = readFileSync(resolve(dir, 'fort.jsx'), 'utf8')
  .replace('root.position.set(p.x,0,p.z)', 'root.position.set(p.x,p.altitude??0,p.z)')
  .replace(
    'if(building)root.children[0].scale.x=p.width/5',
    `
    if(building){
      root.children[0].scale.x=p.width/5
      const desired=p.heightScale??(p.lowWhenLoose&&!p.lock? .44 : 1)
      const y=root.scale.y
      root.scale.y=time<.15?desired:y+(desired-y)*Math.min(1,dt*14)
      if(Math.abs(y-root.scale.y)>.001)gl.shadowMap.needsUpdate=true
    }`,
  )
  .replace('2 hiders · 1 seeker · 30s search', 'Self-play · 2 vs 2 · 15s search')
  .replace('one orange seeker', 'two orange seekers')
  .replace("const building=query.has('build')", 'const building=true')
  .replace(/const layoutName=[^\n]+/, "const layoutName='quad'")
if (!source.includes('p.heightScale')) throw Error('Preview renderer has changed')
await build({
  stdin: { contents: source, resolveDir: dir, loader: 'jsx' },
  nodePaths: [resolve(dir, '../old/node_modules')],
  outfile: resolve(out, 'fort.js'),
  bundle: true,
  minify: true,
  jsx: 'automatic',
})
const html = readFileSync(resolve(dir, 'index.html'), 'utf8')
  .replace('<main>', '<style>footer nav{display:none}</style><main>')
  .replace(/<title>.*<\/title>/, '<title>Little Worlds · Fort self-play</title>')
writeFileSync(resolve(out, 'index.html'), html)
copyFileSync(resolve(dir, 'body.glb'), resolve(out, 'body.glb'))
copyFileSync(new URL('./selfplay.json', import.meta.url), resolve(out, 'team.json'))
