/* V71.29 Crew scheduling, shift requests, skills and certificate expiry */
(function(){
'use strict';
const roles=['General Crew','Drivers','Sound Tech','Lighting Tech'];
const quals=['MEWP','Telehandler','CAT C Driver','Forklift'];
const escx=v=>typeof esc==='function'?esc(String(v??'')):String(v??'');
const me=()=>typeof currentUser==='function'?currentUser():null;
const manager=()=>typeof hasPermission==='function'?(hasPermission('crew.schedule')||hasPermission('crew.manage')):(typeof isDirector==='function'&&isDirector());
const save=()=>{if(typeof persist==='function')persist();else if(typeof saveData==='function')saveData()};
const arr=k=>{data[k]=Array.isArray(data[k])?data[k]:[];return data[k]};
const today=()=>new Date().toISOString().slice(0,10);
const docStore=()=>typeof ensureV51==='function'?ensureV51().documents:[];
function skills(u){u.crewRoles=Array.isArray(u.crewRoles)?u.crewRoles:[];u.crewQualifications=Array.isArray(u.crewQualifications)?u.crewQualifications:[];return u}
window.setCrewEmploymentType=function(userId,value){
 if(typeof hasPermission==='function'?!hasPermission('crew.manage'):!manager())return alert('Crew management permission required.');
 if(!['Regular Crew','Part Time Crew'].includes(value))return;
 const u=(data.users||[]).find(x=>String(x.id)===String(userId));if(!u)return;
 u.staffType=value;u.employmentType=value;u.employmentCategory=value;u.crewType=value;save();
};
window.saveCrewCapability=function(userId,field,value,checked){
 if(!manager())return alert('Director access required.');
 const u=(data.users||[]).find(x=>String(x.id)===String(userId));if(!u)return;
 skills(u);if(!['crewRoles','crewQualifications'].includes(field))return;
 u[field]=checked?[...new Set([...u[field],value])]:u[field].filter(x=>x!==value);
 save();
};

function skillEditor(u){skills(u);return `<div class="profile-section" id="crewSkillsBlock"><h3>🧰 Skills &amp; Capabilities</h3><p class="muted">Select the crew roles and qualifications you can undertake. Add certificates and expiry dates in My Documents.</p><b>Crew roles</b><div class="create-grid">${roles.map(x=>`<label class="small"><input type="checkbox" ${u.crewRoles.includes(x)?'checked':''} onchange="crewSkillToggle('crewRoles','${x}',this.checked)"> ${x}</label>`).join('')}</div><b style="display:block;margin-top:12px">Additional qualifications</b><div class="create-grid">${quals.map(x=>`<label class="small"><input type="checkbox" ${u.crewQualifications.includes(x)?'checked':''} onchange="crewSkillToggle('crewQualifications','${x}',this.checked)"> ${x}</label>`).join('')}</div></div>`}
window.crewSkillToggle=function(field,value,on){const u=me();if(!u)return;skills(u);u[field]=on?[...new Set([...u[field],value])]:u[field].filter(x=>x!==value);save()};
function expiryStatus(doc){if(!doc.expiryDate)return 'Expiry not entered';const days=Math.ceil((new Date(doc.expiryDate+'T23:59:59')-new Date())/86400000);return days<0?'Expired':days<=30?'Expires soon':'Valid'}
window.setCrewDocExpiry=function(id,v){const d=docStore().find(x=>String(x.id)===String(id));if(!d)return;const u=me();if(!u||(String(d.userId||d.ownerId)!==String(u.id)&&!(typeof hasPermission==='function'&&hasPermission('crew.manage'))))return alert('You can only update your own document details.');d.expiryDate=v||'';save();renderMyDocuments();};
window.setCrewDocQualification=function(id,v){const d=docStore().find(x=>String(x.id)===String(id));if(!d)return;const u=me();if(!u||(String(d.userId||d.ownerId)!==String(u.id)&&!(typeof hasPermission==='function'&&hasPermission('crew.manage'))))return alert('You can only update your own document details.');d.qualification=v||'';save();renderMyDocuments();};
function patchDocs(){
 if(typeof window.renderMyDocuments!=='function'||window.renderMyDocuments.__v729)return;
 const old=window.renderMyDocuments;
 window.renderMyDocuments=async function(){await old.apply(this,arguments);const u=me(),el=document.getElementById('v51DocList');if(!u||!el)return;
 el.querySelectorAll('.v51-file-row').forEach(row=>{const btn=row.querySelector('button[onclick^="viewV51File"]');if(!btn)return;const id=(btn.getAttribute('onclick').match(/'([^']+)'/)||[])[1],doc=docStore().find(x=>String(x.id)===String(id));if(!doc)return;
 if(!['certificate','qualification','driving_licence'].includes(doc.type))return;
 if(row.querySelector('.v729-doc-meta'))return;
 const meta=document.createElement('div');meta.className='v729-doc-meta';meta.style.cssText='margin-top:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap';
 const opts=['MEWP','Telehandler','CAT C Driver','Forklift'].map(q=>`<option ${doc.qualification===q?'selected':''}>${q}</option>`).join('');
 meta.innerHTML=`<label class="small">Qualification <select onchange="setCrewDocQualification('${escx(id)}',this.value)"><option value="">Select if relevant</option>${opts}</select></label><label class="small">Expiry <input lang="en-GB" type="date" value="${escx(doc.expiryDate||'')}" onchange="setCrewDocExpiry('${escx(id)}',this.value)"></label><span class="small">${expiryStatus(doc)}</span>`;
 row.firstElementChild?.appendChild(meta);
 });
 };window.renderMyDocuments.__v729=true;
}
/* Skills are managed centrally by Directors in Crew Management, not in personal profiles. */
function staffRows(){return arr('staffCalendar')}
function monthKey(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')}
let calMonth=new Date();calMonth.setDate(1);
function jobLabel(id){const all=[...(data.events||[]),...(data.jobs||[]),...(data.portalooJobs||[])];const j=all.find(x=>String(x.id)===String(id));return j?.name||j?.title||'Staffing request'}
window.staffRequestForm=function(){
 const jobs=[...(data.events||[]),...(data.jobs||[]),...(data.portalooJobs||[])];
 openModal(`<h2>＋ Request additional staff</h2><p class="muted">Create a staffing request linked to a job.</p>
 <label>Job<select id="sr_job"><option value="">Standalone / other</option>${jobs.map(j=>`<option value="${escx(j.id)}">${escx(j.name||j.title||'Job')}</option>`).join('')}</select></label>
 <label>Request title<input id="sr_title" placeholder="e.g. Festival build crew"></label>
 <div class="create-grid"><label>Start date<input lang="en-GB" id="sr_start" type="date" value="${today()}"></label><label>End date<input lang="en-GB" id="sr_end" type="date" value="${today()}"></label></div>
 <div class="create-grid"><label>Start time<input id="sr_time" type="time" value="08:00"></label><label>Finish time<input id="sr_finish" type="time" value="17:00"></label></div>
 <b>Additional people required</b>${roles.map((r,i)=>`<label>${r}<input type="number" min="0" max="100" id="sr_role_${i}" value="0"></label>`).join('')}
 <b>Qualifications required</b><div class="create-grid">${quals.map((q,i)=>`<label><input type="checkbox" id="sr_qual_${i}"> ${q}</label>`).join('')}</div>
 <label>Notes<textarea id="sr_notes" rows="2" placeholder="Work details, location, clothing, etc."></textarea></label>
 <div class="actions"><button class="secondary" onclick="closeModal()">Cancel</button><button onclick="saveStaffRequest()">Publish request</button></div>`);
}
window.saveStaffRequest=function(){
 const start=document.getElementById('sr_start').value,end=document.getElementById('sr_end').value;if(!start||!end||end<start)return alert('Please enter a valid date range.');
 const required={};roles.forEach((r,i)=>required[r]=Math.max(0,Number(document.getElementById('sr_role_'+i).value)||0));
 const qualifications=quals.filter((q,i)=>document.getElementById('sr_qual_'+i).checked);
 if(!Object.values(required).some(x=>x>0)&&!qualifications.length)return alert('Enter at least one crew requirement or qualification.');
 const jobId=document.getElementById('sr_job').value,title=document.getElementById('sr_title').value.trim()||jobLabel(jobId);
 arr('staffRequests').push({id:'req_'+Date.now(),jobId,title,startDate:start,endDate:end,startTime:document.getElementById('sr_time').value,finishTime:document.getElementById('sr_finish').value,required,qualifications,notes:document.getElementById('sr_notes').value,status:'Open',applications:[],createdBy:me()?.id,createdAt:new Date().toISOString()});
 save();closeModal();renderStaffCalendar();
};
window.applyStaffRequest=function(id,role){const u=me();if(!u)return;const r=arr('staffRequests').find(x=>x.id===id);if(!r)return;skills(u);
 if(role&&!u.crewRoles.includes(role))return alert('Your profile does not list '+role+'. Update Skills & Capabilities first.');
 const missing=(r.qualifications||[]).filter(q=>!u.crewQualifications.includes(q));
 const docs=docStore().filter(d=>d.userId===u.id&&d.qualification);
 const invalid=(r.qualifications||[]).filter(q=>{const d=docs.find(x=>x.qualification===q);return !d||!d.expiryDate||expiryStatus(d)!=='Valid'});
 if(missing.length||invalid.length)return alert('Your profile does not show all required qualifications with valid certificate expiry dates: '+[...new Set([...missing,...invalid])].join(', ')+'. Please update My Profile / My Documents.');
 const existing=r.applications.find(a=>String(a.userId)===String(u.id));if(existing)return alert('You have already requested this shift.');
 r.applications.push({id:'app_'+Date.now(),userId:u.id,name:u.name,role:role||'',status:'Pending',appliedAt:new Date().toISOString()});save();renderStaffCalendar();alert('Shift request sent to management.');
};
window.reviewStaffApplication=function(reqId,appId,decision){if(!manager())return alert('Manager access required.');const r=arr('staffRequests').find(x=>x.id===reqId),a=r?.applications.find(x=>x.id===appId);if(!a)return;if(decision==='Accept'){const accepted=r.applications.filter(x=>x.status==='Accepted'&&x.id!==appId&&x.role===a.role);const total=Number(r.required?.[a.role]||0);if(total&&accepted.length>=total)return alert('All '+a.role+' positions are already filled.');a.status='Accepted';staffRows().push({id:'sc_'+Date.now(),userId:a.userId,kind:'Shift',confirmed:true,status:'Accepted',startDate:r.startDate,endDate:r.endDate,note:r.title+' · '+(a.role||'Crew'),requestId:r.id});}else a.status='Declined';save();renderStaffCalendar()};
window.closeStaffRequest=function(id){if(!manager())return;const r=arr('staffRequests').find(x=>x.id===id);if(r){r.status='Closed';save();renderStaffCalendar()}};
let staffCalendarView='week',staffCalendarFilter='All Staff',staffCalendarDate=new Date();
staffCalendarDate.setHours(12,0,0,0);
function fmtDate(d){return d.toLocaleDateString('en-GB',{day:'numeric',month:'short'})}
function dayKey(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function staffType(u){
 const values=[u?.staffType,u?.employmentType,u?.employmentCategory,u?.crewType].filter(v=>v!==undefined&&v!==null).map(v=>String(v).trim().toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' '));
 if(values.some(raw=>['casual','part time','parttime','part time crew'].includes(raw)))return 'Part Time Crew';
 if(values.some(raw=>['regular crew','full time','fulltime','full time crew'].includes(raw)))return 'Regular Crew';
 return 'Unassigned';
}
window.setStaffCalendarView=function(v){if(['day','week','month'].includes(v)){staffCalendarView=v;renderStaffCalendar()}};
window.setStaffCalendarFilter=function(v){staffCalendarFilter=v;renderStaffCalendar()};
window.renderStaffCalendar=function(){
 const host=document.getElementById('staffCalendar');if(!host)return;const u=me();if(!u){host.innerHTML='<div class="card">No crew profile is available on this device.</div>';return}
 const isMgr=manager(),requests=arr('staffRequests').filter(r=>r.status!=='Closed');
 const users=(data.users||[]).filter(x=>x&&x.id&&String(x.name||'').trim().toLowerCase()!=='backstage crew').filter(x=>staffCalendarFilter==='All Staff'||staffType(x)===staffCalendarFilter);
 const visible=isMgr?users:users.filter(x=>String(x.id)===String(u.id));
 let start=new Date(staffCalendarDate),days=1;
 if(staffCalendarView==='week'){const offset=(start.getDay()+6)%7;start.setDate(start.getDate()-offset);days=7}
 if(staffCalendarView==='month'){start=new Date(start.getFullYear(),start.getMonth(),1,12);days=new Date(start.getFullYear(),start.getMonth()+1,0).getDate()}
 const realDates=Array.from({length:days},(_,i)=>{const d=new Date(start);d.setDate(start.getDate()+i);return d});
 const dates=staffCalendarView==='month'?[...Array((new Date(start.getFullYear(),start.getMonth(),1).getDay()+6)%7).fill(null),...realDates,...Array((7-(realDates.length+((new Date(start.getFullYear(),start.getMonth(),1).getDay()+6)%7))%7)%7).fill(null)]:realDates;
 const endKey=dayKey(realDates[realDates.length-1]),startKey=dayKey(realDates[0]);
 const title=staffCalendarView==='day'?fmtDate(start):staffCalendarView==='week'?`${fmtDate(realDates[0])} – ${fmtDate(realDates[6])}`:start.toLocaleDateString('en-GB',{month:'long',year:'numeric'});
 const firstNames={};(data.users||[]).filter(p=>p&&p.id&&String(p.name||'').trim().toLowerCase()!=='backstage crew').forEach(p=>{const f=String(p.name||'').trim().split(/\s+/)[0].toLowerCase();firstNames[f]=(firstNames[f]||0)+1});
 const displayName=p=>{const parts=String(p.name||'Crew').trim().split(/\s+/),first=parts[0]||'Crew';return firstNames[first.toLowerCase()]>1&&parts.length>1?first+' '+parts[1][0].toUpperCase():first};
 const rowsHtml=visible.map(person=>{
  const squares=dates.map(d=>d?`<div class="sc-day-block" data-calendar-date="${dayKey(d)}"></div>`:'<div class="sc-day-block blank"></div>').join('');
  return `<div class="sc-person-row" data-crew-profile-id="${escx(person.id)}"><div class="sc-person-name"><b>${escx(displayName(person))}</b></div><div class="sc-bigtrack ${staffCalendarView}">${squares}</div></div>`;
 }).join('');
 const requestsHtml=requests.map(r=>{const apps=r.applications||[],accepted=apps.filter(a=>a.status==='Accepted').length,applied=apps.filter(a=>a.status==='Pending').length,needed=Object.values(r.required||{}).reduce((s,n)=>s+n,0),applicable=Object.entries(r.required||{}).filter(([role,n])=>n>0).map(([role,n])=>`${role}: ${n}`).join(' · ');return `<div class="card sr-card"><div class="section-head"><div><h3 style="margin:0">${escx(r.title||jobLabel(r.jobId))}</h3><div class="muted small">${r.startDate}${r.endDate!==r.startDate?' to '+r.endDate:''} · ${r.startTime||''}–${r.finishTime||''}</div></div><span class="badge">${accepted}/${needed} filled</span></div><p class="small">${escx(applicable)}${(r.qualifications||[]).length?' · Skills: '+r.qualifications.map(escx).join(', '):''}</p>${r.notes?`<p class="muted small">${escx(r.notes)}</p>`:''}<p class="small muted">${applied} pending applications · ${apps.length} total applications</p>${isMgr?`<details><summary>Review crew applications (${apps.length})</summary>${apps.map(a=>`<div class="sr-app"><b>${escx(a.name)}</b><span class="small muted">${escx(a.role||'Crew')} · ${escx(a.status)}</span>${a.status==='Pending'?`<button onclick="reviewStaffApplication('${r.id}','${a.id}','Accept')">Select</button><button class="secondary" onclick="reviewStaffApplication('${r.id}','${a.id}','Decline')">Decline</button>`:''}</div>`).join('')||'<p class="muted">No applications yet.</p>'}</details><button class="secondary" onclick="closeStaffRequest('${r.id}')">Close request</button>`:`${Object.entries(r.required||{}).filter(([role,n])=>n>0).map(([role,n])=>`<button onclick="applyStaffRequest('${r.id}','${escx(role)}')">Request · ${escx(role)}</button>`).join('')}${!(Object.values(r.required||{}).some(n=>n>0))&&(r.qualifications||[]).length?`<button onclick="applyStaffRequest('${r.id}','')">Request this shift</button>`:''}`}</div>`}).join('');
 host.innerHTML=`<style>
 #staffCalendar .sc-toolbar{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}
 #staffCalendar .sc-calendar-scroll{overflow-x:auto;max-width:100%;padding-bottom:5px}
 #staffCalendar .sc-calendar-grid{min-width:${staffCalendarView==='month'?'720px':staffCalendarView==='week'?'620px':'300px'}}
 #staffCalendar .sc-person-row{display:grid;grid-template-columns:92px minmax(0,1fr);gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid var(--backstage-border)}
 #staffCalendar .sc-person-name{position:sticky;left:0;z-index:2;background:var(--backstage-panel);min-height:42px;display:flex;align-items:center;padding-right:4px}
 #staffCalendar .sc-person-name b{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 #staffCalendar .sc-bigtrack{display:grid;gap:4px;grid-template-columns:repeat(var(--sc-days),minmax(0,1fr))}
 #staffCalendar .sc-day-block{position:relative;display:block;width:100%;height:42px;min-width:0;padding:0;border-radius:6px;border:1px solid #202020!important;background:#000000!important;background-color:#000000!important;cursor:default;box-shadow:none!important;outline:none!important}
 #staffCalendar .sc-bigtrack.day .sc-day-block{height:54px}
 #staffCalendar .sc-bigtrack.month{gap:3px;grid-template-columns:repeat(7,minmax(0,1fr))}
 #staffCalendar .sc-bigtrack.month .sc-day-block{height:32px;color:#173022;font-size:11px;font-weight:700}
 #staffCalendar .sc-day-block.blank{visibility:hidden;pointer-events:none}
 #staffCalendar .sc-day-block.db-shift{background:#8a6425!important;background-color:#8a6425!important;border:2px solid #e0ad4e!important;color:#fff7e7!important;font-weight:900!important;font-size:17px!important;text-align:center!important;line-height:38px!important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)!important}
 #staffCalendar .sc-day-head{display:grid;grid-template-columns:92px minmax(0,1fr);gap:8px;margin:12px 0 4px}
 #staffCalendar .sc-day-head .sc-day-labels{display:grid;grid-template-columns:repeat(var(--sc-days),minmax(0,1fr));gap:4px}
 #staffCalendar .sc-day-head span{text-align:center;font-size:10px;font-weight:800;color:var(--backstage-muted);white-space:nowrap}
 #staffCalendar .sc-filter{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:10px;width:100%}
 #staffCalendar .sc-filter button{width:100%;padding:9px 4px;font-size:12px;white-space:nowrap}
 #staffCalendar .sc-filter button.active{background:#285c3e;border-color:#4d9568;color:#f1fff4}
 #staffCalendar .sc-legend{display:flex;gap:14px;flex-wrap:wrap;margin-top:12px;font-size:12px}
 #staffCalendar .sc-legend span{display:flex;align-items:center;gap:6px}
 #staffCalendar .sc-legend i{display:inline-block;width:14px;height:14px;border-radius:3px}
 #staffCalendar .sr-card{margin:10px 0}#staffCalendar .sr-app{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 0;border-top:1px solid var(--backstage-border)}
 </style>
 <div class="card"><div class="sc-toolbar"><div><h2 style="margin:0">📅 Crew Calendar</h2><p class="muted">Blank calendar baseline. All day blocks are neutral black.</p></div><div class="actions"><button class="secondary" onclick="staffCalMove(-1)">‹</button><b>${title}</b><button class="secondary" onclick="staffCalMove(1)">›</button><button class="secondary" onclick="staffCalendarToday()">Today</button></div></div>
 ${isMgr?`<div class="sc-filter">${['All Staff','Regular Crew','Part Time Crew'].map(v=>`<button class="${staffCalendarFilter===v?'active':'secondary'}" onclick="setStaffCalendarFilter('${v}')">${v}</button>`).join('')}</div>`:''}
 <div class="sc-filter">${['day','week','month'].map(v=>`<button class="${staffCalendarView===v?'active':'secondary'}" onclick="setStaffCalendarView('${v}')">${v[0].toUpperCase()+v.slice(1)}</button>`).join('')}</div>
 <div class="sc-calendar-scroll"><div class="sc-calendar-grid"><div class="sc-day-head" style="--sc-days:${staffCalendarView==='month'?7:days}"><span></span><div class="sc-day-labels">${(staffCalendarView==='month'?['Mon','Tue','Wed','Thu','Fri','Sat','Sun']:dates).map(d=>{const isToday=typeof d!=='string'&&d&&dayKey(d)===dayKey(new Date());return `<span class="${isToday?'today-col':''}">${typeof d==='string'?d:d.toLocaleDateString('en-GB',{weekday:'short',day:'numeric'})}</span>`}).join('')}</div></div>
 <div style="--sc-days:${staffCalendarView==='month'?7:days}">${rowsHtml||'<p class="muted">No staff match this filter.</p>'}</div></div></div>
</div>
 <div class="card"><div class="section-head"><div><h2>📣 ${isMgr?'Staff Requests':'Available Shifts'}</h2><p class="muted">${isMgr?'Publish extra crew requirements and select applicants.':'Browse shifts and put your name forward.'}</p></div>${isMgr?'<button onclick="staffRequestForm()">＋ New request</button>':''}</div>${requestsHtml||'<p class="muted">No open staffing requests.</p>'}</div>`;
};

window.openStaffDayNote=function(userId,date){
 const u=me(),person=(data.users||[]).find(x=>String(x.id)===String(userId));if(!u||!person)return;
 if(String(u.id)!==String(userId)&&!manager())return alert('You can only view your own personal notes.');
 data.staffCalendarNotes=Array.isArray(data.staffCalendarNotes)?data.staffCalendarNotes:[];
 const rec=data.staffCalendarNotes.find(n=>String(n.userId)===String(userId)&&n.date===date);
 const text=rec?.text||'';
 openModal(`<h2>${escx(person.name)} · ${new Date(date+'T12:00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}</h2><p class="muted">Add a private note about this day, such as a half day, appointment or limited hours. Only this crew member and Directors can view it.</p><label>Day note<textarea id="staffDayNoteText" rows="3" maxlength="500" placeholder="e.g. Available for 3 hours, appointment at 13:00...">${escx(text)}</textarea></label><div class="actions"><button class="secondary" onclick="closeModal()">Cancel</button><button onclick="saveStaffDayNote('${escx(userId)}','${date}')">Save note</button>${rec?`<button class="secondary" onclick="deleteStaffDayNote('${escx(userId)}','${date}')">Remove note</button>`:''}</div>`);
};
window.saveStaffDayNote=function(userId,date){
 const u=me();if(!u||(String(u.id)!==String(userId)&&!manager()))return alert('You can only edit your own personal notes.');
 const text=document.getElementById('staffDayNoteText')?.value.trim()||'';
 data.staffCalendarNotes=Array.isArray(data.staffCalendarNotes)?data.staffCalendarNotes:[];
 const i=data.staffCalendarNotes.findIndex(n=>String(n.userId)===String(userId)&&n.date===date);
 if(!text){if(i>=0)data.staffCalendarNotes.splice(i,1)}else if(i>=0){data.staffCalendarNotes[i].text=text;data.staffCalendarNotes[i].updatedAt=new Date().toISOString()}else data.staffCalendarNotes.push({id:'scn_'+Date.now(),userId,date,text,createdAt:new Date().toISOString()});
 save();closeModal();renderStaffCalendar();
};
window.deleteStaffDayNote=function(userId,date){
 const u=me();if(!u||(String(u.id)!==String(userId)&&!manager()))return alert('You can only edit your own personal notes.');
 data.staffCalendarNotes=(data.staffCalendarNotes||[]).filter(n=>!(String(n.userId)===String(userId)&&n.date===date));save();closeModal();renderStaffCalendar();
};

window.staffCalendarToday=function(){staffCalendarDate=new Date();staffCalendarDate.setHours(12,0,0,0);renderStaffCalendar()};
window.staffCalMove=function(n){if(staffCalendarView==='day')staffCalendarDate.setDate(staffCalendarDate.getDate()+n);else if(staffCalendarView==='week')staffCalendarDate.setDate(staffCalendarDate.getDate()+7*n);else staffCalendarDate=new Date(staffCalendarDate.getFullYear(),staffCalendarDate.getMonth()+n,15);renderStaffCalendar()};
const oldForm=window.staffCalendarForm;
window.staffCalendarForm=function(kind){if(kind==='Shift'){const u=me();if(!u)return;openModal(`<h2>Add agreed shift</h2><label>Date<input lang="en-GB" type="date" id="sc_start" value="${today()}"></label><label>Note<input id="sc_note"></label><button onclick="staffCalendarSave('Shift','${escx(u.id)}')">Save</button>`);return}oldForm(kind)};
patchDocs();
})();
