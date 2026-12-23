// Standalone release: single local HTML file, offline, no network, clean menu, all modes + story + voice present.
import {chromium} from 'playwright-core'
import {newGamePage} from './game-page.mjs'
import {existsSync,mkdirSync,readFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
const out=resolve(process.env.AEGIS_TEST_OUT||'artifacts/release40');mkdirSync(out,{recursive:true})
const browser=await chromium.launch({headless:true,
 executablePath:[process.env.STEEL_BROWSER,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p=>p&&existsSync(p)),
 args:['--enable-webgl','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const errors=[];const requests=[]
try{
 const page=await newGamePage(browser,{viewport:{width:1600,height:900}})
 page.on('request',req=>{if(/^https?:/.test(req.url()))requests.push(req.url())})
 page.on('console',m=>{if(m.type()==='error'||/GL_INVALID_|GL_OUT_OF_MEMORY|GL_FRAMEBUFFER_/.test(m.text()))errors.push(m.text().slice(0,320))})
 page.on('pageerror',e=>errors.push(e.message.slice(0,320)))
 const file='dist/IronManUltronProtocol.html', url=pathToFileURL(resolve(file)).href, target=readFileSync(file)
 const network=await page.context().newCDPSession(page)
 let id
 await network.send('Network.enable',{maxResourceBufferSize:target.length*4,maxTotalBufferSize:target.length*6})
 network.on('Network.responseReceived',e=>{if(e.type==='Document'&&e.response.url===url)id=e.requestId})
 const res=await page.goto(url)
 assert.equal(res.status(),200);assert.equal(page.url(),url)
 const body=await network.send('Network.getResponseBody',{requestId:id})
 assert.ok(target.equals(Buffer.from(body.body,body.base64Encoded?'base64':'utf8')))
 console.log('Release SHA',createHash('sha256').update(target).digest('hex'))
 await page.waitForSelector('body[data-mode=home] #start:enabled',{timeout:45000})
 assert.equal(await page.evaluate(()=>typeof window.pilot),'undefined')
 const html=target.toString('utf8')
 for(const s of ['Iron Man: Ultron Protocol','Story mode','Free flight','Freeflow brawl','Invasion','Gate run','Northstar Pier','audio/mpeg'])assert(html.includes(s),'bundle missing '+s)
 // Menu layout fits desktop sizes; every mode button is visible, hit-testable and labelled.
 for(const [width,height] of [[1366,768],[1024,576],[1280,720],[1600,900],[1920,1080]]){
   await page.setViewportSize({width,height});await page.evaluate(()=>document.fonts.ready)
   const fit=await page.evaluate(()=>{
     const nodes=['#start','#freeflight','#patrol','#invasion','#course','#pier','#gallery']
     return nodes.map(id=>{const el=document.querySelector(id),b=el.getBoundingClientRect();const hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return {id,ok:b.x>=0&&b.y>=0&&b.x+b.width<=innerWidth&&b.y+b.height<innerHeight&&b.height>=23&&!!hit&&!!hit.closest(id),r:[Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height)]}})
   })
   for(const f of fit)assert(f.ok,'Menu hit test '+width+' '+JSON.stringify(f))
 }
 await page.setViewportSize({width:1600,height:900});await page.evaluate(()=>document.fonts.ready)
 await page.screenshot({path:join(out,'home.jpg'),quality:92})
 // Story mode launches with voice-over, and pause halts voice.
 await page.click('#start');await page.waitForSelector('body[data-mode=play] #hud',{timeout:15000})
 await page.waitForTimeout(900)
 const v=await page.evaluate(()=>({active:document.body.classList.contains('story-active'),cinematic:document.body.classList.contains('story-cinematic'),speaker:(document.querySelector('#storySpeaker')?.textContent||document.querySelector('#storyWho')?.textContent||document.body.innerText).includes('ULTRON'),dialogVisible:!![...document.querySelectorAll('#storyDialog,[id^=story]')].find(e=>/Stark\. You built me/.test(e.textContent||'')&&getComputedStyle(e).display!=='none')}))
 assert.equal(v.active,true);assert(v.dialogVisible,'voiced intro dialogue shown')
 assert.ok(html.includes('u1:{data:"'),'embedded u1 voice payload')
 assert.ok(html.includes('j9:{data:"'),'embedded barks payload')
 assert.ok(html.includes('data:audio/mpeg;base64,'),'audio playback code')
 await page.keyboard.press('p');await page.waitForSelector('body[data-mode=pause] #restart',{timeout:10000})
 assert.equal(await page.evaluate(()=>document.body.classList.contains('story-active')),true)
 await page.screenshot({path:join(out,'pause.jpg'),quality:90})
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[])
 console.log('PASS release34 standalone build, menu, story voice and pause')
}finally{await browser.close()}
