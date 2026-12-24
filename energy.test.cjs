const assert = require('node:assert/strict');
const test = require('node:test');
const E = require('./public/energy.js');
const {day,model,verify}=E;
const journal = (points,mode='meter',monthly=100) => verify({version:1,monthly,mode,
  readings:points.map(([date,value,annual=false])=>({date,value,annual})),bills:[]});
const close = (x,y) => assert.ok(Math.abs(x-y)<0.00001,`${x} ≠ ${y}`);

test('Szökőhónap, azonos napi súlyok, mért határok',()=>{
  const p=model(journal([['2024-01-31',100],['2024-02-29',158]]));
  const feb=p.monthly('2024-02');
  assert.equal(feb.days,29);
  assert.equal(feb.exact,true);
  assert.equal(feb.full,true);
  close(feb.amount,58);close(feb.avg,2);
  assert.equal(p.monthly('2024-03'),null);
});
test('Napi felosztás nem veszít energiát, nyári időszámításkor sem',()=>{
  const p=model(journal([['2025-03-26',100],['2025-04-04',145]]));
  const mar=p.monthly('2025-03'),apr=p.monthly('2025-04');
  close(mar.amount,25);close(apr.amount,20);
  assert(!mar.exact&&!apr.exact);
  const updated=model(journal([['2025-03-26',100],['2025-04-04',145],['2025-03-31',135]]));
  close(updated.monthly('2025-03').amount,35);
  close(updated.monthly('2025-04').amount,10);
  close(updated.monthly('2025-04').avg,2.5);
});
test('Számlaidőszak mindkét napja beleszámít, a szolgáltató becslése nem mérési pont',()=>{
  const b={start:'2025-04-12',end:'2025-05-11',open:205,close:305};
  const p=model(journal([['2025-04-11',200],['2025-05-11',290]]));
  const bill=p.bill(b);
  assert.equal(bill.measured.days,30);assert(bill.measured.exact);
  close(bill.difference,-10);close(bill.closingDiff,-15);
  assert.equal(p.bill({...b,end:'2025-05-12'}).difference,null);
  assert.equal(p.monthly('2025-03'),null);
});
test('Éves terv és a tört hónapok felosztása',()=>{
  const p=model(journal([['2025-04-17',500,true],['2025-10-12',980]]));
  const a=p.annual(day('2025-10-25'));
  assert.equal(a.seen,day('2025-10-12'));
  close(a.balance,720);close(a.chunks.reduce((s,c)=>s+c.allowance,0),720);
  close(a.reserve,1200*(a.seen-a.start)/365-480);
  assert.equal(a.chunks[0].start,day('2025-10-13'));
  assert.equal(a.chunks.at(-1).end,day('2026-04-17'));
  assert.equal(p.forecast(day('2025-10-25')).days,30);
});
test('Túllépésnél nem ad negatív napi mennyiséget',()=>{
  const a=model(journal([['2025-05-17',200,true],['2026-02-21',1800]])).annual(day('2026-02-21'));
  assert.equal(a.balance,-400);assert.equal(a.rate,0);assert(a.reserve<0);
});
test('Évforduló utáni, még nem leolvasott időszakra nincs fiktív fogyasztás',()=>{
  const a=model(journal([['2024-02-29',500,true],['2024-09-11',510]])).annual(day('2025-03-05'));
  assert.equal(a.start,day('2025-02-28'));assert(!a.complete);assert.equal(a.balance,null);
});
test('Az éves leolvasás átállítja a tervezett dátumot, előzményvesztés nélkül',()=>{
  const p=model(journal([['2024-01-13',1,true],['2025-01-17',200,true],['2025-01-19',202]]));
  assert.equal(p.annual(day('2025-01-15')).end,day('2025-01-17'));
  assert.equal(p.annual(day('2025-01-17')).amount,0);
  assert.equal(p.annual(day('2025-01-19')).amount,2);
  assert.equal(p.list.length,3);
});
test('Naptári évváltás január 1-jén, előző december végi nyitóállással',()=>{
  const p=model(journal([['2024-12-31',400],['2025-01-01',405],['2025-01-31',461]],'calendar'));
  assert.equal(p.annual(day('2025-01-01')).amount,5);
  assert.equal(p.monthly('2025-01').amount,61);
  assert.equal(p.annual(day('2025-01-31')).balance,1139);
});
test('Nincs kitalált éves egyenleg hiányzó nyitóállásból',()=>{
  const a=model(journal([['2025-01-05',400],['2025-02-01',460]],'calendar')).annual(day('2025-02-10'));
  assert(!a.complete);assert.equal(a.balance,null);assert.equal(a.amount,60);
});
test('Érvénytelen, csökkenő vagy ismételt állások kiszűrése',()=>{
  assert.throws(()=>journal([['2025-02-29',100]]));
  assert.throws(()=>journal([['2025-01-01',200],['2025-01-02',150]]));
  assert.throws(()=>journal([['2025-01-01',200],['2025-01-01',250]]));
  assert.throws(()=>journal([['2025-01-01',-1]]));
  assert.doesNotThrow(()=>journal([['2025-01-01',64.8],['2025-01-02',64.8]]));
});
