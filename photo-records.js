(() => {
  const retryMessage = '照片上传服务未接入，尚未读取失败记录。\n未重新上传、删除或修改照片。';
  document.body.insertAdjacentHTML('beforeend', `<dialog id="ph-main" class="ph-main" aria-labelledby="ph-title"><header class="ph-head"><i data-lucide="image" aria-hidden="true"></i><h2 id="ph-title">后台上传照片记录</h2><button type="button" class="ib-button ph-close" data-ph="close" aria-label="关闭" title="关闭"><i data-lucide="x" aria-hidden="true"></i></button></header><div class="ph-toolbar"><label class="ph-filter"><input id="ph-failed" type="checkbox" aria-controls="ph-table" aria-describedby="ph-status">失败记录</label><button type="button" class="ib-button" data-ph="retry" aria-describedby="ph-status"><i data-lucide="rotate-cw" aria-hidden="true"></i>一键重新上传失败照片</button></div><div class="ph-table-wrap"><table id="ph-table" class="ph-table" aria-label="后台照片上传记录"><thead><tr><th scope="col">单号</th><th scope="col">状态</th><th scope="col">上传失败次数</th><th scope="col">失败原因</th></tr></thead><tbody><tr><td colspan="4"><div class="ph-empty"><i data-lucide="image-off" aria-hidden="true"></i><strong id="ph-empty-title" role="status" aria-live="polite"></strong><span>照片上传服务未接入</span></div></td></tr></tbody></table></div><footer id="ph-status" class="ph-foot"></footer></dialog><dialog id="ph-notice" class="ph-notice" aria-labelledby="ph-notice-title" aria-describedby="ph-notice-message"><header><h2 id="ph-notice-title">重传未执行</h2><button type="button" class="ib-button icon-only" data-ph="close-notice" aria-label="关闭" title="关闭"><i data-lucide="x" aria-hidden="true"></i></button></header><p id="ph-notice-message">${retryMessage}</p><footer><button type="button" class="ib-button" data-ph="close-notice">关闭</button></footer></dialog>`);
  const $ = name => document.getElementById('ph-' + name);
  function render() {
    $('empty-title').textContent = $('failed').checked ? '失败记录尚未读取' : '上传记录尚未读取';
    $('status').textContent = ($('failed').checked ? '仅失败记录' : '全部记录') + ' · 照片上传服务未接入';
  }
  function open() {
    if ($('main').open) { if ($('notice').open) return false; $('failed').focus(); return true; }
    if (document.querySelector('dialog[open]')) return false;
    render();
    $('main').showModal();
    $('main').querySelector('[data-ph=close]').focus();
    return true;
  }
  function close() {
    if (!$('main').open) return;
    $('notice').close();
    $('main').close();
    document.getElementById('my-trigger').focus({preventScroll: true});
  }
  function retry() {
    if (!$('main').open || $('notice').open) return false;
    $('notice').showModal();
    $('notice').querySelector('footer button').focus();
    return true;
  }
  function closeNotice() {
    $('notice').close();
    $('main').querySelector('[data-ph=retry]').focus();
  }
  $('failed').addEventListener('change', render);
  $('main').addEventListener('cancel', event => { event.preventDefault(); close(); });
  $('notice').addEventListener('cancel', event => { event.preventDefault(); closeNotice(); });
  document.addEventListener('click', event => {
    const action = event.target.closest('[data-ph]')?.dataset.ph;
    if (action === 'close') close();
    if (action === 'retry') retry();
    if (action === 'close-notice') closeNotice();
  });
  const previousShow = window.showPage;
  window.showPage = function(id) { if ($('main').open) close(); return previousShow(id); };
  window.jiyunPhotoRecords = {open, close, retry, snapshot: () => ({open: $('main').open, failedOnly: $('failed').checked, noticeOpen: $('notice').open, recordsRead: false, failureCount: null, serviceConnected: false, retryExecuted: false})};
  render();
  window.lucide?.createIcons();
  if (location.hash === '#photo-records') window.jiyunMyAccount.select('photo-records');
})();
