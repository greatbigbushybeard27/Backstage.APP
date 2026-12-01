/* V71.77B database-backed crew workflow. Additive integration layer. */
(function(){
 'use strict';
 const ORG='backstage-events', SLOT_KEY='general_crew', SLOT_LABEL='General Crew';
 const $=id=>document.getElementById(id);
 const esc=s=>typeof window.esc==='function'?window.esc(String(s??'')):String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const user=()=>typeof currentUser==='function'?currentUser():null;
 const boss=()=>typeof isDirector==='function'&&isDirector();
 const client=()=>typeof supabaseClient!=='undefined'?supabaseClient:null;
 const toast=(m)=>alert(m);
 const dateFmt=v=>v?new Date(v+'T12:00:00').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'}):'';
 const timeFmt=v=>v?new Date(v).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):'';
 const state={links:[],requests:[],slots:[],offers:[],allocations:[],loading:false};
 async function auth(){const c=client();if(!c)throw Error('Supabase client is unavailable.');const {data:d,error}=await c.auth.getUser();if(error)throw error;if(!d?.user)throw Error('Please sign in to Supabase before using crew requests.');return d.user;}
 async function loadLinks(){const c=client();const [lr,sr]=await Promise.all([c.from('backstage_crew_identity_links').select('crew_profile_id,auth_user_id,is_active').eq('org_id',ORG).eq('is_active',true),c.from('backstage_state').select('state').eq('org_id',ORG).maybeSingle()]);if(lr.error)throw lr.error;if(sr.error)throw sr.error;const users=Array.isArray(sr.data?.state?.users)?sr.data.state.users:[];state.links=(lr.data||[]).map(l=>({id:l.crew_profile_id,crew_profile_id:l.crew_profile_id,authUserId:l.auth_user_id,user:users.find(u=>String(u.id)===String(l.crew_profile_id))}));return state.links;}
 async function loadDB(){const c=client(),au=await auth();const [rq,sl,of,al]=await Promise.all([
  c.from('backstage_crew_requests').select('*').eq('org_id',ORG).order('job_date',{ascending:true}),
  c.from('backstage_crew_request_slots').select('*'),
  c.from('backstage_crew_offers').select('*').eq('auth_user_id',au.id),
  c.from('backstage_crew_allocations').select('*').eq('auth_user_id',au.id)
 ]);for(const x of [rq,sl,of,al])if(x.error)throw x.error;
 state.requests=rq.data||[];state.slots=sl.data||[];state.offers=of.data||[];state.allocations=al.data||[];return au;
 }
 async function loadManagerDB(){const c=client();const au=await auth();await loadLinks();const [rq,sl,of,al]=await Promise.all([
  c.from('backstage_crew_requests').select('*').eq('org_id',ORG).order('job_date',{ascending:false}),
  c.from('backstage_crew_request_slots').select('*'),
  c.from('backstage_crew_offers').select('*'),
  c.from('backstage_crew_allocations').select('*')
 ]);for(const x of [rq,sl,of,al])if(x.error)throw x.error;
 state.requests=rq.data||[];state.slots=sl.data||[];state.offers=of.data||[];state.allocations=al.data||[];return au;
 }
 function slotFor(id){return state.slots.filter(x=>x.request_id===id)}
 function offersFor(id){return state.offers.filter(x=>x.request_id===id)}
 function allocationsFor(id){return state.allocations.filter(x=>x.request_id===id)}
 function countSlot(slot){return state.allocations.filter(a=>a.slot_id===slot.id).length}
 function requestStatus(r){return r.status==='filled'?'Filled':r.status==='closed'?'Closed':r.status==='cancelled'?'Cancelled':'Open'}
 function jobDate(r){return r.job_date?dateFmt(r.job_date):''}
 function requestCard(r,managerMode){
  const slots=slotFor(r.id),offers=offersFor(r.id),alloc=allocationsFor(r.id),own=offers.find(o=>o.auth_user_id===state.authId),isMineAccepted=own?.status==='accepted',pending=own?.status==='pending';
  const start=r.starts_at?timeFmt(r.starts_at):'',end=r.ends_at?timeFmt(r.ends_at):'';
  const crewName=o=>{const profile=state.links.find(x=>String(x.crew_profile_id)===String(o.crew_profile_id))?.user||(typeof data!=='undefined'?(data.users||[]).find(u=>String(u.id)===String(o.crew_profile_id)):null);return profile?.name||o.crew_name||'Crew member';};
  const note=String(r.notes||'').trim();
  const crewRows=offers.map(o=>`<div class="b77-request-crew-row"><span class="b77-request-crew-name">${esc(crewName(o))}</span><span class="badge ${o.status==='accepted'?'success':''}">${esc(o.status)}</span></div>`).join('');
  return `<article class="card b77-request-card"><div class="b77-request-top"><div class="b77-request-title">${esc(r.job_name||'Crew shift')}</div><span class="badge">${esc(requestStatus(r))}</span></div><div class="b77-request-meta"><span>📅 ${esc(jobDate(r))}</span><span>🕒 ${esc(start)}${end?'–'+esc(end):''}</span></div>${note&&note.toLowerCase()!==(r.job_name||'').trim().toLowerCase()?`<p class="b77-request-notes">${esc(note)}</p>`:''}<div class="b77-request-capacity">${slots.map(s=>`${esc(s.role_label)} · ${countSlot(s)} / ${s.required_count} accepted`).join('  |  ')}</div>${managerMode?`<div class="b77-request-crew"><div class="b77-request-crew-heading">Invitations & crew (${offers.length})</div>${crewRows||'<div class="small muted">No invitations found.</div>'}</div><div class="actions b77-request-actions">${r.status==='open'?`<button onclick="backstageEditRequest('${r.id}')">Edit</button><button class="secondary" onclick="backstageCloseRequest('${r.id}','closed')">Close</button>`:''}${r.status==='closed'?`<button onclick="backstageReopenRequest('${r.id}')">Reopen</button>`:''}${r.status!=='cancelled'?`<button class="secondary" onclick="backstageCloseRequest('${r.id}','cancelled')">Cancel</button>`:''}</div>`:`<div class="actions b77-request-actions">${pending&&r.status==='open'?`<button onclick="backstageRespond('${own.id}','accepted')">Accept Shift</button><button class="secondary" onclick="backstageRespond('${own.id}','declined')">Decline</button>`:''}${isMineAccepted?`<button class="secondary" onclick="backstageRespond('${own.id}','withdrawn')">Withdraw acceptance</button>`:''}${!own?`<span class="small muted">No invitation for your account</span>`:''}${own?.status==='declined'?`<span class="small muted">Declined</span>`:''}${own?.status==='withdrawn'?`<span class="small muted">Withdrawn</span>`:''}</div>`}</article>`;
 }
 function renderAvailable(){const host=$('crewAvailableShifts');if(!host)return;host.innerHTML='<div class="card"><p>Loading shifts from Lloyd’s Brain…</p></div>';loadDB().then(au=>{state.authId=au.id;const mine=state.requests.filter(r=>state.offers.some(o=>o.request_id===r.id));const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Guernsey',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());const jobDay=r=>r.job_date||(r.starts_at?new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Guernsey',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(r.starts_at)):'9999-12-31');const cancelled=mine.filter(r=>r.status==='cancelled'||r.status==='closed');const past=mine.filter(r=>!['cancelled','closed'].includes(r.status)&&jobDay(r)<today);const live=mine.filter(r=>!['cancelled','closed'].includes(r.status)&&jobDay(r)>=today);const section=(title,items,open,empty)=>`<details class="card b77-group" ${open?'open':''} style="margin:12px 0"><summary style="cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between;font-size:18px;font-weight:900;padding:8px 2px"><span>${title}</span><span class="badge">${items.length}</span></summary><div style="padding-top:8px">${items.length?items.map(r=>requestCard(r,false)).join(''):`<p class="small muted">${empty}</p>`}</div></details>`;host.innerHTML=`<div class="profile-section"><h3>📣 Available Shifts</h3><p class="muted">Your current and upcoming crew offers.</p></div>${section('🟢 Live & Upcoming',live,true,'No live or upcoming shifts.')}${section('🕰️ Past',past,false,'No past shifts.')}${section('✖ Cancelled & Closed',cancelled,false,'No cancelled shifts.')}`;}).catch(e=>{host.innerHTML=`<div class="card"><h3>Available Shifts</h3><p class="error">${esc(e.message||e)}</p><button onclick="renderCrewAvailableShifts()">Try again</button></div>`;});}
 window.renderCrewAvailableShifts=renderAvailable;
 window.backstageRespond=async function(id,decision){if(!confirm(decision==='accepted'?'Accept this shift?':decision==='withdrawn'?'Withdraw from this accepted shift?':'Decline this offer?'))return;try{const {data:d,error}=await client().rpc('backstage_respond_to_crew_offer',{p_offer_id:id,p_decision:decision});if(error)throw error;toast(decision==='accepted'?'Shift accepted and confirmed.':decision==='withdrawn'?'Acceptance withdrawn.':'Offer declined.');renderAvailable();if(typeof renderStaffCalendar==='function')renderStaffCalendar();}catch(e){toast(e.message||String(e));}};
 function jobs(){return [...(data.events||[]).map(x=>({...x,_type:'event'})),...(data.jobs||[]).map(x=>({...x,_type:'job'})),...(data.portalooJobs||[]).map(x=>({...x,_type:'portaloo'}))];}
 window.staffRequestForm=async function(){if(!boss())return toast('Director access required.');try{await loadLinks();const list=state.links;const jobList=jobs();const options=jobList.map(j=>`<option value="${esc(j._type+'|'+j.id)}">${esc(j.name||j.title||'Job')} · ${esc(j.date||j.startDate||'')}</option>`).join('');
  if(!document.getElementById('b77-crew-style')){const st=document.createElement('style');st.id='b77-crew-style';st.textContent=`#b77_personlist{display:grid;gap:8px;margin:12px 0 18px}.b77-person-row{display:grid!important;grid-template-columns:28px minmax(0,1fr) auto!important;align-items:center!important;gap:12px!important;width:100%!important;box-sizing:border-box!important;padding:12px 14px!important;margin:0!important;border:1px solid var(--backstage-border,#294237)!important;border-radius:12px!important;background:rgba(255,255,255,.035)!important;text-align:left!important;cursor:pointer}.b77-person-row:has(input:checked){border-color:#238653!important;background:rgba(42,125,75,.22)!important}.b77-person-row input{width:20px!important;height:20px!important;min-width:20px!important;margin:0!important;padding:0!important;accent-color:#238653!important;justify-self:center!important}.b77-person-name{font-weight:650!important;line-height:1.25!important;min-width:0!important}.b77-person-role{font-size:12px!important;font-weight:650!important;white-space:nowrap!important;padding:5px 8px!important;border-radius:20px!important;background:rgba(42,125,75,.18)!important;color:#a9d9bb!important}.b77-mode-hint{margin:8px 0 10px!important;font-size:13px!important;color:var(--muted,#9eaaa4)!important}`;document.head.appendChild(st);}
  const roleLabel=x=>{const v=String(x.user.staffType||x.user.employmentCategory||x.user.crewType||x.user.role||'Crew').toLowerCase();if(v.includes('director'))return 'Director';if(v.includes('senior'))return 'Senior Crew';if(v.includes('part'))return 'Part Time Crew';if(v.includes('regular'))return 'Regular Crew';return 'Crew';};
  openModal(`<h2>＋ Request Crew</h2><p class="muted">Publish directly to the shared crew request system.</p><label>Request for<select id="b77_jobmode" onchange="backstageJobMode()"><option value="standalone">Specific date</option><option value="job">Existing job</option></select></label><div id="b77_jobwrap" style="display:none"><label>Choose job<select id="b77_job">${options}</select></label></div><label>Shift title<input id="b77_title" placeholder="e.g. Festival build crew"></label><div class="create-grid"><label>Start date<input id="b77_start" type="date" value="${new Date().toISOString().slice(0,10)}"></label><label>Finish date<input id="b77_end" type="date" value="${new Date().toISOString().slice(0,10)}"></label></div><div class="create-grid"><label>Start time<input id="b77_stime" type="time" value="08:00"></label><label>Finish time<input id="b77_etime" type="time" value="17:00"></label></div><label>Distribution<select id="b77_mode" onchange="backstageInviteMode()"><option value="first_come_first_served">First come, first served</option><option value="selected">Selected (one person)</option><option value="all_selected">All selected (multiple people)</option></select></label><div id="b77_people" style="display:none"><p class="small muted">Only active linked crew accounts are shown. All eligible linked crew can be invited.</p><p id="b77_mode_hint" class="b77-mode-hint">Choose one crew member.</p><div id="b77_personlist">${list.map(x=>`<label class="b77-person-row"><input type="checkbox" name="b77_person" value="${esc(x.id)}"><span class="b77-person-name">${esc(x.user.name)}</span><span class="b77-person-role">${esc(roleLabel(x))}</span></label>`).join('')}</div></div><label>Crew required<input id="b77_count" type="number" min="1" max="500" value="1"></label><label>Notes<textarea id="b77_notes" rows="3"></textarea></label><div class="actions"><button class="secondary" onclick="closeModal()">Cancel</button><button onclick="backstagePublishRequest()">Publish Request</button></div>`);window.backstageInviteMode();}catch(e){toast('Could not load active crew links: '+(e.message||e));}};
 window.backstageJobMode=function(){const w=$('b77_jobwrap');if(w)w.style.display=$('b77_jobmode')?.value==='job'?'block':'none';};
 window.backstageInviteMode=function(){const m=$('b77_mode')?.value,w=$('b77_people'),hint=$('b77_mode_hint');if(w)w.style.display=m==='first_come_first_served'?'none':'block';const selected=Array.from(document.querySelectorAll('#b77_personlist input')).filter(x=>x.checked).map(x=>x.value);const inputs=Array.from(document.querySelectorAll('#b77_personlist input'));inputs.forEach(x=>{x.type=m==='selected'?'radio':'checkbox';x.name=m==='selected'?'b77_person_one':'b77_person';x.checked=m==='selected'?false:selected.includes(x.value);});if(m==='selected'&&selected.length){const match=inputs.find(x=>x.value===selected[0]);if(match)match.checked=true;}if(hint)hint.textContent=m==='selected'?'Choose one crew member. Only one person can be selected.':'Tick each person you want to invite. You can select as many people as needed.';};
 window.backstagePublishRequest=async function(){if(!boss())return;const start=$('b77_start')?.value,end=$('b77_end')?.value,mode=$('b77_mode')?.value,count=Math.max(1,Math.min(500,Number($('b77_count')?.value)||1));if(!start||!end||end<start)return toast('Choose a valid shift date range.');const title=$('b77_title')?.value.trim()||'Crew shift';let jobType='standalone',jobId='standalone-'+Date.now();if($('b77_jobmode')?.value==='job'){const [t,id]=($('b77_job')?.value||'').split('|');const j=jobs().find(x=>String(x.id)===String(id)&&x._type===t);if(!j)return toast('Choose an existing job.');jobType=t;jobId=String(id);}
  const toIso=(d,t)=>new Date(`${d}T${t||'00:00'}:00`).toISOString();const starts=toIso(start,$('b77_stime')?.value),ends=toIso(end,$('b77_etime')?.value);if(new Date(ends)<=new Date(starts))return toast('Finish must be after start.');const selected=Array.from(document.querySelectorAll('#b77_personlist input')).filter(x=>x.checked).map(x=>x.value);if(mode==='selected'&&selected.length!==1)return toast('Select exactly one crew member.');if(mode==='all_selected'&&!selected.length)return toast('Select at least one crew member.');const invites=mode==='first_come_first_served'?[]:selected.map(id=>({slot_key:SLOT_KEY,crew_profile_id:id}));try{const {data:d,error}=await client().rpc('backstage_create_crew_request',{p_job_type:jobType,p_job_id:jobId,p_job_name:title,p_job_date:start,p_starts_at:starts,p_ends_at:ends,p_distribution_mode:mode,p_notes:$('b77_notes')?.value.trim()||'',p_slots:[{role_key:SLOT_KEY,role_label:SLOT_LABEL,required_count:count}],p_invites:invites});if(error)throw error;closeModal();toast('Crew request published to the shared system.');if(typeof refresh==='function')refresh();}catch(e){toast(e.message||String(e));}};
 window.openCrewRequestManagerV748=async function(){if(!boss())return toast('Director access required.');openModal('<h2>🗂️ Manage Crew Requests</h2><p>Loading shared requests…</p>');try{const au=await loadManagerDB();state.authId=au.id;const list=state.requests;const html=`<h2>🗂️ Manage Crew Requests</h2><p class="muted">Requests, offers and accepted places from the shared database.</p>${(()=>{const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Guernsey',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());const day=r=>r.job_date||(r.starts_at?new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Guernsey',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(r.starts_at)):'9999-12-31');const cancelled=list.filter(r=>r.status==='cancelled'||r.status==='closed');const past=list.filter(r=>!['cancelled','closed'].includes(r.status)&&day(r)<today);const live=list.filter(r=>!['cancelled','closed'].includes(r.status)&&day(r)>=today);const group=(title,items,open)=>`<details class="card b77-group" ${open?'open':''} style="margin:12px 0"><summary style="cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between;font-size:18px;font-weight:900;padding:8px 2px"><span>${title}</span><span class="badge">${items.length}</span></summary><div style="padding-top:8px">${items.length?items.map(r=>requestCard(r,true)).join(''):'<p class="small muted">No requests in this section.</p>'}</div></details>`;return group('🟢 Live & Upcoming',live,true)+group('🕰️ Past',past,false)+group('✖ Cancelled & Closed',cancelled,false);})()}<div class="actions"><button class="secondary" onclick="closeModal()">Close</button><button onclick="staffRequestForm()">＋ Request Crew</button></div>`;openModal(html);}catch(e){openModal(`<h2>Manage Crew Requests</h2><p class="error">${esc(e.message||e)}</p><button onclick="openCrewRequestManagerV748()">Try again</button>`);}};
 window.backstageCloseRequest=async function(id,status){if(!boss())return;if(!confirm(status==='cancelled'?'Cancel this crew request?':'Close this crew request?'))return;try{const {error}=await client().rpc('backstage_close_crew_request',{p_request_id:id,p_status:status});if(error)throw error;toast(status==='cancelled'?'Request cancelled.':'Request closed.');window.openCrewRequestManagerV748();}catch(e){toast(e.message||String(e));}};
 window.backstageReopenRequest=async function(id){if(!boss())return;try{const {data:d,error}=await client().rpc('backstage_reopen_crew_request',{p_request_id:id});if(error)throw error;toast('Request reopened: '+d);window.openCrewRequestManagerV748();}catch(e){toast(e.message||String(e));}};
 window.backstageEditRequest=async function(id){if(!boss())return;try{await loadManagerDB();const r=state.requests.find(x=>x.id===id);if(!r)return toast('Request not found.');const slots=slotFor(id);const hasAccepted=allocationsFor(id).length>0;const start=r.starts_at?new Date(r.starts_at):null,end=r.ends_at?new Date(r.ends_at):null;const lockDates=hasAccepted?'disabled title="Withdraw accepted crew before changing the shift dates or times"':'';const localDate=d=>d?new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16):'';openModal(`<h2>Edit Crew Request</h2><label>Job name<input id="b77e_name" maxlength="160" value="${esc(r.job_name)}"></label><label>Job date<input id="b77e_date" type="date" value="${esc(r.job_date)}" ${lockDates}></label><div class="create-grid"><label>Start<input id="b77e_start" type="datetime-local" value="${localDate(start)}" ${lockDates}></label><label>Finish<input id="b77e_end" type="datetime-local" value="${localDate(end)}" ${lockDates}></label></div>${hasAccepted?'<p class="small muted">Dates and times are locked because crew have accepted this shift. Withdraw the allocations before rescheduling.</p>':''}<label>Notes<textarea id="b77e_notes">${esc(r.notes||'')}</textarea></label>${slots.map((s,i)=>`<div class="card"><b>${esc(s.role_label)}</b><input type="hidden" id="b77e_key_${i}" value="${esc(s.role_key)}"><label>Role label<input id="b77e_label_${i}" value="${esc(s.role_label)}"></label><label>Required crew<input id="b77e_count_${i}" type="number" min="1" max="500" value="${s.required_count}"></label></div>`).join('')}<div class="actions"><button class="secondary" onclick="closeModal()">Cancel</button><button onclick="backstageSaveRequestEdit('${id}',${slots.length})">Save changes</button></div>`);}catch(e){toast(e.message||String(e));}};
 window.backstageSaveRequestEdit=async function(id,n){const val=x=>$(x)?.value||'';const dt=x=>x?new Date(x).toISOString():null;const slots=[];for(let i=0;i<n;i++)slots.push({role_key:val('b77e_key_'+i),role_label:val('b77e_label_'+i).trim(),required_count:Number(val('b77e_count_'+i))});try{const {error}=await client().rpc('backstage_update_crew_request',{p_request_id:id,p_job_name:val('b77e_name').trim(),p_job_date:val('b77e_date'),p_starts_at:dt(val('b77e_start')),p_ends_at:dt(val('b77e_end')),p_notes:val('b77e_notes'),p_slots:slots});if(error)throw error;toast('Crew request updated.');window.openCrewRequestManagerV748();}catch(e){toast(e.message||String(e));}};
 // Shared confirmed rota: every active linked crew login can see all confirmed allocations.
 const oldCalendar=window.renderStaffCalendar;let calSeq=0;window.renderStaffCalendar=function(){if(typeof oldCalendar==='function')oldCalendar.apply(this,arguments);const seq=++calSeq;setTimeout(async()=>{const host=$('staffCalendar');if(!host||seq!==calSeq)return;let panel=$('backstageDbCalendar');if(!panel){panel=document.createElement('div');panel.id='backstageDbCalendar';host.appendChild(panel);}panel.innerHTML='<div class="card"><p class="muted">Loading confirmed crew shifts…</p></div>';try{const c=client();const {data:rows,error}=await c.rpc('backstage_list_confirmed_crew_shifts');if(error)throw error;const dateInZone=v=>v?new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Guernsey',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(v)):'';const fmtTime=v=>v?new Date(v).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Guernsey'}):'';const projected=(rows||[]).map(x=>({requestId:x.request_id,profileId:String(x.crew_profile_id||''),crewName:x.crew_name||'Crew member',from:x.job_date||dateInZone(x.starts_at),to:dateInZone(x.ends_at)||x.job_date||dateInZone(x.starts_at),title:x.job_name||'Crew shift',start:fmtTime(x.starts_at),end:fmtTime(x.ends_at)}));host.querySelectorAll('.v753-row[data-crew-profile-id]').forEach(row=>{const pid=String(row.getAttribute('data-crew-profile-id')||'');row.querySelectorAll('.v753-cell[data-calendar-date]').forEach(cell=>{const day=cell.getAttribute('data-calendar-date');const matches=projected.filter(x=>x.profileId===pid&&day>=x.from&&day<=x.to);if(!matches.length)return;cell.classList.add('db-shift');cell.style.setProperty('border','2px solid #145c3b','important');cell.style.setProperty('box-shadow','inset 0 0 0 1px #145c3b','important');if(!cell.querySelector('.db-shift-mark'))cell.insertAdjacentHTML('beforeend','<i class="db-shift-mark" style="position:absolute;right:4px;top:2px;font-size:12px;font-style:normal;font-weight:900;color:#eafff1">✓</i>');cell.title=matches.map(x=>`${x.title}${x.start?' · '+x.start:''}${x.end?'–'+x.end:''} · Confirmed for ${x.crewName}`).join('\n');cell.setAttribute('aria-label',cell.title);});});const grouped=projected.reduce((out,x)=>{let g=out.find(y=>y.requestId===x.requestId);if(!g){g={...x,crew:[]};out.push(g);}if(!g.crew.includes(x.crewName))g.crew.push(x.crewName);return out;},[]);panel.innerHTML=`<div class="card"><h3>🟢 Confirmed crew shifts</h3>${grouped.length?grouped.map(x=>`<article class="card" style="margin:10px 0;padding:14px 16px;border:1px solid #145c3b;background:rgba(42,125,75,.16)"><div style="font-size:18px;font-weight:900;color:var(--text)">${esc(x.title)}</div><div style="font-size:15px;font-weight:800;margin-top:5px">${esc(x.from)}${x.to!==x.from?' to '+esc(x.to):''}</div><div style="font-size:15px;font-weight:800;margin-top:3px">${esc(x.start||'')}${x.end?' – '+esc(x.end):''}</div><div style="font-size:15px;font-weight:900;margin-top:10px">Confirmed: ${x.crew.map(n=>esc(n)).join(', ')}</div></article>`).join(''):'<p class="small muted">No confirmed database allocations.</p>'}</div>`;}catch(e){panel.innerHTML=`<div class="card"><h3>Confirmed crew shifts</h3><p class="small muted">Could not load confirmed shifts: ${esc(e.message||e)}</p></div>`;}},800);};
 // Ensure the profile modal calls the database-backed renderer after its existing content is built.
 const oldOpenProfile=window.openCrewProfile;if(typeof oldOpenProfile==='function'&&!oldOpenProfile.__v77b){window.openCrewProfile=function(){const r=oldOpenProfile.apply(this,arguments);setTimeout(renderAvailable,150);return r;};window.openCrewProfile.__v77b=true;}

 // V71.77B9 presentation and modal navigation refinements.
 if(!document.getElementById('b77b9-ui-style')){const st=document.createElement('style');st.id='b77b9-ui-style';st.textContent=`
 .b77-request-card{width:100%;box-sizing:border-box;padding:16px!important;margin:10px 0!important;display:block}
 .b77-request-top{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;width:100%}
 .b77-request-title{font-size:19px;font-weight:850;line-height:1.2;min-width:0;overflow-wrap:anywhere}
 .b77-request-meta{display:flex;flex-wrap:wrap;gap:7px 18px;margin-top:9px;font-size:14px;font-weight:700;color:var(--muted,#aab8b0)}
 .b77-request-notes{margin:9px 0 0;font-size:13px;color:var(--muted,#aab8b0)}
 .b77-request-capacity{margin-top:10px;font-size:14px;font-weight:750}
 .b77-request-crew{margin-top:12px;width:100%}
 .b77-request-crew-heading{font-weight:850;margin-bottom:5px}
 .b77-request-crew-row{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;border-top:1px solid var(--backstage-border,#294237);width:100%;box-sizing:border-box}
 .b77-request-crew-name{font-weight:700;min-width:0;overflow-wrap:anywhere}
 .b77-request-actions{margin-top:12px;display:flex;flex-wrap:wrap;gap:8px}
 .b77-group{width:100%;box-sizing:border-box}
 #b77_personlist .b77-person-row:has(input:checked){border-color:#238653!important;background:rgba(42,125,75,.22)!important;box-shadow:inset 0 0 0 1px rgba(42,125,75,.35)!important}
 #b77_personlist .b77-person-row input{accent-color:#238653!important}
 #b77_personlist .b77-person-role{background:rgba(42,125,75,.18)!important;color:#a9d9bb!important}
 #b77_personlist .b77-person-row:has(input:checked) input{accent-color:#238653!important}
 `;document.head.appendChild(st);}
 // Keep a bounded stack of nested modal screens so Close returns to the screen that opened them.
 if(!window.__b77ModalHistoryInstalled){
  const baseOpen=window.openModal,baseClose=window.closeModal,history=[];let restoring=false;
  const modalVisible=()=>{const m=document.getElementById('modal');return !!m&&!m.classList.contains('hidden')};
  const capture=()=>{const body=document.getElementById('modalBody');if(!body)return null;const clone=body.cloneNode(true),live=body.querySelectorAll('input,textarea,select'),copy=clone.querySelectorAll('input,textarea,select');live.forEach((el,i)=>{const c=copy[i];if(!c||el.type==='file')return;if(el.type==='checkbox'||el.type==='radio'){c.checked=el.checked;if(el.checked)c.setAttribute('checked','checked');else c.removeAttribute('checked');}else if(el.tagName==='SELECT'){Array.from(c.options).forEach((o,j)=>{o.selected=!!el.options[j]?.selected;if(o.selected)o.setAttribute('selected','selected');else o.removeAttribute('selected');});}else{c.value=el.value;c.setAttribute('value',el.value);}});return {html:clone.innerHTML,scroll:body.scrollTop,heading:(body.querySelector('h1,h2,h3')?.textContent||'').trim()};};
  window.openModal=function(html){const body=document.getElementById('modalBody'),incoming=document.createElement('div');incoming.innerHTML=String(html);const nextHeading=(incoming.querySelector('h1,h2,h3')?.textContent||'').trim(),current=capture();if(!restoring&&modalVisible()&&current&&current.html.trim()&&nextHeading&&nextHeading!==current.heading){history.push(current);if(history.length>15)history.shift();}return baseOpen.call(this,html);};
  window.closeModal=function(){if(history.length){const previous=history.pop();restoring=true;baseOpen.call(this,previous.html);restoring=false;const body=document.getElementById('modalBody');if(body)body.scrollTop=previous.scroll||0;return;}return baseClose.call(this);};
  window.__b77ModalHistoryInstalled=true;
 }


 // Modal navigation history: nested Close actions return to the previous modal.
 if(!window.__b77ModalHistoryInstalled){const baseOpen=window.openModal,baseClose=window.closeModal,history=[];let restoring=false;const visible=()=>{const m=$('modal');return !!m&&!m.classList.contains('hidden');};const capture=()=>{const body=$('modalBody');if(!body)return null;const clone=body.cloneNode(true),live=body.querySelectorAll('input,textarea,select'),copy=clone.querySelectorAll('input,textarea,select');live.forEach((el,i)=>{const c=copy[i];if(!c||el.type==='file')return;if(el.type==='checkbox'||el.type==='radio'){c.checked=el.checked;}else if(el.tagName==='SELECT'){Array.from(c.options).forEach((o,j)=>o.selected=!!el.options[j]?.selected);}else c.value=el.value;});return {html:clone.innerHTML,scroll:body.scrollTop,heading:(body.querySelector('h1,h2,h3')?.textContent||'').trim()};};window.openModal=function(html){const incoming=document.createElement('div');incoming.innerHTML=String(html);const heading=(incoming.querySelector('h1,h2,h3')?.textContent||'').trim(),current=capture();if(!restoring&&visible()&&current&&current.html.trim()&&heading&&heading!==current.heading){history.push(current);if(history.length>15)history.shift();}return baseOpen.call(this,html);};window.closeModal=function(){if(history.length){const p=history.pop();restoring=true;baseOpen.call(this,p.html);restoring=false;const body=$('modalBody');if(body)body.scrollTop=p.scroll||0;return;}return baseClose.call(this);};window.__b77ModalHistoryInstalled=true;}

 console.info('Backstage V71.77B crew database integration loaded');
})();


