#!/usr/bin/env node
/**
 * 공유 카드 그림(og:image) 다시 만들기 → public/og.png (1200×630, 300KB 이하)
 *
 *   NODE_PATH=$(npm root -g) node scripts/og/render.mjs
 *
 * 1) scripts/og/og.html 에 로고와 활동 사진을 끼워 1200×630 으로 찍는다 (글꼴은 사이트와 같은 CDN)
 * 2) sharp 가 있으면 256색 PNG 로 줄인다
 *
 * playwright · sharp 는 이 저장소 의존성이 아니다 (전역 설치를 NODE_PATH 로 찾는다).
 * 홈 첫 화면 문장(src/content/home.ts HOME_HERO.pitch)이 바뀌면 og.html 도 함께 고치고 다시 찍는다.
 * 그림을 바꾸면 index.html 의 og:image:alt 도 맞춘다. 프록시 뒤라면 HTTPS_PROXY 를 그대로 쓴다.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const path = (p) => fileURLToPath(new URL(p, import.meta.url))
const OUT = path('../../public/og.png')
const MAX_BYTES = 300 * 1024
const dataUrl = async (type, p) => `data:image/${type};base64,${(await readFile(path(p))).toString('base64')}`

const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined
const browser = await chromium.launch({ proxy })
try {
  const card = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
  const html = (await readFile(path('./og.html'), 'utf8'))
    .replace('src="logo.png"', `src="${await dataUrl('png', '../../public/brand/gdg-dgu-logo.png')}"`)
    .replace('src="photo.webp"', `src="${await dataUrl('webp', '../../public/photos/2023-09-15-welcome-group.webp')}"`)
  await card.setContent(html, { waitUntil: 'networkidle' })
  await card.evaluate(() => document.fonts.ready)
  let png = await card.screenshot({ type: 'png' })

  try {
    const sharp = require('sharp')
    for (const quality of [90, 75, 60]) {
      png = await sharp(png).png({ palette: true, quality, effort: 10, compressionLevel: 9 }).toBuffer()
      if (png.length <= MAX_BYTES) break
    }
  } catch {
    console.warn('sharp 를 찾지 못해 줄이지 않고 저장합니다')
  }
  await writeFile(OUT, png)
  console.log(`${OUT} ${(png.length / 1024).toFixed(0)}KB${png.length > MAX_BYTES ? ' (300KB 넘음)' : ''}`)
} finally {
  await browser.close()
}
