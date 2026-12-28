// Local synthetic browser rehearsal. All API traffic is intercepted; no real event or Firebase credential.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {makeRound,matches} from '../lib/fixtures.ts';
import {newGame,applyCommand,tally} from '../lib/scoring.ts';
const module=process.env.GUARDIANS_PLAYWRIGHT_MODULE;
if(!module)throw Error('Set GUARDIANS_PLAYWRIGHT_MODULE to a local playwright-core/index.mjs');
const {chromium}=await import(pathToFileURL(module).href);
const origin=process.env.GUARDIANS_TEST_ORIGIN||'http://127.0.0.1:3198';
const browser=await chromium.launch({headless:true,executablePath:process.env.GUARDIANS_CHROME||undefined});
const wait=async(locator,text)=>{await locator.getByText(text,{exact:true}).waitFor({timeout:15000})};
let passes=0;
try{
  for(const mode of ['singles','doubles','practice','tons']){
    const ctx=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
    const source=await ctx.newPage(); source.setDefaultNavigationTimeout(180000);source.setDefaultTimeout(120000);
    const errors=[];let popup;let displayApi=0;let external=0;
    const hook=p=>p.on('pageerror',e=>errors.push(e.message));
    hook(source);source.on('popup',p=>{popup=p;hook(p)});
    const round={...makeRound(['a','b']),game:mode==='tons'?501:101,...(mode==='tons'?{legs:2}:{}),...(mode==='doubles'?{doubles:true}:{})};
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
    await open.waitFor({timeout:60000});
    const opened=source.waitForEvent('popup');await open.click();const display=await opened;display.setDefaultTimeout(120000);
    await display.waitForLoadState('domcontentloaded');
    await display.locator('.external-number').first().waitFor({timeout:60000});
    assert.equal(new URL(display.url()).pathname,'/score-display');
    assert.equal(await display.locator('input, [contenteditable=true], .pad').count(),0);
    async function marker(expected,cardIndex){
      const src=source.locator('[data-leg-starter=true] .leg-starter-dot'),dots=display.locator('[data-leg-starter=true] .leg-starter-dot i');
      assert.equal(await src.count(),1);assert.equal(await dots.count(),4);
      const c=await src.evaluate(el=>({color:getComputedStyle(el).borderColor,mask:getComputedStyle(el).maskImage,outer:getComputedStyle(el.parentElement).borderRadius,inner:getComputedStyle(el).borderRadius,inset:getComputedStyle(el).top,index:Array.from(el.parentElement.parentElement.children).indexOf(el.parentElement)}));
      assert.equal(c.color,expected);assert.equal(c.mask.split('linear-gradient').length,5);assert.equal(parseFloat(c.outer)-parseFloat(c.inner),parseFloat(c.inset));assert.equal(c.index,cardIndex);
      assert.ok((await dots.evaluateAll(els=>els.map(el=>({color:getComputedStyle(el).backgroundColor,index:Array.from(el.parentElement.parentElement.parentElement.children).indexOf(el.parentElement.parentElement)})))).every(d=>d.color===expected&&d.index===cardIndex));
    }
    async function openStats(which='Leg 1'){
      const icon=display.getByRole('button',{name:'Match and leg stats',exact:true});await icon.click();
      const modal=display.getByRole('dialog',{name:'Match and leg stats'});await modal.waitFor();
      await modal.getByRole('button',{name:new RegExp(which)}).click();
      return modal;
    }
    if(mode==='practice'){
      assert.equal(await display.locator('.external-number').innerText(),'171');assert.equal(await display.getByRole('button',{name:'Match and leg stats',exact:true}).count(),0);
      await source.keyboard.type('60');await source.keyboard.press('Enter');
      await wait(display.locator('.external-practice-hero'),'111');
      await source.keyboard.press('u');await wait(display.locator('.external-practice-hero'),'171');
      await display.reload();await display.locator('.external-number').waitFor();assert.equal(await display.locator('.external-number').innerText(),'171');
      await display.close();const reopened=source.waitForEvent('popup');await open.click();const again=await reopened;await again.locator('.external-number').waitFor();await again.close();
      console.log('PASS Niners mirror, score, undo, reload, close/reopen');
    }else if(mode==='tons'){
      const a=display.locator('.external-card').first(),b=display.locator('.external-card').last();
      const count=card=>card.locator('.external-metrics>div').last();
      async function visit(value){
        const expected=current.game.visits.length+1;
        await source.keyboard.type(String(value));await source.keyboard.press('Enter');
        if(value===40){await source.getByRole('button',{name:'1 dart',exact:true}).click();await display.getByText('Leg winner',{exact:true}).waitFor();}
        else await source.locator('.match-scorer[data-recording=false]').waitFor();await source.locator('.scorer-exit:enabled').waitFor();
        // Confirm authoritative mock has acknowledged this visit before the next input.
        for(let i=0;i<100&&current.game.visits.length<expected;i++)await new Promise(resolve=>setTimeout(resolve,50));
        assert.equal(current.game.visits.length,expected);
        await source.locator('.match-scorer[data-recording=false]').waitFor();await source.locator('.scorer-exit:enabled').waitFor();
        await source.getByRole('button',{name:/Edit .* visit/}).last().waitFor({timeout:15000});
      }
      await marker('rgb(9, 10, 16)',0);await visit(180);await wait(count(a),'1');await marker('rgb(255, 122, 26)',0);await visit(100);await wait(count(b),'1');
      await visit(140);await wait(count(a),'2');await visit(99);await visit(141);await wait(count(a),'3');await visit(0);await visit(40);
      await source.getByRole('button',{name:'Next leg',exact:true}).click();
      await wait(a.locator('.external-number'),'501');await wait(count(a),'3');await wait(count(b),'1');await marker('rgb(9, 10, 16)',1);const earlier=await openStats('Leg 1');await earlier.getByText('Visit history',{exact:true}).waitFor();await earlier.getByRole('button',{name:'Match',exact:true}).click();await earlier.getByText('Match average',{exact:true}).waitFor();await display.keyboard.press('Escape');await earlier.waitFor({state:'hidden'});
      await visit(180);await wait(count(b),'2');
      await source.keyboard.press('Control+z');await wait(count(b),'1');
      await display.reload();await wait(count(a),'3');await wait(count(b),'1');
      console.log('PASS cumulative Total tons through next leg, undo and popup reload');
    }else{
      const numbers=display.locator('.external-number');
      assert.deepEqual(await numbers.allTextContents(),['101','101']);
      assert.equal(await display.locator('.external-header img').count(),0);
      assert.equal(await display.locator('.external-header .external-legs').count(),1);
      assert.equal(await display.locator('.external-legs').textContent(),'00');
      assert.equal(await display.locator('.external-format').innerText(),'First to 1');
      assert.equal(await display.locator('.external-status [role=status]').evaluate(el=>getComputedStyle(el).color),'rgb(255, 57, 77)');
      assert.equal(await display.getByText('Checkout',{exact:true}).count(),0);
      assert.equal(await display.getByText('Total tons',{exact:true}).count(),2);
      assert.equal(await display.locator('.external-average b').first().evaluate(el=>getComputedStyle(el).color),'rgb(255, 122, 26)');assert.equal(await display.locator('.external-average b').first().evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');await marker('rgb(9, 10, 16)',0);
      assert.equal(await display.locator('.external-card[data-state=throw] .external-identity').evaluate(el=>getComputedStyle(el).textShadow!=='none'),true);
      for(const width of [640,1024,1280,1920,2560]){
        await display.setViewportSize({width,height:768});
        const centers=await display.locator('.external-header').evaluate(header=>['.external-heading','.external-legs','.external-status [role=status]','.external-status button'].map(sel=>{const r=header.querySelector(sel).getBoundingClientRect();return (r.top+r.bottom)/2}));
        assert.ok(Math.max(...centers)-Math.min(...centers)<3,JSON.stringify({width,centers}));
      }
      await display.setViewportSize({width:1280,height:800});
      await source.keyboard.type('61');await source.keyboard.press('Enter');await wait(display.locator('.external-card').first(),'40');await wait(display.locator('.external-status'),'Live');
      await source.locator('.scorer-exit:enabled').waitFor();await marker('rgb(255, 122, 26)',0);const stats=await openStats();await stats.getByText('Visit history',{exact:true}).waitFor();if(mode==='doubles')await stats.getByText('Individual statistics',{exact:true}).waitFor();await stats.getByRole('button',{name:'Match',exact:true}).click();await stats.getByText('Match average',{exact:true}).waitFor();await display.keyboard.press('Escape');await stats.waitFor({state:'hidden'});const again=await openStats();await display.mouse.click(1,1);await again.waitFor({state:'hidden'});await source.keyboard.type('0');await source.keyboard.press('Enter');await wait(display.locator('.external-status'),'Live');await source.locator('.match-scorer[data-recording=false]').waitFor();await source.locator('.scorer-exit:enabled').waitFor();
      await marker('rgb(9, 10, 16)',0);if(mode==='doubles')await wait(display.locator('.external-identity').first(),'Second Alpha');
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
