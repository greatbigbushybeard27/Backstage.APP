(function(){
 function syncMenuControls(){
  var open=document.body.classList.contains('backstage-menu-open');
  var trigger=document.getElementById('backstageMenuButton');
  if(trigger){trigger.style.setProperty('display',open?'none':'flex','important');trigger.style.setProperty('visibility',open?'hidden':'visible','important');trigger.style.setProperty('pointer-events',open?'none':'auto','important');}
  var head=document.querySelector('#backstageMenuDrawer .menu-drawer-head');
  var control=document.getElementById('themeFaderControl');
  var close=head&&head.querySelector('.menu-drawer-close');
  if(head&&control&&close&&control.parentElement!==head)head.insertBefore(control,close);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',syncMenuControls);else syncMenuControls();
 var bodyObserver=new MutationObserver(syncMenuControls);bodyObserver.observe(document.body,{attributes:true,attributeFilter:['class'],childList:true,subtree:true});
})();
