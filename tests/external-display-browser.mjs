// Local synthetic browser rehearsal. All API traffic is intercepted; no real event or Firebase credential.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {makeRound,matches} from '../lib/fixtures.ts';
import {newGame,applyCommand,tally} from '../lib/scoring.ts';
const module=process.env.GUARDIANS_PLAYWRIGHT_MODULE;
if(!module)throw Error('Set GUARDIANS_PLAYWRIGHT_MODULE to a local playwright-core/index.mjs');
const {chromium}=await import(pathToFileURL(module).href);
const origin='http://127.0.0.1:3198';
const browser=await chromium.launch({headless:true,executablePath:process.env.GUARDIANS_CHROME||undefined});
const wait=async(locator,text)=>{await locator.getByText(text,{exact:true}).waitFor({timeout:15000})};
let passes=0;
try{
  for(const mode of ['singles','doubles','practice']){
    const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
    const source=await ctx.newPage();
    const errors=[];let popup;let displayApi=0;let external=0;
    const hook=p=>p.on('pageerror',e=>errors.push(e.message));
    hook(source);source.on('popup',p=>{popup=p;hook(p)});
    const round={...makeRound(['a','b']),game:101,...(mode==='doubles'?{doubles:true}:{})};
    const match=matches(round)[0];
    let current={key:match.key,paused:false,token:'fixture-only',version:0,game:{...newGame(),...(mode==='doubles'?{order:[0,0]}:{})}};
    let results={};
    const names={a:mode==='doubles'?'Blue Guardians':'Sample De Vos',b:mode==='doubles'?'Orange Guardians':'Sample Opponent'};
    const lineups=mode==='doubles'?{a:['First Alpha','Second Alpha'],b:['First Beta','Second Beta']}:null;
    const data=()=>({name:'Synthetic rehearsal',index:0,roundId:'local-round',revision:1,board:1,results,manual:{},claims:{},current,r:round,names,lineups});
    await ctx.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin!==origin){external++;return route.abort()}
      if(url.pathname.startsWith('/api/')){
        let isDisplay=false;try{isDisplay=req.frame().page()!==source}catch{}
        if(isDisplay){displayApi++;return route.abort()}
        if(url.pathname==='/api/board'){
          const body=req.postDataJSON();
          if(body[0]==='live')return route.fulfill({json:data()});
          if(body[0]==='record'){
            const command=body.at(-1);
            if(command.type==='finish'){
              const stats=tally(current.game,round,match);results[match.key]={a:stats.legs[0],b:stats.legs[1],avgA:stats.averages[0],avgB:stats.averages[1]};current=null;
            }else current={...current,version:current.version+1,game:applyCommand(current.game,command,round,match)};
            return route.fulfill({json:true});
          }
          return route.fulfill({json:false});
        }
        if(url.pathname==='/api/live-change')return route.fulfill({json:{version:'local',presenceVersion:'local'}});
        return route.fulfill({status:404,body:'blocked synthetic test API'});
      }
      return route.continue();
    });
    await source.goto(origin+(mode==='practice'?'/practice':'/board/local-test'));
    const open=source.getByRole('button',{name:'Open external score display'});
    await open.waitFor({timeout:20000});
    const opened=source.waitForEvent('popup');await open.click();const display=await opened;
    await display.waitForLoadState('domcontentloaded');
    await display.locator('.external-number').first().waitFor({timeout:20000});
    assert.equal(new URL(display.url()).pathname,'/score-display');
    assert.equal(await display.locator('input, [contenteditable=true], .pad').count(),0);
    if(mode==='practice'){
      assert.equal(await display.locator('.external-number').innerText(),'171');
      await source.keyboard.type('60');await source.keyboard.press('Enter');
      await wait(display.locator('.external-practice-hero'),'111');
      await source.keyboard.press('u');await wait(display.locator('.external-practice-hero'),'171');
      await display.reload();await display.locator('.external-number').waitFor();assert.equal(await display.locator('.external-number').innerText(),'171');
      await display.close();const reopened=source.waitForEvent('popup');await open.click();const again=await reopened;await again.locator('.external-number').waitFor();await again.close();
      console.log('PASS Niners mirror, score, undo, reload, close/reopen');
    }else{
      const numbers=display.locator('.external-number');
      assert.deepEqual(await numbers.allTextContents(),['101','101']);
      await source.keyboard.type('61');await source.keyboard.press('Enter');await wait(display.locator('.external-card').first(),'40');await wait(display.locator('.external-status'),'Live');
      await source.keyboard.type('0');await source.keyboard.press('Enter');await wait(display.locator('.external-status'),'Live');await source.locator('.match-scorer[data-recording=false]').waitFor();
      if(mode==='doubles')await wait(display.locator('.external-identity').first(),'Second Alpha');
      await source.keyboard.type('40');await source.keyboard.press('Enter');await source.getByRole('button',{name:'1 dart',exact:true}).click();
      await wait(display.locator('.external-indicator').first(),'Winner');
      assert.equal(await numbers.first().innerText(),'0');
      await source.getByRole('button',{name:'Save result',exact:true}).click();
      await wait(display.locator('.external-status'),'Final');
      for(const [width,height] of [[1280,720],[1920,1080],[1024,768],[2560,1440]]){
        await display.setViewportSize({width,height});
        const geometry=await display.locator('.external-card').evaluateAll(cards=>cards.map(c=>{
          const box=c.getBoundingClientRect(),num=c.querySelector('.external-number').getBoundingClientRect(),name=c.querySelector('.external-identity').getBoundingClientRect(),indicator=c.querySelector('.external-indicator').getBoundingClientRect();
          return {fits:num.left>=box.left-1&&num.right<=box.right+1&&name.bottom<=num.top+4&&num.bottom<=indicator.top+4&&box.bottom<=innerHeight+2,numberHeight:num.height,cardWidth:box.width};
        }));
        assert.ok(geometry.every(v=>v.fits),JSON.stringify({mode,width,height,geometry}));
      }
      await source.close();await wait(display.locator('.external-status'),'Scorer closed');
      console.log('PASS '+mode+' mirror, checkout, completed review, four monitor layouts and source close');
    }
    assert.equal(displayApi,0,'External display must not request database APIs');
    assert.equal(external,0,'No requests outside local test origin');
    assert.deepEqual(errors,[],'Uncaught browser errors');
    await ctx.close();passes++;
  }
  console.log('PASS '+passes+' browser flows; zero external-display API requests and zero non-local requests');
}finally{await browser.close()}
