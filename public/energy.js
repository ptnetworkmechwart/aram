'use strict';
// Minden dátum nap végi állást jelöl. Egész UTC-napokkal a nyári időszámítás sem torzít.
const Energy = (() => {
  const ms = 86400000;
  const day = date => Date.parse(date+'T00:00:00Z') / ms;
  const iso = n => new Date(n*ms).toISOString().slice(0,10);
  const year = n => new Date(n*ms).getUTCFullYear();
  const month = n => iso(n).slice(0,7);
  const monthStart = m => day(m+'-01');
  const monthEnd = m => Date.UTC(+m.slice(0,4), +m.slice(5), 0)/ms;
  const shift = (m,step) => month(Date.UTC(+m.slice(0,4), +m.slice(5)-1+step, 1)/ms);
  const valid = date => typeof date==='string' && /^\d{4}-\d\d-\d\d$/.test(date) &&
    date>='1900-01-01' && date<='2199-12-31' && Number.isFinite(day(date)) && iso(day(date))===date;
  const anniversary = (a,y) => {
    const m=y+iso(a).slice(4,7);
    return Math.min(monthStart(m)+Number(iso(a).slice(8))-1,monthEnd(m));
  };
  const clean = n => Math.round(n*1e8)/1e8;
  const numeric = n => Number.isFinite(n) && n>=0 && n<1e9 && Math.abs(n*1000-Math.round(n*1000))<0.0002;
  function verify(s) {
    if (!s || s.version!==1 || !numeric(s.monthly) || s.monthly<=0 ||
        !['calendar','meter'].includes(s.mode) || !Array.isArray(s.readings) || !Array.isArray(s.bills)) {
      throw Error('A fájl nem érvényes Áramnapló-mentés.');
    }
    const readings=s.readings.map(r=>{
      if (!r||!valid(r.date)||!numeric(r.value)||typeof r.annual!=='boolean') throw Error('Érvénytelen leolvasás.');
      return {date:r.date,value:r.value,annual:r.annual};
    }).sort((a,b)=>a.date.localeCompare(b.date));
    readings.forEach((r,i)=>{
      if (!i) return;
      const prev=readings[i-1];
      if (r.date===prev.date) throw Error('Erre a napra már van állás. A naplóban módosíthatod.');
      if (r.value<prev.value) throw Error('Az óraállás nem csökkenhet. Ellenőrizd a dátumot és az értéket.');
    });
    const bills=s.bills.map(b=>{
      if (!b||!valid(b.start)||!valid(b.end)||b.end<b.start||!numeric(b.open)||!numeric(b.close)||b.open>b.close) {
        throw Error('Ellenőrizd az időszakot és a két számlázott óraállást.');
      }
      return {start:b.start,end:b.end,open:b.open,close:b.close};
    }).sort((a,b)=>a.start.localeCompare(b.start));
    if (bills.some((b,i)=>i && bills[i-1].end>=b.start)) throw Error('Ez az időszak átfed egy már rögzített számlával.');
    let next=null;
    if(s.next) {
      if(!valid(s.next.start)||!valid(s.next.end)||s.next.start>s.next.end) throw Error('A várható leolvasási időszak hibás.');
      next={start:s.next.start,end:s.next.end};
    }
    return {version:1,monthly:s.monthly,mode:s.mode,readings,bills,next};
  }
  function model(state) {
    const list=state.readings.map(r=>({...r,t:day(r.date)}));
    const first=list[0],last=list.at(-1),anchors=list.filter(r=>r.annual);
    // A számlán szereplő becslés sosem kerül a mért pontok közé.
    function at(t) {
      if (!first || t<first.t || t>last.t) return null;
      let lo=0,hi=list.length-1;
      while(lo<hi) {
        const mid=Math.floor((lo+hi)/2);
        if(list[mid].t<t) lo=mid+1; else hi=mid;
      }
      const right=list[lo];
      if (right.t===t) return {n:right.value,exact:true};
      const left=list[lo-1];
      return {n:left.value+(right.value-left.value)*(t-left.t)/(right.t-left.t),exact:false};
    }
    // A számlázott napok mindkét oldalon beletartoznak. Az első nap előtti este a nyitóállás.
    function usage(start,end) {
      if(list.length<2) return null;
      const a=Math.max(start-1,first.t), b=Math.min(end,last.t);
      if(b<=a) return null;
      const from=at(a),to=at(b),days=b-a,amount=clean(to.n-from.n);
      return {start:a+1,end:b,days,amount,avg:amount/days,from,to,
        exact:from.exact&&to.exact,full:a===start-1&&b===end,missingStart:a!==start-1};
    }
    function monthly(m) {return usage(monthStart(m),monthEnd(m));}
    function bill(b) {
      const start=day(b.start),end=day(b.end);
      const measured=usage(start,end), invoiced=clean(b.close-b.open);
      const from=at(start-1),to=at(end);
      return {from,to,measured,invoiced,difference:measured?.full?clean(measured.amount-invoiced):null,
        closingDiff:to?clean(to.n-b.close):null};
    }
    function bounds(ref) {
      const anchor=state.mode==='meter'?anchors.filter(a=>a.t<=ref).at(-1):null;
      if (!anchor) return {start:day(year(ref)+'-01-01')-1, end:day(year(ref)+'-12-31'),calendar:true,planned:false};
      const nextReal=anchors.find(a=>a.t>ref);
      // A pontos éves leolvasás felülírja az évfordulón alapuló tervet.
      if(nextReal && nextReal.t-anchor.t<=450) return {start:anchor.t,end:nextReal.t,calendar:false,planned:false};
      let y=year(ref);
      if (anniversary(anchor.t,y)>ref) y--;
      const start=anniversary(anchor.t,y);
      const end=nextReal && nextReal.t-start<=450 ? nextReal.t : anniversary(anchor.t,y+1);
      return {start,end,calendar:false,planned:nextReal?.t!==end};
    }
    function annual(ref) {
      const period=bounds(ref);
      const {start,end}=period;
      const limit=state.monthly*12;
      const base=at(start);
      const u=usage(start+1,ref);
      const done=Math.min(last?.t??ref,ref);
      const zero=base&&done===start;
      const amount=u?.amount??(zero?0:null);
      const complete=!!base && amount!==null;
      const seen=amount===null?null:done;
      const balance=complete?clean(limit-amount):null;
      const remainingDays=complete?end-seen:null;
      const reserve=complete?clean(limit*(seen-start)/(end-start)-amount):null;
      const rate=remainingDays>0 ? Math.max(0,balance)/remainingDays:null;
      const chunks=[];
      if (rate!==null) {
        for(let i=seen+1;i<=end;){
          const stop=Math.min(end,monthEnd(month(i)));
          chunks.push({start:i,end:stop,allowance:rate*(stop-i+1)});
          i=stop+1;
        }
      }
      return {...period,limit,seen,amount,complete,base,exact:zero||!!u?.exact,
        covered:u,balance,reserve,remainingDays,rate,chunks};
    }
    function forecast(end) {
      if (list.length<2||end<last.t) return null;
      const recent=usage(last.t-29,last.t);
      return {avg:recent.avg,days:recent.days,amount:recent.avg*(end-last.t)};
    }
    return {first,last,list,anchors,at,usage,monthly,bill,bounds,annual,forecast};
  }
  return {day,iso,year,month,monthStart,monthEnd,valid,shift,clean,verify,model};
})();
if(typeof module!=='undefined') module.exports=Energy;
