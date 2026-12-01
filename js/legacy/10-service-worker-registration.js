if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
if(isLoginRequired()&&!loggedIn())setTimeout(showLoginOverlay,0);
