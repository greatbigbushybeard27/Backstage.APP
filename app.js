
const KEY='avtracker_v1';
let data;
function ensureNotifications(){data.notifications=Array.isArray(data.notifications)?data.notifications:[];}
function notificationKey(key){ensureNotifications();return data.notifications.some(n=>n.key===key);}
function addNotification(type,title,message,key,opts={}){ensureNotifications();if(notificationKey(key))return false;data.notifications.unshift({id:makeId('note'),key,type,title,message,at:new Date().toISOString(),read:false});data.notifications=data.notifications.slice(0,200);save();if(opts.phone&&'Notification' in window&&Notification.permission==='granted'){try{new Notification(title,{body:message,tag:key})}catch(e){}}return true;}
function unreadNotificationCount(){ensureNotifications();const openTasks=(data.tasks||[]).filter(t=>t.status!=='Complete').length;return data.notifications.filter(n=>!n.read).length+openTasks;}
function renderNotificationBadge(){const b=document.getElementById('navNotificationBadge');if(!b)return;const n=unreadNotificationCount();b.textContent=n>99?'99+':n;b.classList.toggle('hidden',n===0);}
async function enableNotifications(){if(!('Notification' in window))return alert('This phone/browser does not support notifications.');const p=await Notification.requestPermission();if(p==='granted'){addNotification('info','Notifications enabled','Portaloo servicing and wind alerts can now notify this phone when the app is active.','notifications-enabled-'+new Date().toISOString().slice(0,10),{phone:false});renderNotifications();renderNotificationBadge();}else alert('Notification permission was not granted.');}
function markNotificationsRead(){ensureNotifications();data.notifications.forEach(n=>n.read=true);save();renderNotifications();renderNotificationBadge();}
function renderNotifications(){
 const el=document.getElementById('notifications');if(!el)return;ensureNotifications();data.tasks=Array.isArray(data.tasks)?data.tasks:[];
 const arr=data.notifications;const tasks=data.tasks.slice().sort((a,b)=>String(a.status).localeCompare(String(b.status))||String(a.dueDate||'').localeCompare(String(b.dueDate||'')));
 const taskHtml=`<div class="card"><div class="section-head"><div><h2 style="margin:0">✅ Tasks</h2><div class="muted">Off-job tasks and reminders for the team.</div></div><button onclick="addTask()">＋ Add task</button></div>${tasks.length?tasks.map(t=>{const done=t.status==='Complete';return `<div class="notification-card ${done?'task-complete':''}" style="margin:8px 0;opacity:${done?'.65':'1'}"><div class="row"><div style="flex:1"><b>${esc(t.title||'Task')}</b>${t.details?`<div style="margin-top:4px">${esc(t.details)}</div>`:''}<div class="small notification-time">${t.dueDate?`Due ${esc(t.dueDate)} • `:''}${done?'Completed':'Open'}${t.createdBy?` • ${esc(t.createdBy)}`:''}</div></div><div class="actions"><button class="secondary" onclick="toggleTask('${t.id}')">${done?'Reopen':'Complete'}</button>${canDeleteJobs()?`<button class="danger" onclick="deleteTask('${t.id}')">Delete</button>`:''}</div></div></div>`}).join(''):'<div class="notification-empty">No tasks yet.</div>'}</div>`;
 el.innerHTML=`<div class="card"><div class="section-head"><div><h2 style="margin:0">🔔 Notification Centre</h2><div class="muted">Portaloo servicing, wind alerts and team tasks.</div></div><div class="actions"><button class="secondary" onclick="enableNotifications()">Enable phone alerts</button><button class="secondary" onclick="markNotificationsRead()">Mark all read</button></div></div><div class="small" style="margin:8px 0">Phone notifications require permission. Alerts are also kept here as a history.</div></div>${taskHtml}${arr.length?arr.map(n=>`<div class="card notification-card ${n.type==='alert'?'alert':n.type==='warning'?'warning':''}" style="opacity:${n.read?'.72':'1'}"><div class="row"><div><b>${esc(n.title)}</b><div style="margin-top:5px">${esc(n.message)}</div><div class="notification-time">${new Date(n.at).toLocaleString('en-GB')}</div></div>${n.read?'':'<span class="badge">NEW</span>'}</div></div>`).join(''):'<div class="card notification-empty">No notifications yet.</div>'}`;renderNotificationBadge();
}
function addTask(){openModal(`<h2>＋ Add task</h2><label>Task</label><input id="task_title" placeholder="Tidy the yard"><label>Details</label><textarea id="task_details" rows="4" placeholder="Add any useful instructions"></textarea><label>Due date</label><input id="task_due" type="date"><button onclick="saveTask()">Add task</button>`)}
function saveTask(){const title=v('task_title');if(!title)return alert('Enter a task.');data.tasks=data.tasks||[];const t={id:makeId('task'),title,details:v('task_details'),dueDate:v('task_due'),status:'Open',createdBy:currentUserName(),createdById:currentUser()?.id||null,createdAt:new Date().toISOString()};data.tasks.push(t);logActivity({itemName:title,action:'Task added',at:new Date().toISOString()});save();closeModal();renderNotifications();renderNotificationBadge()}
function toggleTask(id){const t=(data.tasks||[]).find(x=>x.id===id);if(!t)return;t.status=t.status==='Complete'?'Open':'Complete';t.completedAt=t.status==='Complete'?new Date().toISOString():'';logActivity({itemName:t.title,action:t.status==='Complete'?'Task completed':'Task reopened',at:new Date().toISOString()});save();renderNotifications();renderNotificationBadge()}
function deleteTask(id){if(!requireTaskDelete())return;const t=(data.tasks||[]).find(x=>x.id===id);if(!t)return;if(!confirm(`Delete task "${t.title}"? This cannot be undone.`))return;data.tasks=data.tasks.filter(x=>x.id!==id);logActivity({itemName:t.title,action:'Task deleted',at:new Date().toISOString()});save();renderNotifications();renderNotificationBadge()}
function checkPortalooServiceNotifications(){ensureNotifications();const jobs=data.portalooJobs||[];jobs.forEach(j=>{if(j.status==='Complete')return;const due=portalooServiceDueDate(j);if(!due)return;const d=new Date(due+'T00:00:00'),today=new Date();today.setHours(0,0,0,0);const diff=Math.round((d-today)/86400000);if(diff<=1){const overdue=diff<0;const key=`portaloo-service-${j.id}-${due}`;addNotification(overdue?'alert':'warning',overdue?'Portaloo service overdue':'Portaloo service due',`${j.name}: ${overdue?'service is overdue.':'service is due '+(diff===0?'today.':'tomorrow.')}`,key,{phone:true});}});}
function checkWindNotification(kmh,gust){const k=Number(kmh)||0,g=Number(gust)||0;const level=(k>=40||g>=55)?'alert':(k>=25||g>=40)?'warning':'';if(!level)return;const bucket=level+'-'+new Date().toISOString().slice(0,13);const msg=`Guernsey wind is ${Math.round(k)} km/h with gusts up to ${Math.round(g)} km/h. Review outdoor/marquee work.`;addNotification(level,level==='alert'?'High wind warning':'Elevated wind warning',msg,'wind-'+bucket,{phone:true});renderNotificationBadge();}

try{data=JSON.parse(localStorage.getItem(KEY)||'{"items":[],"jobs":[],"history":[],"users":[],"vans":[],"hours":[]}')}catch(e){data={items:[],jobs:[],history:[],users:[],vans:[],hours:[]}}
data.hours=Array.isArray(data.hours)?data.hours:[];
(data.users||[]).forEach(u=>{u.holidayAllowance=Math.max(0,Math.floor(Number(u.holidayAllowance)||0));u.holidayAllowanceYear=Number(u.holidayAllowanceYear)||new Date().getFullYear();u.avatarColor=u.avatarColor||'#5a341d';u.avatar=u.avatar||{};u.avatar.headId=Number(u.avatar.headId)||1;u.avatar.skin=u.avatar.skin||'#f1c7a5';u.avatar.hairStyle=u.avatar.hairStyle||'short';u.avatar.hairColor=u.avatar.hairColor||u.avatarColor;u.avatar.beardStyle=u.avatar.beardStyle||'full';u.avatar.beardColor=u.avatar.beardColor||u.avatar.hairColor;u.avatar.extra=u.avatar.extra||'none';});
function ensureWageSettings(u){if(!u)return;u.wageSettings=u.wageSettings||{};const w=u.wageSettings;w.standardRate=Number.isFinite(Number(w.standardRate))&&Number(w.standardRate)>0?Number(w.standardRate):15;w.enhanced1Rate=Number.isFinite(Number(w.enhanced1Rate))&&Number(w.enhanced1Rate)>0?Number(w.enhanced1Rate):w.standardRate;w.enhanced2Rate=Number.isFinite(Number(w.enhanced2Rate))&&Number(w.enhanced2Rate)>0?Number(w.enhanced2Rate):w.standardRate;w.taxPercent=Math.max(0,Math.min(100,Number.isFinite(Number(w.taxPercent))?Number(w.taxPercent):0));return w}
(data.users||[]).forEach(ensureWageSettings);
(data.hours||[]).forEach(h=>{if(!h.rateType)h.rateType='standard';if(h.rateSnapshot==null){const u=(data.users||[]).find(x=>x.id===h.userId);h.rateSnapshot=ensureWageSettings(u)?.[h.rateType==='enhanced1'?'enhanced1Rate':h.rateType==='enhanced2'?'enhanced2Rate':'standardRate']||15;}});
data.items=data.items||[];data.jobs=data.jobs||[];data.history=data.history||[];data.tasks=Array.isArray(data.tasks)?data.tasks:[];data.users=data.users||[];data.vans=data.vans||[];
// ===== REGENCY CLOUD SYNC (Supabase) =====
const SUPABASE_URL='';
const SUPABASE_PUBLISHABLE_KEY='';
const REGENCY_ORG_ID='';
const supabaseClient=null;
let cloudSession=null, cloudSyncTimer=null, cloudApplying=false, cloudChannel=null;
let cloudDirty=false, cloudSyncState='idle', cloudLastError='', cloudVersion=null, cloudConflict=false;
function cloudIsReady(){return false}
function cloudStatusText(){return 'Local only'}
function cloudLastSyncText(){return localStorage.getItem('backstage_cloud_last_sync')||'Not synced on this device yet'}
function setCloudSyncState(state,error=''){cloudSyncState=state;cloudLastError=error||'';setCloudHeader();const el=document.getElementById('cloudSyncState');if(el){el.textContent=state==='syncing'?'Syncing…':state==='error'?'Sync error':state==='synced'?'Synced':'Ready';el.className='badge '+(state==='error'?'danger':'')}const err=document.getElementById('cloudSyncError');if(err)err.textContent=cloudLastError?`Cloud error: ${cloudLastError}`:''}
function setCloudHeader(){const el=document.getElementById('headerCloud');if(el)el.textContent='Local only'}
function hasUsefulLocalData(){return (data.items?.length||data.jobs?.length||data.events?.length||data.portalooJobs?.length||data.portalooEquipment?.length||data.furnitureProps?.length||data.vans?.length||data.users?.length||data.history?.length||data.tasks?.length||data.hours?.length)>0}
function cloudStatePayload(){applyCraigCloudIdentityMerge(data);normalizeDataShape();normalizeStockInventory();return JSON.parse(JSON.stringify({...data,_cloudInitialized:true,_cloudSavedAt:new Date().toISOString()}))}
function cloudDataScore(d){if(!d)return 0;return (d.items?.length||0)+(d.jobs?.length||0)+(d.events?.length||0)+(d.portalooJobs?.length||0)+(d.portalooEquipment?.length||0)+(d.furnitureProps?.length||0)+(d.powerEquipment?.length||0)+(d.marqueeEquipment?.length||0)+(d.vans?.length||0)+(d.users?.length||0)+(d.history?.length||0)+(d.tasks?.length||0)+(d.hours?.length||0)+(d.hsCloud?.documents?.length||0)+(d.hsCloud?.videos?.length||0)}
function mergeCloudCollection(localArr,remoteArr){
  if(!Array.isArray(localArr))localArr=[];if(!Array.isArray(remoteArr))return localArr;
  const out=new Map();remoteArr.forEach(x=>{if(x?.id!=null)out.set(String(x.id),x)});localArr.forEach(x=>{if(x?.id!=null&&!out.has(String(x.id)))out.set(String(x.id),x)});
  return [...out.values()];
}
function mergeCloudData(local,remote){
  const out=JSON.parse(JSON.stringify(remote||{}));
  const collections=['items','jobs','history','users','vans','portalooJobs','portalooEquipment','furnitureProps','powerEquipment','marqueeEquipment','marqueeJobs','events','tasks','hours','notifications'];
  collections.forEach(k=>{if(Array.isArray(local?.[k])||Array.isArray(remote?.[k]))out[k]=mergeCloudCollection(local?.[k]||[],remote?.[k]||[])});
  return out;
}
async function cloudFetchRemote(){if(!cloudIsReady())return null;const {data:row,error}=await supabaseClient.from('backstage_state').select('state,updated_at,updated_by').eq('org_id',REGENCY_ORG_ID).maybeSingle();if(error){console.error('Cloud fetch failed',error);setCloudSyncState('error',error.message);return null}return row||null}
async function cloudLoad(){
 if(!cloudIsReady())return;
 setCloudSyncState('syncing');
 const row=await cloudFetchRemote();
 if(!row){cloudVersion=null;if(hasUsefulLocalData())await cloudPush();else setCloudSyncState('synced');return;}
 const remote=row.state;
 let remoteIdentityChanged=false,localIdentityChanged=false;
 if(!remote?._cloudInitialized){
   if(hasUsefulLocalData()) await cloudPush();
   else setCloudSyncState('synced');
 }else{
   const clean=JSON.parse(JSON.stringify(remote));delete clean._cloudInitialized;delete clean._cloudSavedAt;
   remoteIdentityChanged=applyCraigCloudIdentityMerge(clean);
   localIdentityChanged=applyCraigCloudIdentityMerge(data);
   applyCraigCloudIdentityMerge(clean);
   applyCraigCloudIdentityMerge(data);
   const localScore=cloudDataScore(data),remoteScore=cloudDataScore(clean);
   const last=localStorage.getItem('backstage_cloud_last_sync');
   const remoteNewer=Date.parse(row.updated_at||0)>Date.parse(last||0);if(!remoteNewer&&!cloudDirty&&last&&Date.parse(row.updated_at||0)===Date.parse(last||0))cloudVersion=row.updated_at;
   if(localScore===0){cloudVersion=row.updated_at||null;cloudApplying=true;data=clean;normalizeDataShape();localStorage.setItem(KEY,JSON.stringify(data));cloudApplying=false;cloudDirty=false;localStorage.setItem('backstage_cloud_last_sync',row.updated_at||new Date().toISOString());}
   else if(!last && localScore>remoteScore){cloudVersion=row.updated_at||null;await cloudPush();}
   else if(remoteNewer && !cloudDirty){cloudVersion=row.updated_at||null;cloudApplying=true;data=clean;normalizeDataShape();localStorage.setItem(KEY,JSON.stringify(data));cloudApplying=false;cloudDirty=false;cloudVersion=row.updated_at||cloudVersion;localStorage.setItem('backstage_cloud_last_sync',row.updated_at||new Date().toISOString());setCloudSyncState('synced');}
   else if(remoteNewer && cloudDirty){cloudConflict=true;setCloudSyncState('error','Cloud has newer changes. This device has unsynced edits, so they have been kept locally and were not uploaded. Do not refresh or download until the changes are reconciled.');}
   else if(localScore>remoteScore && !cloudDirty){await cloudPush();}
 }
 if((remoteIdentityChanged||localIdentityChanged)&&!cloudConflict){cloudDirty=true;await cloudPush();}
 setCloudHeader();render();setTimeout(()=>syncCloudHSIndex().then(()=>syncLocalHSToCloud()).catch(e=>console.error(e)),120);
}
function cleanupPortalooEventMirrors(){
  if(!Array.isArray(data.events)||!Array.isArray(data.portalooJobs)||!data.portalooJobs.length)return;
  const portalooById=new Set(data.portalooJobs.map(j=>String(j.id)));
  const portalooKeys=new Set(data.portalooJobs.map(j=>`${String(j.name||'').trim().toLowerCase()}|${String(j.startDate||j.date||'')}`));
  data.events=data.events.filter(e=>{
    if(e?.legacyType==='portaloo')return false;
    if(e?.legacyId && portalooById.has(String(e.legacyId)))return false;
    const key=`${String(e?.name||'').trim().toLowerCase()}|${String(e?.date||'')}`;
    if(!portalooKeys.has(key))return true;
    const sections=e?.sections||{};
    const avItems=Array.isArray(sections.av)?sections.av.length:0;
    const marqueeItems=Array.isArray(sections.marquee)?sections.marquee.length:0;
    const powerItems=Array.isArray(sections.power)?sections.power.length:0;
    const furnitureItems=Array.isArray(sections.furniture)?sections.furniture.length:0;
    const portalooItems=Array.isArray(sections.portaloo)?sections.portaloo.length:0;
    const linkedAv=(e?.avJobId&&data.jobs||[]).some(j=>j.id===e.avJobId);
    // A legacy Portaloo mirror has no AV/other build content and matches the Portaloo hire name/date.
    return avItems>0 || marqueeItems>0 || powerItems>0 || furnitureItems>0 || linkedAv || portalooItems===0;
  });
}

