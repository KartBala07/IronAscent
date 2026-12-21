// Open-world mode: gangs, hurtable residents, wanted stars, police pursuit,
// destroyable officers and building destruction that draws the cops.
import {chromium} from 'playwright-core'
import {newGamePage} from './game-page.mjs'
import {existsSync,mkdirSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {strict as assert} from 'node:assert'

const out=resolve(process.env.AEGIS_TEST_OUT||'artifacts/v34','openworld')
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({headless:true,
 executablePath:[process.env.STEEL_BROWSER,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
   'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p=>p&&existsSync(p)),
 args:['--enable-webgl','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const errors=[],external=[]
try{
 const page=await newGamePage(browser,{viewport:{width:1280,height:720}})
 page.on('pageerror',e=>errors.push(e.message.slice(0,300)))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))})
 page.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url())})
 await page.goto(pathToFileURL(resolve('test/diagnostics.html')).href+'#capture')
 await page.waitForFunction(()=>window.pilot!==undefined,null,{timeout:60000})

 // 1. Launch open world from the real menu button: gangs are present.
 const start=await page.evaluate(()=>{
   const p=pilot;p.view.weather.set('clear',true)
   document.getElementById('openworld').click()
   return {mode:document.body.dataset.mode,open:document.body.classList.contains('openworld'),
     patrol:document.body.classList.contains('patrol'),villains:p.actions.incidents.stats(),
     wantedHidden:document.getElementById('wanted').hidden,wanted:p.crime.stats().wanted}
 })
 assert.equal(start.mode,'play');assert(start.open&&start.patrol,'open world classes')
 assert(start.villains.active&&start.villains.alive>=1,'gang villains spawn in open world')
 assert.equal(start.wanted,0);assert.equal(start.wantedHidden,true)

 // 1b. Live pulse fire from the real input path wounds residents.
 const liveShot=await page.evaluate(()=>{
   const p=pilot
   p.actions.incidents.clear()
   for(let i=0;i<30;i++)p.step(1/60)
   const rows=p.crowd.minds(p.pos,45).filter(r=>!r.dead)
     .sort((a,b)=>Math.hypot(a.x-p.pos.x,a.z-p.pos.z)-Math.hypot(b.x-p.pos.x,b.z-p.pos.z))
   const t=rows[0]
   const tx=t.x-p.pos.x,tz=t.z-p.pos.z,ty=(t.ground??0)+.98-(p.pos.y+1.35)
   p.look(Math.atan2(-tx,-tz),Math.atan2(ty,Math.hypot(tx,tz)))
   for(let i=0;i<2;i++)p.step(1/60)
   document.getElementById('game').dispatchEvent(new MouseEvent('mousedown',{button:0,buttons:1,bubbles:true}))
   for(let i=0;i<54;i++)p.step(1/60)
   window.dispatchEvent(new MouseEvent('mouseup',{button:0,bubbles:true}))
   return {heat:p.crime.stats().heat,wanted:p.crime.stats().wanted,
     wounded:p.crowd.stats().wounded,downed:p.crowd.stats().downed}
 })
 console.log('Live fire',liveShot)
 assert(liveShot.heat>0||liveShot.downed>0,'live pulse fire hurts residents')

 // 2. Blast a resident with the real world-damage path (breakAt).
 const blast=await page.evaluate(()=>{
   const p=pilot,V=p.pos.constructor
   p.actions.incidents.clear() // isolate police response from the gang fight
   for(let i=0;i<20;i++)p.step(1/60)
   const rows=p.crowd.minds(p.pos,80).filter(r=>!r.dead)
   const t=rows[0]
   for(let k=0;k<3;k++)p.breakAt(new V(t.x,.6,t.z),8,new V(0,0,1))
   const st=p.crime.stats(),el=document.getElementById('wanted')
   return {wanted:st.wanted,heat:st.heat,downed:p.crowd.stats().downed,
     hidden:el.hidden,level:el.dataset.level,lit:document.querySelectorAll('#wanted i.lit').length,
     text:el.innerText}
 })
 console.log('Blast',blast)
 assert(blast.downed>0,'residents go down from blasts')
 assert(blast.wanted>=1,'harming residents draws a wanted level')
 assert(!blast.hidden&&Number(blast.level)===blast.wanted&&blast.lit===blast.wanted,'wanted HUD matches')
 await page.screenshot({path:join(out,'wanted.jpg'),quality:92})

 // 3. Police dispatch, pursue and open fire; the pilot takes damage.
 const chase=await page.evaluate(()=>{
   const p=pilot
   for(let i=0;i<60*38;i++){
     p.step(1/60)
     if(p.actions.dead)break
     const st=p.crime.stats()
     if(i>60*8&&st.cops>=1&&st.shots>=3&&p.actions.stats().hp<100)break
   }
   const st=p.crime.stats()
   return {cops:st.cops,shots:st.shots,bullets:st.bullets,hp:p.actions.stats().hp,
     units:st.units,dead:p.actions.dead}
 })
 console.log('Chase',{cops:chase.cops,shots:chase.shots,hp:chase.hp,dead:chase.dead})
 assert(chase.cops>=1,'police units dispatch')
 assert(chase.shots>=3,'police open fire')
 assert(chase.hp<100||chase.dead,'police fire hurts the pilot')
 await page.screenshot({path:join(out,'pursuit.jpg'),quality:92})

 // 4. Officers can be hit and destroyed; that raises heat.
 const fight=await page.evaluate(()=>{
   const p=pilot,V=p.pos.constructor
   if(p.actions.dead)return {skipped:true}
   const before=p.crime.stats(),unit=p.crime.units.find(u=>!u.leaving&&u.hp>0)
   if(!unit)return {missing:true}
   const heat0=p.crime.heat,hp0=unit.hp,kills0=before.kills
   for(let k=0;k<6;k++)p.breakAt(unit.p.clone(),4,new V(0,0,1))
   const after=p.crime.stats()
   return {hurt:unit.hp<hp0||after.kills>kills0,hp0,hp:Math.round(unit.hp),kills:after.kills,
     heatUp:after.heat>heat0||after.kills>kills0}
 })
 console.log('Fight officers',fight)
 assert(!fight.missing,'a cruiser is in range')
 assert(fight.hurt&&fight.heatUp,'officers take damage and killing them heats pursuit')

 // 5. Razing buildings draws the cops even with a clean record.
 const raze=await page.evaluate(()=>{
   const p=pilot,V=p.pos.constructor
   p.crime.reset()
   for(let i=0;i<80;i++)p.step(1/60)
   const before=p.crime.stats().wanted
   const lots=p.city.lots.filter(l=>!l.park&&Math.abs(l.x)<320&&Math.abs(l.z-320)<340)
   const lot=lots[0]??p.city.lots.find(l=>!l.park)
   let removed=0
   for(let k=0;k<16&&p.crime.stats().wanted===0;k++){
     const pt=new V(lot.x+(k%2?5:-5),7+(k%3)*4,lot.z+(k%2?4:-4))
     removed+=p.breakAt(pt,13,new V(0,0,1))?1:0
   }
   return {before,wanted:p.crime.stats().wanted,heat:p.crime.stats().heat,removed,lot:[lot.x,lot.z]}
 })
 console.log('Raze',raze)
 assert.equal(raze.before,0);assert(raze.wanted>=1,'destroying buildings draws the cops')

 // 6. Escape: cool the heat and confirm units retire.
 const cool=await page.evaluate(()=>{
   const p=pilot
   p.crime.reset()
   const startWanted=p.crime.stats().wanted
   p.crime.report('homicide',2)
   for(let i=0;i<60*2;i++)p.step(1/60)
   const hot=p.crime.stats()
   // leave the district through the debug reset path
   p.menu()
   return {startWanted,hot:hot.wanted,copsHot:hot.cops,home:document.body.dataset.mode,
     wantedAfter:p.crime.stats().wanted,openAfter:document.body.classList.contains('openworld')}
 })
 console.log('Cool/menu',cool)
 assert(cool.hot>=1)
 assert.equal(cool.home,'home');assert.equal(cool.wantedAfter,0);assert(!cool.openAfter)
 assert.deepEqual(errors,[]);assert.deepEqual(external,[])
 console.log('PASS openworld37')
}finally{await browser.close()}
