(function(){
'use strict';
const URL='https://rureibybwgqyzulvicnl.supabase.co',KEY='sb_publishable_8Hvr3IydxMhLrBJNt8h7CA_EQPvHGgk',B='krakon_active_business_id',U='krakon_active_user_id';
const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function mount(){if($('krakonAuthGate'))return;let e=document.createElement('div');e.id='krakonAuthGate';e.innerHTML='<div class="ka-wrap"><div class="ka-brand"><div class="ka-mark">K</div><div><strong>KRAKON</strong><small>EVENT OPERATIONS PLATFORM</small></div></div><section class="ka-card"><div class="ka-kicker">SECURE WORKSPACE ACCESS</div><h1 id="kaTitle">Welcome back.</h1><p id="kaIntro">Sign in to access your business operations.</p><div id="kaMessage" class="ka-message" role="status"></div><form id="kaLogin"><label>Email address<input id="kaEmail" type="email" autocomplete="username" required></label><label>Password<input id="kaPassword" type="password" autocomplete="current-password" required></label><button id="kaSubmit">Sign in to KRAKON</button></form><div id="kaBusinesses" hidden></div><button id="kaSignOut" class="ka-secondary" hidden>Sign out</button><p class="ka-foot">Secure access to your KRAKON workspace.</p></section></div>';document.body.appendChild(e)}
function msg(s,err){$('kaMessage').textContent=s||'';$('kaMessage').className='ka-message'+(err?' error':'')}
function show(){mount();$('krakonAuthGate').style.display='grid'}
function loginView(){$('kaTitle').textContent='Welcome back.';$('kaIntro').textContent='Sign in to access your business operations.';$('kaLogin').hidden=false;$('kaBusinesses').hidden=true;$('kaSignOut').hidden=true}
async function start(){
 show();if(!window.supabase?.createClient){msg('Secure sign-in could not load. Refresh and try again.',true);return}
 const client=window.supabase.createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});window.krakonAuthClient=client;
 async function chooseWorkspace(session){
  msg('Checking your business access…');
  const {data,error}=await client.from('krakon_business_memberships').select('business_id,status,krakon_businesses(id,name,registration_country,default_currency,timezone)').eq('user_id',session.user.id).eq('status','active');
  if(error)throw error;
  const businesses=(data||[]).map(x=>x.krakon_businesses).filter(Boolean);
  $('kaLogin').hidden=true;$('kaBusinesses').hidden=false;$('kaSignOut').hidden=false;
  if(!businesses.length){sessionStorage.removeItem(B);sessionStorage.setItem(U,session.user.id);$('kaTitle').textContent='No workspace access yet';$('kaIntro').textContent='This account has no active business membership.';$('kaBusinesses').innerHTML='<p class="ka-help">Ask a business owner to invite this email, or open business setup to register a workspace.</p><a class="ka-link" href="./setup/">Open business setup</a>';return}
  $('kaTitle').textContent='Choose your workspace';$('kaIntro').textContent='Select the business you want to work in.';
  $('kaBusinesses').innerHTML=businesses.map(b=>'<button type="button" class="ka-business" data-id="'+esc(b.id)+'"><strong>'+esc(b.name||'Business')+'</strong><small>'+esc(b.registration_country||'')+' · '+esc(b.default_currency||'')+' · '+esc(b.timezone||'')+'</small></button>').join('');
  $('kaBusinesses').querySelectorAll('[data-id]').forEach(btn=>btn.addEventListener('click',()=>{sessionStorage.setItem(B,btn.dataset.id);sessionStorage.setItem(U,session.user.id);location.reload()}));
  msg('Signed in as '+session.user.email);
 }
 $('kaLogin').addEventListener('submit',async e=>{e.preventDefault();$('kaSubmit').disabled=true;msg('Signing in…');try{const {data,error}=await client.auth.signInWithPassword({email:$('kaEmail').value.trim(),password:$('kaPassword').value});if(error)throw error;sessionStorage.removeItem(B);await chooseWorkspace(data.session)}catch(err){msg(err.message||'Sign-in failed.',true)}finally{$('kaSubmit').disabled=false}});
 $('kaSignOut').addEventListener('click',async()=>{await client.auth.signOut();sessionStorage.removeItem(B);sessionStorage.removeItem(U);loginView();msg('You have been signed out.')});
 client.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT'){sessionStorage.removeItem(B);sessionStorage.removeItem(U);if(window.KrakonIdentity){location.reload();return}show();loginView()}});
 try{
  const {data,error}=await client.auth.getSession();if(error)throw error;
  if(!data.session){sessionStorage.removeItem(B);sessionStorage.removeItem(U);loginView();return}
  if(sessionStorage.getItem(U)!==data.session.user.id)sessionStorage.removeItem(B);
  const id=sessionStorage.getItem(B);
  if(!id||sessionStorage.getItem(U)!==data.session.user.id){await chooseWorkspace(data.session);return}
  $('kaLogin').hidden=true;$('kaSignOut').hidden=false;$('kaTitle').textContent='Opening your workspace';$('kaIntro').textContent='Loading your latest records.';msg('');
  const opened=await window.KrakonApp.start({client,session:data.session,businessId:id});
  if(!opened){sessionStorage.removeItem(B);await chooseWorkspace(data.session);return}
  $('krakonAuthGate').style.display='none';document.body.dataset.krakonBusinessId=id;document.body.dataset.krakonUserId=data.session.user.id;
 }catch(err){loginView();msg(err.message||'Unable to verify workspace access.',true)}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();