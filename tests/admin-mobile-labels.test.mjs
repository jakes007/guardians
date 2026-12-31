import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('mobile admin abbreviations preserve full accessible names and the original actions',()=>{
  const setup=readFileSync('app/admin/control.tsx','utf8'),controlCss=readFileSync('app/admin/control.css','utf8');
  const players=readFileSync('app/admin/players/players-directory.tsx','utf8'),playerCss=readFileSync('app/admin/players/players.css','utf8');
  assert.ok(setup.includes('className="format-label-wide">Round robin + knockout'));
  assert.ok(setup.includes('className="format-label-mobile">Round robin + K/O'));
  assert.ok(setup.includes("aria-label={f==='Both'?'Round robin + knockout':f}"));
  assert.ok(players.includes("player.linked?'Unlink':'Reset'")&&players.includes("player.linked?'Unlink':'Reset access'"));
  assert.ok(players.includes("await unlinkPlayer(confirm.player.id,confirm.player.email)"));
  assert.match(controlCss,/format-label-mobile\{display:none\}/);
  assert.doesNotMatch(playerCss,/access-reset-(wide|mobile)/);
});
test('finance actions retain both labels with phone-only equal-sized nowrap styling',()=>{
  const css=readFileSync('app/admin/control.css','utf8'),setup=readFileSync('app/admin/control.tsx','utf8');
  assert.ok(setup.includes('<span>Record payment</span>'));
  assert.ok(setup.includes('<span>Add expense</span>'));
  assert.ok(css.includes('#finance .pair button{font-size:clamp(12px,3.6vw,14.5px)'));
  assert.ok(css.includes('#finance .pair button>span{white-space:nowrap;overflow-wrap:normal}'));
});

test('finance transaction heading includes a semantic date and a vertical divider above the other details',()=>{
  const ledger=readFileSync('app/admin/finance/transaction-row.tsx','utf8'),css=readFileSync('app/admin/finance/transaction-row.css','utf8');
  assert.ok(ledger.includes('className="book-row-heading"'));
  assert.ok(ledger.includes('<time dateTime={r.day} className="book-row-date numeric-data">'));
  assert.ok(ledger.indexOf('className="book-row-heading"')<ledger.indexOf('className="book-row-details"'));
  assert.ok(ledger.indexOf('className="book-row-date numeric-data"')<ledger.indexOf('className="book-row-name"'));
  assert.ok(css.includes('.book-row-name{border-inline-start:1px solid var(--line)'));
  assert.ok(css.includes('text-overflow:ellipsis'));assert.ok(css.includes('align-items:center;gap:8px;min-width:0;text-align:left;line-height:1.3em'));assert.ok(css.includes('align-self:center;line-height:inherit'));
  assert.ok(css.includes('.book-row-details{grid-area:2 / 2 / 3 / 3'));
  assert.ok(css.includes('.book-row>svg:first-child{grid-area:1 / 1 / 2 / 2'));
  assert.ok(css.includes('.book-row>svg:last-child{grid-area:2 / 4 / 3 / 5'));
  assert.ok(css.includes('.book-row>b{grid-area:2 / 3 / 3 / 4'));
});

test('More uses an orange icon and white label while the open navigation state remains blue',()=>{
  const dashboard=readFileSync('app/admin/dashboard.tsx','utf8'),css=readFileSync('app/admin/dashboard.css','utf8');
  assert.ok(dashboard.includes("className={panel==='More'?'dock-more selected':'dock-more'}"));
  assert.ok(dashboard.includes("aria-expanded={panel==='More'}"));
  assert.ok(dashboard.includes('aria-controls="admin-panel-dialog"'));
  assert.ok(css.includes('.dock>.dock-more{color:var(--white)}'));
  assert.ok(css.includes('.dock>.dock-more>svg{color:var(--orange)}'));
});

test('doubles and team fixture format shares the dashboard mobile abbreviation',()=>{
  const editor=readFileSync('app/admin/fixtures/team-draft-editor.tsx','utf8'),css=readFileSync('app/admin/control.css','utf8');
  assert.ok(editor.includes('className="format-label-wide">Round robin + knockout'));
  assert.ok(editor.includes('className="format-label-mobile">Round robin + K/O'));
  assert.ok(editor.includes("aria-label={f==='Both'?'Round robin + knockout':f}"));
  assert.ok(css.includes(':is(.setup .formats,.team-draft-format) .format-label-mobile{display:none}'));
  assert.ok(css.includes('@media(max-width:650px){'));
  assert.ok(css.includes(':is(.setup .formats,.team-draft-format) .format-label-wide{display:none}'));
  assert.ok(css.includes(':is(.setup .formats,.team-draft-format) .format-label-mobile{display:block;white-space:nowrap;overflow-wrap:normal'));
});

