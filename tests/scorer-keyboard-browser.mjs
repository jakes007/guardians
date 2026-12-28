// Real local browser rehearsal. Intercept all application APIs and reject every
// non-local request. Never use project credentials or any production data.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {makeRound,matches} from '../lib/fixtures.ts';
import {newGame,applyCommand,tally} from '../lib/scoring.ts';
const {chromium}=await import(pathToFileURL(process.env.GUARDIANS_PLAYWRIGHT_MODULE).href);
const origin='http://127.0.0.1:'+(process.env.GUARDIANS_LOCAL_PORT||3199);
const browser=await chromium.launch({headless:true,executablePath:process.env.GUARDIANS_CHROME||undefined});
const checkFocus=async l=>{for(let i=0;i<60;i++){if(await l.evaluate(el=>el===document.activeElement))return;await new Promise(r=>setTimeout(r,50))}throw Error('Expected focused control')};
const tabTo=async (page,l)=>{for(let i=0;i<80;i++){if(await l.evaluate(el=>el===document.activeElement))return;await page.keyboard.press('Tab')}throw Error('Tab did not reach target')};
const wait=async(page,query)=>{await page.locator(query).waitFor({timeout:120000})};
const until=async check=>{for(let i=0;i<120;i++){if(check())return;await new Promise(r=>setTimeout(r,100))}throw Error("Synthetic command not observed")};
const saved=async(page)=>{await page.locator('.match-scorer[data-recording=false]').waitFor({timeout:120000});await page.locator('button.scorer-exit:enabled').waitFor({timeout:120000})};
const openPanel=async(page,key,title)=>{await page.keyboard.press(key);await page.getByRole('dialog').getByRole('heading',{name:title,exact:true}).waitFor({timeout:120000})};
const closePanel=async(page)=>{await page.keyboard.press('Escape');await page.locator('dialog[open]').waitFor({state:'hidden'})};
let external=0;
async function mockContext(options={}){
 const {doubles,...contextOptions}=options;
 const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block',...contextOptions});
 const page=await ctx.newPage();page.setDefaultTimeout(120000);page.setDefaultNavigationTimeout(180000);
 const calls=[];
 const round={...makeRound(['a','b']),game:101,...(options.doubles?{doubles:true}:{})};
 const match=matches(round)[0],names={a:'Blue Sample',b:'Orange Sample'};
 const lineups=options.doubles?{a:['First Alpha','Second Alpha'],b:['First Beta','Second Beta']}:null;
 let joined=false;
 let current=null;
 let results={};
 const data=()=>({name:'Keyboard test',index:0,roundId:'keyboard-test',revision:1,board:1,results,manual:{},claims:{},current,r:round,names,lineups});
 await ctx.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!==origin){external++;return route.abort()}
   if(url.pathname.startsWith('/api/')){
     if(url.pathname==='/api/board'){
       const body=req.postDataJSON();
       if(body[0]==='live')return route.fulfill({json:joined?data():null});
       if(body[0]==='events')return route.fulfill({json:[{id:'local-test',name:'Keyboard test',boards:[1,2,3],active:true}]});
       if(body[0]==='join'){joined=true;return route.fulfill({json:true})}
       if(body[0]==='open'){current={key:match.key,paused:false,token:'keyboard-fixture',version:0,game:newGame()};return route.fulfill({json:true})}
       if(body[0]==='record'){
         const command=body.at(-1);calls.push(command);
         if(command.type==='finish'){const stats=tally(current.game,round,match);results[match.key]={a:stats.legs[0],b:stats.legs[1],avgA:stats.averages[0],avgB:stats.averages[1]};current=null}
         else current={...current,version:current.version+1,game:applyCommand(current.game,command,round,match)};
         return route.fulfill({json:true});
       }
       if(body[0]==='leave'){joined=false;return route.fulfill({json:true})}
       return route.fulfill({json:false});
     }
     if(url.pathname==='/api/live-change')return route.fulfill({json:{version:'local',presenceVersion:'local'}});
     return route.fulfill({status:404,body:'blocked synthetic API'});
   }
   return route.continue();
 });
 return {ctx,page,calls,get state(){return current},get results(){return results}}
}
async function score(page,n){await page.keyboard.type(String(n));await page.keyboard.press('Enter');await saved(page)}
try{
 for(const doubles of (process.env.GUARDIANS_TEST_MODE==='practice'?[]:[false,true])){
  const t=await mockContext({doubles});const p=t.page;
  await p.goto(origin+'/board/local-test');await p.getByRole('button',{name:'Board 1',exact:true}).waitFor({timeout:120000});
  // Native password input retains normal character keys and Tab navigation.
  const secret=p.locator('input[name=password]');await tabTo(p,secret);await p.keyboard.type('fixture-only');
  await p.keyboard.press('Enter');await p.getByText('Select a match or wait for an admin assignment.').waitFor({timeout:120000});
  const choose=p.getByRole('button',{name:/Blue Sample vs Orange Sample|Orange Sample vs Blue Sample/}).first();
  await tabTo(p,choose);await p.keyboard.press('Enter');await p.locator('.match-scorer').waitFor({timeout:120000});
  if(doubles){
    const dialog=p.getByRole('dialog');await dialog.getByRole('heading',{name:'Choose throwing order'}).waitFor();
    await checkFocus(dialog.locator('button[aria-pressed=true]').first());
    await p.keyboard.press('ArrowRight');assert.equal(await dialog.getByRole('button',{name:'Second Alpha',exact:true}).evaluate(el=>el===document.activeElement),true);
    await p.keyboard.press('Enter');
    assert.equal(await dialog.getByRole('button',{name:'Second Alpha | First',exact:true}).getAttribute('aria-pressed'),'true');
    await tabTo(p,dialog.getByRole('button',{name:'Confirm order'}));await p.keyboard.press('Enter');
    await p.locator('dialog[open]').waitFor({state:'hidden'});assert.equal(t.state.game.order[0],1);
  }
  // Open/close native dialogs without triggering any scoring actions.
  const before=t.calls.length;await openPanel(p,'m','Match options');await checkFocus(p.getByRole('button',{name:'Resume',exact:true}));await p.keyboard.press('ArrowUp');assert.notEqual(await p.getByRole('button',{name:'Resume',exact:true}).evaluate(el=>el===document.activeElement),true);await closePanel(p);assert.equal(t.calls.length,before);
  await openPanel(p,'?','Keyboard controls');await closePanel(p);
  await openPanel(p,'s','Match and leg stats');await closePanel(p);
  const legStarter=p.locator('[data-leg-starter=true]');await legStarter.waitFor();const legStarterSide=await legStarter.evaluate(el=>Array.from(el.parentElement.children).indexOf(el));await score(p,61);await until(()=>t.state.game.visits[0]===61);assert.equal(await legStarter.evaluate(el=>Array.from(el.parentElement.children).indexOf(el)),legStarterSide);
  // Focus a history visit by keyboard, correct, and leave score focus intact.
  const visit=p.getByRole('button',{name:/Edit .* visit 1/}).first();await tabTo(p,visit);await p.keyboard.press('Enter');await score(p,60);assert.equal(t.state.game.visits[0],60);
  await p.keyboard.press('u');await saved(p);assert.equal(t.state.game.visits.length,0);
  await score(p,61);await until(()=>t.state.game.visits[0]===61);await saved(p);await p.keyboard.press('b');await until(()=>t.state.game.visits[1]===0).catch(e=>{console.log(JSON.stringify({calls:t.calls,game:t.state.game}));throw e});await saved(p);assert.equal(t.state.game.visits[1],0);
  await openPanel(p,'w','Checkout');assert.equal(await p.locator('dialog[open] .dart:enabled').first().evaluate(el=>el===document.activeElement),true);
  await p.keyboard.press('1');await p.getByRole('button',{name:'Save result',exact:true}).waitFor({timeout:120000});
  await checkFocus(p.getByRole('button',{name:'Save result',exact:true}));await p.keyboard.press('Enter');
  await p.locator('.match-scorer[data-review]').waitFor({timeout:120000});assert.equal(Object.keys(t.results).length,1);await p.locator('dialog[open]').waitFor({state:'hidden'});await p.locator('.scorer-exit:enabled').waitFor();const original=p.viewportSize();for(const size of [{width:390,height:844},{width:768,height:1024},original]){await p.setViewportSize(size);const g=await p.locator('.checkout-visit-value').evaluate(el=>{const a=el.querySelector('.checkout-score').getBoundingClientRect(),b=el.querySelector('.visit-checkout').getBoundingClientRect();return {delta:Math.abs((a.top+a.bottom-b.top-b.bottom)/2),color:getComputedStyle(el.querySelector('.visit-checkout')).color}});assert.ok(g.delta<=1,JSON.stringify({size,g}));assert.equal(g.color,'rgb(255, 122, 26)')}await p.setViewportSize(original);
  await openPanel(p,'s','Match and leg stats');await closePanel(p);
  await tabTo(p,p.getByRole('button',{name:'Exit',exact:true}));await p.keyboard.press('Enter');
  await t.ctx.close();console.log('PASS '+(doubles?'doubles':'singles')+' keyboard join, fixture selection, dialogs, editing, undo, bust, checkout, review, exit');
 }
 const t=await mockContext();const p=t.page;await p.goto(origin+'/practice');await p.getByRole('button',{name:'Keyboard controls',exact:true}).waitFor();
 await openPanel(p,'t','Choose target');await checkFocus(p.getByRole('button',{name:'171',exact:true}));await p.keyboard.press('ArrowRight');await checkFocus(p.getByRole('button',{name:'182',exact:true}));await p.keyboard.press('Enter');await p.locator('dialog[open]').waitFor({state:'hidden'});assert.equal(await p.locator('.target-value b').textContent(),'182');
 await p.keyboard.type('60');await p.keyboard.press('Enter');await p.getByRole('button',{name:'Visit 1',exact:true}).locator('.visit-score').waitFor();assert.equal(await p.getByRole('button',{name:'Visit 1',exact:true}).locator('.visit-score').textContent(),'60');await p.keyboard.press('u');
 assert.equal(await p.getByRole('button',{name:'Fresh',exact:true}).count(),1);assert.equal(await p.getByRole('button',{name:'Bust',exact:true}).count(),0);await p.keyboard.type('45');await p.keyboard.press('Enter');await p.keyboard.press('f');assert.equal(await p.getByRole('button',{name:'Visit 1',exact:true}).isDisabled(),true);await openPanel(p,'g','Practice setup');const code=p.getByRole('textbox',{name:'Room code'});await tabTo(p,code);await p.keyboard.type('2468');assert.equal(await code.inputValue(),'2468');await closePanel(p);
 await openPanel(p,'s','Session stats');await closePanel(p);await openPanel(p,'?','Keyboard controls');await closePanel(p);
 await t.ctx.close();
 const narrow=await mockContext({viewport:{width:390,height:844},hasTouch:true});await narrow.page.goto(origin+'/practice');assert.equal(await narrow.page.getByRole('button',{name:'Keyboard controls',exact:true}).count(),0);await narrow.page.getByRole('button',{name:'6',exact:true}).click();await narrow.page.getByRole('button',{name:'0',exact:true}).click();await narrow.page.getByRole('button',{name:/Enter/}).click();assert.equal(await narrow.page.getByRole('button',{name:'Visit 1',exact:true}).locator('.visit-score').textContent(),'60');assert.equal(await narrow.page.getByRole('button',{name:'Fresh',exact:true}).count(),1);assert.equal(await narrow.page.getByRole('button',{name:'Bust',exact:true}).count(),0);await narrow.page.getByRole('button',{name:'Fresh',exact:true}).click();assert.equal(await narrow.page.getByRole('button',{name:'Visit 1',exact:true}).isDisabled(),true);await narrow.ctx.close();
 assert.equal(external,0,'No non-local browser requests');
 console.log('PASS Niners keyboard target, scoring, undo, editable room code, stats, help and unchanged touch keypad. Zero external requests.');
}finally{await browser.close()}