function normalizeDataShape(){
 data=data||{};data.items=data.items||[];data.jobs=data.jobs||[];data.history=data.history||[];data.tasks=Array.isArray(data.tasks)?data.tasks:[];data.users=data.users||[];data.vans=data.vans||[];data.portalooJobs=data.portalooJobs||[];data.portalooEquipment=data.portalooEquipment||[];data.furnitureProps=data.furnitureProps||[];data.powerEquipment=data.powerEquipment||[];data.marqueeEquipment=data.marqueeEquipment||[];data.settings=data.settings||{requireCrewLogin:false};data.marqueeJobs=data.marqueeJobs||[];data.events=data.events||[];cleanupPortalooEventMirrors();data.users.forEach(u=>{u.role=normalizeRole(u.role);if(u.loginEnabled===undefined)u.loginEnabled=true;if(u.authUserId && !(u.systemAdmin===true && String(u.id)==='user-muq3mz6d-c8ci'))u.cloudOnly=true});data.settings.showClosedEventJobs=data.settings.showClosedEventJobs!==false;data.settings.showClosedPortalooJobs=data.settings.showClosedPortalooJobs!==false;data.hsCloud=data.hsCloud||{documents:[],videos:[]};data.hsCloud.documents=Array.isArray(data.hsCloud.documents)?data.hsCloud.documents:[];data.hsCloud.videos=Array.isArray(data.hsCloud.videos)?data.hsCloud.videos:[];normalizeStockInventory();data.events.forEach(ensureEventShape);
}
normalizeDataShape();
try{localStorage.setItem(KEY,JSON.stringify(data))}catch(e){}
const HS_STORAGE_BUCKET='backstage-hs';
function hsCloudMeta(){data.hsCloud=data.hsCloud||{documents:[],videos:[]};data.hsCloud.documents=Array.isArray(data.hsCloud.documents)?data.hsCloud.documents:[];data.hsCloud.videos=Array.isArray(data.hsCloud.videos)?data.hsCloud.videos:[];return data.hsCloud;}
function hsStoragePath(kind,id){return `${REGENCY_ORG_ID}/${kind}/${id}`}
async function hsCloudUpload(kind,record,blob){if(!cloudIsReady()||!blob)return false;const path=record.cloudPath||hsStoragePath(kind,record.id);const {error}=await supabaseClient.storage.from(HS_STORAGE_BUCKET).upload(path,blob,{upsert:true,contentType:record.type||blob.type||'application/octet-stream'});if(error){console.error('H&S cloud upload failed',error);return false;}record.cloudPath=path;record.cloudStoredAt=new Date().toISOString();const meta=hsCloudMeta();const arr=kind==='documents'?meta.documents:meta.videos;const clean={...record,blob:undefined,cloudOnly:true};const i=arr.findIndex(x=>x.id===record.id);if(i>=0)arr[i]=clean;else arr.push(clean);return true}
async function hsCloudSignedUrl(path){if(!cloudIsReady()||!path)return null;const {data,error}=await supabaseClient.storage.from(HS_STORAGE_BUCKET).createSignedUrl(path,3600);if(error){console.error('H&S cloud URL failed',error);return null;}return data?.signedUrl||null}
async function hsCloudRemove(kind,id,path){if(!cloudIsReady())return false;const p=path||hsStoragePath(kind,id);const {error}=await supabaseClient.storage.from(HS_STORAGE_BUCKET).remove([p]);if(error)console.error('H&S cloud remove failed',error);const meta=hsCloudMeta();const key=kind==='documents'?'documents':'videos';meta[key]=meta[key].filter(x=>x.id!==id);return !error}
async function syncLocalHSToCloud(){if(!cloudIsReady())return;try{const meta=hsCloudMeta();if(typeof listHSDocuments!=='function'||typeof listHSVideos!=='function')return;const docs=await listHSDocuments();for(const d of docs){if(d.builtIn||d.cloudPath)continue;if(d.blob)await hsCloudUpload('documents',d,d.blob)}const vids=await listHSVideos();for(const v of vids){if(v.builtIn||v.kind==='youtube'||v.cloudPath)continue;if(v.blob)await hsCloudUpload('videos',v,v.blob)}if(meta.documents.length||meta.videos.length)await cloudPush();}catch(e){console.error('H&S cloud sync failed',e)}}
async function syncCloudHSIndex(){if(!cloudIsReady())return;try{const meta=hsCloudMeta();if(typeof openHSDB!=='function')return;const db=await openHSDB();for(const d of meta.documents){const req=db.transaction('docs','readonly').objectStore('docs').get(d.id);const local=await new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});if(!local){await new Promise((resolve,reject)=>{const tx=db.transaction('docs','readwrite');tx.objectStore('docs').put({...d,blob:undefined,cloudOnly:true});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}}for(const v of meta.videos){const req=db.transaction('videos','readonly').objectStore('videos').get(v.id);const local=await new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});if(!local){await new Promise((resolve,reject)=>{const tx=db.transaction('videos','readwrite');tx.objectStore('videos').put({...v,blob:undefined,cloudOnly:true});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}}db.close();}catch(e){console.error('H&S cloud index sync failed',e)}}
async function cloudPush(){
 if(!cloudIsReady()||cloudApplying)return false;
 setCloudSyncState('syncing');
 normalizeStockInventory();localStorage.setItem(KEY,JSON.stringify(data));
 const payload=cloudStatePayload();
 const now=new Date().toISOString();
 try{
   const {data:savedAt,error}=await supabaseClient.rpc('backstage_save_backstage_state_v1',{p_org_id:REGENCY_ORG_ID,p_state:payload,p_expected_updated_at:cloudVersion});
   if(error)throw error;
   if(!savedAt){cloudConflict=true;throw new Error('CLOUD_CONFLICT: The shared company data changed on another device. Your local changes have been kept on this device and were not uploaded.');}
   cloudVersion=savedAt;cloudConflict=false;cloudDirty=false;cloudLastError='';localStorage.setItem('backstage_cloud_last_sync',savedAt);setCloudSyncState('synced');setCloudHeader();return true;
 }catch(e){console.error('Cloud save failed',e);cloudDirty=true;setCloudSyncState('error',e?.message||String(e));return false}
}
async function cloudUploadThisDevice(){
 if(!cloudIsReady())return alert('Cloud sync is disabled in this local development build.');
 if(!confirm('Upload the data currently on this device to the Backstage cloud? This becomes the shared company copy.'))return;
 try{await syncLocalHSToCloud();const ok=await cloudPush();if(ok){render();closeModal();alert('This device has been uploaded to the Backstage cloud. Automatic syncing is now active on this device.')}else alert(`Cloud upload failed. ${cloudLastError||'Check your Supabase setup.'}`)}catch(e){console.error(e);setCloudSyncState('error',e?.message||String(e));alert(`Cloud upload failed. ${e?.message||'Check your Supabase setup.'}`)}
}
async function cloudDownloadFromCloud(){
 if(!cloudIsReady())return alert('Cloud sync is disabled in this local development build.');
 if(!confirm('Download the shared company data from the Backstage cloud to this device? Any unsynced local changes on this device will be replaced.'))return;
 try{const row=await cloudFetchRemote();if(!row?.state?._cloudInitialized)return alert('There is no company data in the cloud yet. Upload your main device first.');const clean=JSON.parse(JSON.stringify(row.state));delete clean._cloudInitialized;delete clean._cloudSavedAt;const identityChanged=applyCraigCloudIdentityMerge(clean);cloudApplying=true;data=clean;normalizeDataShape();localStorage.setItem(KEY,JSON.stringify(data));cloudApplying=false;cloudDirty=false;cloudVersion=row.updated_at||cloudVersion;localStorage.setItem('backstage_cloud_last_sync',row.updated_at||new Date().toISOString());await syncCloudHSIndex();setCloudSyncState('synced');setCloudHeader();render();closeModal();if(identityChanged){cloudDirty=true;await cloudPush();}alert('Shared company data downloaded to this device.')}catch(e){console.error(e);cloudApplying=false;setCloudSyncState('error',e?.message||String(e));alert(`Cloud download failed. ${e?.message||'Check your Supabase setup.'}`)}
}
async function cloudSyncNow(){
 if(!cloudIsReady())return alert('Cloud sync is disabled in this local development build.');
 const row=await cloudFetchRemote();
 if(!row?.state?._cloudInitialized)return cloudUploadThisDevice();
 const last=localStorage.getItem('backstage_cloud_last_sync');
 if(cloudDirty)return cloudPush();
 const remoteNewer=Date.parse(row.updated_at||0)>Date.parse(last||0);if(!remoteNewer&&!cloudDirty&&last&&Date.parse(row.updated_at||0)===Date.parse(last||0))cloudVersion=row.updated_at;
 if(remoteNewer)return cloudDownloadFromCloud();
 return cloudPush();
}
function scheduleCloudPush(){if(!cloudIsReady()||cloudApplying)return;cloudDirty=true;clearTimeout(cloudSyncTimer);cloudSyncTimer=setTimeout(()=>cloudPush(),500)}
async function initCloud(){cloudSession=null;setCloudHeader();return false}
function subscribeCloud(){
 if(!supabaseClient||!cloudSession)return;
 if(cloudChannel){supabaseClient.removeChannel(cloudChannel).catch(()=>{});cloudChannel=null;}
 cloudChannel=supabaseClient.channel('backstage-state-sync')
   .on('postgres_changes',{event:'*',schema:'public',table:'backstage_state',filter:`org_id=eq.${REGENCY_ORG_ID}`},payload=>{
     if(payload.new?.updated_by===cloudSession?.user?.id)return;
     const remote=payload.new?.state;if(!remote?._cloudInitialized)return;
     const clean=JSON.parse(JSON.stringify(remote));delete clean._cloudInitialized;delete clean._cloudSavedAt;
     const remoteIdentityChanged=applyCraigCloudIdentityMerge(clean);
     const localIdentityChanged=applyCraigCloudIdentityMerge(data);
   applyCraigCloudIdentityMerge(clean);
   applyCraigCloudIdentityMerge(data);
     if(cloudDirty){cloudConflict=true;setCloudSyncState('error','Another device changed the shared data while this device had unsynced edits. Local edits have been preserved and not uploaded.');}
     else{cloudApplying=true;data=clean;normalizeDataShape();localStorage.setItem(KEY,JSON.stringify(data));cloudApplying=false;cloudVersion=payload.new?.updated_at||cloudVersion;localStorage.setItem('backstage_cloud_last_sync',payload.new?.updated_at||new Date().toISOString());setCloudSyncState('synced');render();setTimeout(()=>syncCloudHSIndex(),120);if(remoteIdentityChanged||localIdentityChanged){cloudDirty=true;cloudPush();}}
   })
   .subscribe(status=>{if(status==='SUBSCRIBED')setCloudSyncState(cloudDirty?'syncing':'synced');else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')setCloudSyncState('error','Realtime connection could not be established. The app will retry on reconnect.');});
}
window.addEventListener('online',()=>{if(cloudIsReady()){if(cloudDirty)cloudPush();else cloudLoad()}});
window.addEventListener('focus',()=>{if(cloudIsReady()&&!cloudDirty)cloudLoad()});
function applyCraigCloudIdentityMerge(target){
 if(!target || !Array.isArray(target.users))return false;
 const loginId='83f4767c-6352-4fd3-9f4c-81fce5f620e6';
 const directorId='user-muq3mz6d-c8ci';
 const obsoleteId='user-muswqovk-11ld';
 const craig=target.users.find(u=>String(u.id)===directorId);
 if(!craig)return false;
 const oldIndex=target.users.findIndex(u=>String(u.id)===obsoleteId);
 const old=oldIndex>=0?target.users[oldIndex]:null;
 let changed=false;
 // Never delete either profile if an unexpected, different Auth identity is present.
 if(old && ((old.authUserId && old.authUserId!==loginId) || (craig.authUserId && craig.authUserId!==loginId)))return false;
 if(old){
   if(old.authUserId===loginId || !craig.authUserId){
     if(craig.authUserId!==loginId){craig.authUserId=loginId;changed=true;}
   }
   if(!craig.email && old.email){craig.email=old.email;changed=true;}
   target.users.splice(oldIndex,1);changed=true;
 }
 // Craig's operational rank is Senior Crew. System administration is a separate permission.
 if(craig.role!=='seniorCrew'){craig.role='seniorCrew';changed=true;}
 if(craig.systemAdmin!==true){craig.systemAdmin=true;changed=true;}
 if(craig.authUserId===loginId && Object.prototype.hasOwnProperty.call(craig,'cloudOnly')){delete craig.cloudOnly;changed=true;}
 return changed;
}

async function ensureCloudCrew(){
 if(!cloudSession)return;
 // Resolve the signed-in Auth account to its existing company crew profile.
 applyCraigCloudIdentityMerge(data);
 const authId=cloudSession.user?.id;
 const profile=(data.users||[]).find(u=>u.authUserId===authId);
 if(profile){localStorage.setItem('backstage_current_user',profile.id);}
 localStorage.removeItem('backstage_current_auth_user');
 localStorage.setItem(KEY,JSON.stringify(data));
}
function cloudAuthModal(){alert('Local development mode: cloud sign-in is disabled. Changes are saved on this device.')}
async function cloudSignIn(){return false}
async function cloudSignUp(){return false}
async function cloudLogout(){return false}
function cloudLoginRequired(){return false}

data.portalooJobs=data.portalooJobs||[];data.portalooEquipment=data.portalooEquipment||[];data.furnitureProps=data.furnitureProps||[];data.powerEquipment=data.powerEquipment||[];data.marqueeEquipment=data.marqueeEquipment||[];data.settings=data.settings||{requireCrewLogin:false};data.settings.showClosedEventJobs=data.settings.showClosedEventJobs!==false;data.settings.showClosedPortalooJobs=data.settings.showClosedPortalooJobs!==false;data.users.forEach(u=>{u.role=normalizeRole(u.role);if(u.loginEnabled===undefined)u.loginEnabled=true;if(u.authUserId && !(u.systemAdmin===true && String(u.id)==='user-muq3mz6d-c8ci'))u.cloudOnly=true});
function normalizeStockInventory(){[data.portalooEquipment,data.furnitureProps,data.powerEquipment,data.marqueeEquipment].forEach(arr=>(arr||[]).forEach(x=>{x.totalQty=Math.max(1,Number(x.totalQty)||1);x.allocations=Array.isArray(x.allocations)?x.allocations:[];if(x.jobId&&!x.allocations.some(a=>a.jobId===x.jobId)){x.allocations.push({jobId:x.jobId,qty:1});}if(x.status==='Out'&&!x.allocations.length&&x.totalQty===1)x.allocations.push({jobId:x.jobId||'legacy',qty:1});const used=x.allocations.reduce((n,a)=>n+(Number(a.qty)||0),0);x.availableQty=Math.max(0,x.totalQty-used);x.status=x.availableQty>0?'Available':'Out';x.jobId=x.allocations.length===1?x.allocations[0].jobId:null;}));}
function stockUsed(x){return (x.allocations||[]).reduce((n,a)=>n+(Number(a.qty)||0),0)}
function stockAvailable(x){return Math.max(0,(Number(x.totalQty)||1)-stockUsed(x))}
function allocateStock(x,jobId,qty){qty=Math.max(1,Number(qty)||1);if(stockAvailable(x)<qty)return false;x.allocations=x.allocations||[];const a=x.allocations.find(a=>a.jobId===jobId);if(a)a.qty=(Number(a.qty)||0)+qty;else x.allocations.push({jobId,qty});x.availableQty=stockAvailable(x);x.status=x.availableQty>0?'Available':'Out';x.jobId=x.allocations.length===1?jobId:null;return true}
function releaseStock(x,jobId,qty){if(!x?.allocations)return;let a=x.allocations.find(a=>a.jobId===jobId);if(!a)return;a.qty=Math.max(0,(Number(a.qty)||0)-Math.max(1,Number(qty)||1));if(a.qty===0)x.allocations=x.allocations.filter(z=>z!==a);x.availableQty=stockAvailable(x);x.status=x.availableQty>0?'Available':'Out';x.jobId=x.allocations.length===1?x.allocations[0].jobId:null;}
function stockUsedForJob(x,jobId){return (x?.allocations||[]).filter(a=>a.jobId===jobId).reduce((n,a)=>n+(Number(a.qty)||0),0)}
normalizeStockInventory();data.portalooJobs.forEach(j=>{j.unit1Name='Mondo';j.unit2Name='Maxim 3000';j.unit3Name='Tuffway';if(!j.what3words&&j.location)j.what3words=j.location;const oldStatus=j.status;if(oldStatus==='Complete'||oldStatus==='Collected')j.status='Closed';else if(['Prep','Loaded','Delivered'].includes(oldStatus))j.status='On Site';else if(!['Booked','On Site','Collect','Closed'].includes(j.status))j.status='Booked';});data.portalooTypes=['Mondo','Maxim 3000','Tuffway'];data.marqueeJobs=data.marqueeJobs||[];data.marqueeJobs.forEach(j=>{j.status=j.status||'Open';j.progress=j.progress||'Picked';j.userIds=Array.isArray(j.userIds)?j.userIds:[];j.vanIds=Array.isArray(j.vanIds)?j.vanIds:[];j.what3words=j.what3words||'';j.notes=j.notes||'';j.size=j.size||'';});
data.events=data.events||[];
function ensureEventShape(e){
  e.status=e.status||'Open';e.progress=e.progress||'Picked';e.date=e.date||'';e.what3words=e.what3words||'';e.customer=e.customer||{name:'',company:'',phone:'',email:''};
  e.userIds=Array.isArray(e.userIds)?e.userIds:[];e.vanIds=Array.isArray(e.vanIds)?e.vanIds:[];e.notes=e.notes||'';e.photo=e.photo||'';e.avJobId=e.avJobId||null;
  e.sections=e.sections||{};['marquee','portaloo','av','power','furniture'].forEach(k=>{if(!Array.isArray(e.sections[k]))e.sections[k]=[]});e.categoryStatuses=e.categoryStatuses||{};e.equipmentHistory=Array.isArray(e.equipmentHistory)?e.equipmentHistory:[];
  return e;
}
data.events.forEach(ensureEventShape);
function migrateLegacyEvents(){
  const findOrCreate=(name,date)=>{
    let e=data.events.find(x=>x.name===name&&x.date===date&&!x._legacyMerged);
    if(!e){e=ensureEventShape({id:makeId('event'),name,date,status:'Open',progress:'Picked',sections:{marquee:[],portaloo:[],av:[],power:[],furniture:[]}});e._legacyMerged=true;data.events.push(e)}
    return e;
  };
  (data.jobs||[]).forEach(j=>{
    let e=data.events.find(x=>x.legacyType==='av'&&x.legacyId===j.id);
    if(e)return;
    e=findOrCreate(j.name||'Event Job',j.date||'');
    e.legacyType=e.legacyType||'av';e.legacyId=e.legacyId||j.id;e.avJobId=e.avJobId||j.id;e.what3words=e.what3words||j.what3words||'';e.status=e.status==='Complete'||j.status==='Complete'?'Complete':'Open';e.progress=j.progress||e.progress;e.userIds=[...new Set([...(e.userIds||[]),...(j.userIds||[])])];e.vanIds=[...new Set([...(e.vanIds||[]),...(j.vanIds||[])])];e.photo=e.photo||j.photo||'';e.googleCalendarEventId=e.googleCalendarEventId||j.googleCalendarEventId;
  });
  (data.marqueeJobs||[]).forEach(j=>{
    let e=data.events.find(x=>x.legacyType==='marquee'&&x.legacyId===j.id);if(e)return;
    e=findOrCreate(j.name||'Event Job',j.date||'');e.legacyType=e.legacyType||'marquee';e.legacyId=e.legacyId||j.id;e.what3words=e.what3words||j.what3words||'';e.status=e.status==='Complete'||j.status==='Complete'?'Complete':'Open';e.progress=j.progress||e.progress;e.userIds=[...new Set([...(e.userIds||[]),...(j.userIds||[])])];e.vanIds=[...new Set([...(e.vanIds||[]),...(j.vanIds||[])])];e.photo=e.photo||j.photo||'';e.notes=e.notes||j.notes||'';if(j.size)e.sections.marquee.push({name:j.size,qty:1});
  });
  data.events.forEach(e=>{delete e._legacyMerged;});
}
migrateLegacyEvents();
cleanupPortalooEventMirrors();

// Long-term Portaloo hires are standalone Portaloo jobs. Legacy mirrors are cleaned above.

data.jobs.forEach(j=>{
  if(j.status==='Closed')j.status='Complete';
  if(j.photo===undefined)j.photo='';
  if(!j.progress)j.progress='Picked';
  if(!Array.isArray(j.userIds))j.userIds=j.userId?[j.userId]:[];
  if(!Array.isArray(j.vanIds))j.vanIds=j.vanId?[j.vanId]:[];
});
data.items.forEach(i=>{
  if(i.photo===undefined)i.photo='';
  if(i.userId===undefined)i.userId='';
  if(i.vanId===undefined)i.vanId='';
});
data.vans.forEach(vn=>{if(vn.photo===undefined)vn.photo=''});
let scanner=null;
const progressSteps=['Picked','Loaded','Delivered','Setup','On Job','Returned'];
function crewUsers(){return data.users.filter(u=>!u.cloudOnly||!!u.authUserId)}
function normalizeRole(role){const r=String(role||'crew').toLowerCase();if(r==='admin'||r==='director')return 'director';if(r==='manager'||r==='senior'||r==='seniorcrew'||r==='senior_crew')return 'seniorCrew';return 'crew'}
function roleLabel(role){const r=normalizeRole(role);return r==='director'?'Director':r==='seniorCrew'?'Senior Crew':'Crew'}
function currentUser(){data.users=Array.isArray(data.users)?data.users:[];let bob=data.users.find(u=>String(u.id)==='backstage-bob');if(!bob){bob={id:'backstage-bob',name:'Bob',role:'director',systemAdmin:true,loginEnabled:false};data.users.unshift(bob)}bob.name='Bob';bob.role='director';bob.systemAdmin=true;bob.loginEnabled=false;delete bob.pinHash;delete bob.authUserId;delete bob.cloudOnly;if(data.settings)data.settings.requireCrewLogin=false;ensureWageSettings(bob);return bob}
function isSystemAdministrator(){return currentUser()?.systemAdmin===true}
function isDirector(){return normalizeRole(currentUser()?.role)==='director'||isSystemAdministrator()}
function isSeniorCrew(){const r=normalizeRole(currentUser()?.role);return r==='seniorCrew'||r==='director'}
function canDeleteJobs(){return isSeniorCrew()}
function canManageCrewLogins(){return isDirector()}
function canViewCrewHours(){return isDirector()}
function requireDirector(action='perform this action'){if(!isDirector()){alert(`Director access required to ${action}.`);return false}return true}
function requireJobDelete(){if(!canDeleteJobs()){alert('Only Senior Crew or the Director can delete jobs.');return false}return true}
function requireTaskDelete(){if(!canDeleteJobs()){alert('Only Senior Crew or the Director can delete tasks.');return false}return true}
function currentUserName(){return currentUser()?.name||'System'}
function logActivity(entry){data.history.push(Object.assign({},entry,{crewId:currentUser()?.id||null,crew:currentUserName()}))}
function isLoginRequired(){return false}
function sha256Hex(text){return crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)).then(buf=>Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join(''))}
function loggedIn(){return true}
function requireLogin(){return true}
function showLoginOverlay(){return false}
function doCrewLogin(){return false}
function crewLogout(){return false}
function save(){normalizeStockInventory();localStorage.setItem(KEY,JSON.stringify(data));if(cloudIsReady())cloudDirty=true;scheduleCloudPush()}

// Job documents are stored in IndexedDB so PDFs and other files do not consume localStorage quota.
const DOC_DB='avtracker_job_documents_v1';
function openDocsDB(){return new Promise((resolve,reject)=>{if(!('indexedDB' in window))return reject(new Error('IndexedDB is not available on this device.'));const r=indexedDB.open(DOC_DB,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('docs'))r.result.createObjectStore('docs',{keyPath:'id'});};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error||new Error('Could not open document storage.'));});}
async function putJobDocument(jobId,file){const db=await openDocsDB();const id=makeId('doc');const record={id,jobId,name:file.name,type:file.type||'application/octet-stream',size:file.size,blob:file,addedAt:new Date().toISOString()};await new Promise((resolve,reject)=>{const tx=db.transaction('docs','readwrite');tx.objectStore('docs').put(record);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('Could not save document.'));});db.close();return record;}
async function listJobDocuments(jobId){const db=await openDocsDB();const all=await new Promise((resolve,reject)=>{const r=db.transaction('docs','readonly').objectStore('docs').getAll();r.onsuccess=()=>resolve(r.result||[]);r.onerror=()=>reject(r.error);});db.close();return all.filter(x=>x.jobId===jobId).sort((a,b)=>new Date(a.addedAt)-new Date(b.addedAt));}
async function getJobDocument(docId){const db=await openDocsDB();const rec=await new Promise((resolve,reject)=>{const r=db.transaction('docs','readonly').objectStore('docs').get(docId);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});db.close();return rec;}
async function removeJobDocument(docId){const db=await openDocsDB();await new Promise((resolve,reject)=>{const tx=db.transaction('docs','readwrite');tx.objectStore('docs').delete(docId);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('Could not delete document.'));});db.close();}
function formatFileSize(bytes){if(bytes<1024)return bytes+' B';if(bytes<1024*1024)return (bytes/1024).toFixed(1)+' KB';return (bytes/(1024*1024)).toFixed(1)+' MB'}
function docIcon(type,name){const n=(name||'').toLowerCase();if(type==='application/pdf'||n.endsWith('.pdf'))return '📄';if(n.match(/\.(doc|docx)$/))return '📝';if(n.match(/\.(xls|xlsx|csv)$/))return '📊';if(type.startsWith('image/'))return '🖼️';return '📎'}
async function renderJobDocuments(jobId){
 const box=document.getElementById('jobDocumentsList');
 if(!box)return;
 box.innerHTML='<div class="muted">Loading documents…</div>';
 try{
  const docs=await listJobDocuments(jobId);
  if(!docs.length){box.innerHTML='<div class="card empty">No documents attached to this job yet.</div>';return;}
  box.innerHTML='<div class="job-doc-list">'+docs.map(d=>
   '<div class="job-doc"><div class="job-doc-icon">'+docIcon(d.type,d.name)+'</div>'+
   '<div class="job-doc-info"><div class="job-doc-name">'+esc(d.name)+'</div><div class="job-doc-meta">'+formatFileSize(d.size)+' • '+new Date(d.addedAt).toLocaleString()+'</div></div>'+
   '<div class="job-doc-actions"><button class="secondary" onclick="openJobDocument(\''+d.id+'\')">Open</button><button class="danger" onclick="deleteJobDocument(\''+d.id+'\',\''+jobId+'\')">Delete</button></div></div>'
  ).join('')+'</div>';
 }catch(e){box.innerHTML='<div class="muted">Document storage is not available on this device.</div>';}
}
async function uploadJobDocuments(jobId,input){const files=[...(input?.files||[])];if(!files.length)return;const maxBytes=25*1024*1024;let added=0;for(const file of files){if(file.size>maxBytes){alert(`${file.name} is larger than 25 MB and was not added.`);continue;}try{await putJobDocument(jobId,file);added++;}catch(e){alert('Could not save '+file.name+'. Your browser may be out of storage.');break;}}input.value='';await renderJobDocuments(jobId);if(added)renderJobs();}
async function openJobDocument(docId){try{const d=await getJobDocument(docId);if(!d)return;const url=URL.createObjectURL(d.blob);const w=window.open(url,'_blank');if(!w){const a=document.createElement('a');a.href=url;a.download=d.name;a.click();}setTimeout(()=>URL.revokeObjectURL(url),60000);}catch(e){alert('Could not open this document.');}}
async function deleteJobDocument(docId,jobId){if(!confirm('Delete this document from the job?'))return;try{await removeJobDocument(docId);await renderJobDocuments(jobId);}catch(e){alert('Could not delete the document.');}}
async function deleteAllJobDocuments(jobId){try{const docs=await listJobDocuments(jobId);for(const d of docs)await removeJobDocument(d.id);}catch(e){}}
// Health & Safety documents and training videos are stored in IndexedDB so they are separate from app data.
const HS_DB='avtracker_health_safety_docs_v1';
function openHSDB(){return new Promise((resolve,reject)=>{if(!('indexedDB' in window))return reject(new Error('IndexedDB is not available on this device.'));const r=indexedDB.open(HS_DB,2);r.onupgradeneeded=()=>{const db=r.result;if(!db.objectStoreNames.contains('docs'))db.createObjectStore('docs',{keyPath:'id'});if(!db.objectStoreNames.contains('videos'))db.createObjectStore('videos',{keyPath:'id'});};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error||new Error('Could not open Health & Safety storage.'));});}
async function putHSDocument(file){const db=await openHSDB();const record={id:makeId('hsdoc'),name:file.name,type:file.type||'application/octet-stream',size:file.size,blob:file,addedAt:new Date().toISOString()};await new Promise((resolve,reject)=>{const tx=db.transaction('docs','readwrite');tx.objectStore('docs').put(record);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('Could not save document.'));});db.close();return record;}
async function listHSDocuments(){const db=await openHSDB();const all=await new Promise((resolve,reject)=>{const r=db.transaction('docs','readonly').objectStore('docs').getAll();r.onsuccess=()=>resolve(r.result||[]);r.onerror=()=>reject(r.error);});db.close();return all.sort((a,b)=>{if(!!a.builtIn!==!!b.builtIn)return a.builtIn?-1:1;if(a.builtIn&&b.builtIn)return (a.order||99)-(b.order||99);return new Date(b.addedAt)-new Date(a.addedAt);});}
async function getHSDocument(id){const db=await openHSDB();const rec=await new Promise((resolve,reject)=>{const r=db.transaction('docs','readonly').objectStore('docs').get(id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});db.close();return rec;}
async function removeHSDocument(id){const db=await openHSDB();await new Promise((resolve,reject)=>{const tx=db.transaction('docs','readwrite');tx.objectStore('docs').delete(id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('Could not delete document.'));});db.close();}
function formatBytes(n){if(n<1024)return n+' B';if(n<1024*1024)return (n/1024).toFixed(1)+' KB';return (n/1024/1024).toFixed(1)+' MB';}
async function uploadHealthSafetyDocuments(input){const files=[...(input?.files||[])];if(!files.length)return;const maxBytes=25*1024*1024;let added=0;for(const file of files){if(file.size>maxBytes){alert(`${file.name} is larger than 25 MB and was not added.`);continue;}try{await putHSDocument(file);added++;}catch(e){alert('Could not save '+file.name+'. Your browser may be out of storage.');break;}}input.value='';if(added){alert(`${added} document${added===1?'':'s'} uploaded.`);showPage('healthSafety');}}
async function putHSVideoFile(file,title){const db=await openHSDB();const record={id:makeId('hsvideo'),kind:'upload',name:title||file.name,type:file.type||'video/mp4',size:file.size,blob:file,addedAt:new Date().toISOString()};await new Promise((resolve,reject)=>{const tx=db.transaction('videos','readwrite');tx.objectStore('videos').put(record);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('Could not save training video.'));});db.close();return record;}
async function putHSYouTube(title,url,videoId){const db=await openHSDB();const record={id:makeId('hsvideo'),kind:'youtube',name:title||'YouTube training video',url,videoId,addedAt:new Date().toISOString()};await new Promise((resolve,reject)=>{const tx=db.transaction('videos','readwrite');tx.objectStore('videos').put(record);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('Could not save YouTube video.'));});db.close();return record;}

const BUILTIN_UK_HS_VIDEOS=[
{id:'builtin-manual-handling',kind:'youtube',builtIn:true,order:1,name:'Manual Handling Training',source:'Safeti | UK & Ireland',videoId:'Qv2JRNcckLA'},
{id:'builtin-working-height',kind:'youtube',builtIn:true,order:2,name:'Working at Height Training',source:'HSEDocs | UK',videoId:'7uG8mUo11sw'},
{id:'builtin-electrical-safety',kind:'youtube',builtIn:true,order:3,name:'Electrical Safety: Hazards & Warning Signs',source:'Training Express | UK',videoId:'FKqQAxdVhBk'},
{id:'builtin-fire-safety',kind:'youtube',builtIn:true,order:4,name:'Fire Safety Measures',source:'Training Express | UK',videoId:'lPWbEppiy-o'},
{id:'builtin-workplace-transport',kind:'youtube',builtIn:true,order:5,name:'Workplace Transport Safety: Employees',source:'HSENI | UK',videoId:'jO0v7VYrLbA'},
{id:'builtin-van-safety',kind:'youtube',builtIn:true,order:6,name:'Van Safety',source:'HSENI | UK',videoId:'9ccDcq42NRk'},
{id:'builtin-warehouse-safety',kind:'youtube',builtIn:true,order:7,name:'Warehouse Safety',source:'HSENI | UK',videoId:'28Asg3be3pM'},
{id:'builtin-noise',kind:'youtube',builtIn:true,order:8,name:'Noise: Managing Exposure in the Workplace',source:'Health & Safety Executive | UK',videoId:'I4TUuA3P9jU'},
{id:'builtin-risk-assessment',kind:'youtube',builtIn:true,order:9,name:'How to Do a Risk Assessment',source:'i-HSEQ | UK',videoId:'GLrr30ot3FI'},
{id:'builtin-loler',kind:'youtube',builtIn:true,order:10,name:'LOLER Regulations',source:'PearsonWebb / InspHigher | UK',videoId:'pu3msipBkEw'}
];
async function ensureBuiltinUKHSVideos(){
  const db=await openHSDB();
  const existing=await new Promise((resolve,reject)=>{
    const r=db.transaction('videos','readonly').objectStore('videos').getAll();
    r.onsuccess=()=>resolve(r.result||[]);
    r.onerror=()=>reject(r.error);
  });
  const ids=new Set(existing.map(v=>v.id));
  const missing=BUILTIN_UK_HS_VIDEOS.filter(v=>!ids.has(v.id));
  if(missing.length){
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('videos','readwrite');
      const store=tx.objectStore('videos');
      missing.forEach(v=>store.put({...v,addedAt:'2026-10-03T00:00:00.000Z'}));
      tx.oncomplete=resolve;
      tx.onerror=()=>reject(tx.error);
    });
  }
  db.close();
}

