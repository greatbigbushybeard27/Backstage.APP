/* Lazy module loader used by the Backstage Builder as modules become independent. */
(function (global) {
  'use strict';
  const loaded = new Map();
  function loadStyle(url) {
    if ([...document.querySelectorAll('link[rel="stylesheet"]')].some(link => link.href.endsWith(url))) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet'; link.href = url;
      link.onload = resolve; link.onerror = () => reject(new Error(`Could not load module stylesheet: ${url}`));
      document.head.appendChild(link);
    });
  }
  function loadScript(url) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url; script.async = true;
      script.onload = resolve; script.onerror = () => reject(new Error(`Could not load module script: ${url}`));
      document.head.appendChild(script);
    });
  }
  global.BackstageModuleLoader = {
    async load(id, manifest) {
      if (loaded.has(id)) return loaded.get(id);
      const task = (async () => {
        for (const dependency of (manifest.dependencies || [])) {
          if (!global.BackstageModules?.isEnabled(dependency)) throw new Error(`Module ${id} requires ${dependency}`);
        }
        for (const style of (manifest.styles || [])) await loadStyle(style);
        for (const script of (manifest.scripts || [])) await loadScript(script);
        return { id, loaded: true };
      })();
      loaded.set(id, task);
      try { return await task; } catch (error) { loaded.delete(id); throw error; }
    },
    isLoaded(id) { return loaded.has(id); }
  };
})(window);
