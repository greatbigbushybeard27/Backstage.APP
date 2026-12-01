/* V71.46: restore roster-style crew calendar and add an individual profile calendar. */
(function(){
'use strict';
let rosterView='week', rosterDate=new Date(); rosterDate.setHours(12,0,0,0);
let personalDate=new Date(); personalDate.setHours(12,0,0,0);
const pad=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=s=>new Date(s+'T12:00:00');
const fmt=d=>d.toLocaleDateString('en-GB',{day:'numeric',month:'short'});
const allUsers=()=>((data.users||[]).filter(x=>x&&x.id&&String(x.name||'').trim().toLowerCase()!=='backstage crew'));
const getState=(person,k)=>{
 const records=(data.staffCalendar||[]).filter(x=>String(x.userId)===String(person.id)&&x.startDate<=k&&x.endDate>=k);
 if(records.some(x=>window.isAcceptedCrewBookingV751(x)))return 'available';
 if(records.some(x=>['Holiday','Unavailable','Day Off'].includes(x.kind)))return 'unavailable';
 const values=[person.staffType,person.employmentType,person.employmentCategory,person.crewType].filter(v=>v!=null).map(v=>String(v).trim().toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' '));
 const partTime=values.some(v=>['casual','part time','parttime','part time crew'].includes(v));
 const regular=!partTime&&values.some(v=>['regular crew','full time','fulltime','full time crew'].includes(v));
 if(regular&&parse(k).getDay()>0&&parse(k).getDay()<6)return 'available';
 if(records.some(x=>x.kind==='Available'&&(x.source==='manual'||x.source==='crew-manual')))return 'available';
 return 'none';
};
function visibleDates(view,date){
 let start=new Date(date),count=1;
 if(view==='week'){start.setDate(start.getDate()-((start.getDay()+6)%7));count=7;}
 if(view==='month'){start=new Date(date.getFullYear(),date.getMonth(),1,12);count=new Date(date.getFullYear(),date.getMonth()+1,0).getDate();}
 return Array.from({length:count},(_,i)=>{const d=new Date(start);d.setDate(start.getDate()+i);return d;});
}
function shiftRoster(n){const unit=rosterView==='day'?'Date':rosterView==='week'?'Date':'Month';const amount=rosterView==='week'?7:n; if(unit==='Month')rosterDate=new Date(rosterDate.getFullYear(),rosterDate.getMonth()+n,1,12);else{rosterDate=new Date(rosterDate);rosterDate.setDate(rosterDate.getDate()+amount*n);}window.renderStaffCalendar();}
window.setStaffCalendarView=function(v){if(['day','week','month'].includes(v)){rosterView=v;window.renderStaffCalendar();}};
window.staffCalendarToday=function(){rosterDate=new Date();rosterDate.setHours(12,0,0,0);window.renderStaffCalendar();};
window.staffCalMove=function(n){shiftRoster(n);};
window.renderStaffCalendar=function(){
 const host=document.getElementById('staffCalendar'),u=typeof currentUser==='function'?currentUser():null;if(!host)return;
 if(!u){host.innerHTML='<div class="card">No crew profile is available on this device.</div>';return;}
 const isMgr=typeof window.isDirector==='function'&&window.isDirector();
 const filter=window._v746StaffFilter||'All Staff';
 const people=allUsers().filter(p=>filter==='All Staff'||(typeof staffType==='function'?staffType(p):p.staffType)===filter);
 const visible=isMgr?people:people.filter(p=>String(p.id)===String(u.id));
 const dates=visibleDates(rosterView,rosterDate), first=dates[0],last=dates[dates.length-1];
 const title=rosterView==='day'?first.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'}):rosterView==='week'?`${fmt(first)} – ${fmt(last)} ${last.getFullYear()}`:first.toLocaleDateString('en-GB',{month:'long',year:'numeric'});
 const firstNames={};allUsers().forEach(p=>{const n=String(p.name||'Crew').trim().split(/\s+/)[0].toLowerCase();firstNames[n]=(firstNames[n]||0)+1;});
 const displayName=p=>{const a=String(p.name||'Crew').trim().split(/\s+/);return firstNames[(a[0]||'').toLowerCase()]>1&&a[1]?a[0]+' '+a[1][0].toUpperCase():a[0]||'Crew';};
 const columns=rosterView==='month'?dates.length:dates.length;
 const rows=visible.map(person=>{
  const cells=dates.map(d=>{const k=key(d),state=getState(person,k);const label=state==='available'?'Working':state==='unavailable'?'Unavailable':'';const cls=state==='available'?'available':state==='unavailable'?'unavailable':'empty';const hasNote=(data.staffCalendarNotes||[]).some(n=>String(n.userId)===String(person.id)&&n.date===k&&String(n.text||'').trim());return `<button class="v746-cell ${cls}" data-calendar-date="${k}" title="${displayName(person)} · ${k} · ${label||'Not scheduled'}${hasNote?' · Has note':''}" onclick="crewRosterAvailabilityV748('${person.id}','${k}')"><span>${rosterView==='month'?d.getDate():''}</span>${hasNote?'<i class="v748-note-dot"></i>':''}</button>`;}).join('');
  return `<div class="v746-person-row" data-crew-profile-id="${person.id}"><div class="v746-person-name"><b>${displayName(person)}</b></div><div class="v746-track ${rosterView}">${cells}</div></div>`;
 }).join('');
 const headings=dates.map(d=>`<span>${rosterView==='month'?d.toLocaleDateString('en-GB',{weekday:'short'}):d.toLocaleDateString('en-GB',{weekday:'short',day:'numeric'})}</span>`).join('');
 host.innerHTML=`<style>
 #staffCalendar .v746-toolbar{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}
 #staffCalendar .v746-views{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:10px 0 12px}
 #staffCalendar .v746-views button{padding:9px 12px!important;min-width:0;font-size:12px!important;white-space:nowrap}
 #staffCalendar .v746-views label{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
 #staffCalendar .v746-views input[type=date]{width:145px;min-width:0;padding:8px!important;font-size:12px!important}
 #staffCalendar .v746-filters{display:flex;gap:6px;overflow-x:auto;white-space:nowrap;padding:2px 0 8px;margin:4px 0 8px}
 #staffCalendar .v746-filters button{flex:0 0 auto;padding:8px 11px!important;font-size:12px!important}
 #staffCalendar .v746-roster-scroll{overflow-x:auto;max-width:100%;padding-bottom:6px}
 @media(max-width:600px){#staffCalendar .v746-toolbar{align-items:flex-start}#staffCalendar .v746-toolbar .actions{width:100%;justify-content:space-between}#staffCalendar .v746-views{gap:5px}#staffCalendar .v746-views label{width:100%}#staffCalendar .v746-views input[type=date]{flex:1;max-width:220px}#staffCalendar .v746-head span{font-size:9px}#staffCalendar .v746-person-name b{font-size:12px}#staffCalendar .v746-cell{height:40px;font-size:8px}}
 #staffCalendar .v746-views button.active{background:#285c3e;border-color:#4d9568;color:#fff}
 #staffCalendar .v746-scroll{overflow-x:auto;max-width:100%;padding-bottom:8px}
 #staffCalendar .v746-grid{min-width:${rosterView==='month'?'900px':rosterView==='week'?'0':'0'}}
 #staffCalendar .v746-head,#staffCalendar .v746-person-row{display:grid;grid-template-columns:82px minmax(0,1fr);gap:6px;align-items:stretch}
 #staffCalendar .v746-head{margin:12px 0 5px}
 #staffCalendar .v746-head .v746-days{display:grid;grid-template-columns:repeat(${columns},minmax(${rosterView==='month'?'24px':'0'},1fr));gap:3px}
 #staffCalendar .v746-head span{text-align:center;font-size:10px;color:var(--backstage-muted);font-weight:800;white-space:nowrap}
 #staffCalendar .v746-person-row{padding:5px 0;border-bottom:1px solid var(--backstage-border)}
 #staffCalendar .v746-person-name{position:sticky;left:0;z-index:2;background:var(--backstage-panel);display:flex;align-items:center;padding-right:4px;min-width:0}
 #staffCalendar .v746-person-name b{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 #staffCalendar .v746-track{display:grid;grid-template-columns:repeat(${columns},minmax(${rosterView==='month'?'24px':'0'},1fr));gap:3px}
 #staffCalendar .v746-cell{min-width:0;height:43px;padding:2px 1px;border-radius:6px;border:1px solid #343434;background:#171717;color:var(--backstage-text);font-size:9px;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden}
 #staffCalendar .v746-track.day .v746-cell{height:55px}
 #staffCalendar .v746-track.month .v746-cell{height:36px;font-weight:800}
 #staffCalendar .v746-cell small{font-size:8px;font-weight:500}
 #staffCalendar .v746-cell.available{background:rgba(42,125,75,.32);border-color:#438b5d}
 #staffCalendar .v746-cell.unavailable{background:rgba(160,55,55,.32);border-color:#a94c4c}
 #staffCalendar .v746-cell.booked{background:rgba(42,125,75,.32);border-color:#438b5d}
 #staffCalendar .v746-cell.db-shift{background:rgba(42,125,75,.32)!important;border:2px solid #145c3b!important;color:#fff!important;position:relative;box-shadow:inset 0 0 0 1px rgba(20,92,59,.35)}
 #staffCalendar .v746-cell.db-shift .db-shift-mark{display:block;font-size:11px;line-height:1;font-weight:900;color:#e8f4eb;margin-top:2px}
 #staffCalendar .v746-legend{display:flex;gap:14px;flex-wrap:wrap;margin-top:12px;font-size:12px}
 #staffCalendar .v746-legend i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:5px;vertical-align:-2px}
 #staffCalendar input[type=date]{max-width:170px}
 </style>
 <div class="card"><div class="v746-toolbar"><div><h2 style="margin:0">📅 Crew Calendar</h2><p class="muted">Crew roster and availability.</p></div><div class="actions"><button class="secondary" onclick="staffCalMove(-1)">‹</button><b>${title}</b><button class="secondary" onclick="staffCalMove(1)">›</button></div></div>
 <div class="v746-views">${['day','week','month'].map(v=>`<button class="${rosterView===v?'active':'secondary'}" onclick="setStaffCalendarView('${v}')">${v[0].toUpperCase()+v.slice(1)}</button>`).join('')}<button class="secondary" onclick="staffCalendarToday()">Today</button><label class="small">Go to date <input lang="en-GB" type="date" value="${key(rosterDate)}" onchange="window.setStaffCalendarDateV746(this.value)"></label></div>
 ${isMgr?`<div class="v746-filters">${['All Staff','Regular Crew','Part Time Crew'].map(v=>`<button class="${filter===v?'active':'secondary'}" onclick="window.setStaffCalendarFilterV746('${v}')">${v}</button>`).join('')}</div>`:''}
 <div class="v746-scroll v746-roster-scroll"><div class="v746-grid"><div class="v746-head"><span>Crew member</span><div class="v746-days">${headings}</div></div>${rows||'<p class="muted">No crew match this filter.</p>'}</div></div>
 <div class="v746-legend"><span><i style="background:#438b5d"></i>Working</span><span><i style="background:#a94c4c"></i>Unavailable</span><span><i style="background:#171717;border:1px solid #444"></i>Not scheduled</span></div>
 <p class="small muted">Select a date in your own row to change availability. Regular Crew are automatically available Monday to Friday.</p></div>`;
};
window.setStaffCalendarDateV746=function(v){if(!v)return;rosterDate=parse(v);window.renderStaffCalendar();};
window.setStaffCalendarFilterV746=function(v){window._v746StaffFilter=v;window.renderStaffCalendar();};
function renderPersonalCalendar(){
 const host=document.getElementById('crewPersonalCalendarV746'),u=typeof currentUser==='function'?currentUser():null;if(!host||!u)return;
 const first=new Date(personalDate.getFullYear(),personalDate.getMonth(),1,12),offset=(first.getDay()+6)%7,count=new Date(personalDate.getFullYear(),personalDate.getMonth()+1,0).getDate();
 const cells=Array(offset).fill('<div class="v746-pempty"></div>');
 for(let n=1;n<=count;n++){const d=new Date(personalDate.getFullYear(),personalDate.getMonth(),n,12),k=key(d),state=getState(u,k),cls=state==='available'?'available':state==='unavailable'?'unavailable':state==='booked'?'booked':'empty',label='';cells.push(`<button class="v746-pday ${cls}" onclick="crewRosterAvailabilityV748('${u.id}','${k}')"><b>${n}</b></button>`);}
 host.innerHTML=`<style>#crewPersonalCalendarV746 .v746-pgrid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}#crewPersonalCalendarV746 .v746-pday{min-width:0;min-height:48px;padding:3px;border:1px solid var(--backstage-border);border-radius:6px;background:var(--backstage-panel-2);color:var(--backstage-text)}#crewPersonalCalendarV746 .v746-pday b,#crewPersonalCalendarV746 .v746-pday small{display:block}#crewPersonalCalendarV746 .v746-pday small{font-size:8px}#crewPersonalCalendarV746 .available{background:rgba(42,125,75,.32);border-color:#438b5d}#crewPersonalCalendarV746 .unavailable{background:rgba(160,55,55,.32);border-color:#a94c4c}#crewPersonalCalendarV746 .booked{background:rgba(42,125,75,.32);border-color:#438b5d}#crewPersonalCalendarV746 .v746-pempty{min-height:1px}</style><div class="section-head"><div><h3 style="margin:0">🗓️ My Availability Calendar</h3><p class="muted small">Your personal availability and confirmed shifts.</p></div><div class="actions"><button class="secondary" onclick="window.movePersonalCalendarV746(-1)">‹</button><b>${personalDate.toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</b><button class="secondary" onclick="window.movePersonalCalendarV746(1)">›</button></div></div><div class="actions" style="margin-bottom:8px"><button class="secondary" onclick="window.personalCalendarTodayV746()">Today</button><label class="small">Go to date <input lang="en-GB" type="date" value="${key(personalDate)}" onchange="window.setPersonalCalendarDateV746(this.value)"></label></div><div class="v746-pgrid">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x=>`<span class="small muted" style="text-align:center">${x}</span>`).join('')}${cells.join('')}</div>`;
}
window.movePersonalCalendarV746=function(n){personalDate=new Date(personalDate.getFullYear(),personalDate.getMonth()+n,1,12);renderPersonalCalendar();};
window.personalCalendarTodayV746=function(){personalDate=new Date();personalDate.setHours(12,0,0,0);renderPersonalCalendar();};
window.setPersonalCalendarDateV746=function(v){if(!v)return;personalDate=parse(v);renderPersonalCalendar();};
const oldAvailabilityClick=window.crewAvailabilitySelectV745;if(typeof oldAvailabilityClick==='function'){window.crewAvailabilitySelectV745=function(k){oldAvailabilityClick(k);renderPersonalCalendar();};}
// Add the personal calendar to the existing My Profile modal, after Available Shifts.
const priorProfile=window.openCrewProfile;
if(typeof priorProfile==='function'&&!priorProfile.__v746){window.openCrewProfile=function(){priorProfile.apply(this,arguments);const modal=document.getElementById('modalContent')||document.getElementById('modalBody')||document.querySelector('#modal .modal-content')||document.querySelector('.modal-content');if(!modal)return;let box=modal.querySelector('#crewPersonalCalendarV746');if(!box){box=document.createElement('div');box.id='crewPersonalCalendarV746';box.className='card';const shifts=modal.querySelector('#crewAvailableShifts');if(shifts?.parentNode)shifts.parentNode.insertBefore(box,shifts.nextSibling);else modal.appendChild(box);}renderPersonalCalendar();};window.openCrewProfile.__v746=true;}
})();
