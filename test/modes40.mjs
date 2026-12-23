// The non-story modes remain playable beside Story mode: free flight, freeflow brawl, invasion, gate run, Northstar Pier.
import {chromium} from 'playwright-core'
import {newGamePage} from './game-page.mjs'
import {existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {strict as assert} from 'node:assert'
const browser=await chromium.launch({headless:true,
 executablePath:[process.env.STEEL_BROWSER,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p=>p&&existsSync(p)),
 args:['--enable-webgl']})
try{
 const page=await newGamePage(browser,{viewport:{width:1600,height:900}})
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.goto(pathToFileURL(resolve('test/diagnostics.html')).href+'#capture')
 await page.waitForFunction(()=>window.pilot!==undefined,null,{timeout:60000})
 await page.waitForSelector('body[data-mode=home] #start:enabled',{timeout:60000})
 const step=async(n=3)=>page.evaluate(n=>{for(let i=0;i<n;i++)pilot.step(1/60)},n)
 const home=async()=>{
   await page.keyboard.press('p')
   await page.waitForSelector('body[data-mode=pause] #hangar',{timeout:10000})
   await page.click('#hangar')
   await page.waitForSelector('body[data-mode=home] #start:enabled',{timeout:20000})
 }
 // Free flight
 await page.click('#freeflight');await step(12)
 let r=await page.evaluate(()=>({mode:pilot.state().mode,story:pilot.story.active}))
 assert.equal(r.mode,'play');assert.equal(r.story,false)
 await home()
 // Freeflow brawl
 await page.click('#patrol');await step(8)
 r=await page.evaluate(()=>({mode:pilot.state().mode,incidents:pilot.actions.incidents.active,story:pilot.story.active}))
 assert.equal(r.mode,'play');assert.equal(r.incidents,true);assert.equal(r.story,false)
 await home()
 // Invasion
 await page.click('#invasion');await step(12)
 r=await page.evaluate(()=>({mode:pilot.state().mode,inv:pilot.invasion.active,story:pilot.story.active}))
 assert.equal(r.mode,'play');assert.equal(r.inv,true);assert.equal(r.story,false)
 await home()
 // Gate run
 await page.click('#course');await step(12)
 r=await page.evaluate(()=>({mode:pilot.state().mode,course:pilot.course.active,story:pilot.story.active}))
 assert.equal(r.mode,'play');assert.equal(r.course,true);assert.equal(r.story,false)
 await home()
 // Northstar Pier
 await page.click('#pier');await step(150)
 await page.waitForSelector('#ride:visible',{timeout:15000})
 r=await page.evaluate(()=>({mode:pilot.state().mode,story:pilot.story.active}))
 assert.equal(r.mode,'play');assert.equal(r.story,false)
 assert.deepEqual(errors,[])
 console.log('PASS modes40 free flight, freeflow brawl, invasion, gate run, pier all launch')
}finally{await browser.close()}
