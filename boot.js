(() => {
  const root = document.documentElement;
  const startedAt = performance.now();
  const routeKey = 'jiyun-view-route-v1:' + location.pathname;
  const startupErrors = [];
  let phase = 'loading';
  let readyAt = null;
  let timeout;
  let resolveReady;
  const ready = new Promise(resolve => { resolveReady = resolve; });
  const node = id => document.getElementById(id);
  const currentPage = () => document.querySelector('.page.active')?.id;

  function rememberPage() {
    const page = currentPage();
    if (!page) return;
    try { if (sessionStorage.getItem(routeKey) !== page) sessionStorage.setItem(routeKey, page); } catch { /* Navigation still works without view preferences. */ }
  }
  function fail(message) {
    if (phase !== 'loading') return;
    phase = 'error';
    clearTimeout(timeout);
    root.classList.add('app-boot-error');
    if (node('app-loader-status')) node('app-loader-status').textContent = message;
    if (node('app-loader-title')) node('app-loader-title').textContent = '工作台暂时无法加载';
    if (node('app-loader-retry')) node('app-loader-retry').hidden = false;
    resolveReady({ phase });
  }
  window.addEventListener('error', event => {
    if (phase !== 'loading') return;
    const target = event.target;
    if (event instanceof ErrorEvent || target?.tagName === 'SCRIPT' || target?.tagName === 'LINK') {
      startupErrors.push(event.message || 'Required resource failed to load');
    }
  }, true);
  timeout = setTimeout(() => fail('加载超时，请重新加载。'), 12000);

  async function finish() {
    try {
      node('app-loader-retry')?.addEventListener('click', () => location.reload());
      if (!window.jiyunShell || !window.jiyunGeneralSettings || !window.jiyunQuickOrder || !document.querySelector('#pickup-outbound form')) {
        throw Error('Required modules are not ready');
      }
      if (startupErrors.length) throw Error('Startup script failed');

      // Restore only reloads; explicit deep links and normal first visits keep their own entry page.
      if (!location.hash && performance.getEntriesByType('navigation')[0]?.type === 'reload') {
        let previous;
        try { previous = sessionStorage.getItem(routeKey); } catch { /* Optional UI preference. */ }
        if (previous && document.getElementById(previous)?.classList.contains('page')) window.showPage(previous);
      }
      await Promise.all([
        document.fonts?.ready || Promise.resolve(),
        ...[...document.querySelectorAll('#home img[data-home-art]')].map(image => image.decode()),
      ]);
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const remaining = Math.max(0, 240 - (performance.now() - startedAt));
      if (remaining) await new Promise(resolve => setTimeout(resolve, remaining));
      if (phase !== 'loading') return;
      if (startupErrors.length) throw Error('Startup script failed');
      phase = 'ready';
      readyAt = performance.now();
      clearTimeout(timeout);
      rememberPage();
      const observer = new MutationObserver(rememberPage);
      document.querySelectorAll('.page').forEach(page => observer.observe(page, { attributes: true, attributeFilter: ['class'] }));
      root.classList.remove('app-booting');
      node('app-loader').hidden = true;
      document.querySelector('.app')?.removeAttribute('aria-busy');
      resolveReady({ phase });
      window.dispatchEvent(new Event('jiyun:ready'));
    } catch (error) {
      startupErrors.push(error.message);
      fail('部分页面资源未就绪，请重新加载。');
    }
  }
  document.addEventListener('DOMContentLoaded', finish, { once: true });
  window.addEventListener('pagehide', rememberPage);
  window.jiyunBoot = { ready, snapshot: () => ({ phase, readyAt, elapsed: (readyAt || performance.now()) - startedAt, errors: [...startupErrors], page: currentPage() }) };
})();
