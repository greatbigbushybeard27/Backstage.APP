(function(){
 'use strict';
 const state={view:'hub',filter:'All Crew',search:'',selectedId:null,tab:'profile',privateDocs:[],privateDocsUserId:null,docsLoading:false,privateDocsLoaded:false,privateDocsError:''};
 const safe=v=>typeof esc==='function'?esc(String(v??'')):String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const users=()=>((data.users||[]).filter(u=>u&&u.id&&String(u.name||'').trim().toLowerCase()!=='backstage crew').slice().sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''))));
 const director=()=>typeof isDirector==='function'&&isDirector();
 const typeOf=u=>{
   const vals=[u?.staffType,u?.employmentType,u?.employmentCategory,u?.crewType].filter(v=>v!==undefined&&v!==null&&String(v).trim()!=='').map(v=>String(v).toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' ').trim());
   if(vals.some(v=>['casual','casual crew','part time','part time crew','parttime'].includes(v)))return 'Part Time Crew';
   return 'Regular Crew';
 };
 const roleOf=u=>typeof roleLabel==='function'?roleLabel(u.role):(u.role||'Crew');
 const money=n=>'£'+(Number(n)||0).toFixed(2);
 const current=()=>users().find(u=>String(u.id)===String(state.selectedId))||null;
 const initials=u=>String(u?.name||'?').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase();
 const avatar=u=>{
   try{if(typeof crewAvatarSVG==='function')return `<div class="bv165-avatar">${crewAvatarSVG(u,38)}</div>`;}catch(e){}
   return `<div class="bv165-avatar">${safe(initials(u))}</div>`;
 };
 const countType=t=>users().filter(u=>typeOf(u)===t).length;
 function renderHub(){
   const el=document.getElementById('crewManagement');if(!el)return;
   el.innerHTML=`<div class="card"><div class="section-head"><div><h2 style="margin:0">👥 Crew Management</h2><div class="muted">All crew administration in one place.</div></div></div>
    <div class="v757-section-label">Crew records</div>
    <div class="bv165-hub-grid">
     <div class="create-card"><div class="create-icon">👥</div><h3>Crew Profiles</h3><p>One directory for All Crew, Regular Crew and Part Time Crew.</p><button onclick="openCrewProfilesBV165()">Open Crew Profiles</button></div>
     <div class="create-card"><div class="create-icon">🦺</div><h3>Part Time Inductions</h3><p>Review induction submissions, acknowledgements and induction links.</p><button onclick="openCasualCrewManagement()">Open Part Time Inductions</button></div>
     <div class="create-card"><div class="create-icon">⏱️</div><h3>Crew Hours</h3><p>Review timesheets, approve hours and export records.</p><button onclick="openAdminHours()">Open Crew Hours</button></div>
    </div>
    <div class="v757-section-label">Requests and staffing</div>
    <div class="bv165-hub-grid">
     <div class="create-card"><div class="create-icon">📣</div><h3>Request Crew</h3><p>Publish a dated shift or request crew for an existing job.</p><button onclick="staffRequestForm()">＋ Request Crew</button></div>
     <div class="create-card"><div class="create-icon">🗂️</div><h3>Manage Requests</h3><p>Review accepted crew, adjust requests and close or reopen shifts.</p><button onclick="openCrewRequestManagerV748()">Manage Requests</button></div>
     
    </div></div>`;
 }
 function crewDisplayDateBV195(value){if(!value)return '';const m=String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);if(m)return m[3]+'/'+m[2]+'/'+m[1].slice(-2);const d=new Date(value);return Number.isNaN(d.getTime())?String(value):[String(d.getDate()).padStart(2,'0'),String(d.getMonth()+1).padStart(2,'0'),String(d.getFullYear()).slice(-2)].join('/');}
 function crewParseDateBV195(value){const v=String(value||'').trim();if(!v)return '';let m=v.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2}|\d{4})$/);if(m){let y=Number(m[3]);if(m[3].length===2)y+=y>=50?1900:2000;const d=new Date(y,Number(m[2])-1,Number(m[1]));if(d.getFullYear()!==y||d.getMonth()!==Number(m[2])-1||d.getDate()!==Number(m[1]))return '';return y+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}return /^\d{4}-\d{2}-\d{2}$/.test(v)?v:'';}
 function profileSummaryRows(rows){return rows.map(([k,v])=>{const shown=k==='Date of birth'?crewDisplayDateBV195(v):v;return `<div class="bv165-info-row"><span>${safe(k)}</span><b>${safe(shown||'Not recorded')}</b></div>`;}).join('');}
 function renderProfileTab(u){
   const p=u.personnel||{},type=typeOf(u),roles=Array.isArray(u.crewRoles)?u.crewRoles:[],quals=Array.isArray(u.crewQualifications)?u.crewQualifications:[];
   const ack=u.hsTrainingAcknowledgements||{},ackCount=Object.keys(ack).length;
   const expiry=state.privateDocs.filter(d=>d.expiry_date).map(d=>{const days=Math.ceil((new Date(d.expiry_date+'T23:59:59').getTime()-Date.now())/86400000);return {name:d.document_name,date:d.expiry_date,days};}).filter(x=>x.days<=30).sort((a,b)=>a.days-b.days);
   return `<div class="bv165-info-grid">
    <section class="bv165-info-card"><h3>♙ Personal Details</h3><div class="bv165-info-rows">${profileSummaryRows([['Phone',p.phone||u.phone],['Email',p.email||u.email],['Date of birth',p.dateOfBirth],['Emergency contact',p.emergencyContact],['Emergency phone',p.emergencyPhone]])}</div></section>
    <section class="bv165-info-card"><h3>▣ Employment</h3><div class="bv165-info-rows">${profileSummaryRows([['Employment type',type],['Role',roleOf(u)],['Start date',p.startDate],['Status',p.status||'Active']])}<div class="bv165-info-row"><span>Change type</span><select aria-label="Employment type" onchange="setCrewEmploymentType('${safe(u.id)}',this.value)"><option value="Regular Crew" ${type==='Regular Crew'?'selected':''}>Regular Crew</option><option value="Part Time Crew" ${type==='Part Time Crew'?'selected':''}>Part Time Crew</option></select></div></div></section>
    <section class="bv165-info-card"><h3>🧰 Roles &amp; Skills</h3><div class="bv165-chip-list">${roles.concat(quals).map(x=>`<span class="bv165-chip">${safe(x)}</span>`).join('')||'<span class="muted small">No roles or qualifications recorded yet.</span>'}</div></section>
    <section class="bv165-info-card"><h3>🦺 Health &amp; Safety</h3><div class="bv165-info-rows">${profileSummaryRows([['Acknowledgements',String(ackCount)],['Employment status',p.status||'Active']])}</div></section>
   </div>${expiry.length?`<div class="bv165-expiry"><b>⚠ Expiry alerts</b>${expiry.map(x=>`<div class="bv165-info-row"><span>${safe(x.name)}</span><b>${x.days<0?'Expired':`Expires ${safe(x.date)}`}</b></div>`).join('')}</div>`:''}
   <div class="bv165-form-actions"><button onclick="openDirectorCrewProfileV758('${safe(u.id)}')">Edit Profile</button></div>`;
 }
 function renderQualificationsTab(u){
   const roles=['General Crew','Drivers','Sound Tech','Lighting Tech'],quals=['MEWP','Telehandler','CAT C Driver','Forklift'];
   const checks=(field,items)=>items.map(item=>`<label class="bv165-info-row" style="display:flex;align-items:center;gap:10px"><input type="checkbox" ${((u[field]||[]).includes(item))?'checked':''} onchange="saveCrewCapability('${safe(u.id)}','${field}','${safe(item)}',this.checked)"><span>${safe(item)}</span></label>`).join('');
   return `<div class="bv165-info-grid"><section class="bv165-info-card"><h3>👷 Crew Roles</h3><div class="bv165-info-rows">${checks('crewRoles',roles)}</div></section><section class="bv165-info-card"><h3>🏅 Additional Qualifications</h3><div class="bv165-info-rows">${checks('crewQualifications',quals)}</div></section></div><p class="muted small" style="margin-top:12px">Select the crew roles and qualifications this person is authorised or trained to undertake. Upload supporting certificates in Documents.</p>`;
 }
 function renderPayTab(u){
   const w=typeof ensureWageSettings==='function'?ensureWageSettings(u):(u.wageSettings||{});
   return `<section class="bv165-info-card"><h3>💷 Pay Rates · Director only</h3><div class="bv165-content"><div class="bv165-form-grid">
    <label>Standard hourly rate (£)<input id="bv165-rate" type="number" min="0" step="0.01" value="${Number(w.standardRate||0).toFixed(2)}"></label>
    <label>Enhanced rate 1 (£)<input id="bv165-rate1" type="number" min="0" step="0.01" value="${Number(w.enhanced1Rate||0).toFixed(2)}"></label>
    <label>Enhanced rate 2 (£)<input id="bv165-rate2" type="number" min="0" step="0.01" value="${Number(w.enhanced2Rate||0).toFixed(2)}"></label>
    <label>Tax deduction (%)<input id="bv165-tax" type="number" min="0" max="100" step="0.01" value="${Number(w.taxPercent||0).toFixed(2)}"></label>
   </div><div class="bv165-form-actions"><button onclick="saveCrewPayBV165('${safe(u.id)}')">Save Pay Rates</button></div><p class="small muted">Existing timesheet rate snapshots are not rewritten when rates change.</p></div></section>`;
 }
 function renderNotesTab(u){
   const notes=u.personnel?.notes||'';
   return `<section class="bv165-info-card"><h3>📝 Director Notes</h3><div class="bv165-content"><p class="muted small">Private management notes attached to this crew member.</p><textarea id="bv165-notes" rows="7" placeholder="Add internal notes about this crew member…">${safe(notes)}</textarea><div class="bv165-form-actions"><button onclick="saveCrewNotesBV165('${safe(u.id)}')">Save Notes</button></div></div></section>`;
 }
 function renderDocsTab(u){
   const docs=typeof ensureV51==='function'?ensureV51().documents.filter(d=>String(d.userId)===String(u.id)):[];
   const local=docs.map(d=>`<div class="bv165-doc-row"><div><b>${safe(d.name)}</b><div class="small muted">${safe(d.type||'Document')} · ${d.createdAt?safe(new Date(d.createdAt).toLocaleDateString('en-GB')):''}</div></div><button class="secondary" onclick="viewV51File('${safe(d.id)}')">View</button></div>`).join('');
   const privateRows=state.privateDocsUserId!==String(u.id)?'<p class="muted small">Loading private compliance records…</p>':state.docsLoading?'<p class="muted small">Loading private compliance records…</p>':state.privateDocsError?`<p class="muted small">Could not load private compliance records: ${safe(state.privateDocsError)}</p>`:state.privateDocs.length?state.privateDocs.map(d=>`<div class="bv165-doc-row"><div><b>${safe(d.document_name)}</b><div class="small muted">${safe(d.document_type)} · Expiry ${safe(d.expiry_date||'Not recorded')}</div></div><button class="secondary" onclick="openRegularCrewDoc('${safe(d.id)}')">View</button></div>`).join(''):'<p class="muted small">No private compliance records uploaded.</p>';
   return `<section class="bv165-info-card"><h3>📁 Documents &amp; Certificates</h3><div class="bv165-content">
    <div class="bv165-form-grid"><label>Document type<select id="bv165-doc-type"><option>Driving licence</option><option>Qualification / certificate</option><option>First aid</option><option>Risk assessment / H&amp;S</option><option>Insurance</option><option>General document</option></select></label><label>Document name<input id="bv165-doc-name" maxlength="180" placeholder="e.g. IPAF certificate"></label><label>Expiry date (optional)<input lang="en-GB" id="bv165-doc-expiry" type="date"></label><label>File (PDF, JPG, PNG, WEBP, DOC or DOCX, max 20 MB)<input id="bv165-doc-file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"></label></div>
    <div class="bv165-form-actions"><button onclick="uploadCrewDocBV165('${safe(u.id)}')">Upload Document</button></div>
    <h4 style="margin:18px 0 6px">Private compliance records</h4>${privateRows||'<p class="muted small">No private records uploaded.</p>'}
    <h4 style="margin:18px 0 6px">Profile documents</h4>${local||'<p class="muted small">No profile documents uploaded.</p>'}
   </div></section>`;
 }
 function renderWorkspace(){
   const el=document.getElementById('crewManagement');if(!el)return;
   if(!director()){el.innerHTML='<div class="card"><h2>🔒 Crew Management</h2><p class="muted">Director access required.</p></div>';return;}
   const all=users(),filtered=all.filter(u=>(state.filter==='All Crew'||typeOf(u)===state.filter)&&String(u.name||'').toLowerCase().includes(state.search.toLowerCase()));
   if(!state.selectedId||!filtered.some(u=>String(u.id)===String(state.selectedId)))state.selectedId=filtered[0]?.id||null;
   const u=current();
   const list=filtered.map(person=>`<button class="bv165-person ${String(person.id)===String(state.selectedId)?'active':''}" onclick="selectCrewProfileBV165('${safe(person.id)}')">${avatar(person)}<span class="bv165-person-meta"><span class="bv165-person-name">${safe(person.name)}</span><span class="bv165-person-role">${safe(roleOf(person))}</span></span><span class="bv165-badge ${typeOf(person)==='Part Time Crew'?'parttime':''}">${typeOf(person)==='Part Time Crew'?'Part Time':'Regular'}</span></button>`).join('');
   const tabContent=!u?'<div class="bv165-empty">No crew members match this filter.</div>':state.tab==='profile'?renderProfileTab(u):state.tab==='documents'?renderDocsTab(u):state.tab==='qualifications'?renderQualificationsTab(u):state.tab==='pay'?renderPayTab(u):renderNotesTab(u);
   const p=u?.personnel||{};
   const header=u?`<div class="bv165-profile-top"><div class="bv165-profile-avatar">${avatar(u).replace('bv165-avatar','bv165-profile-avatar').replace('width:38','width:60')}</div><div class="bv165-profile-title"><h2>${safe(u.name)}</h2><p>${safe(roleOf(u))}</p></div><div class="bv165-profile-actions"><button class="secondary" onclick="openDirectorCrewProfileV758('${safe(u.id)}')">Edit Profile</button><button class="secondary" onclick="newCrewMember()">＋ Add Crew</button></div></div>
    <div class="bv165-summary"><div class="bv165-summary-item"><span class="bv165-summary-label">Employment</span><span class="bv165-summary-value">${typeOf(u)}</span></div><div class="bv165-summary-item"><span class="bv165-summary-label">Phone</span><span class="bv165-summary-value">${safe(p.phone||u.phone||'Not recorded')}</span></div><div class="bv165-summary-item"><span class="bv165-summary-label">Email</span><span class="bv165-summary-value">${safe(p.email||u.email||'Not recorded')}</span></div></div>
    <nav class="bv165-tabs">${[['profile','Profile'],['documents','Documents'],['qualifications','Qualifications'],['pay','Pay'],['notes','Notes']].map(([key,label])=>`<button class="bv165-tab ${state.tab===key?'active':''}" onclick="setCrewProfileTabBV165('${key}')">${label}</button>`).join('')}</nav><div class="bv165-content">${tabContent}</div>`:'<div class="bv165-empty">Add a crew member to get started.</div>';
   el.innerHTML=`<div class="bv165-shell">
    <div class="bv165-heading"><div><h2>👥 Crew Profiles</h2><p>Manage your team, employment type, roles, qualifications and documents.</p></div><div class="bv165-heading-actions"><button class="secondary" onclick="crewProfilesBackBV165()">← Crew Management</button><button onclick="newCrewMember()">＋ Add Crew</button></div></div>
    <div class="bv165-filters">
     ${['All Crew','Regular Crew','Part Time Crew'].map(f=>`<button class="bv165-filter ${state.filter===f?'active':'secondary'}" onclick="setCrewProfileFilterBV165('${f}')">${f} <span class="bv165-count">(${f==='All Crew'?all.length:countType(f)})</span></button>`).join('')}
     <input class="bv165-search" id="bv165-search" placeholder="Search crew…" value="${safe(state.search)}" oninput="searchCrewProfilesBV165(this.value)">
    </div>
    <div class="bv165-layout"><aside class="bv165-panel bv165-team-panel"><div class="bv165-panel-head"><span>Team Members</span><span class="bv165-count">${filtered.length} shown</span></div><div class="bv165-team-list">${list||'<div class="bv165-empty">No crew members found.</div>'}</div></aside>
     <section class="bv165-panel bv165-profile">${header}</section></div></div>`;
   if(u&&state.tab==='documents'&&state.privateDocsUserId!==String(u.id))loadPrivateDocs(u.id);
 }
 async function loadPrivateDocs(id){
   state.privateDocsUserId=String(id);state.privateDocs=[];state.docsLoading=true;state.privateDocsLoaded=false;state.privateDocsError='';
   renderWorkspace();
   try{
     if(typeof supabaseClient==='undefined'||!supabaseClient)throw new Error('Cloud connection unavailable');
     const {data:rows,error}=await supabaseClient.from('backstage_crew_documents').select('*').eq('crew_user_id',String(id)).order('uploaded_at',{ascending:false}).limit(200);
     if(error)throw error;state.privateDocs=rows||[];
   }catch(e){console.warn('Crew profile private documents unavailable:',e);state.privateDocs=[];state.privateDocsError=e?.message||String(e);}
   state.docsLoading=false;state.privateDocsLoaded=true;
   if(state.view==='profiles'&&state.tab==='documents'&&String(current()?.id)===String(id))renderWorkspace();
 }
 window.openCrewProfilesBV165=function(id){if(!director())return alert('Director access required.');state.view='profiles';state.filter='All Crew';state.search='';state.selectedId=id||users()[0]?.id||null;state.tab='profile';state.privateDocsUserId=null;state.privateDocs=[];showPage('crewManagement');};
 window.openCrewProfilesV747=window.openCrewProfilesBV165;
 window.openRegularCrewRecords=async function(){return window.openCrewProfilesBV165();};
 window.selectCrewProfileBV165=function(id){state.selectedId=id;state.tab='profile';state.privateDocsUserId=null;state.privateDocs=[];renderWorkspace();};
 window.setCrewProfileTabBV165=function(tab){if(!['profile','documents','qualifications','pay','notes'].includes(tab))return;state.tab=tab;renderWorkspace();};
 window.setCrewProfileFilterBV165=function(filter){state.filter=filter;renderWorkspace();};
 window.searchCrewProfilesBV165=function(value){state.search=String(value||'');const pos=state.search.length;renderWorkspace();const input=document.getElementById('bv165-search');if(input){input.focus();try{input.setSelectionRange(pos,pos)}catch(e){}}};
 window.crewProfilesBackBV165=function(){state.view='hub';renderCrewManagementPage();};
 window.saveCrewPayBV165=function(id){
   if(!director())return alert('Director access required.');
   const u=users().find(x=>String(x.id)===String(id));if(!u)return;
   const val=id=>Number(document.getElementById(id)?.value),rate=val('bv165-rate'),r1=val('bv165-rate1'),r2=val('bv165-rate2'),tax=val('bv165-tax');
   if([rate,r1,r2,tax].some(x=>!Number.isFinite(x)||x<0)||tax>100)return alert('Enter valid non-negative rates and a tax percentage from 0 to 100.');
   u.wageSettings={...(u.wageSettings||{}),standardRate:rate,enhanced1Rate:r1,enhanced2Rate:r2,taxPercent:tax};
   if(typeof persist==='function')persist();else if(typeof save==='function')save();
   renderWorkspace();alert('Pay rates saved.');
 };
 window.saveCrewNotesBV165=function(id){
   if(!director())return alert('Director access required.');
   const u=users().find(x=>String(x.id)===String(id));if(!u)return;
   u.personnel=u.personnel||{};u.personnel.notes=document.getElementById('bv165-notes')?.value||'';
   if(typeof persist==='function')persist();else if(typeof save==='function')save();
   renderWorkspace();alert('Crew notes saved.');
 };
 window.uploadCrewDocBV165=async function(id){
   if(!director())return alert('Director access required.');
   const u=users().find(x=>String(x.id)===String(id));if(!u)return;
   const file=document.getElementById('bv165-doc-file')?.files?.[0],name=(document.getElementById('bv165-doc-name')?.value||'').trim(),type=document.getElementById('bv165-doc-type')?.value||'General document',expiry=document.getElementById('bv165-doc-expiry')?.value||null;
   if(!file||!name)return alert('Enter a document name and choose a file.');
   if(file.size>20*1024*1024)return alert('The file must be 20 MB or smaller.');
   try{
     const path=`backstage-events/${u.id}/${crypto.randomUUID()}.${(file.name.split('.').pop()||'file').toLowerCase()}`;
     const {error:upError}=await supabaseClient.storage.from('backstage-crew-docs').upload(path,file,{upsert:false,contentType:file.type||'application/octet-stream'});
     if(upError)throw upError;
     const {data:auth}=await supabaseClient.auth.getUser();
     const {error:upd}=await supabaseClient.from('backstage_crew_documents').update({is_latest:false}).eq('crew_user_id',String(u.id)).eq('document_type',type).eq('is_latest',true);
     if(upd)throw upd;
     const {error:ins}=await supabaseClient.from('backstage_crew_documents').insert({crew_user_id:String(u.id),crew_name:u.name,document_type:type,document_name:name,storage_path:path,expiry_date:expiry,uploaded_by:auth.user.id,is_latest:true});
     if(ins)throw ins;
     state.privateDocsUserId=null;await loadPrivateDocs(id);alert('Document uploaded securely. Previous versions are retained.');
   }catch(e){alert('Document upload failed: '+(e.message||e));}
 };
 const oldRender=window.renderCrewManagementPage;
 window.renderCrewManagementPage=function(){
   if(state.view==='profiles')renderWorkspace();
   else renderHub();
 };
 // Keep both legacy profile entry points pointing at the one integrated workspace.
 window.openCrewProfilesV747=window.openCrewProfilesBV165;
 window.openRegularCrewRecords=async function(){return window.openCrewProfilesBV165();};
})();