test('finance overview opens the ledger, shares transaction details and keeps chart controls local',()=>{
 const ledger=readFileSync('app/admin/finance/ledger.tsx','utf8'),overview=readFileSync('app/admin/finance/overview.tsx','utf8'),row=readFileSync('app/admin/finance/transaction-row.tsx','utf8'),dashboard=readFileSync('app/admin/dashboard.tsx','utf8');
 assert.ok(ledger.includes('<TransactionRow key={r.id} row={r} bank={bank} wine={wine} onInspect={inspect}/>'));
 assert.ok(overview.includes('className="finance-activity"')&&overview.includes('inspect(row)'));
 assert.ok(overview.includes('<TransactionDetails row={detail}/>'));assert.ok(ledger.includes('<TransactionDetails row={detail} onMember={showStatement}/>'));
 assert.ok(row.includes('type="button" className="book-row"'));
 assert.ok(overview.includes('aria-pressed={i===selected}')&&overview.includes('finance-chart-detail'));
 assert.ok(overview.includes("href={'/admin/finance/'+section+'?month='+(period||'all')}")&&overview.includes('href={bank}'));
 assert.ok(overview.includes('Show balance')&&overview.includes('Hide balance'));
 assert.ok(dashboard.includes("page==='Finance'?'/admin?dashboard=finance'"));
 assert.ok(dashboard.includes("const financeDock=financeProfile||overviewMode==='finance'"));assert.ok(dashboard.includes("<>{nav('Overview')}{nav(financeDock?'Finance':'Fixtures')}</>}"));assert.ok(dashboard.includes("nav(financeDock?'Notifications':'Live boards')"));
 assert.ok(dashboard.includes("!['Overview','Finance','Notifications'].includes(page)"));
});
test('finance navigation visibility follows verified account profile, not overview query, on every admin shell',()=>{
 const dashboard=readFileSync('app/admin/dashboard.tsx','utf8');
 assert.ok(dashboard.includes("financeProfile=profileMode==='finance'"));
 assert.ok(dashboard.includes("navigation.filter(page=>!['Fixtures','Live boards','Rankings'].includes(page))"));
 assert.ok(dashboard.includes('visibleNavigation.map(nav)'));assert.ok(dashboard.includes('visibleNavigation.filter(p=>p.toLowerCase()'));
 assert.ok(dashboard.includes("panel==='Search'&&!financeProfile"));assert.ok(dashboard.includes('!financeProfile&&newEvent'));
 for(const file of ['finance/[section]/page.tsx','fixtures/[id]/page.tsx','fixtures/(list)/page.tsx','notifications/page.tsx','players/(directory)/page.tsx','teams/page.tsx']){
   const page=readFileSync('app/admin/'+file,'utf8');assert.ok(page.includes('requireAdmin()'));assert.equal((page.match(/<Dashboard /g)||[]).length,(page.match(/<Dashboard profileMode=\{admin\.dashboardMode\}/g)||[]).length,file);
 }
 const root=readFileSync('app/admin/(overview)/page.tsx','utf8');assert.equal((root.match(/<Dashboard profileMode=\{user\.dashboardMode\}/g)||[]).length,2);assert.ok(root.includes('resolveAdminDashboard(user.dashboardMode,dashboard)'));
});
test('recent activity uses the selected period and the three server-selected entries on every screen',()=>{
 const overview=readFileSync('app/admin/finance/overview.tsx','utf8');
 assert.ok(overview.includes('bankLink(period)')&&overview.includes('rows.map(row=>'));
 assert.ok(overview.includes('View all')&&overview.includes('date(row.day)'));
});
test('Record payment retains shared ledger styling and opens the bank form from the overview',()=>{
 const ledger=readFileSync('app/admin/finance/ledger.tsx','utf8'),overview=readFileSync('app/admin/finance/overview.tsx','utf8'),css=readFileSync('app/admin/finance/finance.css','utf8');
 assert.ok(ledger.includes('className="bank-payment" onClick={()=>open(\'Payment\')}'));
 assert.ok(overview.includes('className="bank-payment" href="/admin/finance/bank?action=payment"'));
 assert.ok(overview.includes('className="bank-expense" href="/admin/finance/bank?action=expense"'));
 assert.match(css,/\.bank-payment\{background:#176348/);
});
test('Finance opens the overview while bank and member ledgers retain their actions',()=>{
 const control=readFileSync('app/admin/control.tsx','utf8'),ledger=readFileSync('app/admin/finance/ledger.tsx','utf8'),dashboard=readFileSync('app/admin/dashboard.tsx','utf8');
 for(const source of [control,ledger]){
   assert.ok(source.includes("['Member subs','Wine bill','Finance']"));
   assert.doesNotMatch(source,/bank-label-wide|bank-label-mobile/);
 }
 assert.ok(ledger.includes("aria-label={i===2?'Bank transactions':titles[i]}"));assert.ok(ledger.includes('className="finance-bank-short">Bank'));
 assert.ok(readFileSync('app/admin/finance/overview.tsx','utf8').includes('<h1>Finance</h1>'));
 assert.ok(ledger.indexOf('className="ledger-summary-region"')<ledger.indexOf('className="book-actions"'));
 assert.ok(ledger.indexOf('className="book-actions"')<ledger.indexOf('className="subs-activity-filter"'));
 assert.ok(ledger.includes('bankTotals={totals}'));
});

test('finance hero uses the plumed guardian and a separate balance visibility control',()=>{
 const overview=readFileSync('app/admin/finance/overview.tsx','utf8'),css=readFileSync('app/admin/finance/overview.css','utf8');
 assert.match(overview,/<div className="finance-knight-art" aria-hidden="true"><img src="\/guardians\/guardian-plumed-640.webp" alt="" className="finance-knight"\/>/);
 assert.ok(css.includes('.finance-balance-value'));
 assert.match(css,/\.finance-knight-art\{[^}]*top:-[0-9.]+cqi[^}]*bottom:0[^}]*overflow:hidden[^}]*pointer-events:none/);
 assert.match(css,/\.finance-balance-content\{position:relative;z-index:1/);
 assert.ok(overview.includes('onClick={()=>hide(!hidden)}'));
});

