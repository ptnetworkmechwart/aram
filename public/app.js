'use strict';

const $=(s,root=document)=>root.querySelector(s);
const svg=name=>`<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const {day,iso,month,year,shift,monthStart,monthEnd}=Energy;
const names='január február március április május június július augusztus szeptember október november december'.split(' ');
const short='jan. febr. márc. ápr. máj. jún. júl. aug. szept. okt. nov. dec.'.split(' ');
const pad=n=>String(n).padStart(2,'0');
const cap=t=>t[0].toUpperCase()+t.slice(1);
const monthLabel=m=>m.slice(0,4)+'. '+names[+m.slice(5)-1];
const date=(n,withYear=false)=>{
  const s=typeof n==='number'?iso(n):n;
  return (withYear?s.slice(0,4)+'. ':'')+short[+s.slice(5,7)-1]+' '+Number(s.slice(8))+'.';
};
function range(a,b,years=false) {
  if(a===b) return date(a,years);
  if(month(a)===month(b))return date(a,years).slice(0,-1)+'–'+Number(iso(b).slice(8))+'.';
  return date(a,years||year(a)!==year(b))+' – '+date(b,year(a)!==year(b));
}
const localToday=()=>{
  const d=new Date();
  return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
};
const num=(n,d=1)=>{
  if(n==null || !Number.isFinite(n))return '–';
  const [whole,fraction]=Math.abs(n).toFixed(d).split('.');
  const dec=fraction?.replace(/0+$/,'');
  return (n<0?'−':'')+whole.replace(/\B(?=(\d{3})+(?!\d))/g,' ')+(dec?','+dec:'');
};
const kwh=(n,d=1)=>n==null?'–':num(n,d)+' kWh';
const est=u=>u&&!u.exact?'≈ ':'';
const sign=n=>n>0?'+':'';
const small=(i,txt)=>`<span class="caption">${svg(i)}${txt}</span>`;
const info=(act,title)=>`<button class="info-btn" data-act="${act}" aria-label="${title}" title="${title}">${svg('info')}</button>`;
const link=(act,title,i='')=>`<button class="link" data-act="${act}">${i?svg(i):''}${title}</button>`;
const credit=n=>n>=0?'good':'bad';
function decimal(text) {
  const clean=text.trim().replace(/\s/g,'').replace(',','.');
  if(!/^\d{1,9}(\.\d{1,3})?$/.test(clean))throw Error('Írj be egy pozitív számot, legfeljebb három tizedesjeggyel. Ezres elválasztónak szóközt használj.');
  return Number(clean);
}
const key='aramnaplo.v1';
const empty=()=>({version:1,monthly:161,mode:'meter',readings:[],bills:[],next:null});
let data=empty(),model,stored=null,locked=false,today=localToday(),m=today.slice(0,7);
let selectedBill=null, logKind='meter', viewYear=+m.slice(0,4), pageYear=viewYear, pending=null, toastTimer;
const modal=$('#modal'), box=$('#contents');
const formatAmount=n=>String(n).replace('.',',');
function fail(message) {
  let el=modal.open ? $('.error',box) : $('#warning');
  if(!el){el=document.createElement('p');el.className='error';box.prepend(el);}
  el.textContent=message;
  el.hidden=false;
  el.scrollIntoView({block:'nearest'});
}
function toast(message) {
  const el=$('#toast');
  el.replaceChildren(document.createTextNode(message));
  el.insertAdjacentHTML('afterbegin',svg('circle-check'));
  el.hidden=false;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>el.hidden=true,3200);
}
function show(title,html) {
  $('#modal-title').textContent=title;
  box.innerHTML=html;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
function close() {if(modal.open)modal.close();}
function load() {
  try {
    stored=localStorage.getItem(key);
    data=stored===null?empty():Energy.verify(JSON.parse(stored));
    locked=false;
  } catch {
    locked=true;
    fail('A helyi napló nem olvasható. A meglévő adatokat nem írjuk felül. Ellenőrizd a böngésző tárhelyét.');
  }
}
function persist(next) {
  if(locked)throw Error('A helyi tárhely nem érhető el. Az adatokat nem sikerült menteni.');
  const checked=Energy.verify(next);
  if(checked.readings.some(r=>r.date>today))throw Error('A leolvasás dátuma nem lehet a jövőben.');
  const raw=JSON.stringify(checked);
  let current;
  try {current=localStorage.getItem(key);} catch{throw Error('A tárhely nem olvasható.');}
  if(stored!==current) throw Error('A napló egy másik lapon módosult. Töltsd újra az oldalt.');
  try {localStorage.setItem(key,raw);}catch{throw Error('Nem sikerült menteni. Ellenőrizd a böngésző szabad tárhelyét.');}
  data=checked;stored=raw;
  $('#warning').hidden=true;
}
const standalone=!!(navigator.standalone||window.matchMedia?.('(display-mode: standalone)').matches);
const appleMobile=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const hasData=()=>!!(data.readings.length||data.bills.length);
function decodeJournal(text) {
  const clean=text.trim();
  if(clean.length>10000000)throw Error();
  if(clean.startsWith('{'))return Energy.verify(JSON.parse(clean));
  const match=clean.match(/^(?:https?:\/\/[^\s#]+)?#naplo=([A-Za-z0-9_=-]+)$/);
  if(!match)throw Error();
  const raw=JSON.parse(atob(match[1].replace(/-/g,'+').replace(/_/g,'/')));
  if(!Array.isArray(raw))return Energy.verify(raw);
  const [v,monthly,rows,bills,next]=raw;
  const unpack=n=>String(n).replace(/^(\d{4})(\d\d)(\d\d)$/,'$1-$2-$3');
  return Energy.verify({version:v,monthly,mode:'meter',
    readings:rows.map(([t,n,a])=>({date:unpack(t),value:n,annual:a===1})),
    bills:bills.map(([a,b,x,y,totalFt])=>({start:unpack(a),end:unpack(b),open:x,close:y,totalFt})),
    next:next?{start:unpack(next[0]),end:unpack(next[1])}:null
  });
}
function readSeed() {
  if(!location.hash.startsWith('#naplo=')||locked)return;
  try {
    const seed=decodeJournal(location.hash);
    if(!stored){
      persist(seed);
      toast('Napló betöltve');
    } else if(hasData() && data.readings.length<2 && seed.readings.length>=2){
      offerMerge(seed);
    } else if(!hasData()&&!standalone){
      pending=seed;
      confirmRestore();
    }
    // Az iOS a telepítéskor az oldal címét is használhatja az alkalmazás indításához.
    if(!appleMobile||standalone)history.replaceState(null,'',location.pathname);
  } catch {fail('Az indítóadatokat nem sikerült betölteni. A Beállításokban JSON-mentést is megnyithatsz.');}
}
function transferPanel(){
  const target=$('#transfer');
  const sending=hasData()&&appleMobile&&!standalone;
  target.hidden=locked||(!sending&&(data.readings.length>=2||hasData()&&!standalone));
  if(target.hidden)return;
  target.innerHTML=sending?
    `<button class="ios-copy" data-act="copy">${svg('upload')}Napló másolása a főképernyőhöz ${svg('chevron-right')}</button>`:
    `<div class="empty-transfer">
      <div><h2>${standalone?'A Safariban már van naplód?':'Van már mentett naplód?'}</h2>
      <p class="sub">${standalone?'A Safariban koppints a „Napló másolása” gombra, majd térj vissza ide.':'Illeszd be a személyes indítólinket vagy a másik böngészőből kimásolt naplót.'}</p></div>
      <div><button class="primary" data-act="paste">${svg('download')}Napló beillesztése</button>${link('import','Betöltés fájlból')}</div>
    </div>`;
}
async function copyJournal(){
  const snapshot=JSON.stringify(data);
  let copied=false;
  try {
    await navigator.clipboard.writeText(snapshot);
    copied=true;
  }catch{}
  show(copied?'Napló a vágólapon':'Napló másolása',`
    ${copied?'':'<p class="info">Jelöld ki az alábbi szöveget és válaszd a Másolást.</p><textarea id="copy-text" aria-label="Napló másolása" readonly></textarea>'}
    <p class="info">Nyisd meg az Áramnaplót a főképernyőn lévő ikonnal, és koppints a <b>Napló beillesztése</b> gombra. Engedélyezd a beillesztést, ha az iPhone rákérdez.</p>
    <p class="info">Ha még nincs ikonod, a Safari Megosztás menüjében válaszd a Főképernyőhöz adást.</p>
    <p class="hint">A másolat ${data.readings.length} leolvasást és ${data.bills.length} számlát tartalmaz. Kezeld bizalmasan. Ez egyszeri átvitel, a további állásokat az ikonból rögzítsd.</p>
    <button class="primary spaced" data-act="close">Rendben</button>`);
  if(!copied){
    const area=$('#copy-text');area.value=snapshot;area.focus();area.select();
  }
}
function offerMerge(incoming){
  let result;
  try {result=Energy.combine(data,incoming);}
  catch{
    pending=null;
    show('Eltérő naplók',`<p class="info">Az összevonás átfedő számlát vagy csökkenő óraállást eredményezne. Az itteni napló változatlan. Ellenőrizd a bejegyzéseket mindkét helyen.</p>
      ${link('json','Jelenlegi napló mentése','download')}`);
    return;
  }
  pending=result.state;
  const added=pending.readings.length-data.readings.length;
  const addedBills=pending.bills.length-data.bills.length;
  show('Naplók egyesítése',`<p class="info">Az itteni ${data.readings.length} leolvasás és ${data.bills.length} számla megmarad. Hozzáadunk ${added} leolvasást és ${addedBills} számlát, és átvesszük a hiányzó számlaösszegeket és éves jelöléseket.</p>
    ${result.conflicts?`<p class="warning">${result.conflicts} eltérő bejegyzésnél az itt tárolt értéket tartjuk meg.</p>`:''}
    ${line('Legutóbbi állás',pending.readings.length?kwh(pending.readings.at(-1).value,3):'–')}
    <div class="actions"><button class="outline" data-act="close">Mégse</button>
    <button class="primary" data-act="confirm">Egyesítés</button></div>`);
}
function importText(text){
  let incoming;
  try{incoming=decodeJournal(text);}catch{throw Error('Érvénytelen napló. Másold ki újból a teljes naplót vagy az indítólinket.');}
  if(!incoming.readings.length&&!incoming.bills.length)throw Error('A beillesztett napló üres.');
  if(hasData()){offerMerge(incoming);return;}
  if(stored){pending=incoming;confirmRestore();return;}
  persist(incoming);setMonth(latestMonth());scrollToCard('overview');toast('Napló átvéve');
}
async function pasteJournal(){
  let pasted;
  try{pasted=await navigator.clipboard.readText();}catch{}
  let message='';
  if(pasted){
    try{importText(pasted);return;}catch(e){message=e.message;}
  }
  show('Napló beillesztése',`<p class="info">Tartsd nyomva az alábbi mezőt, majd válaszd a Beillesztést. A személyes indítólinket is használhatod.</p>
    <form class="form" id="paste-form"><textarea aria-label="Kimásolt napló" name="snapshot" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Napló vagy indítólink" required></textarea>
    ${endForm('Napló betöltése','download')}${link('import','Betöltés fájlból')}`);
  if(message)fail(message);
}
function latestMonth(){
  const last=data.readings.at(-1);
  return data.readings.length>=2&&last.date<=today?last.date.slice(0,7):today.slice(0,7);
}
function setMonth(next) {
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(next)||next<'1900-01'||next>today.slice(0,7))return;
  m=next;viewYear=+m.slice(0,4);selectedBill=null;
  close();render();
}
function monthlySummary() {
  const u=model.monthly(m), left=u?Energy.clean(data.monthly-u.amount):null;
  const isNow=m===today.slice(0,7);
  const recent=!u&&model.list.length>1&&m>latestMonth();
  $('#period').textContent=monthLabel(m);
  $('[data-act=prev]').disabled=m==='1900-01';
  $('[data-act=next]').disabled=isNow;
  const label=u?(u.full?'Havi fogyasztás':'Fogyasztás · '+range(u.start,u.end)):'Havi fogyasztás';
  const last=model.last;
  const detail=recent?'Utolsó mérés · '+date(model.last.date):u?(u.exact?'Mért különbség':'Becsült érték'):(last?'Nincs két határoló állás':'Még nincs leolvasás');
  $('#top').innerHTML=`<div class="total-label">${label}</div>
    <div class="total">${u?num(u.amount):'–'} <span class="unit">kWh</span></div>
    <button class="detail" data-act="${recent?'month':'detail'}" data-id="${recent?latestMonth():m}">${svg('info')}${detail}${u?' · Napi bontás':''}</button>`;
  const limit=kwh(data.monthly);
  const lead=u?.missingStart||left===null?'Havi cél':left<0?limit+' felett':u.full?'Cél alatt ('+limit+')':limit+'-ból maradt';
  const metric=(symbol,label,val)=>`<div><div class="metric-name">${svg(symbol)}${label}</div><strong>${val}</strong></div>`;
  $('#metrics').innerHTML=metric('trending-up','Napi átlag',u?kwh(u.avg,2):'–')+
    metric('zap',lead,kwh(left===null||u?.missingStart?data.monthly:Math.abs(left)));
  $('#overview').classList.toggle('long',!!u&&(u.amount>=1000||Math.abs(left)>999));
}
function when(s) {return s===today?'Ma, '+date(s):date(s,true);}
function dateInput(name,title,value,limit=today) {
  return `<label class="field">${title}<span class="date-field">${svg('calendar')}<span>${value?when(value):'Válassz napot'}</span>${svg('chevron-down')}
    <input type="date" name="${name}" aria-label="${title}" value="${value}" min="1900-01-01" max="${limit}" required></span></label>`;
}
function amountInput(name,title,value='',placeholder='0,0') {
  return `<label class="field">${title}<span class="money-field"><input name="${name}" aria-label="${title}" inputmode="decimal" value="${value===''?'':formatAmount(value)}" placeholder="${placeholder}" autocomplete="off" maxlength="16" required><span>kWh</span></span></label>`;
}
function endForm(label,icon='check',del) {
  return `<div class="error" role="alert" hidden></div><button class="primary" type="submit">${svg(icon)} ${label}</button></form>`+
  (del?`<button type="button" class="text-btn red" data-act="${del}">${svg('trash-2')}Törlés</button>`:'');
}
function readingForm(r=null,ann=false) {
  const annual=r?.annual||ann;
  return `<form id="${r?'edit-reading':ann?'annual-reading':'add-reading'}" class="form read-form" data-old="${r?.date||''}">
    <div class="pair">${amountInput('reading','Óraállás',r?.value??'')}${dateInput('date','Leolvasás dátuma',r?.date||today)}</div>
    <output class="interval-preview" hidden></output>
    <label class="annual-check"><input type="checkbox" name="annual" ${annual?'checked':''}>Éves elszámoló leolvasás</label>
    ${endForm(r?'Módosítás mentése':'Óraállás mentése',r?'check':'plus',r?'delete-reading':null)}`;
}
function drawEntry() {
  const last=model.last;
  $('#last').innerHTML=last?`<span>Utolsó állás · ${date(last.date,true)}</span><strong>${kwh(last.value,3)}</strong>`:'<span>Add meg a mérőn látható teljes állást.</span>';
  if(!$('#entry-form form')) $('#entry-form').innerHTML=readingForm();
}
function saveReading(f) {
  const old=f.dataset.old, value=decimal(f.elements.reading.value);
  const rec={date:f.elements.date.value,value,annual:f.elements.annual.checked};
  const dupe=data.readings.find(r=>r.date===rec.date && r.date!==old);
  if(dupe) {
    if(old)throw Error('Erre a napra már van bejegyzés. Módosítsd a naplóban.');
    show('Már van állás ezen a napon',`<p>${date(rec.date,true)} · ${kwh(dupe.value,3)}</p>
      <p class="muted spaced">Az új érték ${kwh(rec.value,3)}. A meglévő adatot a szerkesztőben tudod módosítani.</p>
      <div class="actions"><button class="outline" data-act="close">Mégse</button>
      <button class="primary" data-act="edit-reading" data-id="${rec.date}" data-value="${rec.value}" data-annual="${rec.annual}">Szerkesztés</button></div>`);
    return;
  }
  const readings=[...data.readings.filter(r=>r.date!==old),rec];
  persist({...data,readings,mode:rec.annual?'meter':data.mode});
  $('#entry-form').replaceChildren();logKind='meter';
  setMonth(rec.date.slice(0,7));
  document.activeElement?.blur();
  toast(old?'Óraállás módosítva':'Óraállás mentve');
}
function annualCard(){
  const ref=Math.min(day(today),monthEnd(m));
  const a=model.annual(ref);
  const subtitle=a.calendar?year(ref)+'. január 1. – december 31.':date(a.start,true)+' – '+date(a.end,true);
  const head=`<div class="row heading"><h2>Éves keret ${info('method','Éves keret számítása')}</h2>
      <button class="pill" data-act="year-mode">${a.calendar?'Naptári év':'Elszámolási év'}${svg('chevron-down')}</button></div>
      <div class="sub">${subtitle}${a.planned?' · terv':''}</div>`;
  if(!a.complete) {
    const measured=a.covered;
    const extra=measured?'<p>Az éves cél '+kwh(a.limit)+'. '+(a.limit>=measured.amount?'Legfeljebb '+kwh(a.limit-measured.amount)+' maradt, a hiányzó napok nélkül.':'Már a részfogyasztás is '+kwh(measured.amount-a.limit)+'-val a cél felett van.')+'</p>':'';
    const message=a.calendar?'Az éves egyenleghez az előző december 31-i állás vagy azt közrefogó két mérés kell.':'Az évfordulónál nincs még elég adat az éves egyenleghez.';
    $('#annual').innerHTML=head+`<div class="blank">${svg('calendar-clock')}<h3>${measured?kwh(measured.amount)+' részfogyasztás':'Éves cél · '+kwh(a.limit)}</h3>
      <p>${measured?range(measured.start,measured.end,true)+'. ':''}${message}</p>${extra}
      ${link('year-mode','Éves időszak beállítása')}</div>`;
    return;
  }
  const pct=a.amount/a.limit*100;
  const elapsed=(a.seen-a.start)/(a.end-a.start)*100;
  const status=a.balance<0?'Túllépés':'Fennmaradó keret';
  const reserve=a.reserve>=0?'időarányos tartalék':'időarányos túllépés';
  $('#annual').innerHTML=head+`
    <div class="two-totals">
      <div><span>Fogyasztás · ${date(a.seen)}</span><strong>${est(a)}${kwh(a.amount)}</strong></div>
      <div class="${credit(a.balance)}"><span>${status}</span><strong>${est(a)}${kwh(Math.abs(a.balance))}</strong></div>
    </div>
    <div class="progress" role="img" aria-label="Az éves keret ${num(pct)} százaléka fogyott el. Az év ${num(elapsed)} százaléka telt el.">
      <div class="${credit(a.balance)}" style="width:${Math.min(100,pct)}%"></div><i style="left:${elapsed}%"></i>
    </div>
    <div class="row sub progress-label"><span>${num(pct)}% felhasználva</span><strong>${kwh(a.limit)} / év</strong></div>
    <div class="notice ${credit(a.reserve)}">${svg(a.reserve>=0?'circle-check':'triangle-alert')}<span><b>${est(a)}${kwh(Math.abs(a.reserve))}</b> ${reserve}</span></div>
    <button class="plan-row" data-act="plan"><span>${svg('calendar-range')}Havi terv</span><strong>${a.rate!==null?kwh(a.rate,2)+' / nap':'Év vége'} ${svg('chevron-right')}</strong></button>
    ${a.rate!==null&&a.chunks.length?`<div class="chunks">${a.chunks.slice(0,3).map(c=>`<button data-act="plan"><span>${cap(range(c.start,c.end))}</span><b>${kwh(c.allowance)}</b></button>`).join('')}</div>`:''}
    ${a.seen<ref?`<p class="hint">A terv ${date(a.seen)} óta érvényes. ${ref===day(today)?'Frissítsd egy mai állással.':''}</p>`:''}`;
}
function plan() {
  const ref=Math.min(day(today),monthEnd(m)), a=model.annual(ref);
  if(!a.complete)return;
  const f=model.forecast(ref);
  const estimatedNow=f&&ref>a.seen;
  const closing=a.planned?'A fordulónap becsült. A következő éves leolvasás rögzítésekor frissül.':'';
  show('Hátralévő havi keret',`
    <p class="info">${date(a.seen,true)} után ${kwh(Math.max(0,a.balance))} maradt ${a.remainingDays} napra. ${a.rate!==null?'Egyenletesen elosztva ez napi '+kwh(a.rate,2)+'.':''} ${closing}</p>
    ${a.chunks.map(c=>line(range(c.start,c.end,true),kwh(c.allowance,2))).join('')}
    ${estimatedNow?`<div class="help"><h3>Becslés · ${date(ref,true)}</h3>
      <p>Az utolsó ${f.days} nap átlagával (${kwh(f.avg,2)}/nap) azóta még ${kwh(f.amount)} fogyhatott.</p>
      <p>Így ${a.balance-f.amount>=0?'kb. '+kwh(a.balance-f.amount)+' maradhatott.':'kb. '+kwh(f.amount-a.balance)+' a túllépés.'}</p>
      ${ref<a.end&&a.balance>f.amount?`<b>Innentől kb. ${kwh((a.balance-f.amount)/(a.end-ref),2)} / nap fér bele.</b>`:''}</div>`:''}
    <p class="hint">Minden jövőbeli keret terv. Az új állások után a napló újraszámolja a még felhasználható mennyiséget.</p>`);
}
const line=(label,val)=>`<div class="row line"><span>${label}</span><strong>${val}</strong></div>`;
const ft=n=>n==null?'–':num(n,0)+' Ft';
const netLabel=s=>s.net===0?'Nincs várható különbözet':s.net>0?'Várható jóváírás':'Várható ráfizetés';
const cycle=()=>model.settlement(Math.min(day(today),monthEnd(m)));
function forintInput(name,title,value,placeholder){
  return `<label class="field">${title}<span class="money-field"><input name="${name}" inputmode="numeric" value="${value??''}" placeholder="${placeholder}" autocomplete="off" maxlength="13"><span>Ft</span></span></label>`;
}
function forintValue(input){
  const value=input.value.replace(/\s/g,'');
  if(!value)return null;
  if(!/^\d{1,9}$/.test(value))throw Error('Egész forintot írj be, ezres elválasztóként szóközt használhatsz.');
  return Number(value);
}
function settlementCard(){
  const s=cycle(),target=$('#settlement');
  const head=`<div class="row heading"><h2>Éves elszámolás</h2>${s?link('estimate','Részletek','calculator'):''}</div>`;
  if(!s){
    target.innerHTML=head+`<p class="sub">A forintbecsléshez egy éves elszámoló állás és egy későbbi mérés kell.</p>
    ${model.anchors.length?link('focus-reading','Új állás felvitele'):link('year-mode','Éves leolvasás beállítása')}`;
    return;
  }
  const stat=(label,note,total)=>`<div class="stat"><span>${label}</span><b>${ft(total)}</b><small>${note}</small></div>`;
  const credits=s.override!=null?'Megadott teljes összeg':s.repeated===null?'Összeg megadása':
    s.missing===0?s.count+' rögzített számla':s.recorded===s.repeated*s.count?'11 × '+ft(s.repeated):s.count+' számla + '+s.missing+' becsült';
  target.innerHTML=head+`<button class="estimate" data-act="estimate">
    <div class="balance ${s.net==null?'neutral':credit(s.net)}">
      <span class="coin">${svg(s.net<0?'triangle-alert':'scale')}</span>
      <div><span>${s.net==null?'Részszámlák hiányoznak':netLabel(s)}</span>
        <b>${s.net==null?'Összeg megadása':'≈ '+ft(Math.abs(s.net))}</b></div>
    </div>
    ${stat('Részszámlák',credits,s.credit)}
    ${stat('Becsült éves díj',kwh(s.amount)+' alapján',s.cost)}
    <div class="stat closing"><span>${s.closed?'Leolvasás':'Tervezett zárás'}</span><b>${date(s.end,true)}</b><small>Utolsó adat · ${date(s.seen)}</small></div>
    ${svg('chevron-right')}</button>`;
}
function estimate(){
  const s=cycle();
  if(!s)return;
  const t=Energy.tariff;
  const parts=s.repeated==null?'Rögzíts egy részszámlát vagy add meg az éves összeget.':
    s.count+' rögzített részszámla ('+ft(s.recorded)+')'+(s.missing?' + '+s.missing+' × '+ft(s.repeated)+' a legutóbbi alapján':'')+'.';
  show('Éves elszámolás',`
    <p class="sub">${range(s.start+1,s.end,true)}${s.closed?'':' · terv'}</p>
    ${s.net==null?'':`<div class="notice ${credit(s.net)}">${svg('scale')}<span>${netLabel(s)} <b>≈ ${ft(Math.abs(s.net))}</b></span></div>`}
    ${line('Fogyasztás · '+date(s.seen),kwh(s.consumed))}
    ${line('Napi átlag',kwh(s.avg,2))}
    ${line(s.closed?'Éves fogyasztás':'Várható éves fogyasztás',kwh(s.amount))}
    ${line('Becsült éves díj alapdíjjal',ft(s.cost))}
    ${line(s.override!=null?'Megadott részszámlaösszeg':'Becsült részszámlák együtt',ft(s.credit))}
    <p class="hint">${s.override!=null?'A kézzel megadott összeg érvényes erre az évre.':parts} A becslés minden részszámlát befizetettnek tekint.</p>
    ${option('payments','pencil','Részszámlák pontosítása','Az egész elszámolási évre jutó összeg megadása')}
    <div class="help"><h3>OPUS TITÁSZ · A1</h3>
      <p>${kwh(s.amount-s.high)} × ${num(t.low,3)} Ft/kWh</p>
      ${s.high>0?`<p>${kwh(s.high)} × ${num(t.high,3)} Ft/kWh</p>`:''}
      <p>Alapdíj · 12 × ${num(t.base,3)} Ft</p>
    </div>
    ${data.next&&day(data.next.start)>s.start&&day(data.next.start)<=s.end+30&&!s.closed?'<p class="hint">A számla szerint a következő leolvasás várható ideje '+range(day(data.next.start),day(data.next.end),true)+'</p>':''}
    <p class="hint">Az éves leolvasás óta mért napi átlagot vetítjük a zárásig. A kedvezményes ${kwh(t.limit)} éves mennyiséget időarányosan, augusztus 1-jén újrakezdve számoljuk. Felette ${num(t.high,3)} Ft/kWh a bruttó díj.</p>
    <p class="hint">A zárás napja, az árak, a kerekítés és a tényleges befizetések módosíthatják az elszámolást. A jóváírás a következő számlákat is csökkentheti.</p>`);
}
function payments(){
  const s=cycle();
  if(!s)return;
  show('Részszámlák pontosítása',`<p class="info">${range(s.start+1,s.end,true)}<br>
    Add össze az erre az időszakra jutó összes befizetett és még várható részszámlát. Az év végi elszámolószámlát hagyd ki.</p>
    <form class="form" id="payments" data-old="${iso(s.start)}">
    ${forintInput('creditFt','Teljes éves részszámlaösszeg',s.override,s.estimated??'Összeg')}
    <small class="muted">Üresen hagyva a rögzített számlákat használjuk${s.estimated==null?'':'. Automatikus becslés ≈ '+ft(s.estimated)}. A kézi összeg új számla felvitelekor is érvényben marad.</small>
    ${endForm('Összeg mentése')}`);
}
function savePayments(f){
  const totalFt=forintValue(f.elements.creditFt), start=f.dataset.old;
  const credits=(data.credits||[]).filter(c=>c.start!==start);
  if(totalFt!=null)credits.push({start,totalFt});
  persist({...data,credits});render();estimate();
}
function invoiceCard() {
  const bills=data.bills;
  const defaultBill=bills.filter(b=>b.end.slice(0,7)<=m).at(-1)||bills.at(0);
  const b=bills.find(b=>b.start===selectedBill)||defaultBill;
  const head=`<div class="row heading"><h2>MVM-részszámla</h2><button class="outline small" data-act="add-bill">${svg('plus')}Számla</button></div>`;
  if(!b) {
    $('#bill').innerHTML=head+`<div class="blank">${svg('receipt-text')}<h3>Havi cél · ${kwh(data.monthly)}</h3><p>Írd be a részszámla időszakát, induló és záró állását az összehasonlításhoz.</p>${link('add-bill','Első számla rögzítése')}</div>`;
    return;
  }
  const result=model.bill(b),{from,to,measured,invoiced,difference,closingDiff}=result;
  const i=bills.indexOf(b);
  const cmp=difference===null?'Hiányos időszak':Math.abs(difference)<.00001?'Egyező fogyasztás':kwh(Math.abs(difference))+'-val '+(difference>0?'több':'kevesebb');
  const row=(t,x,y)=>`<div class="compare-row"><span>${t}</span><strong>${x}</strong><strong>${y}</strong></div>`;
  const meter=r=>r?est(r)+num(r.n,r.exact?3:1):'–';
  $('#bill').innerHTML=head+`
    <div class="row period-invoice"><button class="sub" data-act="edit-bill" data-id="${b.start}">${range(day(b.start),day(b.end),true)} ${svg('pencil')}</button>
    ${bills.length>1?`<div><button class="mini" data-act="bill-change" data-id="${bills[i-1]?.start||''}" aria-label="Előző számla" ${!i?'disabled':''}>${svg('chevron-left')}</button><button class="mini" data-act="bill-change" data-id="${bills[i+1]?.start||''}" aria-label="Következő számla" ${i===bills.length-1?'disabled':''}>${svg('chevron-right')}</button></div>`:''}</div>
    <div class="compare">
      ${row('kWh','MVM-becslés','Saját adat')}
      ${row('Induló állás',num(b.open,3),meter(from))}
      ${row('Záró állás',num(b.close,3),meter(to))}
      ${row('Fogyasztás',num(invoiced,3),measured?.full?est(measured)+num(measured.amount):'–')}
    </div>
    <div class="notice ${difference===null?'neutral':credit(-difference)}">${svg(difference===null?'info':difference>0?'triangle-alert':'circle-check')}<b>${difference!==null?est(measured):''}${cmp}</b></div>
    <button class="bill-price row" data-act="edit-bill" data-id="${b.start}"><span>${b.totalFt==null?'Becsült részszámla':'Részszámla összege'}</span><b>${ft(Energy.installment(b))} ${svg('pencil')}</b></button>
    <p class="hint">${difference===null?'A teljes összevetéshez mindkét határhoz kell mérés.':closingDiff!==null?'A záróállás eltérése <strong>'+est(to)+sign(closingDiff)+kwh(closingDiff)+'</strong>.':''}
    ${(from&&!from.exact)||(to&&!to.exact)?'Az ≈ a leolvasásokból visszaosztott becslést jelöli.':''}</p>`;
}
function yearNav(y,type) {
  return `<div class="year-nav"><button data-act="${type}" data-id="-1" aria-label="Előző év" ${y<=1900?'disabled':''}>${svg('chevron-left')}</button><strong>${y}</strong><button data-act="${type}" data-id="1" aria-label="Következő év" ${y>=+today.slice(0,4)?'disabled':''}>${svg('chevron-right')}</button></div>`;
}
const getMonths=y=>names.map((name,i)=>{
  const id=y+'-'+pad(i+1);
  return {id,name,u:model.monthly(id)};
});
function monthsCard(){
  const rows=getMonths(viewYear);
  const max=Math.max(data.monthly*1.12,...rows.map(({u})=>u?.amount||0));
  const all=model.usage(day(viewYear+'-01-01'),day(viewYear+'-12-31'));
  $('#months').innerHTML=`
    <div class="row heading"><h2>Havi bontás</h2>${yearNav(viewYear,'table-year')}</div>
    <div class="sub">${all?range(all.start,all.end,true)+' · '+est(all)+kwh(all.amount)+' összesen':'Havi cél · '+kwh(data.monthly)}</div>
    <div class="month-table">
      <div class="month-row label"><span>Hónap</span><span>kWh</span><span>kWh/nap</span><span>Eltérés</span></div>
      ${rows.map(({id,name,u},i)=>{
        const diff=u?Energy.clean(u.amount-data.monthly):null;
        const width=u?u.amount/max*100:0;
        return `<button data-act="detail" data-id="${id}" class="month-row ${id===m?'current':''}" ${id>today.slice(0,7)?'disabled':''}>
          <span>${cap(short[i])}<i style="--pct:${width}%;--mark:${100*data.monthly/max}%" class="${credit(-diff)}"></i></span>
          <strong>${u?est(u)+num(u.amount)+(u.full?'':'*'):'–'}</strong>
          <span>${u?num(u.avg,2):'–'}</span><b class="${u?.full?credit(-diff):''}">${u?.full?sign(diff)+num(diff):'–'}</b>
        </button>`;
      }).join('')}
    </div>
    <div class="hint">A jelölő és az eltérés alapja havi ${kwh(data.monthly)}. A mínusz kisebb fogyasztást jelent. A * hiányos hónapot, az ≈ becslést jelöl. A napi bontáshoz koppints egy sorra.</div>`;
}
function pickMonth(){
  show('Hónap kiválasztása',yearNav(pageYear,'picker-year')+`<div class="months">${getMonths(pageYear).map(({id,name,u})=>
    `<button class="${id===m?'current':''}" data-act="month" data-id="${id}" ${id>today.slice(0,7)?'disabled':''}>${cap(name)}<small>${u?est(u)+kwh(u.amount)+(u.full?'':'*'):'–'}</small></button>`).join('')}</div>
    <small class="muted">≈ becslés · * részidőszak</small><button class="text-btn" data-act="home">Aktuális hónap</button>`);
}
function monthDetails(id){
  const u=model.monthly(id);
  const target=data.monthly;
  const finish=monthEnd(id);
  const forecast=u&&u.end<finish&&u.end===model.last.t&&month(day(today))===id&&!u.missingStart ? u.amount+u.avg*(finish-u.end):null;
  const diff=u?Energy.clean(u.amount-target):null;
  const vs=n=>n===0?'Pontosan a cél':kwh(Math.abs(n))+(n>0?' többlet':' megtakarítás');
  const html=u?`
    <p class="info">${range(u.start,u.end,true)} · ${u.days} nap · ${u.exact?'Mért különbség':'Időarányos becslés'}</p>
    ${line('Fogyasztás',est(u)+kwh(u.amount,2))}
    ${line('Napi átlag',kwh(u.avg,2))}
    ${line('Havi cél',kwh(target))}
    ${u.missingStart?'<p class="hint">A hónap első napjaira nincs adat, így a teljes havi eltérés nem számolható ki.</p>':
      line(u.full?'Havi eltérés':(diff>0?'Keret felett':'Még felhasználható'),est(u)+(u.full?vs(diff):kwh(Math.abs(diff))))}
    ${forecast!==null?`<div class="help">Ha marad a napi átlag, a hó végi fogyasztás kb. <b>${kwh(forecast)}</b> lesz. Várhatóan ${vs(Energy.clean(forecast-target)).toLowerCase()}.</div>`:''}
    <h3 class="spaced">Napi bontás</h3>
    <p class="hint">A leolvasás a nap végét jelöli. A mérés nélküli napokra két állás különbségét egyenletesen osztjuk el. Ezeket ≈ jelzi.</p>
    <div class="daily"><div><span>Nap</span><span>Állás (kWh)</span><span>Fogyasztás</span></div>
    ${Array.from({length:u.days},(_,i)=>{
      const t=u.start+i, daily=model.usage(t,t);
      return `<div><span>${date(t)}</span><strong>${est(daily.to)}${num(daily.to.n,daily.to.exact?3:1)}</strong><span>${est(daily)}${kwh(daily.amount,2)}</span></div>`;
    }).join('')}</div>`:
    '<p class="info">Ehhez a hónaphoz legalább két olyan állás kell, amelyek között van ide eső fogyasztási nap. A napló a legutolsó mérés után nem számol el becsült fogyasztást.</p>';
  show(monthLabel(id),`<button data-act="month" data-id="${id}" class="outline small detail-open">${svg('layout-dashboard')}Havi áttekintés</button>`+html);
}
function logCard() {
  const meter=logKind==='meter';
  const readings=model.list.map((r,i)=>{
    const prev=model.list[i-1];
    const delta=prev?Energy.clean(r.value-prev.value):null;
    const desc=prev?kwh(delta,3)+' · '+(r.t-prev.t)+' nap · '+kwh(delta/(r.t-prev.t),2)+'/nap':'Kezdőállás';
    return `<button class="record" data-act="edit-reading" data-id="${r.date}">
      <span class="record-icon ${r.annual?'special':''}">${svg(r.annual?'calendar-check':'gauge')}</span><span><b>${date(r.date,true)}</b>
      <small>${r.annual?'Éves leolvasás · ':''}${desc}</small></span><strong>${kwh(r.value,3)}</strong>${svg('chevron-right')}</button>`;
  }).reverse();
  const bills=data.bills.map(b=>`<button class="record" data-act="edit-bill" data-id="${b.start}"><span class="record-icon">${svg('file-text')}</span><span><b>${range(day(b.start),day(b.end),true)}</b><small>${num(b.open,3)} – ${kwh(b.close,3)}</small></span><strong>${kwh(Energy.clean(b.close-b.open),3)}</strong>${svg('chevron-right')}</button>`).reverse();
  const entries=meter?readings:bills;
  $('#log').innerHTML=`
    <div class="row heading"><h2>Napló</h2>${link(meter?'focus-reading':'add-bill',meter?'Új állás':'Új számla','plus')}</div>
    <div class="tabs"><button class="${meter?'active':''}" data-act="meters">Leolvasások · ${readings.length}</button><button class="${meter?'':'active'}" data-act="invoices">Számlák · ${bills.length}</button></div>
    <div class="records">${entries.join('')||'<p class="muted">Még nincs bejegyzés.</p>'}</div>
    ${model.first&&model.last!==model.first&&meter?`<div class="total-log">${line('Mért fogyasztás',kwh(Energy.clean(model.last.value-model.first.value),3))}<span>${range(model.first.t,model.last.t,true)} · ${kwh((model.last.value-model.first.value)/(model.last.t-model.first.t),2)}/nap</span></div>`:''}
    ${data.next&&data.next.end>=today&&model.anchors.at(-1)?.date<data.next.start?`<div class="help">${small('calendar-clock','Várható éves leolvasás')}<strong>${range(day(data.next.start),day(data.next.end),true)}</strong></div>`:''}
    <p class="hint">Szerkesztéshez vagy törléshez koppints a bejegyzésre.</p>`;
}
function render(){
  model=Energy.model(data);
  transferPanel();monthlySummary();drawEntry();settlementCard();annualCard();invoiceCard();monthsCard();logCard();
}
function editBill(id){
  const b=data.bills.find(b=>b.start===id);
  const p=data.bills.at(-1);
  const begin=b?.start||(p?iso(day(p.end)+1):m+'-01');
  const end=b?.end||(p?iso(Math.min(monthEnd(shift(p.end.slice(0,7),1)),monthStart(shift(p.end.slice(0,7),1))+(+p.end.slice(8))-1)):iso(monthEnd(m)));
  show(b?'Részszámla szerkesztése':'Új MVM-részszámla',`
    <p class="info">A számlarészletező „Becs” sorában szereplő két állást add meg. Ezeket külön tároljuk a saját leolvasásoktól.</p>
    <form class="form" id="bill-form" data-old="${b?.start||''}">
    <div class="pair">${dateInput('start','Első nap',begin,'2199-12-31')}${dateInput('end','Utolsó nap',end,'2199-12-31')}</div>
    ${amountInput('open','Induló állás',b?.open??p?.close??'')}
    ${amountInput('close','Záró állás',b?.close??'')}
    ${forintInput('totalFt','Bruttó összeg (opcionális)',b?.totalFt,'Automatikus')}
    <small class="muted">Ha az összeg üres, az A1 díjjal becsüljük meg a részszámlát. Az ezreseket szóközzel vagy elválasztó nélkül írd be. A vessző és a pont tizedesjelet jelent.</small>
    ${endForm('Számla mentése','check',b?'delete-bill':null)}`);
}
function saveBill(f){
  const start=f.elements.start.value, end=f.elements.end.value, open=decimal(f.elements.open.value), close=decimal(f.elements.close.value);
  const b={start,end,open,close,totalFt:forintValue(f.elements.totalFt)};
  persist({...data,bills:[...data.bills.filter(item=>item.start!==f.dataset.old),b]});
  selectedBill=b.start;logKind='bill';render();
  modal.close();scrollToCard('bill');toast('Részszámla mentve');
}
function remove(kind){
  const old=$('form',box).dataset.old;
  const isReading=kind==='reading';
  const item=isReading?data.readings.find(r=>r.date===old):data.bills.find(b=>b.start===old);
  if(!item)return;
  show(isReading?'Törlöd az óraállást?':'Törlöd a részszámlát?',`
    <p>${isReading?date(old,true)+' · '+kwh(item.value,3):range(day(old),day(item.end),true)}</p>
    <p class="hint">A bejegyzés törlése után minden összesítő frissül.</p>
    <div class="actions"><button class="outline" data-act="close">Mégse</button>
    <button class="danger" data-act="remove-${kind}" data-id="${old}">Törlés</button></div>`);
}
function modeMenu(){
  show('Éves időszak',`<p class="info">A fordulónapon az éves összesítés indul újra. Az óraállások és a napló megmaradnak.</p>`+
    option('meter-mode','calendar-check','Elszámolási év','Az éves leolvasásokhoz igazodik. A következő pontos dátumig az évforduló a tervezett határ.')+
    option('calendar-mode','calendar-days','Naptári év','Január 1-jétől december 31-ig számol.')+
    option('set-anchor','gauge','Éves leolvasás rögzítése','A számlán szereplő utolsó elszámolt állás vagy az új éves leolvasás dátuma és értéke.'));
}
function method(){
  const anchor=model.anchors.filter(a=>a.t<=Math.min(day(today),monthEnd(m))).at(-1);
  show('Hogyan számolunk?',`
    <h3>Éves cél</h3><p class="info">12 × ${kwh(data.monthly)} = ${kwh(12*data.monthly)}. Ez a saját fogyasztási terved. A ténylegesen befizetett összeg és az éves elszámolószámla ettől eltérhet.</p>
    <h3>Fordulónap</h3><p class="info">${anchor?'Utolsó éves állás · '+date(anchor.date,true)+' · '+kwh(anchor.value,3)+'. ':''}Az éves leolvasás dátuma rögzíti az elszámolási időszak kezdetét. A következő pontos dátumig az évfordulóval tervezünk. Korábbi éves leolvasás híján a naptári évet mutatjuk.</p>
    <h3>Tartalék</h3><p class="info">A fennmaradó keret az éves célból még használható rész. Az időarányos tartalék azt mutatja, mennyivel kevesebbet fogyasztottál az addig eltelt napokra jutó éves célnál. A sávon a függőleges jel az eltelt időt mutatja.</p>
    <h3>Havi fogyasztás</h3><p class="info">A mérés a nap végi állás. Két leolvasás között egyenletesen osztjuk szét a fogyasztást. Ha a két határnapon van mérés, az összeg pontos. Az ≈ jel becslést jelent. A számlán szereplő időszakot külön hasonlítjuk össze, az első nap előtti estétől az utolsó nap végéig.</p>
    ${link('year-mode','Éves időszak módosítása')}`);
}
const option=(action,symbol,title,sub)=>`<button class="option" data-act="${action}"><span>${svg(symbol)}</span><span>${title}<small>${sub}</small></span>${svg('chevron-right')}</button>`;
function settings(){
  show('Beállítások',`
    <form id="limit-form" class="form">${amountInput('monthly','Havi fogyasztási cél',data.monthly)}
      <small class="muted">Az éves cél ennek a tizenkétszerese. A változás a teljes naplóra vonatkozik. A rögzített számlák megmaradnak.</small>
      ${endForm('Cél mentése')}
    ${option('year-mode','calendar-range','Éves időszak',data.mode==='meter'?'Éves leolvasás szerint':'Január 1-jétől')}
    ${hasData()?option('copy','upload','Napló másolása','Átvitel a főképernyőről induló alkalmazásba'):''}
    ${option('paste','download','Napló beillesztése','Másik böngészőből vagy személyes indítólinkből')}
    ${option('backup','database','Mentés és visszaállítás','Fájl letöltése, betöltése vagy CSV-export')}
    ${option('method','calculator','Számítások','Napi átlag, tartalék és számlák összehasonlítása')}`);
}
function backup(){
  show('Mentés és visszaállítás',`<p class="info">A bejegyzések csak ebben a böngészőben maradnak meg. Készíts mentést a webhelyadatok törlése vagy készülékváltás előtt. A fájlt bizalmasan kezeld.</p>
    ${hasData()?option('copy','upload','Napló másolása','Átvitel a főképernyőre vagy másik böngészőbe'):''}
    ${option('paste','download','Napló beillesztése','Vágólapról vagy indítólinkből')}
    ${option('json','file-down','Biztonsági mentés','Minden leolvasás, számla és beállítás egy JSON-fájlban')}
    ${option('import','upload','Mentés betöltése','Ellenőrzés és jóváhagyás után lecseréli az itteni adatokat.')}
    ${option('csv','file-spreadsheet','Leolvasások exportálása','CSV-fájl táblázatkezelőhöz')}`);
}
function download(name,text,type) {
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}));
  a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
function confirmRestore(){
  show('Mentés betöltése',`<p>A mentésben ${pending.readings.length} leolvasás és ${pending.bills.length} számla van. A havi cél ${kwh(pending.monthly)}.</p>
    <p class="info spaced">Betöltéskor a jelenlegi napló és a beállítások lecserélődnek.</p>
    ${link('json','Jelenlegi napló mentése','download')}
    <div class="actions"><button class="outline" data-act="close">Mégse</button><button class="primary" data-act="confirm">Betöltés</button></div>`);
}
function scrollToCard(id) {
  close();
  const target=$('#'+id);
  if(id==='overview')window.scrollTo(0,0);
  else target.scrollIntoView({block:'start'});
  document.querySelectorAll('nav button').forEach(el=>{
    if(el.dataset.act===id)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');
  });
}
function editReading(id,value,annual){
  const r=data.readings.find(r=>r.date===id);
  if(!r)return;
  show('Óraállás szerkesztése',readingForm(value?{...r,value:+value,annual:r.annual||annual==='true'}:r));
}
document.addEventListener('click',ev=>{
  const button=ev.target.closest('button[data-act]');
  if(!button||button.disabled)return;
  const {act,id,value}=button.dataset;
  try {
    switch(act){
      case 'home':setMonth(today.slice(0,7));scrollToCard('overview');break;
      case 'overview':case 'log':case 'months':scrollToCard(act);break;
      case 'focus-reading':scrollToCard('overview');$('#entry-form input[name=reading]').focus();break;
      case 'prev':case 'next':setMonth(shift(m,act==='prev'?-1:1));break;
      case 'pick':pageYear=+m.slice(0,4);pickMonth();break;
      case 'month':setMonth(id);scrollToCard('overview');break;
      case 'picker-year':pageYear+=+id;pickMonth();break;
      case 'table-year':viewYear+=+id;monthsCard();break;
      case 'detail':monthDetails(id||m);break;
      case 'plan':plan();break;
      case 'estimate':estimate();break;
      case 'payments':payments();break;
      case 'copy':copyJournal();break;
      case 'paste':pasteJournal();break;
      case 'year-mode':modeMenu();break;
      case 'meter-mode':
        if(!model.anchors.length) {
          show('Éves leolvasás',readingForm(null,true));break;
        }
        persist({...data,mode:'meter'});close();render();scrollToCard('annual');break;
      case 'calendar-mode':persist({...data,mode:'calendar'});close();render();scrollToCard('annual');break;
      case 'set-anchor':show('Éves leolvasás',readingForm(null,true));break;
      case 'method':method();break;
      case 'meters':case 'invoices':logKind=act==='meters'?'meter':'bill';logCard();break;
      case 'edit-reading':editReading(id,value,button.dataset.annual);break;
      case 'bill-change':selectedBill=id;invoiceCard();break;
      case 'add-bill':case 'edit-bill':editBill(id);break;
      case 'delete-bill':case 'delete-reading':remove(act.slice(7));break;
      case 'remove-reading':case 'remove-bill':
        persist(act==='remove-reading'?{...data,readings:data.readings.filter(r=>r.date!==id)}:{...data,bills:data.bills.filter(b=>b.start!==id)});
        close();render();toast('Bejegyzés törölve');break;
      case 'settings':settings();break;
      case 'backup':backup();break;
      case 'json':download('aramnaplo-'+today+'.json',JSON.stringify(data,null,2),'application/json');break;
      case 'csv':
        download('oraallasok-'+today+'.csv','\uFEFFDátum;Óraállás (kWh);Éves leolvasás;Eltelt napok;Fogyasztás (kWh);Napi átlag (kWh)\r\n'+model.list.map((r,i)=>{
          const a=model.list[i-1],days=a?r.t-a.t:'';
          return [r.date,formatAmount(r.value),r.annual?'Igen':'Nem',days,a?formatAmount(Energy.clean(r.value-a.value)):'',a?formatAmount(+((r.value-a.value)/days).toFixed(3)):''].join(';');
        }).join('\r\n'),'text/csv');close();break;
      case 'import':$('#restore').click();break;
      case 'confirm':if(pending){persist(pending);pending=null;$('#entry-form').replaceChildren();setMonth(latestMonth());scrollToCard('overview');toast('Napló betöltve');}break;
      case 'close':close();break;
    }
  } catch(e){fail(e.message);}
});
document.addEventListener('input',ev=>{
  const el=ev.target;
  if(el.type==='date')el.parentElement.querySelector('span').textContent=el.value?when(el.value):'Válassz napot';
  if(el.form?.classList.contains('read-form')) {
    const f=el.form, out=$('.interval-preview',f);
    out.hidden=true;
    const d=f.elements.date.value;
    const base=model.list.filter(r=>r.date<d&&r.date!==f.dataset.old).at(-1);
    if(base&&d<=today) {
      try {
        const used=Energy.clean(decimal(f.elements.reading.value)-base.value),days=day(d)-base.t;
        out.textContent=used>=0?kwh(used,3)+' · '+days+' nap · '+kwh(used/days,2)+'/nap':'Az előző állás ennél magasabb.';
        out.classList.toggle('bad',used<0);
        out.hidden=false;
      } catch{}
    }
  }
  if(el.form && $('.error',el.form))$('.error',el.form).hidden=true;
});
document.addEventListener('submit',ev=>{
  ev.preventDefault();
  const f=ev.target;
  try{
    if(f.id==='bill-form')saveBill(f);
    if(f.id==='payments')savePayments(f);
    if(f.id==='paste-form')importText(f.elements.snapshot.value);
    if(f.id==='limit-form'){
      const monthly=decimal(f.elements.monthly.value);
      if(monthly<1||monthly>999999)throw Error('A havi cél 1 és 999 999 kWh közé essen.');
      persist({...data,monthly});close();render();toast('Havi cél mentve');
    }
    if(['add-reading','edit-reading','annual-reading'].includes(f.id))saveReading(f);
  }catch(e){
    const err=$('.error',f);err.hidden=false;err.textContent=e.message;err.scrollIntoView({block:'nearest'});
  }
});
$('#restore').addEventListener('change',async ev=>{
  const file=ev.target.files[0];ev.target.value='';
  if(!file)return;
  try {
    if(file.size>10000000)throw Error();
    pending=Energy.verify(JSON.parse(await file.text()));
    confirmRestore();
  } catch {pending=null;fail('Érvénytelen Áramnapló-mentés. A jelenlegi adatok megmaradtak.');}
});
function rollDay(){
  const next=localToday();
  if(next===today)return;
  if(m===today.slice(0,7)&&data.readings.length<2){m=next.slice(0,7);viewYear=+m.slice(0,4);}
  const input=$('#entry-form input[name=date]');
  input.max=next;
  if(input.value===today)input.value=next;
  today=next;
  input.dispatchEvent(new Event('input',{bubbles:true}));
  render();
}
window.addEventListener('storage',e=>{
  if(e.key===key||!e.key){close();load();render();toast('A napló másik lapon frissült.');}
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)rollDay();});
setInterval(rollDay,60000);
window.addEventListener('hashchange',()=>{readSeed();setMonth(latestMonth());});
load();readSeed();m=latestMonth();viewYear=+m.slice(0,4);render();
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