async function listHSVideos(){const db=await openHSDB();const all=await new Promise((resolve,reject)=>{const r=db.transaction('videos','readonly').objectStore('videos').getAll();r.onsuccess=()=>resolve(r.result||[]);r.onerror=()=>reject(r.error);});db.close();return all.sort((a,b)=>{if(!!a.builtIn!==!!b.builtIn)return a.builtIn?-1:1;if(a.builtIn&&b.builtIn)return (a.order||99)-(b.order||99);return new Date(b.addedAt)-new Date(a.addedAt);});}
async function removeHSVideo(id){const db=await openHSDB();await new Promise((resolve,reject)=>{const tx=db.transaction('videos','readwrite');tx.objectStore('videos').delete(id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('Could not delete training video.'));});db.close();}
function youtubeVideoId(url){try{const u=new URL(url);if(u.hostname==='youtu.be')return u.pathname.slice(1).split('/')[0];if(u.hostname.endsWith('youtube.com')){if(u.pathname==='/watch')return u.searchParams.get('v');if(u.pathname.startsWith('/shorts/'))return u.pathname.split('/')[2];if(u.pathname.startsWith('/embed/'))return u.pathname.split('/')[2];}}catch(e){}return null;}
async function addYouTubeTrainingVideo(){const url=prompt('Paste the YouTube video URL:');if(!url)return;const videoId=youtubeVideoId(url.trim());if(!videoId){alert('That does not look like a valid YouTube video URL.');return;}const title=prompt('Training video title:','YouTube training video');if(title===null)return;try{await putHSYouTube(title.trim()||'YouTube training video',url.trim(),videoId);renderCreate();}catch(e){alert('Could not save the YouTube video.');}}
async function uploadTrainingVideos(input){const files=[...(input?.files||[])];if(!files.length)return;const maxBytes=250*1024*1024;let added=0;for(const file of files){if(!file.type.startsWith('video/')){alert(`${file.name} is not a video file and was not added.`);continue;}if(file.size>maxBytes){alert(`${file.name} is larger than 250 MB and was not added.`);continue;}const title=prompt('Training video title:',file.name.replace(/\.[^.]+$/,''));if(title===null)continue;try{await putHSVideoFile(file,title.trim()||file.name);added++;}catch(e){alert('Could not save '+file.name+'. Your browser may be out of storage.');break;}}input.value='';if(added)renderCreate();}
async function deleteHSVideo(id){if(!confirm('Remove this training video?'))return;try{await removeHSVideo(id);renderCreate();}catch(e){alert('Could not remove the training video.');}}
function pad2(n){return String(n).padStart(2,'0')}
function dateKeyLocal(d){return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`}
function payPeriodFor(dateStr){const d=new Date(`${dateStr}T12:00:00`);let endYear=d.getFullYear(),endMonth=d.getMonth(),day=d.getDate();if(day<27){endMonth-=1;if(endMonth<0){endMonth=11;endYear--}}const start=new Date(endYear,endMonth,27,12);const end=new Date(endYear,endMonth+1,26,12);return {start:dateKeyLocal(start),end:dateKeyLocal(end),key:dateKeyLocal(start)+'_'+dateKeyLocal(end)}}
function currentPayPeriod(){return payPeriodFor(dateKeyLocal(new Date()))}
function minutesForHourEntry(x){if(x.minutes!=null)return Math.max(0,Number(x.minutes)||0);if(!x.start||!x.finish)return 0;const [sh,sm]=x.start.split(':').map(Number),[fh,fm]=x.finish.split(':').map(Number);let a=sh*60+sm,b=fh*60+fm;if(b<=a)b+=1440;return Math.max(0,b-a)}
function formatHours(mins){const m=Math.max(0,Math.round(Number(mins)||0));return `${Math.floor(m/60)}h ${pad2(m%60)}m`}
function weekBounds(dateStr){const d=new Date(`${dateStr}T12:00:00`);const day=d.getDay()||7;const monday=new Date(d);monday.setDate(d.getDate()-(day-1));const sunday=new Date(monday);sunday.setDate(monday.getDate()+6);return {start:dateKeyLocal(monday),end:dateKeyLocal(sunday)}}
function hourJobOptions(selected,dateStr){const d=dateStr||dateKeyLocal(new Date()),w=weekBounds(d);const jobs=[...(data.events||[])].filter(j=>j.status!=='Closed'&&(((j.startDate||j.date||'')>=w.start&&(j.startDate||j.date||'')<=w.end)||((j.endDate||'')>=w.start&&(j.endDate||'')<=w.end))).map(j=>({id:j.id,label:`🎪 ${j.name}`}));return jobs.map(j=>`<option value="JOB:${esc(j.id)}" ${selected===`JOB:${j.id}`?'selected':''}>${esc(j.label)}</option>`).join('')}
function hourWorkLabel(x){if(x.jobId){const j=(data.events||[]).find(e=>e.id===x.jobId);if(j)return j.name}return x.work||'Other work'}
function wageRateFor(u,type){const w=ensureWageSettings(u)||{};return type==='enhanced1'?Number(w.enhanced1Rate)||Number(w.standardRate)||0:type==='enhanced2'?Number(w.enhanced2Rate)||Number(w.standardRate)||0:Number(w.standardRate)||0}
function hourRateTypeLabel(t){return t==='enhanced1'?'Enhanced Rate 1':t==='enhanced2'?'Enhanced Rate 2':'Standard Rate'}
function hourRateForEntry(x){if(x.rateSnapshot!=null)return Number(x.rateSnapshot)||0;const u=(data.users||[]).find(y=>y.id===x.userId);return wageRateFor(u,x.rateType||'standard')}
function money(n){return `£${Number(n||0).toFixed(2)}`}
function wageForEntry(x){return (minutesForHourEntry(x)/60)*hourRateForEntry(x)}
function paySummary(u,p){const rows=(data.hours||[]).filter(x=>x.userId===u.id&&x.date>=p.start&&x.date<=p.end);const gross=rows.reduce((a,x)=>a+wageForEntry(x),0);const taxPercent=Math.max(0,Math.min(100,Number(ensureWageSettings(u)?.taxPercent)||0));const tax=gross*(taxPercent/100);const overtimeMinutes=rows.filter(x=>x.rateType==='enhanced1'||x.rateType==='enhanced2').reduce((a,x)=>a+minutesForHourEntry(x),0);return {rows,gross,tax,taxPercent,net:Math.max(0,gross-tax),minutes:rows.reduce((a,x)=>a+minutesForHourEntry(x),0),overtimeMinutes}}
function crewAvatarSVG(u,size=42){const initials=String(u?.name||'Crew').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase()||'C';return `<span class="crew-avatar-initials" style="width:${size}px;height:${size}px">${esc(initials)}</span>`}
function holidayUsed(u,excludeId=''){const year=Number(u?.holidayAllowanceYear)||new Date().getFullYear();return (data.hours||[]).filter(x=>x.userId===u.id&&x.work==='Day Off'&&x.id!==excludeId&&String(x.date||'').slice(0,4)===String(year)).length}
function holidayRemaining(u){const allowance=Math.max(0,Math.floor(Number(u?.holidayAllowance)||0));return Math.max(0,allowance-holidayUsed(u))}
function openAvatarPicker(){const u=currentUser();if(!u)return;openModal(`<h2>Crew profile</h2><p class="muted">Profile pictures are disabled in this lightweight build. Crew initials are shown instead.</p><button class="secondary" onclick="openCrewProfile()">Back to My Profile</button>`)}
function setCrewHead(){openAvatarPicker()}
function setAvatarPart(){openAvatarPicker()}
function openCrewProfile(){const u=currentUser();if(!u)return showLoginOverlay();const p=currentPayPeriod();const sum=paySummary(u,p);const overtime=sum.overtimeMinutes||0;returnToProfileOnClose=false;openModal(`<div class="profile-title-row"><button class="profile-gear" aria-label="Wage setup" title="Wage setup" onclick="openWageSetup()">⚙️</button><button type="button" class="profile-beard-icon" title="Choose crew icon" aria-label="Choose crew icon" onclick="openAvatarPicker()">${crewAvatarSVG(u)}</button><div><h2 style="margin:0">${esc(u.name)}</h2><div class="muted">Personal profile • ${esc(roleLabel(u.role))}${u.systemAdmin===true?' · System Administrator':''}</div></div></div><div class="profile-grid"><div class="profile-stat"><span>Current Hours</span><b>${formatHours(sum.minutes)}</b></div><div class="profile-stat"><span>Overtime</span><b>${formatHours(overtime)}</b></div><div class="profile-stat"><span>Gross</span><b>${money(sum.gross)}</b></div><div class="profile-stat"><span>Net</span><b>${money(sum.net)}</b></div></div><div class="holiday-counter"><b>🏖️ Holiday Allowance</b><div class="small">${holidayRemaining(u)} day${holidayRemaining(u)===1?'':'s'} remaining of ${Math.max(0,Math.floor(Number(u.holidayAllowance)||0))}</div></div><div class="profile-section"><h3>⏱️ My Hours</h3><div class="actions"><button onclick="openHoursTracker()">View Timesheet</button><button class="secondary" onclick="addHourEntry()">＋ Add Hours</button></div></div>${isDirector()?`<div class="profile-section"><h3>👷 Crew Hours Management</h3><p class="muted">View crew timesheets, approve submissions, set holiday allowance and export Excel.</p><button onclick="openAdminHours()">Open Crew Hours</button></div>`:''}`)}
function openWageSetup(){const u=currentUser();if(!u)return showLoginOverlay();const w=ensureWageSettings(u);returnToProfileOnClose=true;openModal(`<h2>⚙️ Wage Setup</h2><p class="muted">Set the three hourly rates and the tax percentage used for the 27th → 26th pay period.</p><label>Standard Rate (£/hour)</label><input id="w_standard" type="number" min="0" step="0.01" value="${w.standardRate.toFixed(2)}"><label>Enhanced Rate 1 (£/hour)</label><input id="w_enh1" type="number" min="0" step="0.01" value="${w.enhanced1Rate.toFixed(2)}"><label>Enhanced Rate 2 (£/hour)</label><input id="w_enh2" type="number" min="0" step="0.01" value="${w.enhanced2Rate.toFixed(2)}"><label>Tax deduction (%)</label><input id="w_tax" type="number" min="0" max="100" step="0.01" value="${w.taxPercent.toFixed(2)}"><p class="small muted">Tax is calculated as a percentage of gross pay for the current pay period.</p><button onclick="saveWageSetup()">Save Wage Setup</button>`)}

function saveWageSetup(){const u=currentUser();if(!u)return;const std=Math.max(0,Number(v('w_standard'))||0),e1=Math.max(0,Number(v('w_enh1'))||0),e2=Math.max(0,Number(v('w_enh2'))||0),tax=Math.max(0,Math.min(100,Number(v('w_tax'))||0));if(!std||!e1||!e2)return alert('Enter all three hourly rates.');u.wageSettings={standardRate:std,enhanced1Rate:e1,enhanced2Rate:e2,taxPercent:tax};save();returnToProfileOnClose=false;closeModal();openCrewProfile()}
function toggleHourEntryMode(){const day=v('h_job')==='OTHER:dayoff';const rate=document.getElementById('h_rate_wrap'),times=document.getElementById('h_time_wrap'),note=document.getElementById('h_dayoff_note');if(rate)rate.style.display=day?'none':'';if(times)times.style.display=day?'none':'';if(note)note.style.display=day?'block':'none'}
function addHourEntry(existingId){const u=currentUser();if(!u)return showLoginOverlay();const x=existingId?(data.hours||[]).find(h=>h.id===existingId):null;if(x&&x.userId!==u.id)return;if(x&&x.status==='Submitted')return alert('This hour entry is already submitted and cannot be amended.');const date=x?.date||dateKeyLocal(new Date());const rt=x?.rateType||'standard';returnToProfileOnClose=true;openModal(`<h2>${x?'Edit':'Add'} Hours</h2><label>Date</label><input id="h_date" type="date" value="${esc(date)}"><label>Work / Job</label><select id="h_job" onchange="toggleHourEntryMode()"><option value="">Select a job…</option>${hourJobOptions(x?.jobId?`JOB:${x.jobId}`:'',date)}<option value="OTHER:warehouse" ${x?.work==='Warehouse'?'selected':''}>Warehouse</option><option value="OTHER:portaloo" ${x?.work==='Portaloo Service'?'selected':''}>Portaloo Service</option><option value="OTHER:sick" ${x?.work==='Sick Day'?'selected':''}>Sick Day</option><option value="OTHER:dayoff" ${x?.work==='Day Off'?'selected':''}>Day Off</option></select><input id="h_work" placeholder="Describe other work" value="${esc(x?.work||'')}" style="margin-top:7px;display:none"><div id="h_rate_wrap"><label>Pay Rate</label><select id="h_rate"><option value="standard" ${rt==='standard'?'selected':''}>Standard Rate • ${money(wageRateFor(u,'standard'))}/hr</option><option value="enhanced1" ${rt==='enhanced1'?'selected':''}>Enhanced Rate 1 • ${money(wageRateFor(u,'enhanced1'))}/hr</option><option value="enhanced2" ${rt==='enhanced2'?'selected':''}>Enhanced Rate 2 • ${money(wageRateFor(u,'enhanced2'))}/hr</option></select></div><div id="h_time_wrap" style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div><label>Start</label><input id="h_start" type="time" value="${esc(x?.start||'08:00')}"></div><div><label>Finish</label><input id="h_finish" type="time" value="${esc(x?.finish||'17:00')}"></div></div><div id="h_dayoff_note" class="holiday-counter" style="display:none">🏖️ Day Off uses 1 day from your Holiday Allowance. You have <b>${holidayRemaining(u)+(x?.work==='Day Off'?1:0)}</b> day${(holidayRemaining(u)+(x?.work==='Day Off'?1:0))===1?'':'s'} remaining.</div><p class="small muted">Hours are recorded only. Breaks are paid. No location tracking.</p><button onclick="saveHourEntry('${x?.id||''}')">Save hours</button>`);toggleHourEntryMode()}
function saveHourEntry(id){const u=currentUser();if(!u)return;const date=v('h_date'),sel=v('h_job');if(!date||!sel)return alert('Select a date and job/work type.');const existing=id?data.hours.find(h=>h.id===id):null;const isDayOff=sel==='OTHER:dayoff';let start='',finish='',minutes=0,rateType='standard',jobId='',work='';if(isDayOff){if(existing?.work!=='Day Off'&&holidayRemaining(u)<=0)return alert('You have no Holiday Allowance days remaining. Ask the Director to add more.');work='Day Off';}else{start=v('h_start');finish=v('h_finish');if(!start||!finish)return alert('Enter start and finish times.');minutes=minutesForHourEntry({start,finish});if(minutes<=0)return alert('Finish time must be after start time.');rateType=v('h_rate')||'standard';if(sel.startsWith('JOB:'))jobId=sel.slice(4);else work=({warehouse:'Warehouse',portaloo:'Portaloo Service',sick:'Sick Day'}[sel.slice(6)]||'Other work');}const x={id:id||makeId('hours'),userId:u.id,date,start,finish,minutes,jobId,work,rateType,rateSnapshot:wageRateFor(u,rateType),status:(existing?.status)||'Draft',createdAt:existing?.createdAt||new Date().toISOString()};if(id){const i=data.hours.findIndex(h=>h.id===id);if(i>=0)data.hours[i]=x}else data.hours.push(x);save();returnToProfileOnClose=false;closeModal();openHoursTracker()}
function periodFromKey(key){const [start,end]=String(key||'').split('_');return start&&end?{start,end,key}:null}
function previousSubmittedPeriods(u,currentKey){const map=new Map();(data.hours||[]).filter(x=>x.userId===u.id&&x.status==='Submitted').forEach(x=>{const p=payPeriodFor(x.date);if(p.key===currentKey)return;map.set(p.key,p)});return [...map.values()].sort((a,b)=>b.start.localeCompare(a.start))}
function openTimesheetPeriod(key){const u=currentUser();if(!u)return;const p=periodFromKey(key);if(!p)return;returnToProfileOnClose=true;renderTimesheetPeriod(u,p,true)}
function renderTimesheetPeriod(u,p,isPrevious=false){
 const rows=(data.hours||[]).filter(x=>x.userId===u.id&&x.date>=p.start&&x.date<=p.end).slice().sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
 const sum=paySummary(u,p),submitted=rows.length&&rows.every(x=>x.status==='Submitted'),days={};
 rows.forEach(x=>(days[x.date]||(days[x.date]=[])).push(x));
 const dayBlocks=Object.entries(days).map(([date,rs])=>{
   const entries=rs.map(x=>{
     const edit=x.status!=='Submitted'?`<button class="secondary timesheet-edit" onclick="addHourEntry('${x.id}')">Edit</button>`:'';
     const main=x.work==='Day Off'?'<b>🏖️ Day Off</b>':`<b>${esc(x.start)} <span class="time-arrow">→</span> ${esc(x.finish)}</b>`;
     const sub=x.work==='Day Off'?esc(hourWorkLabel(x)):`${esc(hourWorkLabel(x))} • ${esc(hourRateTypeLabel(x.rateType||'standard'))} • ${money(hourRateForEntry(x))}/hr`;
     const amount=x.work==='Day Off'?'':`<div>${formatHours(minutesForHourEntry(x))}</div><div class="small">${money(wageForEntry(x))}</div>`;
     return `<div class="timesheet-entry"><div class="timesheet-entry-main">${main}<div class="small">${sub}</div></div><div class="timesheet-entry-hours">${amount}</div>${edit}</div>`;
   }).join('');
   return `<div class="timesheet-day"><div class="timesheet-day-head"><div><b>${new Date(date+'T12:00:00').toLocaleDateString('en-GB',{weekday:'short',day:'2-digit',month:'long',year:'numeric'})}</b></div></div>${entries}</div>`;
 }).join('');
 const submitBlock=!isPrevious&&rows.length&&!submitted?`<div class="timesheet-submit"><button class="green" style="width:100%" onclick="submitHoursPeriod()">Submit Pay Period</button><div class="small muted">Once submitted, you will not be able to amend these hours.</div></div>`:'';
 const prev=previousSubmittedPeriods(u,p.key);
 const previousBlock=!isPrevious&&prev.length?`<div class="profile-section"><h3>Previous Submitted Timesheets</h3>${prev.map(q=>`<div class="admin-hours-row"><div><b>${q.start.slice(8,10)}/${q.start.slice(5,7)}/${q.start.slice(0,4)} → ${q.end.slice(8,10)}/${q.end.slice(5,7)}/${q.end.slice(0,4)}</b><div class="small">Submitted • ${formatHours(paySummary(u,q).minutes)}</div></div><button class="secondary" onclick="openTimesheetPeriod('${q.key}')">View</button></div>`).join('')}</div>`:'';
 const addBlock=!isPrevious?`<div class="actions timesheet-top-actions"><button onclick="addHourEntry()">＋ Add Hours</button></div>`:`<div class="actions timesheet-top-actions"><button class="secondary" onclick="openHoursTracker()">← Current Pay Period</button></div>`;
 openModal(`<div class="timesheet-header"><div><h2 style="margin:0">⏱️ My Timesheet</h2><div class="muted">${p.start.slice(8,10)}/${p.start.slice(5,7)}/${p.start.slice(0,4)} → ${p.end.slice(8,10)}/${p.end.slice(5,7)}/${p.end.slice(0,4)}</div></div><span class="period-pill">${isPrevious?'SUBMITTED':submitted?'SUBMITTED':'DRAFT'}</span></div><div class="timesheet-total-grid"><div class="profile-stat"><span>Total Hours</span><b>${formatHours(sum.minutes)}</b></div><div class="profile-stat"><span>Overtime</span><b>${formatHours(sum.overtimeMinutes||0)}</b></div><div class="profile-stat"><span>Gross</span><b>${money(sum.gross)}</b></div><div class="profile-stat"><span>Net</span><b>${money(sum.net)}</b></div></div>${addBlock}<div class="timesheet-list">${dayBlocks||'<div class="empty">No hours recorded for this pay period.</div>'}</div>${submitBlock}${previousBlock}`);
}
function openHoursTracker(){const u=currentUser();if(!u)return showLoginOverlay();returnToProfileOnClose=true;renderTimesheetPeriod(u,currentPayPeriod(),false)}
function submitHoursPeriod(){const u=currentUser(),p=currentPayPeriod();const rows=data.hours.filter(x=>x.userId===u.id&&x.date>=p.start&&x.date<=p.end&&x.status!=='Submitted');if(!rows.length)return;openModal(`<h2>Submit Pay Period?</h2><p>You are about to submit <b>${rows.length} time entries</b> for <b>${p.start}</b> to <b>${p.end}</b>.</p><div class="profile-stat"><span>Hours</span><b>${formatHours(rows.reduce((a,x)=>a+minutesForHourEntry(x),0))}</b></div><p class="muted" style="margin-top:12px">⚠️ Once submitted, these hours <b>cannot be amended</b> by you. Please check your dates, times, jobs and pay rates before submitting.</p><div class="actions" style="margin-top:16px"><button class="secondary" onclick="openHoursTracker()">Go Back</button><button class="green" onclick="confirmSubmitHoursPeriod()">Yes, Submit Pay Period</button></div>`)}
function confirmSubmitHoursPeriod(){const u=currentUser(),p=currentPayPeriod();const rows=data.hours.filter(x=>x.userId===u.id&&x.date>=p.start&&x.date<=p.end&&x.status!=='Submitted');if(!rows.length)return openHoursTracker();rows.forEach(x=>x.status='Submitted');save();logActivity({itemName:u.name,action:'Hours submitted',at:new Date().toISOString()});save();openModal(`<h2>✅ Pay Period Submitted</h2><p>Your timesheet for <b>${p.start}</b> to <b>${p.end}</b> has been submitted.</p><p class="muted">These hours are now locked and cannot be amended from your crew profile.</p><button class="green" style="width:100%" onclick="openHoursTracker()">View Submitted Timesheet</button>`) }
function openAdminHours(){const u=currentUser();if(!u||!canViewCrewHours())return alert('Director access required.');const p=currentPayPeriod();const groups=(data.users||[]).filter(x=>!x.cloudOnly||!!x.authUserId).map(c=>{const rows=data.hours.filter(h=>h.userId===c.id&&h.date>=p.start&&h.date<=p.end);const sum=paySummary(c,p);return {u:c,rows,total:sum.minutes,gross:sum.gross,net:sum.net}});openModal(`<div class="section-head"><div><h2 style="margin:0">👷 Crew Hours</h2><div class="muted">${p.start} → ${p.end}</div></div><button onclick="exportHoursExcel()">📥 Excel</button></div><p class="muted">Only the Director can see crew timesheets.</p>${groups.map(g=>`<div class="admin-hours-row"><div><b>${esc(g.u.name)}</b><div class="small">${g.rows.length} entries • ${g.rows.every(x=>x.status==='Submitted')&&g.rows.length?'Submitted':'Draft'}</div></div><div style="text-align:right"><b>${formatHours(g.total)}</b><br><span class="small">Gross ${money(g.gross)} • Net ${money(g.net)}</span><br><button class="secondary" onclick="openCrewHoursForAdmin('${g.u.id}')">View</button></div></div>`).join('')}`)}
function openCrewHoursForAdmin(uid){const c=data.users.find(u=>u.id===uid),p=currentPayPeriod();if(!c)return;const sum=paySummary(c,p),rows=sum.rows.sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));openModal(`<div class="section-head"><div><h2 style="margin:0">${esc(c.name)}</h2><div class="muted">${p.start} → ${p.end}</div></div><button onclick="exportHoursExcel('${uid}')">📥 Excel</button></div><div class="timesheet-total-grid"><div class="profile-stat"><span>Hours</span><b>${formatHours(sum.minutes)}</b></div><div class="profile-stat"><span>Gross</span><b>${money(sum.gross)}</b></div><div class="profile-stat"><span>Net</span><b>${money(sum.net)}</b></div></div>${rows.length?rows.map(x=>`<div class="timesheet-entry"><div class="timesheet-entry-main"><b>${esc(x.date)} • ${esc(x.start)}–${esc(x.finish)}</b><div class="small">${esc(hourWorkLabel(x))} • ${esc(hourRateTypeLabel(x.rateType||'standard'))}</div></div><div class="timesheet-entry-hours">${formatHours(minutesForHourEntry(x))}<div class="small">${money(wageForEntry(x))}</div></div><div class="small">${esc(x.status)}</div></div>`).join(''):'<div class="empty">No hours recorded.</div>'}`)}
function exportHoursExcel(uid){const p=currentPayPeriod();const people=uid?[data.users.find(u=>u.id===uid)].filter(Boolean):data.users.filter(u=>!u.cloudOnly);const rows=[];people.forEach(c=>(data.hours||[]).filter(x=>x.userId===c.id&&x.date>=p.start&&x.date<=p.end).forEach(x=>rows.push({Crew:c.name,Date:x.date,Work:hourWorkLabel(x),RateType:hourRateTypeLabel(x.rateType||'standard'),Rate:Number(hourRateForEntry(x).toFixed(2)),Start:x.start,Finish:x.finish,'Hours':Number((minutesForHourEntry(x)/60).toFixed(2)),Gross:Number(wageForEntry(x).toFixed(2)),Status:x.status})));if(!rows.length)return alert('No hours to export for this pay period.');if(window.XLSX){const ws=XLSX.utils.json_to_sheet(rows);const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Timesheet');XLSX.writeFile(wb,`Backstage_Timesheet_${p.start}_to_${p.end}.xlsx`);}else{const csv=[Object.keys(rows[0]).join(','),...rows.map(r=>Object.values(r).map(v=>`"${String(v).replaceAll('"','""')}"`).join(','))].join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=`Backstage_Timesheet_${p.start}_to_${p.end}.csv`;a.click();}}

async function renderHealthSafety(){const el=document.getElementById('healthSafety');if(!el)return;el.innerHTML=`<div class="card"><div class="section-head"><div><h2 style="margin:0">Health & Safety</h2><div class="muted">Company documents and training videos for the Backstage team.</div></div></div><div id="hsDocumentsList"><div class="muted">Loading documents…</div></div><div class="hs-video-section"><div class="section-head"><div><h2 style="margin:0">🎬 Training Videos</h2><div class="muted">UK-based safety awareness videos for the Backstage crew.</div><div class="hs-video-note">Awareness resources only. Use alongside Backstage procedures, site inductions and appropriate competency training. Some sources cover Great Britain or Northern Ireland rules, so apply the relevant Guernsey requirements.</div></div></div><div id="hsVideosList"><div class="muted">Loading videos…</div></div></div></div>`;try{const docs=await listHSDocuments();const box=document.getElementById('hsDocumentsList');box.innerHTML=docs.length?'<div class="hs-doc-grid">'+docs.map(d=>`<button type="button" class="hs-doc-card" onclick="openHSDocument('${d.id}')" aria-label="Open ${esc(d.name)}"><div class="hs-doc-preview"><div class="hs-doc-preview-label">TAP TO OPEN</div><div class="hs-doc-icon-large">${docIcon(d.type,d.name)}</div></div><div class="hs-doc-card-body"><div class="hs-doc-card-name">${esc(d.name)}</div><div class="hs-doc-card-meta">${formatBytes(d.size)} • ${new Date(d.addedAt).toLocaleString()}</div><div class="hs-doc-card-hint">Open document →</div></div></button>`).join('')+'</div>':'<div class="empty">No Health & Safety documents uploaded yet.</div>';await ensureBuiltinUKHSVideos();const videos=await listHSVideos();const vbox=document.getElementById('hsVideosList');if(!videos.length){vbox.innerHTML='<div class="empty hs-video-empty">No training videos added yet.</div>';}else{vbox.innerHTML='<div class="hs-video-grid">'+videos.map(v=>{const player=v.kind==='youtube'?`<iframe class="hs-video-player" src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.videoId)}" title="${esc(v.name)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>`:`<video class="hs-video-player" controls playsinline preload="metadata" src="${URL.createObjectURL(v.blob)}"></video>`;const meta=v.kind==='youtube'?`${v.builtIn?'🇬🇧 ':''}${v.source||'YouTube video'}`:`${formatBytes(v.size)} • Uploaded ${new Date(v.addedAt).toLocaleString()}`;return `<div class="hs-video-card">${player}<div class="hs-video-body"><div class="hs-video-title">${esc(v.name)}</div><div class="hs-video-meta">${meta}</div>${!v.builtIn?`<button class="danger hs-video-remove" onclick="deleteHSVideo('${v.id}')">Remove video</button>`:''}</div></div>`;}).join('')+'</div>';}}catch(e){const box=document.getElementById('hsDocumentsList');if(box)box.innerHTML='<div class="muted">Health & Safety storage is not available on this device.</div>';}}
async function openHSDocument(id){try{const d=await getHSDocument(id);if(!d)return;const url=URL.createObjectURL(d.blob);const w=window.open(url,'_blank');if(!w){const a=document.createElement('a');a.href=url;a.download=d.name;a.click();}setTimeout(()=>URL.revokeObjectURL(url),60000);}catch(e){alert('Could not open this document.');}}
async function deleteHSDocument(id){if(!confirm('Delete this Health & Safety document?'))return;try{await removeHSDocument(id);renderHealthSafety();}catch(e){alert('Could not delete the document.');}}

function v(x){return document.getElementById(x)?.value?.trim()||''}
function esc(s){return String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))}
function makeId(p){return p+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6)}
async function photoFromInput(id){
 const file=document.getElementById(id)?.files?.[0];if(!file)return '';
 return await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const max=900,scale=Math.min(1,max/Math.max(im.width,im.height));const c=document.createElement('canvas');c.width=Math.round(im.width*scale);c.height=Math.round(im.height*scale);c.getContext('2d').drawImage(im,0,0,c.width,c.height);resolve(c.toDataURL('image/jpeg',.72))};im.onerror=reject;im.src=r.result};r.onerror=reject;r.readAsDataURL(file)});
}
function photoHtml(src,cls='photo-thumb'){return src?`<img class="${cls}" src="${src}" alt="Photo">`:''}
function userName(id){return (data.users.find(x=>x.id===id)||{}).name||'Unassigned'}

function toggleAllCrew(className,checked){document.querySelectorAll('.'+className).forEach(x=>x.checked=checked)}
function jobCrewText(j){
  const a=(j.userIds||[]).map(userName).filter(x=>x!=='Unassigned');
  return a.length?a.join(', '):'Unassigned';
}
function jobVanText(j){
  const a=(j.vanIds||[]).map(vanName).filter(x=>x!=='Unassigned');
  return a.length?a.join(', '):'Unassigned';
}
function vanName(id){return (data.vans.find(x=>x.id===id)||{}).name||'Unassigned'}
function currentStep(x){return Math.max(0,progressSteps.indexOf(x.progress||'Picked'))}
function progressBar(x){let n=currentStep(x);return '<div class="progress">'+progressSteps.map((s,i)=>`<span class="step ${i===n?'active':i<n?'done':''}" onclick="setProgress('${x.id}','${s}')">${s}</span>`).join('')+'</div>'}