/* V71.78 crew identity resolution fix.
   Resolve active Auth accounts against the database identity-link table only
   after the shared company state is present. Existing identity-link rows are read-only here. */
(function(){
 'use strict';
 const CRAIG_ID='user-muq3mz6d-c8ci';
 const CRAIG_AUTH_ID='83f4767c-6352-4fd3-9f4c-81fce5f620e6';
 let linkedProfileIds=new Set();
 let resolvedAuthId='';
 let resolvedProfileId='';
 let resolving=false;
 let lastUsersKey='';

 function authId(){
  try{return typeof cloudSession!=='undefined'?(cloudSession?.user?.id||''):'';}catch(e){return '';}
 }
 function usersKey(){
  const a=authId();
  const ids=(typeof data!=='undefined'&&Array.isArray(data.users)?data.users:[])
   .map(u=>String(u.id)+'/'+String(u.authUserId||'')).sort().join('|');
  return a+'::'+ids;
 }

 const originalMerge=window.applyCraigCloudIdentityMerge;
 window.applyCraigCloudIdentityMerge=function(target){
  let changed=typeof originalMerge==='function'?!!originalMerge(target):false;
  const craig=target?.users?.find(u=>String(u.id)===CRAIG_ID);
  if(craig){
   if(craig.role!=='seniorCrew'){craig.role='seniorCrew';changed=true;}
   if(craig.systemAdmin!==true){craig.systemAdmin=true;changed=true;}
   if(craig.authUserId===CRAIG_AUTH_ID&&Object.prototype.hasOwnProperty.call(craig,'cloudOnly')){delete craig.cloudOnly;changed=true;}
  }
  return changed;
 };

 window.currentUser=function(){
  const activeAuth=authId();
  if(activeAuth){
   if(resolvedAuthId===activeAuth&&resolvedProfileId){
    const resolved=(data.users||[]).find(u=>String(u.id)===String(resolvedProfileId));
    if(resolved){resolved.role=normalizeRole(resolved.role);return resolved;}
   }
   const direct=(data.users||[]).find(u=>String(u.authUserId||'')===String(activeAuth));
   if(direct){direct.role=normalizeRole(direct.role);return direct;}
   return null;
  }
  const localId=localStorage.getItem('backstage_current_user');
  const local=localId?(data.users||[]).find(u=>String(u.id)===String(localId)):null;
  if(local)local.role=normalizeRole(local.role);
  return local||null;
 };
 window.isSystemAdministrator=function(){return window.currentUser()?.systemAdmin===true;};
 window.isDirector=function(){return normalizeRole(window.currentUser()?.role)==='director'||window.isSystemAdministrator();};
 window.crewUsers=function(){
  return (data.users||[]).filter(u=>!u.cloudOnly||!!u.authUserId||linkedProfileIds.has(String(u.id)));
 };

 window.ensureCloudCrew=async function(){
  const activeAuth=authId();
  if(!activeAuth||typeof supabaseClient==='undefined'||!supabaseClient)return;
  if(resolving)return;
  resolving=true;
  try{
   let changed=window.applyCraigCloudIdentityMerge(data);
   try{
    const {data:links,error}=await supabaseClient.from('backstage_crew_identity_links')
     .select('crew_profile_id').eq('org_id','backstage-events').eq('is_active',true);
    if(error)throw error;
    linkedProfileIds=new Set((links||[]).map(x=>String(x.crew_profile_id)));
   }catch(error){console.warn('Backstage crew identity-link list unavailable',error);}
   let profileId=null;
   try{
    const {data:resolved,error}=await supabaseClient.rpc('backstage_current_crew_profile',{p_require_director:false});
    if(error)throw error;
    profileId=typeof resolved==='string'?resolved:(resolved?.crew_profile_id||resolved?.profile_id||resolved?.id||null);
   }catch(error){console.warn('Crew profile RPC unavailable; using direct Auth ID fallback',error);}
   const profile=(data.users||[]).find(u=>profileId&&String(u.id)===String(profileId))
    ||(data.users||[]).find(u=>String(u.authUserId||'')===String(activeAuth));
   if(profile){
    resolvedAuthId=activeAuth;
    resolvedProfileId=String(profile.id);
    localStorage.setItem('backstage_current_user',resolvedProfileId);
   }else{
    resolvedAuthId=activeAuth;
    resolvedProfileId='';
    localStorage.removeItem('backstage_current_user');
   }
   const craig=(data.users||[]).find(u=>String(u.id)===CRAIG_ID);
   if(craig&&activeAuth===CRAIG_AUTH_ID){
    if(craig.role!=='seniorCrew'){craig.role='seniorCrew';changed=true;}
    if(craig.systemAdmin!==true){craig.systemAdmin=true;changed=true;}
    if(Object.prototype.hasOwnProperty.call(craig,'cloudOnly')){delete craig.cloudOnly;changed=true;}
   }
   if(typeof normalizeDataShape==='function')normalizeDataShape();
   if(craig&&activeAuth===CRAIG_AUTH_ID&&Object.prototype.hasOwnProperty.call(craig,'cloudOnly'))delete craig.cloudOnly;
   localStorage.removeItem('backstage_current_auth_user');
   if(typeof persistMainData==='function')persistMainData();
   lastUsersKey=usersKey();
   if(changed&&typeof cloudVersion!=='undefined'&&cloudVersion&&typeof scheduleCloudPush==='function')scheduleCloudPush();
  }finally{resolving=false;}
 };

 const originalCloudLoad=window.cloudLoad;
 if(typeof originalCloudLoad==='function'&&!originalCloudLoad.__v178){
  const wrapped=async function(){
   const result=await originalCloudLoad.apply(this,arguments);
   await window.ensureCloudCrew();
   return result;
  };
  wrapped.__v178=true;window.cloudLoad=wrapped;
 }
 const originalDownload=window.cloudDownloadFromCloud;
 if(typeof originalDownload==='function'&&!originalDownload.__v178){
  const wrapped=async function(){
   const result=await originalDownload.apply(this,arguments);
   await window.ensureCloudCrew();
   if(typeof render==='function')render();
   return result;
  };
  wrapped.__v178=true;window.cloudDownloadFromCloud=wrapped;
 }
 const originalRender=window.render;
 if(typeof originalRender==='function'&&!originalRender.__v178){
  const wrapped=function(){
   const result=originalRender.apply(this,arguments);
   const key=usersKey();
   if(authId()&&typeof cloudVersion!=='undefined'&&cloudVersion&&key!==lastUsersKey&&!resolving){
    Promise.resolve().then(async()=>{
     await window.ensureCloudCrew();
     if(typeof render==='function')originalRender.apply(window,arguments);
    }).catch(error=>console.warn('Post-sync crew identity resolution failed',error));
   }
   return result;
  };
  wrapped.__v178=true;window.render=wrapped;
 }
 // The initial cloud load may have completed before this additive script was evaluated.
 if(authId()&&typeof cloudVersion!=='undefined'&&cloudVersion){
  Promise.resolve().then(()=>window.ensureCloudCrew()).then(()=>{if(typeof render==='function')render();})
   .catch(error=>console.warn('Initial crew identity resolution failed',error));
 }
 console.info('Backstage V71.78 crew identity resolution loaded');
})();

