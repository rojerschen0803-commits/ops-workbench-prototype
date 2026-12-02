(() => {
  const sidebar = document.querySelector('.shell-sidebar');
  const navigation = document.getElementById('shell-navigation');
  const toggle = document.getElementById('shell-nav-toggle');
  const mobile = () => matchMedia('(max-width: 800px)').matches;
  const expanded = () => mobile() ? document.body.classList.contains('shell-mobile-open') : !document.body.classList.contains('shell-collapsed');
  const blocked = () => document.body.classList.contains('board-mode') || !!document.querySelector('dialog[open]') || document.getElementById('my-menu').matches(':popover-open');
  const groups = new Map();
  let current = null, closeTimer, syncFrame;

  function close(restoreFocus = false) {
    clearTimeout(closeTimer);
    if (!current) return;
    const {item, menu} = current;
    const focused = menu.contains(document.activeElement);
    current = null;
    if (menu.matches(':popover-open')) menu.hidePopover();
    item.classList.remove('shell-hover');
    item.setAttribute('aria-expanded', 'false');
    if (restoreFocus && focused) item.focus({preventScroll: true});
  }
  function position() {
    if (!current) return;
    const {item, menu} = current, anchor = item.getBoundingClientRect();
    const left = Math.max(8, Math.min(sidebar.getBoundingClientRect().right + 8, innerWidth - menu.offsetWidth - 8));
    const top = Math.max(52, Math.min(anchor.top, innerHeight - menu.offsetHeight - 8));
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
  }
  function open(item, focus = false) {
    if (expanded() || blocked() || !groups.has(item)) return false;
    clearTimeout(closeTimer);
    if (current?.item !== item) {
      close();
      const menu = groups.get(item);
      current = {item, menu};
      menu.showPopover();
      item.classList.add('shell-hover');
      item.setAttribute('aria-expanded', 'true');
    }
    position();
    if (focus) {
      const menu = current.menu;
      (menu.querySelector('button.active:not(:disabled)') || menu.querySelector('button:not(:disabled)'))?.focus();
    }
    return true;
  }
  function deferClose() {
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      if (current && !current.menu.contains(document.activeElement)) close();
    }, 180);
  }
  function sync() {
    const wide = expanded();
    toggle.setAttribute('aria-expanded', String(wide));
    toggle.title = wide ? '收起侧栏' : '展开侧栏';
    toggle.setAttribute('aria-label', toggle.title);
    const toggleLabel = toggle.querySelector('.shell-collapse-label');
    if (toggleLabel) toggleLabel.textContent = toggle.title;
    const page = document.querySelector('.page.active'), heading = page?.querySelector('h1');
    const title = heading && [...heading.childNodes].filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.textContent).join('').trim();
    document.getElementById('shell-current').textContent = title || heading?.textContent || '工作台';
    if (blocked()) close();
    for (const item of sidebar.querySelectorAll('.nav-item')) {
      item.setAttribute('aria-current', item.classList.contains('active') ? 'page' : 'false');
      if (!groups.has(item)) continue;
      const menu = groups.get(item);
      if (wide && menu.hasAttribute('popover')) { close(); menu.removeAttribute('popover'); }
      if (!wide && !menu.hasAttribute('popover')) menu.setAttribute('popover', 'manual');
      menu.setAttribute('role', wide ? 'group' : 'menu');
      item.setAttribute('aria-expanded', String(wide ? item.classList.contains('active') : current?.item === item));
      for (const button of menu.querySelectorAll('button')) {
        if (wide) button.removeAttribute('role'); else button.setAttribute('role', 'menuitem');
        if (button.dataset.shellParent !== undefined) button.classList.toggle('active', page?.id === button.dataset.page);
        button.setAttribute('aria-current', button.classList.contains('active') ? 'page' : 'false');
      }
    }
    if (current) position();
  }
  function scheduleSync() {
    cancelAnimationFrame(syncFrame);
    syncFrame = requestAnimationFrame(sync);
  }
  function change() {
    if (document.querySelector('dialog[open]')) return false;
    close(true);
    if (mobile()) document.body.classList.toggle('shell-mobile-open');
    else document.body.classList.toggle('shell-collapsed');
    sync();
    return true;
  }
  for (const item of sidebar.querySelectorAll('.nav-item')) {
    const menu = item.nextElementSibling;
    if (!menu?.className.includes('subnav')) { item.title = item.getAttribute('aria-label'); continue; }
    groups.set(item, menu);
    menu.classList.add('shell-subnav');
    menu.id ||= 'shell-menu-' + item.dataset.page;
    menu.setAttribute('aria-label', item.getAttribute('aria-label'));
    const heading = document.createElement('div');
    heading.className = 'shell-flyout-heading';
    heading.setAttribute('aria-hidden', 'true');
    heading.textContent = item.getAttribute('aria-label');
    menu.prepend(heading);
    if (!menu.querySelector('[data-page="' + item.dataset.page + '"]')) {
      const entry = document.createElement('button');
      entry.type = 'button';
      entry.dataset.page = item.dataset.page;
      entry.dataset.shellParent = '';
      entry.textContent = item.dataset.page === 'inbound' ? '快速入库' : item.getAttribute('aria-label');
      heading.after(entry);
    }
    item.setAttribute('aria-controls', menu.id);
    item.setAttribute('aria-haspopup', 'menu');
    item.insertAdjacentHTML('beforeend', '<i class="shell-chevron" data-lucide="chevron-down" aria-hidden="true"></i>');
    item.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch') open(item); });
    item.addEventListener('pointerleave', deferClose);
    menu.addEventListener('pointerenter', () => clearTimeout(closeTimer));
    menu.addEventListener('pointerleave', deferClose);
    menu.addEventListener('focusout', event => { if (current?.menu === menu && !menu.contains(event.relatedTarget) && event.relatedTarget !== item) close(); });
    menu.addEventListener('keydown', event => {
      if (!current || current.menu !== menu) return;
      const buttons = [...menu.querySelectorAll('button:not(:disabled)')], index = buttons.indexOf(document.activeElement);
      if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
        buttons[next]?.focus();
      } else if (['Escape', 'ArrowLeft'].includes(event.key)) {
        event.preventDefault();
        event.stopPropagation();
        close(true);
      }
    });
  }
  toggle.addEventListener('click', change);
  navigation.addEventListener('keydown', event => {
    const item = event.target.closest('.nav-item');
    if (!item || !groups.has(item) || expanded() || !['ArrowRight', 'ArrowDown', 'Enter', ' '].includes(event.key) || blocked()) return;
    event.preventDefault();
    event.stopPropagation();
    open(item, true);
  }, true);
  sidebar.addEventListener('click', event => {
    const item = event.target.closest('.nav-item');
    if (item && !groups.has(item)) close();
    const button = event.target.closest('.shell-subnav button');
    if (button) { close(true); document.body.classList.remove('shell-mobile-open'); }
    scheduleSync();
  });
  navigation.addEventListener('click', event => {
    const item = event.target.closest('.nav-item');
    if (item && groups.has(item) && !expanded()) {
      if (blocked()) { event.preventDefault(); event.stopPropagation(); return; }
      open(item, event.pointerType === 'touch');
      if (event.pointerType === 'touch') { event.preventDefault(); event.stopPropagation(); }
    }
  }, true);
  document.addEventListener('pointerdown', event => {
    if (current && !current.item.contains(event.target) && !current.menu.contains(event.target)) close();
    if (mobile() && !sidebar.contains(event.target) && !toggle.contains(event.target)) {
      document.body.classList.remove('shell-mobile-open');
      scheduleSync();
    }
  });
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.key !== 'Escape' || document.querySelector('dialog[open]') || document.getElementById('my-menu').matches(':popover-open')) return;
    if (current) { event.preventDefault(); close(true); }
    else if (document.body.classList.contains('shell-mobile-open')) {
      event.preventDefault();
      document.body.classList.remove('shell-mobile-open');
      sync();
      toggle.focus();
    }
  });
  document.addEventListener('toggle', event => { if (event.target.id === 'my-menu' && event.newState === 'open') close(); }, true);
  for (const page of document.querySelectorAll('.page')) new MutationObserver(scheduleSync).observe(page, {attributes: true, attributeFilter: ['class']});
  for (const dialog of document.querySelectorAll('dialog')) new MutationObserver(() => { if (dialog.open) close(); }).observe(dialog, {attributes: true, attributeFilter: ['open']});
  navigation.addEventListener('scroll', () => close(true));
  addEventListener('resize', () => { close(true); document.body.classList.remove('shell-mobile-open'); sync(); });
  window.jiyunShell = {toggle: change, snapshot: () => ({compact: !expanded(), drawerOpen: document.body.classList.contains('shell-mobile-open'), flyout: current?.item.dataset.page || null})};
  window.lucide?.createIcons();
  sync();
  if (window.jiyunMyAccount.snapshot().menuOpen) window.jiyunMyAccount.open();
})();
