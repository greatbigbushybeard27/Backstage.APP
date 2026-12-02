/* Backstage Backstage V56: expense claims, usage history and final UI fixes */
(function(){
'use strict';
const CLAIMS_VERSION='v56';
function arr(x){return Array.isArray(x)?x:[]}
function safeId(p){return typeof makeId==='function'?makeId(p):p+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)}
function safeText(s){return typeof esc==='function'?esc(String(s??'')):String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function me(){return typeof currentUser==='function'?currentUser():null}
function isBoss(){return typeof hasPermission==='function'?hasPermission('finance.manage'):(typeof isDirector==='function'&&isDirector())}
function persist(){if(typeof save==='function')save();else localStorage.setItem('backstage_app_data_v1',JSON.stringify(data))}
function ensureClaims(){data.expenseClaims=arr(data.expenseClaims);data.expenseClaims.forEach(c=>{c.status=c.status||'Pending';c.currency=c.currency||'GBP';c.amount=Number(c.amount)||0;c.createdAt=c.createdAt||new Date().toISOString();c.ownerName=c.ownerName||'Unknown';});return data.expenseClaims}
function dateLabel(s){if(!s)return 'Date not set';const d=new Date(s+'T12:00:00');return Number.isNaN(d.getTime())?s:d.toLocaleDateString('en-GB')}
function money(n,c){try{return new Intl.NumberFormat('en-GB',{style:'currency',currency:c||'GBP'}).format(Number(n)||0)}catch(e){return (c||'GBP')+' '+(Number(n)||0).toFixed(2)}}
function allJobs(){const out=[];arr(data.events).forEach(j=>out.push({id:j.id,name:j.name||'Event job',type:'Event',date:j.date||''}));arr(data.jobs).forEach(j=>out.push({id:j.id,name:j.name||'Job',type:'AV job',date:j.date||''}));arr(data.marqueeJobs).forEach(j=>out.push({id:j.id,name:j.name||'Marquee job',type:'Marquee',date:j.date||''}));arr(data.portalooJobs).forEach(j=>out.push({id:j.id,name:j.name||'Portaloo job',type:'Portaloo',date:j.startDate||j.date||''}));return [...new Map(out.map(j=>[String(j.id),j])).values()]}
function claimJobsOptions(selected){return '<option value="">No specific job</option>'+allJobs().sort((a,b)=>String(a.name).localeCompare(String(b.name))).map(j=>`<option value="${safeText(j.id)}" ${String(selected||'')===String(j.id)?'selected':''}>${safeText(j.name)}${j.date?' • '+safeText(j.date):''}</option>`).join('')}
function claimReceiptLink(c){return c.receipt?.localData||c.receipt?.url||''}
function claimVisible(c){return isBoss()||String(c.ownerId||'')===String(me()?.id||'')||(!c.ownerId&&c.ownerName===((me()||{}).name||''))}
function claimTotalByCurrency(list){const totals={};list.forEach(c=>{const cur=c.currency||'GBP';totals[cur]=(totals[cur]||0)+Number(c.amount||0)});return Object.keys(totals).sort().map(cur=>money(totals[cur],cur)).join(' + ')||money(0,'GBP')}
function claimSummary(claims){const pending=claims.filter(c=>c.status==='Pending'),approved=claims.filter(c=>c.status==='Approved'),paid=claims.filter(c=>c.status==='Paid');return `<div class="v56-summary-grid"><div><small>Pending approval</small><b>${pending.length}</b><span>${claimTotalByCurrency(pending)}</span></div><div><small>Approved, unpaid</small><b>${approved.length}</b><span>${claimTotalByCurrency(approved)}</span></div><div><small>Paid claims</small><b>${paid.length}</b><span>${claimTotalByCurrency(paid)}</span></div></div><div class="small muted">Totals remain separated by currency, so GBP, EUR and USD are never added together.</div>`}
function claimStatusClass(s){return String(s||'Pending').toLowerCase().replace(/[^a-z]+/g,'-')}
function renderClaimCard(c){const boss=isBoss();const job=c.jobName||'No job linked';const receipt=c.receipt?`<button class="secondary" onclick="v56OpenReceipt('${safeText(c.id)}')">🧾 View receipt</button>`:'<span class="small muted">No receipt attached</span>';const actions=boss&&c.status==='Pending'?`<button class="green" onclick="v56SetClaimStatus('${safeText(c.id)}','Approved')">Approve</button><button class="danger" onclick="v56SetClaimStatus('${safeText(c.id)}','Rejected')">Reject</button>`:boss&&c.status==='Approved'?`<button class="green" onclick="v56SetClaimStatus('${safeText(c.id)}','Paid')">Mark paid</button><button class="secondary" onclick="v56SetClaimStatus('${safeText(c.id)}','Pending')">Reopen</button>`:boss&&c.status==='Rejected'?`<button class="secondary" onclick="v56SetClaimStatus('${safeText(c.id)}','Pending')">Reconsider</button>`:'';return `<div class="v56-claim-card"><div class="v56-claim-head"><div><b>${safeText(c.business||'Purchase')}</b><div class="small muted">${safeText(c.ownerName)} • Bought ${dateLabel(c.purchaseDate)}</div></div><span class="v56-status ${claimStatusClass(c.status)}">${safeText(c.status)}</span></div><div class="v56-claim-amount">${money(c.amount,c.currency)}</div><div>${safeText(c.description||'No description')}</div><div class="v56-claim-meta"><span>🎪 ${safeText(job)}</span><span>Submitted ${new Date(c.createdAt).toLocaleDateString('en-GB')}</span></div>${c.reviewNote?`<div class="v56-review-note"><b>Review note:</b> ${safeText(c.reviewNote)}</div>`:''}${c.paidAt?`<div class="small muted">Paid ${new Date(c.paidAt).toLocaleDateString('en-GB')}${c.paidBy?' by '+safeText(c.paidBy):''}</div>`:''}<div class="v56-claim-actions">${receipt}${actions}</div></div>`}
window.openExpenseClaims=function(){if(typeof requireLogin==='function'&&!requireLogin())return;ensureClaims();if(typeof showPage==='function')showPage('expenseClaims');else renderExpenseClaims()};
window.renderExpenseClaims=function(){const el=document.getElementById('expenseClaims');if(!el)return;const claims=ensureClaims().filter(claimVisible).sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));const u=me();el.innerHTML=`<div class="card"><div class="section-head"><div><h2 style="margin:0">💷 Expense Claims</h2><div class="muted">Submit purchase receipts and track approval and payment.</div></div><button onclick="v56NewClaim()">＋ New claim</button></div>${isBoss()?'<div class="small muted">Director view: all crew claims are shown below. Approve, reject or mark approved claims as paid.</div>':'<div class="small muted">Your claims are visible here. The Director reviews and updates their status.</div>'}</div>${isBoss()?claimSummary(claims):''}<div class="v56-claims-list">${claims.length?claims.map(renderClaimCard).join(''):'<div class="card empty">No expense claims yet. Tap <b>New claim</b> to submit one.</div>'}</div>`};
window.v56NewClaim=function(){const u=me();if(!u)return alert('Open your crew profile before submitting an expense claim.');const today=new Date().toISOString().slice(0,10);openModal(`<h2>＋ Submit expense claim</h2><p class="muted">Add the purchase details and a clear photo of the receipt. Your crew profile will be attached automatically.</p><label>Purchase date</label><input lang="en-GB" id="v56_purchase_date" type="date" value="${today}" required><label>Business / shop</label><input id="v56_business" maxlength="120" placeholder="Where did you buy it?" required><label>Description</label><textarea id="v56_description" rows="3" maxlength="600" placeholder="What was purchased and why?" required></textarea><div class="v56-form-grid"><div><label>Amount claimed</label><input id="v56_amount" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="0.00" required></div><div><label>Currency</label><select id="v56_currency"><option value="GBP">GBP £</option><option value="EUR">EUR €</option><option value="USD">USD $</option></select></div></div><label>Related job (optional)</label><select id="v56_job">${claimJobsOptions('')}</select><label>Receipt photo</label><input id="v56_receipt" type="file" accept="image/*" capture="environment" required><div class="small muted">Take a photo or choose an existing receipt image. A compressed copy is stored with the claim.</div><div class="actions" style="margin-top:14px"><button class="secondary" onclick="closeModal()">Cancel</button><button onclick="v56SubmitClaim()">Submit to Director</button></div><div id="v56_claim_message" class="small muted" role="status"></div>`)};
async function compressedReceipt(file){if(!file)return null;if(!String(file.type||'').startsWith('image/'))throw new Error('Please upload a receipt photo in JPG, PNG or another image format.');if(file.size>20*1024*1024)throw new Error('That photo is too large. Please choose an image under 20 MB.');let blob=file;try{const bmp=await createImageBitmap(file);const scale=Math.min(1,1600/Math.max(bmp.width,bmp.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bmp.width*scale));canvas.height=Math.max(1,Math.round(bmp.height*scale));const ctx=canvas.getContext('2d');ctx.drawImage(bmp,0,0,canvas.width,canvas.height);blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.78))||file;bmp.close?.()}catch(e){}if(blob.size>1500000)throw new Error('The compressed receipt is still too large. Please crop the photo and try again.');return blob}
async function uploadReceipt(file,claimId){const blob=await compressedReceipt(file);const now=new Date().toISOString();const receipt={name:'receipt.jpg',type:blob.type||'image/jpeg',size:blob.size,createdAt:now};receipt.localData=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('Could not read receipt image.'));r.readAsDataURL(blob)});return receipt}
window.v56SubmitClaim=async function(){
 const u=me();if(!u)return alert('Open your crew profile before submitting an expense claim.');
 if(typeof hasPermission==='function'&&!hasPermission('finance.claims.submit'))return alert('You do not have permission to submit expense claims.');
 const purchaseDate=document.getElementById('v56_purchase_date')?.value||'';
 const business=(document.getElementById('v56_business')?.value||'').trim();
 const description=(document.getElementById('v56_description')?.value||'').trim();
 const amount=Number(document.getElementById('v56_amount')?.value);
 const currency=document.getElementById('v56_currency')?.value||'GBP';
 const jobId=document.getElementById('v56_job')?.value||'';
 const file=document.getElementById('v56_receipt')?.files?.[0];
 const message=document.getElementById('v56_claim_message');
 const fail=msg=>{if(message)message.textContent=msg;else alert(msg);return false};
 if(!purchaseDate)return fail('Choose the purchase date.');
 if(!business)return fail('Enter the business or shop.');
 if(!description)return fail('Describe what was purchased.');
 if(!Number.isFinite(amount)||amount<=0)return fail('Enter a valid amount greater than zero.');
 if(!['GBP','EUR','USD'].includes(currency))return fail('Choose a supported currency.');
 if(!file)return fail('Attach a photo of the receipt.');
 const button=[...document.querySelectorAll('#modal button')].find(b=>b.getAttribute('onclick')==='v56SubmitClaim()');
 if(button){button.disabled=true;button.textContent='Submitting…'}
 try{
  const id=safeId('claim'),receipt=await uploadReceipt(file,id),job=allJobs().find(j=>String(j.id)===String(jobId));
  const claim={id,ownerId:String(u.id),ownerName:u.name||u.displayName||'Crew member',purchaseDate,business,description,amount:Math.round(amount*100)/100,currency,jobId:job?job.id:'',jobName:job?job.name:'',receipt,status:'Pending',createdAt:new Date().toISOString()};
  ensureClaims().unshift(claim);persist();if(typeof addNotification==='function')addNotification('info','Expense claim submitted',claim.ownerName+' submitted a claim for '+money(claim.amount,claim.currency)+'.','expense-claim-'+id);
  closeModal();renderExpenseClaims();return true;
 }catch(error){console.error('Expense claim submission failed:',error);return fail(error?.message||'Could not submit this claim. Please try again.')}
 finally{if(button){button.disabled=false;button.textContent='Submit to Director'}}
};
window.v56SetClaimStatus=function(id,status){
 if(!isBoss()||(typeof hasPermission==='function'&&!hasPermission('finance.manage')))return alert('Only an authorised finance administrator can update claim status.');
 const claim=ensureClaims().find(c=>String(c.id)===String(id));if(!claim)return alert('Expense claim not found.');
 if(!['Pending','Approved','Rejected','Paid'].includes(status))return alert('Invalid claim status.');
 if(status==='Paid'&&claim.status!=='Approved'&&claim.status!=='Paid')return alert('Only approved claims can be marked as paid.');
 claim.status=status;claim.reviewedAt=new Date().toISOString();claim.reviewedBy=(me()?.name||'Administrator');
 if(status==='Paid'){claim.paidAt=claim.reviewedAt;claim.paidBy=claim.reviewedBy}
 else{delete claim.paidAt;delete claim.paidBy}
 persist();renderExpenseClaims();
};
window.v56OpenReceipt=function(id){
 const claim=ensureClaims().find(c=>String(c.id)===String(id));if(!claim||!claimVisible(claim))return alert('You do not have access to this receipt.');
 const src=claimReceiptLink(claim);if(!src)return alert('The receipt file is not available on this device.');
 openModal('<div class="section-head"><h2 style="margin:0">🧾 '+safeText(claim.business||'Expense receipt')+'</h2><button class="secondary" onclick="closeModal()">Close</button></div><img src="'+safeText(src)+'" alt="Expense receipt" style="display:block;width:100%;max-height:75vh;object-fit:contain;border-radius:10px;background:#111">');
};
})();
