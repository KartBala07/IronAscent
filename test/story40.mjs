// Story mode: cinematic Ultron campaign, voiced dialogue, parry, QTEs, three phases, Unibeam finisher.
import {chromium} from 'playwright-core'
import {newGamePage} from './game-page.mjs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {strict as assert} from 'node:assert'
const out=resolve(process.env.AEGIS_TEST_OUT||'artifacts/story40')
import {mkdirSync,existsSync} from 'node:fs';mkdirSync(out,{recursive:true})
const browser=await chromium.launch({headless:true,
 executablePath:[process.env.STEEL_BROWSER,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p=>p&&existsSync(p)),
 args:['--enable-webgl']})
try{
 const page=await newGamePage(browser,{viewport:{width:1600,height:900}})
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/GL_INVALID|GPU stall/.test(m.text()))errors.push(m.text().slice(0,200))})
 await page.goto(pathToFileURL(resolve('test/diagnostics.html')).href+'#capture')
 await page.waitForFunction(()=>window.pilot!==undefined,null,{timeout:60000})
 await page.waitForSelector('#start:enabled',{timeout:60000})
 // menu modes stay
 const labels=await page.evaluate(()=>['start','freeflight','patrol','invasion','course','pier'].map(id=>({id,text:document.getElementById(id).textContent.replace(/\s+/g,' '),hidden:document.getElementById(id).hidden})))
for(const l of labels){assert(!l.hidden,l.id+' visible');assert(l.text.length>3,l.id+' label')}
 assert(labels[0].text.includes('Story mode'))
 assert(labels[1].text.includes('Free flight'))
 assert(labels[2].text.includes('Freeflow brawl'))
 assert(labels[3].text.includes('Invasion'))
 assert(labels[4].text.includes('Gate run'))
 const step=async(n=3)=>page.evaluate(n=>{for(let i=0;i<n;i++)pilot.step(1/60)},n)
 const press=async(code,n=4)=>{await page.keyboard.press(code);await step(n)}
 const st=()=>page.evaluate(()=>pilot.story.stats())
 await page.click('#start');await step(10)
 let s=await st();assert.equal(s.stage,'intro');assert(s.voiceLines>=17,'embedded voice lines')
 assert.equal(await page.evaluate(()=>document.body.classList.contains('story-active')),true);assert(s.voicePlayed>=1,'intro voice triggered')
 await page.waitForTimeout(650)
 const v=await page.evaluate(()=>pilot.story.stats().voice)
 assert(v,'voice audio created');assert(v.ready>=1,'voice decoded '+JSON.stringify(v));assert(s.voicePlayed>=1)
 await page.screenshot({path:join(out,'intro.jpg'),quality:90})
 for(let i=0;i<3;i++)await press('Space')
 s=await st();assert.equal(s.stage,'sentries');assert.equal(s.drones,3)
 // kill sentries through story shot API
 await page.evaluate(()=>{const p=pilot,s=p.story,V=p.pos.constructor
   for(const d of [...s.drones]){const o=p.pos.clone().add(new V(0,1.1,0));const dir=d.pos.clone().sub(o).normalize();const hit=s.shotTest(o,dir,80);if(hit)s.shotApply(hit,500,false)}})
 await step(6);s=await st();assert.equal(s.stage,'cutscene');assert.equal(s.dialog,true)
 for(let i=0;i<3;i++)await press('Space')
 s=await st();assert.equal(s.stage,'boss');assert.equal(s.phase,1);assert.equal(s.bossHp>1000,true)
 // melee combo from close range
 await page.evaluate(()=>{const p=pilot,s=p.story;const g=s.bossRoot.position;p.pos.set(g.x,0,g.z+3.4);p.vel.setScalar(0);p.setFly(false);p.look(Math.atan2(-(g.x-p.pos.x),-(g.z-p.pos.z)),-0.03);p.step(1/60);p.step(1/60)})
 await page.keyboard.press('KeyJ');await step(35)
 s=await st();assert(s.meleeHits>=1,'melee landed')
 await page.evaluate(()=>pilot.story.debug.parrySuccess());await step(2)
 s=await st();assert.equal(s.parried,1);assert(s.bossHp<1200)
 // phase 1 -> QTE
 await page.evaluate(()=>{const s=pilot.story;s.debug.damageBoss(Math.max(1,s.bossHp-780),'debug')})
 await step(2);s=await st();assert.equal(s.stage,'qte');assert.equal(s.phase,1)
 await press('Space');s=await st();assert.equal(s.qteWins,1)
 for(let i=0;i<2;i++)await press('Space');await step(20)
 s=await st();assert.equal(s.phase,2);assert.equal(s.stage,'boss')
 // phase 2 -> QTE2
 await page.evaluate(()=>{const s=pilot.story;s.debug.damageBoss(Math.max(1,s.bossHp-384),'debug')})
 await step(2);await press('Space');for(let i=0;i<2;i++)await press('Space');await step(20)
 s=await st();assert.equal(s.phase,3);assert.equal(s.stage,'boss')
 await page.evaluate(()=>{const s=pilot.story;s.debug.damageBoss(Math.max(1,s.bossHp-288),'debug')});await step(2)
 s=await st();assert(s.finisherReady,'finisher prompt ready')
 // FINAL BLOW
 await press('KeyF',6);s=await st();assert.equal(s.stage,'finisher');assert.equal(s.finisherDone,true)
 await step(64);s=await st();assert.equal(s.beam,true,'Unibeam chest beam visible')
 await page.screenshot({path:join(out,'finisher.jpg'),quality:90})
 const beamPos=await page.evaluate(()=>({visible:pilot.story.stats().beam,stage:pilot.story.stats().stage}))
 assert.equal(beamPos.visible,true,'beam still live for snapshot')
 await page.waitForTimeout(450);await page.screenshot({path:join(out,'finisher-blast.jpg'),quality:90})
 await step(190)
 s=await st();assert.equal(s.stage,'victory')
 const end=await page.evaluate(()=>({shown:!document.getElementById('storyEnd').hidden,title:document.getElementById('storyEndTitle').textContent}))
 assert(end.shown);assert.equal(end.title,'ULTRON DEFEATED')
 await page.screenshot({path:join(out,'victory.jpg'),quality:90})
 assert.deepEqual(errors,[])
 console.log('PASS story40 cinematic campaign, voice, parry, QTE, 3-phase boss, Unibeam')
}finally{await browser.close()}
