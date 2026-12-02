(() => {
  const entries = [
    ['settings', '设置', 'settings-2'],
    ['update', '检查更新', 'refresh-cw'],
    ['app-print', 'App打印管理', 'printer'],
    ['photo-records', '后台上传照片记录', 'image'],
    ['app-camera', 'APP拍照连接', 'smartphone'],
    ['parcel-upload', '包裹上传管理', 'cloud-upload'],
    ['about', '关于', 'info'],
    ['logout', '注销', 'log-out']
  ];
  const messages = {
    update: ['未检查', '更新服务未接入，尚未检查新版本。未下载、安装或重启软件。'],
    'app-print': ['未连接', 'App打印服务未接入，暂无法读取设备或任务。未发送打印任务。'],
    'photo-records': ['未读取', '后台照片记录服务未接入，暂无法读取上传记录。未上传或删除照片。'],
    'app-camera': ['未连接', 'App拍照连接服务未接入，尚未建立连接。未生成配对码或开启摄像头。'],
    'parcel-upload': ['未读取', '包裹上传服务未接入，暂无法读取上传任务。未上传或修改包裹资料。']
  };
  const modules = [['app-print', 'ap-main', 'jiyunAppPrint'], ['photo-records', 'ph-main', 'jiyunPhotoRecords'], ['app-camera', 'ac-main', 'jiyunAppCamera'], ['parcel-upload', 'pu-main', 'jiyunParcelUpload']];
  const icon = name => `<i data-lucide="${name}" aria-hidden="true"></i>`;
  const trigger = document.getElementById('my-trigger');
  document.body.insertAdjacentHTML('beforeend', `<div id="my-menu" popover="manual" role="menu" aria-label="我的"><div class="my-identity" role="presentation"><img class="my-avatar" src="assets/avatar-dreamer.jpg" alt=""><div><strong>白日梦想家</strong></div></div><div class="my-rule" role="separator"></div>${entries.map(([id, label, glyph], i) => `${i === 6 || i === 7 ? '<div class="my-rule" role="separator"></div>' : ''}<button type="button" role="menuitem" tabindex="-1" data-my="${id}">${icon(glyph)}<span>${label}</span></button>`).join('')}</div><dialog id="my-dialog" class="my-dialog" aria-labelledby="my-title" aria-describedby="my-message"><header><h2 id="my-title"></h2><button type="button" class="ib-button my-close" data-my-close aria-label="关闭" title="关闭">${icon('x')}</button></header><div class="my-dialog-body"><div class="my-state">${icon('circle-help')}<span id="my-state"></span></div><p id="my-message" class="my-message"></p><dl id="my-about" class="my-about" hidden><div><dt>系统名称</dt><dd>集运管理系统</dd></div><div><dt>参考服务器</dt><dd>V3</dd></div><div><dt>原系统参考版本</dt><dd>V4.5.1.9</dd></div><div><dt>当前操作员</dt><dd>陈龙</dd></div></dl></div><footer><button type="button" class="ib-button" data-my-close id="my-dismiss">关闭</button><button type="button" class="ib-button my-danger" id="my-confirm" hidden>${icon('log-out')}确认注销</button></footer></dialog>`);
  const menu = document.getElementById('my-menu');
  const dialog = document.getElementById('my-dialog');
  const items = [...menu.querySelectorAll('[role=menuitem]')];
  const $ = name => document.getElementById('my-' + name);
  let current = null;
  const opened = () => menu.matches(':popover-open');
  const modalOpen = () => !!document.querySelector('dialog[open]');
  function position() {
    if (!opened()) return;
    const rect = trigger.getBoundingClientRect();
    const top = innerHeight - rect.bottom - 8 >= menu.offsetHeight ? rect.bottom + 8 : rect.top - menu.offsetHeight - 8;
    menu.style.left = Math.max(12, Math.min(rect.left, innerWidth - menu.offsetWidth - 12)) + 'px';
    menu.style.top = Math.max(12, Math.min(top, innerHeight - menu.offsetHeight - 12)) + 'px';
  }
  function closeMenu(restore = true) {
    if (opened()) menu.hidePopover();
    trigger.setAttribute('aria-expanded', 'false');
    if (restore) trigger.focus({preventScroll: true});
  }
  function open(last = false) {
    if (modalOpen()) return false;
    if (!opened()) menu.showPopover();
    trigger.setAttribute('aria-expanded', 'true');
    position();
    items[last ? items.length - 1 : 0].focus();
    return true;
  }
  function closeDialog() {
    dialog.close();
    current = null;
    trigger.focus({preventScroll: true});
  }
  function select(id) {
    if (modalOpen() || !entries.some(e => e[0] === id)) return false;
    closeMenu(false);
    if (id === 'settings') {
      trigger.focus({preventScroll: true});
      window.jiyunGeneralSettings.open();
      return true;
    }
    const module = modules.find(item => item[0] === id);
    if (module && window[module[2]]) return window[module[2]].open();
    current = id;
    $('title').textContent = entries.find(e => e[0] === id)[1];
    $('about').hidden = id !== 'about';
    $('confirm').hidden = id !== 'logout';
    $('dismiss').textContent = id === 'logout' ? '取消' : '关闭';
    if (messages[id]) {
      $('state').textContent = messages[id][0] + ' · 服务未接入';
      $('message').textContent = messages[id][1];
    } else if (id === 'about') {
      $('state').textContent = '本地交互原型';
      $('message').textContent = '以下版本信息来自原系统截图，不代表当前原型的实际发布版本。';
    } else {
      $('title').textContent = '确认注销？';
      $('state').textContent = '账户服务未接入';
      $('message').textContent = '当前页面和未保存内容将保留。账户服务未接入，确认后也不会结束实际登录或清理本地记录。';
    }
    dialog.showModal();
    $('dismiss').focus();
    return true;
  }
  trigger.addEventListener('click', () => opened() ? closeMenu() : open());
  trigger.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      open(event.key === 'ArrowUp');
    }
  });
  menu.addEventListener('click', event => {
    const item = event.target.closest('[data-my]');
    if (item) select(item.dataset.my);
  });
  menu.addEventListener('keydown', event => {
    const index = items.indexOf(document.activeElement);
    const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
    if (keys.includes(event.key)) {
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items[next].focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeMenu();
    } else if (event.key === 'Tab') closeMenu();
  });
  document.addEventListener('pointerdown', event => {
    if (opened() && !menu.contains(event.target) && !trigger.contains(event.target)) closeMenu(false);
  });
  document.addEventListener('focusin', event => {
    if (opened() && !menu.contains(event.target) && !trigger.contains(event.target)) closeMenu(false);
  });
  dialog.addEventListener('click', event => {
    if (event.target.closest('[data-my-close]')) closeDialog();
  });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    closeDialog();
  });
  $('confirm').addEventListener('click', () => {
    if (current !== 'logout') return;
    current = 'logout-unavailable';
    $('title').textContent = '注销未执行';
    $('state').textContent = '账户服务未接入';
    $('message').textContent = '无法结束实际登录。当前页面、未保存内容和本地记录均未改变。';
    $('confirm').hidden = true;
    $('dismiss').textContent = '返回';
    $('dismiss').focus();
  });
  window.addEventListener('resize', position);
  window.addEventListener('scroll', position, true);
  window.jiyunMyAccount = {open, select, snapshot: () => {
    const module = modules.find(item => document.getElementById(item[1])?.open);
    return {menuOpen: opened(), dialogOpen: dialog.open || !!module, current: module ? module[0] : current, serviceConnected: false, logoutExecuted: false};
  }};
  window.lucide?.createIcons();
  if (location.hash === '#my') open();
})();
