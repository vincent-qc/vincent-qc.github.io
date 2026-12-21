import { copyFileSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'static-writing-pages',
      apply: 'build',
      writeBundle({ dir }) {
        if (!dir) return
        // Allow direct visits on static hosts without a fallback route.
        const titles = readdirSync('writings')
          .filter(file => file.endsWith('.md'))
          .map(file => file.slice(0, -3))
        for (const title of ['', ...titles]) {
          if (title === '.' || title === '..') continue
          const page = join(dir, 'writings', title)
          mkdirSync(page, { recursive: true })
          copyFileSync(join(dir, 'index.html'), join(page, 'index.html'))
        }
      },
    },
  ],
})
