const KRAKON_BUSINESS_ID=sessionStorage.getItem('krakon_active_business_id')||'';
const KEY=KRAKON_BUSINESS_ID?('krakon_app_data_v1_'+KRAKON_BUSINESS_ID):'backstage_app_data_v1';
let data;
// V71.73: local storage can be full on iOS. Keep the live app usable and allow
// cloud sync to continue even when the browser refuses to cache the main state.
let mainDataStorageAvailable=true;
function safeLocalStorageSet(key,value){try{localStorage.setItem(key,value);return true}catch(error){if(error?.name==='QuotaExceededError'||error?.name==='NS_ERROR_DOM_QUOTA_REACHED'||/quota|storage/i.test(String(error?.message||''))){mainDataStorageAvailable=false;console.warn('Backstage local storage quota reached; keeping current data in memory and using cloud sync where available.',error);return false}console.warn('Backstage local storage write failed:',error);return false}}
function persistMainData(){try{normalizeStockInventory();const ok=safeLocalStorageSet(KEY,JSON.stringify(data));if(ok)mainDataStorageAvailable=true;return ok}catch(error){console.warn('Backstage could not prepare local data for storage:',error);mainDataStorageAvailable=false;return false}}
function persistCloudSyncStamp(value){return safeLocalStorageSet('backstage_cloud_last_sync',value)}
function ensureWageSettings(u){if(!u)return;u.wageSettings=u.wageSettings||{};const w=u.wageSettings;const valid=v=>v!==undefined&&v!==null&&v!==''&&Number.isFinite(Number(v));if(!valid(w.standardRate))w.standardRate=0;if(!valid(w.enhanced1Rate))w.enhanced1Rate=0;if(!valid(w.enhanced2Rate))w.enhanced2Rate=0;if(!valid(w.taxPercent))w.taxPercent=0;w.standardRate=Math.max(0,Number(w.standardRate));w.enhanced1Rate=Math.max(0,Number(w.enhanced1Rate));w.enhanced2Rate=Math.max(0,Number(w.enhanced2Rate));w.taxPercent=Math.max(0,Math.min(100,Number(w.taxPercent)));return w}

// Shared V51/fleet helpers live in the primary app scope because the main renderers
// call them before the optional V51 feature layer is evaluated.
function ensureV51(){
 data.v51=data.v51||{};
 data.v51.documents=Array.isArray(data.v51.documents)?data.v51.documents:[];
 data.v51.hireVehicles=Array.isArray(data.v51.hireVehicles)?data.v51.hireVehicles:[];
 data.v51.vehicleFiles=Array.isArray(data.v51.vehicleFiles)?data.v51.vehicleFiles:[];
 return data.v51;
}
function ensureBackstageReferences(){
 let changed=false;
 const assign=(records,prefix)=>{
  const list=Array.isArray(records)?records:[];
  let max=0;
  list.forEach(x=>{const m=String(x?.displayRef||'').match(new RegExp('^'+prefix+'-(\\d+)$'));if(m)max=Math.max(max,Number(m[1])||0)});
  list.forEach(x=>{if(x&&!x.displayRef){changed=true;max++;x.displayRef=prefix+'-'+String(max).padStart(3,'0')}});
 };
 assign(data.events,'EV');
 assign(data.portalooJobs,'PJ');
 assign(ensureV51().hireVehicles,'VH');
 if(changed&&typeof save==='function')save();
 return true;
}
function backstageRef(record,prefix){
 ensureBackstageReferences();
 return record?.displayRef||'';
}
function hireWasCollected(v){return !!(v&&(v.collectedAt||v.onHireAt||v.status==='On Hire'))}
function vehicleStatus(v){
 const today=new Date().toLocaleDateString('en-CA');
 const to=v.end||'';
 if(v.returned||['Checked & Returned','Complete','Closed'].includes(v.status)){if(to&&today>to)return 'Closed';return 'Checked & Returned';}
 if(v.status==='Cancelled'||v.status==='Canceled')return 'Cancelled';
 if(hireWasCollected(v)){if(to&&today>to)return 'Overdue';return 'On Hire'}
 return 'Booked';
}

function ensureNotifications(){data.notifications=Array.isArray(data.notifications)?data.notifications:[];return data.notifications;}
function notificationKey(key){ensureNotifications();return data.notifications.some(n=>n.key===key);}
function addNotification(type,title,message,key,opts={}){ensureNotifications();if(notificationKey(key))return false;data.notifications.unshift({id:makeId('note'),key,type,title,message,at:new Date().toISOString(),read:false});data.notifications=data.notifications.slice(0,200);save();if(opts.phone&&'Notification' in window&&Notification.permission==='granted'){try{new Notification(title,{body:message,tag:key})}catch(e){}}return true;}
function unreadNotificationCount(){ensureNotifications();ensureTasks();return data.notifications.filter(n=>!n.read&&!/^wind-/i.test(String(n.key||''))&&!/wind warning|wind alert|gusts? up to/i.test(String(n.title||'')+' '+String(n.message||''))).length+data.tasks.filter(t=>t.status!=='Complete').length;}
function renderNotificationBadge(){const headerBadge=document.getElementById('bsHeaderNotificationBadge');const unread=ensureNotifications().filter(n=>!n.read&&!/^wind-/i.test(String(n.key||''))).length+ensureTasks().filter(t=>t.status!=='Complete').length;if(headerBadge){headerBadge.textContent=unread>99?'99+':unread;headerBadge.classList.toggle('hidden',unread===0);}const b=document.getElementById('navNotificationBadge');if(!b)return;const n=unreadNotificationCount();b.textContent=n>99?'99+':n;b.classList.toggle('hidden',n===0);}
try{data=JSON.parse(localStorage.getItem(KEY)||'{"items":[],"jobs":[],"history":[],"users":[],"vans":[],"hours":[]}')}catch(e){data={items:[],jobs:[],history:[],users:[],vans:[],hours:[]}}
data.hours=Array.isArray(data.hours)?data.hours:[];data.tasks=Array.isArray(data.tasks)?data.tasks:[];
(data.users||[]).forEach(u=>{u.holidayAllowance=Math.max(0,Math.floor(Number(u.holidayAllowance)||0));u.holidayAllowanceYear=Number(u.holidayAllowanceYear)||new Date().getFullYear();u.avatarColor=u.avatarColor||'#5a341d';u.avatar=u.avatar||{skin:'#f1c7a5',hairStyle:'short',hairColor:u.avatarColor,beardStyle:'full',beardColor:u.avatarColor,extra:'none'};u.avatar.skin=u.avatar.skin||'#f1c7a5';u.avatar.hairStyle=u.avatar.hairStyle||'short';u.avatar.hairColor=u.avatar.hairColor||u.avatarColor;u.avatar.beardStyle=u.avatar.beardStyle||'full';u.avatar.beardColor=u.avatar.beardColor||u.avatar.hairColor;u.avatar.extra=u.avatar.extra||'none';});
(data.users||[]).forEach(ensureWageSettings);
(data.hours||[]).forEach(h=>{if(!h.rateType)h.rateType='standard';if(h.rateSnapshot==null){const u=(data.users||[]).find(x=>x.id===h.userId);h.rateSnapshot=ensureWageSettings(u)?.[h.rateType==='enhanced1'?'enhanced1Rate':h.rateType==='enhanced2'?'enhanced2Rate':'standardRate']||15;}});
data.items=data.items||[];data.jobs=data.jobs||[];data.history=data.history||[];data.users=data.users||[];data.vans=data.vans||[];data.handlingEquipment=Array.isArray(data.handlingEquipment)?data.handlingEquipment:[];
// Local-only foundation. Cloud accounts and synchronisation are intentionally absent.
let cloudSession=null, cloudDirty=false, cloudSyncState='idle', cloudLastError='', cloudVersion=null;
function cloudIsReady(){return false}
function cloudStatusText(){return 'Local only'}
function cloudLastSyncText(){return 'Not connected'}
function setCloudSyncState(state,error=''){cloudSyncState=state;cloudLastError=error||''}
function setCloudHeader(){}
function cloudPush(){return Promise.resolve(false)}
function cloudLoad(){return Promise.resolve(false)}
function cloudDownloadFromCloud(){return false}
function cloudSyncNow(){return false}
function scheduleCloudPush(){return false}
function initCloud(){return Promise.resolve(false)}
function applyCraigCloudIdentityMerge(){return false}
function cloudAuthModal(){return false}
function isLoginRequired(){return false}
function loggedIn(){return true}
function requireLogin(){return true}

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
 data=data||{};data.items=data.items||[];data.jobs=data.jobs||[];data.history=data.history||[];data.users=data.users||[];data.vans=data.vans||[];data.portalooJobs=data.portalooJobs||[];data.dryHireBookings=Array.isArray(data.dryHireBookings)?data.dryHireBookings:[];data.portalooEquipment=data.portalooEquipment||[];data.furnitureProps=data.furnitureProps||[];data.powerEquipment=data.powerEquipment||[];data.paChillersEquipment=data.paChillersEquipment||[];data.marqueeEquipment=data.marqueeEquipment||[];data.settings=data.settings||{};data.marqueeJobs=data.marqueeJobs||[];data.events=data.events||[];data.tasks=data.tasks||[];data.hours=data.hours||[];data.expenseClaims=Array.isArray(data.expenseClaims)?data.expenseClaims:[];data.vehicleMaintenance=Array.isArray(data.vehicleMaintenance)?data.vehicleMaintenance:[];data.vehicleDefects=Array.isArray(data.vehicleDefects)?data.vehicleDefects:[];cleanupPortalooEventMirrors();data.users.forEach(u=>{u.role=normalizeRole(u.role);delete u.loginEnabled;delete u.pinHash;delete u.authUserId;delete u.cloudOnly;});data.settings.showClosedEventJobs=data.settings.showClosedEventJobs!==false;data.settings.showClosedPortalooJobs=data.settings.showClosedPortalooJobs!==false;data.settings.showClosedHireVehicleBookings=data.settings.showClosedHireVehicleBookings!==false;normalizeStockInventory();data.events.forEach(ensureEventShape);
}
data.portalooJobs=data.portalooJobs||[];data.portalooEquipment=data.portalooEquipment||[];data.furnitureProps=data.furnitureProps||[];data.powerEquipment=data.powerEquipment||[];data.paChillersEquipment=data.paChillersEquipment||[];data.marqueeEquipment=data.marqueeEquipment||[];data.settings=data.settings||{};data.settings.showClosedEventJobs=data.settings.showClosedEventJobs!==false;data.settings.showClosedPortalooJobs=data.settings.showClosedPortalooJobs!==false;data.users.forEach(u=>{u.role=normalizeRole(u.role);delete u.loginEnabled;delete u.pinHash;delete u.authUserId;delete u.cloudOnly;});
function allocationEvent(a){return (data.events||[]).find(z=>String(z.id)===String(a.jobId)||String(z.avJobId)===String(a.jobId))||null}
function allocationSource(a){
 const id=String(a?.jobId??a?.sourceId??'');
 const event=allocationEvent(a);if(event)return {type:'event',record:event};
 const portaloo=(data.portalooJobs||[]).find(z=>String(z.id)===id);if(portaloo)return {type:'portaloo',record:portaloo};
 const dryHire=(data.dryHireBookings||[]).find(z=>String(z.id)===id);if(dryHire)return {type:'dryHire',record:dryHire};
 const job=(data.jobs||[]).find(z=>String(z.id)===id);if(job)return {type:'job',record:job};
 return {type:a?.sourceType||'legacy',record:null};
}
function allocationDate(a){const source=allocationSource(a).record;return source?.date||source?.startDate||source?.collectionDate||a.date||''}
function allocationEndDate(a){const source=allocationSource(a).record;return source?.endDate||source?.returnDate||source?.dueBackDate||a.endDate||allocationDate(a)}
function allocationIsActive(a){
 if(a?.status&&['released','cancelled','returned','complete','closed'].includes(String(a.status).toLowerCase()))return false;
 const source=allocationSource(a),record=source.record;if(!record)return String(a?.jobId)==='legacy';
 const status=String(record.status||'').toLowerCase();
 if(source.type==='event')return status!=='closed'&&status!=='cancelled';
 if(source.type==='portaloo')return !['closed','complete','collected','cancelled'].includes(status);
 if(source.type==='dryHire')return !['returned','complete','closed','cancelled'].includes(status);
 return !['complete','closed','returned','cancelled'].includes(status);
}
function dateRangesOverlap(startA,endA,startB,endB){if(!startA||!startB)return true;const ae=endA||startA,be=endB||startB;return startA<=be&&startB<=ae}
function stockInventoryCollections(){return [data.items,data.portalooEquipment,data.furnitureProps,data.powerEquipment,data.paChillersEquipment,data.marqueeEquipment].filter(Array.isArray)}
function normalizeStockInventory(){stockInventoryCollections().forEach(arr=>arr.forEach(x=>{x.stockCountPending=x.stockCountPending===true;x.totalQty=x.stockCountPending?0:Math.max(1,Number(x.totalQty)||1);x.allocations=Array.isArray(x.allocations)?x.allocations:[];if(x.jobId&&!x.allocations.some(a=>String(a.jobId)===String(x.jobId))){const source=allocationSource({jobId:x.jobId});x.allocations.push({jobId:x.jobId,sourceType:source.type,qty:1,date:source.record?.date||source.record?.startDate||''});}if(x.status==='Out'&&!x.allocations.length&&x.totalQty===1)x.allocations.push({jobId:x.jobId||'legacy',sourceType:'legacy',qty:1,date:''});x.availableQty=x.stockCountPending?0:stockAvailable(x);x.status=x.availableQty>0?'Available':(x.stockCountPending?'Stock count needed':'Out');if(x.allocations.length===1)x.jobId=x.allocations[0].jobId;}));}
function stockUsed(x){return (x.allocations||[]).filter(allocationIsActive).reduce((n,a)=>n+(Number(a.qty)||0),0)}
function stockAvailable(x,date='',excludeJobId='',endDate=''){if(x?.stockCountPending)return 0;const total=Math.max(0,Number(x?.totalQty)||0);const used=(x?.allocations||[]).reduce((n,a)=>{if(excludeJobId&&String(a.jobId)===String(excludeJobId))return n;if(!allocationIsActive(a))return n;const ad=allocationDate(a),ae=allocationEndDate(a);return n+(dateRangesOverlap(date,endDate||date,ad,ae)?Math.max(0,Number(a.qty)||0):0)},0);return Math.max(0,total-used)}
function allocateStock(x,jobId,qty,date='',endDate=''){
 if(!x||!jobId)return false;qty=Math.floor(Number(qty)||0);if(qty<1)return false;
 const source=allocationSource({jobId}),record=source.record;
 date=date||record?.date||record?.startDate||record?.collectionDate||'';
 endDate=endDate||record?.endDate||record?.returnDate||record?.dueBackDate||date;
 if(stockAvailable(x,date,jobId,endDate)<qty)return false;
 x.allocations=x.allocations||[];const a=x.allocations.find(a=>String(a.jobId)===String(jobId));
 if(a){a.qty=(Number(a.qty)||0)+qty;if(date)a.date=date;if(endDate)a.endDate=endDate;a.sourceType=a.sourceType||source.type;a.status='reserved'}
 else x.allocations.push({allocationId:makeId('alloc'),jobId,sourceId:jobId,sourceType:source.type,qty,date,endDate,status:'reserved',createdAt:new Date().toISOString()});
 x.availableQty=stockAvailable(x);x.status=x.availableQty>0?'Available':'Out';x.jobId=x.allocations.length===1?jobId:null;return true;
}
function releaseStock(x,jobId,qty){if(!x?.allocations)return;let a=x.allocations.find(a=>String(a.jobId)===String(jobId));if(!a)return;a.qty=Math.max(0,(Number(a.qty)||0)-Math.max(1,Number(qty)||1));if(a.qty===0){a.status='released';a.releasedAt=new Date().toISOString();x.allocations=x.allocations.filter(z=>z!==a)}x.availableQty=stockAvailable(x);x.status=x.availableQty>0?'Available':'Out';x.jobId=x.allocations.length===1?x.allocations[0].jobId:null;}
function stockUsedForJob(x,jobId){return (x?.allocations||[]).filter(a=>String(a.jobId)===String(jobId)&&allocationIsActive(a)).reduce((n,a)=>n+(Number(a.qty)||0),0)}
window.BackstageAllocationEngine={
 version:1,
 inventory(){return stockInventoryCollections().flat()},
 availability(itemId,date='',endDate='',excludeSourceId=''){const item=this.inventory().find(x=>String(x.id)===String(itemId));return item?stockAvailable(item,date,excludeSourceId,endDate):0},
 reserve(itemId,sourceId,quantity,date='',endDate=''){const item=this.inventory().find(x=>String(x.id)===String(itemId));return item?allocateStock(item,sourceId,quantity,date,endDate):false},
 release(itemId,sourceId,quantity){const item=this.inventory().find(x=>String(x.id)===String(itemId));if(!item)return false;releaseStock(item,sourceId,quantity);return true},
 allocations(itemId){const item=this.inventory().find(x=>String(x.id)===String(itemId));return (item?.allocations||[]).map(a=>({...a}))},
 overlaps:dateRangesOverlap
};
normalizeStockInventory();data.portalooJobs.forEach(j=>{if(!j.what3words&&j.location)j.what3words=j.location;const oldStatus=j.status;if(oldStatus==='Complete'||oldStatus==='Collected')j.status='Closed';else if(['Prep','Loaded','Delivered'].includes(oldStatus))j.status='On Site';else if(!['Booked','On Site','Collect','Closed'].includes(j.status))j.status='Booked';});data.portalooTypes=Array.isArray(data.portalooTypes)?data.portalooTypes:[];data.marqueeJobs=data.marqueeJobs||[];data.marqueeJobs.forEach(j=>{j.status=j.status||'Open';j.progress=j.progress||'Picked';j.userIds=Array.isArray(j.userIds)?j.userIds:[];j.vanIds=Array.isArray(j.vanIds)?j.vanIds:[];j.what3words=j.what3words||'';j.notes=j.notes||'';j.size=j.size||'';});
data.events=data.events||[];
function ensureEventShape(e){
  e.status=e.status||'Open';e.progress=e.progress||'Picked';e.date=e.date||'';e.endDate=e.endDate||e.date||'';e.what3words=e.what3words||'';e.customer=e.customer||{name:'',company:'',phone:'',email:''};
  e.userIds=Array.isArray(e.userIds)?e.userIds:[];e.vanIds=Array.isArray(e.vanIds)?e.vanIds:[];e.notes=e.notes||'';e.photo=e.photo||'';e.avJobId=e.avJobId||null;
  e.sections=e.sections||{};['marquee','portaloo','av','power','furniture'].forEach(k=>{if(!Array.isArray(e.sections[k]))e.sections[k]=[]});e.categoryStatuses=e.categoryStatuses||{};e.equipmentHistory=Array.isArray(e.equipmentHistory)?e.equipmentHistory:[];
  return e;
}
data.events.forEach(ensureEventShape);
function migrateLegacyEvents(){
  const findOrCreate=(name,date)=>{
    let e=data.events.find(x=>x.name===name&&x.date===date&&!x._legacyMerged);
    if(!e){e=ensureEventShape({id:makeId('event'),name,date,status:'Open',progress:'Picked',sections:{marquee:[],portaloo:[],av:[],power:[],furniture:[],paChillers:[]}});e._legacyMerged=true;data.events.push(e)}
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
function crewUsers(){const activeUser=currentUser();return data.users.filter(u=>!u.cloudOnly&&(!u.authUserId||(activeUser&&String(u.id)===String(activeUser.id))))}
function normalizeRole(role){const r=String(role||'crew').toLowerCase().replace(/[- ]/g,'_');if(r==='admin'||r==='director'||r==='administrator')return 'director';if(['manager','senior','seniorcrew','senior_crew','operations_manager'].includes(r))return 'seniorCrew';if(['supervisor','warehouse','driver','crew'].includes(r))return r;return r||'crew'}
function roleLabel(role){const r=normalizeRole(role);return ({director:'Director',seniorCrew:'Senior Crew',supervisor:'Supervisor',warehouse:'Warehouse',driver:'Driver',crew:'Crew'})[r]||String(role||'Crew').replace(/[_-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase())}
function isDirector(){return normalizeRole(currentUser()?.role)==='director'}
function isSeniorCrew(){const r=normalizeRole(currentUser()?.role);return r==='seniorCrew'||r==='director'}
function canDeleteJobs(){return isSeniorCrew()}
function canViewCrewHours(){return isDirector()}
function requireDirector(action='perform this action'){if(!isDirector()){alert(`Director access required to ${action}.`);return false}return true}
function requireJobDelete(){if(!canDeleteJobs()){alert('Only Senior Crew or the Director can delete jobs.');return false}return true}
function requireTaskDelete(){if(!canDeleteJobs()){alert('Only Senior Crew or the Director can delete tasks.');return false}return true}
window.backstageBobUser=undefined;
function currentUser(){return typeof window.backstageCurrentUser==='function'?window.backstageCurrentUser():({id:'local-system',name:'Local Administrator',role:'administrator',systemAdmin:true});} function currentUserName(){return currentUser()?.name||'System'}
function logActivity(entry){data.history.push(Object.assign({},entry,{crewId:currentUser()?.id||null,crew:currentUserName()}))}
function sha256Hex(text){return crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)).then(buf=>Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join(''))}
function showLoginOverlay(){return false}
function save(){persistMainData();if(cloudIsReady())cloudDirty=true;scheduleCloudPush();return mainDataStorageAvailable}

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

function pad2(n){return String(n).padStart(2,'0')}
function dateKeyLocal(d){return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`}
function payPeriodFor(dateStr){const d=new Date(`${dateStr}T12:00:00`);let endYear=d.getFullYear(),endMonth=d.getMonth(),day=d.getDate();if(day<27){endMonth-=1;if(endMonth<0){endMonth=11;endYear--}}const start=new Date(endYear,endMonth,27,12);const end=new Date(endYear,endMonth+1,26,12);return {start:dateKeyLocal(start),end:dateKeyLocal(end),key:dateKeyLocal(start)+'_'+dateKeyLocal(end)}}
function currentPayPeriod(){return payPeriodFor(dateKeyLocal(new Date()))}
function minutesForHourEntry(x){if(Array.isArray(x.segments)&&x.segments.length)return x.segments.reduce((n,s)=>n+minutesBetweenTimes(s.start,s.finish),0);if(x.minutes!=null)return Math.max(0,Number(x.minutes)||0);if(!x.start||!x.finish)return 0;const [sh,sm]=x.start.split(':').map(Number),[fh,fm]=x.finish.split(':').map(Number);let a=sh*60+sm,b=fh*60+fm;if(b<=a)b+=1440;return Math.max(0,b-a)}
function minutesBetweenTimes(a,b){if(!a||!b)return 0;const [ah,am]=a.split(':').map(Number),[bh,bm]=b.split(':').map(Number);let x=ah*60+am,y=bh*60+bm;if(y<=x)y+=1440;return Math.max(0,y-x)} function formatHours(mins){const m=Math.max(0,Math.round(Number(mins)||0));return `${Math.floor(m/60)}h ${pad2(m%60)}m`}
function weekBounds(dateStr){const d=new Date(`${dateStr}T12:00:00`);const day=d.getDay()||7;const monday=new Date(d);monday.setDate(d.getDate()-(day-1));const sunday=new Date(monday);sunday.setDate(monday.getDate()+6);return {start:dateKeyLocal(monday),end:dateKeyLocal(sunday)}}
function hourJobOptions(selected,dateStr){
 const events=(data.events||[]).map(j=>({value:`JOB:${j.id}`,label:`🎪 Event • ${j.name}${['Complete','Closed'].includes(j.status)?' (Completed)':''}`}));
 const portaloos=(data.portalooJobs||[]).map(j=>({value:`PORTALOO:${j.id}`,label:`🚻 Portaloo • ${j.name||j.customerName||j.site||'Portaloo job'}${['Complete','Closed','Collected'].includes(j.status)?' (Completed)':''}`}));
 const tasks=(data.tasks||[]).map(t=>({value:`TASK:${t.id}`,label:`🔧 Task • ${t.title||t.name||'Untitled task'}${t.status==='Complete'?' (Completed)':''}`}));
 return [...events,...portaloos,...tasks].map(j=>`<option value="${esc(j.value)}" ${selected===j.value?'selected':''}>${esc(j.label)}</option>`).join('');
}
function hourWorkLabel(x){if(Array.isArray(x.jobs)&&x.jobs.length)return x.jobs.map(ref=>{if(ref.startsWith('JOB:'))return (data.events||[]).find(j=>j.id===ref.slice(4))?.name||'Event';if(ref.startsWith('PORTALOO:')){const j=(data.portalooJobs||[]).find(j=>j.id===ref.slice(9));return j?.name||j?.customerName||j?.site||'Portaloo job'}if(ref.startsWith('TASK:')){const t=(data.tasks||[]).find(t=>t.id===ref.slice(5));return t?.title||t?.name||'Task'}return ref.startsWith('OTHER:manual:')?ref.slice(13):ref.replace('OTHER:','')}).join(' · ');if(x.jobId){const j=(data.events||[]).find(e=>e.id===x.jobId);if(j)return j.name}if(x.portalooJobId){const j=(data.portalooJobs||[]).find(e=>e.id===x.portalooJobId);if(j)return j.name||j.customerName||j.site||'Portaloo job'}if(x.taskId){const t=(data.tasks||[]).find(e=>e.id===x.taskId);if(t)return t.title||t.name||'Task'}return x.work||'Other work'}
function wageRateFor(u,type){const w=ensureWageSettings(u)||{};return type==='enhanced1'?Number(w.enhanced1Rate)||Number(w.standardRate)||0:type==='enhanced2'?Number(w.enhanced2Rate)||Number(w.standardRate)||0:Number(w.standardRate)||0}
function hourRateTypeLabel(t){return t==='enhanced1'?'Enhanced Rate 1':t==='enhanced2'?'Enhanced Rate 2':'Standard Rate'}
function hourRateForEntry(x){if(x.rateSnapshot!=null)return Number(x.rateSnapshot)||0;const u=(data.users||[]).find(y=>y.id===x.userId);return wageRateFor(u,x.rateType||'standard')}
function money(n){return `£${Number(n||0).toFixed(2)}`}
function wageForEntry(x){if(Array.isArray(x.segments)&&x.segments.length)return x.segments.reduce((n,s)=>n+minutesBetweenTimes(s.start,s.finish)/60*(Number(s.rateSnapshot)||hourRateForEntry({...x,rateType:s.rateType})),0);return minutesForHourEntry(x)/60*hourRateForEntry(x)}
function paySummary(u,p){const rows=(data.hours||[]).filter(x=>x.userId===u.id&&x.date>=p.start&&x.date<=p.end);const gross=rows.reduce((a,x)=>a+wageForEntry(x),0);const taxPercent=Math.max(0,Math.min(100,Number(ensureWageSettings(u)?.taxPercent)||0));const tax=gross*(taxPercent/100);const overtimeMinutes=rows.reduce((a,x)=>a+(Array.isArray(x.segments)&&x.segments.length?x.segments.filter(s=>['enhanced1','enhanced2'].includes(s.rateType)).reduce((n,s)=>n+minutesBetweenTimes(s.start,s.finish),0):(['enhanced1','enhanced2'].includes(x.rateType)?minutesForHourEntry(x):0)),0);return {rows,gross,tax,taxPercent,net:Math.max(0,gross-tax),minutes:rows.reduce((a,x)=>a+minutesForHourEntry(x),0),overtimeMinutes}}
function crewAvatarSVG(u,size=42){const initials=String(u?.name||'Crew').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase()||'C';return `<span class="crew-avatar-initials" style="width:${size}px;height:${size}px">${esc(initials)}</span>`}
function holidayUsed(u,excludeId=''){const year=Number(u?.holidayAllowanceYear)||new Date().getFullYear();return (data.hours||[]).filter(x=>x.userId===u?.id&&x.work==='Day Off'&&x.id!==excludeId&&String(x.date||'').slice(0,4)===String(year)).length}
function holidayRemaining(u){const allowance=Math.max(0,Math.floor(Number(u?.holidayAllowance)||0));return Math.max(0,allowance-holidayUsed(u))}
function openAvatarPicker(){const u=currentUser();if(!u)return;openModal(`<h2>Crew profile</h2><p class="muted">Profile pictures are disabled in this lightweight build. Crew initials are shown instead.</p><button class="secondary" onclick="openCrewProfile()">Back to My Profile</button>`)}
function setCrewHead(){openAvatarPicker()}
function setAvatarPart(){openAvatarPicker()}
function openCrewProfile(){const u=currentUser();if(!u)return showLoginOverlay();try{ensureWageSettings(u);returnToProfileOnClose=false;openModal(`<div class="profile-title-row"><button class="profile-gear" aria-label="Wage setup" title="Wage setup" onclick="openWageSetup()">⚙️</button><button type="button" class="profile-beard-icon" title="Choose crew icon" aria-label="Choose crew icon" onclick="openAvatarPicker()">${crewAvatarSVG(u)}</button><div><h2 style="margin:0">${esc(u.name)}</h2><div class="muted">Personal profile • ${esc(roleLabel(u.role))}</div></div></div><div class="profile-section"><h3>⏱️ My Hours</h3><p class="muted">View and manage your current pay-period timesheet, overtime and earnings.</p><button onclick="openHoursTracker()">My Hours</button></div><div class="profile-section"><h3>📁 My Documents</h3><p class="muted">Upload certificates, right-to-work evidence, driving licences and qualifications.</p><button onclick="openMyDocuments()">My Documents</button></div>`)}catch(err){console.error('My Profile failed:',err);returnToProfileOnClose=false;openModal(`<div class="profile-title-row"><button class="profile-gear" aria-label="Wage setup" onclick="openWageSetup()">⚙️</button><div class="profile-beard-icon">${crewAvatarSVG(u)}</div><div><h2 style="margin:0">${esc(u.name||'Crew')}</h2><div class="muted">Personal profile • ${esc(roleLabel(u.role))}</div></div></div><div class="card"><h3>My Profile</h3><p class="muted">Your crew profile is ready. Hours and personal documents are available below.</p><div class="actions"><button onclick="openHoursTracker()">My Hours</button><button onclick="openMyDocuments()">My Documents</button><button class="secondary" onclick="openWageSetup()">Wage Setup</button></div></div>`);}}
function openWageSetup(){const u=currentUser();if(!u)return showLoginOverlay();const w=ensureWageSettings(u);returnToProfileOnClose=true;openModal(`<h2>⚙️ Wage Setup</h2><p class="muted">Set the three hourly rates and the tax percentage used for the 27th → 26th pay period.</p><label>Standard Rate (£/hour)</label><input id="w_standard" type="number" min="0" step="0.01" value="${w.standardRate.toFixed(2)}"><label>Enhanced Rate 1 (£/hour)</label><input id="w_enh1" type="number" min="0" step="0.01" value="${w.enhanced1Rate.toFixed(2)}"><label>Enhanced Rate 2 (£/hour)</label><input id="w_enh2" type="number" min="0" step="0.01" value="${w.enhanced2Rate.toFixed(2)}"><label>Tax deduction (%)</label><input id="w_tax" type="number" min="0" max="100" step="0.01" value="${w.taxPercent.toFixed(2)}"><p class="small muted">Tax is calculated as a percentage of gross pay for the current pay period.</p><button onclick="saveWageSetup()">Save Wage Setup</button>`)}

function saveWageSetup(){const u=currentUser();if(!u)return;const std=Math.max(0,Number(v('w_standard'))||0),e1=Math.max(0,Number(v('w_enh1'))||0),e2=Math.max(0,Number(v('w_enh2'))||0),tax=Math.max(0,Math.min(100,Number(v('w_tax'))||0));if(!std||!e1||!e2)return alert('Enter all three hourly rates.');u.wageSettings={standardRate:std,enhanced1Rate:e1,enhanced2Rate:e2,taxPercent:tax};save();returnToProfileOnClose=false;closeModal();openCrewProfile()}
function hoursJobCard(vv,title,meta,icon,selected=false,done=false){return `<label class="hours-job-card ${selected?'selected':''}"><input type="checkbox" name="h_jobs" value="${esc(vv)}" ${selected?'checked':''} onchange="this.closest('.hours-job-card').classList.toggle('selected',this.checked);if(document.getElementById('h_detailed')?.checked)renderHoursAllocations()"><span class="hours-job-icon">${icon}</span><span class="hours-job-copy"><b>${esc(title)}</b><small>${esc(meta||'')}</small></span>${done?'<em>Completed</em>':''}<span class="hours-job-tick">✓</span></label>`}
function hoursJobCardsHtml(selected=[]){const chosen=new Set(selected),today=dateKeyLocal(new Date()),ago=dateKeyLocal(new Date(Date.now()-7*86400000)),events=data.events||[],portals=data.portalooJobs||[],tasks=data.tasks||[];const card=(v,t,m,i,d=false)=>hoursJobCard(v,t,m,i,chosen.has(v),d);const openE=events.filter(j=>!['Complete','Closed','Completed'].includes(j.status)),recent=events.filter(j=>['Complete','Closed','Completed'].includes(j.status)).filter(j=>{const end=j.endDate||j.date||'';return end&&end>=ago&&end<=today}),openP=portals.filter(j=>!['Complete','Closed','Collected','Completed'].includes(j.status)),openT=tasks.filter(t=>!['Complete','Closed','Completed'].includes(t.status));return `<div class="hours-job-groups"><h4>🎪 Open event jobs</h4>${openE.map(j=>card('JOB:'+j.id,j.name||'Event',j.startDate||j.date||'Open event','🎪')).join('')||'<p class="small muted">No open event jobs.</p>'}<h4>🚻 Portaloo jobs</h4>${openP.map(j=>card('PORTALOO:'+j.id,j.name||j.customerName||j.site||'Portaloo job',j.status||'Open','🚻')).join('')||'<p class="small muted">No open Portaloo jobs.</p>'}<h4>🔧 Tasks</h4>${openT.map(t=>card('TASK:'+t.id,t.title||t.name||'Task',t.due?'Due '+t.due:t.details||'Task','🔧')).join('')||'<p class="small muted">No open tasks.</p>'}<details class="hours-completed-jobs"><summary>Completed event jobs <small>Ended within the last 7 days</small></summary>${recent.map(j=>card('JOB:'+j.id,j.name||'Event','Ended '+(j.endDate||j.date),'🎪',true)).join('')||'<p class="small muted">No recently completed events.</p>'}</details><h4>Other work</h4>${[['warehouse','Warehouse'],['portaloo','General Portaloo work'],['sick','Sick Day']].map(([k,n])=>card('OTHER:'+k,n,'General work','＋')).join('')}<label class="hours-job-card"><input id="h_other_toggle" type="checkbox" onchange="document.getElementById('h_other_text').style.display=this.checked?'block':'none'"><span class="hours-job-icon">✏️</span><span class="hours-job-copy"><b>Other</b><small>Manually enter work</small></span></label><input id="h_other_text" placeholder="Describe other work" style="display:none"></div>`}
function hoursSegmentHtml(s={},i=0){const u=currentUser(),r=s.rateType||'standard';return `<div class="hours-rate-segment"><div class="hours-segment-heading"><b>Pay-rate period ${i+1}</b>${i?'<button type="button" class="secondary" onclick="this.parentElement.parentElement.remove();renumberHoursSegments()">Remove</button>':''}</div><div class="hours-segment-fields"><label>Start<input type="time" class="h_seg_start" value="${esc(s.start||(i?'17:00':'08:00'))}"></label><label>Finish<input type="time" class="h_seg_finish" value="${esc(s.finish||(i?'20:00':'17:00'))}"></label></div><label>Pay rate<select class="h_seg_rate"><option value="standard" ${r==='standard'?'selected':''}>Standard Rate • ${money(wageRateFor(u,'standard'))}/hr</option><option value="enhanced1" ${r==='enhanced1'?'selected':''}>Enhanced Rate 1 • ${money(wageRateFor(u,'enhanced1'))}/hr</option><option value="enhanced2" ${r==='enhanced2'?'selected':''}>Enhanced Rate 2 • ${money(wageRateFor(u,'enhanced2'))}/hr</option></select></label></div>`}
function addHoursRateSegment(){const w=document.getElementById('h_segments');if(w){const n=w.querySelectorAll('.hours-rate-segment').length;w.insertAdjacentHTML('beforeend',hoursSegmentHtml({},n));renumberHoursSegments()}}
function renumberHoursSegments(){document.querySelectorAll('.hours-segment-heading b').forEach((e,i)=>e.textContent='Pay-rate period '+(i+1))}
function renderHoursAllocations(){const w=document.getElementById('h_detailed_wrap');if(!w)return;w.innerHTML=[...document.querySelectorAll('input[name="h_jobs"]:checked')].map(c=>`<div class="hours-allocation-row" data-ref="${esc(c.value)}"><b>${esc(c.closest('.hours-job-card').querySelector('b').textContent)}</b><label>From<input class="h_alloc_start" type="time" value="08:00"></label><label>To<input class="h_alloc_finish" type="time" value="17:00"></label></div>`).join('')||'<p class="small muted">Select jobs above to allocate their time.</p>'}
function toggleHoursDetailed(){const w=document.getElementById('h_detailed_wrap');if(w){w.style.display=document.getElementById('h_detailed').checked?'block':'none';if(w.style.display==='block')renderHoursAllocations()}}
function addHourEntry(existingId,presetDate){const u=currentUser();if(!u)return showLoginOverlay();const x=existingId?(data.hours||[]).find(h=>h.id===existingId):null;if(x&&x.userId!==u.id)return;if(x&&x.status==='Submitted')return alert('This entry has already been submitted.');const date=x?.date||presetDate||dateKeyLocal(new Date()),segs=x?.segments?.length?x.segments:[{start:x?.start||'08:00',finish:x?.finish||'17:00',rateType:x?.rateType||'standard'}];returnToProfileOnClose=false;openModal(`<h2>${x?'Edit':'Add'} Shift</h2><label>Date</label><input lang="en-GB" id="h_date" type="date" value="${esc(date)}"><h3>Pay-rate periods</h3><div id="h_segments">${segs.map(hoursSegmentHtml).join('')}</div><button class="secondary" onclick="addHoursRateSegment()">＋ Add pay-rate period</button><p class="small muted">One continuous shift, with different rates if needed.</p><h3>Jobs worked on</h3><p class="small muted">Select multiple jobs. Completed events remain selectable for seven days after their end date.</p>${hoursJobCardsHtml(x?.jobs||[])}<label><input type="checkbox" id="h_detailed" ${x?.allocations?.length?'checked':''} onchange="toggleHoursDetailed()"> Track exact time spent on each job</label><div id="h_detailed_wrap" style="display:${x?.allocations?.length?'block':'none'}">${(x?.allocations||[]).map(o=>`<div class="hours-allocation-row" data-ref="${esc(o.jobRef)}"><b>${esc(o.label)}</b><label>From<input class="h_alloc_start" type="time" value="${esc(o.start)}"></label><label>To<input class="h_alloc_finish" type="time" value="${esc(o.finish)}"></label></div>`).join('')}</div><label><input type="checkbox" id="h_dayoff" ${x?.work==='Day Off'?'checked':''}> Day Off</label><div class="actions"><button class="secondary" onclick="closeModal()">Cancel</button><button onclick="saveHourEntry('${x?.id||''}')">Save shift</button></div>`);if(x?.allocations?.length)toggleHoursDetailed()}
function saveHourEntry(id){const u=currentUser();if(!u)return;const date=v('h_date');if(!date)return alert('Select a date.');const existing=id?data.hours.find(h=>h.id===id):null,dayOff=!!document.getElementById('h_dayoff')?.checked;if(dayOff&&existing?.work!=='Day Off'&&holidayRemaining(u)<=0)return alert('No holiday allowance remaining.');const segments=[...document.querySelectorAll('#h_segments .hours-rate-segment')].map(e=>{const start=e.querySelector('.h_seg_start').value,finish=e.querySelector('.h_seg_finish').value,rateType=e.querySelector('.h_seg_rate').value;return {start,finish,minutes:minutesBetweenTimes(start,finish),rateType,rateSnapshot:wageRateFor(u,rateType)}});if(!dayOff&&(!segments.length||segments.some(s=>!s.start||!s.finish||s.minutes<=0)))return alert('Enter valid times for each pay-rate period.');const ordered=segments.slice().sort((a,b)=>a.start.localeCompare(b.start));for(let i=1;i<ordered.length;i++)if(ordered[i].start<ordered[i-1].finish)return alert('Pay-rate periods cannot overlap.');const jobs=[...document.querySelectorAll('input[name="h_jobs"]:checked')].map(e=>e.value),manual=document.getElementById('h_other_toggle')?.checked?(v('h_other_text')||'').trim():'';if(manual)jobs.push('OTHER:manual:'+manual);if(!dayOff&&!jobs.length)return alert('Select at least one job or work type.');let allocations=[];if(document.getElementById('h_detailed')?.checked){allocations=[...document.querySelectorAll('.hours-allocation-row')].map(r=>({jobRef:r.dataset.ref,label:r.querySelector('b').textContent,start:r.querySelector('.h_alloc_start').value,finish:r.querySelector('.h_alloc_finish').value,minutes:minutesBetweenTimes(r.querySelector('.h_alloc_start').value,r.querySelector('.h_alloc_finish').value)}));if(allocations.some(a=>!a.start||!a.finish||a.minutes<=0)||allocations.reduce((n,a)=>n+a.minutes,0)>segments.reduce((n,s)=>n+s.minutes,0))return alert('Check job allocations. Their combined time cannot exceed the shift.');}if(dayOff)segments.length=0;const total=segments.reduce((n,s)=>n+s.minutes,0),first=segments[0]||{start:'',finish:'',rateType:'standard',rateSnapshot:0},row={id:id||makeId('hours'),userId:u.id,date,start:first.start,finish:segments.at(-1)?.finish||first.finish,minutes:total,segments,jobs,allocations,jobId:'',portalooJobId:'',taskId:'',work:dayOff?'Day Off':'',rateType:first.rateType,rateSnapshot:first.rateSnapshot,status:existing?.status||'Draft',createdAt:existing?.createdAt||new Date().toISOString()};if(id){const i=data.hours.findIndex(h=>h.id===id);if(i>=0)data.hours[i]=row}else data.hours.push(row);save();returnToProfileOnClose=false;closeModal();openHoursTracker()}

function periodFromKey(key){const [start,end]=String(key||'').split('_');return start&&end?{start,end,key}:null}
function previousSubmittedPeriods(u,currentKey){const map=new Map();(data.hours||[]).filter(x=>x.userId===u.id&&x.status==='Submitted').forEach(x=>{const p=payPeriodFor(x.date);if(p.key===currentKey)return;map.set(p.key,p)});return [...map.values()].sort((a,b)=>b.start.localeCompare(a.start))}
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

function hoursPrivacyKey(u){return 'backstage_hours_money_hidden_'+(u?.id||'guest')}
function hoursMoneyHidden(u){try{return localStorage.getItem(hoursPrivacyKey(u))!=='false'}catch(e){return true}}
function setHoursMoneyPrivacy(hidden){const u=currentUser();if(!u)return;try{localStorage.setItem(hoursPrivacyKey(u),hidden?'true':'false')}catch(e){}renderHoursPage(u,currentPayPeriod(),false)}
function hoursMoney(value,u){return hoursMoneyHidden(u)?'<span class="hours-money-blur" aria-label="Money hidden">£••••••</span>':money(value)}
function hoursPeriodTotals(u,start,end){
 const rows=(data.hours||[]).filter(x=>x.userId===u.id&&x.date>=start&&x.date<=end);
 const overtimeMinutes=rows.reduce((a,x)=>a+(Array.isArray(x.segments)&&x.segments.length?x.segments.filter(s=>['enhanced1','enhanced2'].includes(s.rateType)).reduce((n,s)=>n+minutesBetweenTimes(s.start,s.finish),0):(['enhanced1','enhanced2'].includes(x.rateType)?minutesForHourEntry(x):0)),0);
 const overtimeGross=rows.reduce((a,x)=>a+(Array.isArray(x.segments)&&x.segments.length?x.segments.filter(s=>['enhanced1','enhanced2'].includes(s.rateType)).reduce((n,s)=>n+minutesBetweenTimes(s.start,s.finish)/60*(Number(s.rateSnapshot)||wageRateFor(u,s.rateType)),0):(['enhanced1','enhanced2'].includes(x.rateType)?wageForEntry(x):0)),0);
 return {rows,minutes:rows.reduce((a,x)=>a+minutesForHourEntry(x),0),gross:rows.reduce((a,x)=>a+wageForEntry(x),0),overtimeMinutes,overtimeGross};
}
function hoursHistoryPeriods(u){
 const map=new Map();(data.hours||[]).filter(x=>x.userId===u.id).forEach(x=>{const p=payPeriodFor(x.date);map.set(p.key,p)});
 return [...map.values()].sort((a,b)=>b.start.localeCompare(a.start));
}
function hoursDashboardHtml(u,p=currentPayPeriod()){
 const hidden=hoursMoneyHidden(u),period=hoursPeriodTotals(u,p.start,p.end),year=hoursPeriodTotals(u,`${new Date().getFullYear()}-01-01`,`${new Date().getFullYear()}-12-31`);
 const moneyValue=n=>hidden?'<span class="hours-money-blur">£••••••</span>':money(n);
 return `<section class="hours-dashboard">
 <div class="section-head"><div><h3 style="margin:0">Pay summary</h3><div class="small muted">Selected pay period • 27th to 26th</div></div><button class="secondary hours-privacy-toggle" onclick="setHoursMoneyPrivacy(${hidden?'false':'true'})">${hidden?'👁️ Show money':'🔒 Hide money'}</button></div>
 
 <div class="hours-counter-grid">
 <div class="profile-stat"><span>Period earnings</span><b>${moneyValue(period.gross)}</b></div><div class="profile-stat"><span>Yearly earnings</span><b>${moneyValue(year.gross)}</b></div>
 <div class="profile-stat"><span>Period hours</span><b>${formatHours(period.minutes)}</b></div><div class="profile-stat"><span>Yearly hours</span><b>${formatHours(year.minutes)}</b></div>
 <div class="profile-stat"><span>Overtime (period)</span><b>${formatHours(period.overtimeMinutes)} <small>${moneyValue(period.overtimeGross)}</small></b></div>
 <div class="profile-stat"><span>Overtime (year)</span><b>${formatHours(year.overtimeMinutes)} <small>${moneyValue(year.overtimeGross)}</small></b></div>
 </div></section>`;
}
function hoursHistoryHtml(u){
 const periods=hoursHistoryPeriods(u),hidden=hoursMoneyHidden(u);
 return `<section class="hours-history"><div class="section-head"><div><h3 style="margin:0">Pay History</h3><div class="small muted">Browse every pay period, newest first</div></div></div>
 <div class="hours-history-tools"><input id="hoursHistorySearch" type="search" placeholder="Search pay periods…" oninput="filterHoursHistory()"><select id="hoursHistoryYear" onchange="filterHoursHistory()"><option value="">All years</option>${[...new Set(periods.map(p=>p.start.slice(0,4)))].sort().reverse().map(y=>`<option value="${y}">${y}</option>`).join('')}</select></div>
 <div id="hoursHistoryList">${hoursHistoryRowsHtml(u,periods,hidden)}</div></section>`;
}
function hoursHistoryRowsHtml(u,periods,hidden){
 if(!periods.length)return '<div class="empty">No previous pay periods recorded yet.</div>';
 const moneyText=n=>hidden?'<span class="hours-money-blur">£••••••</span>':money(n);
 return periods.map(p=>{const s=paySummary(u,p),isCurrent=p.key===currentPayPeriod().key,submitted=s.rows.length&&s.rows.every(x=>x.status==='Submitted'),status=isCurrent?'Current':submitted?'Submitted':'Saved';return `<button class="hours-history-row ${isCurrent?'current':''}" data-period="${p.key}" data-year="${p.start.slice(0,4)}" data-search="${(p.start+' '+p.end+' '+status).toLowerCase()}" onclick="openTimesheetPeriod('${p.key}')"><span class="hours-history-icon">▦</span><span class="hours-history-copy"><b>${p.start.slice(8,10)} ${new Date(p.start+'T12:00:00').toLocaleDateString('en-GB',{month:'short',year:'numeric'})} – ${p.end.slice(8,10)} ${new Date(p.end+'T12:00:00').toLocaleDateString('en-GB',{month:'short',year:'numeric'})}</b><small>${formatHours(s.minutes)} · OT ${formatHours(s.overtimeMinutes)}</small></span><span class="hours-history-meta"><em class="${isCurrent?'current':submitted?'approved':'saved'}">${status}</em><b>${moneyText(s.gross)}</b></span><span>›</span></button>`}).join('');
}
function filterHoursHistory(){
 const q=(document.getElementById('hoursHistorySearch')?.value||'').toLowerCase(),year=document.getElementById('hoursHistoryYear')?.value||'';
 document.querySelectorAll('#hoursHistoryList .hours-history-row').forEach(row=>{row.style.display=(!q||row.dataset.search.includes(q))&&(!year||row.dataset.year===year)?'grid':'none'});
}
function hoursTimesheetHtml(u,p,isPrevious=false){
 const rows=(data.hours||[]).filter(x=>x.userId===u.id&&x.date>=p.start&&x.date<=p.end).slice().sort((a,b)=>(b.date+b.start).localeCompare(a.date+a.start));
 const sum=paySummary(u,p),submitted=rows.length&&rows.every(x=>x.status==='Submitted'),days={};
 rows.forEach(x=>(days[x.date]||(days[x.date]=[])).push(x));
 const dayBlocks=Object.entries(days).sort((a,b)=>b[0].localeCompare(a[0])).map(([date,rs])=>{
  const entries=rs.map(x=>{const edit=x.status!=='Submitted'?`<button class="secondary timesheet-edit" onclick="addHourEntry('${x.id}')">Edit</button>`:'';const main=x.work==='Day Off'?'<b>🏖️ Day Off</b>':`<b>${esc(x.start)} <span class="time-arrow">→</span> ${esc(x.finish)}</b>`;const rateText=Array.isArray(x.segments)&&x.segments.length?x.segments.map(s=>`${s.start}–${s.finish} ${hourRateTypeLabel(s.rateType)}`).join(' / '):hourRateTypeLabel(x.rateType||'standard');const sub=x.work==='Day Off'?esc(hourWorkLabel(x)):`${esc(hourWorkLabel(x))} • ${esc(rateText)}`;const amount=x.work==='Day Off'?'':`<div>${formatHours(minutesForHourEntry(x))}</div><div class="small">${hoursMoney(wageForEntry(x),u)}</div>`;return `<div class="timesheet-entry"><div class="timesheet-entry-main">${main}<div class="small">${sub}</div></div><div class="timesheet-entry-hours">${amount}</div>${edit}</div>`}).join('');
  return `<div class="timesheet-day"><div class="timesheet-day-head"><b>${new Date(date+'T12:00:00').toLocaleDateString('en-GB',{weekday:'short',day:'2-digit',month:'long',year:'numeric'})}</b><button class="secondary" onclick="addHourEntry('', '${date}')">＋ Add job</button></div>${entries}</div>`;
 }).join('');
 const submitBlock=!isPrevious&&rows.length&&!submitted?`<div class="timesheet-submit"><button class="green" style="width:100%" onclick="submitHoursPeriod()">Submit Pay Period</button><div class="small muted">Once submitted, you will not be able to amend these hours.</div></div>`:'';
 const addBlock=`<div class="actions timesheet-top-actions"><button onclick="addHourEntry()">＋ Add Hours</button></div>`;
 const hidden=hoursMoneyHidden(u);
 return `<div class="timesheet-header"><div><h2 style="margin:0">⏱️ ${isPrevious?'Pay Period Details':'My Timesheet'}</h2><div class="muted">${p.start.slice(8,10)}/${p.start.slice(5,7)}/${p.start.slice(0,4)} → ${p.end.slice(8,10)}/${p.end.slice(5,7)}/${p.end.slice(0,4)}</div></div><span class="period-pill">${isPrevious?(submitted?'SUBMITTED':'SAVED'):(submitted?'SUBMITTED':'DRAFT')}</span></div>
 ${addBlock}<div class="timesheet-list">${dayBlocks||'<div class="empty">No hours recorded for this pay period.</div>'}</div>${submitBlock}`;
}
function setHoursTab(tab){
 const u=currentUser();if(!u)return;
 const p=window.backstageSelectedPayPeriod||currentPayPeriod();
 window.backstageHoursTab=tab;
 renderHoursPage(u,p,tab==='history'?false:(p.key!==currentPayPeriod().key));
}
function hoursPeriodNavigatorHtml(p){const current=currentPayPeriod(),isCurrent=p.key===current.key,rows=(data.hours||[]).filter(x=>x.userId===currentUser()?.id&&x.date>=p.start&&x.date<=p.end),status=isCurrent?'CURRENT':rows.length&&rows.every(x=>x.status==='Submitted')?'SUBMITTED':'SAVED',fmt=d=>new Date(d+'T12:00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});return `<div class="hours-period-nav" ontouchstart="hoursSwipeStart(event)" ontouchend="hoursSwipeEnd(event)"><button class="hours-period-arrow" onclick="moveHoursPeriod(-1)" aria-label="Previous pay period">‹</button><div class="hours-period-title"><small>PAY PERIOD</small><b>${fmt(p.start)} – ${fmt(p.end)}</b><em class="${isCurrent?'current':''}">${status}</em></div><button class="hours-period-arrow" onclick="moveHoursPeriod(1)" aria-label="Next pay period" ${isCurrent?'disabled':''}>›</button></div>`}
function moveHoursPeriod(dir){const u=currentUser();if(!u)return;const p=window.backstageSelectedPayPeriod||currentPayPeriod(),d=new Date(p.start+'T12:00:00');d.setMonth(d.getMonth()+Number(dir));d.setDate(27);const next=payPeriodFor(dateKeyLocal(d)),now=currentPayPeriod();window.backstageSelectedPayPeriod=next.start>now.start?now:next;renderHoursPage(u,window.backstageSelectedPayPeriod,window.backstageSelectedPayPeriod.key!==now.key)}
function hoursSwipeStart(e){window.backstageHoursTouchX=e.changedTouches?.[0]?.clientX||0}
function hoursSwipeEnd(e){const x=e.changedTouches?.[0]?.clientX||0,d=x-(window.backstageHoursTouchX||0);if(Math.abs(d)>65)moveHoursPeriod(d<0?-1:1)}
function renderHoursPage(u,p,isPrevious=false){const el=document.getElementById('hours');if(!el)return;const selected=window.backstageSelectedPayPeriod||p||currentPayPeriod();window.backstageSelectedPayPeriod=selected;const old=selected.key!==currentPayPeriod().key;el.innerHTML=`<div class="card">${hoursPeriodNavigatorHtml(selected)}${hoursDashboardHtml(u,selected)}${hoursTimesheetHtml(u,selected,old)}<div class="actions" style="margin-top:16px"><button class="secondary" onclick="openCrewProfile()">← My Profile</button></div></div>`}
function openHoursTracker(){const u=currentUser();if(!u)return showLoginOverlay();returnToProfileOnClose=false;closeModal();window.backstageHoursTab='timesheet';window.backstageSelectedPayPeriod=currentPayPeriod();showPage('hours');renderHoursPage(u,currentPayPeriod(),false)}
function openTimesheetPeriod(key){const u=currentUser();if(!u)return;const p=periodFromKey(key);if(!p)return;window.backstageSelectedPayPeriod=p;returnToProfileOnClose=false;closeModal();showPage('hours');renderHoursPage(u,p,true)}

function submitHoursPeriod(){const u=currentUser(),p=window.backstageSelectedPayPeriod||currentPayPeriod();const rows=data.hours.filter(x=>x.userId===u.id&&x.date>=p.start&&x.date<=p.end&&x.status!=='Submitted');if(!rows.length)return;openModal(`<h2>Submit Pay Period?</h2><p>You are about to submit <b>${rows.length} time entries</b> for <b>${p.start}</b> to <b>${p.end}</b>.</p><div class="profile-stat"><span>Hours</span><b>${formatHours(rows.reduce((a,x)=>a+minutesForHourEntry(x),0))}</b></div><p class="muted" style="margin-top:12px">⚠️ Once submitted, these hours <b>cannot be amended</b> by you. Please check your dates, times, jobs and pay rates before submitting.</p><div class="actions" style="margin-top:16px"><button class="secondary" onclick="openHoursTracker()">Go Back</button><button class="green" onclick="confirmSubmitHoursPeriod()">Yes, Submit Pay Period</button></div>`)}
function confirmSubmitHoursPeriod(){const u=currentUser(),p=currentPayPeriod();const rows=data.hours.filter(x=>x.userId===u.id&&x.date>=p.start&&x.date<=p.end&&x.status!=='Submitted');if(!rows.length)return openHoursTracker();rows.forEach(x=>x.status='Submitted');save();logActivity({itemName:u.name,action:'Hours submitted',at:new Date().toISOString()});save();openModal(`<h2>✅ Pay Period Submitted</h2><p>Your timesheet for <b>${p.start}</b> to <b>${p.end}</b> has been submitted.</p><p class="muted">These hours are now locked and cannot be amended from your crew profile.</p><button class="green" style="width:100%" onclick="openHoursTracker()">View Submitted Timesheet</button>`) }
function openAdminHours(){const u=currentUser();if(!u||!canViewCrewHours())return alert('Director access required.');const p=currentPayPeriod();const groups=(data.users||[]).filter(x=>!x.cloudOnly).map(c=>{const rows=data.hours.filter(h=>h.userId===c.id&&h.date>=p.start&&h.date<=p.end);const sum=paySummary(c,p);return {u:c,rows,total:sum.minutes,gross:sum.gross,net:sum.net}});openModal(`<div class="section-head"><div><h2 style="margin:0">👷 Crew Hours</h2><div class="muted">${p.start} → ${p.end}</div></div><button onclick="exportHoursExcel()">📥 Excel</button></div><p class="muted">Only the Director can see crew timesheets.</p>${groups.map(g=>`<div class="admin-hours-row"><div><b>${esc(g.u.name)}</b><div class="small">${g.rows.length} entries • ${g.rows.every(x=>x.status==='Submitted')&&g.rows.length?'Submitted':'Draft'}</div></div><div style="text-align:right"><b>${formatHours(g.total)}</b><br><span class="small">Gross ${money(g.gross)} • Net ${money(g.net)}</span><br><button class="secondary" onclick="openCrewHoursForAdmin('${g.u.id}')">View</button></div></div>`).join('')}`)}
function openCrewHoursForAdmin(uid){const c=data.users.find(u=>u.id===uid),p=currentPayPeriod();if(!c)return;const sum=paySummary(c,p),rows=sum.rows.sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));openModal(`<div class="section-head"><div><h2 style="margin:0">${esc(c.name)}</h2><div class="muted">${p.start} → ${p.end}</div></div><button onclick="exportHoursExcel('${uid}')">📥 Excel</button></div><div class="timesheet-total-grid"><div class="profile-stat"><span>Hours</span><b>${formatHours(sum.minutes)}</b></div><div class="profile-stat"><span>Gross</span><b>${money(sum.gross)}</b></div><div class="profile-stat"><span>Net</span><b>${money(sum.net)}</b></div></div>${rows.length?rows.map(x=>`<div class="timesheet-entry"><div class="timesheet-entry-main"><b>${esc(backstageDateUK(x.date))} • ${esc(x.start)}–${esc(x.finish)}</b><div class="small">${esc(hourWorkLabel(x))} • ${esc(hourRateTypeLabel(x.rateType||'standard'))}</div></div><div class="timesheet-entry-hours">${formatHours(minutesForHourEntry(x))}<div class="small">${money(wageForEntry(x))}</div></div><div class="small">${esc(x.status)}</div></div>`).join(''):'<div class="empty">No hours recorded.</div>'}`)}
function exportHoursExcel(uid){const p=currentPayPeriod();const people=uid?[data.users.find(u=>u.id===uid)].filter(Boolean):data.users.filter(u=>!u.cloudOnly);const rows=[];people.forEach(c=>(data.hours||[]).filter(x=>x.userId===c.id&&x.date>=p.start&&x.date<=p.end).forEach(x=>rows.push({Crew:c.name,Date:x.date,Work:hourWorkLabel(x),RateType:hourRateTypeLabel(x.rateType||'standard'),Rate:Number(hourRateForEntry(x).toFixed(2)),Start:x.start,Finish:x.finish,'Hours':Number((minutesForHourEntry(x)/60).toFixed(2)),Gross:Number(wageForEntry(x).toFixed(2)),Status:x.status})));if(!rows.length)return alert('No hours to export for this pay period.');if(window.XLSX){const ws=XLSX.utils.json_to_sheet(rows);const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Timesheet');XLSX.writeFile(wb,`Backstage_Timesheet_${p.start}_to_${p.end}.xlsx`);}else{const csv=[Object.keys(rows[0]).join(','),...rows.map(r=>Object.values(r).map(v=>`"${String(v).replaceAll('"','""')}"`).join(','))].join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=`Backstage_Timesheet_${p.start}_to_${p.end}.csv`;a.click();}}


function v(x){return document.getElementById(x)?.value?.trim()||''}
function esc(s){return String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))}
function makeId(p){return p+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6)}
async function photoFromInput(id){
 const file=document.getElementById(id)?.files?.[0];if(!file)return '';
 return await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const max=900,scale=Math.min(1,max/Math.max(im.width,im.height));const c=document.createElement('canvas');c.width=Math.round(im.width*scale);c.height=Math.round(im.height*scale);c.getContext('2d').drawImage(im,0,0,c.width,c.height);resolve(c.toDataURL('image/jpeg',.72))};im.onerror=reject;im.src=r.result};r.onerror=reject;r.readAsDataURL(file)});
}
function photoHtml(src,cls='photo-thumb'){return src?`<img class="${cls}" src="${src}" alt="Photo">`:''}
function userName(id){return (arr(data.users).find(x=>x.id===id)||{}).name||'Unassigned'}

function toggleAllCrew(className,checked){document.querySelectorAll('.'+className).forEach(x=>x.checked=checked)}
function jobCrewText(j){
  const a=(j.userIds||[]).map(userName).filter(x=>x!=='Unassigned');
  return a.length?a.join(', '):'Unassigned';
}
function jobVanText(j){
  const a=(j.vanIds||[]).map(id=>{const name=vanName(id);return vehicleSafetyBlocked(id)?'⚠ '+name+' (OUT OF SERVICE)':name}).filter(x=>x!=='Unassigned');
  return a.length?a.join(', '):'Unassigned';
}
function vanName(id){return (arr(data.vans).find(x=>x.id===id)||{}).name||'Unassigned'}
function currentStep(x){return Math.max(0,progressSteps.indexOf(x.progress||'Picked'))}
function progressBar(x){let n=currentStep(x);return '<div class="progress">'+progressSteps.map((s,i)=>`<span class="step ${i===n?'active':i<n?'done':''}" onclick="setProgress('${x.id}','${s}')">${s}</span>`).join('')+'</div>'}


/* ---------- Reports & Data: filtered Excel exports ---------- */
window._reportsDataFilters=window._reportsDataFilters||{search:'',from:'',to:'',status:'all'};
function reportDate(v){return v?String(v).slice(0,10):'';}
function reportHireType(v){const raw=v.area??v.hireType??v.locationType??v.hireLocation??'';const a=String(raw).toLowerCase().replace(/[ _]/g,'-');if(a.includes('off')||a==='uk'||a==='europe'||a==='off-island')return 'Off-Island';if(a==='local'||a.includes('on')||a==='guernsey'||a==='on-island')return 'On-Island';return 'Not recorded';}
function reportMatches(row){
 const f=window._reportsDataFilters||{},q=String(f.search||'').trim().toLowerCase();
 if(q&&!Object.values(row||{}).map(v=>{try{return typeof v==='object'?JSON.stringify(v):String(v??'')}catch(_){return ''}}).join(' ').toLowerCase().includes(q))return false;
 const date=reportDate(row['Start Date']||row['Event Date']||row['Delivery Date']||row['Hire Start']);
 if(f.from&&date&&date<f.from)return false;if(f.to&&date&&date>f.to)return false;
 if(f.status&&f.status!=='all'&&!String(row.Status||'').toLowerCase().includes(String(f.status).toLowerCase()))return false;
 return true;
}
function reportDataSetsUnsafe(){
 const events=arr(data.events).filter(Boolean).map(j=>({id:j.id,name:j.name||'',customer:j.customer||j.client||'',venue:j.venue||j.location||'',start:j.date||j.startDate||'',end:j.endDate||j.finishDate||j.date||'',onsite:j.onsiteDate||j.buildDate||'',breakdown:j.breakdownDate||j.derigDate||'',status:j.status||'',crew:eventCrewText(j)||'',vehicles:eventVanText(j)||'',what3words:j.what3words||'',notes:j.notes||'',source:j}));
 const jobs=arr(data.jobs).filter(Boolean).filter(j=>!events.some(e=>String(e.id)===String(j.id))).map(j=>({id:j.id,name:j.name||j.title||'',customer:j.customer||'',venue:j.venue||j.location||'',start:j.date||j.startDate||'',end:j.endDate||j.date||'',onsite:j.onsiteDate||'',breakdown:j.breakdownDate||'',status:j.status||'',crew:Array.isArray(j.crew)?j.crew.join(', '):(j.crew||''),vehicles:Array.isArray(j.vehicles)?j.vehicles.join(', '):(j.vehicles||''),what3words:j.what3words||'',notes:j.notes||'',source:j}));
 const jobRows=events.concat(jobs).map(j=>({'Job ID':j.source?.displayRef||j.id,'Job Name':j.name,Customer:j.customer,Venue:j.venue,'Event Date':reportDate(j.start),'End Date':reportDate(j.end),'Onsite Date':reportDate(j.onsite),'Breakdown Date':reportDate(j.breakdown),Status:j.status,Crew:j.crew,Vehicles:j.vehicles,What3words:j.what3words,Notes:j.notes}));
 const stockRows=[];
 ['items','portalooEquipment','furnitureProps','powerEquipment','marqueeEquipment'].forEach(key=>arr(data[key]).forEach(item=>arr(item.allocations).forEach(a=>{
   const e=events.find(x=>String(x.id)===String(a.jobId)||String(x.source.avJobId||'')===String(a.jobId));
   const j=jobs.find(x=>String(x.id)===String(a.jobId));const p=arr(data.portalooJobs).find(x=>String(x.id)===String(a.jobId));
   if(!e&&!j&&!p)return;
   stockRows.push({'Job Name':e?.name||j?.name||p?.name||'','Job ID':(e?.source?.displayRef||j?.source?.displayRef||p?.displayRef||a.jobId),'Stock Item':item.name||item.title||'','Asset Number':item.asset||item.assetNumber||'','Category':item.category||key,'Quantity':Number(a.qty)||1,'Allocated Date':reportDate(a.date||e?.start||j?.start||p?.startDate),'Returned':a.returned===true?'Yes':a.returned===false?'No':'Not recorded'});
 })));
 arr(['items','portalooEquipment','furnitureProps','powerEquipment','marqueeEquipment'].flatMap(key=>arr(data[key]))).forEach(item=>{
   const history=arr(item.usageHistory||item.usage);
   history.forEach(u=>{const jobId=u.jobId||u.id;const event=events.find(x=>String(x.id)===String(jobId)||String(x.source.avJobId||'')===String(jobId));const job=jobs.find(x=>String(x.id)===String(jobId));if(!event&&!job)return;stockRows.push({'Job Name':event?.name||job?.name||u.jobName||'','Job ID':jobId,'Stock Item':item.name||item.title||'','Asset Number':item.asset||item.assetNumber||'','Category':item.category||'Equipment','Quantity':Number(u.qty||u.quantity)||1,'Allocated Date':reportDate(u.date||u.at||event?.start||job?.start),'Returned':u.returned===true?'Yes':u.returned===false?'No':'Not recorded'});});
 });
 const crewRows=jobRows.map(r=>({'Job Name':r['Job Name'],Customer:r.Customer,Crew:r.Crew,Vehicles:r.Vehicles,Status:r.Status}));
 const hires=arr(ensureV51().hireVehicles).filter(Boolean).map(v=>({'Booking ID':v.displayRef||v.id,Vehicle:v.vehicleName||'',Registration:v.registration||'',Customer:v.customer||'','Hire Type':reportHireType(v),'Hire Start':reportDate(v.start),'Hire End':reportDate(v.end),'Actual Return Date':v.returnedAt?reportDate(v.returnedAt):'','Hire Status':vehicleStatus(v),Status:vehicleStatus(v),'Raw Booking Status':v.status||'',Area:v.area||'',Notes:v.notes||''}));
 const portaloo=arr(data.portalooJobs).filter(Boolean).map(j=>({'Job ID':j.displayRef||j.id,'Job Name':j.name||'',Customer:j.customer||j.client||'',Location:j.location||j.siteAddress||'',What3words:j.what3words||'','Delivery Date':reportDate(j.startDate||j.date),'Collection Date':reportDate(j.endDate||j.returnDate),'Rolling Hire':j.rolling?'Yes':'No','Unit 1 Quantity':Number(j.unit1)||0,'Unit 2 Quantity':Number(j.unit2)||0,'Unit 3 Quantity':Number(j.unit3)||0,'Total Units':portalooUnitTotal(j),'Status':j.status||'','Next Service':reportDate(portalooServiceDueDate(j)),Notes:j.notes||''}));
 const portalooService=arr(data.portalooJobs).filter(Boolean).flatMap(j=>arr(j.serviceHistory||j.services).filter(Boolean).map(s=>({'Portaloo Job':j.name||'',Customer:j.customer||'','Service Date':reportDate(s.date||s.serviceDate),'Service Type':s.type||s.description||'',Notes:s.notes||''})));
 return {jobs:jobRows,stock:stockRows,crew:crewRows,hires,portaloo,portalooService};
}

function reportDataSets(){
 const arrSafe=v=>Array.isArray(v)?v:[];
 const safe=(name,fn)=>{try{return fn()||[]}catch(e){console.error('Reports group '+name+' failed:',e);return []}};
 const jobs=safe('jobs',()=>arrSafe(data.events).concat(arrSafe(data.jobs)).filter(Boolean).map(j=>({
  'Job ID':j.displayRef||j.id||'','Job Name':j.name||j.title||'','Customer':typeof j.customer==='object'?(j.customer.company||j.customer.name||''):j.customer||j.client||'',
  'Venue':j.venue||j.location||'','Event Date':reportDate(j.date||j.startDate),'End Date':reportDate(j.endDate||j.finishDate||j.date),
  'Onsite Date':reportDate(j.onsiteDate||j.buildDate),'Breakdown Date':reportDate(j.breakdownDate||j.derigDate),
  'Status':j.status||'','Crew':Array.isArray(j.userIds)?j.userIds.map(id=>(arrSafe(data.users).find(u=>String(u.id)===String(id))||{}).name||'').filter(Boolean).join(', '):(Array.isArray(j.crew)?j.crew.join(', '):j.crew||''),
  'Vehicles':Array.isArray(j.vanIds)?j.vanIds.map(id=>(arrSafe(data.vans).find(v=>String(v.id)===String(id))||{}).name||'').filter(Boolean).join(', '):(Array.isArray(j.vehicles)?j.vehicles.join(', '):j.vehicles||''),
  'What3words':j.what3words||'','Notes':j.notes||''
 })));
 const hires=safe('hire vans',()=>arrSafe(ensureV51().hireVehicles).filter(Boolean).map(v=>({
  'Booking ID':v.id??'','Vehicle':v.vehicleName||v.name||'','Registration':v.registration||'',
  'Customer':v.customer||'','Hire Type':reportHireType(v),'Hire Start':reportDate(v.start),'Hire End':reportDate(v.end),
  'Actual Return Date':v.returnedAt?reportDate(v.returnedAt):'','Hire Status':typeof vehicleStatus==='function'?vehicleStatus(v):(v.status||''),
  'Status':typeof vehicleStatus==='function'?vehicleStatus(v):(v.status||''),'Area':v.area||'','Notes':v.notes||''
 })));
 const portaloo=safe('portaloo',()=>arrSafe(data.portalooJobs).filter(Boolean).map(j=>({
  'Job ID':j.id??'','Job Name':j.name||'','Customer':typeof j.customer==='object'?(j.customer.company||j.customer.name||''):j.customer||j.client||'',
  'Location':j.location||j.siteAddress||'','What3words':j.what3words||'','Delivery Date':reportDate(j.startDate||j.date),
  'Collection Date':reportDate(j.endDate||j.returnDate),'Rolling Hire':j.rolling?'Yes':'No',
  'Total Units':typeof portalooUnitTotal==='function'?portalooUnitTotal(j):0,'Status':j.status||'',
  'Next Service':typeof portalooServiceDueDate==='function'?reportDate(portalooServiceDueDate(j)):'','Notes':j.notes||''
 })));
 const portalooService=safe('portaloo service history',()=>arrSafe(data.portalooJobs).flatMap(j=>arrSafe(j?.serviceHistory||j?.services).map(s=>({
  'Portaloo Job':j.name||'','Customer':typeof j.customer==='object'?(j.customer.company||j.customer.name||''):j.customer||'',
  'Service Date':reportDate(s.date||s.serviceDate),'Service Type':s.type||s.description||'','Notes':s.notes||''
 }))));
 const stock=safe('stock usage',()=>reportDataSetsUnsafe().stock||[]);
 const crew=jobs.map(r=>({'Job Name':r['Job Name'],Customer:r.Customer,Crew:r.Crew,Vehicles:r.Vehicles,Status:r.Status}));
 return {jobs,stock,crew,hires,portaloo,portalooService};
}
function reportFilterRows(rows){return rows.filter(reportMatches);}
function renderReportsData(){
 const el=document.getElementById('reportsData');if(!el)return;ensureBackstageReferences();const sets=reportDataSets(),f=window._reportsDataFilters;
 const cards=[['jobs','🎪','Jobs','Job summaries, dates, customers, crew and vehicles'],['hires','🚐','Hire Vans','Vehicle bookings, hire type, dates and return status'],['portaloo','🚻','Portaloo','Customers, unit quantities, delivery, collection and servicing']];
 const count=k=>reportFilterRows(sets[k]).length;
 el.innerHTML=`<style>
 #reportsData .report-hero{background:linear-gradient(135deg,#10251b,#142d21);border:1px solid #315440;border-radius:18px;padding:18px;margin-bottom:14px}
 #reportsData .report-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
 #reportsData .report-tile{background:#14251d;border:1px solid #294536;border-radius:15px;padding:15px}
 #reportsData .report-filters{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
 #reportsData .report-table-wrap{overflow:auto;max-width:100%}#reportsData table{width:100%;border-collapse:collapse;min-width:650px}
 #reportsData th,#reportsData td{padding:9px;border-bottom:1px solid #294536;text-align:left;font-size:13px}
 #reportsData th{color:#b8e3c7;background:#14251d;position:sticky;top:0}
 #reportsData .report-export{width:100%;margin-top:10px}
 @media(max-width:650px){#reportsData .report-grid{grid-template-columns:1fr}#reportsData .report-filters{grid-template-columns:1fr 1fr}}
 </style>
 <div class="report-hero"><h2 style="margin:0 0 6px">📊 Reports &amp; Data</h2><div class="muted">Search, filter and export operational history to Excel. Exports never change live records.</div></div>
 <div class="card"><h3 style="margin-top:0">Filter records</h3><div class="report-filters">
 <label>Search<input id="reportSearch" value="${esc(f.search)}" placeholder="Job, customer, vehicle…" oninput="updateReportFilter('search',this.value)"></label>
 <label>From date<input lang="en-GB" id="reportFrom" type="date" value="${esc(f.from)}" onchange="updateReportFilter('from',this.value)"></label>
 <label>To date<input lang="en-GB" id="reportTo" type="date" value="${esc(f.to)}" onchange="updateReportFilter('to',this.value)"></label>
 <label>Status<select id="reportStatus" onchange="updateReportFilter('status',this.value)"><option value="all">All statuses</option><option>Booked</option><option>On Hire</option><option>Returned</option><option>Overdue</option><option>Closed</option><option>Complete</option><option>Active</option></select></label></div>
 <div class="actions"><button class="secondary" onclick="resetReportFilters()">Clear filters</button><span class="small muted">Date filters use the record start/event date.</span></div></div>
 <div class="report-grid">${cards.map(([key,icon,title,desc])=>`<div class="report-tile"><div style="font-size:26px">${icon}</div><h3 style="margin:6px 0">${title}</h3><div class="small muted">${desc}</div><div style="font-size:24px;font-weight:800;margin-top:12px">${count(key)} <span class="small muted">records</span></div><button class="report-export" onclick="exportReport('${key}')">⬇ Export ${title} Excel</button></div>`).join('')}</div>
 <div class="card"><h3 style="margin-top:0">Export preview</h3><div class="actions" style="flex-wrap:wrap">${cards.map(([k,ic,t])=>`<button class="secondary" onclick="setReportPreview('${k}')">${ic} ${t}</button>`).join('')}</div><div id="reportPreview"></div></div>`;
 const status=document.getElementById('reportStatus');if(status)status.value=f.status||'all';window._reportPreviewKey=window._reportPreviewKey||'jobs';renderReportPreview();
}
window.updateReportFilter=function(k,v){window._reportsDataFilters[k]=v;renderReportsData();const input=document.getElementById(k==='search'?'reportSearch':k==='from'?'reportFrom':k==='to'?'reportTo':'reportStatus');if(input&&k==='search'){input.focus();input.setSelectionRange(input.value.length,input.value.length);}};
window.resetReportFilters=function(){window._reportsDataFilters={search:'',from:'',to:'',status:'all'};renderReportsData();};
window.setReportPreview=function(k){window._reportPreviewKey=k;renderReportPreview();};
function renderReportPreview(){
 const el=document.getElementById('reportPreview');if(!el)return;const s=reportDataSets(),k=window._reportPreviewKey||'jobs',rows=reportFilterRows(s[k]||[]),sample=rows.slice(0,12);
 if(!sample.length){el.innerHTML='<div class="empty">No matching records.</div>';return;}
 const cols=Object.keys(sample[0]);el.innerHTML=`<div class="small muted" style="margin:10px 0">Showing ${sample.length} of ${rows.length} matching records.</div><div class="report-table-wrap"><table><thead><tr>${cols.map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${sample.map(r=>`<tr>${cols.map(c=>`<td>${esc(r[c]??'')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
window.exportReport=function(key){
 if(typeof XLSX==='undefined'){alert('Excel export library is unavailable. Check your internet connection and try again.');return;}
 const sets=reportDataSets(),rows=reportFilterRows(sets[key]||[]),wb=XLSX.utils.book_new();
 const add=(name,dataRows)=>{const ws=XLSX.utils.json_to_sheet(dataRows.length?dataRows:[{'No records':'No matching records'}]);ws['!autofilter']={ref:ws['!ref']};ws['!cols']=Object.keys(dataRows[0]||{'No records':''}).map(k=>({wch:Math.min(34,Math.max(14,k.length+4))}));XLSX.utils.book_append_sheet(wb,ws,name.slice(0,31));};
 if(key==='jobs'){add('Job Summary',rows);const ids=new Set(rows.map(r=>String(r['Job ID'])));add('Stock Used',sets.stock.filter(r=>ids.has(String(r['Job ID']))));add('Crew & Vehicles',sets.crew.filter(r=>ids.has(String(r['Job ID']))));}
 else if(key==='hires')add('Hire Records',rows);
 else if(key==='portaloo'){add('Hire Records',rows);add('Service History',sets.portalooService);}
 XLSX.writeFile(wb,'Backstage-'+({jobs:'Jobs',hires:'Hire-Vans',portaloo:'Portaloo'}[key]||key)+'-Report-'+new Date().toISOString().slice(0,10)+'.xlsx');
};



(function(){
 'use strict';
 const esc=(v)=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const arr=(v)=>Array.isArray(v)?v:[];
 const today=()=>new Date().toISOString().slice(0,10);
 const id=()=>('vm_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8));
 const state={tab:'profile'};
 function store(){
   if(typeof data!=='object'||!data)throw new Error('Backstage data is not ready yet. Refresh the app and try again.');
   data.vehicleMaintenance=arr(data.vehicleMaintenance);
   data.vehicleDefects=arr(data.vehicleDefects);
   data.vans=arr(data.vans);
   return data;
 }
 function vehicleName(v){return [v.name||'Unnamed vehicle',v.registration||v.asset||''].filter(Boolean).join(' · ')}
 function safe(v){return typeof esc==='function'?esc(String(v??'')):String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
 function saveData(){
   if(typeof save==='function')save();
   else localStorage.setItem('backstage_app_data_v1',JSON.stringify(data));
 }
 function userName(){
   try{const u=typeof currentUser==='function'?currentUser():null;return u?.name||u?.displayName||'Crew member'}catch(_){return 'Crew member'}
 }
 function infoRows(rows){return rows.filter(x=>x[1]!==undefined&&x[1]!==null&&String(x[1]).trim()!=='').map(([k,v])=>`<div class="vm-info-row"><span>${safe(k)}</span><b>${safe(v)}</b></div>`).join('')||'<p class="vm-muted">No additional vehicle details are recorded.</p>'}
 function render(){
   const host=document.getElementById('vehicleMaintenance');if(!host)return;const previousList=host.querySelector('.vm-vehicle-list');if(previousList)window._vmVehicleScrollLeft=previousList.scrollLeft;
   try{
     const s=store(),vehicles=s.vans.slice().sort((a,b)=>vehicleName(a).localeCompare(vehicleName(b)));
     if(!window._vmSelectedId||!vehicles.some(v=>String(v.id)===String(window._vmSelectedId)))window._vmSelectedId=vehicles[0]?.id||'';
     const selected=vehicles.find(v=>String(v.id)===String(window._vmSelectedId));
     const services=s.vehicleMaintenance.filter(r=>String(r.vehicleId)===String(window._vmSelectedId)).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
     const defects=s.vehicleDefects.filter(r=>String(r.vehicleId)===String(window._vmSelectedId)).sort((a,b)=>String(b.reportedAt||'').localeCompare(String(a.reportedAt||'')));
     const open=defects.filter(d=>d.status!=='Closed');
     const critical=open.filter(d=>d.priority==='Critical').length;
     const vehicleCards=vehicles.map(v=>`<button class="vm-vehicle ${String(v.id)===String(window._vmSelectedId)?'active':''}" onclick="window.vmSelectVehicle('${safe(v.id)}')"><span class="vm-vehicle-thumb">${(v.photo||v.photoUrl||v.image)?`<img src="${safe(v.photo||v.photoUrl||v.image)}" alt="" onerror="this.style.display='none'">`:'🚐'}</span><span class="vm-vehicle-meta"><b>${safe(v.name||'Unnamed vehicle')}</b><small>${safe(v.registration||v.asset||'Registration not recorded')}</small></span><span class="vm-vehicle-arrow">›</span></button>`).join('');
     const photo=selected&&(selected.photo||selected.photoUrl||selected.image);
     const tab=state.tab||'profile';
     const profile=`<div class="vm-info-grid">
       <section class="vm-info-card"><h3>🚐 Vehicle details</h3><div class="vm-info-rows">${infoRows([['Vehicle name',selected.name],['Registration',selected.registration||selected.asset],['Make',selected.make],['Model',selected.model],['Year',selected.year],['Colour',selected.colour],['Vehicle type',selected.type],['Fuel type',selected.fuelType],['Mileage',selected.mileage],['Length',selected.lengthCm?`${selected.lengthCm} cm (${(Number(selected.lengthCm)/30.48).toFixed(2)} ft)`:selected.lengthFeet?`${selected.lengthFeet} ft (${(Number(selected.lengthFeet)*30.48).toFixed(0)} cm)`:'' ],['Width',selected.widthCm?`${selected.widthCm} cm (${(Number(selected.widthCm)/30.48).toFixed(2)} ft)`:selected.widthFeet?`${selected.widthFeet} ft (${(Number(selected.widthFeet)*30.48).toFixed(0)} cm)`:'' ],['Height',selected.heightCm?`${selected.heightCm} cm (${(Number(selected.heightCm)/30.48).toFixed(2)} ft)`:selected.heightFeet?`${selected.heightFeet} ft (${(Number(selected.heightFeet)*30.48).toFixed(0)} cm)`:'' ],['Front tyre pressure',selected.frontTyrePressurePsi?`${selected.frontTyrePressurePsi} PSI`:'' ],['Rear tyre pressure',selected.rearTyrePressurePsi?`${selected.rearTyrePressurePsi} PSI`:'' ]])}</div></section>
       <section class="vm-info-card"><h3>📋 Fleet status</h3><div class="vm-info-rows">${infoRows([['Status',selected.status],['Availability',selected.availability],['Hire status',selected.hireStatus],['Notes',selected.notes]])}${selected.maintenanceHold?'<div class="vm-warning-inline">⚠ Vehicle currently held out of service due to a critical defect.</div>':''}</div></section>
     </div><div class="vm-form-actions"><button class="secondary" onclick="editVan('${safe(selected.id)}')">Edit Vehicle Details</button></div>`;
     const maintenance=`<div class="vm-tab-intro"><div><h3>Maintenance &amp; service history</h3><p>Record planned work, completed servicing and repairs for this vehicle.</p></div><button onclick="window.vmShowForm('service')">＋ Add service record</button></div>
       <div class="vm-form-panel" id="vmServiceForm"><h4>＋ Add service / work record</h4><form onsubmit="window.vmAddService(event)"><div class="vm-form-grid">
       <label>Work type<select name="type"><option>Routine service</option><option>Repair</option><option>Tyres</option><option>Brakes</option><option>Inspection</option><option>Other</option></select></label>
       <label>Status<select name="status"><option value="Planned">To be done</option><option value="Completed">Completed</option></select></label>
       <label>Date<input lang="en-GB" type="date" name="date" value="${today()}" required></label><label>Mileage<input type="number" min="0" name="mileage" placeholder="Optional"></label>
       <label>Garage / mechanic<input name="provider" placeholder="Optional"></label><label>Cost (£)<input type="number" min="0" step="0.01" name="cost" placeholder="Optional"></label></div>
       <label class="vm-full-label">Work details<textarea name="description" required placeholder="What needs doing, or what work was completed?"></textarea></label>
       <div class="vm-form-actions"><button type="button" class="secondary" onclick="window.vmShowForm('')">Cancel</button><button type="submit">Save service record</button></div></form></div>
       <div class="vm-record-list">${services.length?services.map(r=>`<article class="vm-record"><div class="vm-record-head"><b>${safe(r.type)} · ${safe(r.date)}</b><span class="vm-tag ${r.status==='Completed'?'':'amber'}">${safe(r.status)}</span></div><p>${safe(r.description)}</p><div class="vm-muted">${r.mileage?'Mileage: '+safe(r.mileage)+' · ':''}${r.provider?'Garage: '+safe(r.provider)+' · ':''}${r.cost?'Cost: £'+Number(r.cost).toFixed(2):''}</div></article>`).join(''):'<div class="vm-empty">No service records have been added for this vehicle yet.</div>'}</div>`;
     const problems=`${critical?'<div class="vm-critical-banner">⚠ Critical defect recorded. Do not use this vehicle until it has been checked and cleared.</div>':''}
       <div class="vm-tab-intro"><div><h3>Reported problems</h3><p>Log damage and faults, then follow each one through to closure.</p></div><button class="danger" onclick="window.vmShowForm('defect')">＋ Report a problem</button></div>
       <div class="vm-form-panel" id="vmDefectForm"><h4>⚠ Report damage / problem</h4><form onsubmit="window.vmAddDefect(event)"><div class="vm-form-grid"><label>Priority<select name="priority"><option>Low</option><option>Medium</option><option>High</option><option>Critical</option></select></label><label>Mileage<input type="number" min="0" name="mileage" placeholder="Optional"></label></div><label class="vm-full-label">Problem<textarea name="description" required placeholder="Describe the fault or damage"></textarea></label><div class="vm-form-actions"><button type="button" class="secondary" onclick="window.vmShowForm('')">Cancel</button><button type="submit" class="danger">Submit problem</button></div></form></div>
       <div class="vm-record-list">${defects.length?defects.map(d=>`<article class="vm-record"><div class="vm-record-head"><b>${safe(d.priority)} priority</b><span class="vm-tag ${d.priority==='Critical'?'red':''}">${safe(d.status)}</span></div><div class="vm-muted">${safe(d.reportedAt?new Date(d.reportedAt).toLocaleString('en-GB'):'')} · ${safe(d.reportedBy||'')}</div><p>${safe(d.description)}</p>${d.status!=='Closed'?`<div class="vm-actions">${d.status==='Open'?`<button class="secondary" onclick="window.vmSetDefect('${safe(d.id)}','In Progress')">Start repair</button>`:''}${d.status==='In Progress'?`<button class="secondary" onclick="window.vmSetDefect('${safe(d.id)}','Awaiting Check')">Repair completed</button>`:''}${d.status==='Awaiting Check'?`<button onclick="window.vmSetDefect('${safe(d.id)}','Closed')">Check &amp; close</button>`:''}</div>`:''}</article>`).join(''):'<div class="vm-empty">No problems have been reported for this vehicle.</div>'}</div>`;
     host.innerHTML=`<style>
       #vehicleMaintenance .vm-shell{display:grid;grid-template-columns:270px minmax(0,1fr);gap:14px}
       #vehicleMaintenance .vm-panel{background:var(--backstage-panel,var(--card));border:1px solid var(--backstage-border,var(--line));border-radius:14px;overflow:hidden;min-width:0}
       #vehicleMaintenance .vm-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin:0 0 14px}
       #vehicleMaintenance .vm-heading h2{margin:0;font-size:23px} #vehicleMaintenance .vm-heading p{margin:5px 0 0;color:var(--backstage-muted,var(--muted));font-size:13px}
       #vehicleMaintenance .vm-side-head{padding:14px 15px;border-bottom:1px solid var(--backstage-border,var(--line));font-weight:750;display:flex;justify-content:space-between}
       #vehicleMaintenance .vm-vehicle-list{display:flex;flex-direction:column;padding:8px;gap:6px}
       #vehicleMaintenance .vm-vehicle{display:flex;align-items:center;gap:10px;text-align:left;width:100%;padding:9px!important;border:1px solid transparent!important;border-radius:10px!important;background:transparent!important;color:var(--backstage-text,var(--text))!important}
       #vehicleMaintenance .vm-vehicle.active{background:transparent!important;border-color:transparent!important}
       #vehicleMaintenance .vm-vehicle.active .vm-vehicle-meta b{color:#20c978!important}
       #vehicleMaintenance .vm-vehicle.active .vm-vehicle-meta small{color:#20c978!important}
       #vehicleMaintenance .vm-vehicle.active .vm-vehicle-arrow{color:#20c978!important}
       #vehicleMaintenance .vm-vehicle-thumb{width:48px;height:42px;flex:0 0 48px;border-radius:8px;background:var(--backstage-panel-2,var(--card));display:grid;place-items:center;overflow:hidden;font-size:22px}
       #vehicleMaintenance .vm-vehicle-thumb img{width:100%;height:100%;object-fit:cover}
       #vehicleMaintenance .vm-vehicle-meta{min-width:0;flex:1}.vm-vehicle-meta b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px}.vm-vehicle-meta small{display:block;color:var(--backstage-muted,var(--muted));margin-top:3px;font-size:11px}
       #vehicleMaintenance .vm-vehicle-arrow{font-size:20px;color:var(--backstage-muted,var(--muted))}
       #vehicleMaintenance .vm-main{min-width:0}.vm-profile-top{display:flex;align-items:stretch;gap:0;min-height:174px;border-bottom:1px solid var(--backstage-border,var(--line))}
       #vehicleMaintenance .vm-hero-photo{width:34%;min-width:180px;max-width:300px;min-height:174px;background:linear-gradient(135deg,#183b2a,#0b1710);display:grid;place-items:center;overflow:hidden;color:#8fb49b;font-size:56px}
       #vehicleMaintenance .vm-hero-photo img{width:100%;height:100%;min-height:174px;max-height:220px;object-fit:cover}
       #vehicleMaintenance .vm-profile-title{padding:20px;display:flex;flex-direction:column;justify-content:center;min-width:0;flex:1}
       #vehicleMaintenance .vm-profile-title h2{margin:0;font-size:clamp(21px,2.5vw,29px)}#vehicleMaintenance .vm-profile-title p{margin:6px 0 0;color:var(--backstage-muted,var(--muted))}
       #vehicleMaintenance .vm-profile-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:14px}#vehicleMaintenance .vm-profile-actions button{width:auto!important}
       #vehicleMaintenance .vm-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;padding:13px 16px;border-bottom:1px solid var(--backstage-border,var(--line))}
       #vehicleMaintenance .vm-summary-item{padding:10px 12px;border:1px solid var(--backstage-border,var(--line));border-radius:10px;min-width:0}
       #vehicleMaintenance .vm-summary-item small{display:block;color:var(--backstage-muted,var(--muted));font-size:11px;text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px}#vehicleMaintenance .vm-summary-item b{font-size:20px}
       #vehicleMaintenance .vm-tabs{display:flex;gap:3px;padding:0 12px;border-bottom:1px solid var(--backstage-border,var(--line));overflow-x:auto}
       #vehicleMaintenance .vm-tab{width:auto!important;min-width:max-content!important;border:0!important;border-radius:0!important;background:transparent!important;color:var(--backstage-muted,var(--muted))!important;padding:13px 14px!important;border-bottom:3px solid transparent!important;box-shadow:none!important}
       #vehicleMaintenance .vm-tab.active{color:var(--backstage-text,var(--text))!important;border-bottom-color:#0bb86a!important;background:rgba(11,184,106,.07)!important}
       #vehicleMaintenance .vm-content{padding:17px}#vehicleMaintenance .vm-info-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
       #vehicleMaintenance .vm-info-card{border:1px solid var(--backstage-border,var(--line));border-radius:12px;overflow:hidden;min-width:0}
       #vehicleMaintenance .vm-info-card h3{font-size:15px;margin:0;padding:12px 14px;background:rgba(14,120,69,.08);border-bottom:1px solid var(--backstage-border,var(--line))}
       #vehicleMaintenance .vm-info-rows{padding:6px 14px}.vm-info-row{display:grid;grid-template-columns:minmax(95px,34%) minmax(0,1fr);gap:10px;padding:9px 0;border-bottom:1px solid var(--backstage-border,var(--line));font-size:13px}.vm-info-row:last-child{border-bottom:0}.vm-info-row span{color:var(--backstage-muted,var(--muted))}
       #vehicleMaintenance .vm-tab-intro{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px}#vehicleMaintenance .vm-tab-intro h3{margin:0;font-size:17px}#vehicleMaintenance .vm-tab-intro p{margin:4px 0 0;color:var(--backstage-muted,var(--muted));font-size:13px}
       #vehicleMaintenance .vm-form-panel{display:none;background:var(--backstage-panel-2,var(--card));border:1px solid var(--backstage-border,var(--line));border-radius:12px;padding:14px;margin-bottom:14px}#vehicleMaintenance .vm-form-panel.open{display:block}#vehicleMaintenance .vm-form-panel h4{margin:0 0 12px}
       #vehicleMaintenance .vm-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}#vehicleMaintenance label{display:block;min-width:0;font-size:13px;color:var(--backstage-text,var(--text))}
       #vehicleMaintenance input,#vehicleMaintenance select,#vehicleMaintenance textarea{display:block;width:100%;box-sizing:border-box;margin-top:5px;background:var(--backstage-bg,var(--background));color:var(--backstage-text,var(--text));border:1px solid var(--backstage-border,var(--line));border-radius:9px;padding:10px;font:inherit}
       #vehicleMaintenance textarea{min-height:82px;resize:vertical}#vehicleMaintenance .vm-full-label{display:block;margin-top:11px}
       #vehicleMaintenance .vm-form-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:12px}#vehicleMaintenance .vm-form-actions button,#vehicleMaintenance .vm-tab-intro button{width:auto!important}
       #vehicleMaintenance .vm-record{border:1px solid var(--backstage-border,var(--line));border-radius:11px;padding:13px;margin:9px 0;background:var(--backstage-panel-2,var(--card))}
       #vehicleMaintenance .vm-record-head{display:flex;justify-content:space-between;align-items:center;gap:10px}.vm-record p{margin:9px 0}.vm-muted{font-size:12px;color:var(--backstage-muted,var(--muted))}
       #vehicleMaintenance .vm-tag{display:inline-flex;border-radius:20px;padding:4px 9px;background:rgba(14,132,72,.16);border:1px solid rgba(16,185,100,.3);font-size:11px;font-weight:750;white-space:nowrap}
       #vehicleMaintenance .vm-tag.amber{background:rgba(174,122,18,.15);border-color:rgba(211,157,42,.4)}#vehicleMaintenance .vm-tag.red{background:rgba(170,45,45,.18);border-color:rgba(220,75,75,.45)}
       #vehicleMaintenance .vm-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}#vehicleMaintenance .vm-actions button{width:auto!important}
       #vehicleMaintenance .vm-empty{padding:24px 14px;text-align:center;color:var(--backstage-muted,var(--muted));border:1px dashed var(--backstage-border,var(--line));border-radius:11px}
       #vehicleMaintenance .vm-critical-banner,#vehicleMaintenance .vm-warning-inline{padding:12px 14px;margin:0 0 13px;border:1px solid rgba(220,75,75,.45);border-radius:10px;background:rgba(120,25,25,.13);color:#e9a4a4;font-weight:700;font-size:13px}
       @media(max-width:850px){#vehicleMaintenance .vm-shell{grid-template-columns:1fr}#vehicleMaintenance .vm-vehicle-list{display:flex;flex-direction:row;overflow-x:auto;padding:9px;scroll-snap-type:x proximity}#vehicleMaintenance .vm-vehicle{min-width:205px;max-width:245px;scroll-snap-align:start}#vehicleMaintenance .vm-profile-top{min-height:150px}#vehicleMaintenance .vm-hero-photo{min-height:150px}#vehicleMaintenance .vm-hero-photo img{min-height:150px}}
       @media(max-width:560px){#vehicleMaintenance .vm-heading{flex-direction:column}#vehicleMaintenance .vm-profile-top{display:block}#vehicleMaintenance .vm-hero-photo{width:100%;max-width:none;height:155px;min-height:155px}#vehicleMaintenance .vm-hero-photo img{height:155px;min-height:155px}#vehicleMaintenance .vm-profile-title{padding:15px}#vehicleMaintenance .vm-summary{grid-template-columns:repeat(3,minmax(0,1fr));padding:10px;gap:6px}#vehicleMaintenance .vm-summary-item{padding:8px}#vehicleMaintenance .vm-summary-item b{font-size:17px}#vehicleMaintenance .vm-tabs{padding:0 6px}#vehicleMaintenance .vm-tab{padding:12px 10px!important;font-size:12px!important}#vehicleMaintenance .vm-content{padding:11px}#vehicleMaintenance .vm-info-grid,#vehicleMaintenance .vm-form-grid{grid-template-columns:1fr}#vehicleMaintenance .vm-tab-intro{align-items:flex-start;flex-direction:column}#vehicleMaintenance .vm-tab-intro button{width:100%!important}#vehicleMaintenance .vm-info-row{grid-template-columns:38% minmax(0,1fr)}}
     </style>
     <div class="vm-heading"><div><h2>🔧 Vehicle Maintenance</h2><p>Fleet vehicle profiles, service history and reported problems.</p></div></div>
     ${vehicles.length?`<div class="vm-shell"><aside class="vm-panel"><div class="vm-side-head"><span>Fleet vehicles</span><span class="vm-muted">${vehicles.length}</span></div><div class="vm-vehicle-list">${vehicleCards}</div></aside>
       <section class="vm-panel vm-main"><div class="vm-profile-top"><div class="vm-hero-photo">${photo?`<img src="${safe(photo)}" alt="${safe(selected.name||'Vehicle')}" onerror="this.parentElement.innerHTML='🚐'">`:'🚐'}</div><div class="vm-profile-title"><h2>${safe(selected.name||'Unnamed vehicle')}</h2><p>${safe(selected.registration||selected.asset||'Registration not recorded')}</p><div class="vm-profile-actions"><button class="secondary" onclick="editVan('${safe(selected.id)}')">Edit Profile</button></div></div></div>
       <div class="vm-summary"><div class="vm-summary-item"><small>Service records</small><b>${services.length}</b></div><div class="vm-summary-item"><small>Open problems</small><b>${open.length}</b></div><div class="vm-summary-item"><small>Vehicle status</small><b style="font-size:14px">${safe(selected.status||selected.availability||'On fleet')}</b></div></div>
       <nav class="vm-tabs">${[['profile','Profile'],['maintenance','Maintenance'],['problems','Problems']].map(([key,label])=>`<button class="vm-tab ${tab===key?'active':''}" onclick="window.vmSetTab('${key}')">${label}</button>`).join('')}</nav>
       <div class="vm-content">${tab==='profile'?profile:tab==='maintenance'?maintenance:problems}</div></section></div>`:'<div class="vm-panel vm-empty">No fleet vehicles found. Add vehicles under Equipment &amp; Vehicles first.</div>'}`;
   }catch(err){console.error('Vehicle Profiles render failed',err);host.innerHTML=`<div class="card"><h2>Vehicle Maintenance</h2><p>${safe(err.message||err)}</p><button onclick="window.renderVehicleMaintenance()">Try again</button></div>`;}
 }
 window.renderVehicleMaintenance=render;
 window.vmSelectVehicle=function(id){const list=document.querySelector('#vehicleMaintenance .vm-vehicle-list');window._vmVehicleScrollLeft=list?list.scrollLeft:0;window._vmSelectedId=id;state.tab='profile';render();requestAnimationFrame(()=>{const next=document.querySelector('#vehicleMaintenance .vm-vehicle-list');if(next)next.scrollLeft=window._vmVehicleScrollLeft||0;});};
 window.vmSetTab=function(tab){if(!['profile','maintenance','problems'].includes(tab))return;state.tab=tab;render()};
 window.vmShowForm=function(which){const a=document.getElementById('vmServiceForm'),b=document.getElementById('vmDefectForm');a?.classList.toggle('open',which==='service');b?.classList.toggle('open',which==='defect')};
 window.vmAddService=function(e){
   e.preventDefault();const s=store(),v=s.vans.find(x=>String(x.id)===String(window._vmSelectedId));if(!v)return;
   const f=e.target,fd=new FormData(f);
   s.vehicleMaintenance.unshift({id:id(),vehicleId:v.id,type:String(fd.get('type')||'Other'),status:String(fd.get('status')||'Planned'),date:String(fd.get('date')||today()),mileage:String(fd.get('mileage')||''),provider:String(fd.get('provider')||''),cost:Number(fd.get('cost')||0),description:String(fd.get('description')||''),createdAt:new Date().toISOString(),createdBy:userName()});
   saveData();state.tab='maintenance';render();
 };
 window.vmAddDefect=function(e){
   e.preventDefault();const s=store(),v=s.vans.find(x=>String(x.id)===String(window._vmSelectedId));if(!v)return;
   const fd=new FormData(e.target),priority=String(fd.get('priority')||'Medium');
   const d={id:id(),vehicleId:v.id,priority,status:'Open',mileage:String(fd.get('mileage')||''),description:String(fd.get('description')||''),reportedAt:new Date().toISOString(),reportedBy:userName()};
   s.vehicleDefects.unshift(d);
   if(priority==='Critical'){if(!v.maintenanceHold)v.maintenancePreviousStatus={status:v.status||'',availability:v.availability||'',hireStatus:v.hireStatus||''};v.maintenanceHold=true;v.maintenanceHoldReason=d.description;v.status='Unavailable';v.availability='Unavailable';v.hireStatus='Unavailable';}
   saveData();
   try{if(typeof addNotification==='function')addNotification(priority==='Critical'?'warning':'info','Vehicle problem reported',vehicleName(v)+': '+d.description,'vehicle-defect-'+d.id)}catch(_){}
   state.tab='problems';render();
 };
 window.vmSetDefect=function(defectId,status){
   const s=store(),d=s.vehicleDefects.find(x=>String(x.id)===String(defectId));if(!d)return;
   d.status=status;d.updatedAt=new Date().toISOString();d.updatedBy=userName();
   const v=s.vans.find(x=>String(x.id)===String(d.vehicleId));
   if(v){const stillCritical=s.vehicleDefects.some(x=>String(x.vehicleId)===String(v.id)&&x.priority==='Critical'&&x.status!=='Closed');v.maintenanceHold=stillCritical;if(!stillCritical){v.maintenanceHoldReason='';const prev=v.maintenancePreviousStatus||{};v.status=prev.status||'Available';v.availability=prev.availability||'Available';v.hireStatus=prev.hireStatus||'Available';delete v.maintenancePreviousStatus;}}
   saveData();state.tab='problems';render();
 };
})();
function vehicleCriticalDefect(vehicleId){
 const defects=Array.isArray(data.vehicleDefects)?data.vehicleDefects:[];
 return defects.find(d=>String(d.vehicleId)===String(vehicleId)&&d.priority==='Critical'&&d.status!=='Closed')||null;
}
function vehicleSafetyBlocked(vehicleId){
 const v=(data.vans||[]).find(x=>String(x.id)===String(vehicleId));
 return !!(vehicleCriticalDefect(vehicleId)||(v&&v.maintenanceHold));
}
function vehicleSafetyLabel(vehicleId){
 const d=vehicleCriticalDefect(vehicleId);
 return d?('Critical: '+(d.description||'Unresolved defect')):'Vehicle marked out of service';
}
// Keep the hire form's vehicle safety warning and Save control in sync with the selected van.
window.validateHireVehicleSafety=function(){
 const select=document.getElementById('hv_van');
 const warning=document.getElementById('hv_safety_warning');
 const saveButton=[...document.querySelectorAll('#modal button')].find(b=>/^saveHireVehicle\(/.test(b.getAttribute('onclick')||''));
 const vehicleId=select?.value||'';
 const blocked=!!(vehicleId&&vehicleSafetyBlocked(vehicleId));
 if(warning){
  warning.style.display=blocked?'block':'none';
  warning.textContent=blocked?'This vehicle cannot be hired: '+vehicleSafetyLabel(vehicleId)+'. Resolve the defect or select another vehicle.':'';
 }
 if(saveButton)saveButton.disabled=blocked;
 return !blocked;
};
function vehicleAssignmentChoices(className,selectedIds){
 const selected=(selectedIds||[]).map(String);
 return (data.vans||[]).map(vn=>{
  const blocked=vehicleSafetyBlocked(vn.id),checked=selected.includes(String(vn.id));
  return `<label class="multi-row" style="${blocked?'opacity:.65':''}">
   <input class="${className}" type="checkbox" value="${esc(vn.id)}" ${checked&&!blocked?'checked':''} ${blocked?'disabled':''}>
   <span>${esc(vn.name)}${blocked?` <b style="color:#ff9b9b">⚠ UNAVAILABLE · ${esc(vehicleSafetyLabel(vn.id))}</b>`:''}</span>
  </label>`;
 }).join('')||'<div class="muted">No vehicles in fleet.</div>';
}

function showPage(page){
 
 if(page==='marquee')page='equipment';
 if(typeof window.backstageAllowedPage==='function'&&!window.backstageAllowedPage(page)){alert('You do not have access to this area.');return false;}
 const navPage=(page==='jobs'?'events':page);
 document.querySelectorAll('.pwa-nav [data-nav-page]').forEach(btn=>{const active=btn.dataset.navPage===navPage;btn.classList.toggle('active',active);if(active)btn.setAttribute('aria-current','page');else btn.removeAttribute('aria-current');});
 if(typeof syncBackstageMenuActive==='function')syncBackstageMenuActive(page);
 ['dashboard','create','equipment','vehicles','events','jobs','portaloo','marquee','activity','notifications','windForecast','hours','crewManagement','appTutorials','crewEdit','scanner','hireVehicles','expenseClaims','reportsData','vehicleMaintenance','customers','staffCalendar','dryHire','pricing','settings'].forEach(id=>{
   const el=document.getElementById(id);
   if(el)el.classList.toggle('hidden',id!==page);
 });
 if(page==='scanner')startScan();else stopScan();
 try{render();}catch(renderError){console.error('Shared render error',renderError);}
 if(page==='staffCalendar'&&typeof renderStaffCalendar==='function')renderStaffCalendar();
 if(page==='reportsData'){try{renderReportsData();}catch(err){console.error('Reports & Data render failed',err);const reportEl=document.getElementById('reportsData');if(reportEl)reportEl.innerHTML=`<div class="card"><h2>Reports &amp; Data</h2><p>There was a problem displaying the reports.</p><p class="muted">Your live records have not been changed.</p><details><summary>Technical details</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(err?.message||String(err))}</pre></details><button onclick="showPage('reportsData')">Try again</button></div>`;}}
 if(page==='customers'){
   const customerEl=document.getElementById('customers');if(customerEl)customerEl.classList.remove('hidden');
   try{renderCustomerDirectoryBV170();}catch(customerError){console.error('Customer Directory render failed',customerError);if(customerEl)customerEl.innerHTML='<div class="card"><h2>Customer Directory</h2><p>Customer Directory could not load.</p><p class="muted">'+String(customerError&&customerError.message||customerError).replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]))+'</p></div>';}
 }
 if(page==='vehicleMaintenance'){
   const maintenanceEl=document.getElementById('vehicleMaintenance');
   if(maintenanceEl)maintenanceEl.classList.remove('hidden');
   try{renderVehicleMaintenance();}catch(maintenanceError){
     console.error('Vehicle Maintenance render failed',maintenanceError);
     if(maintenanceEl)maintenanceEl.innerHTML='<div class="card"><h2>🔧 Vehicle Maintenance</h2><p>Vehicle Maintenance could not load its records.</p><p class="muted">Diagnostic: '+String(maintenanceError&&maintenanceError.message||maintenanceError||'Unknown error').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))+'</p><p class="muted">Your cloud connection is separate; no vehicle or job records have been changed by this error.</p><button class="secondary" onclick="renderVehicleMaintenance()">Try again</button></div>';
   }
 }
 if(page==='settings'&&typeof renderBackstageSettings==='function')renderBackstageSettings();
 if(page==='pricing'&&typeof renderKrakonPricing==='function')renderKrakonPricing();
 if(page==='windForecast')loadWindForecast();
 window.scrollTo({top:0,behavior:'smooth'});
}

function ensureTasks(){if(!Array.isArray(data.tasks))data.tasks=[];return data.tasks;}
function addOffJobTask(){
 ensureTasks();
 openModal('<h2>＋ Add task</h2><label>Task title</label><input id="offTaskTitle" maxlength="120" placeholder="What needs doing?"><label>Details</label><textarea id="offTaskDetails" rows="3" placeholder="Optional notes"></textarea><label>Due date</label><input id="offTaskDue" type="date"><div class="actions"><button onclick="saveOffJobTask()">Save task</button><button class="secondary" onclick="closeModal()">Cancel</button></div>');
}
function saveOffJobTask(){
 const title=document.getElementById('offTaskTitle')?.value.trim();if(!title){alert('Enter a task title.');return;}
 ensureTasks();data.tasks.unshift({id:makeId('task'),title,details:document.getElementById('offTaskDetails')?.value.trim()||'',due:document.getElementById('offTaskDue')?.value||'',status:'Open',createdAt:new Date().toISOString()});
 save();closeModal();renderNotifications();renderNotificationBadge();
}
function completeOffJobTask(id){
 ensureTasks();const t=data.tasks.find(x=>String(x.id)===String(id));if(!t)return;
 if(t.status==='Complete'){t.status='Open';delete t.completedAt;}else{t.status='Complete';t.completedAt=new Date().toISOString();}
 save();renderNotifications();renderNotificationBadge();
}
function deleteOffJobTask(id){if(!requireTaskDelete())return;ensureTasks();data.tasks=data.tasks.filter(x=>String(x.id)!==String(id));save();renderNotifications();renderNotificationBadge();}
function markNotificationsRead(){ensureNotifications();data.notifications.forEach(n=>n.read=true);save();renderNotifications();renderNotificationBadge();}

function backstageSafeDateLabel(value,options={dateStyle:'medium',timeStyle:'short'}){if(value===undefined||value===null||value==='')return 'Date not recorded';const d=new Date(value);return Number.isNaN(d.getTime())?'Date not recorded':d.toLocaleString('en-GB',options)}
function renderNotifications(){const el=document.getElementById('notifications');if(!el)return;ensureNotifications();ensureTasks();const arr=data.notifications.filter(n=>!/^wind-/i.test(String(n.key||''))&&!/wind warning|wind alert|gusts? up to/i.test(String(n.title||'')+' '+String(n.message||'')));const tasks=data.tasks;const openTasks=tasks.filter(t=>t.status!=='Complete');const doneTasks=tasks.filter(t=>t.status==='Complete');el.innerHTML=`<div class="card"><div class="section-head"><div><h2 style="margin:0">🔔 Notification Centre</h2><div class="muted">Alerts, reminders and off-job tasks.</div></div><div class="notification-toolbar"><button onclick="addOffJobTask()">＋ Task</button><button class="secondary" onclick="markNotificationsRead()">Mark as read</button></div></div><div class="small" style="margin:8px 0">Phone notifications require permission. Wind alerts are shown on the Wind page.</div></div><div class="card"><div class="section-head"><div><h3 style="margin:0">📋 Off-Job Tasks</h3><div class="muted">Warehouse and general crew jobs that aren't linked to an event.</div></div></div><div class="task-list">${openTasks.map(t=>`<div class="task-card"><div class="task-head"><input class="task-check" type="checkbox" onchange="completeOffJobTask('${t.id}')"><div style="flex:1"><div class="task-title">${esc(t.title)}</div>${t.details?`<div style="margin-top:5px">${esc(t.details)}</div>`:''}<div class="task-meta">${t.due?`Due ${new Date(t.due+'T12:00:00').toLocaleDateString('en-GB')} • `:''}Added ${backstageSafeDateLabel(t.createdAt)}</div></div><div class="task-actions">${canDeleteJobs()?`<button class="danger" onclick="deleteOffJobTask('${t.id}')">Delete</button>`:''}</div></div></div>`).join('')||'<div class="empty">No open off-job tasks.</div>'}</div>${doneTasks.length?`<details style="margin-top:12px"><summary>Completed tasks (${doneTasks.length})</summary><div class="task-list">${doneTasks.map(t=>`<div class="task-card done"><div class="task-head"><input class="task-check" type="checkbox" checked onchange="completeOffJobTask('${t.id}')"><div style="flex:1"><div class="task-title">${esc(t.title)}</div>${t.details?`<div style="margin-top:5px">${esc(t.details)}</div>`:''}<div class="task-meta">Completed ${t.completedAt?backstageSafeDateLabel(t.completedAt):''}</div></div><div class="task-actions">${canDeleteJobs()?`<button class="danger" onclick="deleteOffJobTask('${t.id}')">Delete</button>`:''}</div></div></div>`).join('')}</div></details>`:''}</div><div class="card"><div class="section-head"><div><h3 style="margin:0">🔔 Notifications</h3><div class="muted">Portaloo servicing and general reminders.</div></div></div>${arr.length?arr.map(n=>`<div class="card notification-card ${n.type==='alert'?'alert':n.type==='warning'?'warning':''}" style="opacity:${n.read?'.72':'1'}"><div class="row"><div><b>${esc(n.title)}</b><div style="margin-top:5px">${esc(n.message)}</div><div class="notification-time">${backstageSafeDateLabel(n.at)}</div></div>${n.read?'':'<span class="badge">NEW</span>'}</div></div>`).join(''):'<div class="notification-empty">No notifications yet.</div>'}</div>`;renderNotificationBadge();}

function render(){data.hours=Array.isArray(data.hours)?data.hours:[];
(data.users||[]).forEach(u=>{u.holidayAllowance=Math.max(0,Math.floor(Number(u.holidayAllowance)||0));u.holidayAllowanceYear=Number(u.holidayAllowanceYear)||new Date().getFullYear();u.avatarColor=u.avatarColor||'#5a341d';u.avatar=u.avatar||{skin:'#f1c7a5',hairStyle:'short',hairColor:u.avatarColor,beardStyle:'full',beardColor:u.avatarColor,extra:'none'};u.avatar.skin=u.avatar.skin||'#f1c7a5';u.avatar.hairStyle=u.avatar.hairStyle||'short';u.avatar.hairColor=u.avatar.hairColor||u.avatarColor;u.avatar.beardStyle=u.avatar.beardStyle||'full';u.avatar.beardColor=u.avatar.beardColor||u.avatar.hairColor;u.avatar.extra=u.avatar.extra||'none';});
function ensureWageSettings(u){if(!u)return;u.wageSettings=u.wageSettings||{};const w=u.wageSettings;const valid=v=>v!==undefined&&v!==null&&v!==''&&Number.isFinite(Number(v));if(!valid(w.standardRate))w.standardRate=0;if(!valid(w.enhanced1Rate))w.enhanced1Rate=0;if(!valid(w.enhanced2Rate))w.enhanced2Rate=0;if(!valid(w.taxPercent))w.taxPercent=0;w.standardRate=Math.max(0,Number(w.standardRate));w.enhanced1Rate=Math.max(0,Number(w.enhanced1Rate));w.enhanced2Rate=Math.max(0,Number(w.enhanced2Rate));w.taxPercent=Math.max(0,Math.min(100,Number(w.taxPercent)));return w}
(data.users||[]).forEach(ensureWageSettings);
(data.hours||[]).forEach(h=>{if(!h.rateType)h.rateType='standard';if(h.rateSnapshot==null){const u=(data.users||[]).find(x=>x.id===h.userId);h.rateSnapshot=ensureWageSettings(u)?.[h.rateType==='enhanced1'?'enhanced1Rate':h.rateType==='enhanced2'?'enhanced2Rate':'standardRate']||15;}});refreshAllEventStatuses();const hu=document.getElementById('headerUser');if(hu){const n=currentUser()?.name||'';hu.textContent=n?n.split(/\s+/)[0]:'Local';}const hi=document.getElementById('headerCrewIcon');if(hi){const cu=currentUser();hi.innerHTML=cu?crewAvatarSVG(cu,30):'🧔';}const renderTasks=[
 ['dashboard',renderDash],['create',renderCreate],['equipment',renderEquipment],['vehicles',renderVehicles],
 ['events',renderEvents],['jobs',renderJobs],['portaloo',renderPortaloo],
 ['marquee',renderMarquee],['dryHire',renderDryHire],['activity',renderActivity],['notifications',renderNotifications]
 ];
 renderTasks.forEach(([target,fn])=>{if(typeof window.backstageAllowedPage==='function'&&!window.backstageAllowedPage(target)){const hiddenHost=document.getElementById(target);if(hiddenHost)hiddenHost.innerHTML='';return;}try{fn()}catch(err){
  console.error('Backstage section render failed:',target,err);
  const host=document.getElementById(target);
  if(host)host.innerHTML='<div class="card"><h2>Section temporarily unavailable</h2><p>'+String(err&&err.message||err||'Unknown error').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))+'</p><button class="secondary" onclick="showPage(\''+target+'\')">Try again</button></div>';
 }});const guarded=(id,fn)=>{const el=document.getElementById(id);if(!el||el.classList.contains('hidden'))return;try{fn()}catch(err){console.error('Backstage section render failed:',id,err);el.innerHTML='<div class="card"><h2>Section temporarily unavailable</h2><p>'+String(err&&err.message||err||'Unknown error').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))+'</p><button class="secondary" onclick="showPage(\''+id+'\')">Try again</button></div>'}};
 guarded('crewEdit',()=>renderCrewEdit(crewEditId));
 guarded('hours',()=>{const hu=currentUser();if(hu)renderHoursPage(hu,currentPayPeriod(),false)});
 try{checkPortalooServiceNotifications()}catch(err){console.error('Portaloo notifications failed',err)}
 try{checkHireVehicleDateNotifications()}catch(err){console.error('Hire notifications failed',err)}
 try{renderNotificationBadge()}catch(err){console.error('Notification badge failed',err)}
   guarded('crewManagement',renderCrewManagementPage);
 guarded('appTutorials',renderAppTutorialsPage);
}


// Role-aware record visibility. These are UI scopes only; enforce the same rules
// in server/database policies before enabling authenticated multi-user access.
function backstageRoleId(){return String(currentUser()?.role||'crew').toLowerCase().replace(/[\s-]+/g,'_');}
function backstageIsPersonalRole(){return ['crew','driver'].includes(backstageRoleId())&&!can('crew.schedule')&&!can('jobs.assignCrew');}
function backstageAssignedToUser(record){const uid=String(currentUser()?.id||'');if(!uid||!record)return false;return arr(record.userIds).some(id=>String(id)===uid)||arr(record.crewIds).some(id=>String(id)===uid);}
function backstageVisibleEventJobs(){const rows=arr(data.events);return backstageIsPersonalRole()?rows.filter(backstageAssignedToUser):rows;}
function backstageVisibleLegacyJobs(){const rows=arr(data.jobs);return backstageIsPersonalRole()?rows.filter(backstageAssignedToUser):rows;}
function backstageVisiblePortalooJobs(){const rows=arr(data.portalooJobs);return backstageIsPersonalRole()?rows.filter(backstageAssignedToUser):rows;}
function backstageAssignedVehicleIds(){const uid=String(currentUser()?.id||'');const ids=new Set();backstageVisibleEventJobs().forEach(j=>arr(j.vanIds).forEach(id=>ids.add(String(id))));backstageVisiblePortalooJobs().forEach(j=>arr(j.vehicleIds).forEach(id=>ids.add(String(id))));return ids;}

function renderDash(){
 const d=document.getElementById('dashboard');if(!d)return;
 const events=backstageVisibleEventJobs();
 const vans=can('vehicles.view')?(backstageIsPersonalRole()?arr(data.vans).filter(v=>backstageAssignedVehicleIds().has(String(v.id))):arr(data.vans)):[];
 const items=can('equipment.view')?arr(data.items):[];
 const tasks=Array.isArray(data.tasks)?data.tasks:[];
 const todayKey=new Date().toISOString().slice(0,10);
 const todayEvents=events.filter(x=>String(x.date||x.startDate||'').slice(0,10)===todayKey&&x.status!=='Closed');
 const vehicleHire=vans.filter(x=>x.isHired||x.status==='On Hire'||x.hireStatus==='On Hire').length;
 const equipmentOut=items.filter(x=>/out|on job|hired|deployed/i.test(String(x.status||''))).reduce((n,x)=>n+(Number(x.totalQty)||1),0);
 const overdue=tasks.filter(x=>x.status!=='Complete'&&x.due&&String(x.due)<todayKey).length+events.filter(x=>/overdue/i.test(String(x.status||''))).length;
 const openTasks=tasks.filter(x=>x.status!=='Complete').length;
 const icon=(d)=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+d+'</svg>';
 const feature=(label,page,svg)=>'<button class="bs-feature" onclick="showPage(\''+page+'\')">'+icon(svg)+'<span>'+label+'</span></button>';
 const jobRows=events.filter(x=>x.status!=='Closed').slice().sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))).slice(0,3);
 const jobHtml=jobRows.map(j=>{const state=String(j.status||'Booked'),cls=/overdue/i.test(state)?'overdue':/setup/i.test(state)?'setup':'';const date=j.date||j.startDate||'';return '<button class="bs-today-job" onclick="showPage(\'events\')"><span><strong>'+esc(j.name||'Untitled job')+'</strong><small>'+esc(j.location||j.venue||'Location not set')+(date?' · '+esc(date):'')+'</small></span><span class="bs-job-state '+cls+'">'+esc(state)+'</span></button>'}).join('');
 const dateText=new Date().toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'});
 const role=backstageRoleId();
 if(['operations_manager','supervisor','warehouse','driver','crew'].includes(role)){
   const title={operations_manager:'Operations Control',supervisor:'Site Operations',warehouse:'Warehouse & Stores',driver:'Driver Workspace',crew:'My Backstage'}[role];
   const intro={operations_manager:'Your operational overview for jobs, people and equipment.',supervisor:'Your jobs, crew coordination and site activity.',warehouse:'Equipment movements, picking and loading for upcoming jobs.',driver:'Your assigned deliveries, vehicles and site information.',crew:'Your shifts, assigned work and personal hours.'}[role];
   const visibleLegacy=backstageVisibleLegacyJobs().filter(j=>getOperationalJobStatus(j).closed!==true);
   const visiblePortaloo=backstageVisiblePortalooJobs().filter(j=>j.status!=='Closed');
   const nextEvents=events.filter(j=>j.status!=='Closed').slice().sort((a,b)=>String(a.date||a.startDate||'').localeCompare(String(b.date||b.startDate||''))).slice(0,5);
   const nextLegacy=visibleLegacy.slice().sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))).slice(0,5);
   const equipmentRows=items.filter(x=>/out|on job|hired|deployed/i.test(String(x.status||''))).slice(0,6);
   const assignedVans=vans.slice(0,5);
   const row=(j,type)=>'<button class="bs-today-job" onclick="showPage(\''+(type==='legacy'?'jobs':type==='portaloo'?'portaloo':'events')+'\')"><span><strong>'+esc(j.name||'Untitled job')+'</strong><small>'+esc(j.location||j.venue||j.what3words||j.date||j.startDate||'Details not set')+'</small></span><span class="bs-job-state">'+esc(j.status||j.progress||'Booked')+'</span></button>';
   const section=(heading,content,empty)=>'<section><div class="bs-section-head"><h2>'+heading+'</h2></div><div class="bs-today-list">'+(content||'<div class="bs-empty-note">'+empty+'</div>')+'</div></section>';
   let body='';
   if(role==='crew'){
     body='<div class="bs-kpis"><div class="bs-kpi"><strong>'+events.filter(x=>x.status!=='Closed').length+'</strong><span>Assigned events</span></div><div class="bs-kpi"><strong>'+visibleLegacy.length+'</strong><span>Other jobs</span></div><div class="bs-kpi"><strong>'+visiblePortaloo.length+'</strong><span>Portaloo jobs</span></div></div>'+
       '<div class="bs-feature-grid">'+(can('crew.hours.viewOwn')?feature('My Hours','hours','<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4m8-4v4M3 9h18"/>'):'')+(can('crew.availability.manageOwn')?feature('My Availability','staffCalendar','<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4m8-4v4M3 9h18M7 13h3m4 0h3"/>'):'')+(can('documents.view')?'<button class="bs-feature" onclick="openMyDocuments()">'+icon('<path d="M6 2h9l4 4v16H6zM14 2v5h5"/>')+'<span>My Documents</span></button>':'')+(can('notifications.view')?feature('Notifications','notifications','<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/>'):'')+'</div>'+
       section('My Assigned Events',nextEvents.map(j=>row(j,'event')).join(''),'No events have been assigned to you yet.')+
       section('My Other Jobs',nextLegacy.map(j=>row(j,'legacy')).join(''),'No other jobs have been assigned to you.')+
       (can('portaloo.view')?section('My Portaloo Work',visiblePortaloo.slice(0,5).map(j=>row(j,'portaloo')).join(''),'No Portaloo work has been assigned to you.'):'');
   }else if(role==='driver'){
     body='<div class="bs-kpis"><div class="bs-kpi"><strong>'+events.filter(x=>x.status!=='Closed').length+'</strong><span>Assigned events</span></div><div class="bs-kpi"><strong>'+visiblePortaloo.length+'</strong><span>Portaloo deliveries</span></div><div class="bs-kpi"><strong>'+assignedVans.length+'</strong><span>Assigned vehicles</span></div></div>'+
       '<div class="bs-feature-grid">'+feature('My Jobs','events','<path d="M3 20 12 4l9 16H3Z"/>')+feature('My Vehicles','vehicles','<path d="M2 7h13v11H2zM15 11h4l3 4v3h-7z"/>')+(can('notifications.view')?feature('Notifications','notifications','<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/>'):'')+'</div>'+
       section('Your Assigned Work',nextEvents.map(j=>row(j,'event')).join('')+visiblePortaloo.slice(0,3).map(j=>row(j,'portaloo')).join(''),'Nothing has been assigned to you yet.')+
       section('Your Vehicles',assignedVans.map(v=>'<div class="bs-today-job"><span><strong>'+esc(v.name||'Vehicle')+'</strong><small>'+esc(v.registration||'Registration not recorded')+'</small></span><span class="bs-job-state">'+esc(v.status||v.availability||'Assigned')+'</span></div>').join(''),'No vehicles are currently assigned to your jobs.');
   }else if(role==='warehouse'){
     body='<div class="bs-kpis"><div class="bs-kpi"><strong>'+visibleLegacy.length+'</strong><span>Open jobs</span></div><div class="bs-kpi"><strong>'+equipmentOut+'</strong><span>Equipment out</span></div><div class="bs-kpi"><strong>'+items.length+'</strong><span>Equipment records</span></div></div>'+
       '<div class="bs-feature-grid">'+feature('Equipment','equipment','<rect x="3" y="5" width="18" height="14" rx="2"/>')+feature('Jobs & Pick Lists','jobs','<path d="M3 20 12 4l9 16H3Z"/>')+(can('equipment.scan')?feature('Scan Equipment','scanner','<path d="M3 5V3h4M17 3h4v4M21 17v4h-4M7 21H3v-4"/>'):'')+'</div>'+
       section('Upcoming Jobs',nextLegacy.map(j=>row(j,'legacy')).join('')+nextEvents.slice(0,3).map(j=>row(j,'event')).join(''),'No upcoming jobs found.')+
       section('Equipment Currently Out',equipmentRows.map(x=>'<div class="bs-today-job"><span><strong>'+esc(x.name||'Equipment item')+'</strong><small>'+esc(x.job||x.category||'Allocation recorded')+'</small></span><span class="bs-job-state">'+esc(x.status||'Out')+'</span></div>').join(''),'No equipment is currently marked as out.');
   }else if(role==='operations_manager'){
     body='<div class="bs-kpis"><div class="bs-kpi"><strong>'+events.filter(x=>x.status!=='Closed').length+'</strong><span>Active Events</span></div><div class="bs-kpi"><strong>'+visibleLegacy.length+'</strong><span>Open Jobs</span></div><div class="bs-kpi"><strong>'+equipmentOut+'</strong><span>Equipment Out</span></div><div class="bs-kpi"><strong>'+overdue+'</strong><span>Overdue</span></div></div>'+
       '<div class="bs-feature-grid">'+feature('Event Jobs','events','<path d="M3 20 12 4l9 16H3Z"/>')+feature('Crew & Scheduling','crewManagement','<circle cx="9" cy="8" r="3"/><path d="M3 20c0-4 2-6 6-6s6 2 6 6"/>')+feature('Equipment','equipment','<rect x="3" y="5" width="18" height="14" rx="2"/>')+feature('Vehicles','vehicles','<path d="M2 7h13v11H2zM15 11h4l3 4v3h-7z"/>')+(can('reports.view')?feature('Reports','reportsData','<path d="M4 19V5m0 14h16M8 15v-4m4 4V7m4 8V9"/>'):'')+'</div>'+
       section('Upcoming Operations',nextEvents.map(j=>row(j,'event')).join('')+nextLegacy.slice(0,3).map(j=>row(j,'legacy')).join(''),'No active operational jobs.');
   }else{
     body='<div class="bs-kpis"><div class="bs-kpi"><strong>'+todayEvents.length+'</strong><span>Today on site</span></div><div class="bs-kpi"><strong>'+visibleLegacy.length+'</strong><span>Open jobs</span></div><div class="bs-kpi"><strong>'+visiblePortaloo.length+'</strong><span>Portaloo jobs</span></div></div>'+
       '<div class="bs-feature-grid">'+feature('Event Jobs','events','<path d="M3 20 12 4l9 16H3Z"/>')+feature('Crew Schedule','staffCalendar','<circle cx="9" cy="8" r="3"/><path d="M3 20c0-4 2-6 6-6s6 2 6 6"/>')+feature('Equipment','equipment','<rect x="3" y="5" width="18" height="14" rx="2"/>')+feature('Portaloos','portaloo','<rect x="5" y="3" width="14" height="18" rx="2"/>')+'</div>'+
       section('Site & Event Jobs',nextEvents.map(j=>row(j,'event')).join('')+nextLegacy.slice(0,3).map(j=>row(j,'legacy')).join(''),'No active jobs to coordinate.');
   }
   d.innerHTML='<div class="bs-dashboard bs-role-workspace bs-role-'+role+'">'+
     '<div class="bs-welcome"><div><div class="eyebrow">'+esc(title.toUpperCase())+'</div><h1>Good '+(new Date().getHours()<12?'Morning':new Date().getHours()<18?'Afternoon':'Evening')+', '+esc((currentUser()?.name||'Team').split(/\\s+/)[0])+'</h1><p>'+intro+'</p></div><div class="bs-welcome-date">'+dateText+'</div></div>'+body+
     (role==='supervisor'?'<div id="dashboardCalendar"></div>':'')+'<div id="dashboardActivityList" class="bs-dashboard-weather-hidden"></div></div>';
   if(role==='supervisor')renderDashboardCalendar();
   return;
 }
 d.innerHTML='<div class="bs-dashboard">'+
 '<div class="bs-welcome"><div><h1>Good '+(new Date().getHours()<12?'Morning':new Date().getHours()<18?'Afternoon':'Evening')+', '+esc((currentUser()?.name||'Team').split(/\s+/)[0])+'</h1><p>Here\'s what\'s happening today.</p></div><div class="bs-welcome-date">'+dateText+'</div></div>'+
 '<div class="bs-kpis">'+
 (can('jobs.view')?'<div class="bs-kpi">'+icon('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4m8-4v4M3 9h18"/>')+'<strong>'+todayEvents.length+'</strong><span>My Events</span></div>':'')+
 (can('vehicles.view')?'<div class="bs-kpi">'+icon('<path d="M2 7h13v11H2zM15 11h4l3 4v3h-7z"/><circle cx="7" cy="19" r="2"/><circle cx="18" cy="19" r="2"/>')+'<strong>'+vehicleHire+'</strong><span>Vehicle Hire</span></div>':'')+
 (can('equipment.view')?'<div class="bs-kpi">'+icon('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5V3h10v2M8 9h8m-8 4h8m-8 4h5"/>')+'<strong>'+equipmentOut+'</strong><span>Equipment Out</span></div>':'')+
 (can('jobs.view')?'<div class="bs-kpi overdue">'+icon('<path d="M12 3 2 21h20L12 3Z"/><path d="M12 9v5m0 3h.01"/>')+'<strong>'+overdue+'</strong><span>Overdue</span></div>':'')+
 '</div>'+
 '<div class="bs-feature-grid">'+
 (can('jobs.view')?feature('Jobs','events','<path d="M3 20 12 4l9 16H3Z"/><path d="M7 20 12 12l5 8M12 4v8"/>'):'')+
 (can('equipment.view')?feature('Equipment','equipment','<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5V3h10v2M8 9h8m-8 4h8"/>'):'')+
 (can('vehicles.view')?feature('Vehicles','vehicles','<path d="M2 7h13v11H2zM15 11h4l3 4v3h-7z"/><circle cx="7" cy="19" r="2"/><circle cx="18" cy="19" r="2"/>'):'')+
 (can('portaloo.view')?feature('Portaloos','portaloo','<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8m-8 4h8m-8 4h5M9 21v-3m6 3v-3"/>'):'')+
 (can('vehicles.view')?feature('Hire','hireVehicles','<path d="M2 7h13v11H2zM15 11h4l3 4v3h-7z"/><circle cx="7" cy="19" r="2"/><circle cx="18" cy="19" r="2"/>'):'')+
 (can('crew.view')?feature('Crew','crewManagement','<circle cx="9" cy="8" r="3"/><path d="M3 20c0-4 2-6 6-6s6 2 6 6m0-9a3 3 0 1 0 0-6m1 9c3 0 5 2 5 5"/>'):'')+
 (can('notifications.view')?feature('Tasks','notifications','<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2m-7 6 2 2 4-4m-6 8h8"/>'):'')+
 (can('notifications.view')?feature('Notifications','notifications','<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>'):'')+
 (can('crew.hours.viewOwn')&&!can('crew.hours.viewAll')?feature('My Hours','hours','<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4m8-4v4M3 9h18m3 5-3 3-2-2"/>'):'')+
 '</div>'+
 '<section><div class="bs-section-head"><h2>Today\'s Jobs</h2><button class="bs-text-link" onclick="showPage(\'events\')">View All →</button></div><div class="bs-today-list">'+(jobHtml||'<div class="bs-empty-note">No jobs scheduled for today.</div>')+'</div></section>'+
 '<div id="dashboardCalendar"></div><div id="dashboardWeather" class="bs-dashboard-weather-hidden"></div><div id="weatherUpdated" class="bs-dashboard-weather-hidden"></div><div id="dashboardActivityList" class="bs-dashboard-weather-hidden"></div>'+
 '</div>';
 renderDashboardCalendar();renderDashboardActivity();loadDashboardWeather();updateGoogleSyncUI();
}

function renderDashboardActivity(){const el=document.getElementById('dashboardActivityList');if(!el)return;const rows=[...(data.history||[])].slice().reverse().slice(0,8);el.innerHTML=rows.length?activityRows(rows):'<div class="notification-empty">No activity recorded yet.</div>';}
async function loadDashboardWeather(){
 const box=document.getElementById('dashboardWeather'); if(!box)return;
 try{
   const url='https://api.open-meteo.com/v1/forecast?latitude=49.4555&longitude=-2.5368&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m&hourly=wind_speed_10m,wind_gusts_10m,wind_direction_10m,precipitation_probability&forecast_days=1&wind_speed_unit=mph&timezone=Europe%2FLondon';
   const r=await fetch(url,{cache:'no-store'}); if(!r.ok)throw new Error('Weather request failed');
   const w=await r.json(), c=w.current||{};
   const kmh=Number(c.wind_speed_10m||0), gust=Number(c.wind_gusts_10m||0), temp=Number(c.temperature_2m);
   const dir=windDirection(c.wind_direction_10m);
   const code=weatherDescription(c.weather_code);
   const now=new Date(c.time);
   const hourly=w.hourly||{};
   const times=hourly.time||[], idx=times.findIndex(t=>t===c.time);
   const rain=idx>=0?Number(hourly.precipitation_probability?.[idx]||0):null;
   box.innerHTML=`<div class="weather-main"><div class="weather-temp">${Number.isFinite(temp)?Math.round(temp)+'°':''}</div><div class="weather-desc"><b>${esc(code)}</b><span>Guernsey • ${esc(formatWeatherTime(now))}</span></div></div><div class="weather-grid"><div><b>💨 ${Math.round(kmh)} mph</b><span>Wind ${esc(dir)}</span></div><div class="weather-wind"><b>🌬️ ${Math.round(gust)} mph</b><span>Gusts</span></div><div><b>💧 ${Math.round(Number(c.relative_humidity_2m||0))}%</b><span>Humidity</span></div><div><b>🌧️ ${rain===null?'--':Math.round(rain)+'%'}</b><span>Rain chance</span></div></div>`;   updateHeaderWind(kmh,gust); checkWindNotification(kmh,gust);
   const u=document.getElementById('weatherUpdated'); if(u)u.textContent='Live • '+formatWeatherTime(new Date());
 }catch(e){box.innerHTML='<div class="weather-error">Weather feed unavailable. Tap Dashboard again to retry.</div>';const u=document.getElementById('weatherUpdated');if(u)u.textContent='Offline';updateHeaderWind(null,null);}
}
function updateHeaderWind(kmh,gust){const el=document.getElementById('headerWind'),dot=document.getElementById('headerWindDot');if(!el||!dot)return;if(!Number.isFinite(Number(kmh))){el.textContent='-- / --';dot.className='wind-dot';return}const k=Number(kmh),g=Number(gust)||0;let level='';if(k>=25||g>=34)level='red';else if(k>=16||g>=25)level='amber';el.textContent=`${Math.round(k)} / ${Math.round(g)} mph`;dot.className='wind-dot '+level;dot.title=level==='red'?'High wind indicator':level==='amber'?'Elevated wind indicator':'Wind currently below the app alert thresholds';}
function windDirection(deg){if(!Number.isFinite(Number(deg)))return '--';const dirs=['N','NE','E','SE','S','SW','W','NW'];return dirs[Math.round(Number(deg)/45)%8]}
function weatherDescription(code){const m={0:'Clear sky',1:'Mainly clear',2:'Partly cloudy',3:'Overcast',45:'Fog',48:'Depositing rime fog',51:'Light drizzle',53:'Drizzle',55:'Heavy drizzle',56:'Freezing drizzle',57:'Heavy freezing drizzle',61:'Light rain',63:'Rain',65:'Heavy rain',66:'Freezing rain',67:'Heavy freezing rain',71:'Light snow',73:'Snow',75:'Heavy snow',77:'Snow grains',80:'Rain showers',81:'Rain showers',82:'Heavy rain showers',85:'Snow showers',86:'Heavy snow showers',95:'Thunderstorm',96:'Thunderstorm with hail',99:'Thunderstorm with hail'};return m[Number(code)]||'Current conditions'}
function formatWeatherTime(d){try{return new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false}).format(d)}catch(e){return ''}}
function windSpeedText(v){return Number.isFinite(Number(v))?Math.round(Number(v))+' mph':'--'}
function windDayName(s){const d=new Date(s+'T12:00:00');return d.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'short'})}
async function loadWindForecast(){
 const el=document.getElementById('windForecast');if(!el)return;
 el.innerHTML=`<div class="card"><div class="section-head"><div><h2 style="margin:0">🌬️ Guernsey Wind Forecast</h2><div class="muted">Three-day forecast for outdoor and marquee planning.</div></div><button class="secondary" onclick="loadWindForecast()">Refresh</button></div><div class="weather-loading">Loading three-day forecast…</div></div>`;
 try{
  const url='https://api.open-meteo.com/v1/forecast?latitude=49.4555&longitude=-2.5368&current=temperature_2m,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m&hourly=wind_speed_10m,wind_gusts_10m,wind_direction_10m,precipitation_probability,weather_code&daily=weather_code,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,temperature_2m_max,precipitation_probability_max&forecast_days=3&wind_speed_unit=mph&timezone=Europe%2FLondon';
  const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw new Error('Forecast request failed');const w=await r.json(),d=w.daily||{},h=w.hourly||{},c=w.current||{};
  const days=(d.time||[]).map((date,i)=>({date,code:d.weather_code?.[i],wind:d.wind_speed_10m_max?.[i],gust:d.wind_gusts_10m_max?.[i],dir:d.wind_direction_10m_dominant?.[i],temp:d.temperature_2m_max?.[i],rain:d.precipitation_probability_max?.[i]}));
  updateHeaderWind(c.wind_speed_10m,c.wind_gusts_10m);
  const dayCards=days.map(x=>`<div class="wind-day-card"><h3>${esc(windDayName(x.date))}</h3><div class="muted">${esc(weatherDescription(x.code))}</div><div class="wind-stat"><span>Max wind</span><b>${windSpeedText(x.wind)}</b></div><div class="wind-stat"><span>Max gust</span><b>${windSpeedText(x.gust)}</b></div><div class="wind-stat"><span>Direction</span><b>${esc(windDirection(x.dir))}</b></div><div class="wind-stat"><span>High</span><b>${Number.isFinite(Number(x.temp))?Math.round(Number(x.temp))+'°C':'--'}</b></div><div class="wind-stat"><span>Rain chance</span><b>${Number.isFinite(Number(x.rain))?Math.round(Number(x.rain))+'%':'--'}</b></div></div>`).join('');
  const times=h.time||[];const today=(c.time||'').slice(0,10);const rows=times.map((t,i)=>({t,i})).filter(x=>x.t.slice(0,10)===today&&[6,9,12,15,18,21].includes(Number(x.t.slice(11,13)))).map(x=>`<tr><td>${esc(x.t.slice(11,16))}</td><td>${windSpeedText(h.wind_speed_10m?.[x.i])}</td><td>${windSpeedText(h.wind_gusts_10m?.[x.i])}</td><td>${esc(windDirection(h.wind_direction_10m?.[x.i]))}</td><td>${Number.isFinite(Number(h.precipitation_probability?.[x.i]))?Math.round(Number(h.precipitation_probability[x.i]))+'%':'--'}</td></tr>`).join('');
  const current=`<div class="weather-grid"><div><b>💨 ${windSpeedText(c.wind_speed_10m)}</b><span>Current wind</span></div><div class="weather-wind"><b>🌬️ ${windSpeedText(c.wind_gusts_10m)}</b><span>Current gusts</span></div><div><b>🧭 ${esc(windDirection(c.wind_direction_10m))}</b><span>Direction</span></div><div><b>${Number.isFinite(Number(c.temperature_2m))?Math.round(Number(c.temperature_2m))+'°C':'--'}</b><span>Temperature</span></div></div>`;
  const warning=days.some(x=>Number(x.wind)>=25||Number(x.gust)>=34)?'<div class="card" style="border-color:#e24b4b"><b>⚠️ Strong wind forecast</b><div class="muted">At least one forecast day reaches 25 mph average wind or 34 mph gusts. Check site-specific conditions and equipment guidance before outdoor work.</div></div>':days.some(x=>Number(x.wind)>=16||Number(x.gust)>=25)?'<div class="card" style="border-color:#d6a22b"><b>⚠️ Elevated wind forecast</b><div class="muted">At least one forecast day reaches 16 mph average wind or 25 mph gusts. Review the forecast before planning outdoor work.</div></div>':'';
  el.innerHTML=`<div class="card"><div class="section-head"><div><h2 style="margin:0">🌬️ Guernsey Wind Forecast</h2><div class="muted">Guernsey • Open-Meteo forecast • Updated ${esc(formatWeatherTime(new Date()))}</div></div><button class="secondary" onclick="loadWindForecast()">Refresh</button></div>${current}</div>${warning}<div class="card"><h2>Next 3 days</h2><div class="muted">Daily maximum wind and gust estimates. Forecasts can change, so check again before a build.</div><div class="wind-day-grid">${dayCards}</div><div class="small muted">Wind speeds shown in mph. These are forecast values, not site-specific safety limits.</div></div><div class="card"><h2>Today's wind by time</h2><div class="wind-hourly-wrap"><table class="wind-hourly"><thead><tr><th>Time</th><th>Wind</th><th>Gusts</th><th>Direction</th><th>Rain</th></tr></thead><tbody>${rows||'<tr><td colspan="5">Hourly forecast unavailable.</td></tr>'}</tbody></table></div></div><div class="card"><div class="section-head"><div><h2 style="margin:0">Windfinder</h2><div class="muted">Open Windfinder's Guernsey forecast for another view and local wind reports.</div></div></div><button class="block" onclick="window.open('https://www.windfinder.com/forecast/guernsey','_blank','noopener')">Open Windfinder Guernsey ↗</button></div>`;
 }catch(e){el.innerHTML=`<div class="card"><h2>🌬️ Guernsey Wind Forecast</h2><div class="weather-error">The in-app forecast is temporarily unavailable. Please try again, or open Windfinder directly.</div><button onclick="window.open('https://www.windfinder.com/forecast/guernsey','_blank','noopener')">Open Windfinder Guernsey ↗</button><button class="secondary" onclick="loadWindForecast()">Try forecast again</button></div>`;}
}


// Google Calendar cloud integration disabled for local Backstage development.
let googleTokenClient=null, googleAccessToken='', googleBusy=false;
function updateGoogleSyncUI(){const status=document.getElementById('googleSyncStatus');if(status)status.textContent='Disabled in local development mode';}
function connectGoogleCalendar(){alert('Google Calendar connection is disabled in this local development build.');return false;}
async function syncAllJobsToGoogle(){return false;}
function disconnectGoogleCalendar(){googleAccessToken='';googleTokenClient=null;updateGoogleSyncUI();}
async function syncGoogleJob(){return false;}
async function syncGoogleEvent(){return false;}

let calendarDate = new Date();
calendarDate.setHours(0,0,0,0);
let calendarView = 'agenda';
let calendarFilter = 'all';
function backstageDateUK(value){if(!value)return '';const raw=String(value);const m=raw.match(/^(\d{4})-(\d{2})-(\d{2})/);if(!m){const d=new Date(raw);return Number.isNaN(d.getTime())?raw:d.toLocaleDateString('en-GB',{day:'2-digit',month:'2-digit',year:'2-digit'});}return `${m[3]}/${m[2]}/${m[1].slice(-2)}`;}
function calendarDateKey(d){const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,'0'),day=String(d.getDate()).padStart(2,'0');return `${y}-${m}-${day}`;}
function calendarParseDate(s){if(!s)return null;const p=String(s).split('-').map(Number);if(p.length!==3||!p[0]||!p[1]||!p[2])return null;return new Date(p[0],p[1]-1,p[2]);}
function calendarWeekStart(d){const x=new Date(d);x.setHours(0,0,0,0);x.setDate(x.getDate()-((x.getDay()+6)%7));return x;}
function calendarAddDays(d,n){const x=new Date(d);x.setDate(x.getDate()+n);return x;}
function calendarFirstValue(obj,keys){for(const k of keys){const v=obj?.[k];if(v!==undefined&&v!==null&&String(v).trim()!=='')return v;}return '';}
function calendarGetEvents(){
 const out=[];const add=e=>{if(e&&e.start){e.end=e.end&&e.end>=e.start?e.end:e.start;out.push(e);}};
 (data.events||[]).forEach(j=>{const start=calendarFirstValue(j,['eventDate','date','startDate','start','onsiteDate']);const end=calendarFirstValue(j,['endDate','finishDate','end'])||start;if(!start)return;add({id:j.id,name:j.name||j.title||'Event job',type:'event',status:j.status||'Booked',start:String(start).slice(0,10),end:String(end||start).slice(0,10),detail:j.location||j.venue||'Event / Job',location:j.what3words||j.location||j.venue||'',customer:j.customer?.company||j.customer?.name||'',timeStart:calendarFirstValue(j,['startTime','onsiteTime','time','eventTime']),timeEnd:calendarFirstValue(j,['endTime','finishTime']),source:j});});
 (data.portalooJobs||[]).forEach(j=>{const start=calendarFirstValue(j,['startDate','date','deliveryDate']);const end=j.rolling?start:(calendarFirstValue(j,['endDate','returnDate','collectionDate'])||start);if(!start||j.status==='Closed')return;add({id:j.id,name:j.name||'Portaloo booking',type:'portaloo',status:j.status||'Booked',start:String(start).slice(0,10),end:String(end||start).slice(0,10),detail:(j.quantity?j.quantity+' units · ':'')+'Portaloo Hire',location:j.what3words||j.location||'',customer:j.customer?.company||j.customer?.name||'',timeStart:calendarFirstValue(j,['deliveryTime','startTime','time']),timeEnd:calendarFirstValue(j,['collectionTime','endTime']),source:j});});
 const hires=(data&&data.v51&&Array.isArray(data.v51.hireVehicles))?data.v51.hireVehicles:[];
 hires.forEach(j=>{if(!j.start)return;const returned=!!j.returned||['Complete','Closed','Checked & Returned'].includes(j.status);const start=String(j.start).slice(0,10),end=String(j.end||j.start).slice(0,10);add({id:j.id,name:j.vehicleName||'Vehicle Hire',type:'hire',status:returned?'Returned':j.status||'Booked',start,end,detail:[[j.registration,j.customer].filter(Boolean).join(' · ')||'Van Hire',returned?'Returned':''].filter(Boolean).join(' · '),location:j.location||'',customer:j.customer||'',timeStart:calendarFirstValue(j,['startTime','time']),timeEnd:calendarFirstValue(j,['endTime']),source:j});});
 return out;
}
function calendarEventsForRange(start,end){const a=calendarDateKey(start),b=calendarDateKey(end);return calendarGetEvents().filter(e=>{if(backstageIsPersonalRole()){if(e.type==='event'&&!backstageAssignedToUser(e.source))return false;if(e.type==='portaloo'&&!backstageAssignedToUser(e.source))return false;if(e.type==='hire')return false;}return e.start<=b&&e.end>=a}).filter(e=>calendarFilter==='all'||(calendarFilter==='events'&&e.type==='event')||(calendarFilter==='vans'&&e.type==='hire')||(calendarFilter==='portaloo'&&e.type==='portaloo'));}
function openCalendarEvent(type,id){if(type==='event'){showPage('events');setTimeout(()=>viewEventJob(id),80);}else if(type==='portaloo'){showPage('portaloo');setTimeout(()=>viewPortalooJob(id),80);}else if(type==='hire'){showPage('hireVehicles');setTimeout(()=>{const h=(data.v51?.hireVehicles||[]).find(x=>x.id===id);if(h)editHireVehicle(id);},80);}}
function changeCalendarPeriod(delta){if(calendarView==='timeline')calendarDate=calendarAddDays(calendarDate,delta);else if(calendarView==='agenda')calendarDate=calendarAddDays(calendarDate,delta*7);else calendarDate=new Date(calendarDate.getFullYear(),calendarDate.getMonth()+delta,1);renderDashboardCalendar();}
function resetCalendarPeriod(){calendarDate=new Date();calendarDate.setHours(0,0,0,0);renderDashboardCalendar();}
function setCalendarView(view){if(['agenda','timeline','month'].includes(view)){calendarView=view;renderDashboardCalendar();}}
function setCalendarFilter(filter){calendarFilter=filter;renderDashboardCalendar();}
function calendarPeriod(){if(calendarView==='timeline')return {start:new Date(calendarDate),end:new Date(calendarDate)};if(calendarView==='agenda'){const start=calendarWeekStart(calendarDate);return {start,end:calendarAddDays(start,6)};}return {start:new Date(calendarDate.getFullYear(),calendarDate.getMonth(),1),end:new Date(calendarDate.getFullYear(),calendarDate.getMonth()+1,0)};}
function calendarRangeLabel(start,end){const opts={day:'numeric',month:'short'};if(calendarView==='timeline')return start.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'});if(calendarView==='agenda'){const a=start.toLocaleDateString('en-GB',opts),b=end.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:start.getFullYear()===end.getFullYear()?undefined:'numeric'});return `${a} – ${b}`;}return start.toLocaleDateString('en-GB',{month:'long',year:'numeric'});}
function calendarTypeClass(type){return type==='event'?'event':type==='hire'?'hire':'portaloo';}
function calendarTypeLabel(type){return type==='event'?'Event':type==='hire'?'Van Hire':'Portaloo';}
function calendarIcon(type){return type==='event'?'♧':type==='hire'?'🚐':'▤';}
function calendarCounters(start,end){const all=calendarEventsForRange(start,end);return {events:all.filter(e=>e.type==='event').length,vans:all.filter(e=>e.type==='hire').length,portaloo:all.filter(e=>e.type==='portaloo').length};}
function calendarStatusClass(status){const s=String(status||'').toLowerCase();return s.includes('load')?'loading':s.includes('site')?'onsite':s.includes('collect')?'collect':s.includes('return')||s.includes('clos')?'closed':'booked';}
function calendarTimeLabel(e){if(e.timeStart&&e.timeEnd)return `${e.timeStart}–${e.timeEnd}`;if(e.timeStart)return String(e.timeStart);return 'All day';}
function calendarJobCard(e,compact=false){const loc=e.location||e.detail||'';return `<button class="bc-job-card ${calendarTypeClass(e.type)} ${compact?'compact':''}" onclick="openCalendarEvent('${e.type}','${String(e.id).replace(/'/g,"\\'")}')"><span class="bc-job-icon">${calendarIcon(e.type)}</span><span class="bc-job-main"><span class="bc-job-title">${esc(e.name)}</span><span class="bc-job-meta">${calendarTypeLabel(e.type)}${e.customer?' · '+esc(e.customer):''}</span><span class="bc-job-sub">${esc(calendarTimeLabel(e))}${loc?' · <span class="bc-job-location">⌖ '+esc(loc)+'</span>':''}</span></span><span class="bc-job-status ${calendarStatusClass(e.status)}">${esc(e.status||'Booked')}</span><span class="bc-job-chevron">›</span></button>`;}
function calendarAgenda(start,end,events){
 const groups=[];for(let d=new Date(start);d<=end;d=calendarAddDays(d,1)){const key=calendarDateKey(d),items=events.filter(e=>e.start<=key&&e.end>=key).sort((a,b)=>(a.timeStart||'99:99').localeCompare(b.timeStart||'99:99')||a.type.localeCompare(b.type));if(items.length)groups.push({date:new Date(d),items});}
 if(!groups.length)return '<div class="bc-empty">Nothing booked in this period.</div>';
 return `<div class="bc-agenda">${groups.map(g=>`<section class="bc-agenda-day"><header><div><small>${g.date.toLocaleDateString('en-GB',{weekday:'short'})}</small><b>${g.date.toLocaleDateString('en-GB',{day:'2-digit',month:'short'})}</b></div><span>${g.items.length} ${g.items.length===1?'job':'jobs'}</span></header><div class="bc-agenda-items">${g.items.map(e=>calendarJobCard(e)).join('')}</div></section>`).join('')}</div>`;
}
function calendarHour(value,fallback){const m=String(value||'').match(/^(\d{1,2}):(\d{2})/);return m?Math.max(0,Math.min(23,Number(m[1])+Number(m[2])/60)):fallback;}
function calendarTimeline(date,events){
 const key=calendarDateKey(date),items=events.filter(e=>e.start<=key&&e.end>=key),timed=items.filter(e=>e.timeStart),untimed=items.filter(e=>!e.timeStart);
 const startHour=6,endHour=22,rows=Array.from({length:endHour-startHour+1},(_,i)=>`<div class="bc-time-row"><span>${String(startHour+i).padStart(2,'0')}:00</span><i></i></div>`).join('');
 const blocks=timed.map(e=>{const s=calendarHour(e.timeStart,8),en=calendarHour(e.timeEnd,s+1),top=Math.max(0,(s-startHour)*58),height=Math.max(54,(Math.min(endHour,en)-Math.max(startHour,s))*58);return `<button class="bc-timeline-block ${calendarTypeClass(e.type)}" style="--top:${top}px;--height:${height}px" onclick="openCalendarEvent('${e.type}','${String(e.id).replace(/'/g,"\\'")}')"><b>${esc(e.name)}</b><span>${calendarTypeLabel(e.type)} · ${esc(calendarTimeLabel(e))}</span>${e.location?`<small>⌖ ${esc(e.location)}</small>`:''}<em>${esc(e.status||'Booked')}</em></button>`;}).join('');
 return `<div class="bc-timeline-wrap">${untimed.length?`<div class="bc-all-day"><b>All day</b>${untimed.map(e=>calendarJobCard(e,true)).join('')}</div>`:''}<div class="bc-timeline"><div class="bc-time-rail">${rows}</div><div class="bc-timeline-track" style="height:${(endHour-startHour+1)*58}px">${blocks||'<div class="bc-timeline-empty">No timed bookings for this day.</div>'}</div></div></div>`;
}
function calendarSpanWeek(weekStart,weekEvents,showOtherMonth){
 const weekEnd=calendarAddDays(weekStart,6),weekStartKey=calendarDateKey(weekStart),weekEndKey=calendarDateKey(weekEnd),today=calendarDateKey(new Date());
 const dateCells=Array.from({length:7},(_,i)=>{const d=calendarAddDays(weekStart,i),key=calendarDateKey(d);return `<button type="button" class="calendar-date ${showOtherMonth&&d.getMonth()!==calendarDate.getMonth()?'other-month':''} ${key===today?'today':''} ${key===calendarDateKey(calendarDate)?'selected':''}" onclick="selectCalendarDate('${key}')">${d.getDate()}</button>`}).join('');
 const clipped=weekEvents.map(e=>({...e,clipStart:e.start<weekStartKey?weekStartKey:e.start,clipEnd:e.end>weekEndKey?weekEndKey:e.end})).sort((a,b)=>a.clipStart.localeCompare(b.clipStart)||b.clipEnd.localeCompare(a.clipEnd));
 const lanes=[],bars=[];
 clipped.forEach(e=>{const sd=calendarParseDate(e.clipStart),ed=calendarParseDate(e.clipEnd);const colStart=((sd-weekStart)/86400000)+1,colEnd=((ed-weekStart)/86400000)+2;let lane=0;while(lanes[lane]!==undefined&&lanes[lane]>colStart)lane++;lanes[lane]=colEnd;const label=(e.clipStart!==e.start?'‹ ':'')+e.name+(e.clipEnd!==e.end?' ›':'');bars.push(`<button class="calendar-span-bar ${calendarTypeClass(e.type)}" style="--bar-row:${lane+2};--bar-start:${colStart};--bar-end:${colEnd}" title="${esc(e.name)} · ${backstageDateUK(e.start)} to ${backstageDateUK(e.end)}" onclick="openCalendarEvent('${e.type}','${e.id}')">${esc(label)}</button>`);});
 const lanesCount=Math.max(1,lanes.length);return `<div class="calendar-week-row" style="--bar-lanes:${lanesCount};grid-template-rows:30px repeat(${lanesCount},22px)">${dateCells}${bars.join('')}</div>`;
}
function selectCalendarDate(key){const d=calendarParseDate(key);if(d){calendarDate=d;renderDashboardCalendar();}}
function renderDashboardCalendar(){
 const box=document.getElementById('dashboardCalendar');if(!box)return;
 const {start,end}=calendarPeriod(),counts=calendarCounters(start,end),events=calendarEventsForRange(start,end),weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
 let content='';
 if(calendarView==='timeline'){
  content=calendarTimeline(calendarDate,events);
 }else if(calendarView==='agenda'){
  content=calendarAgenda(start,end,events);
 }else{
  const monthStart=new Date(calendarDate.getFullYear(),calendarDate.getMonth(),1),monthEnd=new Date(calendarDate.getFullYear(),calendarDate.getMonth()+1,0),gridStart=calendarWeekStart(monthStart),gridEnd=calendarAddDays(calendarWeekStart(monthEnd),6),rows=[];
  for(let ws=new Date(gridStart);ws<=gridEnd;ws=calendarAddDays(ws,7)){const we=calendarAddDays(ws,6),wevents=events.filter(e=>e.start<=calendarDateKey(we)&&e.end>=calendarDateKey(ws));rows.push(calendarSpanWeek(ws,wevents,true));}
  const selected=calendarDateKey(calendarDate),selectedEvents=calendarGetEvents().filter(e=>e.start<=selected&&e.end>=selected).filter(e=>calendarFilter==='all'||(calendarFilter==='events'&&e.type==='event')||(calendarFilter==='vans'&&e.type==='hire')||(calendarFilter==='portaloo'&&e.type==='portaloo'));
  content=`<div class="calendar-grid-redesign"><div class="bc-month-weekdays">${weekdays.map(d=>`<div class="calendar-weekday-redesign">${d}</div>`).join('')}</div><div class="calendar-month-weeks">${rows.join('')}</div></div><div class="bc-month-selected"><h3>Jobs on ${calendarDate.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'})}</h3>${calendarAgenda(calendarDate,calendarDate,selectedEvents)}</div>`;
 }
 box.innerHTML=`<div class="calendar-redesign bc-smart-calendar"><div class="calendar-topline"><h2>Calendar</h2><div class="calendar-top-actions"><button class="secondary" onclick="resetCalendarPeriod()" title="Today">Today</button></div></div><div class="calendar-period-nav"><button class="secondary" onclick="changeCalendarPeriod(-1)" aria-label="Previous period">‹</button><div class="calendar-range">${esc(calendarRangeLabel(start,end))}</div><button class="secondary" onclick="changeCalendarPeriod(1)" aria-label="Next period">›</button></div><div class="calendar-counts"><div class="calendar-count events"><strong>${counts.events}</strong><span>Events</span></div><div class="calendar-count vans"><strong>${counts.vans}</strong><span>Van Hire</span></div><div class="calendar-count portaloo"><strong>${counts.portaloo}</strong><span>Portaloo Jobs</span></div></div><div class="calendar-view-tabs"><button class="${calendarView==='agenda'?'active':''}" onclick="setCalendarView('agenda')">Week</button><button class="${calendarView==='month'?'active':''}" onclick="setCalendarView('month')">Month</button></div><div class="calendar-filters"><button class="${calendarFilter==='all'?'active':''}" onclick="setCalendarFilter('all')">✓ All</button><button class="${calendarFilter==='events'?'active':''}" onclick="setCalendarFilter('events')"><i class="filter-dot events"></i>Events</button><button class="${calendarFilter==='vans'?'active':''}" onclick="setCalendarFilter('vans')"><i class="filter-dot vans"></i>Van Hire</button><button class="${calendarFilter==='portaloo'?'active':''}" onclick="setCalendarFilter('portaloo')"><i class="filter-dot portaloo"></i>Portaloo</button></div>${content}<div class="calendar-legend"><span><i class="calendar-dot events"></i>Events / Jobs</span><span><i class="calendar-dot vans"></i>Van Hire</span><span><i class="calendar-dot portaloo"></i>Portaloo Hire</span></div><div class="small muted" style="margin-top:8px">Tap a booking to open its record. Multi-day bookings appear on every date they cover.</div></div>`;
}
function syncBackstageMenuActive(page){document.querySelectorAll('.menu-drawer-link').forEach(b=>{const active=String(b.dataset.page||'')===String(page||'');b.classList.toggle('active',active);if(active){b.setAttribute('aria-current','page')}else{b.removeAttribute('aria-current')}});}
function toggleBackstageMenu(){if(!document.body.classList.contains('backstage-menu-open')){const mb=document.getElementById('modalBody');if(mb&&mb.querySelector('.profile-title-row')&&typeof closeModal==='function')closeModal();const current=[...document.querySelectorAll('#backstageMenuDrawer .menu-drawer-link')].map(b=>b.dataset.page).find(id=>{const el=document.getElementById(id);return el&&!el.classList.contains('hidden')});if(current)syncBackstageMenuActive(current);}document.body.classList.toggle('backstage-menu-open');const drawer=document.getElementById('backstageMenuDrawer');if(drawer)drawer.setAttribute('aria-hidden',document.body.classList.contains('backstage-menu-open')?'false':'true');}
function closeBackstageMenu(){document.body.classList.remove('backstage-menu-open');const drawer=document.getElementById('backstageMenuDrawer');if(drawer)drawer.setAttribute('aria-hidden','true');}
function menuShowPage(page){if((page==='crewManagement'||page==='pricing')&&!(typeof isDirector==='function'&&isDirector())){closeBackstageMenu();alert('This area is restricted to Director accounts.');return;}closeBackstageMenu();if(page==='appTutorials'){}showPage(page);syncBackstageMenuActive(page);}
function renderCrewManagementPage(){const el=document.getElementById('crewManagement');if(!el)return;const director=typeof isDirector==='function'&&isDirector();el.innerHTML=`<div class="card"><div class="section-head"><div><h2 style="margin:0">👥 Crew Management</h2><div class="muted">Review hours and manage crew records.</div></div></div><div class="create-grid"><div class="create-card"><div class="create-icon">⏱️</div><h3>Crew Hours</h3><p>Review timesheets, approve hours and export records.</p><button ${director?'':'disabled'} onclick="openAdminHours()">Open Crew Hours</button></div><div class="create-card"><div class="create-icon">🧑‍🤝‍🧑</div><h3>Manage Crew</h3><p>Manage regular crew records, crew profiles, roles and availability.</p><button ${director?'':'disabled'} onclick="openCrewManagementHub()">Open Crew Management</button></div></div></div>`;}
function renderAppTutorialsPage(){const el=document.getElementById('appTutorials');if(!el)return;const rows=typeof readTutorials==='function'?readTutorials():[];const canEdit=typeof isDirector==='function'&&isDirector();el.innerHTML=`<div class="card"><div class="section-head"><div><h2 style="margin:0">🎬 App Tutorials</h2><div class="muted">Training videos and quick guides for using Backstage.</div></div></div>${rows.length?rows.map(r=>`<div class="card" style="margin:10px 0"><h3>${escapeText(r.title)}</h3><p class="muted">${escapeText(r.description||'')}</p><button onclick="window.open(${JSON.stringify(r.url)},'_blank','noopener,noreferrer')">▶ Watch tutorial</button></div>`).join(''):'<div class="empty">No app tutorials added yet. Add a video link below.</div>'}${canEdit?`<div class="card"><h3>Add App Training Video</h3><p class="muted">Add a title and HTTPS link to a training video. It will appear here for the team.</p><label for="appTutorialTitle">Video title</label><input id="appTutorialTitle" placeholder="e.g. Creating a job"><label for="appTutorialDesc">Description</label><input id="appTutorialDesc" placeholder="What this video explains"><label for="appTutorialUrl">Video link (HTTPS)</label><input id="appTutorialUrl" placeholder="https://…"><button onclick="saveAppTutorialFromPage()">＋ Add training video</button></div>`:''}</div>`;}
function saveAppTutorialFromPage(){if(typeof isDirector==='function'&&!isDirector()){alert('Director access required.');return;}const title=document.getElementById('appTutorialTitle')?.value.trim(),description=document.getElementById('appTutorialDesc')?.value.trim()||'',url=document.getElementById('appTutorialUrl')?.value.trim();if(!title||!isSafeUrl(url)){alert('Enter a video title and a valid HTTPS link.');return;}const rows=readTutorials();rows.push({title,description,url});localStorage.setItem(TKEY,JSON.stringify(rows));renderAppTutorialsPage();}
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeBackstageMenu();});

function recent(){let h=data.history.slice(-8).reverse();return h.length?h.map(x=>`<div style="padding:9px 0;border-bottom:1px solid #eee"><b>${esc(x.itemName)}</b> <span class="muted">${esc(x.action)}</span><br><span class="small">${new Date(x.at).toLocaleString('en-GB')}${x.job?' • '+esc(x.job):''}</span></div>`).join(''):'<div class="empty">No activity yet.</div>'}

function renderActivity(){const el=document.getElementById('activity');if(!el)return;const all=[...(data.history||[])].slice().reverse();const crewOptions=[...new Set(all.map(x=>x.crew).filter(Boolean))];el.innerHTML=`<div class="card"><div class="section-head"><div><h2 style="margin:0">📋 Activity Tracker</h2><div class="muted">A running record of who changed what in the app.</div></div><button class="secondary" onclick="renderActivity()">Refresh</button></div><div class="activity-filters"><select id="activityCrewFilter" onchange="filterActivity()"><option value="">All crew</option>${crewOptions.map(c=>`<option>${esc(c)}</option>`).join('')}</select><input id="activitySearch" placeholder="Search activity…" oninput="filterActivity()"></div><div id="activityList">${activityRows(all)}</div></div>`}
function activityRows(rows){return rows.length?rows.slice(0,200).map(x=>`<div class="activity-row"><div class="activity-icon">${x.action?.toLowerCase().includes('service')?'🔧':x.action?.toLowerCase().includes('profile')?'👤':x.action?.toLowerCase().includes('job')?'🎪':'📋'}</div><div class="activity-main"><b>${esc(x.crew||'System')}</b> <span>${esc(x.action||'Activity')}</span><div class="small">${esc(x.itemName||x.job||'')} ${x.progress?`• ${esc(x.progress)}`:''}</div></div><div class="activity-time">${new Date(x.at).toLocaleString('en-GB')}</div></div>`).join(''):'<div class="empty">No activity recorded yet.</div>'}
function filterActivity(){const crew=v('activityCrewFilter'),q=v('activitySearch').toLowerCase();const rows=(data.history||[]).slice().reverse().filter(x=>(!crew||x.crew===crew)&&(!q||JSON.stringify(x).toLowerCase().includes(q)));const box=document.getElementById('activityList');if(box)box.innerHTML=activityRows(rows)}
function renderCreate(){
 const el=document.getElementById('create');
 if(!el)return;
 el.innerHTML=`
 <div class="card"><div class="section-head"><div><h2 style="margin:0">Create & Modify</h2><div class="muted">Add, edit and remove the resources used by Backstage.</div></div></div></div><div class="google-sync-card"><div class="section-head"><div><b>Local development mode</b><div class="muted">Working in local development mode. Changes are saved on this device. Cloud sync is disabled.</div></div><span class="badge">Local only</span></div></div>
 <div class="create-grid">
   <div class="create-card"><div class="create-icon">🎪</div><h3>Event Job / Build Sheet</h3><p>Create one complete event job covering marquees, Portaloos & toilet trailers, power, furniture & props, crew and vehicles.</p><button onclick="newEventJob()">＋ Create event job</button></div>
   <div class="create-card"><div class="create-icon">📦</div><h3>AV Equipment</h3><p>Add or edit speakers, amps, flight cases, cables and other AV items.</p><button onclick="newItem()">＋ Add</button></div>
   <div class="create-card"><div class="create-icon"><span class="bs-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 3h14v18H5zM8 7h8M8 11h8M8 15h5M9 21v-3m6 3v-3"/><path d="M9 3V1h6v2"/></svg></span></div><h3>Portaloos & Toilet Trailers</h3><p>Create the stock items used by both event jobs and separate long-term hires.</p><div class="actions"><button onclick="newPortalooEquipment()">＋ Add stock</button><button class="secondary" onclick="showPage('portaloo')">${bsPortalooLineIcon()} Open Portaloo Jobs</button></div></div>
   <div class="create-card"><div class="create-icon">🪑</div><h3>Furniture & Props</h3><p>Create tables, chairs, bars, props, flooring, décor and other reusable event items.</p><button onclick="newFurnitureProp()">＋ Add furniture / prop</button></div>
   <div class="create-card"><div class="create-icon">⚡</div><h3>Power & Distro</h3><p>Create reusable power, distro and electrical stock for event build sheets.</p><button onclick="newSectionInventory('power')">＋ Add stock</button></div>
   <div class="create-card"><div class="create-icon">🚚</div><h3>PA Caravans & Chillers</h3><p>Create reusable PA caravans and chiller stock for event build sheets.</p><button onclick="newSectionInventory('paChillers')">＋ Add stock</button></div>
   <div class="create-card"><div class="create-icon">🛠️</div><h3>Handling Equipment</h3><p>Manage ladders, pallet trucks, sack trucks, trolley carts and hire extras.</p><button onclick="newSectionInventory('handling')">＋ Add stock</button></div><div class="create-card"><div class="create-icon">⛺</div><h3>Marquee Stock</h3><p>Create reusable marquees, bays, structures and related stock for event build sheets.</p><button onclick="newSectionInventory('marquee')">＋ Add stock</button></div>
   ${isDirector()?`<div class="create-card"><div class="create-icon">👤</div><h3>Crew member</h3><p>Add or edit crew members used on AV and Portaloo jobs.</p><button onclick="newCrewMember()">＋ Add crew member</button></div>`:""}
   ${isDirector()?`<div class="create-card"><div class="create-icon">🔐</div><h3>Crew Management</h3><p>Manage crew profiles, roles and availability.</p><button onclick="openCrewManagementHub()">Open Crew Management</button></div>`:""}
   <div class="create-card"><div class="create-icon">📋</div><h3>Activity Tracker</h3><p>See who changed jobs, equipment, Portaloo stock and services.</p><button onclick="showPage('activity')">📋 Open Activity</button></div>
   <div class="create-card"><div class="create-icon">🚐</div><h3>Van</h3><p>Add or edit vans in the Backstage fleet.</p><button onclick="newVanRecord()">＋ Add van</button></div><div class="hs-video-note">Uploaded videos: up to 250 MB each, stored on this device.</div></div>
 </div>
 <div class="manage-grid">
   <div class="manage-card"><div class="section-head"><div><h3 style="margin:0">Manage Equipment</h3><div class="manage-note">Edit or delete individual AV items.</div></div><span class="badge">${data.items.length}</span></div><div class="hs-manage-list">${data.items.length?data.items.map(manageItemRow).join(''):'<div class="empty">No equipment yet.</div>'}</div></div>
   <div class="manage-card"><div class="section-head"><div><h3 style="margin:0">Manage Portaloos & Toilet Trailers</h3><div class="manage-note">Edit or remove individual toilet units and trailers.</div></div><span class="badge">${data.portalooEquipment.length}</span></div><div class="hs-manage-list">${data.portalooEquipment.length?data.portalooEquipment.map(managePortalooEquipmentRow).join(''):'<div class="empty">No Portaloo units or trailers yet.</div>'}</div></div>
   <div class="manage-card"><div class="section-head"><div><h3 style="margin:0">Manage Furniture & Props</h3><div class="manage-note">Edit or remove individual furniture and prop items.</div></div><span class="badge">${data.furnitureProps.length}</span></div><div class="hs-manage-list">${data.furnitureProps.length?data.furnitureProps.map(manageFurnitureRow).join(''):'<div class="empty">No furniture or props yet.</div>'}</div></div>
   <div class="manage-card"><div class="section-head"><div><h3 style="margin:0">Manage Power & Distro</h3><div class="manage-note">Edit or remove reusable power and distro stock.</div></div><span class="badge">${data.powerEquipment.length}</span></div><div class="hs-manage-list">${data.powerEquipment.length?data.powerEquipment.map(x=>manageSectionInventoryRow('power',x)).join(''):'<div class="empty">No power or distro stock yet.</div>'}</div></div>
   <div class="manage-card"><div class="section-head"><div><h3 style="margin:0">Manage PA Caravans & Chillers</h3><div class="manage-note">Edit or remove PA caravans and chiller stock.</div></div><span class="badge">${(data.paChillersEquipment||[]).length}</span></div><div class="hs-manage-list">${(data.paChillersEquipment||[]).length?data.paChillersEquipment.map(x=>manageSectionInventoryRow('paChillers',x)).join(''):'<div class="empty">No PA caravan or chiller stock yet.</div>'}</div></div>
   <div class="manage-card"><div class="section-head"><div><h3 style="margin:0">Manage Marquee Stock</h3><div class="manage-note">Edit or remove reusable marquee and structure stock.</div></div><span class="badge">${data.marqueeEquipment.length}</span></div><div class="hs-manage-list">${data.marqueeEquipment.length?data.marqueeEquipment.map(x=>manageSectionInventoryRow('marquee',x)).join(''):'<div class="empty">No marquee stock yet.</div>'}</div></div>
   ${isDirector()?`<div class="manage-card"><div class="section-head"><div><h3 style="margin:0">Manage Crew</h3><div class="manage-note">Edit names, roles and crew levels.</div></div><span class="badge">${crewUsers().length}</span></div><div class="hs-manage-list">${crewUsers().length?crewUsers().map(manageUserRow).join(''):'<div class="empty">No crew members yet.</div>'}</div></div>`:""}
   <div class="manage-card"><div class="section-head"><div><h3 style="margin:0">Manage Vans</h3><div class="manage-note">Edit vans or remove them from the fleet.</div></div><span class="badge">${data.vans.length}</span></div><div class="hs-manage-list">${data.vans.length?data.vans.map(manageVanRow).join(''):'<div class="empty">No vans yet.</div>'}</div></div>
   
 </div>`;


}
function managePortalooEquipmentRow(x){return `<div class="manage-row">${photoHtml(x.photo)}<div class="manage-row-main"><div class="manage-row-title">${bsPortalooLineIcon()} ${esc(x.name)}</div><div class="manage-row-meta">${esc(x.category||'')} • ${x.stockCountPending?'Stock count needed · 0 available':`${stockAvailable(x)}/${Number(x.totalQty)||1} available`}</div></div><div class="manage-actions"><button class="secondary" onclick="editPortalooEquipment('${x.id}')">Edit</button><button class="danger" onclick="deletePortalooEquipment('${x.id}')">Delete</button></div></div>`}
function manageFurnitureRow(x){return `<div class="manage-row">${photoHtml(x.photo)}<div class="manage-row-main"><div class="manage-row-title">🪑 ${esc(x.name)}</div><div class="manage-row-meta">${esc(x.category||'')} • ${stockAvailable(x)}/${Number(x.totalQty)||1} available</div></div><div class="manage-actions"><button class="secondary" onclick="editFurnitureProp('${x.id}')">Edit</button><button class="danger" onclick="deleteFurnitureProp('${x.id}')">Delete</button></div></div>`}
function portalooEquipmentForm(x,edit=false){return `<h2>${edit?'Edit':'Add'} Portaloo / Toilet Trailer</h2><label>Photo</label><input class="photo-input" id="pe_photo" type="file" accept="image/*"><label>Name / model</label><input id="pe_name" value="${esc(x?.name||'')}" placeholder="Portable toilet, toilet trailer"><label>Asset ID / stock code</label><input id="pe_asset" value="${esc(x?.asset||'')}" placeholder="WC-001"><label>Type / category</label><input id="pe_cat" value="${esc(x?.category||'Portaloo')}" placeholder="Portaloo or Toilet Trailer"><label>Serial / identifier</label><input id="pe_serial" value="${esc(x?.serial||'')}"><label>Total stock quantity</label><input id="pe_qty" type="number" min="1" value="${Number(x?.totalQty)||1}"><label>Location</label><input id="pe_loc" value="${esc(x?.location||'Warehouse')}"><button onclick="${edit?`savePortalooEquipment('${x.id}')`:'addPortalooEquipment()'}">${edit?'Save changes':'Create item'}</button>`}
function newPortalooEquipment(){openModal(portalooEquipmentForm(null,false))}
async function addPortalooEquipment(){const name=v('pe_name');if(!name)return alert('Enter a Portaloo or trailer name');const photo=await photoFromInput('pe_photo');const qty=Math.max(1,Number(v('pe_qty'))||1);data.portalooEquipment.push({id:makeId('portalooeq'),name,asset:v('pe_asset')||makeId('WC'),category:v('pe_cat')||'Portaloo',serial:v('pe_serial'),location:v('pe_loc')||'Warehouse',photo,totalQty:qty,availableQty:qty,allocations:[],status:'Available',jobId:null});save();closeModal();renderCreate();renderEquipment()}
function editPortalooEquipment(id){const x=data.portalooEquipment.find(i=>i.id===id);if(x)openModal(portalooEquipmentForm(x,true))}
async function savePortalooEquipment(id){const x=data.portalooEquipment.find(i=>i.id===id);if(!x)return;const photo=await photoFromInput('pe_photo');const used=stockUsed(x);x.name=v('pe_name')||x.name;x.asset=v('pe_asset')||x.asset;x.category=v('pe_cat')||x.category;x.serial=v('pe_serial');x.location=v('pe_loc')||x.location;x.totalQty=Math.max(used,Number(v('pe_qty'))||1);if(photo)x.photo=photo;save();closeModal();renderCreate();renderEquipment()}
function deletePortalooEquipment(id){const x=data.portalooEquipment.find(i=>i.id===id);if(!x)return;if(stockUsed(x)>0)return alert('Remove this stock from its jobs before deleting it.');if(!confirm(`Delete ${x.name}? This cannot be undone.`))return;data.portalooEquipment=data.portalooEquipment.filter(i=>i.id!==id);save();renderCreate();renderEquipment()}
function furnitureForm(x,edit=false){return `<h2>${edit?'Edit':'Add'} Furniture / Prop</h2><label>Photo</label><input class="photo-input" id="fp_photo" type="file" accept="image/*"><label>Name / item</label><input id="fp_name" value="${esc(x?.name||'')}" placeholder="Limewash chair, 6ft trestle table, bar, prop"><label>Asset ID / stock code</label><input id="fp_asset" value="${esc(x?.asset||'')}" placeholder="FUR-001"><label>Category</label><input id="fp_cat" value="${esc(x?.category||'Furniture')}" placeholder="Furniture, Prop, Flooring, Bar etc."><label>Serial / identifier</label><input id="fp_serial" value="${esc(x?.serial||'')}"><label>Total stock quantity</label><input id="fp_qty" type="number" min="1" value="${Number(x?.totalQty)||1}"><label>Location</label><input id="fp_loc" value="${esc(x?.location||'Warehouse')}"><button onclick="${edit?`saveFurnitureProp('${x.id}')`:'addFurnitureProp()'}">${edit?'Save changes':'Create item'}</button>`}
function newFurnitureProp(){openModal(furnitureForm(null,false))}
async function addFurnitureProp(){const name=v('fp_name');if(!name)return alert('Enter a furniture or prop name');const photo=await photoFromInput('fp_photo');const qty=Math.max(1,Number(v('fp_qty'))||1);data.furnitureProps.push({id:makeId('furn'),name,asset:v('fp_asset')||makeId('FUR'),category:v('fp_cat')||'Furniture',serial:v('fp_serial'),location:v('fp_loc')||'Warehouse',photo,totalQty:qty,availableQty:qty,allocations:[],status:'Available',jobId:null});save();closeModal();renderCreate();renderEquipment()}
function editFurnitureProp(id){const x=data.furnitureProps.find(i=>i.id===id);if(x)openModal(furnitureForm(x,true))}
async function saveFurnitureProp(id){const x=data.furnitureProps.find(i=>i.id===id);if(!x)return;const photo=await photoFromInput('fp_photo');const used=stockUsed(x);x.name=v('fp_name')||x.name;x.asset=v('fp_asset')||x.asset;x.category=v('fp_cat')||x.category;x.serial=v('fp_serial');x.location=v('fp_loc')||x.location;x.totalQty=Math.max(used,Number(v('fp_qty'))||1);if(photo)x.photo=photo;save();closeModal();renderCreate();renderEquipment()}
function deleteFurnitureProp(id){const x=data.furnitureProps.find(i=>i.id===id);if(!x)return;if(stockUsed(x)>0)return alert('Remove this stock from its jobs before deleting it.');if(!confirm(`Delete ${x.name}? This cannot be undone.`))return;data.furnitureProps=data.furnitureProps.filter(i=>i.id!==id);save();renderCreate();renderEquipment()}

function manageItemRow(x){return `<div class="manage-row"><div class="manage-row-main"><div class="manage-row-title">${esc(x.name)}</div><div class="manage-row-meta">${esc(x.category||'')} • ${esc(x.status||'')}</div></div><div class="manage-actions"><button class="secondary" onclick="editItem('${x.id}')">Edit</button><button class="danger" onclick="deleteItem('${x.id}')">Delete</button></div></div>`}
function manageUserRow(u){return `<div class="manage-row"><div class="manage-row-main"><div class="manage-row-title">${esc(u.name)}</div><div class="manage-row-meta">${esc(roleLabel(u.role))}</div></div><div class="manage-actions"><button class="secondary" onclick="editUser('${u.id}')">Edit Crew</button><button class="danger" onclick="deleteUser('${u.id}')">Delete</button></div></div>`}
function manageVanRow(vn){return `<div class="manage-row">${photoHtml(vn.photo)}<div class="manage-row-main"><div class="manage-row-title">${esc(vn.name)}</div></div><div class="manage-actions"><button class="secondary" onclick="editVan('${vn.id}')">Edit</button><button class="danger" onclick="deleteVan('${vn.id}')">Delete</button></div></div>`}


let selectedEquipmentCategory='';
function ensureEquipmentCategories(){
 data.equipmentCategories=Array.isArray(data.equipmentCategories)?data.equipmentCategories:[];
 data.items=Array.isArray(data.items)?data.items:[];
 // Preserve any existing user-created item categories without restoring the old preset catalogue.
 const known=new Set(data.equipmentCategories.map(c=>String(c.name||'').trim().toLowerCase()));
 data.items.forEach(item=>{const name=String(item.category||'').trim();if(name&&!known.has(name.toLowerCase())){data.equipmentCategories.push({id:makeId('eqcat'),name});known.add(name.toLowerCase());}});
 return data.equipmentCategories;
}
function newEquipmentCategory(){
 openModal(`<h2>＋ Create equipment category</h2><p class="muted">Create your own categories, such as Audio, Lighting, Cables or Tools.</p><label>Category name</label><input id="new_eq_category" maxlength="40" placeholder="e.g. Lighting"><div class="actions"><button onclick="saveEquipmentCategory()">Create category</button><button class="secondary" onclick="closeModal()">Cancel</button></div>`);
}
function saveEquipmentCategory(){
 const name=(v('new_eq_category')||'').trim();if(!name)return alert('Enter a category name');
 const cats=ensureEquipmentCategories();if(cats.some(c=>String(c.name).toLowerCase()===name.toLowerCase()))return alert('That category already exists.');
 const cat={id:makeId('eqcat'),name};cats.push(cat);selectedEquipmentCategory=cat.id;save();closeModal();renderEquipment();
}
function renameEquipmentCategory(id){
 const cat=ensureEquipmentCategories().find(c=>String(c.id)===String(id));if(!cat)return;
 openModal(`<h2>Rename category</h2><label>Category name</label><input id="rename_eq_category" maxlength="40" value="${esc(cat.name)}"><div class="actions"><button onclick="saveEquipmentCategoryRename('${cat.id}')">Save</button><button class="secondary" onclick="closeModal()">Cancel</button></div>`);
}
function saveEquipmentCategoryRename(id){
 const cat=ensureEquipmentCategories().find(c=>String(c.id)===String(id));const name=(v('rename_eq_category')||'').trim();if(!cat||!name)return;
 if(ensureEquipmentCategories().some(c=>c.id!==id&&String(c.name).toLowerCase()===name.toLowerCase()))return alert('That category already exists.');
 const old=cat.name;cat.name=name;data.items.forEach(x=>{if(x.categoryId===id||x.category===old){x.categoryId=id;x.category=name;}});save();closeModal();renderEquipment();
}
function deleteEquipmentCategory(id){
 const cat=ensureEquipmentCategories().find(c=>String(c.id)===String(id));if(!cat)return;
 const count=data.items.filter(x=>x.categoryId===id||x.category===cat.name).length;
 if(count)return alert('Move or delete the equipment in this category before removing it.');
 if(!confirm(`Delete the category “${cat.name}”?`))return;
 data.equipmentCategories=data.equipmentCategories.filter(c=>String(c.id)!==String(id));if(selectedEquipmentCategory===id)selectedEquipmentCategory='';save();renderEquipment();
}
function newCustomEquipment(categoryId){
 const cat=ensureEquipmentCategories().find(c=>String(c.id)===String(categoryId));if(!cat)return;
 openModal(`<h2>Add ${esc(cat.name)} equipment</h2><label>Photo</label><input class="photo-input" id="ce_photo" type="file" accept="image/*"><label>Name / model</label><input id="ce_name" placeholder="Equipment name"><label>Asset ID</label><input id="ce_asset" placeholder="Optional stock code"><label>Serial number</label><input id="ce_serial"><label>Total quantity</label><input id="ce_qty" type="number" min="1" step="1" value="1"><label>Location</label><input id="ce_loc" value="Warehouse"><label>Existing QR / barcode value</label><input id="ce_qr" placeholder="Optional"><button onclick="saveCustomEquipment('${cat.id}')">Create equipment</button>`);
}
async function saveCustomEquipment(categoryId){
 const cat=ensureEquipmentCategories().find(c=>String(c.id)===String(categoryId));const name=(v('ce_name')||'').trim();if(!cat||!name)return alert('Enter an equipment name');
 const photo=await photoFromInput('ce_photo'),qty=Math.max(1,Math.floor(Number(v('ce_qty'))||1));
 const x={id:makeId('item'),name,asset:v('ce_asset')||makeId('EQ'),category:cat.name,categoryId:cat.id,serial:v('ce_serial'),location:v('ce_loc')||'Warehouse',photo,qrCode:v('ce_qr')||'',totalQty:qty,availableQty:qty,allocations:[],status:'Available',jobId:null,job:null,userId:'',vanId:'',progress:null};
 data.items.push(x);save();closeModal();renderEquipment();
}
function renderEquipment(){
 const el=document.getElementById('equipment');if(!el)return;
 const cats=ensureEquipmentCategories();
 if(selectedEquipmentCategory&&!cats.some(c=>String(c.id)===String(selectedEquipmentCategory)))selectedEquipmentCategory='';
 const selected=cats.find(c=>String(c.id)===String(selectedEquipmentCategory));
 const query=(document.getElementById('eqSearch')?.value||'').toLowerCase();
 const categoryButtons=cats.map(c=>{const count=data.items.filter(x=>x.categoryId===c.id||x.category===c.name).length;return `<button class="eq-category ${selectedEquipmentCategory===c.id?'active':''}" onclick="selectedEquipmentCategory='${c.id}';renderEquipment()"><span>${esc(c.name)}</span><small>${count} ${count===1?'item':'items'}</small></button>`}).join('');
 const list=selected?data.items.filter(x=>(x.categoryId===selected.id||x.category===selected.name)&&(`${x.name||''} ${x.asset||''} ${x.serial||''} ${x.category||''} ${x.status||''} ${x.qrCode||''}`).toLowerCase().includes(query)):[];
 const total=list.reduce((n,x)=>n+(Number(x.totalQty)||1),0),available=list.reduce((n,x)=>n+stockAvailable(x,new Date().toISOString().slice(0,10)),0);
 const cards=list.map(itemCard).join('');
 el.innerHTML=`<div class="eq-page-head"><div><div class="eyebrow">INVENTORY</div><h1>Equipment</h1><p>Build your own categories and organise your stock your way.</p></div><button class="eq-primary" onclick="newEquipmentCategory()">＋ New category</button></div>
 <div class="eq-category-grid">${categoryButtons||'<div class="eq-empty">No categories yet. Create your first category to start organising equipment.</div>'}</div>
 ${selected?`<section class="eq-selected-panel"><div class="eq-section-head"><div><div class="eyebrow">CATEGORY</div><h2>${esc(selected.name)}</h2><p>${list.length} equipment records</p></div><div class="eq-head-actions"><button class="eq-primary" onclick="newCustomEquipment('${selected.id}')">＋ Add equipment</button><button class="eq-quiet" onclick="renameEquipmentCategory('${selected.id}')">Rename</button><button class="eq-danger" onclick="deleteEquipmentCategory('${selected.id}')">Delete category</button></div></div><div class="eq-stats"><div><small>TOTAL STOCK</small><b>${total}</b></div><div><small>AVAILABLE NOW</small><b>${available}</b></div><div><small>RECORDS</small><b>${list.length}</b></div></div><input id="eqSearch" class="eq-search" placeholder="Search this category…" value="${esc(query)}" oninput="renderEquipment()"><div class="eq-item-grid">${cards||'<div class="eq-empty">No equipment in this category yet. Add your first item above.</div>'}</div></section>`:''}`;
}
function renderVehicles(){
 const el=document.getElementById('vehicles');if(!el)return;const q=(document.getElementById('vehicleSearch')?.value||'').toLowerCase();
 const fleet=backstageIsPersonalRole()?(data.vans||[]).filter(x=>backstageAssignedVehicleIds().has(String(x.id))):(data.vans||[]);
 const list=fleet.filter(x=>(`${x.name||''} ${x.registration||''} ${x.make||''} ${x.model||''}`).toLowerCase().includes(q));
 const available=list.filter(x=>!x.maintenanceHold&&!x.isHired&&x.status!=='On Hire'&&x.availability!=='On Hire').length;
 el.innerHTML=`<div class="eq-page-head"><div><div class="eyebrow">FLEET MANAGEMENT</div><h1>Vehicles</h1><p>Manage fleet details, vehicle records and maintenance.</p></div>${can('vehicles.edit')?'<button class="eq-primary" onclick="newVanRecord()">＋ Add vehicle</button>':''}</div><div class="eq-stats"><div><small>FLEET SIZE</small><b>${list.length}</b></div><div><small>AVAILABLE</small><b>${available}</b></div><div><small>ON HIRE / UNAVAILABLE</small><b>${list.length-available}</b></div></div><input id="vehicleSearch" class="eq-search" placeholder="Search vehicles or registration…" value="${esc(q)}" oninput="renderVehicles()"><div class="eq-vehicle-list">${list.map(x=>{const activeDefects=(data.vehicleDefects||[]).filter(d=>String(d.vehicleId)===String(x.id)&&d.status!=='Closed');const critical=vehicleSafetyBlocked(x.id);return `<article class="eq-vehicle-card"><div class="eq-vehicle-main">${photoHtml(x.photo)}<div><h3>${esc(x.name)}</h3><b class="eq-reg">${esc(x.registration||'Registration not recorded')}</b><p>${esc(critical?'OUT OF SERVICE · Critical defect':x.hireStatus||x.status||x.availability||'In fleet')}</p></div><span class="eq-status ${critical?'unavailable':''}">${critical?'Unavailable':x.isHired||x.status==='On Hire'?'On hire':'Available'}</span></div>${activeDefects.length?`<div class="eq-alert">${activeDefects.length} active issue${activeDefects.length===1?'':'s'}: ${activeDefects.map(d=>esc(d.description)).join(' · ')}</div>`:''}<div class="eq-head-actions">${can('vehicles.maintenance')?'<button class="eq-quiet" onclick="window._maintenanceVehicleId=\''+x.id+'\';showPage(\'vehicleMaintenance\')">Service history</button>':''}${can('vehicles.edit')?'<button class="eq-quiet" onclick="editVan(\''+x.id+'\')">Edit vehicle</button><button class="eq-danger" onclick="deleteVan(\''+x.id+'\')">Remove</button>':''}</div></article>`}).join('')||'<div class="eq-empty">No vehicles have been added yet. Add your first vehicle to build the fleet.</div>'}</div>`;
}
function itemCard(x){return `<div class="card"><div class="row">${photoHtml(x.photo)}<div style="flex:1"><b>${esc(x.name)}</b>${x.qrCode?`<div class="muted" style="margin-top:4px">🔗 QR linked</div>`:''}<div class="muted" style="margin-top:5px">${esc(x.category)}</div><div class="muted" style="margin-top:5px">Stock: ${Number(x.totalQty)||1} total • ${Math.max(0,(Number(x.totalQty)||1)-((x.allocations||[]).reduce((n,a)=>n+(Number(a.qty)||0),0)))} not allocated</div></div><span class="badge ${x.status==='Out'?'out':''}"><span class="status-dot"></span>${esc(x.status)}</span></div>${x.job?`<div class="muted" style="margin-top:8px">🎪 ${esc(x.job)}</div>`:''}<div class="actions"><button onclick="viewItem('${x.id}')">View</button><button class="secondary" onclick="showQR('${x.id}')">QR</button>${x.status==='Out'?`<button class="green" onclick="returnItem('${x.id}')">Return</button>`:`<button class="secondary" onclick="checkout('${x.id}')">Add to job</button>`}</div></div>`}

function jobProgressBar(j){
 const n=Math.max(0,progressSteps.indexOf(j.progress||'Picked'));
 return '<div class="progress job-stage-progress">'+progressSteps.map((s,i)=>
   `<span class="step ${i===n?'active':i<n?'done':''}" onclick="setJobProgress('${j.id}','${s}')">${s}</span>`
 ).join('')+'</div>';
}

function getOperationalJobStatus(j){
 const attached=(data.items||[]).filter(i=>String(i.jobId)===String(j.id));
 const history=j.equipmentHistory||[];const historical=[];const seen=new Set();
 history.forEach(run=>(run.items||[]).forEach(i=>{const k=String(i.id||i.asset||i.name);if(!seen.has(k)){seen.add(k);historical.push(i)}}));
 const hadEquipment=attached.length>0||historical.length>0;
 const end=String(j.endDate||j.date||'').slice(0,10);
 const today=new Date().toISOString().slice(0,10);
 if(j.status==='Complete'||(hadEquipment&&attached.length===0)){if(j.status!=='Complete'){j.status='Complete';save()}return {label:'Closed',color:'#F04444',closed:true,attached,hadEquipment};}
 if(end&&end<today&&attached.length){
   addNotification('warning','Job needs packdown',`${j.name} has passed its end date and ${attached.length} item${attached.length===1?' remains':'s remain'} unreturned.`, `job-packdown-${j.id}`);
   return {label:'Packdown',color:'#F5AD32',closed:false,attached,hadEquipment};
 }
 if(attached.length){
   const idx=x=>['Picked','Loaded','Delivered','Setup','On Job','Returned'].indexOf(String(x.progress||''));
   if(attached.every(x=>idx(x)>=3))return {label:'Setup',color:'#20B968',closed:false,attached,hadEquipment};
   if(attached.some(x=>idx(x)>=1))return {label:'Loading',color:'#F5AD32',closed:false,attached,hadEquipment};
 }
 return {label:'Booked',color:'#F04444',closed:false,attached,hadEquipment};
}
function renderJobs(){
 const el=document.getElementById('jobs');
 const head=`<div class="card"><div class="section-head"><h2>Jobs</h2>${can('jobs.create')?'<button onclick="newJob()">＋ Create job</button>':''}</div><div class="muted">Build manifests, assign crew and vans, and track the whole job.</div></div>`;
 const visibleJobs=backstageVisibleLegacyJobs();
 if(!visibleJobs.length){el.innerHTML=head+'<div class="card empty">'+(backstageIsPersonalRole()?'No jobs have been assigned to you yet.':'No jobs yet.<br>Tap <b>Create job</b> to get started.')+'</div>';return;}
 const statuses=new Map(visibleJobs.map(j=>[String(j.id),getOperationalJobStatus(j)]));
 const active=visibleJobs.filter(j=>!statuses.get(String(j.id)).closed).slice().reverse();
 const completed=visibleJobs.filter(j=>statuses.get(String(j.id)).closed).slice().reverse();
 const card=j=>{
   const operational=statuses.get(String(j.id));
   const items=operational.attached,total=items.length;
   const isComplete=operational.closed;
   const statusStyle=`background:${operational.color};color:${operational.color==='#F5AD32'?'#171717':'#FFFFFF'};border:1px solid ${operational.color};`;
   const history=j.equipmentHistory||[];
   const used=[]; const seen=new Set();
   history.forEach(run=>(run.items||[]).forEach(i=>{const key=i.id||i.asset||i.name;if(!seen.has(key)){seen.add(key);used.push(i)}}));
   const historyHtml=used.length?`<div class="job-equipment-history"><div class="job-equipment-history-title">Equipment used on this job</div>${used.map(i=>`<div class="job-equipment-history-item"><b>${esc(i.name)}</b></div>`).join('')}</div>`:'';
   return `<div class="job-summary ${isComplete?'job-complete':''}"><div class="row">${photoHtml(j.photo)}<div style="flex:1"><div class="job-summary-title">${esc(j.name)}</div><div class="small muted">${esc(backstageRef(j,'EV'))}</div><div class="job-summary-sub">${esc(j.date||'')} to ${esc(j.endDate||j.date||'')} • ${esc(operational.label)} • ${isComplete?used.length+' item'+(used.length===1?'':'s')+' used':total+' item'+(total===1?'':'s')+' currently attached'}</div></div><span class="badge job-workflow-status" style="${statusStyle}">${esc(operational.label)}</span></div><div class="job-assignment"><div><span class="small">CREW</span><br><b>👤 ${esc(jobCrewText(j))}</b></div><div><span class="small">VEHICLES</span><br><b>🚐 ${esc(jobVanText(j))}</b></div></div>${j.what3words?`<div class="muted">📍 ${esc(j.what3words)}</div>`:''}${historyHtml}<div class="row" style="margin-top:12px"><b>Job progress</b><span class="badge">${esc(j.progress||'Picked')}</span></div>${jobProgressBar(j)}<div class="actions"><button onclick="viewJob('${j.id}')">Open Job</button>${isComplete?`<button class="secondary" onclick="reopenJob('${j.id}')">Reopen Job</button>`:`<button class="green" onclick="completeJob('${j.id}')">Complete Job / Return equipment</button>`}${canDeleteJobs()?`<button class="danger" onclick="deleteJob('${j.id}')">Delete Job</button>`:''}</div></div>`;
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

let returnToProfileOnClose=false;let crewEditId='';
function openModal(body){document.getElementById('modalBody').innerHTML=body;document.getElementById('modal').classList.remove('hidden')}
function closeModal(){const back=returnToProfileOnClose;returnToProfileOnClose=false;document.getElementById('modal').classList.add('hidden');if(back&&currentUser())setTimeout(()=>openCrewProfile(),0)}
function editItem(id){const x=data.items.find(i=>i.id===id);if(!x)return;openModal(`<h2>Edit equipment</h2><label>Photo</label><input class="photo-input" id="f_photo" type="file" accept="image/*"><label>Name / model</label><input id="f_name" value="${esc(x.name)}"><label>Asset ID</label><input id="f_asset" value="${esc(x.asset||'')}"><label>Category</label><input id="f_cat" value="${esc(x.category||'')}"><label>Serial number</label><input id="f_serial" value="${esc(x.serial||'')}"><label>Total stock quantity</label><input id="f_qty" type="number" min="1" step="1" value="${Number(x.totalQty)||1}"><div class="small muted">For a batch of identical AV equipment, enter the total number of units.</div><label>Location</label><input id="f_loc" value="${esc(x.location||'Warehouse')}"><label>Existing QR code</label><input id="f_qr" value="${esc(x.qrCode||'')}"><div class="qr-code-note">Store an existing QR/barcode value so scanning it can identify this equipment.</div><button onclick="saveItemEdit('${x.id}')">Save changes</button>`)}
async function saveItemEdit(id){const x=data.items.find(i=>i.id===id);if(!x)return;const name=v('f_name');if(!name)return alert('Enter equipment name');const photo=await photoFromInput('f_photo');x.name=name;x.asset=v('f_asset')||x.asset;x.category=v('f_cat')||'Equipment';x.serial=v('f_serial');x.location=v('f_loc')||x.location;x.qrCode=v('f_qr')||x.qrCode||'';const allocated=(x.allocations||[]).reduce((n,a)=>n+(Number(a.qty)||0),0);x.totalQty=Math.max(allocated,Math.max(1,Math.floor(Number(v('f_qty'))||1)));x.availableQty=Math.max(0,x.totalQty-allocated);if(photo)x.photo=photo;logActivity({itemId:x.id,itemName:x.name,action:'Edited',at:new Date().toISOString()});save();closeModal();renderCreate();renderEquipment()}
function deleteItem(id){const x=data.items.find(i=>i.id===id);if(!x)return;if(x.status==='Out'||x.jobId)return alert('Return this item from its job before deleting it.');if(!confirm(`Delete ${x.name}? This cannot be undone.`))return;data.items=data.items.filter(i=>i.id!==id);logActivity({itemName:x.name,action:'Deleted',at:new Date().toISOString()});save();renderCreate();renderEquipment()}
function editUser(id){if(!requireDirector('edit crew members'))return;const u=data.users.find(x=>x.id===id);if(!u)return;crewEditId=id;showPage('crewEdit');}
function renderCrewEdit(id){const el=document.getElementById('crewEdit');if(!el)return;const u=data.users.find(x=>x.id===id);if(!u){return;}el.innerHTML=`<div class="card"><div class="section-head"><div><h2 style="margin:0">Edit Crew Member</h2><div class="muted">Director controls for ${esc(u.name)}</div></div><button class="secondary" onclick="crewEditId='';showPage('crewManagement')">← Back</button></div><div class="card" style="margin-top:12px"><label>Crew member name</label><input id="edit_user_name" value="${esc(u.name)}"><label>Crew level</label><select id="edit_user_role"><option value="crew" ${normalizeRole(u.role)==='crew'?'selected':''}>Crew</option><option value="seniorCrew" ${normalizeRole(u.role)==='seniorCrew'?'selected':''}>Senior Crew</option><option value="director" ${normalizeRole(u.role)==='director'?'selected':''}>Director</option></select><label>Holiday Allowance (days)</label><input id="edit_user_holiday" type="number" min="0" step="1" value="${Math.max(0,Math.floor(Number(u.holidayAllowance)||0))}"><div class="small muted">Director only. Day Off entries use one allocated day.</div><div class="actions" style="margin-top:16px"><button onclick="saveUserEdit('${u.id}')">Save changes</button><button class="secondary" onclick="crewEditId='';showPage('crewManagement')">Cancel</button></div></div></div>`}
function saveUserEdit(id){if(!requireDirector('save crew member details'))return;const u=data.users.find(x=>x.id===id);if(!u)return;const name=(v('edit_user_name')||'').trim();if(!name)return alert('Enter crew member name');u.name=name;u.role=normalizeRole(v('edit_user_role')||'crew');u.holidayAllowance=Math.max(0,Math.floor(Number(v('edit_user_holiday')))||0);u.holidayAllowanceYear=new Date().getFullYear();delete u.pinHash;logActivity({itemName:u.name,action:'Crew profile updated',at:new Date().toISOString()});save();crewEditId='';showPage('crewManagement')}
function editVan(id){const vn=data.vans.find(x=>x.id===id);if(!vn)return;openModal(`<h2>Edit van</h2><label>Van photo</label><input class="photo-input" id="edit_van_photo" type="file" accept="image/*"><label>Van name</label><input id="edit_van_name" value="${esc(vn.name)}"><label>Registration number</label><input id="edit_van_registration" value="${esc(vn.registration||'')}" placeholder="e.g. GU12 ABC" autocapitalize="characters"><h3>Vehicle dimensions</h3><p class="small muted">Enter each measurement in centimetres or feet. The other unit is calculated automatically.</p><div class="vm-dim-edit">${[['length','Length'],['width','Width'],['height','Height']].map(([k,l])=>`<label>${l}<div style="display:flex;gap:6px"><input id="edit_van_${k}" type="number" min="0" step="0.1" placeholder="Value" value="${esc(vn[k+'Cm']||'')}"><select id="edit_van_${k}_unit"><option value="cm">CM</option><option value="ft">Feet</option></select></div></label>`).join('')}</div><h3>Tyre pressure</h3><div class="vm-dim-edit"><label>Front tyres (PSI)<input id="edit_van_front_psi" type="number" min="0" step="0.5" value="${esc(vn.frontTyrePressurePsi||'')}" placeholder="PSI"></label><label>Rear tyres (PSI)<input id="edit_van_rear_psi" type="number" min="0" step="0.5" value="${esc(vn.rearTyrePressurePsi||'')}" placeholder="PSI"></label></div><button onclick="saveVanEdit('${vn.id}')">Save changes</button>`)}
async function saveVanEdit(id){const vn=data.vans.find(x=>x.id===id);if(!vn)return;const name=v('edit_van_name');if(!name)return alert('Enter van name');const photo=await photoFromInput('edit_van_photo');vn.name=name;vn.registration=(v('edit_van_registration')||'').toUpperCase();if(photo)vn.photo=photo;vn.frontTyrePressurePsi=Number(v('edit_van_front_psi'))||'';vn.rearTyrePressurePsi=Number(v('edit_van_rear_psi'))||'';['length','width','height'].forEach(k=>{const n=Number(v('edit_van_'+k));if(n>0){const unit=v('edit_van_'+k+'_unit')||'cm';vn[k+'Cm']=unit==='ft'?Number((n*30.48).toFixed(1)):n;vn[k+'Feet']=Number((vn[k+'Cm']/30.48).toFixed(2));}else{delete vn[k+'Cm'];delete vn[k+'Feet'];}});save();closeModal();renderCreate();renderJobs();renderHireVehicles();showPage('vehicles')}
function newItem(prefillQr=''){openModal(`<h2>Add equipment</h2><label>Photo</label><input class="photo-input" id="f_photo" type="file" accept="image/*"><label>Name / model</label><input id="f_name" placeholder="JBL PRX812"><label>Asset ID</label><input id="f_asset" placeholder="SPK-001"><label>Category</label><input id="f_cat" placeholder="Speaker"><label>Serial number</label><input id="f_serial"><label>Total stock quantity</label><input id="f_qty" type="number" min="1" step="1" value="1"><div class="small muted">For a batch of identical AV equipment, enter the total number of units.</div><label>Existing QR code</label><div class="qr-field-row"><input id="f_qr" value="${esc(prefillQr)}" placeholder="Scan or enter an existing QR value"><button type="button" onclick="scanExistingQRForEquipment()">📷 Scan</button></div><div class="qr-code-note">Use an existing QR/barcode label. The code will identify this item when scanned later.</div><label>Location</label><input id="f_loc" value="Warehouse"><button onclick="addItem()">Create item</button>`)}
async function addItem(){const name=v('f_name');if(!name)return alert('Enter equipment name');const photo=await photoFromInput('f_photo');const qty=Math.max(1,Math.floor(Number(v('f_qty'))||1));const x={id:makeId('item'),name,asset:v('f_asset')||makeId('AV'),category:v('f_cat')||'Equipment',serial:v('f_serial'),location:v('f_loc')||'Warehouse',photo,qrCode:v('f_qr'),totalQty:qty,availableQty:qty,allocations:[],status:'Available',jobId:null,job:null,userId:'',vanId:'',progress:null};data.items.push(x);logActivity({itemId:x.id,itemName:x.name,action:'Added',at:new Date().toISOString()});save();closeModal();showPage('equipment')}
function newJob(){
 openModal(`<h2>New job</h2>
 <label>Job photo</label>
 <input class="photo-input" id="j_photo" type="file" accept="image/*">
 <label>Job name</label>
 <input id="j_name" placeholder="Festival A">
 <label>Date</label>
 <input lang="en-GB" id="j_date" type="date" value="${new Date().toISOString().slice(0,10)}">
 <label>What3words location</label>
 <input id="j_location" placeholder="///filled.count.soap">
 <button class="maps-btn" type="button" onclick="openWhat3WordsFor('j_location')">📍 Open in What3words</button>

 <label>Crew members</label>
 <div class="multi-list">
 ${crewUsers().length ? crewUsers().map(u=>`<label class="multi-row">
   <input class="new-job-user" type="checkbox" value="${u.id}">
   <span>${esc(u.name)}</span>
 </label>`).join('') : '<div class="muted">No crew members added yet.</div>'}
 </div>

 <label>Vans</label>
 <div class="multi-list">
 ${data.vans.length ? data.vans.map(vn=>`<label class="multi-row">
   <input class="new-job-van" type="checkbox" value="${vn.id}">
   <span>${esc(vn.name)}</span>
 </label>`).join('') : '<div class="muted">No vans added yet.</div>'}
 </div>

 <button onclick="addJob()">Create job</button>`);
}
async function addJob(){
 const name=v('j_name');
 if(!name)return alert('Enter a job name');
 const photo=await photoFromInput('j_photo');
 const userIds=[...document.querySelectorAll('.new-job-user:checked')].map(x=>x.value);
 const vanIds=[...document.querySelectorAll('.new-job-van:checked')].map(x=>x.value);
 data.jobs.push({
   id:makeId('job'),name,date:v('j_date'),what3words:v('j_location'),status:'Open',
   progress:'Picked',userIds,vanIds,photo
 });
 const newJobRecord=data.jobs[data.jobs.length-1];
 save();closeModal();showPage('jobs');
 if(googleAccessToken)syncGoogleJob(newJobRecord,'av').catch(e=>console.error(e));
}
function checkout(itemId){
 const open=data.jobs.filter(j=>j.status==='Open');
 if(!open.length)return alert('Create an open job first.');
 openModal(`<h2>Add to job</h2>
 <p><b>${esc(data.items.find(x=>x.id===itemId).name)}</b></p>
 <label>Job</label><select id="jobSelect">${open.map(j=>`<option value="${j.id}">${esc(j.name)}</option>`).join('')}</select>
 <button onclick="doCheckout('${itemId}')">Add to job</button>`);
}
function doCheckout(itemId){
 const x=data.items.find(i=>i.id===itemId),j=data.jobs.find(j=>j.id===v('jobSelect'));
 if(!x||!j)return;
 x.status='Out';x.jobId=j.id;x.job=j.name;x.location=j.name;x.progress=null;x.userId='';x.vanId='';
 logActivity({itemId:x.id,itemName:x.name,action:'Added to job',job:j.name,at:new Date().toISOString()});
 save();closeModal();viewJob(j.id);renderJobs();
}
function setProgress(itemId,step){/* Job-level progress only. */}
function returnItem(itemId){const x=data.items.find(i=>i.id===itemId);if(!x)return;const oldJobId=x.jobId;const oldJob=(data.jobs||[]).find(j=>String(j.id)===String(oldJobId));if(oldJob){if(!oldJob.equipmentHistory)oldJob.equipmentHistory=[];oldJob.equipmentHistory.push({completedAt:new Date().toISOString(),items:[{id:x.id,name:x.name,asset:x.asset,category:x.category,serial:x.serial}]});}if(Array.isArray(x.allocations)&&oldJobId)x.allocations=x.allocations.filter(a=>a.jobId!==oldJobId);x.status='Available';x.location='Warehouse';x.progress='Returned';x.jobId=null;x.job=null;x.userId='';x.vanId='';logActivity({itemId:x.id,itemName:x.name,action:'Returned',progress:'Returned',at:new Date().toISOString()});save();render()}
function viewItem(itemId){const x=data.items.find(i=>i.id===itemId);if(!x)return;openModal(`<h2>${esc(x.name)}</h2>${photoHtml(x.photo,'photo-hero')}<p><span class="asset-id">${esc(x.asset)}</span><br>${esc(x.category)}${x.serial?' • S/N '+esc(x.serial):''}</p><p>Status: <b>${esc(x.status)}</b><br>Location: ${esc(x.location)}</p><div class="actions">${x.status==='Out'?`<button class="green" onclick="closeModal();returnItem('${x.id}')">Return</button>`:`<button onclick="closeModal();checkout('${x.id}')">Check out</button>`}<button class="secondary" onclick="editItem('${x.id}')">Edit</button><button class="danger" onclick="deleteItem('${x.id}')">Delete</button></div>`)}
function newCrewMember(){returnToProfileOnClose=false;openModal(`<h2>Add crew member</h2><label>Crew member name</label><input id="new_user" placeholder="Craig Nicholson"><label>Role</label><select id="new_user_role"><option value="crew">Crew</option><option value="seniorCrew">Senior Crew</option><option value="director">Director</option></select><button onclick="addUser()">＋ Add crew member</button>`)}
function newVanRecord(){openModal(`<h2>Add van</h2><label>Van photo</label><input class="photo-input" id="new_van_photo" type="file" accept="image/*"><label>Van name</label><input id="new_van" placeholder="Mercedes Sprinter / LWB Transit"><label>Registration number</label><input id="new_van_reg" placeholder="GY12 ABC" autocomplete="off"><h3>Vehicle dimensions</h3><div class="vm-dim-edit">${[['length','Length'],['width','Width'],['height','Height']].map(([k,l])=>`<label>${l}<div style="display:flex;gap:6px"><input id="new_van_${k}" type="number" min="0" step="0.1" placeholder="Value"><select id="new_van_${k}_unit"><option value="cm">CM</option><option value="ft">Feet</option></select></div></label>`).join('')}</div><h3>Tyre pressure</h3><div class="vm-dim-edit"><label>Front tyres (PSI)<input id="new_van_front_psi" type="number" min="0" step="0.5" placeholder="PSI"></label><label>Rear tyres (PSI)<input id="new_van_rear_psi" type="number" min="0" step="0.5" placeholder="PSI"></label></div><button onclick="addVan()">＋ Add van</button>`)}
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
 <div style="margin-top:12px">${data.vans.map(vn=>`<div class="card"><div class="row">${photoHtml(vn.photo)}<div style="flex:1"><b>${esc(vn.name)}</b><div class="small muted">${esc(vn.registration||'No registration')}</div></div><button class="danger" onclick="deleteVan('${vn.id}')">Delete</button></div></div>`).join('')||'<p class="muted">No vans yet.</p>'}</div>`)}
function addUser(){const name=v('new_user');if(!name)return alert('Enter crew member name');if(data.users.some(u=>u.name.toLowerCase()===name.toLowerCase()))return alert('A crew member with that name already exists.');const u={id:makeId('user'),name,role:normalizeRole(v('new_user_role')||'crew')};data.users.push(u);logActivity({itemName:name,action:'Crew member added',at:new Date().toISOString()});save();closeModal();showPage('crewManagement')}
function deleteUser(uid){if(!requireDirector('delete crew members'))return;data.users=data.users.filter(u=>u.id!==uid);data.jobs.forEach(j=>{j.userIds=(j.userIds||[]).filter(id=>id!==uid)});data.portalooJobs.forEach(j=>{j.userIds=(j.userIds||[]).filter(id=>id!==uid);(j.services||[]).forEach(s=>s.crewIds=(s.crewIds||[]).filter(id=>id!==uid))});save();renderCreate()}
async function addVan(){const name=v('new_van');if(!name)return alert('Enter van name');const registration=v('new_van_reg').toUpperCase();if(!registration)return alert('Enter registration number');if(data.vans.some(x=>String(x.registration||'').toUpperCase()===registration))return alert('A van with that registration already exists.');const photo=await photoFromInput('new_van_photo');const vn={id:makeId('van'),name,registration,photo,frontTyrePressurePsi:Number(v('new_van_front_psi'))||'',rearTyrePressurePsi:Number(v('new_van_rear_psi'))||''};['length','width','height'].forEach(k=>{const n=Number(v('new_van_'+k));if(n>0){vn[k+'Cm']=v('new_van_'+k+'_unit')==='ft'?Number((n*30.48).toFixed(1)):n;vn[k+'Feet']=Number((vn[k+'Cm']/30.48).toFixed(2));}});data.vans.push(vn);save();closeModal();showPage('vehicles')}
function deleteVan(vid){const vn=data.vans.find(x=>x.id===vid);if(!vn)return;if(!confirm(`Remove ${vn.name} from the fleet? Any job assignments will be cleared.`))return;data.vans=data.vans.filter(x=>x.id!==vid);data.jobs.forEach(j=>{j.vanIds=(j.vanIds||[]).filter(id=>id!==vid)});save();renderCreate();renderVehicles()}
function jobEquipmentHistoryHtml(j){
 const history=j.equipmentHistory||[];
 if(!history.length)return '';
 return `<div class="job-equipment-history"><div class="job-equipment-history-title">Equipment used on this job</div>${history.slice().reverse().map((run,idx)=>`<div style="margin-top:${idx?'10px':'0'}"><div class="small"><b>Completion ${history.length-idx}</b> • ${new Date(run.completedAt||Date.now()).toLocaleString()}</div>${(run.items||[]).map(i=>`<div class="job-equipment-history-item"><b>${esc(i.name)}</b> <span class="muted">${esc(i.category||'')}</span></div>`).join('')}</div>`).join('')}</div>`;
}
function viewJob(jobId){
 window.currentViewingJobId=jobId;
 const j=data.jobs.find(x=>String(x.id)===String(jobId)),items=data.items.filter(x=>String(x.jobId)===String(jobId)||(x.allocations||[]).some(a=>String(a.jobId)===String(jobId)));
 if(!j)return;
 const n=Math.max(0,progressSteps.indexOf(j.progress||'Picked'));
 const pct=Math.round((n/(progressSteps.length-1))*100);
 openModal(`<h2>${esc(j.name)}</h2>
 ${photoHtml(j.photo,'photo-hero')}<p class="muted">${esc(j.date||'')} to ${esc(j.endDate||j.date||'')} • ${esc(j.status)} • ${items.length} item${items.length===1?'':'s'}</p>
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
   <button class="danger job-delete-inline" style="width:100%;margin-top:8px" onclick="deleteJob('${j.id}')">🗑️ Delete this job</button>
   ${j.status==='Open'?`<button style="width:100%;font-size:15px;padding:13px;margin-top:8px" onclick="editJobAssignment('${j.id}')">👤 Assign Crew &nbsp; 🚐 Assign Van</button>`:''}
 </div>
 ${j.status==='Open'?`<button style="width:100%;font-size:16px;padding:14px;margin:12px 0" onclick="closeModal();addItemsToJob('${j.id}')">＋ Add equipment to this job</button>`:''}
 <h3>${j.status==='Complete'?'Equipment history':'Job equipment'}</h3>
 ${items.length?items.map(i=>`<div class="card">
   <div class="row"><div><b>${esc(i.name)}</b><div class="muted">${esc(i.asset)}</div></div><span class="badge">${esc(i.status)}</span></div>
   <div class="actions"><button type="button" class="secondary" onclick="removeFromJob('${String(i.id).replace(/'/g, '&#39;')}','${String(j.id).replace(/'/g, '&#39;')}')">Remove from job</button></div>
 </div>`).join(''):(j.status==='Open'?'<div class="card empty">No equipment has been added yet.<br>Use the button above to build the job.</div>':'<div class="card empty">All equipment has been returned to the warehouse. See the equipment history below.</div>')}
 ${jobEquipmentHistoryHtml(j)}
 <div class="job-docs">
   <div class="section-head"><h3 style="margin:0">Job documents</h3></div>
   ${j.status==='Open'?`<label class="secondary" style="display:block;text-align:center;padding:12px;border-radius:10px;font-weight:700;cursor:pointer">＋ Attach documents<input id="jobDocInput_${j.id}" type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.jpg,.jpeg,.png,.webp,application/pdf" style="display:none" onchange="uploadJobDocuments('${j.id}',this)"></label>`:''}
   <div id="jobDocumentsList" class="job-doc-list"><div class="muted">Loading documents…</div></div>
 </div>
 ${j.status==='Open'?`<button class="green" style="width:100%;font-size:15px;padding:13px;margin-top:8px" onclick="completeJob('${j.id}')">Complete job</button>`:`<button class="secondary" style="width:100%;font-size:15px;padding:13px;margin-top:8px" onclick="reopenJob('${j.id}')">Reopen job</button>`}`);
 renderJobDocuments(j.id);
}

function editAVJob(id){const j=data.jobs.find(x=>x.id===id);if(!j)return;openModal(`<h2>Edit AV job</h2><label>Job name</label><input id="eav_name" value="${esc(j.name)}"><label>Date</label><input lang="en-GB" id="eav_date" type="date" value="${esc(j.date||'')}"><label>What3words location</label><input id="eav_w3w" value="${esc(j.what3words||'')}" placeholder="///filled.count.soap"><button class="maps-btn" onclick="openWhat3WordsFor('eav_w3w')">📍 Open in What3words</button><label>Job photo</label><input class="photo-input" id="eav_photo" type="file" accept="image/*"><button onclick="saveAVJobEdit('${id}')">Save changes</button>`);}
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
 ${vehicleAssignmentChoices('edit-job-van',vans)}
 </div>

 <button onclick="saveJobAssignment('${j.id}')">Save assignment</button>`);
}

function saveJobAssignment(jobId){
 const j=data.jobs.find(x=>x.id===jobId);
 if(!j)return;
 j.userIds=[...document.querySelectorAll('.edit-job-user:checked')].map(x=>x.value);
 const requestedVans=[...document.querySelectorAll('.edit-job-van:checked')].map(x=>x.value);const blocked=requestedVans.filter(id=>vehicleSafetyBlocked(id));if(blocked.length)return alert('One or more selected vehicles has an unresolved CRITICAL defect and cannot be assigned.');j.vanIds=requestedVans;
 save();closeModal();render();
 if(googleAccessToken)syncGoogleJob(j,'av').catch(e=>console.error(e));
}
function addItemsToJob(jobId){
 window.currentJobPickerId=jobId;
 const j=data.jobs.find(x=>String(x.id)===String(jobId));
 if(!j||j.status!=='Open')return alert('This job is closed.');
 const available=data.items.filter(x=>stockAvailable(x,j.date||'')>0&&stockUsedForJob(x,j.id)===0);
 if(!available.length)return alert('No available equipment. Add equipment first, or return equipment from another job.');
 openModal(`<div class="job-pick-header"><h2 style="margin:0">Add equipment to ${esc(j.name)}</h2><p class="muted">Tap multiple items to select them. Items are grouped by the category saved on each item.</p><input id="jobItemSearch" placeholder="Search equipment or category" oninput="filterJobItems()"><div class="job-pick-actions"><label><input id="selectAllJobItems" type="checkbox" onchange="toggleAllJobItems(this.checked)"> Select all visible</label><span id="jobSelectedCount" class="muted">0 selected</span></div></div><div id="jobItemList">${jobItemListHtml(available)}</div><div class="job-pick-footer"><button class="secondary" onclick="closeModal();viewJob('${j.id}')">Cancel</button><button onclick="assignSelectedItems('${j.id}')">Add selected equipment</button></div>`);
}
function jobItemIcon(x){
 if(x.photo)return `<img src="${x.photo}" alt="" loading="lazy">`;
 const c=String(x.category||'').toLowerCase(),n=String(x.name||'').toLowerCase();
 if(/speaker|sub|monitor|pa/.test(n+' '+c))return '🔊';
 if(/amp|audio|mixer|microphone|mic/.test(n+' '+c))return '🎚️';
 if(/light|lighting|lamp|led/.test(n+' '+c))return '💡';
 if(/cable|lead|wire/.test(n+' '+c))return '🔌';
 if(/case|rack/.test(n+' '+c))return '🧰';
 if(/screen|projector|video|display/.test(n+' '+c))return '📽️';
 if(/power|generator/.test(n+' '+c))return '⚡';
 return '📦';
}
function jobItemListHtml(items){
 if(!items.length)return '<p class="muted">No matching equipment.</p>';
 const groups={};items.forEach(x=>{const cat=String(x.category||'Uncategorised').trim()||'Uncategorised';(groups[cat]||(groups[cat]=[])).push(x)});
 return Object.keys(groups).sort((a,b)=>a.localeCompare(b)).map(cat=>`<section class="job-pick-category"><h3>${esc(cat)}</h3><div class="job-pick-grid">${groups[cat].map(x=>`<div class="job-pick-tile" role="checkbox" aria-checked="false" tabindex="0" data-item-id="${esc(x.id)}" onclick="toggleJobItemTile(event,this)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleJobItemTile(event,this)}"><input class="job-item-check" type="checkbox" value="${esc(x.id)}" aria-label="Select ${esc(x.name)}" onclick="event.stopPropagation()" onchange="syncJobTileState(this)"><span class="job-pick-picture">${jobItemIcon(x)}</span><span class="job-pick-name">${esc(x.name)}</span><span class="job-pick-meta">${esc(x.asset||'')} · Stock ${Number(x.totalQty)||1}</span></div>`).join('')}</div></section>`).join('');
}
function syncJobTileState(input){const tile=input&&input.closest?input.closest('.job-pick-tile'):null;if(tile){tile.classList.toggle('selected',!!input.checked);tile.setAttribute('aria-checked',input.checked?'true':'false')}updateJobSelectedCount()}
function toggleJobItemTile(event,tile){if(!tile)return;if(event){event.preventDefault();if(event.target&&event.target.closest&&event.target.closest('input'))return;}const input=tile.querySelector('.job-item-check');if(!input)return;input.checked=!input.checked;syncJobTileState(input)}
function filterJobItems(){
 const q=(document.getElementById('jobItemSearch')?.value||'').toLowerCase();
 const pickerJob=data.jobs.find(j=>String(j.id)===String(window.currentJobPickerId));
 const items=data.items.filter(x=>stockAvailable(x,pickerJob?.date||'')>0&&stockUsedForJob(x,pickerJob?.id)===0&&(String(x.name||'')+' '+String(x.asset||'')+' '+String(x.category||'')).toLowerCase().includes(q));
 const el=document.getElementById('jobItemList');if(el)el.innerHTML=jobItemListHtml(items);
 const all=document.getElementById('selectAllJobItems');if(all)all.checked=false;
 updateJobSelectedCount();
}
function toggleAllJobItems(checked){document.querySelectorAll('.job-item-check').forEach(x=>{const tile=x.closest('.job-pick-tile');if(!tile||tile.style.display!=='none')x.checked=checked});updateJobSelectedCount()}
function updateJobSelectedCount(){const el=document.getElementById('jobSelectedCount');if(el)el.textContent=document.querySelectorAll('.job-item-check:checked').length+' selected';}
function assignSelectedItems(jobId){
 const j=data.jobs.find(x=>String(x.id)===String(jobId));if(!j||j.status!=='Open')return alert('This job is closed.');
 const checks=[...document.querySelectorAll('.job-item-check:checked')];
 if(!checks.length)return alert('Select at least one item.');
 let count=0,skipped=0;
 checks.forEach(ch=>{
  const x=data.items.find(i=>String(i.id)===String(ch.value));
  if(!x){skipped++;return;}
  const qty=1;
  if(!Array.isArray(x.allocations))x.allocations=[];
  if(stockUsedForJob(x,j.id)>0||stockAvailable(x,j.date||'')<qty){skipped++;return;}
  const existing=x.allocations.find(a=>String(a.jobId)===String(j.id));
  if(existing){existing.qty=(Number(existing.qty)||0)+qty;if(j.date)existing.date=j.date;}
  else x.allocations.push({jobId:j.id,qty,date:j.date||''});
  x.status=stockAvailable(x)>0?'Available':'Out';x.availableQty=stockAvailable(x);
  x.jobId=x.allocations.length===1?j.id:null;x.job=x.allocations.length===1?j.name:null;
  x.location=x.job||'Warehouse';x.progress='Picked';x.userId='';x.vanId='';
  logActivity({itemId:x.id,itemName:x.name,action:'Added to job',job:j.name,progress:'Picked',at:new Date().toISOString()});count++;
 });
 save();closeModal();render();viewJob(j.id);
 if(!count)alert('No equipment was added. The selected stock may already be booked or unavailable.');else if(skipped)alert(`${count} item(s) added. ${skipped} item(s) were skipped because their stock was unavailable.`);
}
function removeFromJob(itemId,requestedJobId){
 try{
  const x=(data.items||[]).find(i=>String(i.id)===String(itemId));
  if(!x){alert('Equipment could not be found. Refresh the job and try again.');return;}
  // Pass the job ID directly from the card. Do not depend on whichever modal last set a global ID.
  const jobId=requestedJobId!=null&&String(requestedJobId)!==''?requestedJobId:window.currentViewingJobId;
  if(jobId==null||String(jobId)===''){alert('Could not identify the job for this equipment. Close the job and open it again.');return;}
  const jobObj=(data.jobs||[]).find(j=>String(j.id)===String(jobId));
  const allocationList=Array.isArray(x.allocations)?x.allocations:[];
  const matching=allocationList.some(a=>String(a.jobId)===String(jobId));
  const legacyMatch=x.jobId!=null&&String(x.jobId)===String(jobId);
  if(!matching&&!legacyMatch){alert('This equipment is not allocated to this job. Refresh the job and try again.');return;}
  const jobName=(jobObj&&jobObj.name)||x.job||'Job';
  // Remove only this job's allocation; preserve any other dated allocations.
  x.allocations=allocationList.filter(a=>String(a.jobId)!==String(jobId));
  if(!x.allocations.length){
   x.jobId=null;x.job=null;x.progress=null;x.userId='';x.vanId='';x.status='Available';x.availableQty=Math.max(1,Number(x.totalQty)||1);x.location='Warehouse';
  }else{
   const remaining=x.allocations.length===1?(data.jobs||[]).find(j=>String(j.id)===String(x.allocations[0].jobId)):null;
   x.jobId=remaining?x.allocations[0].jobId:null;
   x.job=remaining?remaining.name:null;
   x.availableQty=stockAvailable(x);
   x.status=x.availableQty>0?'Available':'Out';
   x.location=x.job||'Warehouse';
   // A legacy primary job link must not point back to the allocation just removed.
   if(String(x.jobId)===String(jobId)){x.jobId=null;x.job=null;}
  }
  logActivity({itemId:x.id,itemName:x.name,action:'Removed from job',job:jobName,at:new Date().toISOString()});
  save();
  render();
  if(jobObj)viewJob(jobObj.id);else showPage('jobs');
 }catch(err){console.error('Remove from job failed:',err);alert('Could not remove this equipment. Please try again.');}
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
 const j=(data.jobs||[]).find(x=>String(x.id)===String(jobId));
 if(!j){alert('Could not find this job. Refresh the jobs list and try again.');return;}
 const items=(data.items||[]).filter(i=>String(i.jobId)===String(j.id)||(i.allocations||[]).some(a=>String(a.jobId)===String(j.id)));
 openModal(`<h2>Delete job?</h2>
   <p>Are you sure you want to delete <b>${esc(j.name)}</b>?</p>
   ${items.length?`<p class="muted"><b>${items.length}</b> inventory item record${items.length===1?'':'s'} linked to this job will be released from it and remain in stock.</p>`:'<p class="muted">This job has no equipment attached.</p>'}
   <div class="actions" style="margin-top:16px">
    <button class="secondary" onclick="closeModal()">Cancel</button>
    <button class="danger" onclick="confirmDeleteJob('${String(j.id).replace(/'/g, '&#39;')}')">Yes, delete job</button>
   </div>`);
}
function confirmDeleteJob(jobId){
 if(!requireJobDelete())return;
 const j=(data.jobs||[]).find(x=>String(x.id)===String(jobId));
 if(!j){alert('Could not find this job. Refresh the jobs list and try again.');return;}
 const attached=(data.items||[]).filter(i=>String(i.jobId)===String(j.id)||(i.allocations||[]).some(a=>String(a.jobId)===String(j.id)));
 attached.forEach(x=>{
  if(!Array.isArray(x.allocations))x.allocations=[];
  x.allocations=x.allocations.filter(a=>String(a.jobId)!==String(j.id));
  x.availableQty=stockAvailable(x);
  x.status=x.availableQty>0?'Available':'Out';
  const remaining=x.allocations.length===1?(data.jobs||[]).find(z=>String(z.id)===String(x.allocations[0].jobId)):null;
  x.jobId=remaining?x.allocations[0].jobId:null;
  x.job=remaining?remaining.name:null;
  if(!x.allocations.length){x.status='Available';x.location='Warehouse';x.jobId=null;x.job=null;x.progress=null;x.userId='';x.vanId='';x.availableQty=Math.max(1,Number(x.totalQty)||1);}
  else x.location=x.job||'Warehouse';
 });
 logActivity({itemName:j.name,action:'Job deleted',job:j.name,at:new Date().toISOString()});
 data.jobs=data.jobs.filter(x=>String(x.id)!==String(j.id));
 deleteAllJobDocuments(j.id);
 save();closeModal();showPage('jobs');
 if(googleAccessToken)deleteGoogleJob(j).catch(e=>console.error(e));
}


function eventCrewText(e){const a=arr(e&&e.userIds).map(userName).filter(x=>x!=='Unassigned');return a.length?a.join(', '):'Unassigned';}
function eventVanText(e){const a=arr(e&&e.vanIds).map(vanName).filter(x=>x!=='Unassigned');return a.length?a.join(', '):'Unassigned';}
function eventStatusClass(status){return String(status||'').toLowerCase().replace(/[^a-z]+/g,'-').replace(/^-|-$/g,'')||'not-started'}
function eventStatusBadge(status){const s=String(status||'Not Started');return `<span class="badge event-status-badge status-${eventStatusClass(s)}">${esc(s)}</span>`}
function eventStatusFillClass(status){return `event-progress-fill status-${eventStatusClass(status)}`}

function bsInlineLineIcon(symbol){const paths={
'⛺':'<path d="m2 20 10-17 10 17zM8 20l4-7 4 7M12 3v10"/>',
'⚡':'<path d="m13 2-9 12h7l-1 8 10-13h-7z"/>',
'🪑':'<path d="M6 11V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v6M5 11h14v5H5zM7 16v5M17 16v5M5 11V8M19 11V8"/>',
'🚚':'<path d="M2 6h12v12H2zM14 10h4l4 4v4h-8zM6 18a2 2 0 1 0 4 0M17 18a2 2 0 1 0 4 0"/>',
'🧔':'<circle cx="12" cy="7" r="4"/><path d="M5 21v-2a7 7 0 0 1 14 0v2M8 11l1 5 3 2 3-2 1-5"/>',
'🔊':'<path d="M3 9v6h4l5 4V5L7 9zM16 9a5 5 0 0 1 0 6M18.5 6a9 9 0 0 1 0 12"/>'
};const path=paths[symbol];return path?`<span class="bs-icon event-line-icon" aria-hidden="true"><svg viewBox="0 0 24 24">${path}</svg></span>`:symbol;}
function bsPortalooLineIcon(){return `<span class="bs-icon event-line-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 3h14v18H5zM8 7h8M8 11h8M8 15h5M9 21v-3m6 3v-3"/><path d="M9 3V1h6v2"/></svg></span>`;}
function eventSectionLabel(k){return {marquee:bsInlineLineIcon('⛺')+' Marquee',portaloo:bsPortalooLineIcon()+' Portaloos & Toilet Trailers',power:bsInlineLineIcon('⚡')+' Power & Distro',furniture:bsInlineLineIcon('🪑')+' Furniture & Props',paChillers:bsInlineLineIcon('🚚')+' PA Caravans & Chillers',handling:bsInlineLineIcon('🛠️')+' Handling Equipment'}[k]||k;}
function eventSectionText(k){return {marquee:'Marquee',portaloo:"Portaloos & Toilet Trailers",power:'Power & Distro',furniture:'Furniture & Props',paChillers:'PA Caravans & Chillers',handling:'Handling Equipment'}[k]||k;}
function toggleClosedEventJobs(){data.settings=data.settings||{};data.settings.showClosedEventJobs=data.settings.showClosedEventJobs===false;save();renderEvents();if(!mainDataStorageAvailable)console.warn('Closed Jobs visibility changed in memory; local storage is full. Cloud sync will save it when connected.')}
function renderEvents(){
  const el=document.getElementById('events');if(!el)return;refreshAllEventStatuses();
  const jobs=backstageVisibleEventJobs().slice().sort((a,b)=>{const ad=a.date||'9999-12-31',bd=b.date||'9999-12-31';return ad.localeCompare(bd)||String(a.name||'').localeCompare(String(b.name||''))});
  const active=jobs.filter(j=>j.status!=='Closed'),completed=jobs.filter(j=>j.status==='Closed');
  const mode=data.settings?.eventJobView==='list'?'list':'cards';
  const vehicles=j=>(arr(j.vanIds).map(id=>data.vans.find(v=>String(v.id)===String(id))).filter(Boolean));
  const dateText=value=>{if(!value)return 'Not set';const d=new Date(String(value).slice(0,10)+'T00:00:00');return Number.isNaN(d.getTime())?String(value):d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});};
  const card=j=>{
    const keys=eventCategoryKeys(j);
    const vs=vehicles(j);
    const categoryText=keys.map(eventSectionLabel).join(' · ');
    const customerName=j.customer?.company||j.customer?.name||'No customer';
    const customerContact=j.customer?.company&&j.customer?.name?`<span class="small muted" style="display:block">${esc(j.customer.name)}</span>`:'';
    const vehicleText=vs.length?vs.map(vn=>`${vn.photo?photoHtml(vn.photo,'v62-vehicle-thumb'):''}<span>${esc(vn.name)}</span>`).join('<span class="muted"> · </span>'):'No vehicles assigned';
    const crew=eventCrewText(j)||'No crew assigned';
    const location=j.what3words||'No What3words location';
    const progressHtml=keys.length?keys.map(k=>{
      const st=eventCategoryStatus(j,k),steps=['Not Started','Loading','Setup','Returned'],n=Math.max(0,steps.indexOf(st));
      return `<div class="event-card-progress-row"><b>${eventCategoryLabel(k)}</b><div class="progress job-stage-progress portaloo-status-progress">${steps.map((x,i)=>`<span class="step ${i===n?'active':i<n?'done':''}" onclick="setEventCategoryStatus('${j.id}','${k}','${x}')">${x}</span>`).join('')}</div></div>`;
    }).join(''):'<div class="muted">No categories added yet</div>';
    const navigateButton=j.what3words
      ?`<button class="maps-btn" type="button" onclick="openWhat3WordsAppForValue('${esc(j.what3words)}')">📍 Navigate</button>`
      :`<button class="secondary" type="button" disabled>📍 No location</button>`;
    const finishButton=j.status==='Closed'
      ?`<button class="secondary" type="button" onclick="reopenEventJob('${j.id}')">↻ Reopen</button>`
      :`<button class="danger" type="button" onclick="completeEventJob('${j.id}')">✓ Complete</button>`;
    return `<div class="job-summary event-redesign-card ${j.status==='Closed'?'job-complete':''} ${mode==='list'?'v62-job-list':''}" style="padding:14px;display:flex;flex-direction:column;gap:10px">
      ${j.photo?`<div class="v62-job-photo" style="margin:0">${photoHtml(j.photo,'v62-job-photo-img')}</div>`:''}
      <div class="event-card-heading" style="display:flex;align-items:center;justify-content:space-between;gap:10px">
        <div style="min-width:0;flex:1"><div class="job-summary-title" style="font-size:1.35rem;line-height:1.2">${esc(String(j.name||'').replace(/\s*\(Copy\)$/i,''))}</div><div class="small muted" style="margin-top:5px">▦ Event Job${categoryText?' · '+categoryText:''}</div></div>
        ${eventStatusBadge(j.status)}
      </div>
      <div class="event-date-panel" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;padding:10px 6px;border:1px solid #287b59;border-radius:13px;background:linear-gradient(110deg,#10291e,#153b2a)">
        <div style="padding:2px 5px;min-width:0"><div class="small" style="font-weight:800;color:#9be0bf">⌁ ONSITE DATE</div><b style="display:block;font-size:clamp(13px,3.7vw,19px);line-height:1.3;margin-top:5px;white-space:nowrap">${dateText(j.onsiteDate)}</b></div>
        <div style="padding:2px 5px;min-width:0;border-left:1px solid #496c5a;border-right:1px solid #496c5a"><div class="small" style="font-weight:800;color:#9be0bf">▦ EVENT DATE</div><b style="display:block;font-size:clamp(13px,3.7vw,19px);line-height:1.3;margin-top:5px;white-space:nowrap">${dateText(j.date)}</b></div>
        <div style="padding:2px 5px;min-width:0"><div class="small" style="font-weight:800;color:#9be0bf">⚑ END DATE</div><b style="display:block;font-size:clamp(13px,3.7vw,19px);line-height:1.3;margin-top:5px;white-space:nowrap">${dateText(j.endDate||j.date)}</b></div>
      </div>
      <div class="event-info-rows" style="display:flex;flex-direction:column">
        <div style="display:grid;grid-template-columns:26px minmax(70px,0.55fr) minmax(0,1.45fr);gap:8px;align-items:center;padding:8px 2px;border-bottom:1px solid #294638"><span>♙</span><span class="small muted">Customer</span><b style="overflow-wrap:anywhere">${esc(customerName)}${customerContact}</b></div>
        <div style="display:grid;grid-template-columns:26px minmax(70px,0.55fr) minmax(0,1.45fr);gap:8px;align-items:center;padding:8px 2px;border-bottom:1px solid #294638"><span>🚐</span><span class="small muted">Vehicle</span><b style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;overflow-wrap:anywhere">${vehicleText}</b></div>
        <div style="display:grid;grid-template-columns:26px minmax(70px,0.55fr) minmax(0,1.45fr);gap:8px;align-items:center;padding:8px 2px;border-bottom:1px solid #294638"><span>📍</span><span class="small muted">Location</span><div style="display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0"><b style="overflow-wrap:anywhere;font-size:.92em">${esc(location)}</b>${j.what3words?`<button class="secondary" type="button" style="padding:7px 9px;flex:0 0 auto" onclick="openWhat3WordsAppForValue('${esc(j.what3words)}')">↗ <span class="small">What3words</span></button>`:''}</div></div>
        <div style="display:grid;grid-template-columns:26px minmax(70px,0.55fr) minmax(0,1.45fr);gap:8px;align-items:center;padding:8px 2px;border-bottom:1px solid #294638"><span>♧</span><span class="small muted">Crew</span><b style="overflow-wrap:anywhere">${esc(crew)}</b></div>
      </div>
      <div class="event-progress-section"><div class="small muted" style="font-weight:800;margin-bottom:5px">JOB PROGRESS</div>${progressHtml}</div>
      <div class="event-card-actions" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:3px">
        ${navigateButton}
        <button class="green" type="button" onclick="openEventBuildSheet('${j.id}')">▣ Open Job</button>
        <button class="secondary" type="button" onclick="openCopyEventJob('${j.id}')">▢ Copy Job</button>
        ${finishButton}
      </div>
    </div>`;
  };
  let html=`<div class="card"><div class="section-head"><div><h2>Event Jobs</h2><div class="muted">Jobs ordered by Event date, earliest first.</div></div><div class="actions"><button class="secondary" onclick="v62SetJobView('cards')" aria-pressed="${mode==='cards'}">▦ Cards</button><button class="secondary" onclick="v62SetJobView('list')" aria-pressed="${mode==='list'}">☷ List</button>${can('jobs.create')?'<button onclick="newEventJob()">＋ Create job</button>':''}</div></div></div>`;
  html+=active.length?active.map(card).join(''):'<div class="card empty">No active event jobs.</div>';
  if(completed.length)html+=`<div class="completed-heading"><div style="display:flex;align-items:center;justify-content:space-between;gap:10px"><h2 style="margin:0">Closed Jobs</h2><button class="secondary closed-toggle-btn" onclick="toggleClosedEventJobs()">${data.settings.showClosedEventJobs===false?'Show':'Hide'}</button></div><div class="muted">Closed jobs stay here for reference and can be reopened.</div></div>${data.settings.showClosedEventJobs!==false?completed.map(card).join(''):''}`;
  el.innerHTML=html;
}
function eventSectionItems(e,k){return (e.sections&&e.sections[k])||[];}
function eventCategoryKeys(e){const keys=[];if((e.sections?.marquee||[]).length)keys.push('marquee');if((e.sections?.portaloo||[]).length)keys.push('portaloo');if((e.sections?.power||[]).length)keys.push('power');if((e.sections?.furniture||[]).length)keys.push('furniture');if((e.sections?.paChillers||[]).length)keys.push('paChillers');if((e.sections?.av||[]).length||data.items.some(x=>x.jobId===e.avJobId))keys.push('av');return [...new Set(keys)];}
function eventCategoryLabel(k){return k==='av'?bsInlineLineIcon('🔊')+' AV Equipment':eventSectionLabel(k)}
function eventCategoryStatus(e,k){return e.categoryStatuses?.[k]||'Not Started'}
function inventoryForEventLine(line){if(!line?.inventoryId)return null;const type=line.inventoryType;const arr=type==='av'?data.items:type==='portaloo'?data.portalooEquipment:type==='furniture'?data.furnitureProps:type==='power'?data.powerEquipment:type==='paChillers'?data.paChillersEquipment:type==='marquee'?data.marqueeEquipment:null;return arr?.find(x=>x.id===line.inventoryId)||null}
function returnEventJobToStock(e){if(!e)return;if(!Array.isArray(e.equipmentHistory))e.equipmentHistory=[];const attached=data.items.filter(x=>x.jobId===e.avJobId);attached.forEach(x=>{if(!e.equipmentHistory.some(h=>h.id===x.id))e.equipmentHistory.push({id:x.id,name:x.name,asset:x.asset||'',photo:x.photo||''});x.status='Available';x.location='Warehouse';x.progress='Returned';x.jobId=null;x.job=null;x.userId='';x.vanId='';logActivity({itemId:x.id,itemName:x.name,action:'Returned from event job',job:e.name,progress:'Returned',at:new Date().toISOString()});});Object.keys(e.sections||{}).forEach(k=>(e.sections[k]||[]).forEach(line=>{const inv=inventoryForEventLine(line);if(inv&&stockUsedForJob(inv,e.id)>0){releaseStock(inv,e.id,line.allocatedQty!=null?Number(line.allocatedQty):(Number(line.qty)||1));if(line.allocatedQty!=null)line.allocatedQty=0;}}));e.categoryStatuses=e.categoryStatuses||{};eventCategoryKeys(e).forEach(k=>e.categoryStatuses[k]='Returned');e.status='Closed';e.progress='Closed';e.completedAt=e.completedAt||new Date().toISOString();const j=data.jobs.find(x=>x.id===e.avJobId);if(j){j.status='Complete';j.progress='Returned';j.completedAt=e.completedAt;}}
function refreshEventOverallStatus(e){
 if(e.status==='Closed')return 'Closed';
 const keys=eventCategoryKeys(e);e.categoryStatuses=e.categoryStatuses||{};
 keys.forEach(k=>{if(!e.categoryStatuses[k])e.categoryStatuses[k]='Not Started'});
 Object.keys(e.categoryStatuses).forEach(k=>{if(!keys.includes(k))delete e.categoryStatuses[k]});
 const vals=keys.map(k=>eventCategoryStatus(e,k));
 const today=new Date().toISOString().slice(0,10);
 const end=String(e.endDate||e.date||'').slice(0,10);
 const past=!!end&&end<today;
 let overall='Booked';
 if(keys.length && vals.every(v=>v==='Returned')){
   returnEventJobToStock(e);return 'Closed';
 }
 if(past){overall='Packdown';}
 else if(vals.length && vals.every(v=>v==='Setup'||v==='Returned')){overall='Setup';}
 else if(vals.some(v=>v==='Loading'||v==='Setup'||v==='Returned')){overall='Loading';}
 e.status=overall;e.progress=overall;return overall;
}
function setEventCategoryStatus(id,k,status){const e=data.events.find(x=>x.id===id);if(!e)return;const keys=eventCategoryKeys(e);if(!keys.includes(k))return;e.categoryStatuses=e.categoryStatuses||{};e.categoryStatuses[k]=status;const overall=refreshEventOverallStatus(e);logActivity({itemName:e.name,action:'Category status changed',job:e.name,progress:`${eventCategoryLabel(k).replace(/<[^>]+>/g,'')} → ${status}`,at:new Date().toISOString()});const j=data.jobs.find(x=>x.id===e.avJobId);if(j){j.progress=overall;j.status=overall==='Closed'?'Complete':overall==='Complete'?'Complete':'Open';}save();viewEventJob(id);renderEvents();if(googleAccessToken)syncGoogleEvent(e)}
function refreshAllEventStatuses(){let changed=false;(data.events||[]).forEach(e=>{const before=e.status;const beforeCats=JSON.stringify(e.categoryStatuses||{});refreshEventOverallStatus(e);if(before!==e.status||beforeCats!==JSON.stringify(e.categoryStatuses||{}))changed=true});if(changed){persistMainData();scheduleCloudPush();}}

function newEventJob(){openModal(`<h2>New Event Job</h2><label>Event / job name</label><input id="e_name" placeholder="Smith Wedding"><label>Job photo</label><input class="photo-input" id="e_photo" type="file" accept="image/*"><label>Event date</label><input lang="en-GB" id="e_date" type="date" value="${new Date().toISOString().slice(0,10)}"><label>Onsite date</label><input lang="en-GB" id="e_onsite_date" type="date"><label>End date</label><input lang="en-GB" id="e_end_date" type="date" value="${new Date().toISOString().slice(0,10)}"><h3>Customer</h3>${customerBookingHTMLBV170('event')}${bookingLocationHTMLBV177('event')}<h3>Crew</h3><label class="multi-row"><input type="checkbox" style="width:22px;height:22px;margin:0" onchange="toggleAllCrew('new-event-user',this.checked)"><span><b>Assign all crew</b></span></label><div class="multi-list">${crewUsers().length?crewUsers().map(u=>`<label class="multi-row"><input class="new-event-user" type="checkbox" value="${u.id}"><span>${esc(u.name)}</span></label>`).join(''):'<div class="muted">No crew members added yet.</div>'}</div><h3>Vehicles</h3><div class="multi-list">${data.vans.length?data.vans.map(vn=>`<label class="multi-row"><input class="new-event-van" type="checkbox" value="${vn.id}"><span>${esc(vn.name)}</span></label>`).join(''):'<div class="muted">No vans added yet.</div>'}</div><label>General notes</label><textarea id="e_notes" rows="4" style="width:100%;padding:11px;border:1px solid #d1d5db;border-radius:9px;font:inherit"></textarea><button onclick="addEventJob()">Create event job</button>`);}
async function addEventJob(){const name=v('e_name');if(!name)return alert('Enter an event or job name.');if(v('e_end_date')&&v('e_date')&&v('e_end_date')<v('e_date'))return alert('The end date must be on or after the start date.');const photo=await photoFromInput('e_photo');const userIds=[...document.querySelectorAll('.new-event-user:checked')].map(x=>x.value),vanIds=[...document.querySelectorAll('.new-event-van:checked')].map(x=>x.value);let customerLink;try{customerLink=prepareBookingCustomerBV175('event')}catch(err){return alert(err.message)}const customerLocation=prepareBookingLocationBV177('event',customerLink);const jobWhat3words=customerLocation.what3words||'';const avId=makeId('job');const av={id:avId,name,date:v('e_date'),onsiteDate:v('e_onsite_date'),endDate:v('e_end_date')||v('e_date'),what3words:jobWhat3words,status:'Open',progress:'Picked',userIds,vanIds,photo};data.jobs.push(av);const e=ensureEventShape({id:makeId('event'),name,date:v('e_date'),onsiteDate:v('e_onsite_date'),endDate:v('e_end_date')||v('e_date'),what3words:jobWhat3words,status:'Booked',progress:'Booked',userIds,vanIds,photo,notes:v('e_notes'),customer:{name:customerLink.name,company:customerLink.type==='organisation'?customerLink.organisationName:'',phone:customerLink.phone,email:customerLink.email},customerId:customerLink.customerId,contactId:customerLink.contactId,customerLocation,avJobId:avId,sections:{marquee:[],portaloo:[],av:[],power:[],furniture:[],paChillers:[]}});data.events.push(e);save();closeModal();showPage('events');if(googleAccessToken)syncGoogleEvent(e);}
function showEventHistoryPhoto(eventId,itemId){const x=data.items.find(i=>i.id===itemId);if(x)return viewItem(x.id);const e=data.events.find(x=>x.id===eventId);const h=(e?.equipmentHistory||[]).find(i=>i.id===itemId);if(!h)return;openModal(`<h2>${esc(h.name||'Equipment')}</h2><div class="empty">No current photo available for this completed item.</div><p class="muted">Returned equipment</p>`)}
function showEventLineItem(eventId,k,i){const e=data.events.find(x=>x.id===eventId);if(!e)return;const line=e.sections?.[k]?.[i];if(!line)return;let inv=null;if(line.inventoryId){const arr=stockInventoryForSection(k);inv=arr.find(x=>x.id===line.inventoryId)||null;}openModal(`<h2>${esc(line.name||eventSectionLabel(k))}</h2>${inv?.photo?photoHtml(inv.photo,'photo-hero'):'<div class="empty">No photo assigned to this item.</div>'}<p class="muted">${esc(eventSectionText(k))}</p>${line.notes?`<div class="portaloo-notes">${esc(line.notes)}</div>`:''}`)}
function openEventBuildSheet(id){
 const e=(data.events||[]).find(x=>String(x.id)===String(id));
 if(!e){alert('This event job could not be found. Refresh the jobs list and try again.');return;}
 if(!e.sections||typeof e.sections!=='object')e.sections={};
 ['marquee','portaloo','power','furniture','av'].forEach(k=>{if(!Array.isArray(e.sections[k]))e.sections[k]=[];});
 if(!Array.isArray(e.equipmentHistory))e.equipmentHistory=[];
 if(!e.categoryStatuses||typeof e.categoryStatuses!=='object')e.categoryStatuses={};
 try{viewEventJob(e.id);}
 catch(err){console.error('Open build sheet failed:',err);const detail=(err&&err.stack)?String(err.stack):String(err&&err.message||err);alert('Build sheet error: '+String(err&&err.message||err)+'\n\nPlease screenshot this message and send it back.');}
}
function viewEventJob(id){const e=data.events.find(x=>x.id===id);if(!e)return;refreshEventOverallStatus(e);const eventAvJobId=String(e.avJobId||'');const attached=data.items.filter(x=>(!!eventAvJobId&&String(x.jobId||'')===eventAvJobId)||(!!eventAvJobId&&Array.isArray(x.allocations)&&x.allocations.some(a=>String(a.jobId||'')===eventAvJobId)));const section=(k)=>{const arr=eventSectionItems(e,k);const headActions=k==='marquee'?`<div class="actions" style="margin:0"><button class="secondary" onclick="addBuildLine('${e.id}','${k}')">＋ Add</button></div>`:`<button class="secondary" onclick="addBuildLine('${e.id}','${k}')">＋ Add</button>`;return `<div class="card"><div class="section-head"><h3 style="margin:0">${eventSectionLabel(k)}</h3>${headActions}</div>${arr.length?arr.map((x,i)=>`<div class="manage-row"><div class="manage-row-main event-item-click" onclick="showEventLineItem('${e.id}','${k}',${i})"><b>${Number(x.qty)||1} × ${esc(x.name)}</b>${x.notes?`<div class="manage-row-meta">${esc(x.notes)}</div>`:''}${k==='marquee'?`<div class="manage-row-meta">${x.unlimited?'Unlimited shared kit':x.stockCountPending?'Stock count needed':(Number(x.shortageQty)||0)>0?`Short by ${Number(x.shortageQty)} · ${Number(x.allocatedQty)||0} reserved`:''}${x.superseded?' · Extra from previous design':''}</div>`:''}</div><div class="manage-actions">${k==='marquee'?`<label class="marquee-loaded-toggle" onclick="event.stopPropagation()"><input type="checkbox" ${x.loaded?'checked':''} onchange="setMarqueeLineLoaded('${e.id}',${i},this.checked)"> Loaded</label>`:''}${!x.builderKey&&!x.unlimited?`<button class="secondary" onclick="event.stopPropagation();editBuildLine('${e.id}','${k}',${i})">Edit</button>`:''}<button class="danger" onclick="event.stopPropagation();deleteBuildLine('${e.id}','${k}',${i})">Remove</button></div></div>`).join(''):'<div class="empty">Nothing added yet.</div>'}</div>`};const pct=e.status==='Booked'?0:e.status==='Loading'?35:e.status==='Setup'?65:e.status==='Packdown'?85:100;const categoryKeys=eventCategoryKeys(e);e.categoryStatuses=e.categoryStatuses||{};for(const ck of Object.keys(e.categoryStatuses))if(!categoryKeys.includes(ck))delete e.categoryStatuses[ck];const categoryStatusHtml=categoryKeys.length?`<div class="card"><div class="section-head"><div><h3 style="margin:0">Category Status</h3><div class="muted">Set the status for each category that has equipment or build items.</div></div></div><div class="event-category-status">${categoryKeys.map(k=>{const st=eventCategoryStatus(e,k);return `<div class="event-category-status-card"><div class="event-category-status-head"><b>${eventCategoryLabel(k)}</b>${eventStatusBadge(st)}</div><div class="event-category-status-buttons">${['Not Started','Loading','Setup','Returned'].map(x=>`<button class="status-select-btn status-${eventStatusClass(x)} ${st===x?'active':''}" onclick="setEventCategoryStatus('${e.id}','${k}','${x}')">${x}</button>`).join('')}</div></div>`}).join('')}</div></div>`:'';openModal(`<h2>${esc(e.name)}</h2>${photoHtml(e.photo,'photo-hero')}<p class="muted">${esc(e.date||'')} to ${esc(e.endDate||e.date||'')} • ${esc(e.status)}</p><div class="job-summary"><div class="row"><b>Overall status</b>${eventStatusBadge(e.status)}</div><div class="job-progress-track"><div class="job-progress-fill ${eventStatusFillClass(e.status)}" style="width:${pct}%"></div></div><div class="muted">Booked → Loading → Setup → Packdown → Closed</div><div class="muted" style="margin-top:8px">📍 ${esc(e.what3words||'No What3words location')}</div>${e.what3words?`<div style="display:flex;gap:8px;margin-top:6px"><button class="maps-btn" style="flex:1" onclick="openWhat3WordsForValue('${esc(e.what3words)}')">📍 Open in What3words</button><button class="secondary" onclick="openWhat3WordsAppForValue('${esc(e.what3words)}')">🔎 Find</button></div>`:''}<div class="job-assignment"><div><span class="small">CREW</span><br><b>🧔 ${esc(eventCrewText(e))}</b></div><div><span class="small">VEHICLES</span><br><b>🚐 ${esc(eventVanText(e))}</b></div></div><button class="secondary" style="width:100%;margin-top:8px" onclick="editEventJob('${e.id}')">✏️ Edit job details</button>${canDeleteJobs()?`<button class="danger" style="width:100%;margin-top:8px" onclick="deleteEventJob('${e.id}')">🗑️ Delete this job</button>`:''}</div>${categoryStatusHtml}<h3>Build Sheet</h3>${section('marquee')}${section('portaloo')}<div class="card"><div class="section-head"><h3 style="margin:0">🔊 AV Equipment</h3><button class="secondary" onclick="checkoutToEvent('${e.id}')">＋ Add</button></div>${attached.length?attached.map(x=>{const alloc=arr(x.allocations).find(a=>String(a.jobId)===String(e.avJobId));const qty=alloc?Math.max(1,Number(alloc.qty)||1):Math.max(1,Number(x.qty)||1);return `<div class="manage-row v585-av-row"><div class="manage-row-main event-item-click" onclick="viewItem('${x.id}')">${photoHtml(x.photo,'v585-av-thumb')}<div class="v585-av-name"><b>${esc(x.name)}</b><div class="manage-row-meta">${esc(x.status)}</div></div></div><div class="v585-av-qty"><span class="small">Required</span><b>${qty}</b></div><div class="manage-actions"><button class="secondary" onclick="viewItem('${x.id}')">View</button><button class="secondary" onclick="removeEventAV('${e.id}','${x.id}')">Remove</button></div></div>`}).join(''):(e.equipmentHistory||[]).length?`<div class="muted">Completed equipment manifest</div>${e.equipmentHistory.map(x=>`<div class="manage-row event-item-click" onclick="showEventHistoryPhoto('${e.id}','${esc(x.id||'')}')"><div class="manage-row-main"><b>${esc(x.name)}</b><div class="manage-row-meta">Returned</div></div></div>`).join('')}`:'<div class="empty">No physical AV equipment attached.</div>'}</div>${section('power')}${section('furniture')}${section('paChillers')} ${e.notes?`<div class="card"><h3>Notes</h3><div class="portaloo-notes">${esc(e.notes)}</div></div>`:''}<div class="actions">${e.status==='Closed'?`<button class="secondary" onclick="reopenEventJob('${e.id}')">Reopen Job</button>`:''}</div>`)}
function removeEventAV(eventId,itemId){
 const e=(data.events||[]).find(v=>String(v.id)===String(eventId));
 const x=(data.items||[]).find(v=>String(v.id)===String(itemId));
 if(!e||!x)return;
 if(!confirm(`Remove ${x.name} from this job?`))return;
 const linkedJobId=e.avJobId||eventId;
 if(!Array.isArray(x.allocations))x.allocations=[];
 x.allocations=x.allocations.filter(a=>String(a.jobId)!==String(linkedJobId)&&String(a.jobId)!==String(eventId));
 if(x.jobId!=null&&(String(x.jobId)===String(linkedJobId)||String(x.jobId)===String(eventId))){x.jobId=null;x.job=null;x.progress=null;x.userId='';x.vanId='';}
 const remainingQty=x.allocations.reduce((n,a)=>n+(Number(a.qty)||0),0);
 x.availableQty=Math.max(0,(Number(x.totalQty)||1)-remainingQty);
 x.status=x.availableQty>0?'Available':'Out';
 if(!remainingQty){x.location='Warehouse';x.jobId=null;x.job=null;x.progress=null;x.userId='';x.vanId='';}
 logActivity({itemId:x.id,itemName:x.name,action:'Removed from event job',job:e.name,at:new Date().toISOString()});
 refreshEventOverallStatus(e);save();viewEventJob(eventId);renderEvents();renderEquipment();renderCreate();
 if(googleAccessToken)syncGoogleEvent(e).catch(err=>console.error('Event sync after AV removal failed',err));
}
function checkoutToEvent(eventId){
 const e=(data.events||[]).find(x=>String(x.id)===String(eventId));if(!e)return;
 const available=data.items.filter(x=>stockAvailable(x,e.date||'',e.avJobId||e.id,e.endDate||e.date||'')>0);
 if(!available.length)return alert('No available AV stock for this event date.');
 window.currentEventPickerId=e.id;
 openModal(`<div class="event-av-picker"><h2>Add AV equipment</h2><p><b>${esc(e.name)}</b></p><p class="muted">Tap tiles to select more than one item. Set the quantity required for each item.</p><input id="eventAvSearch" type="search" placeholder="Search equipment or category" oninput="filterEventAVPicker()"><div class="event-av-picker-actions"><label><input type="checkbox" id="eventAvSelectAll" onchange="toggleAllEventAV(this.checked)"> Select all visible</label><span id="eventAvSelectedCount">0 selected</span></div><div id="eventAvTiles">${eventAVTilesHTML(available,e)}</div><div class="actions"><button class="secondary" onclick="closeModal();viewEventJob('${e.id}')">Cancel</button><button onclick="assignEventAVSelected('${e.id}')">Add selected equipment</button></div></div>`);
}
function eventAVIcon(x){if(x.photo)return `<img src="${x.photo}" alt="" loading="lazy">`;const t=((x.name||'')+' '+(x.category||'')).toLowerCase();if(/speaker|sub|monitor|pa/.test(t))return '🔊';if(/mic|microphone/.test(t))return '🎤';if(/mixer|amp|audio|di box/.test(t))return '🎚️';if(/light|led/.test(t))return '💡';if(/cable|lead|wire/.test(t))return '🔌';if(/case|rack/.test(t))return '🧰';if(/projector|screen|video/.test(t))return '📽️';if(/power|distro|generator/.test(t))return '⚡';return '📦';}
function eventAVTilesHTML(items,e){if(!items.length)return '<div class="empty">No available equipment matches this search.</div>';const cats={};items.forEach(x=>{const c=String(x.category||'Uncategorised').trim()||'Uncategorised';(cats[c]||(cats[c]=[])).push(x)});return Object.keys(cats).sort().map(cat=>`<section class="event-av-category"><h3>${esc(cat)}</h3><div class="event-av-grid">${cats[cat].map(x=>{const avail=stockAvailable(x,e.date||'',e.avJobId||e.id,e.endDate||e.date||'');return `<div class="event-av-tile" role="checkbox" aria-checked="false" tabindex="0" data-id="${esc(x.id)}" onclick="toggleEventAVTile(event,this)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleEventAVTile(event,this)}"><input class="event-av-check" type="checkbox" value="${esc(x.id)}" aria-label="Select ${esc(x.name)}" onclick="event.stopPropagation()" onchange="syncEventAVTile(this)"><span class="event-av-icon">${eventAVIcon(x)}</span><b>${esc(x.name)}</b><small>${esc(x.asset||'')} · ${avail} available</small><label class="event-av-qty-label">Quantity <input class="event-av-qty" type="number" min="1" max="${avail}" value="1" onclick="event.stopPropagation()" onchange="syncEventAVQty(this)"></label></div>`}).join('')}</div></section>`).join('')}
function syncEventAVTile(input){const tile=input.closest('.event-av-tile');if(tile){tile.classList.toggle('selected',input.checked);tile.setAttribute('aria-checked',input.checked?'true':'false')}updateEventAVSelectedCount()}
function toggleEventAVTile(event,tile){if(event?.target?.closest?.('input'))return;const input=tile.querySelector('.event-av-check');if(!input)return;input.checked=!input.checked;syncEventAVTile(input)}
function syncEventAVQty(input){const tile=input.closest('.event-av-tile');if(!tile)return;const max=Number(input.max)||1;input.value=Math.max(1,Math.min(max,Math.floor(Number(input.value)||1)));if(!tile.querySelector('.event-av-check').checked){const c=tile.querySelector('.event-av-check');c.checked=true;syncEventAVTile(c)}}
function filterEventAVPicker(){const e=(data.events||[]).find(x=>String(x.id)===String(window.currentEventPickerId));if(!e)return;const q=(document.getElementById('eventAvSearch')?.value||'').toLowerCase();const items=data.items.filter(x=>stockAvailable(x,e.date||'',e.avJobId||e.id,e.endDate||e.date||'')>0&&(`${x.name||''} ${x.asset||''} ${x.category||''}`).toLowerCase().includes(q));document.getElementById('eventAvTiles').innerHTML=eventAVTilesHTML(items,e);const all=document.getElementById('eventAvSelectAll');if(all)all.checked=false;updateEventAVSelectedCount()}
function toggleAllEventAV(checked){document.querySelectorAll('.event-av-check').forEach(c=>{const tile=c.closest('.event-av-tile');if(tile&&tile.style.display!=='none'){c.checked=checked;syncEventAVTile(c)}});updateEventAVSelectedCount()}
function updateEventAVSelectedCount(){const el=document.getElementById('eventAvSelectedCount');if(el)el.textContent=document.querySelectorAll('.event-av-check:checked').length+' selected'}
function assignEventAVSelected(eventId){const e=(data.events||[]).find(x=>String(x.id)===String(eventId));if(!e)return;const j=(data.jobs||[]).find(x=>String(x.id)===String(e.avJobId));if(!j)return alert('The linked AV job could not be found.');const selected=[...document.querySelectorAll('.event-av-check:checked')];if(!selected.length)return alert('Select at least one item.');let added=0,skipped=0;for(const c of selected){const x=data.items.find(i=>String(i.id)===String(c.value));if(!x){skipped++;continue;}const tile=c.closest('.event-av-tile');const qty=Math.max(1,Math.floor(Number(tile?.querySelector('.event-av-qty')?.value)||1));const available=stockAvailable(x,e.date||'',e.avJobId||e.id,e.endDate||e.date||'');if(qty>available){skipped++;continue;}if(!Array.isArray(x.allocations))x.allocations=[];const old=x.allocations.find(a=>String(a.jobId)===String(j.id));if(old)old.qty=(Number(old.qty)||0)+qty;else x.allocations.push({jobId:j.id,qty,date:e.date||'',endDate:e.endDate||e.date||''});x.jobId=x.allocations.length===1?j.id:null;x.job=x.allocations.length===1?j.name:null;x.location=x.job||'Warehouse';x.status=stockAvailable(x)>0?'Available':'Out';x.availableQty=stockAvailable(x);e.equipmentHistory=e.equipmentHistory||[];if(!e.equipmentHistory.some(h=>String(h.id)===String(x.id)))e.equipmentHistory.push({id:x.id,name:x.name,asset:x.asset||'',category:x.category||''});logActivity({itemId:x.id,itemName:x.name,action:'Added to event job',job:e.name,quantity:qty,at:new Date().toISOString()});added++;}if(!added)return alert('Nothing was added. The selected quantities may no longer be available.');e.categoryStatuses=e.categoryStatuses||{};e.categoryStatuses.av=e.categoryStatuses.av||'Not Started';refreshEventOverallStatus(e);save();closeModal();viewEventJob(eventId);renderEvents();renderEquipment();if(skipped)alert(`${added} selection(s) added. ${skipped} could not be added because stock was unavailable.`);if(googleAccessToken)syncGoogleEvent(e).catch(err=>console.error(err));
}
function doCheckoutToEvent(eventId){assignEventAVSelected(eventId)}

function stockInventoryForSection(k){return k==='av'?data.items:k==='portaloo'?data.portalooEquipment:k==='furniture'?data.furnitureProps:k==='power'?data.powerEquipment:k==='paChillers'?data.paChillersEquipment:k==='handling'?data.handlingEquipment:data.marqueeEquipment}
function stockLabelForSection(k){return k==='av'?'AV equipment':k==='portaloo'?'Portaloo / toilet trailer':k==='furniture'?'furniture / prop':k==='power'?'power / distro':k==='paChillers'?'PA caravan / chiller':k==='handling'?'handling equipment':'marquee / structure'}
function inventoryItemForm(k,x=null,edit=false){const prefix=k==='power'?'pw':k==='marquee'?'mq':k==='paChillers'?'pc':k==='handling'?'he':'';return `<h2>${edit?'Edit':'Add'} ${eventSectionLabel(k).replace(/<[^>]+>/g,'')}</h2><label>Photo</label><input class="photo-input" id="${prefix}_photo" type="file" accept="image/*"><label>Name / item</label><input id="${prefix}_name" value="${esc(x?.name||'')}" placeholder="${k==='power'?'32A distro, cable ramp, generator lead':k==='handling'?'Pallet truck, sack truck, ladder':'40ft x 20ft frame tent, bay, pole set'}"><label>Asset ID / stock code</label><input id="${prefix}_asset" value="${esc(x?.asset||'')}" placeholder="${k==='power'?'PWR-001':k==='handling'?'HE-001':'MAR-001'}"><label>Category</label><input id="${prefix}_cat" value="${esc(x?.category|| (k==='power'?'Power & Distro':k==='handling'?'Handling Equipment':k==='paChillers'?'PA Caravans & Chillers':'Marquee'))}"><label>Serial / identifier</label><input id="${prefix}_serial" value="${esc(x?.serial||'')}"><label>Total stock quantity</label><input id="${prefix}_qty" type="number" min="${k==='marquee'?'0':'1'}" value="${x?.stockCountPending?0:(Number(x?.totalQty)||1)}"><label>Location</label><input id="${prefix}_loc" value="${esc(x?.location||'Warehouse')}"><button onclick="${edit?`saveSectionInventory('${k}','${x.id}')`:`addSectionInventory('${k}')`}">${edit?'Save changes':'Create item'}</button>`}
function newSectionInventory(k){openModal(inventoryItemForm(k,null,false))}
async function addSectionInventory(k){const p=k==='power'?'pw':k==='paChillers'?'pc':k==='handling'?'he':'mq',arr=stockInventoryForSection(k),name=v(p+'_name');if(!name)return alert('Enter a stock item name');const photo=await photoFromInput(p+'_photo');const qty=Math.max(1,Number(v(p+'_qty'))||1);arr.push({id:makeId(k+'eq'),name,asset:v(p+'_asset')||makeId(k==='power'?'PWR':k==='handling'?'HE':'MAR'),category:v(p+'_cat')|| (k==='power'?'Power & Distro':k==='paChillers'?'PA Caravans & Chillers':k==='handling'?'Handling Equipment':'Marquee'),serial:v(p+'_serial'),location:v(p+'_loc')||'Warehouse',photo,totalQty:qty,availableQty:qty,allocations:[],status:'Available',jobId:null});save();closeModal();renderCreate();renderEquipment()}
function editSectionInventory(k,id){const x=stockInventoryForSection(k).find(i=>i.id===id);if(x)openModal(inventoryItemForm(k,x,true))}
async function saveSectionInventory(k,id){const p=k==='power'?'pw':k==='paChillers'?'pc':k==='handling'?'he':'mq',x=stockInventoryForSection(k).find(i=>i.id===id);if(!x)return;const photo=await photoFromInput(p+'_photo');const used=stockUsed(x);x.name=v(p+'_name')||x.name;x.asset=v(p+'_asset')||x.asset;x.category=v(p+'_cat')||x.category;x.serial=v(p+'_serial');x.location=v(p+'_loc')||x.location;const requestedQty=Math.max(0,Math.floor(Number(v(p+'_qty'))||0));if(k==='marquee'&&requestedQty===0&&used===0){x.totalQty=0;x.stockCountPending=true;}else{x.totalQty=Math.max(used,requestedQty,1);x.stockCountPending=false;}if(photo)x.photo=photo;save();closeModal();renderCreate();renderEquipment()}
function deleteSectionInventory(k,id){const arr=stockInventoryForSection(k),x=arr.find(i=>i.id===id);if(!x)return;if(stockUsed(x)>0)return alert('Remove this stock from its jobs before deleting it.');if(!confirm(`Delete ${x.name}? This cannot be undone.`))return;const idx=arr.indexOf(x);arr.splice(idx,1);save();renderCreate();renderEquipment()}
function manageSectionInventoryRow(k,x){return `<div class="manage-row">${photoHtml(x.photo)}<div class="manage-row-main"><div class="manage-row-title">${k==='power'?'⚡':k==='paChillers'?'🚚':k==='handling'?'🛠️':'⛺'} ${esc(x.name)}</div><div class="manage-row-meta">${esc(x.category||'')} • ${stockAvailable(x)}/${Number(x.totalQty)||1} available</div></div><div class="manage-actions"><button class="secondary" onclick="editSectionInventory('${k}','${x.id}')">Edit</button><button class="danger" onclick="deleteSectionInventory('${k}','${x.id}')">Delete</button></div></div>`}

function buildStockTilesHTML(items,e,k){if(!items.length)return '<div class="empty">No available stock matches this search.</div>';return `<div class="event-av-grid">${items.map(x=>{const avail=stockAvailable(x,e.date||'',e.id,e.endDate||e.date||'');return `<div class="event-av-tile build-stock-tile" role="checkbox" aria-checked="false" tabindex="0" data-id="${esc(x.id)}" onclick="toggleBuildStockTile(event,this)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleBuildStockTile(event,this)}"><input class="build-stock-check" type="checkbox" value="${esc(x.id)}" aria-label="Select ${esc(x.name)}" onclick="event.stopPropagation()" onchange="syncBuildStockTile(this)"><span class="event-av-icon">${x.photo?`<img src="${x.photo}" alt="">`:k==='power'?'⚡':k==='furniture'?'🪑':k==='portaloo'?'🚻':k==='paChillers'?'🚚':k==='marquee'?'⛺':'📦'}</span><b>${esc(x.name)}</b><small>${esc(x.asset||'')} · ${avail} available</small><label class="event-av-qty-label">Quantity <input class="event-av-qty build-stock-qty" type="number" min="1" max="${avail}" value="1" onclick="event.stopPropagation()" onchange="syncBuildStockQty(this)"></label></div>`}).join('')}</div>`}
function toggleBuildStockTile(ev,tile){if(ev.target?.closest('input'))return;const c=tile.querySelector('.build-stock-check');if(!c)return;c.checked=!c.checked;syncBuildStockTile(c)}
function syncBuildStockTile(c){const tile=c.closest('.build-stock-tile');if(!tile)return;tile.classList.toggle('selected',c.checked);tile.setAttribute('aria-checked',String(c.checked));updateBuildStockCount()}
function syncBuildStockQty(input){const tile=input.closest('.build-stock-tile');if(!tile)return;const max=Math.max(1,Number(input.max)||1);input.value=Math.min(max,Math.max(1,Math.floor(Number(input.value)||1)));updateBuildStockCount()}
function updateBuildStockCount(){const checks=[...document.querySelectorAll('.build-stock-check:checked')];const el=document.getElementById('buildStockCount');if(el)el.textContent=`${checks.length} item type(s) selected`;}
function filterBuildStockPicker(){const state=window.currentBuildStockPicker;if(!state)return;const e=data.events.find(x=>String(x.id)===String(state.eventId));if(!e)return;const q=(document.getElementById('buildStockSearch')?.value||'').toLowerCase();const items=stockInventoryForSection(state.k).filter(x=>stockAvailable(x,e.date||'',e.id,e.endDate||e.date||'')>0&&(`${x.name||''} ${x.asset||''} ${x.category||''}`).toLowerCase().includes(q));const box=document.getElementById('buildStockTiles');if(box)box.innerHTML=buildStockTilesHTML(items,e,state.k);updateBuildStockCount()}
function addBuildLine(eventId,k){
 const e=data.events.find(x=>x.id===eventId);if(!e)return;
 if(['av','portaloo','furniture','power','paChillers','marquee'].includes(k)){
   const inv=stockInventoryForSection(k);const available=inv.filter(x=>stockAvailable(x,e.date||'',e.id,e.endDate||e.date||'')>0);
   if(!available.length)return alert(`No ${stockLabelForSection(k)} stock is available between ${e.date||'the start date'} and ${e.endDate||e.date||'the end date'}.`);
   window.currentBuildStockPicker={eventId,k};
   openModal(`<h2>Add ${eventSectionLabel(k)}</h2><p class="muted">Select one or more stock items. Availability is checked across ${esc(e.date||'the start date')} to ${esc(e.endDate||e.date||'the end date')} and excludes closed or deleted jobs.</p><input id="buildStockSearch" placeholder="Search stock, asset ID or category" oninput="filterBuildStockPicker()"><div id="buildStockCount" class="small" style="margin:8px 0">0 item type(s) selected</div><div id="buildStockTiles">${buildStockTilesHTML(available,e,k)}</div><label>Notes / specification (optional)</label><input id="build_stock_notes"><div class="event-av-picker-actions"><button class="secondary" onclick="closeModal()">Cancel</button><button onclick="assignBuildStockSelected('${eventId}','${k}')">＋ Add selected stock</button></div>`);
   return;
 }
 openModal(`<h2>Add ${eventSectionLabel(k)}</h2><label>Item / description</label><input id="bl_name" placeholder="40ft x 20ft frame tent"><label>Quantity</label><input id="bl_qty" type="number" min="1" value="1"><label>Notes / specification</label><input id="bl_notes"><button onclick="saveBuildLine('${eventId}','${k}',-1)">＋ Add to build sheet</button>`);
}
function assignBuildStockSelected(eventId,k){const e=data.events.find(x=>String(x.id)===String(eventId));if(!e)return;const selected=[...document.querySelectorAll('.build-stock-check:checked')];if(!selected.length)return alert('Select at least one stock item.');let added=0,skipped=0;for(const c of selected){const x=stockInventoryForSection(k).find(i=>String(i.id)===String(c.value));if(!x){skipped++;continue;}const tile=c.closest('.build-stock-tile');const qty=Math.max(1,Math.floor(Number(tile?.querySelector('.build-stock-qty')?.value)||1));const avail=stockAvailable(x,e.date||'',e.id,e.endDate||e.date||'');if(qty>avail||!allocateStock(x,e.id,qty,e.date||'',e.endDate||e.date||'')){skipped++;continue;}e.sections[k]=e.sections[k]||[];e.sections[k].push({name:x.name,qty,notes:v('build_stock_notes'),inventoryType:k,inventoryId:x.id,asset:x.asset||''});e.categoryStatuses=e.categoryStatuses||{};e.categoryStatuses[k]=e.categoryStatuses[k]||'Not Started';added++;}if(!added)return alert('Nothing was added. The selected stock may no longer be available.');refreshEventOverallStatus(e);save();closeModal();viewEventJob(eventId);renderEvents();renderCreate();renderEquipment();if(skipped)alert(`${added} stock item type(s) added. ${skipped} could not be added because availability changed.`);if(googleAccessToken)syncGoogleEvent(e).catch(err=>console.error(err));}
function updateBuildQtyMax(input,selectId,eventId){
 const id=document.getElementById(selectId)?.value;
 const e=(data.events||[]).find(z=>z.id===eventId);
 const all=[...data.items,...data.portalooEquipment,...data.furnitureProps,...data.powerEquipment,...(data.paChillersEquipment||[]),...data.marqueeEquipment];
 const inv=all.find(i=>i.id===id);
 if(inv){const max=stockAvailable(inv,e?.date||'',eventId,e?.endDate||e?.date||'');input.max=max;if(Number(input.value)>max)input.value=max;if(max<1)input.value=0;}
}
function saveBuildInventory(eventId,k){
 const e=data.events.find(x=>x.id===eventId);if(!e)return;
 const inv=stockInventoryForSection(k);const x=inv.find(i=>i.id===v('bl_inventory'));
 const qty=Math.max(1,Math.floor(Number(v('bl_qty'))||1));
 const available=x?stockAvailable(x,e.date||'',e.id,e.endDate||e.date||''):0;
 if(!x||available<qty)return alert(`Only ${available} unit(s) of this item are available on ${e.date||'the event date'}. Check other bookings before adding it.`);
 if(!allocateStock(x,e.id,qty,e.date||'',e.endDate||e.date||''))return alert(`This would double-book stock on ${e.date||'the event date'}.`);
 e.sections[k].push({name:x.name,qty,notes:v('bl_notes'),inventoryType:k,inventoryId:x.id,asset:x.asset||''});
 e.categoryStatuses=e.categoryStatuses||{};e.categoryStatuses[k]=e.categoryStatuses[k]||'Not Started';
 refreshEventOverallStatus(e);save();closeModal();viewEventJob(eventId);renderCreate();renderEquipment();if(googleAccessToken)syncGoogleEvent(e)
}
function editBuildLine(eventId,k,i){const x=data.events.find(e=>e.id===eventId)?.sections?.[k]?.[i];if(!x)return;openModal(`<h2>Edit ${eventSectionLabel(k)}</h2><label>Item / description</label><input id="bl_name" value="${esc(x.name)}" ${x.inventoryId?'disabled':''}><label>Quantity</label><input id="bl_qty" type="number" min="1" value="${Number(x.qty)||1}"><label>Notes / specification</label><input id="bl_notes" value="${esc(x.notes||'')}"><button onclick="saveBuildLine('${eventId}','${k}',${i})">Save changes</button>`)}
function saveBuildLine(eventId,k,i){
 const e=data.events.find(x=>x.id===eventId);if(!e)return;const old=e.sections[k]?.[i];
 if(old?.inventoryId){
   const inv=inventoryForEventLine(old);const oldQty=Number(old.qty)||1;const newQty=Math.max(1,Math.floor(Number(v('bl_qty'))||1));
   if(inv){
     if(newQty>oldQty){const add=newQty-oldQty;const avail=stockAvailable(inv,e.date||'',e.id,e.endDate||e.date||'');if(avail<add)return alert(`Only ${avail} additional unit(s) are available on ${e.date||'the event date'}.`);if(!allocateStock(inv,e.id,add,e.date||'',e.endDate||e.date||''))return alert('This change would double-book stock on this date.');}
     if(newQty<oldQty)releaseStock(inv,e.id,oldQty-newQty);
   }
   old.qty=newQty;old.notes=v('bl_notes');
 }else{
   const name=v('bl_name');if(!name)return alert('Enter an item or description');e.sections[k][i]={...(old||{}),name,qty:Math.max(1,Number(v('bl_qty'))||1),notes:v('bl_notes')};
 }
 e.categoryStatuses=e.categoryStatuses||{};e.categoryStatuses[k]=e.categoryStatuses[k]||'Not Started';refreshEventOverallStatus(e);save();closeModal();viewEventJob(eventId);renderCreate();renderEquipment();if(typeof syncEventIfAvailable==='function'&&googleAccessToken)syncEventIfAvailable(e)
}
function deleteBuildLine(eventId,k,i){const e=data.events.find(x=>x.id===eventId);if(!e)return;if(!confirm('Remove this build-sheet item from the job?'))return;const line=e.sections[k][i];if(line?.inventoryId){const inv=inventoryForEventLine(line);if(inv)releaseStock(inv,e.id,line.allocatedQty!=null?Number(line.allocatedQty):(Number(line.qty)||1));}e.sections[k].splice(i,1);if(!e.sections[k].length){e.categoryStatuses=e.categoryStatuses||{};delete e.categoryStatuses[k];}refreshEventOverallStatus(e);save();viewEventJob(eventId);renderCreate();renderEquipment();if(typeof syncEventIfAvailable==='function'&&googleAccessToken)syncEventIfAvailable(e)}
function editEventJob(id){const e=data.events.find(x=>x.id===id);if(!e)return;openModal(`<h2>Edit Event Job</h2><label>Event / job name</label><input id="ee_name" value="${esc(e.name)}"><label>Event date</label><input lang="en-GB" id="ee_date" type="date" value="${esc(e.date||'')}"><label>Onsite date</label><input lang="en-GB" id="ee_onsite_date" type="date" value="${esc(e.onsiteDate||'')}"><label>End date</label><input lang="en-GB" id="ee_end_date" type="date" value="${esc(e.endDate||e.date||'')}"><h3>Customer</h3>${customerBookingHTMLBV170('event-edit')}${bookingLocationHTMLBV177('event-edit')}<label>Job photo</label><input class="photo-input" id="ee_photo" type="file" accept="image/*"><label>General notes</label><textarea id="ee_notes" rows="4" style="width:100%;padding:11px;border:1px solid #d1d5db;border-radius:9px;font:inherit">${esc(e.notes||'')}</textarea><h3>Crew</h3><label class="multi-row"><input type="checkbox" style="width:22px;height:22px;margin:0" onchange="toggleAllCrew('edit-event-user',this.checked)"><span><b>Assign all crew</b></span></label><div class="multi-list">${crewUsers().map(u=>`<label class="multi-row"><input class="edit-event-user" type="checkbox" value="${u.id}" ${(e.userIds||[]).includes(u.id)?'checked':''}><span>${esc(u.name)}</span></label>`).join('')}</div><h3>Vehicles</h3><div class="multi-list">${data.vans.map(vn=>`<label class="multi-row"><input class="edit-event-van" type="checkbox" value="${vn.id}" ${(e.vanIds||[]).includes(vn.id)?'checked':''}><span>${esc(vn.name)}</span></label>`).join('')}</div><button onclick="saveEventEdit('${id}')">Save changes</button><div style="height:18px"></div>${canDeleteJobs()?`<button class="danger" style="width:100%" onclick="deleteEventJob('${id}')">Delete job</button>`:''}`);setTimeout(()=>window.hydrateBookingCustomerBV177('event-edit',e),0); }
async function saveEventEdit(id){const e=data.events.find(x=>x.id===id);if(!e)return;const name=v('ee_name');if(!name)return alert('Enter a job name');if(v('ee_end_date')&&v('ee_date')&&v('ee_end_date')<v('ee_date'))return alert('The end date must be on or after the start date.');const photo=await photoFromInput('ee_photo');e.name=name;e.date=v('ee_date');e.onsiteDate=v('ee_onsite_date');e.endDate=v('ee_end_date')||e.date;e.notes=v('ee_notes');let customerLink;try{customerLink=prepareBookingCustomerBV175('event-edit')}catch(err){return alert(err.message)}const customerLocation=prepareBookingLocationBV177('event-edit',customerLink);e.customerLocation=customerLocation;e.what3words=customerLocation.what3words||'';e.customer={name:customerLink.name,company:customerLink.type==='organisation'?customerLink.organisationName:'',phone:customerLink.phone,email:customerLink.email};e.customerId=customerLink.customerId;e.contactId=customerLink.contactId;e.userIds=[...document.querySelectorAll('.edit-event-user:checked')].map(x=>x.value);e.vanIds=[...document.querySelectorAll('.edit-event-van:checked')].map(x=>x.value);if(photo)e.photo=photo;const j=data.jobs.find(x=>x.id===e.avJobId);if(j){j.name=e.name;j.date=e.date;j.onsiteDate=e.onsiteDate;j.endDate=e.endDate;j.what3words=e.what3words;j.userIds=e.userIds;j.vanIds=e.vanIds;j.photo=e.photo;}save();closeModal();viewEventJob(id);renderEvents();if(googleAccessToken)syncGoogleEvent(e);}
function setEventProgress(id,step){const e=data.events.find(x=>x.id===id);if(!e)return;const k=eventCategoryKeys(e)[0];if(k)return setEventCategoryStatus(id,k,step);}

function completeEventJob(id){const e=data.events.find(x=>x.id===id);if(!e)return;if(!confirm(`Close ${e.name}? All attached equipment and stock will be returned to stock. The equipment names will remain on the job sheet for the job history.`))return;returnEventJobToStock(e);save();viewEventJob(id);renderEvents();renderEquipment();renderCreate();if(googleAccessToken)syncGoogleEvent(e);}
function reopenEventJob(id){const e=data.events.find(x=>x.id===id);if(!e)return;const invLines=Object.values(e.sections||{}).flat().filter(x=>x.inventoryId);for(const line of invLines){const inv=inventoryForEventLine(line);if(!inv)continue;const q=Number(line.qty)||1;if(stockAvailable(inv,e.date||'',e.id,e.endDate||e.date||'')<q)return alert(`Not enough ${inv.name} stock is available on ${e.date||'this event date'} to reopen this event.`);}const history=e.equipmentHistory||[];for(const h of history){const item=data.items.find(x=>x.id===h.id);if(!item)continue;if(item.jobId&&item.jobId!==e.avJobId)return alert(`${item.name} is currently assigned to another job and cannot be reopened.`);}for(const line of invLines){const inv=inventoryForEventLine(line);if(inv)allocateStock(inv,e.id,Number(line.qty)||1,e.date||'',e.endDate||e.date||'');}for(const h of history){const item=data.items.find(x=>x.id===h.id);if(!item)continue;item.status='Out';item.jobId=e.avJobId;item.job=e.name;item.progress='Picked';item.location='On Job';}e.categoryStatuses=e.categoryStatuses||{};Object.keys(e.categoryStatuses).forEach(k=>e.categoryStatuses[k]='Not Started');e.status='Booked';e.progress='Booked';e.completedAt=null;const j=data.jobs.find(x=>x.id===e.avJobId);if(j){j.status='Open';j.progress='Booked';j.completedAt=null;}save();viewEventJob(id);renderEvents();renderCreate();renderEquipment();if(googleAccessToken)syncGoogleEvent(e);}
function deleteEventJob(id){
 if(!requireJobDelete())return;
 const e=(data.events||[]).find(x=>String(x.id)===String(id));if(!e)return;
 const attached=data.items.filter(x=>String(x.jobId)===String(e.avJobId)||String(x.jobId)===String(e.id)||(x.allocations||[]).some(a=>String(a.jobId)===String(e.avJobId)||String(a.jobId)===String(e.id)));
 openModal(`<h2>Delete event job?</h2><p>Delete <b>${esc(e.name)}</b>?</p><p class="muted">${attached.length} AV stock record(s) will be detached and returned to available stock. Other dated allocations will be preserved. Build-sheet stock allocations for this event will also be released.</p><div class="actions"><button class="secondary" onclick="closeModal()">Cancel</button><button class="danger" onclick="confirmDeleteEventJob('${String(e.id).replace(/'/g,'&#39;')}')">Yes, delete job</button></div>`);
}
function confirmDeleteEventJob(id){
 if(!requireJobDelete())return;
 const e=(data.events||[]).find(x=>String(x.id)===String(id));if(!e)return;
 const linked=String(e.avJobId||e.id);
 (data.items||[]).forEach(x=>{
  if(!Array.isArray(x.allocations))x.allocations=[];
  const wasLinked=String(x.jobId)===linked||String(x.jobId)===String(e.id)||x.allocations.some(a=>String(a.jobId)===linked||String(a.jobId)===String(e.id));
  if(!wasLinked)return;
  x.allocations=x.allocations.filter(a=>String(a.jobId)!==linked&&String(a.jobId)!==String(e.id));
  if(String(x.jobId)===linked||String(x.jobId)===String(e.id)){x.jobId=null;x.job=null;x.progress=null;x.userId='';x.vanId='';}
  const used=x.allocations.reduce((n,a)=>n+(Number(a.qty)||0),0);x.availableQty=Math.max(0,(Number(x.totalQty)||1)-used);x.status=x.availableQty>0?'Available':'Out';
  if(!used){x.location='Warehouse';x.jobId=null;x.job=null;x.progress=null;x.userId='';x.vanId='';}
  else {const a=x.allocations.length===1?x.allocations[0]:null;const other=(data.jobs||[]).find(j=>a&&String(j.id)===String(a.jobId));x.jobId=other?other.id:null;x.job=other?other.name:null;x.location=x.job||'Warehouse';}
 });
 Object.entries(e.sections||{}).forEach(([k,lines])=>(lines||[]).forEach(line=>{const inv=inventoryForEventLine(line);if(inv)releaseStock(inv,e.id,Number(line.qty)||1);}));
 const j=(data.jobs||[]).find(x=>String(x.id)===String(e.avJobId));if(j)data.jobs=data.jobs.filter(x=>String(x.id)!==String(j.id));
 data.events=data.events.filter(x=>String(x.id)!==String(e.id));
 logActivity({itemName:e.name,action:'Event job deleted',job:e.name,at:new Date().toISOString()});
 save();closeModal();showPage('events');renderEquipment();renderCreate();
 if(googleAccessToken)deleteGoogleEvent(e).catch(err=>console.error(err));
}

function marqueeCrewText(j){const a=(j.userIds||[]).map(userName).filter(x=>x!=='Unassigned');return a.length?a.join(', '):'Unassigned';}
function marqueeVanText(j){const a=(j.vanIds||[]).map(vanName).filter(x=>x!=='Unassigned');return a.length?a.join(', '):'Unassigned';}
function marqueeProgressBar(j){const steps=['Picked','Loaded','Delivered','Setup','On Job','Returned'];const n=Math.max(0,steps.indexOf(j.progress||'Picked'));return '<div class="progress job-stage-progress">'+steps.map((s,i)=>`<span class="step ${i===n?'active':i<n?'done':''}" onclick="setMarqueeProgress('${j.id}','${s}')">${s}</span>`).join('')+'</div>';}
function renderMarquee(){const el=document.getElementById('marquee');if(!el)return;const jobs=data.marqueeJobs||[];const head=`<div class="card"><div class="section-head"><h2>Marquee Jobs</h2><button onclick="newMarqueeJob()">＋ Create job</button></div><div class="muted">Plan marquee builds, assign crew and vans, track progress and keep site locations with What3words.</div></div>`;if(!jobs.length){el.innerHTML=head+'<div class="card empty">No Marquee jobs yet.<br>Tap <b>Create job</b> to get started.</div>';return;}const active=jobs.filter(j=>j.status!=='Complete').slice().reverse(),completed=jobs.filter(j=>j.status==='Complete').slice().reverse();const card=j=>`<div class="job-summary ${j.status==='Complete'?'job-complete':''}"><div class="row"><div style="flex:1"><div class="job-summary-title">${esc(j.name)}</div><div class="job-summary-sub">${esc(j.date||'')} to ${esc(j.endDate||j.date||'')} • ${esc(j.status)}${j.size?' • '+esc(j.size):''}</div></div><span class="badge ${j.status==='Complete'?'complete':''}">${esc(j.status)}</span></div><div class="job-assignment"><div><span class="small">CREW</span><br><b>👤 ${esc(marqueeCrewText(j))}</b></div><div><span class="small">VEHICLES</span><br><b>🚐 ${esc(marqueeVanText(j))}</b></div></div><div class="muted">📍 ${esc(j.what3words||'No What3words location')}</div><div class="actions"><button onclick="viewMarqueeJob('${j.id}')">Open Job</button>${j.status==='Complete'?`<button class="secondary" onclick="reopenMarqueeJob('${j.id}')">Reopen Job</button>`:`<button class="green" onclick="completeMarqueeJob('${j.id}')">Complete Job</button>`}${canDeleteJobs()?`<button class="danger" onclick="deleteMarqueeJob('${j.id}')">Delete Job</button>`:''}</div></div>`;let html=head;if(active.length)html+=active.map(card).join('');if(completed.length)html+=`<div class="completed-heading"><h2>Completed Marquee Jobs</h2><div class="muted">Completed jobs are kept here for reference and can be reopened.</div></div>`+completed.map(card).join('');el.innerHTML=html;}
function newMarqueeJob(){openModal(`<h2>New Marquee job</h2><label>Job / event name</label><input id="m_name" placeholder="Summer Festival"><label>What3words location</label><input id="m_w3w" placeholder="///filled.count.soap"><button class="maps-btn" type="button" onclick="openWhat3WordsFor('m_w3w')">📍 Open in What3words</button><label>Date</label><input lang="en-GB" id="m_date" type="date" value="${new Date().toISOString().slice(0,10)}"><label>Marquee / structure</label><input id="m_size" placeholder="40ft x 20ft frame tent"><label>Job photo</label><input class="photo-input" id="m_photo" type="file" accept="image/*"><h3>Crew members</h3><label class="multi-row"><input type="checkbox" style="width:22px;height:22px;margin:0" onchange="toggleAllCrew('new-marquee-user',this.checked)"><span><b>Assign all crew</b></span></label><div class="multi-list">${crewUsers().length?crewUsers().map(u=>`<label class="multi-row"><input class="new-marquee-user" type="checkbox" value="${u.id}"><span>${esc(u.name)}</span></label>`).join(''):'<div class="muted">No crew members added yet.</div>'}</div><h3>Vans</h3><div class="multi-list">${data.vans.length?data.vans.map(vn=>`<label class="multi-row"><input class="new-marquee-van" type="checkbox" value="${vn.id}"><span>${esc(vn.name)}</span></label>`).join(''):'<div class="muted">No vans added yet.</div>'}</div><label>General notes</label><textarea id="m_notes" rows="4" style="width:100%;padding:11px;border:1px solid #d1d5db;border-radius:9px;font:inherit"></textarea><button onclick="addMarqueeJob()">Create Marquee job</button>`);}
async function addMarqueeJob(){const name=v('m_name');if(!name)return alert('Enter a job / event name');const photo=await photoFromInput('m_photo');const j={id:makeId('marquee'),name,date:v('m_date'),what3words:v('m_w3w'),size:v('m_size'),notes:v('m_notes'),photo,status:'Open',progress:'Picked',userIds:[...document.querySelectorAll('.new-marquee-user:checked')].map(x=>x.value),vanIds:[...document.querySelectorAll('.new-marquee-van:checked')].map(x=>x.value)};data.marqueeJobs.push(j);save();closeModal();showPage('marquee');if(googleAccessToken)syncGoogleJob(j,'marquee').catch(e=>console.error(e));}
function viewMarqueeJob(id){const j=data.marqueeJobs.find(x=>x.id===id);if(!j)return;const steps=['Picked','Loaded','Delivered','Setup','On Job','Returned'];const n=Math.max(0,steps.indexOf(j.progress||'Picked'));const pct=Math.round((n/(steps.length-1))*100);openModal(`<h2>${esc(j.name)}</h2>${photoHtml(j.photo,'photo-hero')}<p class="muted">${esc(j.date||'')} to ${esc(j.endDate||j.date||'')} • ${esc(j.status)}</p><div class="job-summary"><div class="row"><b>Job progress</b><span class="badge">${esc(j.progress||'Picked')}</span></div><div class="job-assignment"><div><span class="small">CREW</span><br><b>👤 ${esc(marqueeCrewText(j))}</b></div><div><span class="small">VEHICLES</span><br><b>🚐 ${esc(marqueeVanText(j))}</b></div></div><div class="job-progress-track"><div class="job-progress-fill" style="width:${pct}%"></div></div>${marqueeProgressBar(j)}<div class="muted" style="margin-top:8px">📍 ${esc(j.what3words||'No What3words location')}</div>${j.what3words?`<button class="maps-btn" style="width:100%;margin-top:6px" onclick="openWhat3WordsForValue('${esc(j.what3words)}')">📍 Open in What3words</button>`:''}<button class="secondary" style="width:100%;margin-top:8px" onclick="editMarqueeJob('${j.id}')">✏️ Edit job details</button></div>${j.notes?`<h3>Notes</h3><div class="portaloo-notes">${esc(j.notes)}</div>`:''}${j.status==='Open'?`<button class="green" style="width:100%;font-size:15px;padding:13px;margin-top:8px" onclick="completeMarqueeJob('${j.id}')">Complete job</button>`:`<button class="secondary" style="width:100%;font-size:15px;padding:13px;margin-top:8px" onclick="reopenMarqueeJob('${j.id}')">Reopen job</button>`}${canDeleteJobs()?`<button class="danger" style="width:100%;font-size:15px;padding:13px;margin-top:8px" onclick="deleteMarqueeJob('${j.id}')">Delete job</button>`:''}`);}
function setMarqueeProgress(id,step){const j=data.marqueeJobs.find(x=>x.id===id);if(!j)return;j.progress=step;save();viewMarqueeJob(id);renderMarquee();if(googleAccessToken)syncGoogleJob(j,'marquee').catch(e=>console.error(e));}
function editMarqueeJob(id){const j=data.marqueeJobs.find(x=>x.id===id);if(!j)return;openModal(`<h2>Edit Marquee job</h2><label>Job / event name</label><input id="em_name" value="${esc(j.name)}"><label>Date</label><input lang="en-GB" id="em_date" type="date" value="${esc(j.date||'')}"><label>What3words location</label><input id="em_w3w" value="${esc(j.what3words||'')}" placeholder="///filled.count.soap"><button class="maps-btn" onclick="openWhat3WordsFor('em_w3w')">📍 Open in What3words</button><label>Marquee / structure</label><input id="em_size" value="${esc(j.size||'')}"><label>Job photo</label><input class="photo-input" id="em_photo" type="file" accept="image/*"><label>General notes</label><textarea id="em_notes" rows="4" style="width:100%;padding:11px;border:1px solid #d1d5db;border-radius:9px;font:inherit">${esc(j.notes||'')}</textarea><button onclick="saveMarqueeEdit('${id}')">Save changes</button>`);}
async function saveMarqueeEdit(id){const j=data.marqueeJobs.find(x=>x.id===id);if(!j)return;const name=v('em_name');if(!name)return alert('Enter a job name');const photo=await photoFromInput('em_photo');j.name=name;j.date=v('em_date');j.what3words=v('em_w3w');j.size=v('em_size');j.notes=v('em_notes');if(photo)j.photo=photo;save();closeModal();viewMarqueeJob(id);renderMarquee();if(googleAccessToken)syncGoogleJob(j,'marquee').catch(e=>console.error(e));}
function completeMarqueeJob(id){const j=data.marqueeJobs.find(x=>x.id===id);if(!j)return;if(!confirm(`Complete ${j.name}?`))return;j.status='Complete';j.progress='Returned';j.completedAt=new Date().toISOString();save();viewMarqueeJob(id);renderMarquee();if(googleAccessToken)syncGoogleJob(j,'marquee').catch(e=>console.error(e));}
function reopenMarqueeJob(id){const j=data.marqueeJobs.find(x=>x.id===id);if(!j)return;j.status='Open';j.progress='Picked';save();viewMarqueeJob(id);renderMarquee();if(googleAccessToken)syncGoogleJob(j,'marquee').catch(e=>console.error(e));}
function deleteMarqueeJob(id){if(!requireJobDelete())return;const j=data.marqueeJobs.find(x=>x.id===id);if(!j)return;openModal(`<h2>Delete Marquee job?</h2><p>Are you sure you want to delete <b>${esc(j.name)}</b>?</p><div class="actions"><button class="secondary" onclick="closeModal()">Cancel</button><button class="danger" onclick="confirmDeleteMarqueeJob('${id}')">Yes, delete job</button></div>`);}
function confirmDeleteMarqueeJob(id){const j=data.marqueeJobs.find(x=>x.id===id);if(!j)return;data.marqueeJobs=data.marqueeJobs.filter(x=>x.id!==id);save();closeModal();showPage('marquee');if(googleAccessToken)deleteGoogleJob(j).catch(e=>console.error(e));}


function portalooCrewText(j){
 const a=(j.userIds||[]).map(userName).filter(x=>x!=='Unassigned');
 return a.length?a.join(', '):'Unassigned';
}
function portalooUnitTotal(j){if(j.stockAllocations&&Object.keys(j.stockAllocations).length)return Object.values(j.stockAllocations).reduce((n,q)=>n+(Number(q)||0),0);return (Number(j.unit1)||0)+(Number(j.unit2)||0)+(Number(j.unit3)||0)}
function portalooStatusBadge(status){const cls=String(status||'').toLowerCase().replace(/\s+/g,'-');return `<span class="badge portaloo-status-${cls}">${esc(status)}</span>`}
function portalooDateText(j){
 if(j.rolling)return `${esc(backstageDateUK(j.startDate)||'')} • Rolling`; 
 if(j.endDate)return `${esc(backstageDateUK(j.startDate)||'')} → ${esc(backstageDateUK(j.endDate))}`;
 return `${esc(backstageDateUK(j.startDate)||'')} • Ongoing`;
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
 const el=document.getElementById('portaloo'); if(!el)return;ensureBackstageReferences();
 portalooAutoCollectDueJobs();
 const jobs=backstageVisiblePortalooJobs();
 const active=jobs.filter(j=>j.status!=='Closed').length;
 const units=jobs.filter(j=>j.status!=='Closed').reduce((n,j)=>n+portalooUnitTotal(j),0);
 const head=`<div class="card"><div class="section-head"><h2>Portaloo Jobs</h2><div class="actions" style="margin-top:0">${can('portaloo.manage')?'<button onclick="newPortalooJob()">＋ Create job</button>':''}</div></div><div class="muted">Manage toilet hire, servicing, customers and site details. Long-term hires stay separate from Event Jobs.</div></div>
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
 if(!j||['Closed','Collected','Complete'].includes(String(j.status||''))||!j.serviceStartedAt)return '';
 if(j.nextServiceDate)return j.nextServiceDate;
 const services=arr(j.services).filter(s=>s&&s.date&&String(s.date)>=String(j.serviceStartedAt).slice(0,10)).slice().sort((a,b)=>String(b.date).localeCompare(String(a.date)));
 const base=services[0]?.date||String(j.serviceStartedAt).slice(0,10);if(!base)return '';
 const d=new Date(base+'T00:00:00');d.setDate(d.getDate()+7);return d.toISOString().slice(0,10);
}
function portalooServiceDueText(j){
 const due=portalooServiceDueDate(j); if(!due)return ['Closed','Collected','Complete'].includes(String(j.status||''))?'Servicing ended':'Servicing starts after delivery';
 const d=new Date(due+'T00:00:00'); const today=new Date(); today.setHours(0,0,0,0);
 const diff=Math.round((d-today)/86400000);
 if(diff<0)return `⚠️ Service overdue by ${Math.abs(diff)} day${Math.abs(diff)===1?'':'s'}`;
 if(diff===0)return '🔧 Service due today'; if(diff===1)return '🔧 Service due tomorrow';
 return `🔧 Next service ${d.toLocaleDateString('en-GB')}`;
}
function portalooServiceDueClass(j){const due=portalooServiceDueDate(j);if(!due)return '';const d=new Date(due+'T00:00:00');const today=new Date();today.setHours(0,0,0,0);return d<today?' service-overdue':d.getTime()===today.getTime()?' service-today':'';}
function portalooCard(j){
 const stockRows=Object.entries(j.stockAllocations||{}).map(([stockId,q])=>({item:data.portalooEquipment.find(i=>i.id===stockId),qty:Number(q)||0})).filter(x=>x.qty>0);
 const units=stockRows.length?stockRows.map(({item,qty})=>{
   const image=item?.photo?photoHtml(item.photo,'portaloo-unit-photo'):`<div class="portaloo-unit-photo-fallback">${bsPortalooLineIcon()}</div>`;
   return `<div class="portaloo-unit" style="min-width:0">${image}<b>${qty}</b><span>${esc(item?.name||'Portaloo stock')}</span></div>`;
 }).join(''):`<div class="portaloo-unit" style="grid-column:1/-1"><div class="portaloo-unit-photo-fallback">${bsPortalooLineIcon()}</div><b>${portalooUnitTotal(j)}</b><span>No stock detail recorded</span></div>`;
 const customerName=j.customer?.company||j.customer?.name||'No customer';
 const contact=j.customer?.company&&j.customer?.name?`<span class="small muted" style="display:block">${esc(j.customer.name)}</span>`:'';
 const vehicles=(j.vehicleIds||[]).map(id=>vehicleSafetyBlocked(id)?'⚠ '+vanName(id)+' (OUT OF SERVICE)':vanName(id)).join(', ')||'No vehicles assigned';
 const crew=portalooCrewText(j)||'Unassigned';
 const location=j.what3words||j.location||'No location';
 const dateStart=backstageDateUK(j.startDate)||'Not set';
 const dateEnd=j.rolling?'Rolling':(backstageDateUK(j.endDate)||'Ongoing');
 const nav=j.what3words||j.location
   ?`<button class="maps-btn" type="button" onclick="openWhat3WordsAppForValue('${esc(j.what3words||j.location)}')">📍 Navigate</button>`
   :`<button class="secondary" type="button" disabled>📍 No location</button>`;
 const closeAction=j.status==='Closed'
   ?`<button class="secondary" type="button" onclick="reopenPortalooJob('${j.id}')">↻ Reopen hire</button>`
   :`<button class="danger" type="button" onclick="closePortalooJob('${j.id}')">✓ Close hire</button>`;
 return `<div class="portaloo-card portaloo-redesign-card ${j.status==='Closed'?'job-complete':''}" style="padding:14px;display:flex;flex-direction:column;gap:10px">
  <div class="portaloo-card-heading" style="display:flex;align-items:center;justify-content:space-between;gap:10px">
   <div style="min-width:0;flex:1"><div class="portaloo-title">${esc(j.name)}</div><div class="portaloo-sub">Portaloo Hire · ${portalooUnitTotal(j)} unit${portalooUnitTotal(j)===1?'':'s'}</div></div>
   ${portalooStatusBadge(j.status)}
  </div>
  <div class="portaloo-units portaloo-redesign-units">${units}</div>
  <div class="portaloo-date-panel" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;padding:10px 6px;border:1px solid #287b59;border-radius:13px;background:linear-gradient(110deg,#10291e,#153b2a)">
   <div style="padding:2px 6px;min-width:0"><div class="small" style="font-weight:800;color:#9be0bf">▦ HIRE START</div><b style="display:block;font-size:clamp(14px,3.8vw,19px);line-height:1.3;margin-top:5px">${esc(dateStart)}</b></div>
   <div style="padding:2px 6px;min-width:0;border-left:1px solid #496c5a"><div class="small" style="font-weight:800;color:#9be0bf">⚑ HIRE END</div><b style="display:block;font-size:clamp(14px,3.8vw,19px);line-height:1.3;margin-top:5px">${esc(dateEnd)}</b></div>
  </div>
  <div class="portaloo-info-rows" style="display:flex;flex-direction:column">
   <div style="display:grid;grid-template-columns:26px minmax(70px,.55fr) minmax(0,1.45fr);gap:8px;align-items:center;padding:8px 2px;border-bottom:1px solid #294638"><span>♙</span><span class="small muted">Customer</span><b style="overflow-wrap:anywhere">${esc(customerName)}${contact}</b></div>
   <div style="display:grid;grid-template-columns:26px minmax(70px,.55fr) minmax(0,1.45fr);gap:8px;align-items:center;padding:8px 2px;border-bottom:1px solid #294638"><span>🚐</span><span class="small muted">Vehicle</span><b style="overflow-wrap:anywhere">${esc(vehicles)}</b></div>
   <div style="display:grid;grid-template-columns:26px minmax(70px,.55fr) minmax(0,1.45fr);gap:8px;align-items:center;padding:8px 2px;border-bottom:1px solid #294638"><span>📍</span><span class="small muted">Location</span><div style="display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0"><b style="overflow-wrap:anywhere;font-size:.92em">${esc(location)}</b>${j.what3words||j.location?`<button class="secondary" type="button" style="padding:7px 9px;flex:0 0 auto" onclick="openWhat3WordsAppForValue('${esc(j.what3words||j.location)}')">↗ <span class="small">What3words</span></button>`:''}</div></div>
   <div style="display:grid;grid-template-columns:26px minmax(70px,.55fr) minmax(0,1.45fr);gap:8px;align-items:center;padding:8px 2px"><span>♧</span><span class="small muted">Crew</span><b style="overflow-wrap:anywhere">${esc(crew)}</b></div>
  </div>
  <div class="portaloo-service-due${portalooServiceDueClass(j)}" style="margin:0;padding:12px;border-radius:13px;font-weight:700">${esc(portalooServiceDueText(j))}</div>
  ${portalooStatusHtml(j)}
  <div class="portaloo-card-actions" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:3px">
   ${nav}
   <button class="green" type="button" onclick="viewPortalooJob('${j.id}')">▣ Open Job</button>
   <button class="secondary" type="button" onclick="editPortalooJob('${j.id}')">✎ Edit Job</button>
   ${closeAction}
  </div>
 </div>`;
}
function portalooTypes(){return Array.isArray(data.portalooTypes)&&data.portalooTypes.length?data.portalooTypes:['Portaloo','Toilet Trailer','Accessible Unit']}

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
 <label>Start date</label><input lang="en-GB" id="p_start" type="date" value="${new Date().toISOString().slice(0,10)}">
 <label style="display:flex;align-items:center;gap:9px;margin:4px 0 10px"><input id="p_rolling" type="checkbox" style="width:22px;height:22px;margin:0" onchange="document.getElementById('p_end').disabled=this.checked"> Rolling / no fixed end date</label>
 <label>End date</label><input lang="en-GB" id="p_end" type="date">
 <h3>Portaloo stock required</h3><div class="small">Select how many of each stock item this long-term hire needs. The quantity is deducted from the available Portaloo stock and remains reserved until the hire is completed or the units are removed from the hire.</div><div style="margin-top:8px">${portalooStockBookingHTML('pstock')}</div>
 <p class="small">All Portaloo and toilet-trailer hires, including long-term hires, use these stock quantities.</p>
 <h3>Assigned vehicles</h3><div class="small muted">Vehicles with unresolved critical defects cannot be assigned.</div><div class="multi-list">${vehicleAssignmentChoices('portaloo-new-van',[])}</div>
 <h3>Customer</h3>${customerBookingHTMLBV170('portaloo')}${bookingLocationHTMLBV177('portaloo')}
 <h3>Crew</h3>
 <label class="multi-row"><input type="checkbox" style="width:22px;height:22px;margin:0" onchange="toggleAllCrew('portaloo-new-user',this.checked)"><span><b>Assign all crew</b></span></label>
 <div class="multi-list">${crewUsers().length?crewUsers().map(u=>`<label class="multi-row"><input class="portaloo-new-user" type="checkbox" value="${u.id}"><span>${esc(u.name)}</span></label>`).join(''):'<div class="muted">No crew members added yet.</div>'}</div>
 <label>General job notes</label><textarea id="p_notes" rows="4" style="width:100%;padding:11px;border:1px solid #d1d5db;border-radius:9px;font:inherit"></textarea>
 <button onclick="addPortalooJob()">Create Portaloo job</button>`);
}
function addPortalooJob(){
 const name=v('p_name'); if(!name)return alert('Enter a job / site name.');
 const assignedVehicles=[...document.querySelectorAll('.portaloo-new-van:checked')].map(x=>x.value);if(assignedVehicles.some(id=>vehicleSafetyBlocked(id)))return alert('A vehicle with an unresolved CRITICAL defect cannot be assigned to a Portaloo job.');const stockAlloc=readPortalooStockBooking();for(const [id,q] of Object.entries(stockAlloc)){const x=data.portalooEquipment.find(i=>i.id===id);if(!x||stockAvailable(x)<q)return alert(`Not enough ${x?.name||'Portaloo stock'} available.`)}let customerLink;try{customerLink=prepareBookingCustomerBV175('portaloo')}catch(err){return alert(err.message)}const customerLocation=prepareBookingLocationBV177('portaloo',customerLink);const startDate=v('p_start'); const j={id:makeId('portaloo'),name,what3words:customerLocation.what3words||'',location:'',startDate,endDate:v('p_end'),nextServiceDate:'',serviceStartedAt:'',serviceEndedAt:'',rolling:document.getElementById('p_rolling')?.checked||false,status:'Booked',unit1:0,unit2:0,unit3:0,unit1Name:portalooTypes()[0],unit2Name:portalooTypes()[1],unit3Name:portalooTypes()[2],userIds:[...document.querySelectorAll('.portaloo-new-user:checked')].map(x=>x.value),vehicleIds:assignedVehicles,customer:{name:customerLink.name,company:customerLink.type==='organisation'?customerLink.organisationName:'',phone:customerLink.phone,email:customerLink.email},customerId:customerLink.customerId,contactId:customerLink.contactId,customerLocation,notes:v('p_notes'),services:[],stockAllocations:{}};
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
 <div class="portaloo-units"><div class="portaloo-unit"><b>${Number(j.unit1)||0}</b><span>${esc('Unit 1')}</span></div><div class="portaloo-unit"><b>${Number(j.unit2)||0}</b><span>${esc('Unit 2')}</span></div><div class="portaloo-unit"><b>${Number(j.unit3)||0}</b><span>${esc('Unit 3')}</span></div></div>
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
 if(status==='On Site'&&!j.serviceStartedAt){j.serviceStartedAt=new Date().toISOString();const first=new Date();first.setDate(first.getDate()+7);j.nextServiceDate=first.toISOString().slice(0,10);j.serviceEndedAt='';}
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
 releasePortalooJobStock(j);j.status='Closed';j.closedAt=new Date().toISOString();j.serviceEndedAt=j.closedAt;j.nextServiceDate='';
 logActivity({itemName:j.name,action:'Portaloo hire closed',job:j.name,at:new Date().toISOString()});
 save();closeModal();renderPortaloo();if(googleAccessToken)syncGoogleJob(j,'portaloo').catch(e=>console.error(e));
}
function reopenPortalooJob(id){
 const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;
 const alloc=j.stockAllocations||{};for(const [stockId,q] of Object.entries(alloc)){const x=data.portalooEquipment.find(i=>i.id===stockId);if(x&&stockAvailable(x)<Number(q))return alert(`Not enough ${x.name} stock is available to reopen this hire.`)}
 applyPortalooJobStock(j,alloc);j.status='Booked';j.closedAt='';j.reopenedAt=new Date().toISOString();j.serviceStartedAt='';j.serviceEndedAt='';j.nextServiceDate='';save();viewPortalooJob(id);renderPortaloo();if(googleAccessToken)syncGoogleJob(j,'portaloo').catch(e=>console.error(e));
}
function editPortalooCrew(id){const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;const users=j.userIds||[];openModal(`<h2>Assign crew</h2><p><b>${esc(j.name)}</b></p><label class="multi-row"><input type="checkbox" style="width:22px;height:22px;margin:0" onchange="toggleAllCrew('portaloo-edit-user',this.checked)"><span><b>Assign all crew</b></span></label><div class="multi-list">${crewUsers().length?crewUsers().map(u=>`<label class="multi-row"><input class="portaloo-edit-user" type="checkbox" value="${u.id}" ${users.includes(u.id)?'checked':''}><span>${esc(u.name)}</span></label>`).join(''):'<div class="muted">No crew members added yet.</div>'}</div><button onclick="savePortalooCrew('${id}')">Save crew</button>`)}
function savePortalooCrew(id){const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;j.userIds=[...document.querySelectorAll('.portaloo-edit-user:checked')].map(x=>x.value);save();closeModal();viewPortalooJob(id);renderPortaloo(); if(googleAccessToken)syncGoogleJob(j,'portaloo').catch(e=>console.error(e));}
function addPortalooService(id){const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;if(!j.serviceStartedAt||['Closed','Collected','Complete'].includes(j.status))return alert('Servicing can only be logged after the Portaloo has been delivered and before the hire is closed.');openModal(`<h2>Log service</h2><label>Date</label><input lang="en-GB" id="ps_date" type="date" value="${new Date().toISOString().slice(0,10)}"><label>Service type</label><select id="ps_type"><option>Routine service</option><option>Clean / pump out</option><option>Restock</option><option>Repair</option><option>Emergency call-out</option><option>Other</option></select><label>Crew</label><div class="multi-list">${crewUsers().length?crewUsers().map(u=>`<label class="multi-row"><input class="portaloo-service-user" type="checkbox" value="${u.id}"><span>${esc(u.name)}</span></label>`).join(''):'<div class="muted">No crew members added yet.</div>'}</div><label>Notes</label><textarea id="ps_notes" rows="4" style="width:100%;padding:11px;border:1px solid #d1d5db;border-radius:9px;font:inherit"></textarea><button onclick="savePortalooService('${id}')">Save service</button>`)}
function savePortalooService(id){const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;if(!j.serviceStartedAt||['Closed','Collected','Complete'].includes(j.status))return alert('This hire is not currently in its servicing period.');if(!j.services)j.services=[];const serviceDate=v('ps_date')||new Date().toISOString().slice(0,10);const serviceType=v('ps_type')||'Service';j.services.push({id:makeId('service'),date:serviceDate,type:serviceType,crewIds:[...document.querySelectorAll('.portaloo-service-user:checked')].map(x=>x.value),notes:v('ps_notes')});if(['Routine service','Clean / pump out'].includes(serviceType)){const next=new Date(serviceDate+'T00:00:00');next.setDate(next.getDate()+7);j.nextServiceDate=next.toISOString().slice(0,10);}logActivity({itemName:j.name,action:'Portaloo service logged',job:j.name,at:new Date().toISOString()});save();closeModal();viewPortalooJob(id);renderPortaloo(); if(googleAccessToken)syncGoogleJob(j,'portaloo').catch(e=>console.error(e));}
function deletePortalooService(jobId,serviceId){const j=data.portalooJobs.find(x=>x.id===jobId);if(!j)return;if(!confirm('Delete this service record?'))return;j.services=(j.services||[]).filter(s=>s.id!==serviceId);save();viewPortalooJob(jobId);renderPortaloo(); if(googleAccessToken)syncGoogleJob(j,'portaloo').catch(e=>console.error(e));}
function editPortalooJob(id){const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;openModal(`<h2>Edit Portaloo job</h2><label>Job / site name</label><input id="ep_name" value="${esc(j.name)}"><label>Start date</label><input lang="en-GB" id="ep_start" type="date" value="${esc(j.startDate||'')}"><label style="display:flex;align-items:center;gap:9px;margin:4px 0 10px"><input id="ep_rolling" type="checkbox" style="width:22px;height:22px;margin:0" ${j.rolling?'checked':''} onchange="document.getElementById('ep_end').disabled=this.checked"> Rolling / no fixed end date</label><label>End date</label><input lang="en-GB" id="ep_end" type="date" value="${esc(j.endDate||'')}" ${j.rolling?'disabled':''}><h3>Portaloo stock on hire</h3><div>${portalooStockBookingHTML('epstock',j.stockAllocations||{})}</div><p class="small">The quantities above are the actual stock reserved for this long-term hire. Changing them changes the available Portaloo stock.</p><h3>Assigned vehicles</h3><div class="small muted">Vehicles with unresolved critical defects cannot be assigned.</div><div class="multi-list">${vehicleAssignmentChoices('portaloo-edit-van',j.vehicleIds||[])}</div><h3>Customer</h3>${customerBookingHTMLBV170('portaloo-edit')}${bookingLocationHTMLBV177('portaloo-edit')}<label>General notes</label><textarea id="ep_notes" rows="4" style="width:100%;padding:11px;border:1px solid #d1d5db;border-radius:9px;font:inherit">${esc(j.notes||'')}</textarea><button onclick="savePortalooJob('${id}')">Save changes</button>`);setTimeout(()=>window.hydrateBookingCustomerBV177('portaloo-edit',j),0); }
function savePortalooJob(id){const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;let customerLink;try{customerLink=prepareBookingCustomerBV175('portaloo-edit')}catch(err){return alert(err.message)}const assignedVehicles=[...document.querySelectorAll('.portaloo-edit-van:checked')].map(x=>x.value);if(assignedVehicles.some(id=>vehicleSafetyBlocked(id)))return alert('A vehicle with an unresolved CRITICAL defect cannot be assigned to a Portaloo job.');j.vehicleIds=assignedVehicles;const old=j.stockAllocations||{};const requested=readPortalooStockBooking();for(const [stockId,q] of Object.entries(requested)){const oldQ=Number(old[stockId])||0;const x=data.portalooEquipment.find(i=>i.id===stockId);if(x&&stockAvailable(x)+oldQ<q)return alert(`Not enough ${x.name} stock available.`)}Object.entries(old).forEach(([stockId,q])=>{const nq=Number(requested[stockId])||0;const x=data.portalooEquipment.find(i=>i.id===stockId);if(x&&nq<q)releaseStock(x,j.id,q-nq)});Object.entries(requested).forEach(([stockId,q])=>{const oq=Number(old[stockId])||0;const x=data.portalooEquipment.find(i=>i.id===stockId);if(x&&q>oq)allocateStock(x,j.id,q-oq)});j.stockAllocations=requested;j.name=v('ep_name')||j.name;j.startDate=v('ep_start');j.rolling=document.getElementById('ep_rolling')?.checked||false;j.endDate=j.rolling?'':v('ep_end');j.unit1=0;j.unit2=0;j.unit3=0;j.customer={name:customerLink.name,company:customerLink.type==='organisation'?customerLink.organisationName:'',phone:customerLink.phone,email:customerLink.email};j.customerId=customerLink.customerId;j.contactId=customerLink.contactId;j.customerLocation=prepareBookingLocationBV177('portaloo-edit',customerLink);j.what3words=j.customerLocation.what3words||'';j.location='';j.notes=v('ep_notes');save();closeModal();viewPortalooJob(id);renderPortaloo();if(googleAccessToken)syncGoogleJob(j,'portaloo').catch(e=>console.error(e));}
function deletePortalooJob(id){if(!requireJobDelete())return;const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;openModal(`<h2>Delete Portaloo job?</h2><p>Are you sure you want to delete <b>${esc(j.name)}</b>?</p><p class="muted">This will permanently remove the job and its service history from this device.</p><div class="actions"><button class="secondary" onclick="closeModal()">Cancel</button><button class="danger" onclick="confirmDeletePortalooJob('${id}')">Yes, delete job</button></div>`)}
function confirmDeletePortalooJob(id){const j=data.portalooJobs.find(x=>x.id===id);if(!j)return;releasePortalooJobStock(j,true);data.portalooJobs=data.portalooJobs.filter(x=>x.id!==id);save();closeModal();showPage('portaloo'); if(googleAccessToken)deleteGoogleJob(j).catch(e=>console.error(e))}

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
async function startScan(){stopScan();if(!window.Html5Qrcode){alert('QR scanner library is still loading. Try again in a moment.');return}scanner=new Html5Qrcode('reader');try{await scanner.start({facingMode:'environment'},{fps:10,qrbox:{width:220,height:220}},code=>{if(qrAssignMode==='new-equipment'){pendingEquipmentQR=code;qrAssignMode='';stopScan();showPage('equipment');setTimeout(()=>newItem(pendingEquipmentQR),50);return}let x=null;if(code.startsWith('AVT:'))x=data.items.find(i=>i.id===code.slice(4));if(!x)x=data.items.find(i=>i.qrCode===code);if(x){stopScan();showPage('dashboard');viewItem(x.id)}else if(code){alert('QR scanned, but no equipment is linked to this code yet.');}} ,()=>{})}catch(e){alert('Camera could not start. Please allow camera access.');}}
function stopScan(){if(scanner){scanner.stop().catch(()=>{});scanner.clear().catch(()=>{});scanner=null}}
window.addEventListener('error',e=>console.error('Backstage error:',e.message));
setInterval(()=>{if(!document.getElementById('dashboard')?.classList.contains('hidden'))loadDashboardWeather()},600000);

function seedBackstageDemoData(){
 data.settings=data.settings||{};
 if(data.settings.demoDataSeeded)return false;
 const day=(offset)=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+offset);return d.toISOString().slice(0,10)};
 const id=(p)=>makeId('demo_'+p);
 const van1={id:id('van'),name:'DEMO Van 01 - Transit',registration:'DEMO 01',status:'Available',location:'Yard',frontTyrePressurePsi:55,rearTyrePressurePsi:65,demo:true};
 const van2={id:id('van'),name:'DEMO Truck 02 - 7.5T',registration:'DEMO 02',status:'Available',location:'Yard',demo:true};
 data.vans.push(van1,van2);
 const eq=[
  {id:id('eq'),name:'DEMO PA Speaker',asset:'DEMO-EQ-001',category:'Audio',totalQty:8,availableQty:8,allocations:[],status:'Available',location:'Warehouse',demo:true},
  {id:id('eq'),name:'DEMO LED Uplighter',asset:'DEMO-EQ-002',category:'Lighting',totalQty:24,availableQty:24,allocations:[],status:'Available',location:'Warehouse',demo:true},
  {id:id('eq'),name:'DEMO 16A Cable 10m',asset:'DEMO-EQ-003',category:'Power',totalQty:20,availableQty:20,allocations:[],status:'Available',location:'Warehouse',demo:true},
  {id:id('eq'),name:'DEMO Barrier Section',asset:'DEMO-EQ-004',category:'Event Equipment',totalQty:30,availableQty:30,allocations:[],status:'Available',location:'Warehouse',demo:true}
 ];
 data.items.push(...eq);
 const event=(name,offset,status,progress,userIds,vanIds,notes)=>{
  const avId=id('job'),eventId=id('event');
  data.jobs.push({id:avId,name,date:day(offset),onsiteDate:day(offset),endDate:day(offset+1),status:status==='Closed'?'Complete':'Open',progress,userIds,vanIds,what3words:'filled.count.soap',photo:'',demo:true});
  data.events.push(ensureEventShape({id:eventId,name,date:day(offset),onsiteDate:day(offset),endDate:day(offset+1),status,progress,userIds,vanIds,what3words:'filled.count.soap',notes:'DEMO DATA - '+notes,customer:{name:'Demo Customer',company:'Backstage Test',phone:'',email:''},avJobId:avId,demo:true,sections:{marquee:[],portaloo:[],av:[{name:'DEMO PA Speaker',qty:4}],power:[{name:'DEMO 16A Cable 10m',qty:6}],furniture:[],paChillers:[]}}));
  return {avId,eventId};
 };
 const ops=event('DEMO - Harbour Festival',2,'Booked','Picked',[],[van1.id],'New event booking for operations planning');
 event('DEMO - Castle Marquee Build',1,'Booked','Loaded',['dev:supervisor','dev:warehouse'],[van2.id],'Supervisor site build and warehouse loading test');
 event('DEMO - Festival Sound & Lighting',3,'On Site','Setup',['dev:driver','dev:crew'],[van1.id],'Assigned driver and crew job for personal workspace testing');
 event('DEMO - Completed Test Event',-3,'Closed','Returned',[],[],'Completed job example for history and reporting');
 data.portalooEquipment=data.portalooEquipment||[];
 const wc1={id:id('wc'),name:'DEMO Portable Toilet 01',asset:'DEMO-WC-001',category:'Standard',location:'Yard',totalQty:1,availableQty:1,allocations:[],status:'Available',demo:true};
 const wc2={id:id('wc'),name:'DEMO Portable Toilet 02',asset:'DEMO-WC-002',category:'Standard',location:'Yard',totalQty:1,availableQty:1,allocations:[],status:'Available',demo:true};
 data.portalooEquipment.push(wc1,wc2);
 data.portalooJobs=data.portalooJobs||[];
 const portalooDemoJobs=[
  {id:id('portaloo'),name:'DEMO - Seafront Weekend Toilets',startDate:day(2),endDate:day(4),nextServiceDate:'',serviceStartedAt:'',serviceEndedAt:'',rolling:false,status:'Booked',unit1:1,unit2:0,unit3:0,unit1Name:portalooTypes()[0],unit2Name:portalooTypes()[1],unit3Name:portalooTypes()[2],userIds:['dev:driver','dev:crew'],vehicleIds:[van2.id],what3words:'filled.count.soap',location:'Seafront',customer:{name:'Demo Customer',company:'Backstage Test',phone:'',email:''},notes:'DEMO DATA - delivery, service and collection workflow',services:[],stockAllocations:{},demo:true},
  {id:id('portaloo'),name:'DEMO - Sports Ground Collection',startDate:day(1),endDate:day(1),nextServiceDate:'',serviceStartedAt:'',serviceEndedAt:'',rolling:false,status:'Delivered',unit1:0,unit2:1,unit3:0,unit1Name:portalooTypes()[0],unit2Name:portalooTypes()[1],unit3Name:portalooTypes()[2],userIds:['dev:driver'],vehicleIds:[van1.id],what3words:'index.home.raft',location:'Sports Ground',customer:{name:'Demo Sports Club',company:'Backstage Test',phone:'',email:''},notes:'DEMO DATA - collection workflow example',services:[],stockAllocations:{},demo:true}
 ];
 portalooDemoJobs.forEach((j,i)=>{data.portalooJobs.push(j);const stock=i===0?{[wc1.id]:1}:{[wc2.id]:1};if(typeof applyPortalooJobStock==='function')applyPortalooJobStock(j,stock);else j.stockAllocations=stock;});
 eq[0].allocations=[{jobId:ops.avId,qty:4,date:day(2),returned:false}];eq[0].availableQty=4;eq[0].status='On Job';eq[1].allocations=[{jobId:ops.avId,qty:6,date:day(2),returned:false}];eq[1].availableQty=18;eq[1].status='On Job';
 data.tasks=data.tasks||[];
 data.tasks.push({id:id('task'),title:'DEMO - Pick and scan event equipment',name:'DEMO - Pick and scan event equipment',due:day(1),createdAt:new Date().toISOString(),status:'Open',assignedRole:'warehouse',demo:true},{id:id('task'),title:'DEMO - Complete vehicle walkaround',name:'DEMO - Complete vehicle walkaround',due:day(1),createdAt:new Date().toISOString(),status:'Open',assignedRole:'driver',demo:true});
 data.settings.demoDataSeeded=true;
 data.settings.demoDataSeededAt=new Date().toISOString();
 return true;
}

// Never put demo records into a real business.
if(!KRAKON_BUSINESS_ID)seedBackstageDemoData();
normalizeDataShape();persistMainData();render();
initCloud();
setTimeout(updateGoogleSyncUI,300);
/* Crew profile navigation is handled directly by the header button's inline click action. */

function openHeaderSearch(){showPage('equipment');setTimeout(()=>{const e=document.getElementById('eqSearch');if(e){e.focus();e.select();}},80)}
async function scanHeaderQR(){
 if(!window.Html5Qrcode){alert('QR scanner library is still loading. Try again in a moment.');return;}
 if(document.getElementById('headerQRScanOverlay'))return;
 const wrap=document.createElement('div');wrap.id='headerQRScanOverlay';wrap.className='scan-overlay';
 wrap.innerHTML=`<div class="scan-sheet"><div class="section-head"><div><h2 style="margin:0">📷 Scan QR code</h2><div class="muted">Scan an equipment label to open its record.</div></div><button class="secondary" onclick="closeHeaderQRScan()">Close</button></div><div id="headerQRReader" class="scan-reader"></div></div>`;
 document.body.appendChild(wrap);stopScan();
 const reader=new Html5Qrcode('headerQRReader');window.headerQRScanner=reader;
 try{await reader.start({facingMode:'environment'},{fps:10,qrbox:{width:230,height:230}},async code=>{try{await reader.stop()}catch(e){}try{await reader.clear()}catch(e){}window.headerQRScanner=null;document.getElementById('headerQRScanOverlay')?.remove();let item=null;if(code.startsWith('AVT:'))item=data.items.find(i=>i.id===code.slice(4));if(!item)item=data.items.find(i=>i.qrCode===code);if(item){showPage('dashboard');viewItem(item.id)}else alert('QR scanned, but no equipment is linked to this code yet.');},()=>{});}catch(e){alert('Camera could not start. Please allow camera access.');closeHeaderQRScan();}
}
async function closeHeaderQRScan(){const scanner=window.headerQRScanner;window.headerQRScanner=null;try{if(scanner)await scanner.stop()}catch(e){}try{if(scanner)await scanner.clear()}catch(e){}document.getElementById('headerQRScanOverlay')?.remove();}

/* KRAKON Dry Hire v1 */
function dryHireRecords(){data.dryHireBookings=Array.isArray(data.dryHireBookings)?data.dryHireBookings:[];return data.dryHireBookings}
function dryHireInventory(){return [['AV & General Equipment',data.items],['Portaloos',data.portalooEquipment],['Furniture & Props',data.furnitureProps],['Power & Distro',data.powerEquipment],['PA Caravans & Chillers',data.paChillersEquipment],['Marquee Stock',data.marqueeEquipment]].flatMap(function(g){return (Array.isArray(g[1])?g[1]:[]).map(function(x){return Object.assign({_group:g[0]},x)})})}
function dryHireMoney(n){return '£'+(Number(n)||0).toFixed(2)}
function dryHireDate(s){if(!s)return 'Not set';var d=new Date(s+'T12:00:00');return isNaN(d)?s:d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}
function dryHireOpenForm(id){
 var b=id?dryHireRecords().find(function(x){return String(x.id)===String(id)}):null;
 b=b||{id:'',customerName:'',company:'',email:'',phone:'',collectionDate:'',returnDate:'',status:'Enquiry',lines:[],hireCharge:0,deposit:0,depositPaid:false,collectionNotes:'',returnNotes:'',damageNotes:'',internalNotes:''};
 var options=dryHireInventory().map(function(x){return '<option value="'+esc(x.id)+'">'+esc(x.name||'Unnamed')+' · '+esc(x._group)+'</option>'}).join('');
 var html='<div class="kh-form"><h2>'+(id?'Edit':'New')+' dry hire booking</h2><p class="muted">Reserve equipment from shared stock. Availability checks include other jobs and hires.</p><div class="kh-form-grid">'+
 '<label>Customer name<input id="kh_customer" value="'+esc(b.customerName)+'"></label><label>Company<input id="kh_company" value="'+esc(b.company)+'"></label><label>Email<input id="kh_email" type="email" value="'+esc(b.email)+'"></label><label>Phone<input id="kh_phone" value="'+esc(b.phone)+'"></label>'+
 '<label>Collection date<input id="kh_collection" type="date" value="'+esc(b.collectionDate)+'"></label><label>Return date<input id="kh_return" type="date" value="'+esc(b.returnDate)+'"></label>'+
 '<label>Status<select id="kh_status">'+['Enquiry','Quoted','Booked','Collected','Returned','Cancelled'].map(function(s){return '<option '+(b.status===s?'selected':'')+'>'+s+'</option>'}).join('')+'</select></label>'+
 '<label>Hire charge (£)<input id="kh_charge" type="number" min="0" step=".01" value="'+(Number(b.hireCharge)||0)+'"></label><label>Deposit (£)<input id="kh_deposit" type="number" min="0" step=".01" value="'+(Number(b.deposit)||0)+'"></label><label class="kh-check"><input id="kh_deposit_paid" type="checkbox" '+(b.depositPaid?'checked':'')+'> Deposit received</label></div>'+
 '<div class="kh-stock-picker"><h3>Equipment on hire</h3><label>Stock item<select id="kh_item"><option value="">Choose equipment…</option>'+options+'</select></label><label>Quantity<input id="kh_qty" type="number" min="1" value="1"></label><button type="button" class="secondary" onclick="dryHireAddLine()">＋ Add equipment</button><div id="kh_lines"></div></div>'+
 '<label>Collection notes<textarea id="kh_collection_notes">'+esc(b.collectionNotes)+'</textarea></label><label>Return notes<textarea id="kh_return_notes">'+esc(b.returnNotes)+'</textarea></label><label>Damage / missing items<textarea id="kh_damage">'+esc(b.damageNotes)+'</textarea></label><label>Internal notes<textarea id="kh_internal">'+esc(b.internalNotes)+'</textarea></label>'+
 '<div class="actions"><button type="button" onclick="dryHireSave()">Save booking</button><button type="button" class="secondary" onclick="closeModal()">Cancel</button></div></div>';
 openModal(html);window._khEditingId=b.id||'';window._khDraftLines=(b.lines||[]).map(function(x){return Object.assign({},x)});dryHireRenderDraftLines();
}
function dryHireRenderDraftLines(){var h=document.getElementById('kh_lines');if(!h)return;var inv=dryHireInventory();h.innerHTML=window._khDraftLines.length?window._khDraftLines.map(function(l,n){var x=inv.find(function(i){return String(i.id)===String(l.itemId)});return '<div class="kh-line"><span><b>'+esc(x?x.name:'Unknown item')+'</b><small>Qty '+l.qty+'</small></span><button class="secondary" onclick="dryHireRemoveLine('+n+')">Remove</button></div>'}).join(''):'<p class="muted">No equipment added yet.</p>'}
function dryHireAddLine(){var id=v('kh_item'),qty=Math.floor(Number(v('kh_qty'))||0);if(!id)return alert('Choose an equipment item.');if(qty<1)return alert('Enter a quantity of at least one.');var l=window._khDraftLines.find(function(x){return String(x.itemId)===String(id)});if(l)l.qty+=qty;else window._khDraftLines.push({itemId:id,qty:qty});dryHireRenderDraftLines()}
function dryHireRemoveLine(n){window._khDraftLines.splice(n,1);dryHireRenderDraftLines()}
function dryHireSave(){
 var id=window._khEditingId,old=dryHireRecords().find(function(x){return String(x.id)===String(id)}),start=v('kh_collection'),end=v('kh_return'),status=v('kh_status'),lines=window._khDraftLines||[];
 if(!v('kh_customer'))return alert('Enter the customer name.');if(!start||!end)return alert('Choose collection and return dates.');if(end<start)return alert('Return date cannot be before collection date.');if(!lines.length)return alert('Add at least one equipment item.');
 var bid=id||makeId('dryhire'),active=['Booked','Collected'].indexOf(status)>=0;
 if(active)for(var n=0;n<lines.length;n++){var a=window.BackstageAllocationEngine.availability(lines[n].itemId,start,end,bid);if(a<lines[n].qty){var it=dryHireInventory().find(function(x){return String(x.id)===String(lines[n].itemId)});return alert((it?it.name:'Equipment')+' has only '+a+' available for those dates.')}}
 if(old)(old.lines||[]).forEach(function(x){window.BackstageAllocationEngine.release(x.itemId,bid,x.qty)});
 var next={id:bid,customerName:v('kh_customer'),company:v('kh_company'),email:v('kh_email'),phone:v('kh_phone'),collectionDate:start,returnDate:end,status:status,lines:lines.map(function(x){return Object.assign({},x)}),hireCharge:Math.max(0,Number(v('kh_charge'))||0),deposit:Math.max(0,Number(v('kh_deposit'))||0),depositPaid:!!document.getElementById('kh_deposit_paid').checked,collectionNotes:v('kh_collection_notes'),returnNotes:v('kh_return_notes'),damageNotes:v('kh_damage'),internalNotes:v('kh_internal'),createdAt:old?old.createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
 if(old)Object.assign(old,next);else dryHireRecords().unshift(next);
 if(active)for(var j=0;j<lines.length;j++)if(!window.BackstageAllocationEngine.reserve(lines[j].itemId,bid,lines[j].qty,start,end))return alert('Stock reservation failed. Reopen this booking and check availability.');
 save();closeModal();renderDryHire();renderEquipment();
}
function dryHireSetStatus(id,status){var b=dryHireRecords().find(function(x){return String(x.id)===String(id)});if(!b)return;b.status=status;if(status==='Collected')b.collectedAt=new Date().toISOString();if(status==='Returned'||status==='Cancelled')(b.lines||[]).forEach(function(x){window.BackstageAllocationEngine.release(x.itemId,b.id,x.qty)});if(status==='Returned')b.returnedAt=new Date().toISOString();save();renderDryHire();renderEquipment()}
function dryHireDelete(id){var b=dryHireRecords().find(function(x){return String(x.id)===String(id)});if(!b||!confirm('Delete this dry hire booking?'))return;(b.lines||[]).forEach(function(x){window.BackstageAllocationEngine.release(x.itemId,b.id,x.qty)});data.dryHireBookings=data.dryHireBookings.filter(function(x){return String(x.id)!==String(id)});save();renderDryHire();renderEquipment()}
function renderDryHire(){
 var host=document.getElementById('dryHire');if(!host)return;var all=dryHireRecords().slice().sort(function(a,b){return String(a.collectionDate||'').localeCompare(String(b.collectionDate||''))}),today=new Date().toLocaleDateString('en-CA'),active=all.filter(function(b){return ['Returned','Cancelled'].indexOf(b.status)<0}),due=active.filter(function(b){return b.returnDate===today}),late=active.filter(function(b){return b.returnDate<today});
 var cards=all.map(function(b){var lines=(b.lines||[]).map(function(l){var x=dryHireInventory().find(function(i){return String(i.id)===String(l.itemId)});return esc(x?x.name:'Unknown item')+' × '+l.qty}).join('<br>'),act=b.status==='Collected'?'<button onclick="dryHireSetStatus(\''+esc(b.id)+'\',\'Returned\')">Check in &amp; return</button>':b.status==='Booked'?'<button onclick="dryHireSetStatus(\''+esc(b.id)+'\',\'Collected\')">Mark collected</button>':'';
 return '<article class="kh-booking"><div class="kh-booking-head"><div><small>'+esc(b.company||'Private customer')+'</small><h3>'+esc(b.customerName)+'</h3><p>'+esc(b.phone||'')+' '+esc(b.email||'')+'</p></div><span class="kh-status">'+esc(b.status||'Enquiry')+'</span></div><div class="kh-booking-dates"><div><small>COLLECTION</small><b>'+dryHireDate(b.collectionDate)+'</b></div><div><small>RETURN DUE</small><b>'+dryHireDate(b.returnDate)+'</b></div></div><div class="kh-booking-lines">'+lines+'</div><div class="kh-booking-money"><span>Hire '+dryHireMoney(b.hireCharge)+'</span><span>Deposit '+dryHireMoney(b.deposit)+(b.depositPaid?' · received':' · outstanding')+'</span></div>'+(b.damageNotes?'<p class="kh-damage"><b>Return issue:</b> '+esc(b.damageNotes)+'</p>':'')+'<div class="actions">'+act+'<button class="secondary" onclick="dryHireOpenForm(\''+esc(b.id)+'\')">Edit</button><button class="secondary" onclick="dryHireDelete(\''+esc(b.id)+'\')">Delete</button></div></article>'
 }).join('');
 host.innerHTML='<div class="kh-page"><div class="section-head"><div><h1>Dry Hire</h1><p class="muted">Customer equipment hire, collection and returns.</p></div><button onclick="dryHireOpenForm()">＋ New booking</button></div><div class="kh-kpis"><div><strong>'+active.length+'</strong><span>Active bookings</span></div><div><strong>'+due.length+'</strong><span>Due back today</span></div><div><strong>'+late.length+'</strong><span>Overdue returns</span></div><div><strong>'+dryHireMoney(active.reduce(function(n,b){return n+(Number(b.hireCharge)||0)},0))+'</strong><span>Active hire value</span></div></div><div class="kh-booking-list">'+(cards||'<div class="card"><h3>No dry hire bookings yet</h3><p class="muted">Create a booking to reserve shared stock.</p><button onclick="dryHireOpenForm()">Create first booking</button></div>')+'</div></div>';
}
