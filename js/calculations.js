/* ==========================================================================
   CALCULATIONS (mirror the formulas in PLUMBING CONSTRUCTION.xlsm)
   ========================================================================== */
/* Labor rates for a job: its own local's rates when set (a change order uses its original bid's), else Rates & settings. */
function jobRates(job){
  const s = Store.settings, own = job && (job.rates || (job.parentId && (Store.get(job.parentId)||{}).rates));
  return own ? {name:own.name, list:own.list, ins:own.ins, custom:true} : {name:'Standard rates', list:s.laborRates, ins:s.insuranceTaxes, custom:false};
}
function rateFor(cls, job){
  const s = Store.settings, list = jobRates(job).list, r = list.find(x=>x.cls===cls);
  if(!r) return {st:0,ot:0,hw:0};
  let st = r.st;
  if(st==null){ const j = list.find(x=>x.cls==='Journeyman'); st = (r.pctJ||0)*(j?j.st:0); }
  return {st, ot: st*s.otMultiplier, dt: st*DT_MULT, hw: r.hw||0};
}
const DT_MULT = 2;            // double time pays twice the straight wage; H&W and insurance work as on any other hour
function laborLine(l, job){
  const r = rateFor(l.cls, job), wage = l.timeType==='Overtime' ? r.ot : l.timeType==='Double Time' ? r.dt : r.st, h = +l.hours||0;
  return {wage, hw:r.hw, cost: h*wage*(1+jobRates(job).ins) + h*r.hw};
}
function travelLine(t){
  const s = Store.settings, hotel=(+t.nights||0)*s.hotelRate, pd=(+t.days||0)*s.perDiem;
  return {hotel, pd, total: hotel+pd};
}
/* Payment & performance bond – same formula as the CALCULATION sheet in the
   2026 RECAP workbook:
     2.5% on the first $100k, 1.5% from $100k to $500k, 1.0% above $500k,
     each tier grossed up by its own rate (x1.025 / x1.015 / x1.01).
   $200,000 -> 2,500 + 1,560 + 0 = 4,060                                      */
const MILLER_ACT = 150000;   // the bond (and its premium) only applies above this
// v0.87: no 'federal job' question anywhere. j.federal is kept as the stored key, but it now only means
// 'add the payment & performance bond', set by hand in Bid information. New jobs start with it off.
const bondApplies = (j, amount) => j.federal && amount > MILLER_ACT;
function bondFor(B){
  B = +B||0; if(B<=0) return {lines:[], total:0};
  const t1 = B<=100000 ? 0.025*B*1.025 : 2500;
  const t2 = B<=100000 ? 0 : (B<=500000 ? (B-100000)*0.015*1.015 + 2500*0.015 : 6000);
  const t3 = B>500000 ? (B-500000)*0.01*1.01 + 8500*0.01 : 0;
  const lines = [{label:'Amount at 2.5%', amt:t1},{label:'Amount at 1.5%', amt:t2},{label:'Amount at 1.0%', amt:t3}];
  return {lines, total:t1+t2+t3};
}

/* Bid build-up – follows the Install Recap sheet:
   I.   Material: supplier quotes + consumables ($/MH) + sales tax, then O&P
   II.  Labor: hours x rate, H&W, insurance & taxes, clean-up
   III. Job expenses: tool & truck ($/day per foreman) + other expenses
        (labor + expenses) get O&P
   IV.  Subcontracts: Action depts at cost, outside subs + O&P
   Total less bond -> + bond (if turned on) -> total with bond                     */
