// Mobile-native shell: installable manifest, touch controls, and an installed
// app that still launches after the network goes away.
import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { readFileSync, existsSync, mkdirSync } from 'node:fs'
import { resolve, join, extname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { strict as assert } from 'node:assert'
import { newGamePage } from './game-page.mjs'

const out = resolve(process.env.AEGIS_TEST_OUT || 'artifacts/v34', 'pwa')
mkdirSync(out, { recursive: true })
const dist = resolve('dist')
const types = { '.html': 'text/html; charset=utf-8', '.webmanifest': 'application/manifest+json', '.js': 'text/javascript', '.png': 'image/png' }
const routes = { '/': 'IronManUltronProtocol.html', '/index.html': 'IronManUltronProtocol.html', '/manifest.webmanifest': 'manifest.webmanifest', '/sw.js': 'sw.js' }
const server = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0])
  let name = routes[path]
  if (!name && /^\/icons\/[\w.-]+\.(?:png|svg)$/.test(path)) name = path.slice(1)
  if (!name) return res.writeHead(404).end()
  try {
    const data = readFileSync(join(dist, name))
    res.writeHead(200, { 'Content-Type': types[extname(name)] || 'application/octet-stream', 'Cache-Control': 'no-store' })
    res.end(data)
  } catch { res.writeHead(404).end() }
})
await new Promise(done => server.listen(0, '127.0.0.1', done))
const base = `http://127.0.0.1:${server.address().port}/`
const browser = await chromium.launch({
  headless: true,
  executablePath: [process.env.STEEL_BROWSER, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
    .find(p => p && existsSync(p)),
  args: ['--enable-webgl', '--disable-background-timer-throttling']
})
const errors = [], external = []
try {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
  })
  await context.addInitScript(() => {
    Object.defineProperty(Element.prototype, 'requestPointerLock', { value: undefined, writable: false, configurable: false })
  })
  const page = await context.newPage()
  page.on('pageerror', e => errors.push(e.message.slice(0, 240)))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 240)) })
  page.on('request', req => { if (/^https?:/.test(req.url()) && !req.url().startsWith(base)) external.push(req.url()) })
  await page.goto(base, { waitUntil: 'load', timeout: 90000 })
  await page.waitForSelector('body[data-mode=home] #start:enabled', { timeout: 60000 })

  // Manifest and installability as seen by Chromium.
  const cdp = await context.newCDPSession(page)
  await cdp.send('Page.enable')
  const manifest = await cdp.send('Page.getAppManifest')
  assert(manifest.url.endsWith('/manifest.webmanifest'), 'manifest url ' + manifest.url)
  assert.deepEqual(manifest.errors, [], 'manifest errors')
  const parsed = JSON.parse(manifest.data)
  assert.equal(parsed.name, 'Iron Man: Ultron Protocol')
  assert.equal(parsed.display, 'standalone')
  const install = await cdp.send('Page.getInstallabilityErrors')
  // Playwright contexts are incognito, which Chromium reports separately
  // from real installability problems.
  const problems = install.installabilityErrors.filter(e => e.errorId !== 'in-incognito')
  console.log('Installability', install.installabilityErrors.map(e => e.errorId))
  assert.deepEqual(problems, [], 'installability errors')
  assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'), '#1a0d0c')
  assert.equal(await page.locator('link[rel="apple-touch-icon"]').count(), 1)
  assert(await page.locator('#installApp').count() === 1, 'install button exists')

  // The service worker installs, claims the page and caches the shell.
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) await new Promise(done => {
      navigator.serviceWorker.addEventListener('controllerchange', done, { once: true })
    })
    return reg.active?.state
  })
  const cached = await page.evaluate(async () => {
    const keys = await caches.keys()
    const cache = await caches.open(keys[0])
    return (await cache.keys()).map(req => new URL(req.url).pathname)
  })
  console.log('Cached shell', cached)
  for (const name of ['/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-maskable-512.png'])
    assert(cached.some(p => p.endsWith(name.replace(/^\//, ''))), 'not cached: ' + name)

  // Touch controls work on a phone-shaped viewport.
  await page.locator('#freeflight').tap()
  await page.waitForSelector('#touch33 [data-touch="Fire"]', { state: 'visible', timeout: 20000 })
  await page.screenshot({ path: join(out, 'mobile-play.jpg'), quality: 92 })
  const hud = await page.evaluate(() => document.body.dataset.mode)
  assert.equal(hud, 'play')
  await page.keyboard.press('p')
  await page.waitForSelector('body[data-mode=pause] #restart', { timeout: 10000 })

  // Offline launch: drop the network, reload, game boots from the cache.
  await context.setOffline(true)
  await page.reload({ waitUntil: 'load', timeout: 60000 })
  await page.waitForSelector('body[data-mode=home] #start:enabled', { timeout: 45000 })
  assert.equal(await page.title(), 'Iron Man: Ultron Protocol')
  await page.screenshot({ path: join(out, 'mobile-offline.jpg'), quality: 92 })
  console.log('Offline launch OK', await page.locator('.brand').innerText())
  await context.setOffline(false)
  assert.deepEqual(errors, [], 'page errors')
  assert.deepEqual(external, [], 'external requests')
  console.log('PASS pwa37 mobile-native shell')
} finally {
  await browser.close()
  server.close()
}