function showPage(page){
 if(!requireLogin())return;
 ['dashboard','create','equipment','events','jobs','portaloo','marquee','activity','notifications','healthSafety','scanner','crewLoginEdit'].forEach(id=>{
   const el=document.getElementById(id);
   if(el)el.classList.toggle('hidden',id!==page);
 });
 if(page==='scanner')startScan();else stopScan();
 render();
 window.scrollTo({top:0,behavior:'smooth'});
}
function render(){data.hours=Array.isArray(data.hours)?data.hours:[];
(data.users||[]).forEach(u=>{u.holidayAllowance=Math.max(0,Math.floor(Number(u.holidayAllowance)||0));u.holidayAllowanceYear=Number(u.holidayAllowanceYear)||new Date().getFullYear();u.avatarColor=u.avatarColor||'#5a341d';u.avatar=u.avatar||{};u.avatar.headId=Number(u.avatar.headId)||1;u.avatar.skin=u.avatar.skin||'#f1c7a5';u.avatar.hairStyle=u.avatar.hairStyle||'short';u.avatar.hairColor=u.avatar.hairColor||u.avatarColor;u.avatar.beardStyle=u.avatar.beardStyle||'full';u.avatar.beardColor=u.avatar.beardColor||u.avatar.hairColor;u.avatar.extra=u.avatar.extra||'none';});
function ensureWageSettings(u){if(!u)return;u.wageSettings=u.wageSettings||{};const w=u.wageSettings;w.standardRate=Number.isFinite(Number(w.standardRate))&&Number(w.standardRate)>0?Number(w.standardRate):15;w.enhanced1Rate=Number.isFinite(Number(w.enhanced1Rate))&&Number(w.enhanced1Rate)>0?Number(w.enhanced1Rate):w.standardRate;w.enhanced2Rate=Number.isFinite(Number(w.enhanced2Rate))&&Number(w.enhanced2Rate)>0?Number(w.enhanced2Rate):w.standardRate;w.taxPercent=Math.max(0,Math.min(100,Number.isFinite(Number(w.taxPercent))?Number(w.taxPercent):0));return w}
(data.users||[]).forEach(ensureWageSettings);
(data.hours||[]).forEach(h=>{if(!h.rateType)h.rateType='standard';if(h.rateSnapshot==null){const u=(data.users||[]).find(x=>x.id===h.userId);h.rateSnapshot=ensureWageSettings(u)?.[h.rateType==='enhanced1'?'enhanced1Rate':h.rateType==='enhanced2'?'enhanced2Rate':'standardRate']||15;}});refreshAllEventStatuses();const hu=document.getElementById('headerUser');if(hu){const n=currentUser()?.name||'';hu.textContent=n?n.split(/\s+/)[0]:(isLoginRequired()?'Login required':'No login');}const hi=document.getElementById('headerCrewIcon');if(hi){const cu=currentUser();hi.innerHTML=cu?crewAvatarSVG(cu,30):'🧔';}renderDash();renderCreate();renderEquipment();renderEvents();renderJobs();renderPortaloo();renderMarquee();renderActivity();renderNotifications();checkPortalooServiceNotifications();renderNotificationBadge();if(document.getElementById('healthSafety')&&!document.getElementById('healthSafety').classList.contains('hidden'))renderHealthSafety()}

function renderDash(){
 const d=document.getElementById('dashboard');
 if(!d)return;
 d.innerHTML=`
 <div class="card dashboard-calendar-card"><div id="dashboardCalendar"></div></div>
 <div class="card dashboard-quick-card"><div class="section-head"><div><h2 style="margin:0">Health & Safety</h2><div class="muted">Company documents and training resources.</div></div><button onclick="showPage('healthSafety')">Open</button></div></div>
 <div class="card dashboard-quick-card"><div class="section-head"><div><h2 style="margin:0">Create & Modify</h2><div class="muted">Equipment, crew, vans, Portaloo stock and resources.</div></div><button onclick="showPage('create')">Open</button></div></div>
 <div class="card dashboard-weather-card"><div class="section-head"><div><h2 style="margin:0">🌬️ Guernsey Weather</h2><div class="muted">Live conditions for event planning, with wind front and centre.</div></div><span id="weatherUpdated" class="small">Loading…</span></div><div id="dashboardWeather"><div class="weather-loading">Loading live weather…</div></div></div>
 <div class="card dashboard-activity-card"><div class="section-head"><div><h2 style="margin:0">📋 Activity Tracker</h2><div class="muted">Recent changes across jobs, stock and crew.</div></div><button class="secondary" onclick="showPage('notifications')">Notifications</button></div><div id="dashboardActivityList"></div></div>`;
 renderDashboardCalendar();
 renderDashboardActivity();
 loadDashboardWeather();
}

function renderDashboardActivity(){const el=document.getElementById('dashboardActivityList');if(!el)return;const rows=[...(data.history||[])].slice().reverse().slice(0,8);el.innerHTML=rows.length?activityRows(rows):'<div class="notification-empty">No activity recorded yet.</div>';}
async function loadDashboardWeather(){
 const box=document.getElementById('dashboardWeather'); if(!box)return;
 try{
   const url='https://api.open-meteo.com/v1/forecast?latitude=49.4555&longitude=-2.5368&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m&hourly=wind_speed_10m,wind_gusts_10m,wind_direction_10m,precipitation_probability&forecast_days=1&timezone=Europe%2FLondon';
   const r=await fetch(url,{cache:'no-store'}); if(!r.ok)throw new Error('Weather request failed');
   const w=await r.json(), c=w.current||{};
   const kmh=Number(c.wind_speed_10m||0), gust=Number(c.wind_gusts_10m||0), temp=Number(c.temperature_2m);
   const dir=windDirection(c.wind_direction_10m);
   const code=weatherDescription(c.weather_code);
   const now=new Date(c.time);
   const hourly=w.hourly||{};
   const times=hourly.time||[], idx=times.findIndex(t=>t===c.time);
   const rain=idx>=0?Number(hourly.precipitation_probability?.[idx]||0):null;
   box.innerHTML=`<div class="weather-main"><div class="weather-temp">${Number.isFinite(temp)?Math.round(temp)+'°':''}</div><div class="weather-desc"><b>${esc(code)}</b><span>Guernsey • ${esc(formatWeatherTime(now))}</span></div></div><div class="weather-grid"><div><b>💨 ${Math.round(kmh)} km/h</b><span>Wind ${esc(dir)}</span></div><div class="weather-wind"><b>🌬️ ${Math.round(gust)} km/h</b><span>Gusts</span></div><div><b>💧 ${Math.round(Number(c.relative_humidity_2m||0))}%</b><span>Humidity</span></div><div><b>🌧️ ${rain===null?'--':Math.round(rain)+'%'}</b><span>Rain chance</span></div></div>`;   updateHeaderWind(kmh,gust); checkWindNotification(kmh,gust);
   const u=document.getElementById('weatherUpdated'); if(u)u.textContent='Live • '+formatWeatherTime(new Date());
 }catch(e){box.innerHTML='<div class="weather-error">Weather feed unavailable. Tap Dashboard again to retry.</div>';const u=document.getElementById('weatherUpdated');if(u)u.textContent='Offline';updateHeaderWind(null,null);}
}
function updateHeaderWind(kmh,gust){const el=document.getElementById('headerWind'),dot=document.getElementById('headerWindDot');if(!el||!dot)return;if(!Number.isFinite(Number(kmh))){el.textContent='-- / --';dot.className='wind-dot';return}const k=Number(kmh),g=Number(gust)||0;let level='';if(k>=40||g>=55)level='red';else if(k>=25||g>=40)level='amber';el.textContent=`${Math.round(k)} / ${Math.round(g)} km/h`;dot.className='wind-dot '+level;dot.title=level==='red'?'High wind indicator':level==='amber'?'Elevated wind indicator':'Wind currently below the app alert thresholds';}
function windDirection(deg){if(!Number.isFinite(Number(deg)))return '--';const dirs=['N','NE','E','SE','S','SW','W','NW'];return dirs[Math.round(Number(deg)/45)%8]}
function weatherDescription(code){const m={0:'Clear sky',1:'Mainly clear',2:'Partly cloudy',3:'Overcast',45:'Fog',48:'Depositing rime fog',51:'Light drizzle',53:'Drizzle',55:'Heavy drizzle',56:'Freezing drizzle',57:'Heavy freezing drizzle',61:'Light rain',63:'Rain',65:'Heavy rain',66:'Freezing rain',67:'Heavy freezing rain',71:'Light snow',73:'Snow',75:'Heavy snow',77:'Snow grains',80:'Rain showers',81:'Rain showers',82:'Heavy rain showers',85:'Snow showers',86:'Heavy snow showers',95:'Thunderstorm',96:'Thunderstorm with hail',99:'Thunderstorm with hail'};return m[Number(code)]||'Current conditions'}
function formatWeatherTime(d){try{return new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false}).format(d)}catch(e){return ''}}

let calendarMonth = new Date();
calendarMonth.setDate(1);

function calendarDateKey(d){
  const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,'0'),day=String(d.getDate()).padStart(2,'0');
  return `${y}-${m}-${day}`;
}
function calendarParseDate(s){
  if(!s)return null;
  const p=String(s).split('-').map(Number);
  if(p.length!==3||!p[0]||!p[1]||!p[2])return null;
  return new Date(p[0],p[1]-1,p[2]);
}
function calendarEventForDay(day){
  const key=calendarDateKey(day),events=[];
  (data.events||[]).forEach(j=>{if(j.date===key)events.push({id:j.id,name:j.name||'Event job',type:'event',status:j.status});});
  return events;
}
function openCalendarEvent(type,id){if(type==='event'){showPage('events');setTimeout(()=>viewEventJob(id),80);}}
function changeCalendarMonth(delta){
  calendarMonth.setMonth(calendarMonth.getMonth()+delta);
  renderDashboardCalendar();
}
function resetCalendarMonth(){
  const now=new Date();
  calendarMonth=new Date(now.getFullYear(),now.getMonth(),1);
  renderDashboardCalendar();
}

// Google Calendar cloud integration disabled for local Backstage development.
let googleTokenClient=null, googleAccessToken='', googleBusy=false;
function updateGoogleSyncUI(){const status=document.getElementById('googleSyncStatus');if(status)status.textContent='Disabled in local development mode';}
function connectGoogleCalendar(){return false;}
async function syncAllJobsToGoogle(){return false;}
function disconnectGoogleCalendar(){googleAccessToken='';googleTokenClient=null;updateGoogleSyncUI();}
async function syncGoogleJob(){return false;}
async function syncGoogleEvent(){return false;}
async function deleteGoogleEvent(){return false;}
function renderDashboardCalendar(){
  const box=document.getElementById('dashboardCalendar');
  if(!box)return;
  const y=calendarMonth.getFullYear(),m=calendarMonth.getMonth();
  const first=new Date(y,m,1),last=new Date(y,m+1,0);
  const startOffset=first.getDay();
  const totalCells=Math.ceil((startOffset+last.getDate())/7)*7;
  const todayKey=calendarDateKey(new Date());
  const monthName=calendarMonth.toLocaleDateString(undefined,{month:'long',year:'numeric'});
  const weekdays=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  let cells=weekdays.map(x=>`<div class="calendar-weekday">${x}</div>`).join('');
  for(let i=0;i<totalCells;i++){
    const day=new Date(y,m,1-startOffset+i),key=calendarDateKey(day);
    const events=calendarEventForDay(day);
    const other=day.getMonth()!==m?' other-month':'';
    const today=key===todayKey?' today':'';
    let eventHtml=events.slice(0,3).map(e=>`<button class="calendar-event ${e.type} ${e.status==='Complete'?'complete':''}" onclick="openCalendarEvent('${e.type}','${e.id}')">${esc(e.name)}</button>`).join('');
    if(events.length>3)eventHtml+=`<div class="calendar-more">+${events.length-3} more</div>`;
    cells+=`<div class="calendar-day${other}${today}"><div class="calendar-day-num">${day.getDate()}</div><div class="calendar-events">${eventHtml}</div></div>`;
  }
  box.innerHTML=`
    <div class="calendar-toolbar">
      <h2>Job Calendar</h2>
      <div class="cal-actions">
        <button class="secondary" onclick="changeCalendarMonth(-1)">‹</button>
        <button class="secondary" onclick="resetCalendarMonth()">Today</button>
        <button class="secondary" onclick="changeCalendarMonth(1)">›</button>
      </div>
    </div>
    <div class="calendar-wrap">
      <div class="muted" style="margin-bottom:8px;font-weight:700">${monthName}</div>
      <div class="calendar-grid">${cells}</div>
      <div class="calendar-legend">
        <span><i class="calendar-dot av"></i> AV Job</span>
        <span><i class="calendar-dot portaloo"></i> Portaloo Job</span>
        <span><i class="calendar-dot marquee"></i> Marquee Job</span>
        <span>Tap a job to open it</span>
      </div>
    </div>`;
}

function recent(){let h=data.history.slice(-8).reverse();return h.length?h.map(x=>`<div style="padding:9px 0;border-bottom:1px solid #eee"><b>${esc(x.itemName)}</b> <span class="muted">${esc(x.action)}</span><br><span class="small">${new Date(x.at).toLocaleString()}${x.job?' • '+esc(x.job):''}</span></div>`).join(''):'<div class="empty">No activity yet.</div>'}

function renderActivity(){const el=document.getElementById('activity');if(!el)return;const all=[...(data.history||[])].slice().reverse();const crewOptions=[...new Set(all.map(x=>x.crew).filter(Boolean))];el.innerHTML=`<div class="card"><div class="section-head"><div><h2 style="margin:0">📋 Activity Tracker</h2><div class="muted">A running record of who changed what in the app.</div></div><button class="secondary" onclick="renderActivity()">Refresh</button></div><div class="activity-filters"><select id="activityCrewFilter" onchange="filterActivity()"><option value="">All crew</option>${crewOptions.map(c=>`<option>${esc(c)}</option>`).join('')}</select><input id="activitySearch" placeholder="Search activity…" oninput="filterActivity()"></div><div id="activityList">${activityRows(all)}</div></div>`}
function activityRows(rows){return rows.length?rows.slice(0,200).map(x=>`<div class="activity-row"><div class="activity-icon">${x.action?.toLowerCase().includes('service')?'🔧':x.action?.toLowerCase().includes('login')?'👤':x.action?.toLowerCase().includes('job')?'🎪':'📋'}</div><div class="activity-main"><b>${esc(x.crew||'System')}</b> <span>${esc(x.action||'Activity')}</span><div class="small">${esc(x.itemName||x.job||'')} ${x.progress?`• ${esc(x.progress)}`:''}</div></div><div class="activity-time">${new Date(x.at).toLocaleString('en-GB')}</div></div>`).join(''):'<div class="empty">No activity recorded yet.</div>'}
function filterActivity(){const crew=v('activityCrewFilter'),q=v('activitySearch').toLowerCase();const rows=(data.history||[]).slice().reverse().filter(x=>(!crew||x.crew===crew)&&(!q||JSON.stringify(x).toLowerCase().includes(q)));const box=document.getElementById('activityList');if(box)box.innerHTML=activityRows(rows)}
function renderCreate(){
 const el=document.getElementById('create');
 if(!el)return;
 el.innerHTML=`
 <div class="card"><div class="section-head"><div><h2 style="margin:0">Create & Modify</h2><div class="muted">Add, edit and remove the resources used by Backstage.</div></div></div></div><div class="google-sync-card"><b>Local development mode</b><div class="muted">Working as Bob. Changes are saved on this device. Cloud sync is disabled.</div><span class="badge">Local only</span></div>
 <div class="create-grid">
   <div class="create-card"><div class="create-icon">🎪</div><h3>Event Job / Build Sheet</h3><p>Create one complete event job covering marquees, Portaloo's & toilet trailers, power, furniture & props, crew and vehicles.</p><button onclick="newEventJob()">＋ Create Event Job</button></div>
   <div class="create-card"><div class="create-icon">📦</div><h3>AV Equipment</h3><p>Add or edit speakers, amps, flight cases, cables and other AV items.</p><button onclick="newItem()">＋ Add</button></div>
   <div class="create-card"><div class="create-icon"><span aria-hidden="true">🚻</span></div><h3>Portaloo's & Toilet Trailers</h3><p>Create the stock items used by both event jobs and separate long-term hires.</p><div class="actions"><button onclick="newPortalooEquipment()">＋ Add stock</button><button class="secondary" onclick="showPage('portaloo')">🚻 Open Portaloo Jobs</button></div></div>
   <div class="create-card"><div class="create-icon">🪑</div><h3>Furniture & Props</h3><p>Create tables, chairs, bars, props, flooring, décor and other reusable event items.</p><button onclick="newFurnitureProp()">＋ Add furniture / prop</button></div>
   <div class="create-card"><div class="create-icon">⚡</div><h3>Power & Distro</h3><p>Create reusable power, distro and electrical stock for event build sheets.</p><button onclick="newSectionInventory('power')">＋ Add stock</button></div>
   <div class="create-card"><div class="create-icon">⛺</div><h3>Marquee Stock</h3><p>Create reusable marquees, bays, structures and related stock for event build sheets.</p><button onclick="newSectionInventory('marquee')">＋ Add stock</button></div>
   ${isDirector()?`<div class="create-card"><div class="create-icon">👤</div><h3>Crew member</h3><p>Add or edit crew members and their access.</p><button onclick="newCrewMember()">＋ Add crew member</button></div>
   <div class="create-card"><div class="create-icon">🔐</div><h3>Crew logins</h3><p>Manage crew names, PINs and access levels.</p><button onclick="crewLoginSettings()">🔐 Manage logins</button></div>`:''}
   <div class="create-card"><div class="create-icon">📋</div><h3>Activity Tracker</h3><p>See who changed jobs, equipment, Portaloo stock and services.</p><button onclick="showPage('activity')">📋 Open Activity</button></div>
   <div class="create-card"><div class="create-icon">🚐</div><h3>Van</h3><p>Add or edit vans in the Backstage fleet.</p><button onclick="newVanRecord()">＋ Add van</button></div>
   <div class="create-card"><div class="create-icon">📁</div><h3>Health & Safety documents</h3><p>Upload company health & safety documents for the team to view.</p><label class="secondary" style="display:block;text-align:center;padding:12px;border-radius:10px;font-weight:700;cursor:pointer">＋ Upload documents<input id="hsCreateInput" type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.jpg,.jpeg,.png,.webp,.ppt,.pptx,application/pdf" style="display:none" onchange="uploadHealthSafetyDocuments(this)"></label></div>
   <div class="create-card"><div class="create-icon">🎬</div><h3>Training videos</h3><p>Add your own training videos. The Health & Safety page is for watching only.</p><div style="display:grid;gap:8px"><label class="secondary" style="display:block;text-align:center;padding:12px;border-radius:10px;font-weight:700;cursor:pointer">＋ Upload training video<input id="hsVideoCreateInput" type="file" multiple accept="video/*" style="display:none" onchange="uploadTrainingVideos(this)"></label><button type="button" onclick="addYouTubeTrainingVideo()">▶ Add YouTube video</button></div><div class="hs-video-note">Uploaded videos: up to 250 MB each, stored on this device.</div></div>
 </div>
 <div class="manage-grid">
   <div class="manage-card"><div class="section-head"><div><h3 style="margin:0">Manage Equipment</h3><div class="manage-note">Edit or delete individual AV items.</div></div><span class="badge">${data.items.length}</span></div><div class="hs-manage-list">${data.items.length?data.items.map(manageItemRow).join(''):'<div class="empty">No equipment yet.</div>'}</div></div>
   <div class="manage-card"><div class="section-head"><div><h3 style="margin:0">Manage Portaloo's & Toilet Trailers</h3><div class="manage-note">Edit or remove individual toilet units and trailers.</div></div><span class="badge">${data.portalooEquipment.length}</span></div><div class="hs-manage-list">${data.portalooEquipment.length?data.portalooEquipment.map(managePortalooEquipmentRow).join(''):'<div class="empty">No Portaloo units or trailers yet.</div>'}</div></div>
   <div class="manage-card"><div class="section-head"><div><h3 style="margin:0">Manage Furniture & Props</h3><div class="manage-note">Edit or remove individual furniture and prop items.</div></div><span class="badge">${data.furnitureProps.length}</span></div><div class="hs-manage-list">${data.furnitureProps.length?data.furnitureProps.map(manageFurnitureRow).join(''):'<div class="empty">No furniture or props yet.</div>'}</div></div>
   <div class="manage-card"><div class="section-head"><div><h3 style="margin:0">Manage Power & Distro</h3><div class="manage-note">Edit or remove reusable power and distro stock.</div></div><span class="badge">${data.powerEquipment.length}</span></div><div class="hs-manage-list">${data.powerEquipment.length?data.powerEquipment.map(x=>manageSectionInventoryRow('power',x)).join(''):'<div class="empty">No power or distro stock yet.</div>'}</div></div>
   <div class="manage-card"><div class="section-head"><div><h3 style="margin:0">Manage Marquee Stock</h3><div class="manage-note">Edit or remove reusable marquee and structure stock.</div></div><span class="badge">${data.marqueeEquipment.length}</span></div><div class="hs-manage-list">${data.marqueeEquipment.length?data.marqueeEquipment.map(x=>manageSectionInventoryRow('marquee',x)).join(''):'<div class="empty">No marquee stock yet.</div>'}</div></div>
   ${isDirector()?`<div class="manage-card"><div class="section-head"><div><h3 style="margin:0">Manage Crew</h3><div class="manage-note">Edit names, login access and crew levels.</div></div><span class="badge">${crewUsers().length}</span></div><div class="hs-manage-list">${crewUsers().length?crewUsers().map(manageUserRow).join(''):'<div class="empty">No crew members yet.</div>'}</div></div>`:''}
   <div class="manage-card"><div class="section-head"><div><h3 style="margin:0">Manage Vans</h3><div class="manage-note">Edit vans or remove them from the fleet.</div></div><span class="badge">${data.vans.length}</span></div><div class="hs-manage-list">${data.vans.length?data.vans.map(manageVanRow).join(''):'<div class="empty">No vans yet.</div>'}</div></div>
   <div class="manage-card"><div class="section-head"><div><h3 style="margin:0">Manage Marquee Jobs</h3><div class="manage-note">Open, edit or delete marquee jobs.</div></div><span class="badge">${data.marqueeJobs.length}</span></div><div class="hs-manage-list">${data.marqueeJobs.length?data.marqueeJobs.slice().reverse().map(j=>`<div class="manage-row"><div class="manage-row-main"><div class="manage-row-title">⛺ ${esc(j.name)}</div><div class="manage-row-meta">${esc(j.date||'')} • ${esc(j.status)}</div></div><div class="manage-actions"><button class="secondary" onclick="viewMarqueeJob('${j.id}')">Open</button>${canDeleteJobs()?`<button class="danger" onclick="deleteMarqueeJob('${j.id}')">Delete</button>`:''}</div></div>`).join(''):'<div class="empty">No Marquee jobs yet.</div>'}</div></div>
   <div class="manage-card"><div class="section-head"><div><h3 style="margin:0">Manage Training Videos</h3><div class="manage-note">Edit your added videos or remove them. Built-in UK videos are protected.</div></div></div><div id="manageVideosList"><div class="muted">Loading videos…</div></div></div>
   <div class="manage-card"><div class="section-head"><div><h3 style="margin:0">Manage H&S Documents</h3><div class="manage-note">Rename or remove company documents. Viewing stays on the Health & Safety page.</div></div></div><div id="manageHSDocsList"><div class="muted">Loading documents…</div></div></div>
 </div>`;
 renderManageAsync();
}
function managePortalooEquipmentRow(x){return `<div class="manage-row">${photoHtml(x.photo)}<div class="manage-row-main"><div class="manage-row-title">🚻 ${esc(x.name)}</div><div class="manage-row-meta">${esc(x.category||'')} • ${stockAvailable(x)}/${Number(x.totalQty)||1} available</div></div><div class="manage-actions"><button class="secondary" onclick="editPortalooEquipment('${x.id}')">Edit</button><button class="danger" onclick="deletePortalooEquipment('${x.id}')">Delete</button></div></div>`}
function manageFurnitureRow(x){return `<div class="manage-row">${photoHtml(x.photo)}<div class="manage-row-main"><div class="manage-row-title">🪑 ${esc(x.name)}</div><div class="manage-row-meta">${esc(x.category||'')} • ${stockAvailable(x)}/${Number(x.totalQty)||1} available</div></div><div class="manage-actions"><button class="secondary" onclick="editFurnitureProp('${x.id}')">Edit</button><button class="danger" onclick="deleteFurnitureProp('${x.id}')">Delete</button></div></div>`}
function portalooEquipmentForm(x,edit=false){return `<h2>${edit?'Edit':'Add'} Portaloo / Toilet Trailer</h2><label>Photo</label><input class="photo-input" id="pe_photo" type="file" accept="image/*"><label>Name / model</label><input id="pe_name" value="${esc(x?.name||'')}" placeholder="Mondo, Maxim 3000, Toilet Trailer"><label>Asset ID / stock code</label><input id="pe_asset" value="${esc(x?.asset||'')}" placeholder="WC-001"><label>Type / category</label><input id="pe_cat" value="${esc(x?.category||'Portaloo')}" placeholder="Portaloo or Toilet Trailer"><label>Serial / identifier</label><input id="pe_serial" value="${esc(x?.serial||'')}"><label>Total stock quantity</label><input id="pe_qty" type="number" min="1" value="${Number(x?.totalQty)||1}"><label>Location</label><input id="pe_loc" value="${esc(x?.location||'Warehouse')}"><button onclick="${edit?`savePortalooEquipment('${x.id}')`:'addPortalooEquipment()'}">${edit?'Save changes':'Create item'}</button>`}
function newPortalooEquipment(){openModal(portalooEquipmentForm(null,false))}
async function addPortalooEquipment(){const name=v('pe_name');if(!name)return alert('Enter a Portaloo or trailer name');const photo=await photoFromInput('pe_photo');const qty=Math.max(1,Number(v('pe_qty'))||1);data.portalooEquipment.push({id:makeId('portalooeq'),name,asset:v('pe_asset')||makeId('WC'),category:v('pe_cat')||'Portaloo',serial:v('pe_serial'),location:v('pe_loc')||'Warehouse',photo,totalQty:qty,availableQty:qty,allocations:[],status:'Available',jobId:null});save();closeModal();renderCreate()}
function editPortalooEquipment(id){const x=data.portalooEquipment.find(i=>i.id===id);if(x)openModal(portalooEquipmentForm(x,true))}
async function savePortalooEquipment(id){const x=data.portalooEquipment.find(i=>i.id===id);if(!x)return;const photo=await photoFromInput('pe_photo');const used=stockUsed(x);x.name=v('pe_name')||x.name;x.asset=v('pe_asset')||x.asset;x.category=v('pe_cat')||x.category;x.serial=v('pe_serial');x.location=v('pe_loc')||x.location;x.totalQty=Math.max(used,Number(v('pe_qty'))||1);if(photo)x.photo=photo;save();closeModal();renderCreate()}
function deletePortalooEquipment(id){const x=data.portalooEquipment.find(i=>i.id===id);if(!x)return;if(stockUsed(x)>0)return alert('Remove this stock from its jobs before deleting it.');if(!confirm(`Delete ${x.name}? This cannot be undone.`))return;data.portalooEquipment=data.portalooEquipment.filter(i=>i.id!==id);save();renderCreate()}
function furnitureForm(x,edit=false){return `<h2>${edit?'Edit':'Add'} Furniture / Prop</h2><label>Photo</label><input class="photo-input" id="fp_photo" type="file" accept="image/*"><label>Name / item</label><input id="fp_name" value="${esc(x?.name||'')}" placeholder="Limewash chair, 6ft trestle table, bar, prop"><label>Asset ID / stock code</label><input id="fp_asset" value="${esc(x?.asset||'')}" placeholder="FUR-001"><label>Category</label><input id="fp_cat" value="${esc(x?.category||'Furniture')}" placeholder="Furniture, Prop, Flooring, Bar etc."><label>Serial / identifier</label><input id="fp_serial" value="${esc(x?.serial||'')}"><label>Total stock quantity</label><input id="fp_qty" type="number" min="1" value="${Number(x?.totalQty)||1}"><label>Location</label><input id="fp_loc" value="${esc(x?.location||'Warehouse')}"><button onclick="${edit?`saveFurnitureProp('${x.id}')`:'addFurnitureProp()'}">${edit?'Save changes':'Create item'}</button>`}
function newFurnitureProp(){openModal(furnitureForm(null,false))}
async function addFurnitureProp(){const name=v('fp_name');if(!name)return alert('Enter a furniture or prop name');const photo=await photoFromInput('fp_photo');const qty=Math.max(1,Number(v('fp_qty'))||1);data.furnitureProps.push({id:makeId('furn'),name,asset:v('fp_asset')||makeId('FUR'),category:v('fp_cat')||'Furniture',serial:v('fp_serial'),location:v('fp_loc')||'Warehouse',photo,totalQty:qty,availableQty:qty,allocations:[],status:'Available',jobId:null});save();closeModal();renderCreate()}
function editFurnitureProp(id){const x=data.furnitureProps.find(i=>i.id===id);if(x)openModal(furnitureForm(x,true))}
async function saveFurnitureProp(id){const x=data.furnitureProps.find(i=>i.id===id);if(!x)return;const photo=await photoFromInput('fp_photo');const used=stockUsed(x);x.name=v('fp_name')||x.name;x.asset=v('fp_asset')||x.asset;x.category=v('fp_cat')||x.category;x.serial=v('fp_serial');x.location=v('fp_loc')||x.location;x.totalQty=Math.max(used,Number(v('fp_qty'))||1);if(photo)x.photo=photo;save();closeModal();renderCreate()}
function deleteFurnitureProp(id){const x=data.furnitureProps.find(i=>i.id===id);if(!x)return;if(stockUsed(x)>0)return alert('Remove this stock from its jobs before deleting it.');if(!confirm(`Delete ${x.name}? This cannot be undone.`))return;data.furnitureProps=data.furnitureProps.filter(i=>i.id!==id);save();renderCreate()}