/* V71.79: resolve the signed-in account through its active identity-link row first.
   This avoids relying on the RPC being available and prevents cloud-only filtering
   from hiding profiles that have an active company identity link. */
(function(){
 'use strict';
 let linkedProfiles=new Set();
 let activeAuthId='';
 let activeProfileId='';
 let blockedAuthId='';
 let resolvingIdentity=false;

 function signedInAuthId(){
  try{return typeof cloudSession!=='undefined'?(cloudSession?.user?.id||''):'';}catch(e){return '';}
 }
 function findProfile(id){
  return (typeof data!=='undefined'&&Array.isArray(data.users))
   ?data.users.find(u=>String(u.id)===String(id)):null;
 }
 window.currentUser=function(){
  const auth=signedInAuthId();
  if(auth){
   if(activeAuthId===auth&&blockedAuthId===auth)return null;
   if(activeAuthId===auth&&activeProfileId){
    const profile=findProfile(activeProfileId);
    if(profile){profile.role=normalizeRole(profile.role);return profile;}
   }
   const direct=(data.users||[]).find(u=>String(u.authUserId||'')===String(auth));
   if(direct){direct.role=normalizeRole(direct.role);return direct;}
   return null;
  }
  const id=localStorage.getItem('backstage_current_user');
  const local=id?findProfile(id):null;
  if(local)local.role=normalizeRole(local.role);
  return local||null;
 };
 window.crewUsers=function(){
  return (data.users||[]).filter(u=>!u.cloudOnly||!!u.authUserId||linkedProfiles.has(String(u.id)));
 };
 window.isSystemAdministrator=function(){return window.currentUser()?.systemAdmin===true;};
 window.isDirector=function(){
  return normalizeRole(window.currentUser()?.role)==='director'||window.isSystemAdministrator();
 };
 window.ensureCloudCrew=async function(){
  const auth=signedInAuthId();
  if(!auth||typeof supabaseClient==='undefined'||!supabaseClient||resolvingIdentity)return;
  resolvingIdentity=true;
  try{
   const mergeChanged=typeof window.applyCraigCloudIdentityMerge==='function'
    ?!!window.applyCraigCloudIdentityMerge(data):false;
   let links=[];
   try{
    const result=await supabaseClient.from('backstage_crew_identity_links')
     .select('crew_profile_id,auth_user_id')
     .eq('org_id','backstage-events').eq('is_active',true);
    if(result.error)throw result.error;
    links=Array.isArray(result.data)?result.data:[];
    linkedProfiles=new Set(links.map(x=>String(x.crew_profile_id)));
   }catch(error){
    console.warn('Backstage active crew identity links could not be loaded',error);
   }

   const matches=links.filter(x=>String(x.auth_user_id)===String(auth));
   let profileId=null;
   let ambiguous=false;
   if(matches.length===1)profileId=matches[0].crew_profile_id;
   else if(matches.length>1){
    ambiguous=true;
    console.error('More than one active crew profile is linked to this Auth account. Profile selection has been stopped to protect identity records.');
   }

   if(!profileId&&!ambiguous){
    try{
     const {data:resolved,error}=await supabaseClient.rpc('backstage_current_crew_profile',{p_require_director:false});
     if(error)throw error;
     profileId=typeof resolved==='string'?resolved:(resolved?.crew_profile_id||resolved?.profile_id||resolved?.id||null);
    }catch(error){
     console.warn('Crew profile resolver RPC unavailable; using direct Auth ID fallback',error);
    }
   }

   let profile=profileId?findProfile(profileId):null;
   if(!profile&&!profileId&&!ambiguous){
    profile=(data.users||[]).find(u=>String(u.authUserId||'')===String(auth))||null;
   }
   activeAuthId=auth;
   blockedAuthId=ambiguous?auth:'';
   activeProfileId=profile?String(profile.id):'';
   if(profile)localStorage.setItem('backstage_current_user',activeProfileId);
   else localStorage.removeItem('backstage_current_user');

   if(typeof normalizeDataShape==='function')normalizeDataShape();
   localStorage.removeItem('backstage_current_auth_user');
   if(mergeChanged&&typeof persistMainData==='function'){
    persistMainData();
    if(typeof cloudVersion!=='undefined'&&cloudVersion&&typeof scheduleCloudPush==='function')scheduleCloudPush();
   }
  }finally{resolvingIdentity=false;}
 };

 const priorCloudLoad=window.cloudLoad;
 if(typeof priorCloudLoad==='function'&&!priorCloudLoad.__v179){
  const wrapped=async function(){
   const result=await priorCloudLoad.apply(this,arguments);
   await window.ensureCloudCrew();
   if(typeof render==='function')render();
   return result;
  };
  wrapped.__v179=true;
  window.cloudLoad=wrapped;
 }
 const priorDownload=window.cloudDownloadFromCloud;
 if(typeof priorDownload==='function'&&!priorDownload.__v179){
  const wrapped=async function(){
   const result=await priorDownload.apply(this,arguments);
   await window.ensureCloudCrew();
   if(typeof render==='function')render();
   return result;
  };
  wrapped.__v179=true;
  window.cloudDownloadFromCloud=wrapped;
 }
 if(signedInAuthId()&&typeof cloudVersion!=='undefined'&&cloudVersion){
  Promise.resolve().then(()=>window.ensureCloudCrew()).then(()=>{if(typeof render==='function')render();})
   .catch(error=>console.warn('V71.79 initial crew identity resolution failed',error));
 }
 console.info('Backstage V71.79 active identity-link resolution loaded');
})();


