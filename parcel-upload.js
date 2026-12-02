(() => {
  const tabs = [['uploading', '上传中'], ['success', '上传成功'], ['failed', '上传失败']];
  const parcelTypes = [['all', '全部类型'], ['inbound', '入库包裹'], ['pickup', '自提点包裹']];
  const columns = ['包裹号', '类型', '重量', '尺寸', '客户ID', '创建时间', '图片', '状态', '失败原因', '操作'];
  document.body.insertAdjacentHTML('beforeend', `<dialog id="pu-main" class="pu-main" aria-labelledby="pu-title"><header class="pu-head"><i data-lucide="cloud-upload" aria-hidden="true"></i><h2 id="pu-title">包裹上传状态监控</h2><button type="button" class="ib-button pu-close" data-pu="close" aria-label="关闭" title="关闭"><i data-lucide="x" aria-hidden="true"></i></button></header><div class="pu-network" aria-label="网络监控"><span>网络状态：<strong>未检测</strong></span><span>服务器延迟：<strong>未知</strong></span><span>丢包率：<strong>未知</strong></span></div><div class="pu-toolbar"><div class="pu-tabs" role="tablist" aria-label="上传状态">${tabs.map(([key, label], index) => `<button type="button" id="pu-tab-${key}" class="pu-tab" role="tab" aria-selected="${index === 0}" tabindex="${index === 0 ? 0 : -1}" aria-controls="pu-panel" data-pu-tab="${key}">${label} <span>(未知)</span></button>`).join('')}</div><div class="pu-refresh-tools"><label class="pu-auto"><input id="pu-auto" type="checkbox" aria-describedby="pu-auto-status">自动刷新</label><button type="button" class="ib-button" data-pu="refresh"><i data-lucide="refresh-cw" aria-hidden="true"></i>刷新</button></div></div><div class="pu-filters"><label for="pu-search">搜索：<input id="pu-search" type="search" autocomplete="off" aria-controls="pu-panel"></label><label for="pu-type">包裹类型：<select id="pu-type" aria-controls="pu-panel">${parcelTypes.map(([key, label]) => `<option value="${key}">${label}</option>`).join('')}</select></label></div><div id="pu-panel" class="pu-table-wrap" role="tabpanel" aria-labelledby="pu-tab-uploading" tabindex="0"><table class="pu-table" aria-label="包裹上传队列"><colgroup>${[14,7,7,8,9,14,7,8,18,8].map(width => `<col style="width:${width}%">`).join('')}</colgroup><thead><tr>${columns.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead><tbody></tbody></table><div class="pu-empty" role="status" aria-live="polite"><i data-lucide="cloud-upload" aria-hidden="true"></i><strong id="pu-empty-title"></strong><span>包裹上传服务未接入</span></div></div><footer class="pu-foot"><span id="pu-view-status"></span><span id="pu-auto-status" role="status" aria-live="polite"></span></footer></dialog><dialog id="pu-notice" class="pu-notice" aria-labelledby="pu-notice-title" aria-describedby="pu-notice-message"><header><h2 id="pu-notice-title">刷新未执行</h2><button type="button" class="ib-button icon-only" data-pu="close-notice" aria-label="关闭" title="关闭"><i data-lucide="x" aria-hidden="true"></i></button></header><p id="pu-notice-message">包裹上传服务未接入，尚未读取上传队列。\n未上传、重试、删除或修改包裹资料。</p><footer><button type="button" class="ib-button" data-pu="close-notice">关闭</button></footer></dialog>`);
  const $ = name => document.getElementById('pu-' + name);
  const tabButtons = [...$('main').querySelectorAll('[data-pu-tab]')];
  let activeTab = 'uploading';
  function render() {
    const label = tabs.find(([key]) => key === activeTab)[1];
    for (const button of tabButtons) {
      const selected = button.dataset.puTab === activeTab;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
    $('panel').setAttribute('aria-labelledby', 'pu-tab-' + activeTab);
    $('empty-title').textContent = (activeTab === 'uploading' ? '上传队列' : label + '记录') + '尚未读取';
    $('view-status').textContent = label + ' · ' + ($('search').value.trim() ? '搜索已设置 · ' : '') + $('type').selectedOptions[0].textContent;
    $('auto-status').textContent = $('auto').checked ? '自动刷新待接入' : '自动刷新未启用';
  }
  function open() {
    if ($('main').open) {
      if ($('notice').open) return false;
      $('tab-' + activeTab).focus();
      return true;
    }
    if (document.querySelector('dialog[open]')) return false;
    render();
    $('main').showModal();
    $('main').querySelector('[data-pu=close]').focus();
    return true;
  }
  function close() {
    if (!$('main').open) return;
    $('notice').close();
    $('main').close();
    document.getElementById('my-trigger').focus({preventScroll: true});
  }
  function refresh() {
    if (!$('main').open || $('notice').open) return false;
    $('notice').showModal();
    $('notice').querySelector('footer button').focus();
    return true;
  }
  function closeNotice() {
    $('notice').close();
    $('main').querySelector('[data-pu=refresh]').focus();
  }
  for (const button of tabButtons) button.addEventListener('click', () => { activeTab = button.dataset.puTab; render(); });
  $('main').querySelector('[role=tablist]').addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const index = tabButtons.indexOf(event.target);
    if (index < 0) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabButtons.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabButtons.length) % tabButtons.length;
    activeTab = tabButtons[next].dataset.puTab;
    render();
    tabButtons[next].focus();
  });
  $('auto').addEventListener('change', render);
  $('search').addEventListener('input', render);
  $('type').addEventListener('change', render);
  $('main').addEventListener('cancel', event => { event.preventDefault(); close(); });
  $('notice').addEventListener('cancel', event => { event.preventDefault(); closeNotice(); });
  document.addEventListener('click', event => {
    const action = event.target.closest('[data-pu]')?.dataset.pu;
    if (action === 'close') close();
    if (action === 'refresh') refresh();
    if (action === 'close-notice') closeNotice();
  });
  const previousShow = window.showPage;
  window.showPage = function(id) { if ($('main').open) close(); return previousShow(id); };
  window.jiyunParcelUpload = {open, close, refresh, snapshot: () => ({open: $('main').open, noticeOpen: $('notice').open, activeTab, search: $('search').value, parcelType: $('type').value, autoRefreshRequested: $('auto').checked, autoRefreshRunning: false, recordsRead: false, counts: {uploading: null, success: null, failed: null}, networkStatus: 'unknown', serverLatencyMs: null, packetLossPercent: null, serviceConnected: false, refreshExecuted: false, uploadExecuted: false})};
  render();
  window.lucide?.createIcons();
  if (location.hash === '#parcel-upload') window.jiyunMyAccount.select('parcel-upload');
})();