function manageItemRow(x){return `<div class="manage-row"><div class="manage-row-main"><div class="manage-row-title">${esc(x.name)}</div><div class="manage-row-meta">${esc(x.category||'')} • ${esc(x.status||'')}</div></div><div class="manage-actions"><button class="secondary" onclick="editItem('${x.id}')">Edit</button><button class="danger" onclick="deleteItem('${x.id}')">Delete</button></div></div>`}
function manageUserRow(u){return `<div class="manage-row"><div class="manage-row-main"><div class="manage-row-title">${esc(u.name)}</div></div><div class="manage-actions"><button class="secondary" onclick="editUser('${u.id}')">Edit</button><button class="danger" onclick="deleteUser('${u.id}')">Delete</button></div></div>`}
function manageVanRow(vn){return `<div class="manage-row">${photoHtml(vn.photo)}<div class="manage-row-main"><div class="manage-row-title">${esc(vn.name)}</div></div><div class="manage-actions"><button class="secondary" onclick="editVan('${vn.id}')">Edit</button><button class="danger" onclick="deleteVan('${vn.id}')">Delete</button></div></div>`}
async function renderManageAsync(){
 try{
  await ensureBuiltinUKHSVideos();
  const videos=await listHSVideos();
  const vb=document.getElementById('manageVideosList');
  if(vb)vb.innerHTML=videos.length?videos.map(v=>`<div class="manage-row"><div class="manage-row-main"><div class="manage-row-title">${v.builtIn?'🇬🇧 ':''}${esc(v.name)}</div><div class="manage-row-meta">${v.builtIn?'Built-in UK training':'Added by Backstage'}</div></div><div class="manage-actions">${v.builtIn?'':'<button class="secondary" onclick="editHSVideo(\''+v.id+'\')">Edit</button><button class="danger" onclick="deleteHSVideo(\''+v.id+'\')">Delete</button>'}</div></div>`).join(''):'<div class="empty">No training videos yet.</div>';
  const docs=await listHSDocuments();
  const db=document.getElementById('manageHSDocsList');
  if(db)db.innerHTML=docs.length?docs.map(d=>`<div class="manage-row"><div class="manage-row-main"><div class="manage-row-title">${esc(d.name)}</div><div class="manage-row-meta">${formatBytes(d.size)} • ${new Date(d.addedAt).toLocaleDateString()}</div></div><div class="manage-actions"><button class="secondary" onclick="editHSDocument('${d.id}')">Edit</button><button class="danger" onclick="deleteHSDocument('${d.id}')">Delete</button></div></div>`).join(''):'<div class="empty">No H&S documents yet.</div>';
 }catch(e){console.error(e)}
}

function renderEquipment(){
 const el=document.getElementById('equipment'),q=document.getElementById('eqSearch')?.value||'';
 const items=data.items.filter(x=>(x.name+' '+x.asset+' '+x.category+' '+x.status+' '+(x.qrCode||'')).toLowerCase().includes(q.toLowerCase()));
 el.innerHTML=`<div class="card"><div class="section-head"><h2>Equipment</h2><button onclick="newItem()">＋ Add</button></div><input id="eqSearch" placeholder="Search equipment, ID or category" value="${esc(q)}" oninput="renderEquipment()"></div>${items.length?items.map(itemCard).join(''):'<div class="card empty">No equipment yet.<br>Add your first speaker, amp rack, flight case, cable etc.</div>'}`;
}
function itemCard(x){return `<div class="card"><div class="row">${photoHtml(x.photo)}<div style="flex:1"><b>${esc(x.name)}</b>${x.qrCode?`<div class="muted" style="margin-top:4px">🔗 QR linked</div>`:''}<div class="muted" style="margin-top:5px">${esc(x.category)}</div></div><span class="badge ${x.status==='Out'?'out':''}"><span class="status-dot"></span>${esc(x.status)}</span></div>${x.job?`<div class="muted" style="margin-top:8px">🎪 ${esc(x.job)}</div>`:''}<div class="actions"><button onclick="viewItem('${x.id}')">View</button><button class="secondary" onclick="showQR('${x.id}')">QR</button>${x.status==='Out'?`<button class="green" onclick="returnItem('${x.id}')">Return</button>`:`<button class="secondary" onclick="checkout('${x.id}')">Add to job</button>`}</div></div>`}

function jobProgressBar(j){
 const n=Math.max(0,progressSteps.indexOf(j.progress||'Picked'));
 return '<div class="progress job-stage-progress">'+progressSteps.map((s,i)=>
   `<span class="step ${i===n?'active':i<n?'done':''}" onclick="setJobProgress('${j.id}','${s}')">${s}</span>`
 ).join('')+'</div>';
}

function renderJobs(){
 const el=document.getElementById('jobs');
 const head=`<div class="card"><div class="section-head"><h2>Jobs</h2><button onclick="newJob()">＋ Create job</button></div><div class="muted">Build manifests, assign crew and vans, and track the whole job.</div></div>`;
 if(!data.jobs.length){el.innerHTML=head+'<div class="card empty">No jobs yet.<br>Tap <b>Create job</b> to get started.</div>';return;}
 const active=data.jobs.filter(j=>j.status!=='Complete').slice().reverse();
 const completed=data.jobs.filter(j=>j.status==='Complete').slice().reverse();
 const card=j=>{
   const items=data.items.filter(i=>i.jobId===j.id),total=items.length;
   const isComplete=j.status==='Complete';
   const history=j.equipmentHistory||[];
   const used=[]; const seen=new Set();
   history.forEach(run=>(run.items||[]).forEach(i=>{const key=i.id||i.asset||i.name;if(!seen.has(key)){seen.add(key);used.push(i)}}));
   const historyHtml=used.length?`<div class="job-equipment-history"><div class="job-equipment-history-title">Equipment used on this job</div>${used.map(i=>`<div class="job-equipment-history-item"><b>${esc(i.name)}</b></div>`).join('')}</div>`:'';
   return `<div class="job-summary ${isComplete?'job-complete':''}"><div class="row">${photoHtml(j.photo)}<div style="flex:1"><div class="job-summary-title">${esc(j.name)}</div><div class="job-summary-sub">${esc(j.date||'')} • ${esc(j.status)} • ${isComplete?used.length+' item'+(used.length===1?'':'s')+' used':total+' item'+(total===1?'':'s')+' currently attached'}</div></div><span class="badge ${isComplete?'complete':''}">${esc(j.status)}</span></div><div class="job-assignment"><div><span class="small">CREW</span><br><b>👤 ${esc(jobCrewText(j))}</b></div><div><span class="small">VANS</span><br><b>🚐 ${esc(jobVanText(j))}</b></div></div>${j.what3words?`<div class="muted">📍 ${esc(j.what3words)}</div>`:''}${historyHtml}<div class="row" style="margin-top:12px"><b>Job progress</b><span class="badge">${esc(j.progress||'Picked')}</span></div>${jobProgressBar(j)}<div class="actions"><button onclick="viewJob('${j.id}')">Open Job</button>${isComplete?`<button class="secondary" onclick="reopenJob('${j.id}')">Reopen Job</button>`:`<button class="green" onclick="completeJob('${j.id}')">Complete Job</button>`}${canDeleteJobs()?`<button class="danger" onclick="deleteJob('${j.id}')">Delete Job</button>`:''}</div></div>`;
 };
 let html=head;
 if(active.length)html+=active.map(card).join('');
 if(completed.length)html+=`<div class="completed-heading"><h2>Completed Jobs</h2><div class="muted">Completed jobs are kept here for reference and can be reopened if needed.</div></div>`+completed.map(card).join('');
 el.innerHTML=html;
}

function setJobProgress(jobId,step){
 const j=data.jobs.find(x=>x.id===jobId);
 if(!j)return;
 j.progress=step;
 logActivity({itemName:j.name,action:'Job progress changed',job:j.name,progress:step,at:new Date().toISOString()});
 save();
 render();
}

let returnToProfileOnClose=false;
function openModal(body){document.getElementById('modalBody').innerHTML=body;document.getElementById('modal').classList.remove('hidden')}
function closeModal(){const back=returnToProfileOnClose;returnToProfileOnClose=false;document.getElementById('modal').classList.add('hidden');if(back&&currentUser())setTimeout(()=>openCrewProfile(),0)}
function editItem(id){const x=data.items.find(i=>i.id===id);if(!x)return;openModal(`<h2>Edit equipment</h2><label>Photo</label><input class="photo-input" id="f_photo" type="file" accept="image/*"><label>Name / model</label><input id="f_name" value="${esc(x.name)}"><label>Asset ID</label><input id="f_asset" value="${esc(x.asset||'')}"><label>Category</label><input id="f_cat" value="${esc(x.category||'')}"><label>Serial number</label><input id="f_serial" value="${esc(x.serial||'')}"><label>Location</label><input id="f_loc" value="${esc(x.location||'Warehouse')}"><label>Existing QR code</label><input id="f_qr" value="${esc(x.qrCode||'')}"><div class="qr-code-note">Store an existing QR/barcode value so scanning it can identify this equipment.</div><button onclick="saveItemEdit('${x.id}')">Save changes</button>`)}
async function saveItemEdit(id){const x=data.items.find(i=>i.id===id);if(!x)return;const name=v('f_name');if(!name)return alert('Enter equipment name');const photo=await photoFromInput('f_photo');x.name=name;x.asset=v('f_asset')||x.asset;x.category=v('f_cat')||'Equipment';x.serial=v('f_serial');x.location=v('f_loc')||x.location;x.qrCode=v('f_qr')||x.qrCode||'';if(photo)x.photo=photo;logActivity({itemId:x.id,itemName:x.name,action:'Edited',at:new Date().toISOString()});save();closeModal();renderCreate();renderEquipment()}
function deleteItem(id){const x=data.items.find(i=>i.id===id);if(!x)return;if(x.status==='Out'||x.jobId)return alert('Return this item from its job before deleting it.');if(!confirm(`Delete ${x.name}? This cannot be undone.`))return;data.items=data.items.filter(i=>i.id!==id);logActivity({itemName:x.name,action:'Deleted',at:new Date().toISOString()});save();renderCreate();renderEquipment()}
function openCrewLoginEditor(id){if(!requireDirector('edit crew members'))return;const u=data.users.find(x=>x.id===id);if(!u)return;showPage('crewLoginEdit');const el=document.getElementById('crewLoginEdit');if(!el)return;el.innerHTML=`<div class="card"><div class="section-head"><div><h2 style="margin:0">Edit Crew Member</h2><div class="muted">Crew details for ${esc(u.name)}</div></div><button class="secondary" onclick="showPage('create')">← Back</button></div><label>Crew member name</label><input id="edit_user_name" value="${esc(u.name)}"><label>Crew level</label><select id="edit_user_role"><option value="crew" ${normalizeRole(u.role)==='crew'?'selected':''}>Crew</option><option value="seniorCrew" ${normalizeRole(u.role)==='seniorCrew'?'selected':''}>Senior Crew</option><option value="director" ${normalizeRole(u.role)==='director'?'selected':''}>Director</option></select><label>Holiday Allowance (days)</label><input id="edit_user_holiday" type="number" min="0" step="1" value="${Math.max(0,Math.floor(Number(u.holidayAllowance)||0))}"><div class="actions"><button onclick="saveUserEdit('${u.id}')">Save changes</button><button class="danger" onclick="deleteCrewMember('${u.id}')">Delete crew member</button></div></div>`}
function editUser(id){openCrewLoginEditor(id)}
function saveUserEdit(id){if(!requireDirector('save crew member details'))return;const u=data.users.find(x=>x.id===id);if(!u)return;const name=v('edit_user_name');if(!name)return alert('Enter crew member name');const role=normalizeRole(v('edit_user_role'));if(normalizeRole(u.role)==='director'&&role!=='director'&&data.users.filter(x=>normalizeRole(x.role)==='director').length<=1)return alert('There must always be at least one Director.');u.name=name;u.role=role;u.holidayAllowance=Math.max(0,Math.floor(Number(v('edit_user_holiday')))||0);u.holidayAllowanceYear=new Date().getFullYear();delete u.pinHash;u.loginEnabled=false;logActivity({itemName:u.name,action:'Crew profile updated',at:new Date().toISOString()});save();showPage('create')}
function deleteCrewLogin(){return false}
function deleteCrewMember(id){
 if(!requireDirector('delete a crew member'))return;
 const u=data.users.find(x=>x.id===id);if(!u)return;
 if(id===currentUser()?.id)return alert('You cannot delete your own active crew record.');
 if(normalizeRole(u.role)==='director'&&data.users.filter(x=>normalizeRole(x.role)==='director').length<=1)return alert('There must always be at least one Director.');
 if(!confirm(`Delete ${u.name} from the crew list? Their historical timesheets remain in the records.`))return;
 data.users=data.users.filter(x=>x.id!==id);data.jobs.forEach(j=>{j.userIds=(j.userIds||[]).filter(x=>x!==id)});data.events.forEach(e=>{e.userIds=(e.userIds||[]).filter(x=>x!==id)});data.portalooJobs.forEach(j=>{j.userIds=(j.userIds||[]).filter(x=>x!==id);(j.services||[]).forEach(s=>s.crewIds=(s.crewIds||[]).filter(x=>x!==id))});logActivity({itemName:u.name,action:'Crew member deleted',at:new Date().toISOString()});save();showPage('create');
}
function crewLoginSettings(){return false}
function saveCrewLoginSettings(){return false}
function newCrewMember(){if(!requireDirector('add crew members'))return;returnToProfileOnClose=false;openModal(`<h2>Add crew member</h2><label>Crew member name</label><input id="new_user" placeholder="Crew member name"><label>Crew level</label><select id="new_user_role"><option value="crew">Crew</option><option value="seniorCrew">Senior Crew</option><option value="director">Director</option></select><button onclick="addUser()">＋ Add crew member</button>`)}
function newVanRecord(){openModal(`<h2>Add van</h2><label>Van photo</label><input class="photo-input" id="new_van_photo" type="file" accept="image/*"><label>Van name</label><input id="new_van" placeholder="Mercedes Sprinter / LWB Transit"><button onclick="addVan()">＋ Add van</button>`)}
function manageCrewVans(){openModal(`<h2>Crews & Vans</h2>
 <h3 style="margin:18px 0 8px">Crew members</h3>
 <input id="new_user" placeholder="Crew member name">
 <select id="new_user_role"><option value="crew">Crew</option><option value="seniorCrew">Senior Crew</option><option value="director">Director</option></select>
 
 <button onclick="addUser()">＋ Add crew member</button>
 <div style="margin-top:12px">${data.users.map(u=>`<div class="card"><div class="row"><span>${esc(u.name)}</span><button class="danger" onclick="deleteUser('${u.id}')">Delete</button></div></div>`).join('')||'<p class="muted">No crew members yet.</p>'}</div>
 <h3 style="margin:22px 0 8px">Vans</h3>
 <label>Van photo</label>
 <input class="photo-input" id="new_van_photo" type="file" accept="image/*">
 <label>Van name</label>
 <input id="new_van" placeholder="Mercedes Sprinter / LWB Transit">
 <button onclick="addVan()">＋ Add van</button>
 <div style="margin-top:12px">${data.vans.map(vn=>`<div class="card"><div class="row">${photoHtml(vn.photo)}<div style="flex:1"><b>${esc(vn.name)}</b></div><button class="danger" onclick="deleteVan('${vn.id}')">Delete</button></div></div>`).join('')||'<p class="muted">No vans yet.</p>'}</div>`)}