/* Main Backstage app: 27th–26th payday close-out, historical editing and export. */
(function(){
 'use strict';
 const originalTimesheet=window.hoursTimesheetHtml;
 const originalAdd=window.addHourEntry;
 const originalSave=window.saveHourEntry;
 if(typeof originalTimesheet!=='function'||typeof originalAdd!=='function'||typeof originalSave!=='function'){
   console.error('Backstage payday workflow: expected main-app timesheet functions were not found.');
   return;
 }
 const selectedPeriod=()=>window.backstageSelectedPayPeriod||currentPayPeriod();
 const periodRows=(u,p)=>(data.hours||[]).filter(x=>x.userId===u.id&&x.date>=p.start&&x.date<=p.end);
 const isSubmitted=rows=>rows.length>0&&rows.every(x=>x.status==='Submitted');
 const isHoursPageVisible=()=>{const el=document.getElementById('hours');return !!el&&!el.classList.contains('hidden')};

 window.hoursTimesheetHtml=function(u,p,isPrevious=false){
   const rows=periodRows(u,p),locked=isSubmitted(rows);
   let html=originalTimesheet.call(this,u,p,isPrevious);
   const oldActions='<div class="actions timesheet-top-actions"><button onclick="addHourEntry()">＋ Add Hours</button></div>';
   let actions;
   if(locked){
     actions='<div class="actions timesheet-top-actions"><span class="small muted">This timesheet has been submitted and is locked.</span><button class="secondary" onclick="exportSelectedHoursExcel()">📥 Export Excel</button></div>';
   }else{
     actions='<div class="actions timesheet-top-actions"><button onclick="addHourEntry()">＋ Add Hours</button>'+(rows.length?'<button class="secondary" onclick="exportSelectedHoursExcel()">📥 Export Excel</button>':'')+'</div>';
   }
   if(html.includes(oldActions))html=html.replace(oldActions,actions);
   else if(!html.includes('exportSelectedHoursExcel'))html=html.replace('<div class="timesheet-list">',actions+'<div class="timesheet-list">');
   if(rows.length&&!locked&&!html.includes('onclick="submitHoursPeriod()"')){
     html+='<div class="timesheet-submit"><button class="green" style="width:100%" onclick="submitHoursPeriod()">Confirm &amp; Submit Pay Period</button><div class="small muted">Check all shifts, including the 26th. Submission locks this selected pay period.</div></div>';
   }
   return html;
 };

 window.addHourEntry=function(existingId,presetDate){
   const u=currentUser();if(!u)return showLoginOverlay();
   const p=selectedPeriod(),historical=isHoursPageVisible()&&p.key!==currentPayPeriod().key;
   const rows=periodRows(u,p),locked=isSubmitted(rows);
   if(historical&&locked&&!existingId)return alert('This pay period has already been submitted and is locked.');
   const date=presetDate||(historical?p.end:undefined);
   return originalAdd.call(this,existingId,date);
 };

 window.saveHourEntry=function(id){
   const u=currentUser();if(!u)return;
   const p=selectedPeriod(),historical=isHoursPageVisible()&&p.key!==currentPayPeriod().key;
   const date=document.getElementById('h_date')?.value;
   if(historical&&date&&(date<p.start||date>p.end))return alert('This timesheet covers '+p.start+' to '+p.end+'. Please choose a date within this pay period.');
   if(historical){
     const previousOpen=window.openHoursTracker;
     window.openHoursTracker=function(){window.backstageSelectedPayPeriod=p;showPage('hours');renderHoursPage(u,p,true);};
     try{return originalSave.call(this,id);}
     finally{window.openHoursTracker=previousOpen;}
   }
   return originalSave.call(this,id);
 };

 window.exportSelectedHoursExcel=function(){
   const u=currentUser();if(!u)return showLoginOverlay();
   const p=selectedPeriod(),rows=periodRows(u,p).slice().sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
   if(!rows.length)return alert('No hours to export for this pay period.');
   const output=rows.map(x=>{
     const segments=Array.isArray(x.segments)&&x.segments.length?x.segments:[];
     const rate=segments.length?segments.map(s=>{
       const rateValue=Number(s.rateSnapshot!=null?s.rateSnapshot:wageRateFor(u,s.rateType||'standard'));
       return hourRateTypeLabel(s.rateType||'standard')+' £'+rateValue.toFixed(2)+'/hr';
     }).join(' | '):hourRateTypeLabel(x.rateType||'standard')+' £'+Number(hourRateForEntry(x)||0).toFixed(2)+'/hr';
     return {
       Date:x.date||'',
       'Time in':x.start||'',
       'Time Out':x.finish||'',
       Hours:Number((minutesForHourEntry(x)/60).toFixed(2)),
       Rate:rate,
       Amount:Number(wageForEntry(x).toFixed(2)),
       Job:hourWorkLabel(x)
     };
   });
   const totalHours=rows.reduce((sum,x)=>sum+minutesForHourEntry(x),0)/60;
   const totalAmount=rows.reduce((sum,x)=>sum+wageForEntry(x),0);
   output.push({Date:'TOTAL', 'Time in':'','Time Out':'',Hours:Number(totalHours.toFixed(2)),Rate:'',Amount:Number(totalAmount.toFixed(2)),Job:''});
   const filename=`backstage_Timesheet_${p.start}_to_${p.end}`;
   if(window.XLSX){
     const ws=XLSX.utils.json_to_sheet(output),wb=XLSX.utils.book_new();
     XLSX.utils.book_append_sheet(wb,ws,'Timesheet');XLSX.writeFile(wb,filename+'.xlsx');
   }else{
     const csv=[Object.keys(output[0]).join(','),...output.map(r=>Object.values(r).map(v=>`"${String(v).replaceAll('"','""')}"`).join(','))].join('\n');
     const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=filename+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
   }
 };

 window.submitHoursPeriod=function(){
   const u=currentUser();if(!u)return showLoginOverlay();
   const p=selectedPeriod(),all=periodRows(u,p),pending=all.filter(x=>x.status!=='Submitted');
   if(!pending.length)return alert('There are no unsubmitted hours in this pay period.');
   openModal(`<h2>Confirm and submit timesheet?</h2><p>You are submitting <b>${p.start}</b> to <b>${p.end}</b>.</p><div class="profile-stat"><span>Unsubmitted entries</span><b>${pending.length}</b></div><div class="profile-stat"><span>Total period hours</span><b>${formatHours(all.reduce((n,x)=>n+minutesForHourEntry(x),0))}</b></div><p class="muted">Please check that the 26th has been added and all shifts are correct. Once submitted, these entries are locked.</p><div class="actions"><button class="secondary" onclick="closeModal();renderHoursPage(currentUser(),window.backstageSelectedPayPeriod,window.backstageSelectedPayPeriod.key!==currentPayPeriod().key)">Go Back</button><button class="green" onclick="confirmSubmitHoursPeriod()">Yes, confirm and submit</button></div>`);
 };

 window.confirmSubmitHoursPeriod=function(){
   const u=currentUser();if(!u)return showLoginOverlay();
   const p=selectedPeriod(),pending=periodRows(u,p).filter(x=>x.status!=='Submitted');
   if(!pending.length)return alert('There are no unsubmitted hours in this pay period.');
   const at=new Date().toISOString();pending.forEach(x=>{x.status='Submitted';x.submittedAt=at;});
   save();logActivity({itemName:u.name,action:'Hours submitted',at,details:`Pay period ${p.start} to ${p.end}`});save();
   closeModal();window.backstageSelectedPayPeriod=p;renderHoursPage(u,p,p.key!==currentPayPeriod().key);
   openModal(`<h2>✅ Timesheet submitted</h2><p>Your timesheet for <b>${p.start}</b> to <b>${p.end}</b> has been submitted successfully.</p><p class="muted">These entries are now locked. Your next pay period starts on the 27th.</p><button class="green" style="width:100%" onclick="closeModal()">Return to timesheet</button>`);
 };
})();
