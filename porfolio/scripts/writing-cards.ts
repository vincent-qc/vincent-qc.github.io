import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h } from 'react'
import satori from 'satori'
import sharp from 'sharp'

const width = 1200
const height = 630

type Writing = {
  title: string
  author: string
  date: string
  minutes: number
  thumbnail?: string
}

// Draw the site's actual glyphs as paths so the build machine's fonts don't affect the card.
const fonts = ([400, 600, 700] as const).map(weight => ({
  name: 'Lora',
  weight,
  data: readFileSync(`node_modules/@fontsource/lora/files/lora-latin-${weight}-normal.woff`),
}))

function escapeText(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

export function writingHead(title: string, slug: string) {
  const name = escapeText(title)
  const url = `https://www.vincentqi.dev/writings/${slug}/`
  return `<title>${name}</title>
    <link rel="canonical" href="${url}" />
    <meta property="og:type" content="article" />
    <meta property="og:title" content="${name}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${url}preview.png" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="${width}" />
    <meta property="og:image:height" content="${height}" />
    <meta property="og:image:alt" content="${name}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${name}" />
    <meta name="twitter:image" content="${url}preview.png" />
    <meta name="twitter:image:alt" content="${name}" />`
}

function frame(image: sharp.Sharp, margin: number) {
  return image
    .resize(width - 2 * margin, height - 2 * margin, {
      fit: 'contain', background: 'white',
    })
    .extend({ top: margin, bottom: margin, left: margin, right: margin, background: 'white' })
    .flatten({ background: 'white' })
    .png().toBuffer()
}

export async function renderWritingCard(source: string, { title, author, date, minutes, thumbnail }: Writing) {
  if (thumbnail && !thumbnail.split(/[/\\]/).includes('..')) {
    const file = join(thumbnail.startsWith('/') ? 'public' : source, thumbnail)
    try {
      // Leave a margin around transparent artwork unless it's already card-sized.
      const image = sharp(file).autoOrient()
      const info = await image.metadata()
      const cardSized = info.width === width && info.height === height
      return await frame(image, info.hasAlpha && !cardSized ? 80 : 0)
    } catch {
      console.warn(`Unable to use ${file} for the link preview. Using the article title.`)
    }
  }

  const published = new Date(date).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  })

  async function layout(fontSize: number, letterSpacing: number, gap: number) {
    const card = h('div', {
      style: {
        display: 'flex', flexDirection: 'column', justifyContent: 'center', gap,
        width, minHeight: height, padding: '64px 96px', boxSizing: 'border-box',
        fontFamily: 'Lora', background: 'white', color: '#0a0a0a', overflowWrap: 'anywhere',
      },
    },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: 32, fontSize: 46, lineHeight: 1.32 } },
        h('div', { style: { fontWeight: 600, color: '#181818' } }, author),
        h('div', { style: { flexGrow: 1, height: 4, background: '#c5c5c5' } }),
      ),
      h('div', { style: { fontSize, letterSpacing, fontWeight: 700, lineHeight: 1.12, textWrap: 'balance' } }, title),
      h('div', { style: { fontSize: 43, lineHeight: 1.32, color: '#515151' } }, `${minutes} min read · ${published}`),
    )
    const svg = await satori(card, { width, fonts })
    return sharp(Buffer.from(svg))
  }

  // Fit the actual wrapped text before scaling the entire card for unusually long titles.
  let card = await layout(101, -1.8, 52)
  if ((await card.metadata()).height > height) card = await layout(78, -1.45, 36)
  return frame(card, 0)
}
