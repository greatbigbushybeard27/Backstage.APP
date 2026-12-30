/* Backstage PWA recovery worker.
 * Network-first while online, cached fallback offline, and scoped cache cleanup.
 * Adds visible startup diagnostics so standalone-app failures are not silently black.
 */
const CACHE_NAME = 'krakon-pwa-cloud-v3';
const CORE = [
  "./index.html",
  "./core/module-registry.js",
  "./core/cloud-records.js",
  "./core/cloud-sync.js",
  "./core/cloud-app.js",
  "./core/cloud-team.js",
  "./assets/vendor/supabase.js",
  "./assets/vendor/qrcode-generator.js",
  "./builder/module-loader.js",
  "./js/legacy/00-date-format.js",
  "./js/legacy/01-diagnostics.js",
  "./js/legacy/03-main-application.js",
  "./js/legacy/04-legacy-feature-layer-v51.js",
  "./js/legacy/05-expense-claims-v56.js",
  "./js/legacy/06-marquee-compatibility.js",
  "./js/legacy/07-stock-ui-v58-7.js",
  "./js/legacy/10-service-worker-registration.js",


  "./js/legacy/13-hire-date-range.js",
  "./js/legacy/14-theme-and-navigation.js",
  "./js/legacy/15-crew-calendar-v71-28.js",
  "./js/legacy/16-crew-scheduling-v71-29.js",
  "./js/legacy/17-crew-booking-resolver-v71-52.js",
  "./js/legacy/18-crew-roster-v71-46.js",
  "./js/legacy/19-crew-scheduling-guards-v71-59.js",
  "./js/legacy/20-crew-calendar-actions-v71-48.js",
  "./js/legacy/21-crew-management-hub-v71-57.js",

  "./js/legacy/23-job-card-view-v62.js",
  "./js/legacy/24-crew-roster-controls-v71-47.js",
  "./js/legacy/25-crew-roster-controller-v71-53.js",
  "./js/legacy/26-crew-profiles-v71-58.js",
  "./js/legacy/27-crew-pay-security-v71-58.js",
  "./js/legacy/29-crew-workspace.js",
  "./js/legacy/30-icon-renderer.js",
  "./js/legacy/31-menu-controls.js",
  "./js/legacy/32-crew-workspace-runtime.js",
  "./js/legacy/33-hire-and-vehicle-management.js",
  "./js/legacy/34-customer-picker.js",
  "./js/legacy/35-customer-picker-fix.js",
  "./js/legacy/40-theme-settings.js",
  "./js/legacy/41-role-permissions.js",
  "./js/legacy/42-krakon-pricing.js",
  "./js/legacy/42-krakon-auth-gate.js",
  "./enhanced-pay-rates.js",
  "./equipment-profiles.js",
  "./equipment-qr-labels.js",
  "./manifest.webmanifest",
  "./assets/krakon-emblem.svg",
  "./assets/krakon-wordmark-dark.svg",
  "./assets/krakon-wordmark-light.svg",
  ];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(CORE.map(async url => {
      const response = await fetch(new Request(url, { cache: 'reload' }));
      if (response.ok) await cache.put(url, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => /^(backstage|krakon)-/.test(key) && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

function addBackstageScripts(html) {
  const scripts = [];
  if (!html.includes('equipment-profiles.js')) {
    scripts.push('<script src="./equipment-profiles.js"></script>');
  }
  if (!html.includes('42-krakon-pricing.js')) {
    scripts.push('<script src="./js/legacy/42-krakon-pricing.js?v=1.0.0"></script>');
  }
  if (!html.includes('equipment-qr-labels.js')) {
    scripts.push('<script src="./equipment-qr-labels.js"></script>');
  }
  if (!html.includes('enhanced-pay-rates.js')) {
    scripts.push('<script src="./enhanced-pay-rates.js?v=71.80"></script>');
  }
  const diagnostic = `<script>
  (function(){
    function show(message, source, line){
      if(document.getElementById('backstage-startup-diagnostic')) return;
      var panel=document.createElement('pre');
      panel.id='backstage-startup-diagnostic';
      panel.style.cssText='position:fixed;z-index:2147483647;inset:12px;padding:18px;overflow:auto;white-space:pre-wrap;background:#210d0d;color:#fff;border:2px solid #d66;border-radius:12px;font:14px/1.5 monospace';
      panel.textContent='Backstage could not finish starting.\\n\\n'+message+(source?'\\n\\n'+source+(line?':'+line:''):'')+'\\n\\nPlease send this message to support. Your saved data has not been cleared.';
      (document.body||document.documentElement).appendChild(panel);
    }
    // Only while starting: a dropped connection later must not cover the app.
    var starting=true;window.addEventListener('load',function(){setTimeout(function(){starting=false},3000)});
    window.addEventListener('error',function(e){if(starting)show(e.message||'A script or resource failed to load',e.filename,e.lineno);});
    window.addEventListener('unhandledrejection',function(e){if(!starting||navigator.onLine===false)return;var r=e.reason;show(r&&r.message?r.message:String(r||'Unhandled promise rejection'));});
  })();
  </script>`;
  const instrumented = html.replace(/<head([^>]*)>/i, (match) => match + diagnostic);
  return instrumented.replace(/<\/body>/i, scripts.join('\n') + '\n</body>');
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const isDocument = request.mode === 'navigate' || url.pathname.endsWith('/index.html');

    try {
      const fresh = await fetch(request, { cache: 'no-store' });
      if (fresh && fresh.ok) {
        if (isDocument) {
          const cleanCopy = fresh.clone();
          cache.put(request, cleanCopy).catch(() => {});
          const type = fresh.headers.get('content-type') || '';
          if (!type.includes('text/html')) return fresh;
          const body = addBackstageScripts(await fresh.text());
          const headers = new Headers(fresh.headers);
          headers.delete('content-length');
          headers.delete('content-encoding');
          return new Response(body, { status: fresh.status, statusText: fresh.statusText, headers });
        }
        cache.put(request, fresh.clone()).catch(() => {});
      }
      return fresh;
    } catch (error) {
      // Scripts are precached without their ?v= suffix, and the app opens at "./".
      const cached = await caches.match(request) || await caches.match(request, { ignoreSearch: true })
        || (request.mode === 'navigate' && url.pathname === new URL('./', self.registration.scope).pathname ? await caches.match('./index.html') : undefined);
      if (cached) {
        if (!isDocument) return cached;
        const type = cached.headers.get('content-type') || '';
        if (!type.includes('text/html')) return cached;
        const body = addBackstageScripts(await cached.text());
        const headers = new Headers(cached.headers);
        headers.delete('content-length');
        headers.delete('content-encoding');
        return new Response(body, { status: cached.status, statusText: cached.statusText, headers });
      }
      return Response.error();
    }
  })());
});

self.addEventListener('push', event => {
  let payload = { title: 'Backstage', body: 'You have a new notification.', url: './' };
  try { if (event.data) payload = { ...payload, ...event.data.json() }; }
  catch (e) { try { payload.body = event.data?.text() || payload.body; } catch (_) {} }
  event.waitUntil(self.registration.showNotification(payload.title || 'Backstage', {
    body: payload.body || 'You have a new notification.',
    tag: payload.tag || 'backstage-' + Date.now(),
    data: { url: payload.url || './' },
    renotify: false
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || './', self.location.origin).href;
  event.waitUntil((async () => {
    const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clientsList) {
      if ('focus' in client) {
        await client.focus();
        if ('navigate' in client) await client.navigate(target);
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