function rentalLine(r){ return (+r.qty||1)*(+r.rate||0)*(+r.dur||0) + (+r.freight||0); }
const FOREMAN = new Set(['General Foreman','Foreman']);
function bidBuild(j){
  const m = j.markup, s = Store.settings;
  const q = j.quotes.filter(x=>x.use!=='No');
  const equip = q.filter(x=>x.cat==='Equipment').reduce((a,x)=>a+(+x.amount||0),0);
  const pvf   = q.filter(x=>x.cat!=='Equipment').reduce((a,x)=>a+(+x.amount||0),0);
  // escalation man-hours (recap row 37): paid at the escalation rate, carry journeyman H&W, count for consumables
  const escH = +m.escHours||0, escRate = m.escRate==null ? DEFAULT_SETTINGS.recap.escRate : (+m.escRate||0);
  const hwHours = j.estLabor.filter(l=>l.cls!=='Helper').reduce((a,l)=>a+(+l.hours||0),0) + escH;
  const consumables = (+m.consumablesLump||0) > 0 ? +m.consumablesLump : (+m.consumablesPerMH||0) * hwHours;
  const matSub = equip + pvf + consumables, tax = matSub*(+m.salesTax||0)/100;
  const matCost = matSub + tax, matOP = matCost*(+m.matOP||0)/100, matPrice = matCost + matOP;

  const hours = j.estLabor.reduce((a,l)=>a+(+l.hours||0),0);
  const escalation = escH ? escH*escRate*(1+jobRates(j).ins) + escH*rateFor('Journeyman', j).hw : 0;
  const labBase = j.estLabor.reduce((a,l)=>a+laborLine(l,j).cost,0) + escalation;
  const cleanup = labBase*(+m.cleanup||0)/100, labCost = labBase + cleanup;

  const fmHours = j.estLabor.filter(l=>FOREMAN.has(l.cls)).reduce((a,l)=>a+(+l.hours||0),0);
  const toolTruck = fmHours/8*(+m.toolTruckPerDay||0);
  const otherExp = j.estOther.reduce((a,o)=>a+(+o.amount||0),0);
  // the recap carries a standing inter office expense ($200) on every job
  const interOffice = m.interOffice==null ? DEFAULT_SETTINGS.recap.interOffice : (+m.interOffice||0);
  const expenses = toolTruck + interOffice + otherExp;
  const labExpOP = (labCost+expenses)*(+m.labOP||0)/100;
  const labExpPrice = labCost + expenses + labExpOP;

  const sel = j.subs.filter(x=>x.status==='Selected');
  const actionDepts = sel.filter(x=>x.type==='Action dept').reduce((a,x)=>a+(+x.amount||0),0);
  const outside = sel.filter(x=>x.type!=='Action dept').reduce((a,x)=>a+(+x.amount||0),0);
  const rentals = j.rentals.filter(x=>x.use!=='No').reduce((a,x)=>a+rentalLine(x),0);
  const subOP = (outside+rentals)*(+m.subOP||0)/100, subPrice = actionDepts + outside + rentals + subOP;

  const price = matPrice + labExpPrice + subPrice;
  const bond = bondApplies(j, price) ? bondFor(price) : {lines:[], total:0};
  return {equip, pvf, consumables, tax, matCost, matOP, matPrice, hours, escH, escRate, escalation, labCost, cleanup, toolTruck, interOffice, otherExp, expenses, labExpOP, labExpPrice,
          actionDepts, outside, rentals, subOP, subPrice, price, bond, suggested: price + bond.total,
          // simple rollups used by the tab footers
          mat: equip+pvf, subs: actionDepts+outside, lab: labCost, other: expenses};
}
/* Linked change orders: a job can be attached to another job as a change
   order (job.parentId). It keeps its own bid builder; its bid total rolls into
   the parent's CO total, with its status mapped to a CO status.             */
/* v1.21 A change order's number (CO 1, CO 2 on the job's tabs) is its place in this list. The place used to be wherever the job
   sat in the app's list in memory: a new one went in front as CO 1 and pushed the rest down, until the app was opened again and
   the server's order (by saved id) took over. Now the order is fixed:
     - change orders saved before v1.21 carry no coAt and keep the order the app opens with today, by their saved id;
     - one added from v1.21 on is stamped with the time it became a change order (coAt) and goes after them.
   So adding one never renumbers the others, and every device shows the same numbers. Nothing saved is rewritten. */
const coDocId = j => encodeURIComponent(String(j.id)).replace(/\./g,'%2E');           // the id as the server sorts it (Cloud.enc)
const coOrder = (a, b) => ((+a.coAt||0) - (+b.coAt||0)) || (coDocId(a) < coDocId(b) ? -1 : coDocId(a) > coDocId(b) ? 1 : 0);
const childrenOf = id => Store.jobs.filter(x=>x.parentId===id).sort(coOrder);
const coStamp = pid => Math.max(Date.now(), ...childrenOf(pid).map(c=>(+c.coAt||0) + 1));   // always after the ones already there, whatever this device's clock says
const parentOf = j => j.parentId ? Store.get(j.parentId) : null;
const isChild = j => !!parentOf(j);
const topJobs = () => Store.jobs.filter(j=>!isChild(j));
const coStatus = k => k==='Awarded' ? 'Approved' : (k==='Lost'||k==='No Bid') ? 'Rejected' : 'Pending';
function totals(j){
  const co   = j.changeOrders.filter(c=>c.status!=='Rejected').reduce((a,c)=>a+(+c.amount||0),0)
             + childrenOf(j.id).filter(c=>coStatus(c.bidStatus)!=='Rejected').reduce((a,c)=>a+(+c.bidTotal||0),0);
  // costs logged on linked change-order jobs count against the main job too,
  // because their amounts are part of its revised total
  const fam  = [j, ...childrenOf(j.id)];
  const matOf = x => x.materials.reduce((a,m)=>a+(+m.cost||0),0);
  const mat  = fam.reduce((a,x)=>a+matOf(x),0);
  const coMat = mat - matOf(j);
  const lh   = fam.reduce((a,x)=>a+x.labor.reduce((b,l)=>b+(+l.hours||0),0),0);
  const lab  = fam.reduce((a,x)=>a+x.labor.reduce((b,l)=>b+laborLine(l,x).cost,0),0);
  const trav = fam.reduce((a,x)=>a+x.travel.reduce((b,t)=>b+travelLine(t).total,0),0);
  const revised = (+j.bidTotal||0) + co;
  // bond on: the bond premium is a real cost against the contract
  const bond = bondApplies(j, revised) ? bondFor(revised).total : 0;
  return {co, revised, mat, coMat, lh, lab, trav, bond, remaining: revised-mat-lab-trav-bond};
}
