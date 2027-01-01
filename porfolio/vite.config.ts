import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function readWritingMetadata(file: string) {
  const { title, date, url } = JSON.parse(readFileSync(file, 'utf8'))
  if (typeof title !== 'string' || !title.trim()) {
    throw new Error(`${file} needs a title`)
  }
  if (!Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) {
    throw new Error(`${file} needs a valid date in YYYY-MM-DD format`)
  }
  if (typeof url !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(url)) {
    throw new Error(`${file} needs a lowercase, hyphenated URL slug`)
  }
  return { title, date, url }
}

export default defineConfig({
  // The simulations and the original hall model live beside the white site.
  resolve: { dedupe: ['three', 'react', 'react-dom', '@react-three/fiber'] },
  server: {
    fs: { allow: ['.', '../environments', '../old/src/scenes'] },
  },
  plugins: [
    react(),
    {
      // The list needs only a preview. Individual Markdown bodies stay lazy.
      name: 'writing-preview',
      load: {
        filter: { id: /\/writings\/[^/]+\/main\.md\?preview(?:&|$)/ },
        handler(id) {
          const file = id.split('?')[0]
          const metadataFile = join(dirname(file), 'metadata.json')
          this.addWatchFile(metadataFile)
          const metadata = readWritingMetadata(metadataFile)
          const markdown = readFileSync(file, 'utf8').trim()
          const [intro] = markdown.split(/\r?\n\r?\n/, 1)
          const subtitle = intro.match(/^\*([^*]+)\*$/)?.[1]
          const words = markdown.replace(/\]\([^)]*\)/g, ']').split(/\s+/)
            .filter(word => /[\p{L}\p{N}]/u.test(word))
          const minutes = Math.max(1, Math.ceil(words.length / 225))
          return `export default ${JSON.stringify({ ...metadata, subtitle, minutes })}`
        },
      },
    },
    tailwindcss(),
    {
      name: 'campus-routes',
      buildStart() {
        execFileSync(process.execPath, ['scripts/campus-routes.mjs'], { stdio: 'inherit' })
      },
    },
    {
      name: 'island-cache',
      apply: 'build',
      generateBundle(_, bundle) {
        // Follow only the viewer's graph, stopping at the shared page entry.
        // The worker caches files on request, never preloading other islands.
        const files = new Set<string>()
        function include(name: string) {
          const part = bundle[name]
          if (files.has(name) || part?.type !== 'chunk' || part.isEntry) return
          files.add(name)
          for (const child of [...part.imports, ...part.dynamicImports]) include(child)
          for (const asset of part.viteMetadata?.importedAssets ?? []) files.add(asset)
        }
        for (const part of Object.values(bundle)) {
          if (part.type === 'chunk' && part.facadeModuleId?.endsWith('/src/worlds/viewer.js')) {
            include(part.fileName)
          }
        }
        const worker = readFileSync('scripts/island-cache.js', 'utf8')
        this.emitFile({
          type: 'asset',
          fileName: 'island-cache.js',
          source: `const files = ${JSON.stringify([...files].sort())}\n${worker}`,
        })
      },
    },
    {
      // Browsers can refetch the icon on every history change to /writings/.
      name: 'inline-site-icon',
      transformIndexHtml(html) {
        const icon = readFileSync('public/favicon.svg', 'base64')
        return html.replace('href="/favicon.svg"', `href="data:image/svg+xml;base64,${icon}"`)
      },
    },
    {
      name: 'static-section-pages',
      apply: 'build',
      writeBundle({ dir }) {
        if (!dir) return
        // Allow direct visits on static hosts without a fallback route.
        const articles = readdirSync('writings')
          .filter(folder => existsSync(join('writings', folder, 'main.md')))
          .map(folder => readWritingMetadata(join('writings', folder, 'metadata.json')))
          // Preserve old title links only when the title is a single path segment.
          .flatMap(({ url, title }) => [url, title])
          .filter(slug => slug !== '.' && slug !== '..' && !/[/\\]/.test(slug))
          .map(slug => join('writings', slug))
        for (const route of ['work', 'writings', ...articles]) {
          const page = join(dir, route)
          mkdirSync(page, { recursive: true })
          copyFileSync(join(dir, 'index.html'), join(page, 'index.html'))
        }
      },
    },
  ],
})
