import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function readWriting(source: string) {
  const file = join(source, 'metadata.json')
  const { title, date, url, thumbnail, author = 'Vincent Qi' } = JSON.parse(readFileSync(file, 'utf8'))
  if (typeof title !== 'string' || !title.trim()) {
    throw new Error(`${file} needs a title`)
  }
  if (!Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) {
    throw new Error(`${file} needs a valid date in YYYY-MM-DD format`)
  }
  if (typeof url !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(url)) {
    throw new Error(`${file} needs a lowercase, hyphenated URL slug`)
  }
  if (thumbnail != null && typeof thumbnail !== 'string') {
    throw new Error(`${file} needs a file path for thumbnail`)
  }
  if (typeof author !== 'string' || !author.trim()) {
    throw new Error(`${file} needs a name for author`)
  }

  // The writings list and link previews use the same reading time.
  const markdown = readFileSync(join(source, 'main.md'), 'utf8').trim()
  const [intro] = markdown.split(/\r?\n\r?\n/, 1)
  const subtitle = intro.match(/^\*([^*]+)\*$/)?.[1]
  const words = markdown.replace(/\]\([^)]*\)/g, ']').split(/\s+/)
    .filter(word => /[\p{L}\p{N}]/u.test(word))
  const minutes = Math.max(1, Math.ceil(words.length / 225))
  return { title, date, url, subtitle, minutes, author: author.trim(), thumbnail: thumbnail?.trim() }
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
          const source = dirname(id.split('?')[0])
          this.addWatchFile(join(source, 'metadata.json'))
          const { title, date, url, subtitle, minutes } = readWriting(source)
          return `export default ${JSON.stringify({ title, date, url, subtitle, minutes })}`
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
      async writeBundle({ dir }) {
        if (!dir) return
        // Allow direct visits on static hosts without a fallback route.
        const template = readFileSync(join(dir, 'index.html'), 'utf8')
        const writePage = (route: string, html = template) => {
          const page = join(dir, route)
          mkdirSync(page, { recursive: true })
          writeFileSync(join(page, 'index.html'), html)
          return page
        }
        writePage('work')
        writePage('writings')

        // Link preview crawlers read this HTML without running React.
        const { renderWritingCard, writingHead } = await import('./scripts/writing-cards')
        for (const folder of readdirSync('writings')) {
          const source = join('writings', folder)
          if (!existsSync(join(source, 'main.md'))) continue
          const writing = readWriting(source)
          const { title, url } = writing
          const html = template.replace(/<title>.*?<\/title>/, () => writingHead(title, url))
          const page = writePage(join('writings', url), html)
          const card = await renderWritingCard(source, writing)
          writeFileSync(join(page, 'preview.png'), card)

          // Preserve old title links only when the title is a single path segment.
          if (title !== url && title !== '.' && title !== '..' && !/[/\\]/.test(title)) {
            writePage(join('writings', title), html)
          }
        }
      },
    },
  ],
})
