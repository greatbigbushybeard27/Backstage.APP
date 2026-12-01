/* BV1 consolidated Crew Management workspace and navigation safeguards. */
(function(){
  'use strict';
  function director(){ return typeof isDirector==='function' && isDirector(); }
  window.renderCrewManagementPage = function(){
    const el=document.getElementById('crewManagement');
    if(!el)return;
    if(!director()){
      el.innerHTML='<div class="card"><h2>🔒 Crew Management</h2><p class="muted">This area is restricted to Director accounts. Crew Calendar remains available from the main menu.</p></div>';
      return;
    }
    el.innerHTML=`
      <div class="card">
        <div class="section-head"><div><h2 style="margin:0">👥 Crew Management</h2><div class="muted">All crew administration in one place.</div></div></div>
        <div class="v757-section-label">Crew records</div>
        <div class="create-grid">
               <div class="create-card"><div class="create-icon">📁</div><h3>Regular Crew Profiles</h3><p>Manage crew details, documents, qualifications and expiry dates.</p><button onclick="openRegularCrewRecords()">Open Crew Profiles</button></div>
          <div class="create-card"><div class="create-icon">🦺</div><h3>Part Time Crew</h3><p>Manage casual crew inductions, acknowledgements and induction links.</p><button onclick="openCasualCrewManagement()">Open Part Time Crew</button></div>
          <div class="create-card"><div class="create-icon">⏱️</div><h3>Crew Hours</h3><p>Review timesheets, approve hours and export records.</p><button onclick="openAdminHours()">Open Crew Hours</button></div>
        </div>
        <div class="v757-section-label">Requests and staffing</div>
        <div class="create-grid">
          <div class="create-card"><div class="create-icon">📣</div><h3>Request Crew</h3><p>Publish a dated shift or request crew for an existing job.</p><button onclick="staffRequestForm()">＋ Request Crew</button></div>
          <div class="create-card"><div class="create-icon">🗂️</div><h3>Manage Requests</h3><p>Review accepted crew, adjust requests and close or reopen shifts.</p><button onclick="openCrewRequestManagerV748()">Manage Requests</button></div>
        </div>
        <div class="v757-section-label">Access and settings</div>
        <div class="create-grid">
          
        </div>
      </div>`;
  };
  window.openCrewManagementHub=function(){
    if(!director()){alert('Crew Management is restricted to Director accounts.');return;}
    if(typeof showPage==='function')showPage('crewManagement');
  };
})();
