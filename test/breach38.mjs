// High-speed flight breach: flying into a facade punches a hole, fails the
// struck storey, drops the floors above and leaves glass, sagging steel and
// dust while the pilot keeps enough momentum to drive through the ruin.
import {chromium} from 'playwright-core'
import {existsSync,mkdirSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {strict as assert} from 'node:assert'

const out=resolve(process.env.AEGIS_TEST_OUT||'artifacts/v34','breach')
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({headless:true,
 executablePath:[process.env.STEEL_BROWSER,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
   'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p=>p&&existsSync(p)),
 args:['--enable-webgl','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const errors=[],external=[]
try{
 const page=await browser.newPage({viewport:{width:1280,height:720}})
 page.on('pageerror',e=>errors.push(e.message.slice(0,300)))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))})
 page.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url())})
 await page.goto(pathToFileURL(resolve('test/diagnostics.html')).href+'#capture')
 await page.waitForFunction(()=>window.pilot!==undefined,null,{timeout:60000})

 // 1. Set up a clean free-flight run straight at the hotel facade.
 const init=await page.evaluate(()=>{
   const p=pilot
   p.setSuit(0)
   p.play(false,true)
   const hotel=p.city.lots.find(l=>l.x===32&&l.z===248)
   const front=hotel.z+hotel.d/2
   p.pos.set(hotel.x,14,front+22)
   p.vel.set(0,0,0);p.look(0,0);p.setFly(true)
   for(let i=0;i<5;i++)p.step(1/60)
   return {id:hotel.id,front,x:hotel.x,top:hotel.top??hotel.floors*4,
     home:{title:document.title,suit:document.getElementById('suitName').textContent}}
 })
 assert.equal(init.home.title,'Iron Man: Ultron Protocol', 'game is branded Iron Man: Ultron Protocol')

 // 2. Fly at cruise/boost speed into the wall with real key input.
 await page.keyboard.down('w');await page.keyboard.down('Shift')
 const rush=await page.evaluate(({front})=>{
   const p=pilot;let first=-1,speedAt=-1
   for(let i=0;i<150;i++){
     p.step(1/60)
     if(first<0&&p.blocks.stats.collapses>0){first=i;speedAt=p.vel.length()}
     if(first>=0&&i>first+26)break
   }
   return {first,speedAt:+speedAt.toFixed(1),z:+p.pos.z.toFixed(1),front,
     area:p.blocks.stats.area,collapses:p.blocks.stats.collapses,
     hits:p.state().hitCount,fx:p.breachFX.stats(),drive:p.vel.length()}
 },init)
 assert(rush.first>=0,'high-speed impact collapses the building')
 assert(rush.speedAt>=24,'breach happened at flight speed, not a crawl')
 assert(rush.collapses>=1&&rush.area>2000,'struck storey fails and upper floors drop')
 assert(rush.hits>0,'damage was attributed to the breach')
 assert(rush.fx.glassTotal>20,'window glass shatters into loose shards')
 assert(rush.fx.beamsTotal>=3,'steel beam ends are torn free')
 assert(rush.drive>6,'the pilot keeps forward momentum instead of bouncing off')
 assert(rush.z<rush.front,'the pilot has penetrated the facade')
 await page.screenshot({path:join(out,'breach-rush.jpg'),quality:90})

 // 3. The breach drive pushes through interior structure while the upper
 //    floors collapse and edge debris sheds over the next second.
 const drive=await page.evaluate(()=>{
   const p=pilot
   for(let i=0;i<48;i++)p.step(1/60)
   return {z:+p.pos.z.toFixed(1),speed:+p.vel.length().toFixed(1),
     collapses:p.blocks.stats.collapses,area:p.blocks.stats.area,fx:p.breachFX.stats()}
 })
 assert(drive.z<init.front-6,'pilot continues into the breach hole')
 assert(drive.speed>=8,'momentum carries through the structure')

 // 4. Release controls; glass falls, beams stay bent for a while, pieces settle.
 await page.keyboard.up('w');await page.keyboard.up('Shift')
 const settle=await page.evaluate(()=>{
   const p=pilot
   for(let i=0;i<120;i++)p.step(1/60)
   return {fx:p.breachFX.stats(),area:p.blocks.stats.area,
     collapses:p.blocks.stats.collapses,pos:p.pos.toArray().map(n=>+n.toFixed(1))}
 })
 assert(settle.collapses>=1&&settle.area>=drive.area,'collapse persisted')
 assert(settle.fx.glass>0&&settle.fx.beams>0,'glass and bent beams remain in the wreck')
 assert(settle.pos[1]>=0,'pilot did not fall through the world')
 await page.screenshot({path:join(out,'breach-settle.jpg'),quality:90})

 // 5. A slow bump must not collapse anything or spawn shard FX.
 const gentle=await page.evaluate(()=>{
   const p=pilot
   p.play(false,true)
   const lot=p.city.lots.find(l=>l.x===32&&l.z===248)
   // Use a fresh untouched mid-rise so the first collapse does not mask it.
   const other=p.city.lots.find(l=>!l.park&&l!==lot&&l.z>200&&l.id!==lot.id&&l.h>10)??lot
   const front=other.z+other.d/2
   p.pos.set(other.x,14,front+1.2)
   p.vel.set(0,0,-5);p.look(0,0);p.setFly(true)
   const a0=p.blocks.stats.area,c0=p.blocks.stats.collapses,g0=p.breachFX.stats().glassTotal
   for(let i=0;i<40;i++)p.step(1/60)
   return {area:p.blocks.stats.area,collapses:p.blocks.stats.collapses,
     glass:p.breachFX.stats().glassTotal,a0,c0,g0,speed:+p.vel.length().toFixed(1)}
 })
 assert.equal(gentle.a0,gentle.area,'a slow bump does not damage the building')
 assert.equal(gentle.c0,gentle.collapses,'a slow bump does not trigger collapse')
 assert.equal(gentle.g0,gentle.glass,'a slow bump does not shatter glass')
 console.log('Breach', {speedAt:rush.speedAt,collapses:rush.collapses,area:rush.area,
   glass:rush.fx.glassTotal,beams:rush.fx.beamsTotal,driveZ:drive.z})
 assert.deepEqual(errors,[]);assert.deepEqual(external,[])
 console.log('PASS breach38')
}finally{await browser.close()}