function addUser(){const name=v('new_user');if(!name)return alert('Enter crew member name');if(data.users.some(u=>u.name.toLowerCase()===name.toLowerCase()))return alert('A crew member with that name already exists.');const u={id:makeId('user'),name,role:normalizeRole(v('new_user_role')||'crew'),loginEnabled:false};data.users.push(u);logActivity({itemName:name,action:'Crew member added',at:new Date().toISOString()});save();closeModal();showPage('create')}
function deleteUser(uid){deleteCrewMember(uid)}
async function addVan(){const name=v('new_van');if(!name)return alert('Enter van name');const photo=await photoFromInput('new_van_photo');data.vans.push({id:makeId('van'),name,photo});save();closeModal();showPage('create')}
function deleteVan(vid){data.vans=data.vans.filter(x=>x.id!==vid);data.jobs.forEach(j=>{j.vanIds=(j.vanIds||[]).filter(id=>id!==vid)});save();renderCreate()}
function jobEquipmentHistoryHtml(j){
 const history=j.equipmentHistory||[];
 if(!history.length)return '';
 return `<div class="job-equipment-history"><div class="job-equipment-history-title">Equipment used on this job</div>${history.slice().reverse().map((run,idx)=>`<div style="margin-top:${idx?'10px':'0'}"><div class="small"><b>Completion ${history.length-idx}</b> • ${new Date(run.completedAt||Date.now()).toLocaleString()}</div>${(run.items||[]).map(i=>`<div class="job-equipment-history-item"><b>${esc(i.name)}</b> <span class="muted">${esc(i.category||'')}</span></div>`).join('')}</div>`).join('')}</div>`;
}
function viewJob(jobId){
 const j=data.jobs.find(x=>x.id===jobId),items=data.items.filter(x=>x.jobId===jobId);
 if(!j)return;
 const n=Math.max(0,progressSteps.indexOf(j.progress||'Picked'));
 const pct=Math.round((n/(progressSteps.length-1))*100);
 openModal(`<h2>${esc(j.name)}</h2>
 ${photoHtml(j.photo,'photo-hero')}<p class="muted">${esc(j.date||'')} • ${esc(j.status)} • ${items.length} item${items.length===1?'':'s'}</p>
 <div class="job-summary">
   <div class="row"><b>Job progress</b><span class="badge">${esc(j.progress||'Picked')}</span></div>
   <div class="job-assignment">
     <div><span class="small">CREW</span><br><b>👤 ${esc(jobCrewText(j))}</b></div>
     <div><span class="small">VAN</span><br><b>🚐 ${esc(jobVanText(j))}</b></div>
   </div>
   <div class="job-progress-track"><div class="job-progress-fill" style="width:${pct}%"></div></div>
   ${jobProgressBar(j)}
   <div class="muted" style="margin-top:8px">📍 ${esc(j.what3words||'No What3words location')}</div>
   ${j.what3words?`<button class="maps-btn" style="width:100%;margin-top:6px" onclick="openWhat3WordsForValue('${esc(j.what3words)}')">📍 Open in What3words</button>`:''}
   <button class="secondary" style="width:100%;margin-top:8px" onclick="editAVJob('${j.id}')">✏️ Edit job details</button>
   ${j.status==='Open'?`<button style="width:100%;font-size:15px;padding:13px;margin-top:8px" onclick="editJobAssignment('${j.id}')">👤 Assign Crew &nbsp; 🚐 Assign Van</button>`:''}
 </div>
 ${j.status==='Open'?`<button style="width:100%;font-size:16px;padding:14px;margin:12px 0" onclick="closeModal();addItemsToJob('${j.id}')">＋ Add equipment to this job</button>`:''}
 <h3>${j.status==='Complete'?'Equipment history':'Job equipment'}</h3>
 ${items.length?items.map(i=>`<div class="card">
   <div class="row"><div><b>${esc(i.name)}</b><div class="muted">${esc(i.asset)}</div></div><span class="badge">${esc(i.status)}</span></div>
   <div class="actions"><button class="secondary" onclick="removeFromJob('${i.id}')">Remove from job</button></div>
 </div>`).join(''):(j.status==='Open'?'<div class="card empty">No equipment has been added yet.<br>Use the button above to build the job.</div>':'<div class="card empty">All equipment has been returned to the warehouse. See the equipment history below.</div>')}
 ${jobEquipmentHistoryHtml(j)}
 <div class="job-docs">
   <div class="section-head"><h3 style="margin:0">Job documents</h3></div>
   ${j.status==='Open'?`<label class="secondary" style="display:block;text-align:center;padding:12px;border-radius:10px;font-weight:700;cursor:pointer">＋ Attach documents<input id="jobDocInput_${j.id}" type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.jpg,.jpeg,.png,.webp,application/pdf" style="display:none" onchange="uploadJobDocuments('${j.id}',this)"></label>`:''}
   <div id="jobDocumentsList" class="job-doc-list"><div class="muted">Loading documents…</div></div>
 </div>
 ${j.status==='Open'?`<button class="green" style="width:100%;font-size:15px;padding:13px;margin-top:8px" onclick="completeJob('${j.id}')">Complete job</button>`:`<button class="secondary" style="width:100%;font-size:15px;padding:13px;margin-top:8px" onclick="reopenJob('${j.id}')">Reopen job</button>`}${canDeleteJobs()?`<button class="danger" style="width:100%;font-size:15px;padding:13px;margin-top:8px" onclick="deleteJob('${j.id}')">Delete job</button>`:''}`);
 renderJobDocuments(j.id);
}

function editAVJob(id){const j=data.jobs.find(x=>x.id===id);if(!j)return;openModal(`<h2>Edit AV job</h2><label>Job name</label><input id="eav_name" value="${esc(j.name)}"><label>Date</label><input id="eav_date" type="date" value="${esc(j.date||'')}"><label>What3words location</label><input id="eav_w3w" value="${esc(j.what3words||'')}" placeholder="///filled.count.soap"><button class="maps-btn" onclick="openWhat3WordsFor('eav_w3w')">📍 Open in What3words</button><label>Job photo</label><input class="photo-input" id="eav_photo" type="file" accept="image/*"><button onclick="saveAVJobEdit('${id}')">Save changes</button>`);}
async function saveAVJobEdit(id){const j=data.jobs.find(x=>x.id===id);if(!j)return;const name=v('eav_name');if(!name)return alert('Enter a job name');const photo=await photoFromInput('eav_photo');j.name=name;j.date=v('eav_date');j.what3words=v('eav_w3w');if(photo)j.photo=photo;save();closeModal();viewJob(id);renderJobs();if(googleAccessToken)syncGoogleJob(j,'av').catch(e=>console.error(e));}
function editJobAssignment(jobId){
 const j=data.jobs.find(x=>x.id===jobId);
 if(!j)return;
 const users=j.userIds||[];
 const vans=j.vanIds||[];
 openModal(`<h2>Assign crew & vans</h2>
 <p><b>${esc(j.name)}</b></p>

 <label>Crew members</label><label class="multi-row"><input type="checkbox" style="width:22px;height:22px;margin:0" onchange="toggleAllCrew('edit-job-user',this.checked)"><span><b>Assign all crew</b></span></label>
 <div class="multi-list">
 ${crewUsers().length ? crewUsers().map(u=>`<label class="multi-row">
   <input class="edit-job-user" type="checkbox" value="${u.id}" ${users.includes(u.id)?'checked':''}>
   <span>${esc(u.name)}</span>
 </label>`).join('') : '<div class="muted">No crew members added yet.</div>'}
 </div>

 <label>Vans</label>
 <div class="multi-list">
 ${data.vans.length ? data.vans.map(vn=>`<label class="multi-row">
   <input class="edit-job-van" type="checkbox" value="${vn.id}" ${vans.includes(vn.id)?'checked':''}>
   <span>${esc(vn.name)}</span>
 </label>`).join('') : '<div class="muted">No vans added yet.</div>'}
 </div>

 <button onclick="saveJobAssignment('${j.id}')">Save assignment</button>`);
}

function saveJobAssignment(jobId){
 const j=data.jobs.find(x=>x.id===jobId);
 if(!j)return;
 j.userIds=[...document.querySelectorAll('.edit-job-user:checked')].map(x=>x.value);
 j.vanIds=[...document.querySelectorAll('.edit-job-van:checked')].map(x=>x.value);
 save();closeModal();render();
 if(googleAccessToken)syncGoogleJob(j,'av').catch(e=>console.error(e));
}
function addItemsToJob(jobId){
 const j=data.jobs.find(x=>x.id===jobId);
 if(!j||j.status!=='Open')return alert('This job is closed.');
 const available=data.items.filter(x=>x.status==='Available'&&!x.jobId);
 if(!available.length)return alert('No available equipment. Add equipment first, or return equipment from another job.');
 openModal(`<h2>Add equipment to ${esc(j.name)}</h2><p class="muted">Select one or more items. They will start at <b>Picked</b>.</p><input id="jobItemSearch" placeholder="Search equipment or asset ID" oninput="filterJobItems()"><label style="display:flex;align-items:center;gap:8px;margin:8px 0;font-size:13px"><input id="selectAllJobItems" type="checkbox" style="width:20px;height:20px;margin:0" onchange="toggleAllJobItems(this.checked)"> Select all visible</label><div id="jobItemList">${jobItemListHtml(available)}</div><button onclick="assignSelectedItems('${j.id}')">Add selected equipment</button>`);
}
function jobItemListHtml(items){
 if(!items.length)return '<p class="muted">No matching equipment.</p>';
 return items.map(x=>`<label style="display:flex;align-items:center;gap:10px;background:#f3f4f6;padding:11px;border-radius:10px;margin:6px 0;cursor:pointer"><input class="job-item-check" type="checkbox" value="${x.id}" style="width:20px;height:20px;margin:0"><span><b>${esc(x.name)}</b><br><span class="small">${esc(x.asset)} • ${esc(x.category)}</span></span></label>`).join('');
}
function filterJobItems(){
 const q=(document.getElementById('jobItemSearch')?.value||'').toLowerCase();
 const items=data.items.filter(x=>x.status==='Available'&&!x.jobId&&(x.name+' '+x.asset+' '+x.category).toLowerCase().includes(q));
 const el=document.getElementById('jobItemList');if(el)el.innerHTML=jobItemListHtml(items);
}
function toggleAllJobItems(checked){document.querySelectorAll('.job-item-check').forEach(x=>x.checked=checked)}
function assignSelectedItems(jobId){
 const j=data.jobs.find(x=>x.id===jobId);if(!j)return;
 const checks=[...document.querySelectorAll('.job-item-check:checked')];
 if(!checks.length)return alert('Select at least one item.');
 let count=0;
 checks.forEach(ch=>{
  const x=data.items.find(i=>i.id===ch.value);
  if(!x||x.status!=='Available'||x.jobId)return;
  x.status='Out';x.jobId=j.id;x.job=j.name;x.location=j.name;x.progress=null;x.userId='';x.vanId='';
  logActivity({itemId:x.id,itemName:x.name,action:'Added to job',job:j.name,progress:'Picked',at:new Date().toISOString()});count++;
 });
 save();closeModal();render();
}
function removeFromJob(itemId){
 const x=data.items.find(i=>i.id===itemId);if(!x||!x.jobId)return;
 const job=x.job;
 x.status='Available';x.location='Warehouse';x.jobId=null;x.job=null;x.progress=null;x.userId='';x.vanId='';
 logActivity({itemId:x.id,itemName:x.name,action:'Removed from job',job:job,at:new Date().toISOString()});
 save();closeModal();render();
}
function completeJob(jobId){
 const j=data.jobs.find(x=>x.id===jobId);if(!j)return;
 const attached=data.items.filter(x=>x.jobId===jobId);
 const n=attached.length;
 openModal(`<h2>Complete job?</h2><p>Are you sure you want to mark <b>${esc(j.name)}</b> as complete?</p>${n?`<p><b>${n}</b> piece${n===1?'':'s'} of equipment will be returned to the warehouse.</p><p class="muted">The equipment will remain recorded in the job's history so you can see exactly what was used.</p>`:'<p class="muted">There is no equipment currently attached to this job.</p>'}<div class="actions" style="margin-top:16px"><button class="secondary" onclick="closeModal()">Cancel</button><button class="green" onclick="confirmCompleteJob('${j.id}')">Yes, complete job</button></div>`);
}
function confirmCompleteJob(jobId){
 const j=data.jobs.find(x=>x.id===jobId);if(!j)return;
 const attached=data.items.filter(x=>x.jobId===jobId);
 if(!j.equipmentHistory)j.equipmentHistory=[];
 if(attached.length){
   j.equipmentHistory.push({completedAt:new Date().toISOString(),items:attached.map(x=>({id:x.id,name:x.name,asset:x.asset,category:x.category,serial:x.serial}))});
 }
 attached.forEach(x=>{
   x.status='Available';x.location='Warehouse';x.jobId=null;x.job=null;x.progress='Returned';x.userId='';x.vanId='';
   logActivity({itemId:x.id,itemName:x.name,action:'Returned on job completion',job:j.name,progress:'Returned',at:new Date().toISOString()});
 });
 j.status='Complete';j.progress='Returned';j.completedAt=new Date().toISOString();
 logActivity({itemName:j.name,action:'Job completed',job:j.name,at:new Date().toISOString()});
 save();closeModal();render();
 if(googleAccessToken)syncGoogleJob(j,'av').catch(e=>console.error(e));
}
function reopenJob(jobId){
 const j=data.jobs.find(x=>x.id===jobId);if(!j)return;
 j.status='Open';
 logActivity({itemName:j.name,action:'Job reopened',job:j.name,at:new Date().toISOString()});
 save();render();
 if(googleAccessToken)syncGoogleJob(j,'av').catch(e=>console.error(e));
}
// Backwards-compatible alias for older buttons/code.
function closeJob(jobId){completeJob(jobId)}
function deleteJob(jobId){
 if(!requireJobDelete())return;
 const j=data.jobs.find(x=>x.id===jobId);
 if(!j)return;
 const items=data.items.filter(i=>i.jobId===jobId);
 openModal(`<h2>Delete job?</h2>
   <p>Are you sure you want to delete <b>${esc(j.name)}</b>?</p>
   ${items.length?`<p class="muted"><b>${items.length}</b> piece${items.length===1?'':'s'} of equipment are still attached to this job. They will be returned to <b>Available / Warehouse</b>.</p>`:'<p class="muted">This job has no equipment attached.</p>'}
   <div class="actions" style="margin-top:16px">
    <button class="secondary" onclick="closeModal()">Cancel</button>
    <button class="danger" onclick="confirmDeleteJob('${j.id}')">Yes, delete job</button>
   </div>`);
}
function confirmDeleteJob(jobId){
 if(!requireJobDelete())return;
 const j=data.jobs.find(x=>x.id===jobId);
 if(!j)return;
 const attached=data.items.filter(i=>i.jobId===jobId);
 attached.forEach(x=>{
   x.status='Available';
   x.location='Warehouse';
   x.jobId=null;
   x.job=null;
   x.progress=null;
   x.userId='';
   x.vanId='';
 });
 logActivity({itemName:j.name,action:'Job deleted',job:j.name,at:new Date().toISOString()});
 data.jobs=data.jobs.filter(x=>x.id!==jobId);
 deleteAllJobDocuments(jobId);
 save();
 closeModal();
 showPage('jobs');
 if(googleAccessToken)deleteGoogleJob(j).catch(e=>console.error(e));
}



function eventCrewText(e){const a=(e.userIds||[]).map(userName).filter(x=>x!=='Unassigned');return a.length?a.join(', '):'Unassigned';}
function eventVanText(e){const a=(e.vanIds||[]).map(vanName).filter(x=>x!=='Unassigned');return a.length?a.join(', '):'Unassigned';}
function eventStatusClass(status){return String(status||'').toLowerCase().replace(/[^a-z]+/g,'-').replace(/^-|-$/g,'')||'not-started'}
function eventStatusBadge(status){const s=String(status||'Not Started');return `<span class="badge event-status-badge status-${eventStatusClass(s)}">${esc(s)}</span>`}
function eventStatusFillClass(status){return `event-progress-fill status-${eventStatusClass(status)}`}

function eventSectionLabel(k){return {marquee:'⛺ Marquee',portaloo:"🚻 Portaloo's & Toilet Trailers",power:'⚡ Power & Distro',furniture:'🪑 Furniture & Props'}[k]||k;}
function toggleClosedEventJobs(){data.settings.showClosedEventJobs=data.settings.showClosedEventJobs===false;save();renderEvents()}
function renderEvents(){const el=document.getElementById('events');if(!el)return;refreshAllEventStatuses();const jobs=(data.events||[]).slice().sort((a,b)=>String(b.date).localeCompare(String(a.date)));const active=jobs.filter(j=>j.status!=='Closed'),completed=jobs.filter(j=>j.status==='Closed');const card=j=>{const sections=Object.entries(j.sections||{}).filter(([k,v])=>k!=='av'&&v&&v.length).map(([k,v])=>`<span class="badge">${eventSectionLabel(k)}</span>`).join('');const past=j.date&&j.date<new Date().toISOString().slice(0,10);return `<div class="job-summary ${j.status==='Closed'?'job-complete':''}"><div class="row"><div style="flex:1"><div class="job-summary-title">${esc(j.name)}</div><div class="job-summary-sub">${esc(j.date||'')} • ${esc(j.status)}</div></div>${eventStatusBadge(j.status)}</div>${sections?`<div class="event-section-tags">${sections}</div>`:'<div class="muted">No service sections added yet</div>'}<div class="job-summary-status muted">${past?'📅 Event date passed':'📅 Event date '+(j.date||'not set')}</div><div class="job-assignment"><div><span class="small">CREW</span><br><b>🧔 ${esc(eventCrewText(j))}</b></div><div><span class="small">VANS</span><br><b>🚐 ${esc(eventVanText(j))}</b></div></div><div class="muted">📍 ${esc(j.what3words||'No What3words location')}</div>${eventCategoryKeys(j).length?`<div class="event-card-progress"><div class="small" style="font-weight:800;margin:8px 0 4px">Progress by section</div>${eventCategoryKeys(j).map(k=>`<div class="event-card-stage"><div class="row"><span>${eventCategoryLabel(k)}</span><b>${esc(eventCategoryStatus(j,k))}</b></div><div class="event-category-status-buttons">${['Not Started','Loading','Setup','Returned'].map(st=>`<button class="status-select-btn status-${eventStatusClass(st)} ${eventCategoryStatus(j,k)===st?'active':''}" onclick="setEventCategoryStatus('${j.id}','${k}','${st}')">${st}</button>`).join('')}</div></div>`).join('')}</div>`:''}${j.what3words?`<div class="actions"><button class="maps-btn" onclick="openWhat3WordsForValue('${esc(j.what3words)}')">📍 What3words</button><button class="secondary" onclick="openWhat3WordsAppForValue('${esc(j.what3words)}')">🔎 Find</button></div>`:''}<div class="actions"><button onclick="viewEventJob('${j.id}')">Open Build Sheet</button>${j.status==='Closed'?`<button class="secondary" onclick="reopenEventJob('${j.id}')">Reopen</button>`:`<button class="green" onclick="completeEventJob('${j.id}')">Mark returned / Complete job</button>`}</div></div>`};let html=`<div class="card"><div class="section-head"><div><h2>Event Jobs</h2><div class="muted">One job build sheet for the whole event.</div></div><button onclick="newEventJob()">＋ Create job</button></div></div>`;html+=active.length?active.map(card).join(''):'<div class="card empty">No active event jobs.</div>';if(completed.length)html+=`<div class="completed-heading"><div style="display:flex;align-items:center;justify-content:space-between;gap:10px"><h2 style="margin:0">Closed Jobs</h2><button class="secondary closed-toggle-btn" onclick="toggleClosedEventJobs()">${data.settings.showClosedEventJobs===false?'Show':'Hide'}</button></div><div class="muted">Closed jobs stay here for reference and can be reopened.</div></div>${data.settings.showClosedEventJobs!==false?completed.map(card).join(''):''}`;el.innerHTML=html;}
function eventSectionItems(e,k){return (e.sections&&e.sections[k])||[];}
function eventCategoryKeys(e){const keys=[];if((e.sections?.marquee||[]).length)keys.push('marquee');if((e.sections?.portaloo||[]).length)keys.push('portaloo');if((e.sections?.power||[]).length)keys.push('power');if((e.sections?.furniture||[]).length)keys.push('furniture');if(data.items.some(x=>x.jobId===e.avJobId))keys.push('av');return [...new Set(keys)];}
function eventCategoryLabel(k){return k==='av'?'🔊 AV Equipment':eventSectionLabel(k)}
function eventCategoryStatus(e,k){return e.categoryStatuses?.[k]||'Not Started'}
function inventoryForEventLine(line){if(!line?.inventoryId)return null;const type=line.inventoryType;const arr=type==='portaloo'?data.portalooEquipment:type==='furniture'?data.furnitureProps:type==='power'?data.powerEquipment:type==='marquee'?data.marqueeEquipment:null;return arr?.find(x=>x.id===line.inventoryId)||null}
function returnEventJobToStock(e){if(!e)return;if(!Array.isArray(e.equipmentHistory))e.equipmentHistory=[];const attached=data.items.filter(x=>x.jobId===e.avJobId);attached.forEach(x=>{if(!e.equipmentHistory.some(h=>h.id===x.id))e.equipmentHistory.push({id:x.id,name:x.name,asset:x.asset||'',photo:x.photo||''});x.status='Available';x.location='Warehouse';x.progress='Returned';x.jobId=null;x.job=null;x.userId='';x.vanId='';logActivity({itemId:x.id,itemName:x.name,action:'Returned from event job',job:e.name,progress:'Returned',at:new Date().toISOString()});});Object.keys(e.sections||{}).forEach(k=>(e.sections[k]||[]).forEach(line=>{const inv=inventoryForEventLine(line);if(inv&&stockUsedForJob(inv,e.id)>0)releaseStock(inv,e.id,Number(line.qty)||1);}));e.categoryStatuses=e.categoryStatuses||{};eventCategoryKeys(e).forEach(k=>e.categoryStatuses[k]='Returned');e.status='Closed';e.progress='Closed';e.completedAt=e.completedAt||new Date().toISOString();const j=data.jobs.find(x=>x.id===e.avJobId);if(j){j.status='Complete';j.progress='Returned';j.completedAt=e.completedAt;}}
function refreshEventOverallStatus(e){if(e.status==='Closed')return 'Closed';if(e.status==='Complete'&&!e.categoryStatuses){e.status='Complete';return 'Complete'}const keys=eventCategoryKeys(e);e.categoryStatuses=e.categoryStatuses||{};keys.forEach(k=>{if(!e.categoryStatuses[k])e.categoryStatuses[k]='Not Started'});Object.keys(e.categoryStatuses).forEach(k=>{if(!keys.includes(k))delete e.categoryStatuses[k]});const today=new Date().toISOString().slice(0,10);const past=!!e.date&&e.date<today;let overall='Not Started';if(keys.length){const vals=keys.map(k=>eventCategoryStatus(e,k));if(past){overall=vals.every(v=>v==='Returned')?'Closed':'Complete';}else if(vals.every(v=>v==='Setup'||v==='Returned'))overall='Setup';else if(vals.some(v=>v==='Loading'||v==='Setup'||v==='Returned'))overall='In Progress';else overall='Not Started';}else if(past)overall='Complete';if(overall==='Closed'){returnEventJobToStock(e);return 'Closed'}e.status=overall;e.progress=overall;return overall}
function setEventCategoryStatus(id,k,status){const e=data.events.find(x=>x.id===id);if(!e)return;const keys=eventCategoryKeys(e);if(!keys.includes(k))return;e.categoryStatuses=e.categoryStatuses||{};e.categoryStatuses[k]=status;const overall=refreshEventOverallStatus(e);logActivity({itemName:e.name,action:'Category status changed',job:e.name,progress:`${eventCategoryLabel(k).replace(/<[^>]+>/g,'')} → ${status}`,at:new Date().toISOString()});const j=data.jobs.find(x=>x.id===e.avJobId);if(j){j.progress=overall;j.status=overall==='Closed'?'Complete':overall==='Complete'?'Complete':'Open';}save();viewEventJob(id);renderEvents();if(googleAccessToken)syncGoogleEvent(e)}
function refreshAllEventStatuses(){let changed=false;(data.events||[]).forEach(e=>{const before=e.status;const beforeCats=JSON.stringify(e.categoryStatuses||{});refreshEventOverallStatus(e);if(before!==e.status||beforeCats!==JSON.stringify(e.categoryStatuses||{}))changed=true});if(changed){localStorage.setItem(KEY,JSON.stringify(data));scheduleCloudPush();}}

function newEventJob(){openModal(`<h2>New Event Job</h2><label>Event / job name</label><input id="e_name" placeholder="Smith Wedding"><label>Date</label><input id="e_date" type="date" value="${new Date().toISOString().slice(0,10)}"><label>What3words location</label><input id="e_w3w" placeholder="///filled.count.soap"><div style="display:flex;gap:8px"><button class="maps-btn" style="flex:1" type="button" onclick="openWhat3WordsFor('e_w3w')">📍 Open in What3words</button><button class="secondary" type="button" onclick="openWhat3WordsAppFor('e_w3w')">🔎 Find</button></div><h3>Customer</h3><label>Name / company</label><input id="e_customer" placeholder="Customer / company"><label>Phone</label><input id="e_phone"><label>Email</label><input id="e_email" type="email"><label>Job photo</label><input class="photo-input" id="e_photo" type="file" accept="image/*"><h3>Crew</h3><label class="multi-row"><input type="checkbox" style="width:22px;height:22px;margin:0" onchange="toggleAllCrew('new-event-user',this.checked)"><span><b>Assign all crew</b></span></label><div class="multi-list">${crewUsers().length?crewUsers().map(u=>`<label class="multi-row"><input class="new-event-user" type="checkbox" value="${u.id}"><span>${esc(u.name)}</span></label>`).join(''):'<div class="muted">No crew members added yet.</div>'}</div><h3>Vehicles</h3><div class="multi-list">${data.vans.length?data.vans.map(vn=>`<label class="multi-row"><input class="new-event-van" type="checkbox" value="${vn.id}"><span>${esc(vn.name)}</span></label>`).join(''):'<div class="muted">No vans added yet.</div>'}</div><label>General notes</label><textarea id="e_notes" rows="4" style="width:100%;padding:11px;border:1px solid #d1d5db;border-radius:9px;font:inherit"></textarea><button onclick="addEventJob()">Create Event Job</button>`);}
async function addEventJob(){const name=v('e_name');if(!name)return alert('Enter an event / job name');const photo=await photoFromInput('e_photo');const userIds=[...document.querySelectorAll('.new-event-user:checked')].map(x=>x.value),vanIds=[...document.querySelectorAll('.new-event-van:checked')].map(x=>x.value);const avId=makeId('job');const av={id:avId,name,date:v('e_date'),what3words:v('e_w3w'),status:'Open',progress:'Picked',userIds,vanIds,photo};data.jobs.push(av);const e=ensureEventShape({id:makeId('event'),name,date:v('e_date'),what3words:v('e_w3w'),status:'Not Started',progress:'Not Started',userIds,vanIds,photo,notes:v('e_notes'),customer:{name:v('e_customer'),company:'',phone:v('e_phone'),email:v('e_email')},avJobId:avId,sections:{marquee:[],portaloo:[],av:[],power:[],furniture:[]}});data.events.push(e);save();closeModal();showPage('events');if(googleAccessToken)syncGoogleEvent(e);}
function showEventHistoryPhoto(eventId,itemId){const x=data.items.find(i=>i.id===itemId);if(x)return viewItem(x.id);const e=data.events.find(x=>x.id===eventId);const h=(e?.equipmentHistory||[]).find(i=>i.id===itemId);if(!h)return;openModal(`<h2>${esc(h.name||'Equipment')}</h2><div class="empty">No current photo available for this completed item.</div><p class="muted">Returned equipment</p>`)}
function showEventLineItem(eventId,k,i){const e=data.events.find(x=>x.id===eventId);if(!e)return;const line=e.sections?.[k]?.[i];if(!line)return;let inv=null;if(line.inventoryId){const arr=stockInventoryForSection(k);inv=arr.find(x=>x.id===line.inventoryId)||null;}openModal(`<h2>${esc(line.name||eventSectionLabel(k))}</h2>${inv?.photo?photoHtml(inv.photo,'photo-hero'):'<div class="empty">No photo assigned to this item.</div>'}<p class="muted">${esc(eventSectionLabel(k).replace(/<[^>]+>/g,''))}</p>${line.notes?`<div class="portaloo-notes">${esc(line.notes)}</div>`:''}`)}
function viewEventJob(id){const e=data.events.find(x=>x.id===id);if(!e)return;refreshEventOverallStatus(e);const attached=data.items.filter(x=>x.jobId===e.avJobId);const section=(k)=>{const arr=eventSectionItems(e,k);return `<div class="card"><div class="section-head"><h3 style="margin:0">${eventSectionLabel(k)}</h3><button class="secondary" onclick="addBuildLine('${e.id}','${k}')">＋ Add</button></div>${arr.length?arr.map((x,i)=>`<div class="manage-row"><div class="manage-row-main event-item-click" onclick="showEventLineItem('${e.id}','${k}',${i})"><b>${Number(x.qty)||1} × ${esc(x.name)}</b>${x.notes?`<div class="manage-row-meta">${esc(x.notes)}</div>`:''}</div><div class="manage-actions"><button class="secondary" onclick="event.stopPropagation();editBuildLine('${e.id}','${k}',${i})">Edit</button><button class="danger" onclick="event.stopPropagation();deleteBuildLine('${e.id}','${k}',${i})">Remove</button></div></div>`).join(''):'<div class="empty">Nothing added yet.</div>'}</div>`};const pct=e.status==='Not Started'?0:e.status==='In Progress'?35:e.status==='Setup'?65:e.status==='Complete'?85:100;const categoryKeys=eventCategoryKeys(e);const categoryStatusHtml=categoryKeys.length?`<div class="card"><div class="section-head"><div><h3 style="margin:0">Category Status</h3><div class="muted">Set the status for each category that has equipment or build items.</div></div></div><div class="event-category-status">${categoryKeys.map(k=>{const st=eventCategoryStatus(e,k);return `<div class="event-category-status-card"><div class="event-category-status-head"><b>${eventCategoryLabel(k)}</b>${eventStatusBadge(st)}</div><div class="event-category-status-buttons">${['Not Started','Loading','Setup','Returned'].map(x=>`<button class="status-select-btn status-${eventStatusClass(x)} ${st===x?'active':''}" onclick="setEventCategoryStatus('${e.id}','${k}','${x}')">${x}</button>`).join('')}</div></div>`}).join('')}</div></div>`:'';openModal(`<h2>${esc(e.name)}</h2>${photoHtml(e.photo,'photo-hero')}<p class="muted">${esc(e.date||'')} • ${esc(e.status)}</p><div class="job-summary"><div class="row"><b>Overall status</b>${eventStatusBadge(e.status)}</div><div class="job-progress-track"><div class="job-progress-fill ${eventStatusFillClass(e.status)}" style="width:${pct}%"></div></div><div class="muted">Not Started → In Progress → Setup → Complete → Closed</div><div class="muted" style="margin-top:8px">📍 ${esc(e.what3words||'No What3words location')}</div>${e.what3words?`<div style="display:flex;gap:8px;margin-top:6px"><button class="maps-btn" style="flex:1" onclick="openWhat3WordsForValue('${esc(e.what3words)}')">📍 Open in What3words</button><button class="secondary" onclick="openWhat3WordsAppForValue('${esc(e.what3words)}')">🔎 Find</button></div>`:''}<div class="job-assignment"><div><span class="small">CREW</span><br><b>🧔 ${esc(eventCrewText(e))}</b></div><div><span class="small">VANS</span><br><b>🚐 ${esc(eventVanText(e))}</b></div></div><button class="secondary" style="width:100%;margin-top:8px" onclick="editEventJob('${e.id}')">✏️ Edit job details</button></div>${categoryStatusHtml}<h3>Build Sheet</h3>${section('marquee')}${section('portaloo')}<div class="card"><div class="section-head"><h3 style="margin:0">🔊 AV Equipment</h3><button class="secondary" onclick="checkoutToEvent('${e.id}')">＋ Add</button></div>${attached.length?attached.map(x=>`<div class="manage-row"><div class="manage-row-main event-item-click" onclick="viewItem('${x.id}')">${photoHtml(x.photo,'photo-thumb')}<div><b>${esc(x.name)}</b><div class="manage-row-meta">${esc(x.status)}</div></div></div><div class="manage-actions"><button class="secondary" onclick="viewItem('${x.id}')">View</button><button class="secondary" onclick="removeEventAV('${e.id}','${x.id}')">Remove</button></div></div>`).join(''):(e.equipmentHistory||[]).length?`<div class="muted">Completed equipment manifest</div>${e.equipmentHistory.map(x=>`<div class="manage-row event-item-click" onclick="showEventHistoryPhoto('${e.id}','${esc(x.id||'')}')"><div class="manage-row-main"><b>${esc(x.name)}</b><div class="manage-row-meta">Returned</div></div></div>`).join('')}`:'<div class="empty">No physical AV equipment attached.</div>'}</div>${section('power')}${section('furniture')} ${e.notes?`<div class="card"><h3>Notes</h3><div class="portaloo-notes">${esc(e.notes)}</div></div>`:''}<div class="actions">${e.status==='Closed'?`<button class="secondary" onclick="reopenEventJob('${e.id}')">Reopen Job</button>`:''}</div>`)}
function removeEventAV(eventId,itemId){const e=data.events.find(x=>x.id===eventId),x=data.items.find(i=>i.id===itemId);if(!e||!x)return;if(!confirm(`Remove ${x.name} from this job?`))return;x.status='Available';x.location='Warehouse';x.progress='Returned';x.jobId=null;x.job=null;x.userId='';x.vanId='';if(!data.items.some(i=>i.jobId===e.avJobId)){e.categoryStatuses=e.categoryStatuses||{};delete e.categoryStatuses.av;}refreshEventOverallStatus(e);save();viewEventJob(eventId);renderEvents();renderEquipment();if(googleAccessToken)syncGoogleEvent(e)}
function checkoutToEvent(eventId){const e=data.events.find(x=>x.id===eventId);if(!e)return;const open=data.items.filter(x=>x.status==='Available');if(!open.length)return alert('No available equipment.');openModal(`<h2>Add AV equipment</h2><p><b>${esc(e.name)}</b></p><label>Equipment</label><select id="eventItemSelect">${open.map(x=>`<option value="${x.id}">${esc(x.name)} • ${esc(x.asset||'')}</option>`).join('')}</select><button onclick="doCheckoutToEvent('${eventId}')">Add to job</button>`);}
function doCheckoutToEvent(eventId){const e=data.events.find(x=>x.id===eventId),x=data.items.find(i=>i.id===v('eventItemSelect'));if(!e||!x)return;const j=data.jobs.find(j=>j.id===e.avJobId);if(!j)return;x.status='Out';x.jobId=j.id;x.job=j.name;x.location=j.name;x.progress=null;e.categoryStatuses=e.categoryStatuses||{};e.categoryStatuses.av=e.categoryStatuses.av||'Not Started';refreshEventOverallStatus(e);e.equipmentHistory.push({id:x.id,name:x.name,asset:x.asset||''});logActivity({itemId:x.id,itemName:x.name,action:'Added to event job',job:e.name,at:new Date().toISOString()});save();closeModal();viewEventJob(eventId);render();if(googleAccessToken)syncGoogleEvent(e);}
function stockInventoryForSection(k){return k==='portaloo'?data.portalooEquipment:k==='furniture'?data.furnitureProps:k==='power'?data.powerEquipment:data.marqueeEquipment}
function stockLabelForSection(k){return k==='portaloo'?"Portaloo / toilet trailer":k==='furniture'?'furniture / prop':k==='power'?'power / distro':'marquee / structure'}
function inventoryItemForm(k,x=null,edit=false){const prefix=k==='power'?'pw':k==='marquee'?'mq':'';return `<h2>${edit?'Edit':'Add'} ${eventSectionLabel(k).replace(/<[^>]+>/g,'')}</h2><label>Photo</label><input class="photo-input" id="${prefix}_photo" type="file" accept="image/*"><label>Name / item</label><input id="${prefix}_name" value="${esc(x?.name||'')}" placeholder="${k==='power'?'32A distro, cable ramp, generator lead':'40ft x 20ft frame tent, bay, pole set'}"><label>Asset ID / stock code</label><input id="${prefix}_asset" value="${esc(x?.asset||'')}" placeholder="${k==='power'?'PWR-001':'MAR-001'}"><label>Category</label><input id="${prefix}_cat" value="${esc(x?.category|| (k==='power'?'Power & Distro':'Marquee'))}"><label>Serial / identifier</label><input id="${prefix}_serial" value="${esc(x?.serial||'')}"><label>Total stock quantity</label><input id="${prefix}_qty" type="number" min="1" value="${Number(x?.totalQty)||1}"><label>Location</label><input id="${prefix}_loc" value="${esc(x?.location||'Warehouse')}"><button onclick="${edit?`saveSectionInventory('${k}','${x.id}')`:`addSectionInventory('${k}')`}">${edit?'Save changes':'Create item'}</button>`}
function newSectionInventory(k){openModal(inventoryItemForm(k,null,false))}
async function addSectionInventory(k){const p=k==='power'?'pw':'mq',arr=stockInventoryForSection(k),name=v(p+'_name');if(!name)return alert('Enter a stock item name');const photo=await photoFromInput(p+'_photo');const qty=Math.max(1,Number(v(p+'_qty'))||1);arr.push({id:makeId(k+'eq'),name,asset:v(p+'_asset')||makeId(k==='power'?'PWR':'MAR'),category:v(p+'_cat')|| (k==='power'?'Power & Distro':'Marquee'),serial:v(p+'_serial'),location:v(p+'_loc')||'Warehouse',photo,totalQty:qty,availableQty:qty,allocations:[],status:'Available',jobId:null});save();closeModal();renderCreate()}
function editSectionInventory(k,id){const x=stockInventoryForSection(k).find(i=>i.id===id);if(x)openModal(inventoryItemForm(k,x,true))}
async function saveSectionInventory(k,id){const p=k==='power'?'pw':'mq',x=stockInventoryForSection(k).find(i=>i.id===id);if(!x)return;const photo=await photoFromInput(p+'_photo');const used=stockUsed(x);x.name=v(p+'_name')||x.name;x.asset=v(p+'_asset')||x.asset;x.category=v(p+'_cat')||x.category;x.serial=v(p+'_serial');x.location=v(p+'_loc')||x.location;x.totalQty=Math.max(used,Number(v(p+'_qty'))||1);if(photo)x.photo=photo;save();closeModal();renderCreate()}
function deleteSectionInventory(k,id){const arr=stockInventoryForSection(k),x=arr.find(i=>i.id===id);if(!x)return;if(stockUsed(x)>0)return alert('Remove this stock from its jobs before deleting it.');if(!confirm(`Delete ${x.name}? This cannot be undone.`))return;const idx=arr.indexOf(x);arr.splice(idx,1);save();renderCreate()}
function manageSectionInventoryRow(k,x){return `<div class="manage-row">${photoHtml(x.photo)}<div class="manage-row-main"><div class="manage-row-title">${k==='power'?'⚡':'⛺'} ${esc(x.name)}</div><div class="manage-row-meta">${esc(x.category||'')} • ${stockAvailable(x)}/${Number(x.totalQty)||1} available</div></div><div class="manage-actions"><button class="secondary" onclick="editSectionInventory('${k}','${x.id}')">Edit</button><button class="danger" onclick="deleteSectionInventory('${k}','${x.id}')">Delete</button></div></div>`}

function addBuildLine(eventId,k){const e=data.events.find(x=>x.id===eventId);if(!e)return;if(['portaloo','furniture','power','marquee'].includes(k)){const inv=stockInventoryForSection(k);const available=inv.filter(x=>stockAvailable(x)>0);if(!available.length)return alert(`No ${stockLabelForSection(k)} stock is currently available.`);openModal(`<h2>Add ${eventSectionLabel(k)}</h2><label>Item</label><select id="bl_inventory">${available.map(x=>`<option value="${x.id}">${esc(x.name)} • ${esc(x.asset||'')} • ${stockAvailable(x)} available</option>`).join('')}</select><label>Quantity</label><input id="bl_qty" type="number" min="1" max="${stockAvailable(available[0])}" value="1" onchange="updateBuildQtyMax(this,'bl_inventory')"><label>Notes / specification</label><input id="bl_notes"><button onclick="saveBuildInventory('${eventId}','${k}')">＋ Add to job</button>`);return}openModal(`<h2>Add ${eventSectionLabel(k)}</h2><label>Item / description</label><input id="bl_name" placeholder="${k==='marquee'?'40ft x 20ft frame tent':'Cable / distro / power requirement'}"><label>Quantity</label><input id="bl_qty" type="number" min="1" value="1"><label>Notes / specification</label><input id="bl_notes"><button onclick="saveBuildLine('${eventId}','${k}',-1)">＋ Add to build sheet</button>`)}
function updateBuildQtyMax(input,selectId){const id=document.getElementById(selectId)?.value;const inv=[...data.portalooEquipment,...data.furnitureProps].find(i=>i.id===id);if(inv){input.max=stockAvailable(inv);if(Number(input.value)>input.max)input.value=input.max;}}
function saveBuildInventory(eventId,k){const e=data.events.find(x=>x.id===eventId);if(!e)return;const inv=stockInventoryForSection(k);const x=inv.find(i=>i.id===v('bl_inventory'));const qty=Math.max(1,Number(v('bl_qty'))||1);if(!x||stockAvailable(x)<qty)return alert(`Only ${x?stockAvailable(x):0} available.`);allocateStock(x,e.id,qty);e.sections[k].push({name:x.name,qty,notes:v('bl_notes'),inventoryType:k,inventoryId:x.id,asset:x.asset||''});e.categoryStatuses=e.categoryStatuses||{};e.categoryStatuses[k]=e.categoryStatuses[k]||'Not Started';refreshEventOverallStatus(e);save();closeModal();viewEventJob(eventId);renderCreate();if(googleAccessToken)syncGoogleEvent(e)}
function editBuildLine(eventId,k,i){const x=data.events.find(e=>e.id===eventId)?.sections?.[k]?.[i];if(!x)return;openModal(`<h2>Edit ${eventSectionLabel(k)}</h2><label>Item / description</label><input id="bl_name" value="${esc(x.name)}" ${x.inventoryId?'disabled':''}><label>Quantity</label><input id="bl_qty" type="number" min="1" value="${Number(x.qty)||1}"><label>Notes / specification</label><input id="bl_notes" value="${esc(x.notes||'')}"><button onclick="saveBuildLine('${eventId}','${k}',${i})">Save changes</button>`)}
function saveBuildLine(eventId,k,i){const e=data.events.find(x=>x.id===eventId);if(!e)return;const old=e.sections[k]?.[i];if(old?.inventoryId){const inv=(old.inventoryType==='portaloo'?data.portalooEquipment:data.furnitureProps).find(x=>x.id===old.inventoryId);const oldQty=Number(old.qty)||1;const newQty=Math.max(1,Number(v('bl_qty'))||1);if(inv){if(newQty>oldQty&&!allocateStock(inv,e.id,newQty-oldQty))return alert(`Only ${stockAvailable(inv)} additional units are available.`);if(newQty<oldQty)releaseStock(inv,e.id,oldQty-newQty);}old.qty=newQty;old.notes=v('bl_notes');}else{const name=v('bl_name');if(!name)return alert('Enter an item or description');e.sections[k][i]={...(old||{}),name,qty:Math.max(1,Number(v('bl_qty'))||1),notes:v('bl_notes')};}e.categoryStatuses=e.categoryStatuses||{};e.categoryStatuses[k]=e.categoryStatuses[k]||'Not Started';refreshEventOverallStatus(e);save();closeModal();viewEventJob(eventId);if(googleAccessToken)syncGoogleEvent(e)}
function deleteBuildLine(eventId,k,i){const e=data.events.find(x=>x.id===eventId);if(!e)return;if(!confirm('Remove this build-sheet item from the job?'))return;const line=e.sections[k][i];if(line?.inventoryId){const inv=(line.inventoryType==='portaloo'?data.portalooEquipment:data.furnitureProps).find(x=>x.id===line.inventoryId);if(inv)releaseStock(inv,e.id,Number(line.qty)||1);}e.sections[k].splice(i,1);if(!e.sections[k].length){e.categoryStatuses=e.categoryStatuses||{};delete e.categoryStatuses[k];}refreshEventOverallStatus(e);save();viewEventJob(eventId);renderCreate();if(googleAccessToken)syncGoogleEvent(e)}
function editEventJob(id){const e=data.events.find(x=>x.id===id);if(!e)return;openModal(`<h2>Edit Event Job</h2><label>Event / job name</label><input id="ee_name" value="${esc(e.name)}"><label>Date</label><input id="ee_date" type="date" value="${esc(e.date||'')}"><label>What3words location</label><input id="ee_w3w" value="${esc(e.what3words||'')}" placeholder="///filled.count.soap"><div style="display:flex;gap:8px"><button class="maps-btn" style="flex:1" onclick="openWhat3WordsFor('ee_w3w')">📍 Open in What3words</button><button class="secondary" type="button" onclick="openWhat3WordsAppFor('ee_w3w')">🔎 Find</button></div><label>Customer / company</label><input id="ee_customer" value="${esc(e.customer?.name||e.customer?.company||'')}"><label>Phone</label><input id="ee_phone" value="${esc(e.customer?.phone||'')}"><label>Email</label><input id="ee_email" value="${esc(e.customer?.email||'')}"><label>Job photo</label><input class="photo-input" id="ee_photo" type="file" accept="image/*"><label>General notes</label><textarea id="ee_notes" rows="4" style="width:100%;padding:11px;border:1px solid #d1d5db;border-radius:9px;font:inherit">${esc(e.notes||'')}</textarea><h3>Crew</h3><label class="multi-row"><input type="checkbox" style="width:22px;height:22px;margin:0" onchange="toggleAllCrew('edit-event-user',this.checked)"><span><b>Assign all crew</b></span></label><div class="multi-list">${crewUsers().map(u=>`<label class="multi-row"><input class="edit-event-user" type="checkbox" value="${u.id}" ${(e.userIds||[]).includes(u.id)?'checked':''}><span>${esc(u.name)}</span></label>`).join('')}</div><h3>Vehicles</h3><div class="multi-list">${data.vans.map(vn=>`<label class="multi-row"><input class="edit-event-van" type="checkbox" value="${vn.id}" ${(e.vanIds||[]).includes(vn.id)?'checked':''}><span>${esc(vn.name)}</span></label>`).join('')}</div><button onclick="saveEventEdit('${id}')">Save changes</button><div style="height:18px"></div>${canDeleteJobs()?`<button class="danger" style="width:100%" onclick="deleteEventJob('${id}')">Delete job</button>`:''}`);}
async function saveEventEdit(id){const e=data.events.find(x=>x.id===id);if(!e)return;const name=v('ee_name');if(!name)return alert('Enter a job name');const photo=await photoFromInput('ee_photo');e.name=name;e.date=v('ee_date');e.what3words=v('ee_w3w');e.notes=v('ee_notes');e.customer={name:v('ee_customer'),company:'',phone:v('ee_phone'),email:v('ee_email')};e.userIds=[...document.querySelectorAll('.edit-event-user:checked')].map(x=>x.value);e.vanIds=[...document.querySelectorAll('.edit-event-van:checked')].map(x=>x.value);if(photo)e.photo=photo;const j=data.jobs.find(x=>x.id===e.avJobId);if(j){j.name=e.name;j.date=e.date;j.what3words=e.what3words;j.userIds=e.userIds;j.vanIds=e.vanIds;j.photo=e.photo;}save();closeModal();viewEventJob(id);renderEvents();if(googleAccessToken)syncGoogleEvent(e);}
function setEventProgress(id,step){const e=data.events.find(x=>x.id===id);if(!e)return;const k=eventCategoryKeys(e)[0];if(k)return setEventCategoryStatus(id,k,step);}

function completeEventJob(id){const e=data.events.find(x=>x.id===id);if(!e)return;if(!confirm(`Close ${e.name}? All attached equipment and stock will be returned to stock. The equipment names will remain on the job sheet for the job history.`))return;returnEventJobToStock(e);save();viewEventJob(id);renderEvents();renderEquipment();renderCreate();if(googleAccessToken)syncGoogleEvent(e);}
function reopenEventJob(id){const e=data.events.find(x=>x.id===id);if(!e)return;const invLines=Object.values(e.sections||{}).flat().filter(x=>x.inventoryId);for(const line of invLines){const inv=inventoryForEventLine(line);if(!inv)continue;const q=Number(line.qty)||1;if(stockAvailable(inv)<q)return alert(`Not enough ${inv.name} stock is available to reopen this event.`);}const history=e.equipmentHistory||[];for(const h of history){const item=data.items.find(x=>x.id===h.id);if(!item)continue;if(item.jobId&&item.jobId!==e.avJobId)return alert(`${item.name} is currently assigned to another job and cannot be reopened.`);}for(const line of invLines){const inv=inventoryForEventLine(line);if(inv)allocateStock(inv,e.id,Number(line.qty)||1);}for(const h of history){const item=data.items.find(x=>x.id===h.id);if(!item)continue;item.status='Out';item.jobId=e.avJobId;item.job=e.name;item.progress='Picked';item.location='On Job';}e.categoryStatuses=e.categoryStatuses||{};Object.keys(e.categoryStatuses).forEach(k=>e.categoryStatuses[k]='Not Started');e.status='Not Started';e.progress='Not Started';e.completedAt=null;const j=data.jobs.find(x=>x.id===e.avJobId);if(j){j.status='Open';j.progress='Not Started';j.completedAt=null;}save();viewEventJob(id);renderEvents();renderCreate();renderEquipment();if(googleAccessToken)syncGoogleEvent(e);}
function deleteEventJob(id){if(!requireJobDelete())return;const e=data.events.find(x=>x.id===id);if(!e)return;const attached=data.items.filter(x=>x.jobId===e.avJobId);const otherAttached=[...(e.sections.portaloo||[]),...(e.sections.furniture||[])].filter(line=>{const arr=line.inventoryType==='portaloo'?data.portalooEquipment:data.furnitureProps;const inv=line.inventoryId&&arr.find(x=>x.id===line.inventoryId);return inv&&stockUsedForJob(inv,e.id)>0});openModal(`<h2>Delete Event Job?</h2><p>Delete <b>${esc(e.name)}</b>?</p>${attached.length?`<p class="muted">${attached.length} AV item(s) are still attached. Return them before deleting.</p>`:''}${otherAttached.length?`<p class="muted">${otherAttached.length} Portaloo/furniture item(s) are still attached. Remove them from the build sheet before deleting.</p>`:''}<div class="actions"><button class="secondary" onclick="closeModal()">Cancel</button>${attached.length||otherAttached.length?'':`<button class="danger" onclick="confirmDeleteEventJob('${id}')">Yes, delete job</button>`}</div>`);}
function confirmDeleteEventJob(id){if(!requireJobDelete())return;const e=data.events.find(x=>x.id===id);if(!e)return;const j=data.jobs.find(x=>x.id===e.avJobId);if(j)data.jobs=data.jobs.filter(x=>x.id!==j.id);data.events=data.events.filter(x=>x.id!==id);save();closeModal();showPage('events');if(googleAccessToken)deleteGoogleEvent(e);}

function marqueeCrewText(j){const a=(j.userIds||[]).map(userName).filter(x=>x!=='Unassigned');return a.length?a.join(', '):'Unassigned';}
function marqueeVanText(j){const a=(j.vanIds||[]).map(vanName).filter(x=>x!=='Unassigned');return a.length?a.join(', '):'Unassigned';}
function marqueeProgressBar(j){const steps=['Picked','Loaded','Delivered','Setup','On Job','Returned'];const n=Math.max(0,steps.indexOf(j.progress||'Picked'));return '<div class="progress job-stage-progress">'+steps.map((s,i)=>`<span class="step ${i===n?'active':i<n?'done':''}" onclick="setMarqueeProgress('${j.id}','${s}')">${s}</span>`).join('')+'</div>';}
function renderMarquee(){const el=document.getElementById('marquee');if(!el)return;const jobs=data.marqueeJobs||[];const head=`<div class="card"><div class="section-head"><h2>Marquee Jobs</h2><button onclick="newMarqueeJob()">＋ Create job</button></div><div class="muted">Plan marquee builds, assign crew and vans, track progress and keep site locations with What3words.</div></div>`;if(!jobs.length){el.innerHTML=head+'<div class="card empty">No Marquee jobs yet.<br>Tap <b>Create job</b> to get started.</div>';return;}const active=jobs.filter(j=>j.status!=='Complete').slice().reverse(),completed=jobs.filter(j=>j.status==='Complete').slice().reverse();const card=j=>`<div class="job-summary ${j.status==='Complete'?'job-complete':''}"><div class="row"><div style="flex:1"><div class="job-summary-title">${esc(j.name)}</div><div class="job-summary-sub">${esc(j.date||'')} • ${esc(j.status)}${j.size?' • '+esc(j.size):''}</div></div><span class="badge ${j.status==='Complete'?'complete':''}">${esc(j.status)}</span></div><div class="job-assignment"><div><span class="small">CREW</span><br><b>👤 ${esc(marqueeCrewText(j))}</b></div><div><span class="small">VANS</span><br><b>🚐 ${esc(marqueeVanText(j))}</b></div></div><div class="muted">📍 ${esc(j.what3words||'No What3words location')}</div><div class="actions"><button onclick="viewMarqueeJob('${j.id}')">Open Job</button>${j.status==='Complete'?`<button class="secondary" onclick="reopenMarqueeJob('${j.id}')">Reopen Job</button>`:`<button class="green" onclick="completeMarqueeJob('${j.id}')">Complete Job</button>`}${canDeleteJobs()?`<button class="danger" onclick="deleteMarqueeJob('${j.id}')">Delete Job</button>`:''}</div></div>`;let html=head;if(active.length)html+=active.map(card).join('');if(completed.length)html+=`<div class="completed-heading"><h2>Completed Marquee Jobs</h2><div class="muted">Completed jobs are kept here for reference and can be reopened.</div></div>`+completed.map(card).join('');el.innerHTML=html;}
function newMarqueeJob(){openModal(`<h2>New Marquee job</h2><label>Job / event name</label><input id="m_name" placeholder="Summer Festival"><label>What3words location</label><input id="m_w3w" placeholder="///filled.count.soap"><button class="maps-btn" type="button" onclick="openWhat3WordsFor('m_w3w')">📍 Open in What3words</button><label>Date</label><input id="m_date" type="date" value="${new Date().toISOString().slice(0,10)}"><label>Marquee / structure</label><input id="m_size" placeholder="40ft x 20ft frame tent"><label>Job photo</label><input class="photo-input" id="m_photo" type="file" accept="image/*"><h3>Crew members</h3><label class="multi-row"><input type="checkbox" style="width:22px;height:22px;margin:0" onchange="toggleAllCrew('new-marquee-user',this.checked)"><span><b>Assign all crew</b></span></label><div class="multi-list">${crewUsers().length?crewUsers().map(u=>`<label class="multi-row"><input class="new-marquee-user" type="checkbox" value="${u.id}"><span>${esc(u.name)}</span></label>`).join(''):'<div class="muted">No crew members added yet.</div>'}</div><h3>Vans</h3><div class="multi-list">${data.vans.length?data.vans.map(vn=>`<label class="multi-row"><input class="new-marquee-van" type="checkbox" value="${vn.id}"><span>${esc(vn.name)}</span></label>`).join(''):'<div class="muted">No vans added yet.</div>'}</div><label>General notes</label><textarea id="m_notes" rows="4" style="width:100%;padding:11px;border:1px solid #d1d5db;border-radius:9px;font:inherit"></textarea><button onclick="addMarqueeJob()">Create Marquee job</button>`);}
async function addMarqueeJob(){const name=v('m_name');if(!name)return alert('Enter a job / event name');const photo=await photoFromInput('m_photo');const j={id:makeId('marquee'),name,date:v('m_date'),what3words:v('m_w3w'),size:v('m_size'),notes:v('m_notes'),photo,status:'Open',progress:'Picked',userIds:[...document.querySelectorAll('.new-marquee-user:checked')].map(x=>x.value),vanIds:[...document.querySelectorAll('.new-marquee-van:checked')].map(x=>x.value)};data.marqueeJobs.push(j);save();closeModal();showPage('marquee');if(googleAccessToken)syncGoogleJob(j,'marquee').catch(e=>console.error(e));}
function viewMarqueeJob(id){const j=data.marqueeJobs.find(x=>x.id===id);if(!j)return;const steps=['Picked','Loaded','Delivered','Setup','On Job','Returned'];const n=Math.max(0,steps.indexOf(j.progress||'Picked'));const pct=Math.round((n/(steps.length-1))*100);openModal(`<h2>${esc(j.name)}</h2>${photoHtml(j.photo,'photo-hero')}<p class="muted">${esc(j.date||'')} • ${esc(j.status)}</p><div class="job-summary"><div class="row"><b>Job progress</b><span class="badge">${esc(j.progress||'Picked')}</span></div><div class="job-assignment"><div><span class="small">CREW</span><br><b>👤 ${esc(marqueeCrewText(j))}</b></div><div><span class="small">VANS</span><br><b>🚐 ${esc(marqueeVanText(j))}</b></div></div><div class="job-progress-track"><div class="job-progress-fill" style="width:${pct}%"></div></div>${marqueeProgressBar(j)}<div class="muted" style="margin-top:8px">📍 ${esc(j.what3words||'No What3words location')}</div>${j.what3words?`<button class="maps-btn" style="width:100%;margin-top:6px" onclick="openWhat3WordsForValue('${esc(j.what3words)}')">📍 Open in What3words</button>`:''}<button class="secondary" style="width:100%;margin-top:8px" onclick="editMarqueeJob('${j.id}')">✏️ Edit job details</button></div>${j.notes?`<h3>Notes</h3><div class="portaloo-notes">${esc(j.notes)}</div>`:''}${j.status==='Open'?`<button class="green" style="width:100%;font-size:15px;padding:13px;margin-top:8px" onclick="completeMarqueeJob('${j.id}')">Complete job</button>`:`<button class="secondary" style="width:100%;font-size:15px;padding:13px;margin-top:8px" onclick="reopenMarqueeJob('${j.id}')">Reopen job</button>`}${canDeleteJobs()?`<button class="danger" style="width:100%;font-size:15px;padding:13px;margin-top:8px" onclick="deleteMarqueeJob('${j.id}')">Delete job</button>`:''}`);}
function setMarqueeProgress(id,step){const j=data.marqueeJobs.find(x=>x.id===id);if(!j)return;j.progress=step;save();viewMarqueeJob(id);renderMarquee();if(googleAccessToken)syncGoogleJob(j,'marquee').catch(e=>console.error(e));}
function editMarqueeJob(id){const j=data.marqueeJobs.find(x=>x.id===id);if(!j)return;openModal(`<h2>Edit Marquee job</h2><label>Job / event name</label><input id="em_name" value="${esc(j.name)}"><label>Date</label><input id="em_date" type="date" value="${esc(j.date||'')}"><label>What3words location</label><input id="em_w3w" value="${esc(j.what3words||'')}" placeholder="///filled.count.soap"><button class="maps-btn" onclick="openWhat3WordsFor('em_w3w')">📍 Open in What3words</button><label>Marquee / structure</label><input id="em_size" value="${esc(j.size||'')}"><label>Job photo</label><input class="photo-input" id="em_photo" type="file" accept="image/*"><label>General notes</label><textarea id="em_notes" rows="4" style="width:100%;padding:11px;border:1px solid #d1d5db;border-radius:9px;font:inherit">${esc(j.notes||'')}</textarea><button onclick="saveMarqueeEdit('${id}')">Save changes</button>`);}
async function saveMarqueeEdit(id){const j=data.marqueeJobs.find(x=>x.id===id);if(!j)return;const name=v('em_name');if(!name)return alert('Enter a job name');const photo=await photoFromInput('em_photo');j.name=name;j.date=v('em_date');j.what3words=v('em_w3w');j.size=v('em_size');j.notes=v('em_notes');if(photo)j.photo=photo;save();closeModal();viewMarqueeJob(id);renderMarquee();if(googleAccessToken)syncGoogleJob(j,'marquee').catch(e=>console.error(e));}
function completeMarqueeJob(id){const j=data.marqueeJobs.find(x=>x.id===id);if(!j)return;if(!confirm(`Complete ${j.name}?`))return;j.status='Complete';j.progress='Returned';j.completedAt=new Date().toISOString();save();viewMarqueeJob(id);renderMarquee();if(googleAccessToken)syncGoogleJob(j,'marquee').catch(e=>console.error(e));}
function reopenMarqueeJob(id){const j=data.marqueeJobs.find(x=>x.id===id);if(!j)return;j.status='Open';j.progress='Picked';save();viewMarqueeJob(id);renderMarquee();if(googleAccessToken)syncGoogleJob(j,'marquee').catch(e=>console.error(e));}
function deleteMarqueeJob(id){if(!requireJobDelete())return;const j=data.marqueeJobs.find(x=>x.id===id);if(!j)return;openModal(`<h2>Delete Marquee job?</h2><p>Are you sure you want to delete <b>${esc(j.name)}</b>?</p><div class="actions"><button class="secondary" onclick="closeModal()">Cancel</button><button class="danger" onclick="confirmDeleteMarqueeJob('${id}')">Yes, delete job</button></div>`);}
function confirmDeleteMarqueeJob(id){if(!requireJobDelete())return;const j=data.marqueeJobs.find(x=>x.id===id);if(!j)return;data.marqueeJobs=data.marqueeJobs.filter(x=>x.id!==id);save();closeModal();showPage('marquee');if(googleAccessToken)deleteGoogleJob(j).catch(e=>console.error(e));}


function portalooCrewText(j){
 const a=(j.userIds||[]).map(userName).filter(x=>x!=='Unassigned');
 return a.length?a.join(', '):'Unassigned';
}
function portalooUnitTotal(j){if(j.stockAllocations&&Object.keys(j.stockAllocations).length)return Object.values(j.stockAllocations).reduce((n,q)=>n+(Number(q)||0),0);return (Number(j.unit1)||0)+(Number(j.unit2)||0)+(Number(j.unit3)||0)}
function portalooStatusBadge(status){const cls=String(status||'').toLowerCase().replace(/\s+/g,'-');return `<span class="badge portaloo-status-${cls}">${esc(status)}</span>`}
function portalooDateText(j){
 if(j.rolling)return `${esc(j.startDate||'')} • Rolling`; 
 if(j.endDate)return `${esc(j.startDate||'')} → ${esc(j.endDate)}`;
 return `${esc(j.startDate||'')} • Ongoing`;
}
function mapsUrl(address){return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(address||'')}
function toggleClosedPortalooJobs(){data.settings.showClosedPortalooJobs=data.settings.showClosedPortalooJobs===false;save();renderPortaloo();}
function portalooAutoCollectDueJobs(){
 const today=new Date();today.setHours(0,0,0,0);let changed=false;
 (data.portalooJobs||[]).forEach(j=>{
  if(j.status==='Closed'||j.rolling||!j.endDate)return;
  const end=new Date(j.endDate+'T00:00:00');
  if(end<=today && j.status!=='Collect'){
   j.status='Collect';j.collectNotifiedAt=new Date().toISOString();changed=true;
   addNotification('alert','Portaloo collection due',`${j.name}: the hire end date has been reached. Collection is due.`,`portaloo-collect-${j.id}-${j.endDate}`,{phone:true});
   logActivity({itemName:j.name,action:'Portaloo collection requested',job:j.name,at:new Date().toISOString()});
  }
 });
 if(changed)save();
}
function renderPortaloo(){
 const el=document.getElementById('portaloo'); if(!el)return;
 portalooAutoCollectDueJobs();
 const jobs=data.portalooJobs||[];
 const active=jobs.filter(j=>j.status!=='Closed').length;
 const units=jobs.filter(j=>j.status!=='Closed').reduce((n,j)=>n+portalooUnitTotal(j),0);
 const head=`<div class="card"><div class="section-head"><h2>Portaloo Jobs</h2><div class="actions" style="margin-top:0"><button onclick="newPortalooJob()">＋ Create job</button></div></div><div class="muted">Manage toilet hire, servicing, customers and site details. Long-term hires stay separate from Event Jobs.</div></div>
 <div class="portaloo-stat-grid"><div class="portaloo-stat"><b>${active}</b><span>Active jobs</span></div><div class="portaloo-stat"><b>${units}</b><span>Units out</span></div></div>`;
 if(!jobs.length){el.innerHTML=head+'<div class="card empty">No Portaloo jobs yet.<br>Tap <b>Create job</b> to get started.</div>';return;}
 const activeJobs=jobs.filter(j=>j.status!=='Closed').slice().reverse();
 const closedJobs=jobs.filter(j=>j.status==='Closed').slice().reverse();
 let html=head;
 if(activeJobs.length)html+=activeJobs.map(portalooCard).join('');else html+='<div class="card empty">No active Portaloo jobs.</div>';
 if(closedJobs.length)html+=`<div class="completed-heading"><div style="display:flex;align-items:center;justify-content:space-between;gap:10px"><h2 style="margin:0">Closed Jobs</h2><button class="secondary closed-toggle-btn" onclick="toggleClosedPortalooJobs()">${data.settings.showClosedPortalooJobs===false?'Show':'Hide'}</button></div><div class="muted">Closed hires stay here for reference and can be reopened.</div></div>${data.settings.showClosedPortalooJobs!==false?closedJobs.map(portalooCard).join(''):''}`;
 el.innerHTML=html;
}
function portalooServiceDueDate(j){
 const today=new Date(); today.setHours(0,0,0,0);
 if(j.nextServiceDate)return j.nextServiceDate;
 const services=(j.services||[]).filter(s=>s.date).slice().sort((a,b)=>String(b.date).localeCompare(String(a.date)));
 const base=services[0]?.date||j.startDate; if(!base)return '';
 const d=new Date(base+'T00:00:00'); d.setDate(d.getDate()+7); return d.toISOString().slice(0,10);
}
function portalooServiceDueText(j){
 const due=portalooServiceDueDate(j); if(!due)return 'Service date not set';
 const d=new Date(due+'T00:00:00'); const today=new Date(); today.setHours(0,0,0,0);
 const diff=Math.round((d-today)/86400000);
 if(diff<0)return `⚠️ Service overdue by ${Math.abs(diff)} day${Math.abs(diff)===1?'':'s'}`;
 if(diff===0)return '🔧 Service due today'; if(diff===1)return '🔧 Service due tomorrow';
 return `🔧 Next service ${d.toLocaleDateString('en-GB')}`;
}
function portalooServiceDueClass(j){const due=portalooServiceDueDate(j);if(!due)return '';const d=new Date(due+'T00:00:00');const today=new Date();today.setHours(0,0,0,0);return d<today?' service-overdue':d.getTime()===today.getTime()?' service-today':'';}
function portalooCard(j){
 return `<div class="portaloo-card ${j.status==='Closed'?'job-complete':''}">
  <div class="row"><div><div class="portaloo-title">${esc(j.name)}</div><div class="portaloo-sub">${portalooDateText(j)} • ${esc(j.status)}</div></div>${portalooStatusBadge(j.status)}</div>
  <div class="portaloo-units">${Object.entries(j.stockAllocations||{}).length?Object.entries(j.stockAllocations||{}).map(([stockId,q])=>{const x=data.portalooEquipment.find(i=>i.id===stockId);return `<div class="portaloo-unit"><b>${Number(q)||0}</b><span>${esc(x?.name||'Portaloo stock')}</span></div>`}).join(''):`<div class="portaloo-unit" style="grid-column:1/-1"><b>0</b><span>No stock allocated</span></div>`}</div>
  <div class="muted">📍 ${esc(j.what3words||j.location||'No location')}<br>👤 ${esc(portalooCrewText(j))}<br>🏢 ${esc(j.customer?.company||j.customer?.name||'No customer')}</div><div class="portaloo-service-due${portalooServiceDueClass(j)}">${portalooServiceDueText(j)}</div>${portalooStatusHtml(j)}${(j.what3words||j.location)?`<div class="actions"><button class="maps-btn" onclick="openWhat3WordsForValue('${esc(j.what3words||j.location)}')">📍 What3words</button><button class="secondary" onclick="openWhat3WordsAppForValue('${esc(j.what3words||j.location)}')">🔎 Find</button></div>`:''}
  <div class="actions"><button class="green" onclick="viewPortalooJob('${j.id}')">Open Job</button>${j.status==='Closed'?`<button class="secondary" onclick="reopenPortalooJob('${j.id}')">Reopen hire</button>`:`<button class="danger" onclick="closePortalooJob('${j.id}')">Mark returned / Close hire</button>`}</div>
 </div>`;
}
function portalooTypes(){return ['Mondo','Maxim 3000','Tuffway']}

function portalooStockBookingHTML(prefix,current={}){return (data.portalooEquipment||[]).map(x=>{const cur=Number(current[x.id])||0;const max=stockAvailable(x)+cur;return `<div class="manage-row"><div class="manage-row-main"><b>🚽 ${esc(x.name)}</b><div class="manage-row-meta">${stockAvailable(x)} available</div></div><input class="stock-booking-qty" data-stock-id="${x.id}" type="number" min="0" max="${max}" value="${cur}" style="max-width:100px"></div>`}).join('')||'<div class="empty">No Portaloo stock has been created yet.</div>'}
function readPortalooStockBooking(){const out={};document.querySelectorAll('.stock-booking-qty').forEach(i=>{const q=Number(i.value)||0;if(q)out[i.dataset.stockId]=q});return out}
function applyPortalooJobStock(j,requested){j.stockAllocations=requested||{};Object.entries(j.stockAllocations).forEach(([id,q])=>{const x=data.portalooEquipment.find(i=>i.id===id);if(x)allocateStock(x,j.id,q)})}
function releasePortalooJobStock(j,clear=false){Object.entries(j.stockAllocations||{}).forEach(([id,q])=>{const x=data.portalooEquipment.find(i=>i.id===id);if(x)releaseStock(x,j.id,q)});if(clear)j.stockAllocations={}}
function addPortalooStockToJob(id){const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;openModal(`<h2>Add Portaloo stock</h2><p class="muted">Choose the quantity to add to <b>${esc(j.name)}</b>. Stock is reserved from the shared Portaloo inventory.</p><div>${portalooStockBookingHTML('addstock',j.stockAllocations||{})}</div><button onclick="saveAddedPortalooStock('${id}')">＋ Add to hire</button>`)}
function saveAddedPortalooStock(id){const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;const requested=readPortalooStockBooking();const existing=j.stockAllocations||{};for(const [stockId,q] of Object.entries(requested)){const old=Number(existing[stockId])||0;const delta=q-old;if(delta>0){const x=data.portalooEquipment.find(i=>i.id===stockId);if(!x||stockAvailable(x)<delta)return alert(`Not enough ${x?.name||'Portaloo stock'} available.`)}}releasePortalooJobStock(j,true);j.stockAllocations=requested;applyPortalooJobStock(j,requested);save();closeModal();viewPortalooJob(id);renderPortaloo();if(googleAccessToken)syncGoogleJob(j,'portaloo').catch(e=>console.error(e))}
function removePortalooStockFromJob(jobId,stockId){const j=data.portalooJobs.find(x=>x.id===jobId);if(!j)return;const current=Number(j.stockAllocations?.[stockId])||0;if(!current)return;const name=data.portalooEquipment.find(x=>x.id===stockId)?.name||'Portaloo stock';openModal(`<h2>Remove stock?</h2><p>How many <b>${esc(name)}</b> should be removed from this hire?</p><input id="remove_stock_qty" type="number" min="1" max="${current}" value="1"><div class="actions"><button class="secondary" onclick="closeModal()">Cancel</button><button class="danger" onclick="confirmRemovePortalooStock('${jobId}','${stockId}')">Remove</button></div>`)}
function confirmRemovePortalooStock(jobId,stockId){const j=data.portalooJobs.find(x=>x.id===jobId);if(!j)return;const qty=Math.min(Number(j.stockAllocations?.[stockId])||0,Math.max(1,Number(v('remove_stock_qty'))||1));if(!qty)return;const x=data.portalooEquipment.find(i=>i.id===stockId);if(x)releaseStock(x,j.id,qty);j.stockAllocations[stockId]=Math.max(0,(Number(j.stockAllocations[stockId])||0)-qty);if(!j.stockAllocations[stockId])delete j.stockAllocations[stockId];save();closeModal();viewPortalooJob(jobId);renderPortaloo();if(googleAccessToken)syncGoogleJob(j,'portaloo').catch(e=>console.error(e))}
function newPortalooJob(){
 openModal(`<h2>New Portaloo job</h2>
 <label>Job / site name</label><input id="p_name" placeholder="Summer Festival">
 <label>What3words location</label><input id="p_location" placeholder="///filled.count.soap">
 <div style="display:flex;gap:8px"><button class="maps-btn" style="flex:1" type="button" onclick="openWhat3WordsFor('p_location')">📍 Open in What3words</button><button class="secondary" type="button" onclick="openWhat3WordsAppFor('p_location')">🔎 Find</button></div>
 <label>Start date</label><input id="p_start" type="date" value="${new Date().toISOString().slice(0,10)}">
 <label style="display:flex;align-items:center;gap:9px;margin:4px 0 10px"><input id="p_rolling" type="checkbox" style="width:22px;height:22px;margin:0" onchange="document.getElementById('p_end').disabled=this.checked"> Rolling / no fixed end date</label>
 <label>End date</label><input id="p_end" type="date">
 <h3>Portaloo stock required</h3><div class="small">Select how many of each stock item this long-term hire needs. The quantity is deducted from the available Portaloo stock and remains reserved until the hire is completed or the units are removed from the hire.</div><div style="margin-top:8px">${portalooStockBookingHTML('pstock')}</div>
 <p class="small">All Portaloo and toilet-trailer hires, including long-term hires, use these stock quantities.</p>
 <h3>Customer</h3>
 <label>Customer / contact name</label><input id="p_customer_name">
 <label>Company</label><input id="p_customer_company">
 <label>Phone</label><input id="p_customer_phone" type="tel">
 <label>Email</label><input id="p_customer_email" type="email">
 <h3>Crew</h3>
 <label class="multi-row"><input type="checkbox" style="width:22px;height:22px;margin:0" onchange="toggleAllCrew('portaloo-new-user',this.checked)"><span><b>Assign all crew</b></span></label>
 <div class="multi-list">${crewUsers().length?crewUsers().map(u=>`<label class="multi-row"><input class="portaloo-new-user" type="checkbox" value="${u.id}"><span>${esc(u.name)}</span></label>`).join(''):'<div class="muted">No crew members added yet.</div>'}</div>
 <label>General job notes</label><textarea id="p_notes" rows="4" style="width:100%;padding:11px;border:1px solid #d1d5db;border-radius:9px;font:inherit"></textarea>
 <button onclick="addPortalooJob()">Create Portaloo job</button>`);
}
function addPortalooJob(){
 const name=v('p_name'); if(!name)return alert('Enter a job / site name.');
 const stockAlloc=readPortalooStockBooking();for(const [id,q] of Object.entries(stockAlloc)){const x=data.portalooEquipment.find(i=>i.id===id);if(!x||stockAvailable(x)<q)return alert(`Not enough ${x?.name||'Portaloo stock'} available.`)}const startDate=v('p_start'); const firstService=new Date((startDate||new Date().toISOString().slice(0,10))+'T00:00:00'); firstService.setDate(firstService.getDate()+7); const j={id:makeId('portaloo'),name,what3words:v('p_location'),location:'',startDate,endDate:v('p_end'),nextServiceDate:firstService.toISOString().slice(0,10),rolling:document.getElementById('p_rolling')?.checked||false,status:'Booked',unit1:0,unit2:0,unit3:0,unit1Name:portalooTypes()[0],unit2Name:portalooTypes()[1],unit3Name:portalooTypes()[2],userIds:[...document.querySelectorAll('.portaloo-new-user:checked')].map(x=>x.value),customer:{name:v('p_customer_name'),company:v('p_customer_company'),phone:v('p_customer_phone'),email:v('p_customer_email')},notes:v('p_notes'),services:[],stockAllocations:{}};
 data.portalooJobs.push(j);applyPortalooJobStock(j,stockAlloc);save();closeModal();showPage('portaloo'); if(googleAccessToken)syncGoogleJob(j,'portaloo').catch(e=>console.error(e));
}
function portalooProgress(status){const steps=['Booked','Prep','Loaded','Delivered','On Site','Collected','Complete'];const n=Math.max(0,steps.indexOf(status));return `<div class="progress job-stage-progress">${steps.map((s,i)=>`<span class="step ${i===n?'active':i<n?'done':''}" onclick="setPortalooStatus('${status.__id||''}','${s}')">${s}</span>`).join('')}</div>`}
function what3wordsUrl(value){
 const raw=String(value||'').trim().replace(/^\/\/\//,'').replace(/\s+/g,'.').replace(/\.+/g,'.').replace(/^\.|\.$/g,'');
 return raw?`https://what3words.com/${encodeURIComponent(raw)}`:'';
}
function openWhat3WordsFor(inputId){
 const value=document.getElementById(inputId)?.value||'';
 const url=what3wordsUrl(value);
 if(!url)return alert('Enter a What3words location first, for example ///filled.count.soap');
 window.open(url,'_blank');
}
function openWhat3WordsAppFor(inputId){
 const value=document.getElementById(inputId)?.value||'';
 openWhat3WordsAppValue(value);
}
function openWhat3WordsAppForValue(value){openWhat3WordsAppValue(value)}
function openWhat3WordsAppValue(value){
 const raw=String(value||'').trim().replace(/^\/\/\//,'').replace(/\s+/g,'.').replace(/\.+/g,'.').replace(/^\.|\.$/g,'');
 const uri=raw?`w3w://show?threewords=${encodeURIComponent(raw)}`:'w3w://show?currentlocation';
 window.location.href=uri;
}
function viewPortalooJob(id){
 const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;
 const services=j.services||[];
 const crew=portalooCrewText(j);
 openModal(`<h2>${esc(j.name)}</h2>
 <p class="muted">${portalooDateText(j)} • ${portalooStatusBadge(j.status)}</p>
 <div class="job-summary"><div class="row"><b>Job status</b><span class="badge">${esc(j.status)}</span></div>${portalooStatusHtml(j)}</div><div class="card portaloo-service-due${portalooServiceDueClass(j)}"><b>Weekly service</b><div>${esc(portalooServiceDueText(j))}</div><div class="small" style="margin-top:4px">Routine long-term hires are scheduled every 7 days.</div></div>
 <div class="portaloo-units"><div class="portaloo-unit"><b>${Number(j.unit1)||0}</b><span>${esc('Mondo')}</span></div><div class="portaloo-unit"><b>${Number(j.unit2)||0}</b><span>${esc('Maxim 3000')}</span></div><div class="portaloo-unit"><b>${Number(j.unit3)||0}</b><span>${esc('Tuffway')}</span></div></div>
 <div class="card"><div class="section-head"><h3 style="margin:0">Stock on hire</h3><button class="secondary" onclick="addPortalooStockToJob('${j.id}')">＋ Add</button></div>${Object.keys(j.stockAllocations||{}).length?Object.entries(j.stockAllocations).map(([id,q])=>{const x=data.portalooEquipment.find(i=>i.id===id);return x?`<div class="manage-row"><div class="manage-row-main"><b>${q} × ${esc(x.name)}</b><div class="manage-row-meta">${esc(x.category||'Portaloo')}</div></div><button class="danger" onclick="removePortalooStockFromJob('${j.id}','${id}')">Remove</button></div>`:''}).join(''):'<div class="empty">No stock allocated.</div>'}</div><div class="card"><h3 style="margin-top:0">Site location</h3><p>${esc(j.what3words||j.location||'No What3words location')}</p>${(j.what3words||j.location)?`<div class="actions"><button class="maps-btn" onclick="openWhat3WordsForValue('${esc(j.what3words||j.location)}')">📍 Open in What3words</button><button class="secondary" onclick="openWhat3WordsAppForValue('${esc(j.what3words||j.location)}')">🔎 Find</button></div>`:''}</div>
 <div class="card"><h3 style="margin-top:0">Customer</h3><p><b>${esc(j.customer?.company||j.customer?.name||'No customer')}</b>${j.customer?.name&&j.customer?.company?`<br>${esc(j.customer.name)}`:''}</p>${j.customer?.phone?`<p>📞 <a href="tel:${esc(j.customer.phone)}">${esc(j.customer.phone)}</a></p>`:''}${j.customer?.email?`<p>✉️ <a href="mailto:${esc(j.customer.email)}">${esc(j.customer.email)}</a></p>`:''}</div>
 <div class="card"><h3 style="margin-top:0">Crew</h3><p>👤 ${esc(crew)}</p><button class="secondary" onclick="editPortalooCrew('${j.id}')">Assign crew</button></div>
 <div class="card"><h3 style="margin-top:0">Job notes</h3><div class="portaloo-notes">${esc(j.notes||'No notes')}</div></div>
 <div class="card"><div class="section-head"><h3 style="margin:0">Service log</h3><button onclick="addPortalooService('${j.id}')">＋ Log service</button></div>${services.length?services.slice().reverse().map(s=>`<div class="portaloo-service"><b>${esc(s.date||'')}</b> • ${esc(s.type||'Service')}<div class="meta">${esc((s.crewIds||[]).map(userName).join(', ')||'No crew recorded')}</div>${s.notes?`<div style="margin-top:6px;white-space:pre-wrap">${esc(s.notes)}</div>`:''}<div class="actions"><button class="danger" onclick="deletePortalooService('${j.id}','${s.id}')">Delete</button></div></div>`).join(''):'<div class="empty">No services logged yet.</div>'}</div>
 ${j.status==='Closed'?`<button class="secondary" style="width:100%;margin-top:8px" onclick="reopenPortalooJob('${j.id}')">Reopen job</button>`:`<button class="green" style="width:100%;margin-top:8px" onclick="closePortalooJob('${j.id}')">Close hire</button>`}
 <button class="secondary" style="width:100%;margin-top:8px" onclick="editPortalooJob('${j.id}')">Edit job</button>
 ${canDeleteJobs()?`<button class="danger" style="width:100%;margin-top:8px" onclick="deletePortalooJob('${j.id}')">Delete job</button>`:''}`);
}
function portalooStatusHtml(j){const steps=['Booked','On Site','Collect','Closed'];const n=Math.max(0,steps.indexOf(j.status));return `<div class="progress job-stage-progress portaloo-status-progress portaloo-progress-${String(j.status||'').toLowerCase().replace(/\s+/g,'-')}">${steps.map((s,i)=>`<span class="step ${i===n?'active':''} ${i<n?'done':''}" onclick="setPortalooStatus('${j.id}','${s}')">${s}</span>`).join('')}</div>`}
function setPortalooStatus(id,status){
 const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;
 if(status==='Closed'){closePortalooJob(id);return;}
 if(j.status==='Closed'&&status!=='Booked')return;
 j.status=status;
 if(status==='Collect'){
   j.collectNotifiedAt=new Date().toISOString();
   addNotification('alert','Portaloo collection due',`${j.name}: collection is due.`,`portaloo-collect-${j.id}-${j.endDate||'manual'}`,{phone:true});
   logActivity({itemName:j.name,action:'Portaloo collection requested',job:j.name,at:new Date().toISOString()});
 }
 save();viewPortalooJob(id);renderPortaloo();
}
function closePortalooJob(id){
 const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;
 openModal(`<h2>Close Portaloo hire?</h2><p>Close <b>${esc(j.name)}</b>?</p><p class="muted">All Portaloo units allocated to this hire will be returned to stock. The closed job will remain in the history.</p><div class="actions"><button class="secondary" onclick="closeModal()">Cancel</button><button class="green" onclick="confirmClosePortalooJob('${id}')">Yes, close hire</button></div>`);
}
function confirmClosePortalooJob(id){
 const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;
 releasePortalooJobStock(j);j.status='Closed';j.closedAt=new Date().toISOString();
 logActivity({itemName:j.name,action:'Portaloo hire closed',job:j.name,at:new Date().toISOString()});
 save();closeModal();renderPortaloo();if(googleAccessToken)syncGoogleJob(j,'portaloo').catch(e=>console.error(e));
}
function reopenPortalooJob(id){
 const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;
 const alloc=j.stockAllocations||{};for(const [stockId,q] of Object.entries(alloc)){const x=data.portalooEquipment.find(i=>i.id===stockId);if(x&&stockAvailable(x)<Number(q))return alert(`Not enough ${x.name} stock is available to reopen this hire.`)}
 applyPortalooJobStock(j,alloc);j.status='Booked';j.closedAt='';j.reopenedAt=new Date().toISOString();save();viewPortalooJob(id);renderPortaloo();if(googleAccessToken)syncGoogleJob(j,'portaloo').catch(e=>console.error(e));
}
function editPortalooCrew(id){const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;const users=j.userIds||[];openModal(`<h2>Assign crew</h2><p><b>${esc(j.name)}</b></p><label class="multi-row"><input type="checkbox" style="width:22px;height:22px;margin:0" onchange="toggleAllCrew('portaloo-edit-user',this.checked)"><span><b>Assign all crew</b></span></label><div class="multi-list">${crewUsers().length?crewUsers().map(u=>`<label class="multi-row"><input class="portaloo-edit-user" type="checkbox" value="${u.id}" ${users.includes(u.id)?'checked':''}><span>${esc(u.name)}</span></label>`).join(''):'<div class="muted">No crew members added yet.</div>'}</div><button onclick="savePortalooCrew('${id}')">Save crew</button>`)}
function savePortalooCrew(id){const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;j.userIds=[...document.querySelectorAll('.portaloo-edit-user:checked')].map(x=>x.value);save();closeModal();viewPortalooJob(id);renderPortaloo(); if(googleAccessToken)syncGoogleJob(j,'portaloo').catch(e=>console.error(e));}
function addPortalooService(id){const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;openModal(`<h2>Log service</h2><label>Date</label><input id="ps_date" type="date" value="${new Date().toISOString().slice(0,10)}"><label>Service type</label><select id="ps_type"><option>Routine service</option><option>Clean / pump out</option><option>Restock</option><option>Repair</option><option>Emergency call-out</option><option>Other</option></select><label>Crew</label><div class="multi-list">${crewUsers().length?crewUsers().map(u=>`<label class="multi-row"><input class="portaloo-service-user" type="checkbox" value="${u.id}"><span>${esc(u.name)}</span></label>`).join(''):'<div class="muted">No crew members added yet.</div>'}</div><label>Notes</label><textarea id="ps_notes" rows="4" style="width:100%;padding:11px;border:1px solid #d1d5db;border-radius:9px;font:inherit"></textarea><button onclick="savePortalooService('${id}')">Save service</button>`)}
function savePortalooService(id){const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;if(!j.services)j.services=[];const serviceDate=v('ps_date')||new Date().toISOString().slice(0,10);const serviceType=v('ps_type')||'Service';j.services.push({id:makeId('service'),date:serviceDate,type:serviceType,crewIds:[...document.querySelectorAll('.portaloo-service-user:checked')].map(x=>x.value),notes:v('ps_notes')});if(['Routine service','Clean / pump out'].includes(serviceType)){const next=new Date(serviceDate+'T00:00:00');next.setDate(next.getDate()+7);j.nextServiceDate=next.toISOString().slice(0,10);}logActivity({itemName:j.name,action:'Portaloo service logged',job:j.name,at:new Date().toISOString()});save();closeModal();viewPortalooJob(id);renderPortaloo(); if(googleAccessToken)syncGoogleJob(j,'portaloo').catch(e=>console.error(e));}
function deletePortalooService(jobId,serviceId){const j=data.portalooJobs.find(x=>x.id===jobId);if(!j)return;if(!confirm('Delete this service record?'))return;j.services=(j.services||[]).filter(s=>s.id!==serviceId);save();viewPortalooJob(jobId);renderPortaloo(); if(googleAccessToken)syncGoogleJob(j,'portaloo').catch(e=>console.error(e));}
function editPortalooJob(id){const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;openModal(`<h2>Edit Portaloo job</h2><label>Job / site name</label><input id="ep_name" value="${esc(j.name)}"><label>What3words location</label><input id="ep_location" value="${esc(j.what3words||j.location||'')}" placeholder="///filled.count.soap"><div style="display:flex;gap:8px"><button class="maps-btn" style="flex:1" onclick="openWhat3WordsFor('ep_location')">📍 Open in What3words</button><button class="secondary" onclick="openWhat3WordsAppFor('ep_location')">🔎 Find</button></div><label>Start date</label><input id="ep_start" type="date" value="${esc(j.startDate||'')}"><label style="display:flex;align-items:center;gap:9px;margin:4px 0 10px"><input id="ep_rolling" type="checkbox" style="width:22px;height:22px;margin:0" ${j.rolling?'checked':''} onchange="document.getElementById('ep_end').disabled=this.checked"> Rolling / no fixed end date</label><label>End date</label><input id="ep_end" type="date" value="${esc(j.endDate||'')}" ${j.rolling?'disabled':''}><h3>Portaloo stock on hire</h3><div>${portalooStockBookingHTML('epstock',j.stockAllocations||{})}</div><p class="small">The quantities above are the actual stock reserved for this long-term hire. Changing them changes the available Portaloo stock.</p><h3>Customer</h3><label>Name</label><input id="ep_customer_name" value="${esc(j.customer?.name||'')}"><label>Company</label><input id="ep_customer_company" value="${esc(j.customer?.company||'')}"><label>Phone</label><input id="ep_customer_phone" value="${esc(j.customer?.phone||'')}"><label>Email</label><input id="ep_customer_email" value="${esc(j.customer?.email||'')}"><label>General notes</label><textarea id="ep_notes" rows="4" style="width:100%;padding:11px;border:1px solid #d1d5db;border-radius:9px;font:inherit">${esc(j.notes||'')}</textarea><button onclick="savePortalooJob('${id}')">Save changes</button>`)}
function savePortalooJob(id){const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;const old=j.stockAllocations||{};const requested=readPortalooStockBooking();for(const [stockId,q] of Object.entries(requested)){const oldQ=Number(old[stockId])||0;const x=data.portalooEquipment.find(i=>i.id===stockId);if(x&&stockAvailable(x)+oldQ<q)return alert(`Not enough ${x.name} stock available.`)}Object.entries(old).forEach(([stockId,q])=>{const nq=Number(requested[stockId])||0;const x=data.portalooEquipment.find(i=>i.id===stockId);if(x&&nq<q)releaseStock(x,j.id,q-nq)});Object.entries(requested).forEach(([stockId,q])=>{const oq=Number(old[stockId])||0;const x=data.portalooEquipment.find(i=>i.id===stockId);if(x&&q>oq)allocateStock(x,j.id,q-oq)});j.stockAllocations=requested;j.name=v('ep_name')||j.name;j.what3words=v('ep_location');j.location='';j.startDate=v('ep_start');j.rolling=document.getElementById('ep_rolling')?.checked||false;j.endDate=j.rolling?'':v('ep_end');j.unit1=0;j.unit2=0;j.unit3=0;j.customer={name:v('ep_customer_name'),company:v('ep_customer_company'),phone:v('ep_customer_phone'),email:v('ep_customer_email')};j.notes=v('ep_notes');save();closeModal();viewPortalooJob(id);renderPortaloo();if(googleAccessToken)syncGoogleJob(j,'portaloo').catch(e=>console.error(e));}
function deletePortalooJob(id){if(!requireJobDelete())return;const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;openModal(`<h2>Delete Portaloo job?</h2><p>Are you sure you want to delete <b>${esc(j.name)}</b>?</p><p class="muted">This will permanently remove the job and its service history from this device.</p><div class="actions"><button class="secondary" onclick="closeModal()">Cancel</button><button class="danger" onclick="confirmDeletePortalooJob('${id}')">Yes, delete job</button></div>`)}
function confirmDeletePortalooJob(id){if(!requireJobDelete())return;const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;releasePortalooJobStock(j,true);data.portalooJobs=data.portalooJobs.filter(x=>x.id!==id);save();closeModal();showPage('portaloo'); if(googleAccessToken)deleteGoogleJob(j).catch(e=>console.error(e))}

let qrAssignMode='';let pendingEquipmentQR='';
function scanExistingQRForEquipment(){
 qrAssignMode='new-equipment';
 const wrap=document.createElement('div');wrap.id='qrScanOverlay';wrap.className='scan-overlay';wrap.innerHTML=`<div class="scan-sheet"><div class="section-head"><div><h2 style="margin:0">📷 Scan existing QR code</h2><div class="muted">Point the camera at the QR code you want to assign to this equipment.</div></div><button class="secondary" onclick="closeQRScanOverlay(event)">Close</button></div><div id="qrScanReader" class="scan-reader"></div><div class="scan-hint">The scanned value will be placed into the Existing QR code field.</div></div>`;
 document.body.appendChild(wrap);
 setTimeout(startExistingQRScan,120);
}
async function startExistingQRScan(){
 stopScan();
 if(!window.Html5Qrcode){alert('QR scanner library is still loading. Try again in a moment.');closeQRScanOverlay();return}
 scanner=new Html5Qrcode('qrScanReader');
 try{await scanner.start({facingMode:'environment'},{fps:10,qrbox:{width:230,height:230}},code=>{pendingEquipmentQR=code;qrAssignMode='';stopScan();closeQRScanOverlay();setTimeout(()=>newItem(pendingEquipmentQR),120)},()=>{});}catch(e){alert('Camera could not start. Please allow camera access.');closeQRScanOverlay();}
}
async function closeQRScanOverlay(evt){if(evt){evt.preventDefault();evt.stopPropagation();}const s=scanner;scanner=null;qrAssignMode='';try{if(s)await s.stop()}catch(e){}try{if(s)await s.clear()}catch(e){}document.getElementById('qrScanOverlay')?.remove();}

function showQR(itemId){const x=data.items.find(i=>i.id===itemId);openModal(`<h2>${esc(x.name)}</h2><p>${esc(x.asset)}</p><div id="qrcode"></div><p class="small">Scan this code to identify the item.</p>`);if(window.QRCode)new QRCode(document.getElementById('qrcode'),{text:'AVT:'+x.id,width:220,height:220});else document.getElementById('qrcode').innerHTML='<p>QR library not loaded.</p>'}
async function startScan(){stopScan();if(!window.Html5Qrcode){alert('QR scanner library is still loading. Try again in a moment.');return}scanner=new Html5Qrcode('reader');try{await scanner.start({facingMode:'environment'},{fps:10,qrbox:{width:220,height:220}},code=>{if(qrAssignMode==='new-equipment'){pendingEquipmentQR=code;qrAssignMode='';stopScan();showPage('create');setTimeout(()=>newItem(pendingEquipmentQR),50);return}let x=null;if(code.startsWith('AVT:'))x=data.items.find(i=>i.id===code.slice(4));if(!x)x=data.items.find(i=>i.qrCode===code);if(x){stopScan();showPage('dashboard');viewItem(x.id)}else if(code){alert('QR scanned, but no equipment is linked to this code yet.');}} ,()=>{})}catch(e){alert('Camera could not start. Please allow camera access.');}}
function stopScan(){if(scanner){scanner.stop().catch(()=>{});scanner.clear().catch(()=>{});scanner=null}}
window.addEventListener('error',e=>console.error('AV Tracker error:',e.message));
setInterval(()=>{if(!document.getElementById('dashboard')?.classList.contains('hidden'))loadDashboardWeather()},600000);
render();
initCloud().then(()=>{if(!loggedIn())setTimeout(showLoginOverlay,250);}).catch(e=>{console.error('Cloud init failed',e);if(!loggedIn())setTimeout(showLoginOverlay,250);});
setTimeout(updateGoogleSyncUI,300);


if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
if(isLoginRequired()&&!loggedIn())setTimeout(showLoginOverlay,0);
