import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';

test('all date pickers use the app calendar and preserve local ledger dates',()=>{
  const files=readdirSync('app',{recursive:true,withFileTypes:true}).filter(f=>f.isFile()&&/\.[jt]sx$/.test(f.name));
  for(const file of files)assert.doesNotMatch(readFileSync(file.parentPath+'/'+file.name,'utf8'),/type\s*=\s*["'](?:date|datetime-local|month)["']/,'native date picker: '+file.name);
  const control=readFileSync('app/admin/control.tsx','utf8');
  const ledger=readFileSync('app/admin/finance/ledger.tsx','utf8');
  const calendar=readFileSync('app/admin/date-calendar.tsx','utf8');
  assert.match(control,/<DateCalendar value=\{date\}/);
  assert.match(ledger,/<DateCalendar value=\{draft.day\}/);
  assert.match(ledger,/setDateText\(day.split\('-'\).reverse\(\).join\('\/'\)\);patch\(\{day\}\)/);
  assert.match(calendar,/getUTCDay\(\)/);
  assert.match(calendar,/length:42/);
  assert.match(calendar,/aria-current=\{today===day/);
  assert.doesNotMatch(calendar,/fetch\(|firebase|\/actions/);
});