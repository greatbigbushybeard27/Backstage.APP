/* Backstage diagnostic catcher: reports JavaScript failures in a readable on-screen panel. */
(function(){
  if(window.__backstageDiagnosticsBV171)return;
  window.__backstageDiagnosticsBV171=true;
  var pending=[], panel=null, count=0;
  function show(item){
    count++;
    if(!document.body){pending.push(item);return;}
    if(!panel){
      panel=document.createElement('div');
      panel.id='backstage-error-panel-bv171';
      panel.style.cssText='position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:16px;font:14px system-ui,sans-serif;color:#f8fafc';
      var card=document.createElement('div');
      card.style.cssText='width:min(680px,100%);max-height:85vh;overflow:auto;background:#17231d;border:2px solid #d97706;border-radius:14px;padding:18px;box-shadow:0 12px 50px #0009';
      var heading=document.createElement('h2');heading.textContent='Backstage has detected an error';heading.style.cssText='margin:0 0 8px;color:#fff;font-size:19px';
      var intro=document.createElement('p');intro.textContent='Please take a screenshot of this message and send it to ChatGPT. The details below should help identify what went wrong.';intro.style.cssText='margin:0 0 12px;color:#d1d5db;line-height:1.45';
      var details=document.createElement('pre');details.id='backstage-error-details-bv171';details.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;background:#0b120e;color:#fca5a5;padding:12px;border-radius:8px;font:12px/1.45 ui-monospace,monospace;max-height:45vh;overflow:auto;margin:0 0 14px';
      var buttons=document.createElement('div');buttons.style.cssText='display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap';
      var close=document.createElement('button');close.type='button';close.textContent='Close';close.style.cssText='padding:10px 18px;border:0;border-radius:8px;background:#d1d5db;color:#111;font-weight:700';close.onclick=function(){panel.style.display='none';};
      var copy=document.createElement('button');copy.type='button';copy.textContent='Copy error details';copy.style.cssText='padding:10px 18px;border:0;border-radius:8px;background:#2f6849;color:white;font-weight:700';copy.onclick=function(){var t=details.textContent;if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t).then(function(){copy.textContent='Copied';}).catch(function(){copy.textContent='Please screenshot';});}else{copy.textContent='Please screenshot';}};
      buttons.appendChild(close);buttons.appendChild(copy);card.appendChild(heading);card.appendChild(intro);card.appendChild(details);card.appendChild(buttons);panel.appendChild(card);document.body.appendChild(panel);
    }
    panel.style.display='flex';
    var details=document.getElementById('backstage-error-details-bv171');
    var text='Error '+count+': '+item.message;
    if(item.source)text+='\nFile: '+item.source;
    if(item.line)text+='\nLine: '+item.line+(item.column?':'+item.column:'');
    if(item.stack)text+='\n\nStack:\n'+item.stack;
    details.textContent=(details.textContent?details.textContent+'\n\n--------------------\n\n':'')+text;
  }
  window.addEventListener('error',function(e){
    if(e&&e.message)show({message:e.message,source:e.filename||'',line:e.lineno||'',column:e.colno||'',stack:e.error&&e.error.stack||''});
  });
  window.addEventListener('unhandledrejection',function(e){
    var r=e&&e.reason, msg=(r&&(r.message||String(r)))||'Unhandled promise rejection';
    show({message:'Unhandled promise rejection: '+msg,stack:r&&r.stack||''});
  });
  function flush(){while(pending.length)show(pending.shift());}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',flush,{once:true});else flush();
})();
