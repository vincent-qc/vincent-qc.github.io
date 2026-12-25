import { context } from '../old/node_modules/esbuild/lib/main.js'
import { resolve } from 'node:path'

const preview = await context({
  entryPoints: [
    'view.jsx',
    'layout.js',
    'index.html',
    'layout.html',
    'island.html',
    'reactions.html',
    'reaction-view.js',
    'stairs.html',
    'stair-view.js',
    { in: '../little-worlds/body.glb', out: 'body' },
  ],
  loader: { '.glb': 'copy', '.html': 'copy' },
  nodePaths: [resolve('../old/node_modules')],
  outbase: '.',
  outdir: 'dist',
  write: false,
  bundle: true,
  jsx: 'automatic',
  minify: true,
  logLevel: 'info',
  banner: {
    js: "new EventSource('/esbuild').addEventListener('change', () => location.reload());",
  },
})
await preview.watch({ delay: 200 })
await preview.serve({ host: '127.0.0.1', port: 5201 })
