(() => {
  document.body.insertAdjacentHTML('beforeend', `<dialog id="ac-main" class="ac-main" aria-labelledby="ac-title"><header class="ac-head"><i data-lucide="smartphone" aria-hidden="true"></i><h2 id="ac-title">APP拍照连接</h2><button type="button" class="ib-button ac-close" data-ac="close" aria-label="关闭" title="关闭"><i data-lucide="x" aria-hidden="true"></i></button></header><div class="ac-network"><label for="ac-ip">请选择局域网IP：</label><div class="ac-network-row"><select id="ac-ip" disabled aria-describedby="ac-status"><option value="">尚未检测到局域网 IP</option></select><button type="button" class="ib-button" data-ac="firewall"><i data-lucide="shield" aria-hidden="true"></i>开放防火墙</button></div></div><div class="ac-pair-area"><div class="ac-qr" aria-labelledby="ac-qr-title" aria-describedby="ac-qr-detail"><i data-lucide="smartphone" aria-hidden="true"></i><strong id="ac-qr-title">配对二维码尚未生成</strong><span id="ac-qr-detail">等待连接服务</span></div><span class="ac-state">未连接</span></div><footer id="ac-status" class="ac-foot" role="status">局域网连接服务未接入</footer></dialog><dialog id="ac-notice" class="ac-notice" aria-labelledby="ac-notice-title" aria-describedby="ac-notice-message"><header><h2 id="ac-notice-title">防火墙操作未执行</h2><button type="button" class="ib-button icon-only" data-ac="close-notice" aria-label="关闭" title="关闭"><i data-lucide="x" aria-hidden="true"></i></button></header><p id="ac-notice-message">桌面防火墙服务未接入。\n未修改防火墙规则、开放端口或建立连接。</p><footer><button type="button" class="ib-button" data-ac="close-notice">关闭</button></footer></dialog>`);
  const $ = name => document.getElementById('ac-' + name);
  function open() {
    if ($('main').open) {
      if ($('notice').open) return false;
      $('main').querySelector('[data-ac=firewall]').focus();
      return true;
    }
    if (document.querySelector('dialog[open]')) return false;
    $('main').showModal();
    $('main').querySelector('[data-ac=close]').focus();
    return true;
  }
  function close() {
    if (!$('main').open) return;
    $('notice').close();
    $('main').close();
    document.getElementById('my-trigger').focus({preventScroll: true});
  }
  function firewall() {
    if (!$('main').open || $('notice').open) return false;
    $('notice').showModal();
    $('notice').querySelector('footer button').focus();
    return true;
  }
  function closeNotice() {
    $('notice').close();
    $('main').querySelector('[data-ac=firewall]').focus();
  }
  $('main').addEventListener('cancel', event => { event.preventDefault(); close(); });
  $('notice').addEventListener('cancel', event => { event.preventDefault(); closeNotice(); });
  document.addEventListener('click', event => {
    const action = event.target.closest('[data-ac]')?.dataset.ac;
    if (action === 'close') close();
    if (action === 'firewall') firewall();
    if (action === 'close-notice') closeNotice();
  });
  const previousShow = window.showPage;
  window.showPage = function(id) { if ($('main').open) close(); return previousShow(id); };
  window.jiyunAppCamera = {open, close, firewall, snapshot: () => ({open: $('main').open, noticeOpen: $('notice').open, selectedIp: null, interfacesRead: false, serviceConnected: false, pairingPayload: null, qrGenerated: false, firewallExecuted: false, cameraStarted: false})};
  window.lucide?.createIcons();
  if (location.hash === '#app-camera') window.jiyunMyAccount.select('app-camera');
})();
