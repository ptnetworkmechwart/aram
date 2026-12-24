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

const sampleBill={start:'2025-03-01',end:'2025-03-31',open:500,close:600};
const sampleCycle=()=>({...journal([['2025-01-31',500,true],['2025-05-11',900]]),bills:[sampleBill]});
test('Az A1 díjsorok külön kerekítése és a megadott számlaösszeg elsőbbsége',()=>{
  assert.equal(E.installment(sampleBill),Math.round((439+339+2001+121)*1.27));
  assert.equal(E.installment({...sampleBill,totalFt:3333}),3333);
  assert.equal(E.installment({...sampleBill,totalFt:0}),0);
  assert.throws(()=>verify({...sampleCycle(),bills:[{...sampleBill,totalFt:-1}]}));
  assert.throws(()=>verify({...sampleCycle(),credits:[{start:'2025-01-31',totalFt:4.7}]}));
});
test('A vetítés a leolvasási évet követi, 11 részszámla és 12 alapdíj mellett',()=>{
  const state=sampleCycle();
  const s=model(state).settlement(day('2025-05-20'));
  close(s.avg,4);close(s.amount,1460);close(s.high,0);
  assert.equal(s.cost,Math.round(1460*35.293+153.035*12));
  assert.equal(s.credit,11*E.installment(sampleBill));
  assert(s.net<0);
  assert.deepEqual(model({...state,mode:'calendar',monthly:10}).settlement(day('2025-05-20')),s);
  const c={start:'2025-01-31',totalFt:s.cost+500};
  assert.equal(model(verify({...state,credits:[c]})).settlement(day('2025-05-20')).net,500);
  assert.equal(model({...state,credits:[{...c,totalFt:0}]}).settlement(day('2025-05-20')).net,-s.cost);
});
test('A korábbi ciklus számláit kizárja, a hiányzókhoz a legutóbbit ismétli',()=>{
  const bills=[{start:'2024-12-01',end:'2024-12-31',open:0,close:50,totalFt:3700},
    {...sampleBill,totalFt:4000},{start:'2025-04-01',end:'2025-04-30',open:600,close:710,totalFt:4100}];
  const s=model(verify({...sampleCycle(),bills})).settlement(day('2025-05-11'));
  assert.equal(s.credit,4000+10*4100);
  assert.equal(s.missing,9);
});
test('A kedvezmény augusztusi váltásakor a megmaradt keret nem vihető át',()=>{
  const state=journal([['2024-01-31',0,true],['2024-07-31',1820],['2025-01-31',1820,true]]);
  const s=model(state).settlement(day('2025-01-31'));
  close(s.high,1820-2523*182/366);
  assert.equal(s.cost,Math.round(1820*35.293+s.high*(70.104-35.293)+12*153.035));
  assert(s.closed);
});
test('Új leolvasási évre nem öröklődik a megadott összeg',()=>{
  const state=verify({...sampleCycle(),readings:[...sampleCycle().readings,
    {date:'2026-02-02',value:2100,annual:true},{date:'2026-02-03',value:2101,annual:false}],
    credits:[{start:'2025-01-31',totalFt:56000}]});
  const p=model(state);
  assert.equal(p.settlement(day('2026-02-02')).amount,1600);
  assert.equal(p.settlement(day('2026-02-02')).credit,56000);
  assert.equal(p.settlement(day('2026-02-03')).credit,null);
  assert.equal(p.settlement(day('2026-02-03')).net,null);
});
test('Mérés vagy éves nyitóállás híján nincs kitalált forintbecslés',()=>{
  for(const points of [[],[['2025-01-01',10,true]],[['2025-01-01',10],['2025-03-01',400]]])
    assert.equal(model(journal(points)).settlement(day('2025-12-01')),null);
});
test('Két helyi napló egyesítése megőrzi az új és az eltérő helyi adatokat',()=>{
  const orig=sampleCycle();
  const updated=verify({...journal([['2025-05-11',901],['2025-05-16',933]]),
    bills:[{...sampleBill,totalFt:3650}]});
  const {state,conflicts}=E.combine(updated,orig);
  assert.equal(conflicts,1);
  assert.equal(state.bills[0].totalFt,3650);
  assert.deepEqual(state.readings.map(r=>r.value),[500,901,933]);
  assert.equal(state.readings[0].annual,true);
  assert.throws(()=>E.combine(updated,journal([['2025-05-14',20]])));
});
