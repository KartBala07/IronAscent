// Render the PWA icons from the SVG sources with local Chrome. The SVGs are
// the editable sources; the PNGs in site/icons are what gets shipped.
import { chromium } from 'playwright-core'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const root = resolve('site/icons')
mkdirSync(root, { recursive: true })
const browser = await chromium.launch({
  headless: true,
  executablePath: [process.env.STEEL_BROWSER, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:/Program Files/Google Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
    .find(p => p && existsSync(p)),
  args: ['--force-device-scale-factor=1']
})
try {
  const jobs = [
    ['icon.svg', 'icon-192.png', 192],
    ['icon.svg', 'icon-512.png', 512],
    ['icon.svg', 'apple-touch-icon.png', 180],
    ['icon-maskable.svg', 'icon-maskable-512.png', 512]
  ]
  for (const [source, target, size] of jobs) {
    const svg = readFileSync(resolve(root, source), 'utf8')
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 })
    await page.setContent(`<!doctype html><style>html,body{margin:0;background:#0b1626}svg{display:block;width:100vw;height:100vh}</style>${svg}`)
    await page.screenshot({ path: resolve(root, target), omitBackground: false })
    await page.close()
    console.log('wrote', target, size + 'x' + size)
  }
} finally {
  await browser.close()
}
