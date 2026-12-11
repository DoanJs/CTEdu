const assert=require('node:assert/strict');
const {calculate,defaultWeekdays}=require('../lib/finance/calculation');
const v=(version,effectiveFrom,fee=150000)=>({version,effectiveFrom,fee,dailyMinutes:60,billingMode:'hourly',mode:'individual',boardingFee:0});
const a=calculate('2027-01',defaultWeekdays,[v(1,'2026-12-01')],[{date:'2026-12-01',status:'present'}]);assert.equal(a.plannedDays,21);assert.equal(a.previousPlannedDays,23);assert.equal(a.previousAbsentDays,22);
const b=calculate('2027-01',[1,3,5],[v(1,'2026-12-01'),v(2,'2026-12-16',180000)],[{date:'2026-12-01',status:'present'}]);assert.equal(b.previousPlannedDays,13);assert.equal(b.previousAttendedDays,0);assert.equal(b.plannedDays,13);assert.equal(b.absenceItems.find(x=>x.date==='2026-12-16').dailyRate,180000);
const c=calculate('2027-01',defaultWeekdays,[v(1,'2026-12-10')],[]);assert.equal(c.previousPlannedDays,16);assert.equal(c.unmarkedDays.length,16);
assert.equal(calculate('2027-01',[0,6],[v(1,'2026-12-01')],[]).plannedDays,10);
assert.equal(calculate('2027-01',[1],[{...v(1,'2026-12-01'),dailyMinutes:90}],[]).tuitionItems[0].dailyRate,225000);
assert.throws(()=>calculate('2027-01',[1],[{...v(1,'2026-12-01'),billingMode:'monthly'}],[]));
for(const start of ['2026-12-09','2026-12-10','2026-12-11']){const r=calculate('2026-12',defaultWeekdays,[v(1,start)],[]);assert.equal(r.plannedDays,23);assert.equal(r.grossAmount,3450000);assert.equal(r.previousPlannedDays,0);}
for(const [week,n] of [[[1,3,5],13],[[2,4,6],14],[[0,6],8]])assert.equal(calculate('2026-12',week,[v(1,'2026-12-10')],[]).plannedDays,n);
const mixed=calculate('2026-12',defaultWeekdays,[v(1,'2026-12-10'),v(2,'2026-12-16',180000)],[]);assert.equal(mixed.tuitionItems.find(x=>x.date==='2026-12-01').dailyRate,150000);assert.equal(mixed.tuitionItems.find(x=>x.date==='2026-12-16').dailyRate,180000);
assert.throws(()=>calculate('2026-12',defaultWeekdays,[v(1,'2027-01-01')],[]));
assert.throws(()=>calculate('2026-12',defaultWeekdays,[],[]));
console.log('15 fee engine scenarios passed');
