(() => {
  const key = 'jiyun-app-print-preferences';
  const defaults = {enabled: false, displayName: 'ZM-202607021805'};
  const object = value => value && typeof value === 'object' && !Array.isArray(value);
  const clone = value => JSON.parse(JSON.stringify(value));
  const state = {raw: null, document: null, preferences: {...defaults}, blocked: false, error: '', nameError: '', feedback: '', attempt: null, failedFields: []};
  let exitAction = null;
  let suppressBlur = false;
  document.body.insertAdjacentHTML('beforeend', `<dialog id="ap-main" class="ap-main" aria-labelledby="ap-title"><header class="ap-head"><i data-lucide="printer" aria-hidden="true"></i><h2 id="ap-title">App打印管理</h2><button type="button" class="ib-button ap-close" data-ap="close" aria-label="关闭" title="关闭"><i data-lucide="x" aria-hidden="true"></i></button></header><section class="ap-config" aria-label="App打印偏好"><div><label class="ap-toggle">打印开关<input id="ap-enabled" type="checkbox" role="switch" aria-label="打印开关" aria-describedby="ap-enabled-state"></label><div id="ap-enabled-state" class="ap-enabled-state"></div></div><div class="ap-name"><label for="ap-name">App显示名称</label><input id="ap-name" maxlength="64" autocomplete="off" spellcheck="false" aria-describedby="ap-restart ap-error"><small id="ap-restart">修改后，重启软件后生效</small></div></section><div class="ap-messages"><div id="ap-error" role="alert"></div><div id="ap-feedback" role="status" aria-live="polite"></div></div><div class="ap-table-wrap"><table class="ap-table" aria-label="App打印任务"><thead><tr><th scope="col">单号</th><th scope="col">打印类型</th><th scope="col">打印状态</th><th scope="col">失败原因</th></tr></thead><tbody><tr><td colspan="4"><div class="ap-empty"><i data-lucide="printer" aria-hidden="true"></i><strong>打印任务尚未读取</strong><span>App打印服务未接入</span></div></td></tr></tbody></table></div><footer class="ap-foot"><span id="ap-status"></span><button type="button" class="ib-button" data-ap="retry" hidden><i data-lucide="rotate-ccw" aria-hidden="true"></i>重试保存</button></footer></dialog><dialog id="ap-discard" class="ap-discard" aria-labelledby="ap-discard-title"><h2 id="ap-discard-title">有未保存的修改</h2><p>是否放弃未保存的内容？已保存的本地偏好不会撤销。</p><footer><button type="button" class="ib-button" data-ap="continue">继续编辑</button><button type="button" class="ib-button" data-ap="discard"><i data-lucide="trash-2" aria-hidden="true"></i>放弃未保存内容</button></footer></dialog>`);
  const $ = id => document.getElementById('ap-' + id);
  const draft = () => ({enabled: $('enabled').checked, displayName: $('name').value});
  const dirty = () => draft().enabled !== state.preferences.enabled || draft().displayName !== state.preferences.displayName;
  function validate(preferences) {
    if (!object(preferences) || typeof preferences.enabled !== 'boolean' || typeof preferences.displayName !== 'string') throw Error('App打印偏好格式异常');
    const name = preferences.displayName;
    if (!name.trim() || name.length > 64 || /[\x00-\x1f\x7f]/.test(name)) throw Error('App显示名称须为1至64个字符，不能包含控制字符');
    return preferences;
  }
  function read() {
    const raw = localStorage.getItem(key);
    if (raw === null) return {raw, document: {schemaVersion: 1, preferences: {...defaults}, history: []}};
    const document = JSON.parse(raw);
    if (!object(document) || document.schemaVersion !== 1 || !Array.isArray(document.history) || document.history.some(item => !object(item))) throw Error('App打印偏好来源格式异常');
    validate(document.preferences);
    return {raw, document};
  }
  function render() {
    $('enabled').disabled = $('name').disabled = state.blocked;
    $('enabled-state').textContent = ($('enabled').checked ? '已开启（偏好）' : '已关闭（偏好）') + ' · 服务未接入';
    $('name').setAttribute('aria-invalid', String(!!state.nameError));
    $('error').textContent = state.error || state.nameError;
    $('feedback').textContent = state.feedback;
    $('status').textContent = state.blocked ? '读取失败 · 原记录未覆盖' : dirty() ? '尚未保存 · App打印服务未接入' : '本地偏好 · App打印服务未接入';
    $('main').querySelector('[data-ap=retry]').hidden = state.blocked || !state.failedFields.some(field => draft()[field] !== state.preferences[field]);
  }
  function load() {
    state.blocked = false;
    state.error = state.nameError = state.feedback = '';
    state.attempt = null;
    state.failedFields = [];
    try {
      const result = read();
      state.raw = result.raw;
      state.document = result.document;
      state.preferences = clone(result.document.preferences);
    } catch (error) {
      state.blocked = true;
      state.document = null;
      state.preferences = {...defaults};
      state.error = 'App打印偏好读取失败：' + error.message + '，未覆盖原记录';
    }
    $('enabled').checked = state.preferences.enabled;
    $('name').value = state.preferences.displayName;
    render();
  }
  function savePatch(patch) {
    if (state.blocked) return false;
    state.attempt = Object.keys(patch);
    const updatesName = Object.hasOwn(patch, 'displayName');
    try {
      if (updatesName) patch = {...patch, displayName: patch.displayName.trim()};
      const nextPreferences = validate({...state.preferences, ...patch});
      if (localStorage.getItem(key) !== state.raw) throw Error('App打印偏好已在其他窗口更新，请关闭后重新打开，未覆盖新值');
      const latest = read();
      if (latest.raw !== state.raw) throw Error('App打印来源已变化，未保存');
      const changed = Object.keys(patch).some(field => nextPreferences[field] !== latest.document.preferences[field]);
      if (changed) {
        const at = new Date().toISOString();
        const preferences = {...latest.document.preferences, ...patch};
        const next = {...latest.document, preferences, history: [...latest.document.history, {id: 'AP-' + crypto.randomUUID(), kind: 'prototype_app_print_preferences', operator: '陈龙', at, from: clone(latest.document.preferences), to: clone(preferences)}], updatedAt: at};
        const raw = JSON.stringify(next);
        if (localStorage.getItem(key) !== state.raw) throw Error('App打印来源已变化，未保存');
        localStorage.setItem(key, raw);
        state.raw = raw;
        state.document = next;
        state.preferences = clone(preferences);
        state.feedback = updatesName ? '名称偏好已保存 · 待重启软件及桌面服务应用' : '开关偏好已保存 · 未启动App打印服务或发送任务';
      }
      if (updatesName) { $('name').value = state.preferences.displayName; state.nameError = ''; }
      state.failedFields = state.failedFields.filter(field => !Object.hasOwn(patch, field));
      state.error = '';
      render();
      return true;
    } catch (error) {
      if (/显示名称/.test(error.message)) state.nameError = error.message;
      else { state.error = error.message; state.failedFields = [...new Set([...state.failedFields, ...Object.keys(patch)])]; }
      state.feedback = '';
      render();
      return false;
    }
  }
  function saveName() {
    if ($('name').value === state.preferences.displayName) return true;
    return savePatch({displayName: $('name').value});
  }
  function finishClose() {
    $('enabled').checked = state.preferences.enabled;
    $('name').value = state.preferences.displayName;
    state.error = state.nameError = state.feedback = '';
    state.attempt = null;
    state.failedFields = [];
    render();
    $('discard').close();
    $('main').close();
    exitAction = null;
    document.getElementById('my-trigger').focus({preventScroll: true});
  }
  function requestClose(action) {
    if (!$('main').open) return;
    if (dirty()) {
      exitAction = action || null;
      suppressBlur = true;
      try { if (!$('discard').open) $('discard').showModal(); }
      finally { suppressBlur = false; }
      $('discard').querySelector('[data-ap=continue]').focus();
    } else {
      finishClose();
      action?.();
    }
  }
  function open() {
    if ($('main').open) { if ($('discard').open) return false; $('name').focus(); return true; }
    if (document.querySelector('dialog[open]')) return false;
    load();
    $('main').showModal();
    $('main').querySelector('[data-ap=close]').focus();
    return true;
  }
  $('enabled').addEventListener('change', () => savePatch({enabled: $('enabled').checked}));
  $('name').addEventListener('input', () => { state.nameError = state.feedback = ''; render(); });
  $('name').addEventListener('blur', () => { if (!suppressBlur && !$('discard').open && $('main').open) saveName(); });
  $('name').addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); saveName(); } });
  document.addEventListener('click', event => {
    const action = event.target.closest('[data-ap]')?.dataset.ap;
    if (action === 'close') requestClose();
    if (action === 'continue') { $('discard').close(); exitAction = null; $('name').focus(); }
    if (action === 'discard') { const next = exitAction; finishClose(); next?.(); }
    if (action === 'retry') {
      const fields = state.failedFields.filter(field => draft()[field] !== state.preferences[field]);
      savePatch(Object.fromEntries(fields.map(field => [field, draft()[field]])));
    }
  });
  $('main').addEventListener('cancel', event => { event.preventDefault(); requestClose(); });
  $('discard').addEventListener('cancel', event => { event.preventDefault(); $('discard').close(); exitAction = null; $('name').focus(); });
  const previousShow = window.showPage;
  window.showPage = function(id) { if ($('main').open) { requestClose(() => previousShow(id)); return false; } return previousShow(id); };
  window.addEventListener('storage', event => {
    if ((event.key !== null && event.key !== key) || !$('main').open) return;
    if (dirty()) { state.error = 'App打印偏好来源已更新，当前修改尚未保存'; state.feedback = ''; render(); }
    else load();
  });
  window.jiyunAppPrint = {open, close: requestClose, snapshot: () => ({open: $('main').open, draft: draft(), saved: clone(state.preferences), dirty: dirty(), blocked: state.blocked, error: state.error || state.nameError, feedback: state.feedback, serviceConnected: false, printServiceRunning: false, appliedName: null, tasksRead: false})};
  $('enabled').checked = defaults.enabled;
  $('name').value = defaults.displayName;
  render();
  window.lucide?.createIcons();
  if (location.hash === '#app-print') window.jiyunMyAccount.select('app-print');
})();
