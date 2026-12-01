(function(){
  const key='backstage_theme_mode_v1';
  let collapseTimer=null;
  const isMobile=()=>window.matchMedia('(max-width: 600px)').matches;
  function setExpanded(expanded){
    const control=document.getElementById('themeFaderControl');if(!control)return;
    control.classList.toggle('tf-expanded',!!expanded);
    const compact=control.querySelector('.tf-compact');if(compact)compact.setAttribute('aria-expanded',expanded?'true':'false');
    if(isMobile()&&expanded)restartCollapseTimer();
    else if(!expanded&&collapseTimer){clearTimeout(collapseTimer);collapseTimer=null;}
  }
  function restartCollapseTimer(){
    if(collapseTimer)clearTimeout(collapseTimer);
    collapseTimer=setTimeout(()=>{if(isMobile())setExpanded(false);},3000);
  }
  function apply(mode){
    const light=mode==='light';
    document.body.classList.toggle('light-theme',light);
    const control=document.getElementById('themeFaderControl');
    if(control){control.dataset.mode=light?'light':'dark';control.setAttribute('aria-label',light?'Light theme selected':'Dark theme selected');const label=control.querySelector('.tf-mode');if(label)label.textContent=light?'DAY':'NIGHT';}
    const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute('content',light?'#f3f6f9':'#101713');
  }
  function init(){
    let mode='dark';try{mode=localStorage.getItem(key)||'dark';}catch(e){}
    const menuHead=document.querySelector('#backstageMenuDrawer .menu-drawer-head');
    if(menuHead){
      let control=document.getElementById('themeFaderControl');
      if(!control){
        control=document.createElement('div');control.id='themeFaderControl';control.dataset.mode=mode;
        control.innerHTML='<button type="button" class="tf-compact" aria-label="Open day/night theme control" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h10M4 17h13"/></svg></button><div class="tf-panel"><span class="tf-label">MODE</span><button type="button" class="tf-track" aria-label="Toggle day and night theme"><span class="tf-knob"></span></button><span class="tf-mode">'+(mode==='light'?'DAY':'NIGHT')+'</span></div>';
        const compact=control.querySelector('.tf-compact');
        compact.addEventListener('click',function(){if(!isMobile())return;setExpanded(!control.classList.contains('tf-expanded'));});
        const track=control.querySelector('.tf-track');
        const changeTheme=function(){const next=document.body.classList.contains('light-theme')?'dark':'light';try{localStorage.setItem(key,next);}catch(e){}apply(next);};
        track.addEventListener('click',changeTheme);
        control.addEventListener('pointerdown',()=>{});
        control.addEventListener('keydown',()=>{});
      }
      const close=menuHead.querySelector('.menu-drawer-close');
      if(close&&control.parentElement!==menuHead)menuHead.insertBefore(control,close);
    }
    apply(mode);
    const syncViewport=()=>{if(!isMobile()){setExpanded(false);if(collapseTimer){clearTimeout(collapseTimer);collapseTimer=null;}}};
    window.addEventListener('resize',syncViewport,{passive:true});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
