/* V71.53: unified crew roster controller. All calendar views, day actions and state rendering use this one resolver. */
(function(){
'use strict';
let view='week', anchor=new Date(); anchor.setHours(12,0,0,0);
const pad=n=>String(n).padStart(2,'0');
const dateKey=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const fromKey=s=>new Date(String(s)+'T12:00:00');
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x;};
const escText=s=>typeof esc==='function'?esc(String(s??'')):String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const current=()=>typeof currentUser==='function'?currentUser():null;
const isDirector=()=>typeof window.isDirector==='function'&&window.isDirector();
const rows=()=>{data.staffCalendar=Array.isArray(data.staffCalendar)?data.staffCalendar:[];return data.staffCalendar;};
const people=()=>((data.users||[]).filter(p=>p&&p.id&&String(p.name||'').trim().toLowerCase()!=='backstage crew'));
const save=()=>{if(typeof persist==='function')persist();else if(typeof saveData==='function')saveData();};
function employment(p){
 const vals=[p.staffType,p.employmentType,p.employmentCategory,p.crewType].filter(v=>v!==undefined&&v!==null).map(v=>String(v).trim().toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' '));
 if(vals.some(v=>['casual','part time','parttime','part time crew'].includes(v)))return 'Part Time Crew';
 if(vals.some(v=>['regular crew','full time','fulltime','full time crew'].includes(v)))return 'Regular Crew';
 // Legacy profiles displayed Regular Crew as the default when no value had yet been saved.
 return 'Regular Crew';
}
function displayCrewName(person){
 const full=String(person.name||'').trim().split(/\s+/).filter(Boolean);
 const first=full[0]||'Crew';
 const same=people().filter(p=>String(p.name||'').trim().split(/\s+/)[0]?.toLowerCase()===first.toLowerCase());
 return same.length>1&&full[1]?first+' '+full[1].charAt(0).toUpperCase():first;
}
function noteFor(userId,k){
 const dayNote=(data.staffCalendarNotes||[]).find(n=>String(n.userId)===String(userId)&&n.date===k&&String(n.text||'').trim());
 if(dayNote)return dayNote.text;
 const rangeNote=rows().find(r=>String(r.userId)===String(userId)&&r.startDate<=k&&r.endDate>=k&&['Unavailable','Holiday'].includes(r.kind)&&String(r.note||'').trim());
 return rangeNote?.note||'';
}
function accepted(row){return !!(window.BackstageCrewScheduleV159&&window.BackstageCrewScheduleV159.isBookedRow(row));}
function stateFor(p,k){
 const state=window.BackstageCrewScheduleV159?window.BackstageCrewScheduleV159.stateFor(p,k):'none';
 return state==='available'?'working':state==='booked'?'working':state;
}
function visibleDates(){
 let start=new Date(anchor),n=1;
 if(view==='week'){start=addDays(start,-((start.getDay()+6)%7));n=7;}
 if(view==='month'){start=new Date(anchor.getFullYear(),anchor.getMonth(),1,12);n=new Date(anchor.getFullYear(),anchor.getMonth()+1,0).getDate();}
 return Array.from({length:n},(_,i)=>addDays(start,i));
}
function shift(n){
 if(view==='month')anchor=new Date(anchor.getFullYear(),anchor.getMonth()+n,1,12);
 else anchor=addDays(anchor,(view==='week'?7:1)*n);
 window.renderStaffCalendar();
}
function showCrewBookingConflict(userId,conflicts,rangeLabel){
 const me=current(),own=String(me?.id)===String(userId);
 const unique=[...new Map(conflicts.map(r=>[String(r.requestId||r.id),r])).values()];
 const cards=unique.map(r=>{
  const req=(data.staffRequests||[]).find(x=>String(x.id)===String(r.requestId));
  const title=req?.title||r.note||'Accepted crew shift';
  const start=req?.startDate||r.startDate,end=req?.endDate||r.endDate;
  return `<div class="card" style="margin:8px 0"><b>${escText(title)}</b><p class="small muted">${escText(start)}${end&&end!==start?' to '+escText(end):''}</p>${own&&r.requestId?`<button class="secondary" onclick="withdrawCrewRequestV745('${escText(r.requestId)}')">Withdraw acceptance</button>`:''}</div>`;
 }).join('');
 const who=own?'You have':'This crew member has';
 openModal(`<h2>⚠️ Accepted job clash</h2><p>${who} already accepted a job that overlaps ${escText(rangeLabel)}. The acceptance must be withdrawn before this can be marked as Holiday or Unavailable.</p>${cards}${own?'<p class="small muted">After withdrawing, return to the calendar and save the date or date range again.</p>':'<p class="small muted">The crew member must withdraw their own acceptance first. Directors cannot bypass this rule.</p>'}<button class="secondary" onclick="closeModal()">Close</button>`);
}
function setState(userId,k,next){
 const me=current(),person=people().find(p=>String(p.id)===String(userId));
 if(!me||!person)return;
 if(String(me.id)!==String(userId)&&!isDirector())return alert('You can only edit your own calendar.');
 const conflicts=rows().filter(r=>String(r.userId)===String(userId)&&r.startDate<=k&&r.endDate>=k&&accepted(r));
 if(conflicts.length)return showCrewBookingConflict(userId,conflicts,k);
 const keep=[];
 rows().forEach(r=>{
  if(String(r.userId)!==String(userId)||!['Available','Unavailable','Holiday','Day Off'].includes(r.kind)||r.startDate>k||r.endDate<k){keep.push(r);return;}
  if(r.startDate<k)keep.push({...r,endDate:dateKey(addDays(fromKey(k),-1))});
  if(r.endDate>k)keep.push({...r,startDate:dateKey(addDays(fromKey(k),1))});
 });
 data.staffCalendar=keep;
 if(next==='working')rows().push({id:'crewday_'+Date.now()+'_'+Math.random().toString(36).slice(2,6),userId:String(userId),kind:'Available',startDate:k,endDate:k,source:'manual'});
 if(next==='unavailable')rows().push({id:'crewday_'+Date.now()+'_'+Math.random().toString(36).slice(2,6),userId:String(userId),kind:'Unavailable',startDate:k,endDate:k,source:'manual'});
 save();closeModal();window.renderStaffCalendar();
}
window.setCrewDayStateV750=function(userId,k,state){setState(userId,k,state==='working'?'working':state==='unavailable'?'unavailable':'none');};
window.crewRosterAvailabilityV748=function(userId,k){
 const me=current(),p=people().find(x=>String(x.id)===String(userId));if(!me||!p)return;
 const own=String(me.id)===String(userId),manager=isDirector();
 const hit=rows().find(r=>String(r.userId)===String(userId)&&r.startDate<=k&&r.endDate>=k&&accepted(r));
 if(hit&&typeof window.openCrewBookingDetailsV748==='function')return window.openCrewBookingDetailsV748(userId,k);
 const status=stateFor(p,k),note=noteFor(userId,k);
 const dateLabel=fromKey(k).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
 if(!own&&!manager){
  openModal(`<h2>${escText(displayCrewName(p))} · ${dateLabel}</h2><p><b>${status==='working'?'Working':status==='unavailable'?'Unavailable':'Not scheduled'}</b></p><div class="card" style="margin-top:12px"><b>Calendar note</b><p>${note?escText(note):'<span class="muted">No note has been added.</span>'}</p></div><div class="actions"><button class="secondary" onclick="closeModal()">Close</button></div>`);
  return;
 }
 if(hit)return openModal(`<h2>${escText(displayCrewName(p))} · ${dateLabel}</h2><p>This date has a confirmed crew booking.</p><button onclick="openCrewBookingDetailsV748('${escText(userId)}','${k}')">View booking</button>`);
 openModal(`<h2>${escText(displayCrewName(p))} · ${dateLabel}</h2><p class="muted">Choose how this day should appear.</p><div class="actions" style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button style="background:#287a55" onclick="setCrewDayStateV750('${escText(userId)}','${k}','working')">✓ Working</button><button style="background:#a94d55" onclick="setCrewDayStateV750('${escText(userId)}','${k}','unavailable')">Unavailable</button></div><button class="secondary" style="width:100%;margin-top:8px" onclick="setCrewDayStateV750('${escText(userId)}','${k}','none')">Clear / Not scheduled</button><div class="card" style="margin-top:12px"><b>Personal day note</b><p>${note?escText(note):'<span class="muted">No note saved.</span>'}</p><button class="secondary" onclick="closeModal();openStaffDayNote('${escText(userId)}','${k}')">${note?'Read / Edit note':'Add note'}</button></div><div class="actions"><button class="secondary" onclick="closeModal()">Close</button></div>`);
};
window.openCrewBulkUnavailableV754=function(){
 const me=current();if(!me)return;
 const manager=isDirector(),crew=people();
 const options=manager?`<label>Crew member<select id="v754_bulk_user">${crew.map(p=>`<option value="${escText(p.id)}">${escText(p.name)}</option>`).join('')}</select></label>`:`<input type="hidden" id="v754_bulk_user" value="${escText(me.id)}"><p class="muted">This will update your own calendar only.</p>`;
 const today=dateKey(new Date());
 openModal(`<h2>📅 Mark Multiple Days</h2><p class="muted">Add one continuous period of unavailability or holiday with a single note.</p>${options}<div class="create-grid"><label>From<input lang="en-GB" type="date" id="v754_bulk_start" value="${today}"></label><label>To<input lang="en-GB" type="date" id="v754_bulk_end" value="${today}"></label></div><label>Type<select id="v754_bulk_kind"><option value="Unavailable">Unavailable</option><option value="Holiday">Holiday</option></select></label><label>Note<textarea id="v754_bulk_note" rows="3" maxlength="500" placeholder="e.g. Annual leave, away, family commitment..."></textarea></label><div class="actions"><button class="secondary" onclick="closeModal()">Cancel</button><button onclick="saveCrewBulkUnavailableV754()">Save date range</button></div>`);
};
window.saveCrewBulkUnavailableV754=function(){
 const me=current();if(!me)return;
 const userId=document.getElementById('v754_bulk_user')?.value,start=document.getElementById('v754_bulk_start')?.value,end=document.getElementById('v754_bulk_end')?.value,kind=document.getElementById('v754_bulk_kind')?.value,note=(document.getElementById('v754_bulk_note')?.value||'').trim();
 if(!userId||!start||!end||end<start)return alert('Please enter a valid date range.');
 if(String(userId)!==String(me.id)&&!isDirector())return alert('You can only change your own calendar.');
 const overlaps=rows().filter(r=>String(r.userId)===String(userId)&&r.kind==='Shift'&&r.startDate<=end&&r.endDate>=start&&accepted(r));
 if(overlaps.length)return showCrewBookingConflict(userId,overlaps,start+' to '+end);
 const keep=[];
 rows().forEach(r=>{
  if(String(r.userId)!==String(userId)||!['Available','Unavailable','Holiday','Day Off'].includes(r.kind)||r.startDate>end||r.endDate<start){keep.push(r);return;}
  if(r.startDate<start)keep.push({...r,endDate:dateKey(addDays(fromKey(start),-1))});
  if(r.endDate>end)keep.push({...r,startDate:dateKey(addDays(fromKey(end),1))});
 });
 data.staffCalendar=keep;
 rows().push({id:'crewperiod_'+Date.now()+'_'+Math.random().toString(36).slice(2,6),userId:String(userId),kind:kind==='Holiday'?'Holiday':'Unavailable',startDate:start,endDate:end,source:'manual-range',note,createdAt:new Date().toISOString()});
 save();closeModal();window.renderStaffCalendar();
};
window.setStaffCalendarView=function(v){if(['day','week','month'].includes(v)){view=v;window.renderStaffCalendar();}};
window.staffCalendarToday=function(){anchor=new Date();anchor.setHours(12,0,0,0);window.renderStaffCalendar();};
window.staffCalMove=function(n){shift(n);};
window.setStaffCalendarFilter=function(v){window._v753StaffFilter=v;window.renderStaffCalendar();};
window.renderStaffCalendar=function(){
 const host=document.getElementById('staffCalendar'),me=current();if(!host)return;
 if(!me){host.innerHTML='<div class="card">No crew profile is available on this device.</div>';return;}
 const manager=isDirector(),filter=window._v753StaffFilter||'All Staff';
 let staff=people();
 if(filter!=='All Staff')staff=staff.filter(p=>employment(p)===filter);
 
 const dates=visibleDates(),first=dates[0],last=dates[dates.length-1];
 const fmt=d=>d.toLocaleDateString('en-GB',{day:'numeric',month:'short'});
 const heading=view==='day'?first.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'}):view==='week'?`${fmt(first)} – ${fmt(last)} ${last.getFullYear()}`:first.toLocaleDateString('en-GB',{month:'long',year:'numeric'});
 const cols=dates.length;
 const dateHead=dates.map(d=>`<span>${view==='month'?d.toLocaleDateString('en-GB',{weekday:'short'}):d.toLocaleDateString('en-GB',{weekday:'short',day:'numeric'})}</span>`).join('');
 const body=staff.map(p=>{
  const cells=dates.map(d=>{
   const k=dateKey(d),s=stateFor(p,k),note=!!noteFor(p.id,k);
   const bg=s==='working'?'#287a55':s==='unavailable'?'#a94d55':'#111512';
   const border=s==='working'?'#159c61':s==='unavailable'?'#a94d55':'#343c37';
   return `<button class="v753-cell" data-calendar-date="${k}" style="background:${bg}!important;border:1px solid ${border}!important;color:#f2f5f2!important" title="${escText(p.name)} · ${k} · ${s==='working'?'Working':s==='unavailable'?'Unavailable':'Not scheduled'}" onclick="crewRosterAvailabilityV748('${escText(p.id)}','${k}')">${view==='month'?d.getDate():''}${note?'<i class="v753-note"></i>':''}</button>`;
  }).join('');
  return `<div class="v753-row" data-crew-profile-id="${escText(p.id)}"><div class="v753-name">${escText(displayCrewName(p))}</div><div class="v753-track ${view}">${cells}</div></div>`;
 }).join('');
 const filters=manager?`<div class="v753-filters">${['All Staff','Regular Crew','Part Time Crew'].map(v=>`<button class="${filter===v?'active':''}" onclick="setStaffCalendarFilter('${v}')">${v}</button>`).join('')}</div>`:'';
 host.innerHTML=`<style>
 #staffCalendar .v753-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
 #staffCalendar .v753-actions,#staffCalendar .v753-views{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
 #staffCalendar .v753-actions button,#staffCalendar .v753-views button,#staffCalendar .v753-filters button{padding:8px 11px!important;font-size:12px!important}
 #staffCalendar .v753-date{display:flex;align-items:center;gap:8px;margin:10px 0}
 #staffCalendar .v753-date input{max-width:190px}
 #staffCalendar .v753-filters{display:flex;gap:6px;overflow-x:auto;white-space:nowrap;margin:8px 0;padding:2px 0}
 #staffCalendar .v753-filters button{flex:0 0 auto}
 #staffCalendar .v753-filters button.active,#staffCalendar .v753-views button.active{background:#285c3e!important;border-color:#159c61!important;color:#fff!important}
 #staffCalendar .v753-scroll{overflow-x:auto;max-width:100%;padding-bottom:8px}
 #staffCalendar .v753-grid{min-width:${view==='month'?'900px':view==='week'?'520px':'0'}}
 #staffCalendar .v753-head,#staffCalendar .v753-row{display:grid;grid-template-columns:82px minmax(0,1fr);gap:6px;align-items:stretch}
 #staffCalendar .v753-head{margin:12px 0 5px}
 #staffCalendar .v753-days,#staffCalendar .v753-track{display:grid;grid-template-columns:repeat(${cols},minmax(${view==='month'?'24px':'0'},1fr));gap:4px}
 #staffCalendar .v753-head span{text-align:center;font-size:10px;color:var(--backstage-muted);font-weight:800;white-space:nowrap}
 #staffCalendar .v753-row{padding:5px 0;border-bottom:1px solid var(--backstage-border)}
 #staffCalendar .v753-name{position:sticky;left:0;z-index:2;background:var(--backstage-panel);display:flex;align-items:center;font-weight:800;font-size:13px;overflow:hidden;white-space:nowrap}
 #staffCalendar .v753-cell{min-width:0;height:43px;border-radius:7px;padding:2px;display:flex;align-items:center;justify-content:center;position:relative;cursor:pointer}
 #staffCalendar .v753-track.day .v753-cell{height:58px}
 #staffCalendar .v753-track.month .v753-cell{height:35px;font-size:10px}
 #staffCalendar .v753-note{position:absolute;right:3px;top:3px;width:5px;height:5px;border-radius:50%;background:#fff}
 #staffCalendar .v753-legend{display:flex;gap:14px;flex-wrap:wrap;margin-top:12px;font-size:12px}
 #staffCalendar .v753-legend i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:5px;vertical-align:-2px}
 @media(max-width:600px){#staffCalendar .v753-grid{min-width:${view==='month'?'900px':'520px'}}#staffCalendar .v753-name{font-size:12px}#staffCalendar .v753-cell{height:42px}}
 </style><div class="card">
 <div class="v753-toolbar"><div><h2 style="margin:0">📅 Crew Calendar</h2><p class="muted">Crew roster and availability.</p></div><div class="v753-actions"><button class="secondary" onclick="staffCalMove(-1)">‹</button><b>${heading}</b><button class="secondary" onclick="staffCalMove(1)">›</button></div></div>
 <div class="v753-views">${['day','week','month'].map(v=>`<button class="${view===v?'active':'secondary'}" onclick="setStaffCalendarView('${v}')">${v[0].toUpperCase()+v.slice(1)}</button>`).join('')}<button class="secondary" onclick="staffCalendarToday()">Today</button><button class="secondary" onclick="openCrewBulkUnavailableV754()">＋ Multiple days off</button></div>
 <label class="v753-date small">Go to date <input lang="en-GB" type="date" value="${dateKey(anchor)}" onchange="anchorCrewCalendarV753(this.value)"></label>
 ${filters}
 <div class="v753-scroll"><div class="v753-grid"><div class="v753-head"><b class="small">Crew member</b><div class="v753-days">${dateHead}</div></div>${body||'<p class="muted">No crew members match this filter.</p>'}</div></div>
 <div class="v753-legend"><span><i style="background:#287a55"></i>Working</span><span><i style="background:#a94d55"></i>Unavailable</span><span><i style="background:#111512;border:1px solid #555"></i>Not scheduled</span></div>
 <p class="muted small">Select a date in your own row to change availability. Regular Crew are automatically available Monday to Friday.</p>
 </div>`;
};
window.anchorCrewCalendarV753=function(v){if(!v)return;anchor=fromKey(v);window.renderStaffCalendar();};
})();
