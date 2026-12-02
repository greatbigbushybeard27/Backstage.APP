/* V71.59: one authoritative crew scheduling resolver and safe booking guards.
   Existing staffCalendar and staffRequests records remain the persisted source data.
   This layer centralises interpretation; it does not bulk-delete or rewrite history. */
(function(){
 'use strict';
 const rows=()=>Array.isArray(data.staffCalendar)?data.staffCalendar:(data.staffCalendar=[]);
 const requests=()=>Array.isArray(data.staffRequests)?data.staffRequests:[];
 const people=()=>Array.isArray(data.users)?data.users:[];
 const keyDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s);
 const dayDate=s=>new Date(String(s)+'T12:00:00');
 const employment=p=>{
  const vals=[p?.staffType,p?.employmentType,p?.employmentCategory,p?.crewType].filter(v=>v!==undefined&&v!==null).map(v=>String(v).trim().toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' '));
  if(vals.some(v=>['casual','part time','parttime','part time crew'].includes(v)))return 'Part Time Crew';
  if(vals.some(v=>['regular crew','full time','fulltime','full time crew'].includes(v)))return 'Regular Crew';
  // Preserve the established V71.53 legacy default for existing profiles.
  return 'Regular Crew';
 };
 function isBookedRow(row){
  if(!row||row.kind!=='Shift'||row.confirmed===false)return false;
  const terminal=['declined','withdrawn','cancelled','canceled','rejected'];
  if(terminal.includes(String(row.status||'').toLowerCase()))return false;
  if(row.requestId){
   const req=requests().find(r=>String(r.id)===String(row.requestId));
   const accepted=!!req&&(req.applications||[]).some(a=>String(a.userId)===String(row.userId)&&String(a.status||'').toLowerCase()==='accepted');
   // Older confirmed request rows remain valid if the request record was archived.
   return accepted||(!req&&row.confirmed===true&&String(row.status||'').toLowerCase()==='accepted');
  }
  // Director-entered legacy Shift rows without a request link remain bookings.
  return true;
 }
 function stateFor(person,date){
  if(!person||!person.id||!keyDate(date))return 'none';
  const dayRows=rows().filter(r=>String(r.userId)===String(person.id)&&keyDate(r.startDate)&&keyDate(r.endDate)&&r.startDate<=date&&r.endDate>=date);
  if(dayRows.some(isBookedRow))return 'booked';
  if(dayRows.some(r=>['Unavailable','Holiday','Day Off'].includes(r.kind)))return 'unavailable';
  if(dayRows.some(r=>r.kind==='Available'))return 'available';
  const weekday=dayDate(date).getDay();
  return employment(person)==='Regular Crew'&&weekday>=1&&weekday<=5?'available':'none';
 }
 function canAccept(person,request){
  if(!person||!request||!keyDate(request.startDate)||!keyDate(request.endDate)||request.endDate<request.startDate)return false;
  let d=dayDate(request.startDate),end=dayDate(request.endDate),guard=0;
  while(d<=end&&guard++<370){
   const k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
   const state=stateFor(person,k);
   if(state==='booked'||state==='unavailable'||state==='none')return false;
   d.setDate(d.getDate()+1);
  }
  return guard<=370;
 }
 function dedupeRequestRows(requestId,userId){
  // Remove only exact duplicate rows for the same accepted request/person/range.
  // Availability and unrelated historical records are untouched.
  const seen=new Set();let changed=false;
  data.staffCalendar=rows().filter(r=>{
   if(String(r.requestId)!==String(requestId)||String(r.userId)!==String(userId)||r.kind!=='Shift')return true;
   const k=[r.startDate,r.endDate,r.kind].join('|');
   if(seen.has(k)){changed=true;return false;}seen.add(k);return true;
  });
  if(changed){if(typeof persist==='function')persist();else if(typeof saveData==='function')saveData();}
 }
 window.BackstageCrewScheduleV159={version:'V71.59',isBookedRow,stateFor,canAccept,employment,dedupeRequestRows};
 window.isAcceptedCrewBookingV751=isBookedRow;
 // The direct-accept workflow must pass the same availability test as the calendar.
 const oldAccept=window.acceptCrewRequestV745;
 if(typeof oldAccept==='function'&&!oldAccept.__v159){
  const wrapped=function(id){
   const user=typeof currentUser==='function'?currentUser():null,req=requests().find(r=>String(r.id)===String(id));
   if(user&&req&&!canAccept(user,req))return alert('This shift overlaps an existing booking, an unavailable day, or a day you have not marked available. Check your crew calendar first.');
   const result=oldAccept.apply(this,arguments);
   if(user&&req)dedupeRequestRows(req.id,user.id);
   return result;
  };wrapped.__v159=true;window.acceptCrewRequestV745=wrapped;
 }
 // Director acceptance uses the same conflict check, preventing double-booking by override.
 const oldReview=window.reviewStaffApplication;
 if(typeof oldReview==='function'&&!oldReview.__v159){
  const wrapped=function(reqId,appId,decision){
   const canManageSchedule=typeof hasPermission==='function'?hasPermission('crew.schedule'):(typeof isDirector==='function'&&isDirector());
   if(decision==='Accept'&&canManageSchedule){
    const req=requests().find(r=>String(r.id)===String(reqId));
    const app=req&&(req.applications||[]).find(a=>String(a.id)===String(appId));
    const person=app&&people().find(p=>String(p.id)===String(app.userId));
    if(req&&app&&person&&!canAccept(person,req))return alert('This crew member is already booked, unavailable, or has not marked every day available. Their calendar has not been changed.');
   }
   const result=oldReview.apply(this,arguments);
   if(decision==='Accept'){
    const req=requests().find(r=>String(r.id)===String(reqId));
    const app=req&&(req.applications||[]).find(a=>String(a.id)===String(appId));
    if(req&&app)dedupeRequestRows(req.id,app.userId);
   }
   return result;
  };wrapped.__v159=true;window.reviewStaffApplication=wrapped;
 }
 // Keep all existing render entry points, but refresh them after the central resolver loads.
 try{if(typeof window.renderStaffCalendar==='function')window.renderStaffCalendar();}catch(e){console.warn('Crew schedule refresh',e);}
})();