test('opening balance is retained in ledger history, not the routine action strip',()=>{
 const source=readFileSync('app/admin/finance/ledger.tsx','utf8');
 const actions=source.slice(source.indexOf('className="book-actions"'),source.indexOf('className="subs-activity-filter"'));
 assert.doesNotMatch(actions,/Opening balance/);
 assert.ok(actions.includes('Record payment')&&actions.includes('Add expense')&&actions.includes('Additional charge'));
 assert.ok(source.includes('editableLedgerDraft(detail)')&&source.includes('Edit {detail.kind.toLowerCase()}'));
 assert.match(readFileSync('app/admin/finance/member-balances.tsx','utf8'),/\["Opening",bankTotals\?\.\[0\]/);
});

test('finance-profile dock has Finance, Notifications, quick actions, month and Settings only; preview stays unchanged',()=>{
 const dashboard=readFileSync('app/admin/dashboard.tsx','utf8'),overview=readFileSync('app/admin/finance/overview.tsx','utf8'),picker=readFileSync('app/admin/finance/period-picker.tsx','utf8'),css=readFileSync('app/admin/finance/overview.css','utf8');
 assert.ok(dashboard.includes("left={financeProfile?<>{nav('Finance')}{nav('Notifications')}</>"));
 assert.ok(dashboard.includes('right={financeProfile||financeSection?<FinancePeriodPicker period={dockPeriod} current={currentMonth} dock isOverview={financeHome} hrefBase={financeSection?\'/admin/finance/\'+financeSection:undefined}/>'));
 assert.ok(dashboard.includes("more={financeProfile?nav('Settings'):"));
 assert.ok(dashboard.includes("panel==='More'&&!financeProfile"));
 assert.ok(dashboard.includes('{!financeProfile&&<button className="finder"'));
 assert.ok(overview.includes('{!financeProfile&&<FinancePeriodPicker period={period} current={current}/>}'))
 assert.ok(overview.includes('className="home-link finance-profile-home" href="/home"'));
 assert.ok(overview.includes('<SignOutForm iconOnly/>'));
 assert.ok(css.includes('.guardian-admin.command.finance-profile header .home-link{margin-left:auto;flex:none}'));
 assert.ok(picker.includes("shortMonth(period)")&&picker.includes("period.slice(2,4)"));
 for(const original of ['Previous year','Next year','All dates','This month','Finance month'])assert.ok(picker.includes(original));
 assert.ok(picker.includes("hrefBase?hrefBase+'?month=':'/admin?dashboard=finance&month='"));
 assert.doesNotMatch(picker,/readDashboard|accountsData|financeDashboardData|firestore/);
});
test('finance and notifications keep the compact desktop dock without a sidebar',()=>{
 const dashboard=readFileSync('app/admin/dashboard.tsx','utf8'),dock=readFileSync('app/admin/quick-dock.tsx','utf8'),css=readFileSync('app/admin/quick-dock.css','utf8'),overviewCss=readFileSync('app/admin/finance/overview.css','utf8');
 assert.ok(dashboard.includes('const floatingOnly=financeProfile||!!financeSection||notifications;'));
 assert.ok(dashboard.includes('{!floatingOnly&&<aside'));
 assert.ok(dashboard.includes('desktopDock={floatingOnly}'));
 assert.doesNotMatch(dashboard, /<header className="subs-header">[^\n]*FinancePeriodPicker/);
 assert.ok(dock.includes('data-desktop={desktopDock||undefined}'));
 assert.ok(dock.includes('!desktopDock&&media.matches'));
 assert.ok(css.includes('.dock.quick-dock:not([data-desktop]){display:none}'));
 assert.ok(css.includes('width:min(80vw,640px)'));
 assert.ok(css.includes('width:54px;height:54px'));
 assert.ok(overviewCss.includes('padding:0 0 148px'));
 assert.ok(overviewCss.includes('header:is(.line,.finance-profile-header){justify-content:flex-start;gap:8px}'));
});