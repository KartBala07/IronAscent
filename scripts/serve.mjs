import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

const pages = new Map([
  ['/', 'IronManUltronProtocol.html'],
  ['/IronManUltronProtocol.html', 'IronManUltronProtocol.html'],
  ['/AEGIS.html', 'IronManUltronProtocol.html'],
  ['/lab', 'Motion Lab.html'],
  ['/Motion%20Lab.html', 'Motion Lab.html'],
  ['/manifest.webmanifest', 'manifest.webmanifest'],
  ['/sw.js', 'sw.js']
])
const types = {
  '.html': 'text/html; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
}
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0])
  let name = pages.get(path)
  if (!name && /^\/icons\/[\w.-]+\.(?:png|svg)$/.test(path)) name = path.slice(1)
  if (!name || !['GET', 'HEAD'].includes(req.method)) return res.writeHead(404).end()
  try {
    const data = await readFile(new URL('../dist/' + name, import.meta.url))
    const type = types[name.slice(name.lastIndexOf('.'))] ?? 'application/octet-stream'
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': data.length,
      'Cache-Control': 'no-store',
      ...(name === 'sw.js' ? { 'Service-Worker-Allowed': '/' } : {})
    })
    res.end(req.method === 'HEAD' ? undefined : data)
  } catch {
    res.writeHead(503).end('Build the game first with npm run build.')
  }
})
server.listen(4173, '127.0.0.1', () => console.log('Iron Man: Ultron Protocol http://127.0.0.1:4173/   Motion Lab /lab'))
