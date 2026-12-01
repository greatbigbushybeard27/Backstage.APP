/* BV1.7.8: preserve the booking form while the saved-customer picker is open. */
(function(){
 const body=()=>document.getElementById('modalBody');
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const originalPicker=window.openCustomerContactPickerBV172;
 let savedForm=null, activeKind='';
 function capture(){const host=body();if(!host)return null;const values={};host.querySelectorAll('input[id],select[id],textarea[id]').forEach(el=>{if(el.type==='file')return;values[el.id]={value:el.value,checked:!!el.checked}});return {html:host.innerHTML,values};}
 function restore(){const host=body();if(!host||!savedForm)return;host.innerHTML=savedForm.html;Object.entries(savedForm.values).forEach(([id,v])=>{const el=document.getElementById(id);if(!el)return;el.value=v.value;if(el.type==='checkbox'||el.type==='radio')el.checked=v.checked});}
 function fill(kind,x){const set=(suffix,val)=>{const el=document.getElementById(kind+'-'+suffix);if(el)el.value=val??''};
   const isOrg=x.type==='organisation'||x.type==='contact';
   set('customer-select',x.customerId||'');set('customer-type',isOrg?'organisation':'individual');
   set('organisation-name',isOrg?(x.organisation||x.company||(x.type==='organisation'?x.name:'')):'');
   set('contact-name',x.type==='organisation'?'':(x.name||''));set('contact-email',x.type==='organisation'?'':(x.email||''));set('contact-phone',x.type==='organisation'?'':(x.phone||''));
   if(window.toggleBookingCustomerTypeBV175)window.toggleBookingCustomerTypeBV175(kind);
   const badge=document.getElementById(kind+'-customer-selected');if(badge)badge.textContent=x.type==='organisation'?x.name+' selected · choose a contact or enter a new one':(x.name+' · '+(x.organisation||'Individual'));
   if(window.refreshBookingLocationsBV177)window.refreshBookingLocationsBV177(kind);
 }
 window.cancelBookingContactPickerBV178=function(){restore();savedForm=null;};
 window.openCustomerContactPickerBV172=function(kind){activeKind=kind;savedForm=capture();if(typeof originalPicker==='function')originalPicker(kind);const cancel=body()?.querySelector('button[onclick=\"closeModal()\"]');if(cancel)cancel.onclick=window.cancelBookingContactPickerBV178;};
 window.chooseCustomerContactBV172=function(kind,index){
   const x=window._custPickerResultsBV172?.[index];if(!x)return;
   if(x.type==='organisation'){
     activeKind=kind;const contacts=Array.isArray(x.contacts)?x.contacts:[];window._bv178PendingOrg=x;
     const host=body();if(!host)return;
     host.innerHTML=`<div class="section-head"><h2 style="margin:0">${esc(x.name)}</h2><button type="button" class="secondary" onclick="cancelBookingContactPickerBV178()">Cancel</button></div><p class="small muted">Choose a saved contact for this organisation, or enter a new contact.</p><div class="cust-picker-results">${contacts.map((c,i)=>`<button type="button" class="cust-card-person" onclick="chooseCustomerContactBV178(${i})"><span class="cust-card-mini-avatar">${esc((c.name||'•').slice(0,2))}</span><span><b>${esc(c.name)}</b><small>${esc(c.role||'Contact')}${c.phone?' · '+esc(c.phone):''}</small></span><span class="cust-card-arrow">›</span></button>`).join('')||'<div class="cust-picker-empty">No saved contacts yet.</div>'}</div><button type="button" class="secondary" style="width:100%;margin-top:12px" onclick="useOrganisationNewContactBV178()">Use organisation and enter a new contact</button>`;
     window._bv178PendingContacts=contacts;return;
   }
   restore();fill(kind,x);savedForm=null;
 };
 window.chooseCustomerContactBV178=function(index){const x=window._bv178PendingContacts?.[index];if(!x)return;restore();fill(activeKind,{...x,type:'contact',organisation:window._bv178PendingOrg?.name||x.organisation,company:window._bv178PendingOrg?.name||x.company,customerId:window._bv178PendingOrg?.customerId||x.customerId});savedForm=null;};
 window.useOrganisationNewContactBV178=function(){const x=window._bv178PendingOrg;if(!x)return;restore();fill(activeKind,x);const name=document.getElementById(activeKind+'-contact-name');if(name){name.value='';name.focus()}const badge=document.getElementById(activeKind+'-customer-selected');if(badge)badge.textContent=x.name+' · enter a new contact';savedForm=null;};
})();
