(function(){
'use strict';
const KEY='backstage_theme_palette_v1';
const THEMES=[
{id:'copper',name:'Black & Copper',accent:'#B87542',description:'Warm, premium copper accents on deep charcoal.'},
{id:'silver',name:'Black & Silver',accent:'#AEB7C2',description:'Cool metallic silver with a crisp industrial finish.'},
{id:'gold',name:'Black & Gold',accent:'#C6A04A',description:'Rich gold accents with a confident, classic feel.'},
{id:'blue',name:'Black & Blue',accent:'#4D83C7',description:'Professional blue highlights with a modern technical feel.'},
{id:'red',name:'Black & Red',accent:'#B84A4A',description:'Bold red accents for a strong, high-contrast look.'}
];
function current(){try{return localStorage.getItem(KEY)||'copper';}catch(e){return 'copper';}}
function apply(id){
 const theme=THEMES.find(x=>x.id===id)||THEMES[0];
 document.body.dataset.bsPalette=theme.id;
 try{localStorage.setItem(KEY,theme.id);}catch(e){}
 document.querySelectorAll('#settings .bs-theme-card').forEach(card=>{
  const selected=card.dataset.theme===theme.id;
  card.classList.toggle('selected',selected);
  const btn=card.querySelector('button');
  if(btn){btn.textContent=selected?'✓ Selected':'Use this theme';btn.setAttribute('aria-pressed',selected?'true':'false');}
 });
 const meta=document.querySelector('meta[name="theme-color"]');
 if(meta){meta.setAttribute('content',document.body.classList.contains('light-theme')?'#f4f1ec':'#11100f');}
}
window.selectBackstageTheme=apply;
window.renderBackstageSettings=function(){
 const el=document.getElementById('settings');if(!el)return;
 const light=document.body.classList.contains('light-theme');
 el.innerHTML='<div class="bs-settings-wrap"><div class="bs-settings-head"><h1>Settings</h1><p>Personalise the look and feel of Backstage.</p></div><div class="bs-settings-section"><div class="bs-mode-row"><div><strong>Display mode</strong><p>Choose light or dark mode. Your choice is saved on this device.</p></div><button class="secondary" type="button" onclick="toggleBackstageDisplayMode()">'+(light?'☾ Switch to dark':'☀ Switch to light')+'</button></div></div><h2 style="font-size:19px;margin:22px 0 12px">Choose your theme</h2><div class="bs-theme-grid">'+THEMES.map(t=>'<article class="bs-theme-card" data-theme="'+t.id+'"><div class="bs-theme-preview" style="--preview-accent:'+t.accent+'"><div class="bs-theme-preview-bar"><span>B &nbsp; BACKSTAGE</span><span>◉</span></div><div class="bs-theme-preview-panels"><span></span><span></span><span></span></div><div class="bs-theme-preview-accent"></div></div><div class="bs-theme-info"><h3>'+t.name+'</h3><p>'+t.description+'</p><button type="button" onclick="selectBackstageTheme(\''+t.id+'\')">Use this theme</button></div></article>').join('')+'</div><div class="bs-settings-section"><strong>Theme preferences</strong><p style="color:var(--bs-muted);font-size:13px;margin:6px 0 0">Your selected accent theme and display mode are stored locally on this device. Changing themes will not alter jobs, equipment or other app data.</p></div></div>';
 apply(current());
};
window.toggleBackstageDisplayMode=function(){
 const light=document.body.classList.toggle('light-theme');
 try{localStorage.setItem('backstage_theme_mode_v1',light?'light':'dark');}catch(e){}
 const control=document.getElementById('themeFaderControl');
 if(control){control.dataset.mode=light?'light':'dark';const label=control.querySelector('.tf-mode');if(label)label.textContent=light?'DAY':'NIGHT';}
 const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute('content',light?'#f4f1ec':'#11100f');
 if(document.getElementById('settings')&&!document.getElementById('settings').classList.contains('hidden'))window.renderBackstageSettings();
};
function init(){
 let mode='dark';try{mode=localStorage.getItem('backstage_theme_mode_v1')||'dark';}catch(e){}
 document.body.classList.toggle('light-theme',mode==='light');
 apply(current());
 const observer=new MutationObserver(()=>apply(current()));
 observer.observe(document.body,{attributes:true,attributeFilter:['class']});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();