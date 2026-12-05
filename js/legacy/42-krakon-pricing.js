/* KRAKON Pricing & Rate Cards foundation.
 * Uses the existing local app data store. VAT settings are configurable and default off.
 * Invoice documents will consume immutable price/tax snapshots in the next phase.
 */
(function (global) {
  'use strict';
  const KEY = 'krakonPricing';
  const style=document.createElement('style');
  style.id='krakon-pricing-styles';
  style.textContent=`
  .kr-pricing-page{display:grid;gap:16px;max-width:1200px;margin:0 auto}
  .kr-pricing-kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
  .kr-pricing-kpis>div{background:var(--bs-panel, #202020);border:1px solid var(--bs-border,#393939);border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:5px}
  .kr-pricing-kpis b{font-size:23px;color:var(--bs-text,#fff)}.kr-pricing-kpis span,.kr-rate-row small{font-size:12px;color:var(--bs-muted,#999)}
  .kr-rate-table{width:100%;overflow-x:auto}.kr-rate-head,.kr-rate-row{display:grid;grid-template-columns:minmax(170px,2fr) 85px repeat(3,minmax(75px,.8fr)) 85px 65px;gap:10px;align-items:center;min-width:760px;padding:12px;border-bottom:1px solid var(--bs-border,#393939)}
  .kr-rate-head{font-size:10px;letter-spacing:.08em;color:var(--bs-muted,#999);font-weight:700}.kr-rate-row>div{display:flex;flex-direction:column;gap:4px}.kr-rate-row>span{font-size:13px}.kr-rate-row small{line-height:1.4}.kr-edit{padding:7px 10px}
  .kr-search{max-width:230px}.kr-vat-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.kr-vat-grid label,.kr-pricing-form label{display:flex;flex-direction:column;gap:6px;font-size:13px;color:var(--bs-muted,#aaa)}.kr-vat-grid input,.kr-pricing-form input,.kr-pricing-form select,.kr-pricing-form textarea{width:100%;box-sizing:border-box}.kr-vat-toggle{grid-column:1/-1;flex-direction:row!important;align-items:center}.kr-vat-toggle input{width:auto}.kr-vat-state{font-size:12px;border:1px solid var(--bs-border,#444);border-radius:20px;padding:6px 10px;color:var(--bs-muted,#aaa)}.kr-wide{grid-column:1/-1}
  @media(max-width:650px){.kr-pricing-kpis{grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}.kr-pricing-kpis>div{padding:11px}.kr-pricing-kpis b{font-size:17px}.kr-pricing-kpis span{font-size:10px}.kr-vat-grid{grid-template-columns:1fr}.kr-search{max-width:100%;width:100%}.kr-pricing-page .section-head{align-items:flex-start;flex-wrap:wrap}}
  body.light-theme .kr-pricing-kpis>div{background:var(--bs-panel,#fff);border-color:var(--bs-border,#ddd)}
  `;
  document.head.appendChild(style);

  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = value => '£' + (Number(value) || 0).toFixed(2);
  function state() {
    data[KEY] = data[KEY] && typeof data[KEY] === 'object' ? data[KEY] : {};
    const p = data[KEY];
    p.currency = p.currency || 'GBP';
    p.vat = Object.assign({ enabled:false, registrationNumber:'', standardRate:20, reducedRate:5, effectiveDate:'' }, p.vat || {});
    p.rates = Array.isArray(p.rates) ? p.rates : [];
    p.categories = Array.isArray(p.categories) ? p.categories : ['Equipment','Dry Hire','Labour','Transport','Services','Other'];
    return p;
  }
  function canManage() { return typeof global.isDirector !== 'function' || global.isDirector(); }
  function persist() { if (typeof global.save === 'function') global.save(); }
  function rateForm(id) {
    const p=state(), r=p.rates.find(x=>String(x.id)===String(id)) || {id:'',name:'',category:'Equipment',unit:'day',dayRate:'',weekRate:'',weekendRate:'',vatCode:'standard',description:'',active:true};
    const categories=p.categories.map(c=>'<option '+(r.category===c?'selected':'')+'>'+esc(c)+'</option>').join('');
    const vatOptions=[['standard','Standard rate'],['reduced','Reduced rate'],['zero','Zero rated'],['exempt','VAT exempt']].map(([v,l])=>'<option value="'+v+'" '+(r.vatCode===v?'selected':'')+'>'+l+'</option>').join('');
    openModal('<div class="kr-pricing-form"><h2>'+(id?'Edit rate':'Add a rate')+'</h2><div class="kh-form-grid"><label>Item / service name<input id="krRateName" maxlength="100" value="'+esc(r.name)+'" placeholder="e.g. 12ft speaker stack"></label><label>Category<select id="krRateCategory">'+categories+'</select></label><label>Charging unit<select id="krRateUnit">'+[['day','Per day'],['week','Per week'],['weekend','Per weekend'],['each','Per item'],['hour','Per hour'],['fixed','Fixed charge']].map(([v,l])=>'<option value="'+v+'" '+(r.unit===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label><label>VAT treatment<select id="krRateVat">'+vatOptions+'</select></label><label>Daily rate (£)<input id="krRateDay" type="number" min="0" step=".01" value="'+esc(r.dayRate)+'"></label><label>Weekly rate (£)<input id="krRateWeek" type="number" min="0" step=".01" value="'+esc(r.weekRate)+'"></label><label>Weekend rate (£)<input id="krRateWeekend" type="number" min="0" step=".01" value="'+esc(r.weekendRate)+'"></label><label class="kr-wide">Description / notes<textarea id="krRateDescription" rows="2">'+esc(r.description)+'</textarea></label></div><div class="actions"><button onclick="krakonSaveRate(\''+esc(r.id)+'\')">Save rate</button><button class="secondary" onclick="closeModal()">Cancel</button></div></div>');
  }
  function render() {
    const host=document.getElementById('pricing'); if(!host)return;
    const p=state(), editable=canManage(), rates=p.rates.filter(r=>r.active!==false);
    const total=rates.length, cats=[...new Set(rates.map(r=>r.category))].length;
    host.innerHTML='<div class="kr-pricing-page"><div class="section-head"><div><h1>Pricing &amp; Rate Cards</h1><p class="muted">One central price book for Dry Hire, jobs, labour and services.</p></div>'+(editable?'<button onclick="krakonOpenRateForm()">＋ Add rate</button>':'')+'</div><div class="kr-pricing-kpis"><div><b>'+total+'</b><span>Active rates</span></div><div><b>'+cats+'</b><span>Categories</span></div><div><b>'+(p.vat.enabled?'Enabled':'Not enabled')+'</b><span>VAT configuration</span></div></div><div class="card"><div class="section-head"><div><h2>Rate card</h2><p class="muted">Prices are stored centrally. Future quotes and invoices will preserve the price and tax values used when they are created.</p></div><input id="krRateSearch" class="kr-search" placeholder="Search rates…" oninput="krakonFilterRates()"></div><div id="krRateRows">'+rateRows(rates,editable)+'</div></div><div class="card kr-vat-card"><div class="section-head"><div><h2>VAT settings</h2><p class="muted">Configure tax treatment now. VAT is off by default and will only be applied when enabled.</p></div><span class="kr-vat-state">'+(p.vat.enabled?'VAT enabled':'VAT disabled')+'</span></div>'+(editable?'<div class="kr-vat-grid"><label class="kr-vat-toggle"><input id="krVatEnabled" type="checkbox" '+(p.vat.enabled?'checked':'')+'> Business is VAT registered / charging VAT</label><label>VAT registration number<input id="krVatNumber" value="'+esc(p.vat.registrationNumber)+'" placeholder="Optional"></label><label>Standard rate (%)<input id="krVatStandard" type="number" min="0" max="100" step=".01" value="'+Number(p.vat.standardRate)+'"></label><label>Reduced rate (%)<input id="krVatReduced" type="number" min="0" max="100" step=".01" value="'+Number(p.vat.reducedRate)+'"></label><label>Effective from<input id="krVatDate" type="date" value="'+esc(p.vat.effectiveDate)+'"></label></div><div class="actions"><button onclick="krakonSaveVat()">Save VAT settings</button></div>':'<p class="muted">VAT settings are restricted to directors.</p>')+'</div></div>';
    if(!editable){const f=host.querySelectorAll('button');f.forEach(b=>b.remove());}
  }
  function rateRows(rates,editable) {
    if(!rates.length)return '<div class="empty">No rates added yet. Add your first equipment, labour or service rate.</div>';
    return '<div class="kr-rate-table"><div class="kr-rate-head"><span>ITEM / CATEGORY</span><span>UNIT</span><span>DAY</span><span>WEEK</span><span>WEEKEND</span><span>VAT</span><span></span></div>'+rates.map(r=>'<div class="kr-rate-row"><div><b>'+esc(r.name)+'</b><small>'+esc(r.category)+(r.description?' · '+esc(r.description):'')+'</small></div><span>'+esc(r.unit)+'</span><span>'+money(r.dayRate)+'</span><span>'+money(r.weekRate)+'</span><span>'+money(r.weekendRate)+'</span><span>'+esc(r.vatCode||'standard')+'</span><span>'+(editable?'<button class="secondary kr-edit" onclick="krakonOpenRateForm(\''+esc(r.id)+'\')">Edit</button>':'')+'</span></div>').join('')+'</div>';
  }
  global.renderKrakonPricing=render;
  global.krakonOpenRateForm=rateForm;
  global.krakonSaveRate=function(id){
    if(!canManage())return alert('Director access required.');
    const p=state(), name=document.getElementById('krRateName')?.value.trim();
    if(!name)return alert('Enter an item or service name.');
    const num=id=>{const v=document.getElementById(id)?.value;if(v===''||v==null)return 0;const n=Number(v);return Number.isFinite(n)&&n>=0?n:null};
    const day=num('krRateDay'),week=num('krRateWeek'),weekend=num('krRateWeekend');
    if(day===null||week===null||weekend===null)return alert('Rates must be zero or a positive amount.');
    const record={id:id||('rate_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,7)),name,category:document.getElementById('krRateCategory').value,unit:document.getElementById('krRateUnit').value,vatCode:document.getElementById('krRateVat').value,dayRate:day,weekRate:week,weekendRate:weekend,description:document.getElementById('krRateDescription').value.trim(),active:true,updatedAt:new Date().toISOString()};
    const at=p.rates.findIndex(x=>String(x.id)===String(id));if(at>=0)p.rates[at]=Object.assign({},p.rates[at],record);else p.rates.push(record);
    persist();closeModal();render();
  };
  global.krakonSaveVat=function(){
    if(!canManage())return alert('Director access required.');
    const p=state(), standard=Number(document.getElementById('krVatStandard').value),reduced=Number(document.getElementById('krVatReduced').value);
    if(!Number.isFinite(standard)||!Number.isFinite(reduced)||standard<0||standard>100||reduced<0||reduced>100)return alert('VAT rates must be between 0 and 100%.');
    p.vat={enabled:document.getElementById('krVatEnabled').checked,registrationNumber:document.getElementById('krVatNumber').value.trim(),standardRate:standard,reducedRate:reduced,effectiveDate:document.getElementById('krVatDate').value};
    persist();render();
  };
  global.krakonFilterRates=function(){
    const q=(document.getElementById('krRateSearch')?.value||'').toLowerCase(),p=state();
    const rows=p.rates.filter(r=>r.active!==false&&[r.name,r.category,r.description].join(' ').toLowerCase().includes(q));
    const target=document.getElementById('krRateRows');if(target)target.innerHTML=rateRows(rows,canManage());
  };
})(window);
