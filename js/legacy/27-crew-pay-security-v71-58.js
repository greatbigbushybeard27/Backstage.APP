/* V71.58 security: hourly pay rates are Director-managed, not crew-editable. */
(function(){
 const oldOpen=window.openWageSetup;window.openWageSetup=function(){if(!(typeof isDirector==='function'&&isDirector()))return alert('Hourly rates are managed by a Director.');return oldOpen.apply(this,arguments)};
 const oldSave=window.saveWageSetup;window.saveWageSetup=function(){if(!(typeof isDirector==='function'&&isDirector()))return alert('Hourly rates are managed by a Director.');return oldSave.apply(this,arguments)};
 const oldSave51=window.saveWageSetupV51;window.saveWageSetupV51=function(){if(!(typeof isDirector==='function'&&isDirector()))return alert('Hourly rates are managed by a Director.');return oldSave51.apply(this,arguments)};
 const oldProfile=window.openCrewProfile;window.openCrewProfile=function(){const r=oldProfile.apply(this,arguments);if(!(typeof isDirector==='function'&&isDirector()))document.querySelectorAll('.profile-gear').forEach(x=>x.remove());return r;};
})();
