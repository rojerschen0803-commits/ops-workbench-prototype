(() => {
  const root = document.getElementById('packed');
  const $ = id => document.getElementById('po-' + id);
  const clone = v => JSON.parse(JSON.stringify(v));
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icon = n => `<i data-lucide="${n}" aria-hidden="true"></i>`;
  const icons = () => window.lucide?.createIcons();
  const names = {refresh:'刷新打包完成',first:'首页',prev:'上一页',next:'下一页',last:'尾页',close:'关闭'};
  const button = (label, ico, action, extra = '') => `<button type="button" class="ib-button ${extra}" data-po="${action}"${label ? '' : ` title="${names[action] || action}" aria-label="${names[action] || action}"`}>${icon(ico)}${label}</button>`;
  const field = (label, control) => `<label class="pk-field">${label}${control}</label>`;
  const check = (id, label) => `<label class="pk-check"><input type="checkbox" id="po-${id}">${label}</label>`;
  const positive = v => Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) <= 10000;
  const money = v => v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v).toFixed(2) : '—';
  const routes = {MYAIR:'标准空运 · 马来西亚',MYSEA:'海运普货 · 马来西亚',SGAIR:'标准空运 · 新加坡',THROAD:'陆运普货 · 泰国'};
  const wh = v => ({GZ:'广州集运中心',SZ:'深圳集运中心'}[v] || v || '未分配');
  const country = v => ({MY:'马来西亚',SG:'新加坡',TH:'泰国'}[v] || v || '未填写');
  const labels = ['选择','#','操作','客户ID','订单状态','订单号','渠道名称','收货人','收货国家','包裹数','预计重量KG','预计费用¥','实际费用¥','申报价值¥','所属袋号','团购名称','代理'];
  const widths = [40,44,168,136,98,208,170,130,96,80,116,108,108,140,126,140,100];
  const state = {source:'demo',page:0,size:20,selected:new Set(),filters:{}};
  let seed, work = null, pending = null, videoWork = null, swapWork = null, exitAction = null;
  let port = null, reader = null, deviceEpoch = 0, reading = null, deviceTarget = null;
  const keys = () => state.source === 'demo' ? ['jiyun-packed-demo','jiyun-packing-demo'] : ['jiyun-quick-orders','jiyun-shipment-orders'];
  const originalBoxes = r => Array.isArray(r.data?.boxes) ? r.data.boxes : Array.isArray(r.boxes) ? r.boxes : [];
  const completed = r => !['待打包','异常件','已取消','已发货','已出库'].includes(r.status) && (r.status === '已打包' || Boolean(r.packing?.packedAt));
  function demo() {
    return Array.from({length:153}, (_, i) => {
      const at = new Date(Date.now() - i * 3600000).toISOString();
      const boxes = Array.from({length:i % 3 === 0 ? 2 : 1}, (_, j) => ({id:`PO-BOX-${i}-${j}`,tracking:`DEMO-WB-${i}-${j}`,length:32,width:24,height:18,weight:j ? 1.82 : 2.36,weightSource:'演示订单资料',items:[{id:`PO-ITEM-${i}-${j}`,name:j?'收纳盒':'棉质T恤',qty:2,price:80,currency:'CNY',unit:'件'}]}));
      return {id:`XY1285300${8716-i}`,status:i % 3 === 0 ? '待支付' : '待发货',createdAt:at,estimatedFee:i%2?574:60,actualFee:i%2?655:313,pickingPrintedAt:i%4===0?at:null,bagNumber:i%4===0?'BAG-101':'',groupName:i%5===0?'北欧集运拼团':'',agent:i%7===0?'华南代理':'',data:{customer:i%2?'CL00916':'CL00828',recipient:['ZHENZHEN WANG','shiyin wang','Xia Yuwei'][i%3],country:['MY','SG','TH'][i%3],warehouse:i%4?'GZ':'SZ',route:['MYAIR','SGAIR','THROAD'][i%3],delivery:i%4?'door':'pickup',phone:'+60 123456789',address:'18 Jalan Ampang',boxes},packing:{boxes:boxes.map(({items,...b})=>b),packedAt:at,operator:'陈龙',note:'',source:'演示数据'}};
    });
  }
  function read(key) {
    const raw = localStorage.getItem(key);
    const rows = raw === null ? (key === 'jiyun-packed-demo' ? clone(seed || (seed = demo())) : []) : JSON.parse(raw);
    if (!Array.isArray(rows) || rows.some(r => !r || typeof r !== 'object' || Array.isArray(r) || typeof r.id !== 'string' || !r.id)) throw Error('订单记录格式异常');
    if (new Set(rows.map(r => r.id)).size !== rows.length) throw Error('存在重复订单号');
    return rows;
  }
  function boxesFor(r) {
    const boxes = r.packing?.boxes;
    if (!Array.isArray(boxes) || !boxes.length || boxes.length > 100 || boxes.some(b => !b || typeof b !== 'object' || typeof b.id !== 'string' || !b.id) || new Set(boxes.map(b => b.id)).size !== boxes.length) throw Error('缺少有效逐箱打包资料，未推算或覆盖');
    return clone(boxes);
  }
  function declared(boxes, data) {
    const values = {};
    for (const b of boxes) for (const it of Array.isArray(b.items) ? b.items : []) {
      if (!it?.currency) continue;
      const n = Number(it.qty) * Number(it.price);
      if (Number.isFinite(n)) values[it.currency] = (values[it.currency] || 0) + n;
    }
    return Object.entries(values).map(([c,v]) => `${c} ${money(v)}`).join('\n') || (data.declared != null ? 'CNY ' + money(data.declared) : '—');
  }
  function validVideo(v) {
    return v && typeof v.id === 'string' && typeof v.url === 'string' && /^data:video\/(mp4|webm|ogg);base64,[a-z\d+/=\r\n]+$/i.test(v.url) && v.url.length <= 4300000;
  }
  function map(r, store) {
    const data = r.data || r.values || {}, boxes = originalBoxes(r);
    return {key:store+'|'+r.id,store,id:r.id,raw:r,data,boxes,customer:String(data.customer||r.customer||r.customerId||''),recipient:String(data.recipient||r.recipient||'未填写'),country:country(data.country||r.country),warehouse:String(data.warehouse||r.warehouse||''),route:routes[data.route]||r.routeName||r.channelName||data.route||'未填写',status:['待支付','待发货'].includes(r.status)?r.status:(r.fulfillmentStatus||r.paymentStatus||r.status||'已打包'),count:Array.isArray(r.packing?.boxes)?r.packing.boxes.length:0,estimatedWeight:boxes.length?boxes.reduce((s,b)=>s+(Number(b.weight)||0),0):Number(data.weight)||0,fee:r.estimatedFee??r.quote?.total,actual:r.actualFee??r.actualCost??r.settledFee,declared:declared(boxes,data),created:r.createdAt,packedAt:r.packing?.packedAt,printed:Boolean(r.pickingPrintedAt),videos:(Array.isArray(r.packingVideos)?r.packingVideos:[]).filter(validVideo),delivery:data.delivery||r.delivery||'',group:r.groupName||r.groupId||'',bag:r.bagNumber||data.bagNumber||'',agent:r.agent||data.agent||''};
  }
  function bundle() {
    try { return {rows:keys().flatMap(k=>read(k).filter(completed).map(r=>map(r,k))),error:''}; }
    catch(e) { return {rows:[],error:'订单读取失败：'+e.message+'，未修改原记录'}; }
  }
  root.innerHTML = `<header class="pk-head"><div class="pk-heading"><span class="v2-glyph"><i data-lucide="package-check" aria-hidden="true"></i></span><div><div class="ib-breadcrumb">订单 ${icon('chevron-right')} 打包完成</div><h1>打包完成 <span class="pk-count" id="po-count">0</span></h1><small id="po-source-label">订单作业 · 本地记录</small></div></div><div class="pk-tools"><div class="pk-source"><button type="button" data-po-source="local" aria-pressed="true">本地记录</button><button type="button" data-po-source="demo" aria-pressed="false">演示数据</button></div>${button('','refresh-cw','refresh')}${button('待打包','package','packing')}${button('装箱 / 装袋','layers','cartoning')}</div></header>
  <div class="pk-filters"><div class="pk-filter-left"><div class="pk-fields">${field('时间','<select id="po-time"><option value="packedAt">打包时间</option><option value="created">创建时间</option></select>')}${field('开始时间','<input type="date" id="po-start">')}${field('结束时间','<input type="date" id="po-end">')}${field('渠道','<select id="po-route"><option value="">全部渠道</option></select>')}${field('仓库','<select id="po-warehouse"><option value="">全部仓库</option><option value="GZ">广州集运中心</option><option value="SZ">深圳集运中心</option></select>')}${field('客户编号','<input id="po-customer" autocomplete="off">')}</div><div class="pk-checks">${check('no-video','未上传视频')}${check('unprinted','未打印拣货单')}${check('group','仅拼团')}${check('door','仅派送')}${check('pickup','仅自提')}</div><div class="pk-error" id="po-filter-error" role="alert"></div></div><div class="pk-query">${field('订单号','<textarea id="po-query" placeholder="请输入订单，多个回车分开"></textarea>')}<div class="pk-query-buttons">${button('查询','search','query')}${button('重置','rotate-ccw','reset')}</div></div></div>
  <div class="pk-toolbar">${button('转为异常件','flag','exception','danger')}${button('打印拣货单','printer','pick-print')}${button('打印打包单','printer','pack-print')}${button('打印落地配面单','printer','delivery-print')}<div class="pk-tools">${button('单箱称重','weight','weigh')}${button('单箱换单','arrow-right-left','swap')}</div></div>
  <div class="pk-preferences">${check('split','分箱打印')}<span class="pk-selection" id="po-selection"></span><span class="pk-feedback" id="po-feedback" role="status"></span></div><div class="pk-table-wrap" id="po-table"></div>
  <footer class="pk-footer"><span id="po-range"></span><div class="pk-pager"><select class="pk-input" id="po-size" aria-label="每页条数"><option value="20">20条</option><option value="50">50条</option><option value="100">100条</option></select>${button('','chevrons-left','first')}${button('','chevron-left','prev')}<label for="po-page">页码</label><input class="pk-input" id="po-page" type="number" min="1" value="1"><span id="po-pages"></span>${button('','chevron-right','next')}${button('','chevrons-right','last')}</div></footer>`;
  const dialog = (id,title,body,foot,wide=false) => `<dialog class="ib-dialog pk-dialog po-dialog ${wide?'wide':''}" id="po-${id}"><div class="ib-dialog-head"><h2>${title}</h2>${button('','x','close')}</div><div class="ib-dialog-body">${body}</div><div class="ib-dialog-foot">${foot}</div></dialog>`;
  document.body.insertAdjacentHTML('beforeend',
    dialog('work','打包资料复核',`<dl class="pk-meta" id="po-work-meta"></dl><div class="po-lock" id="po-lock"></div><div id="po-work-boxes"></div>${field('复核备注 / 原因 *','<textarea id="po-work-note" maxlength="300"></textarea>')}<div class="pk-error" id="po-work-error" role="alert"></div>`,button('取消','undo-2','close')+button('读取本箱重量','weight','device')+button('核对并保存','check','review-work','primary'),true)+
    dialog('review','保存打包复核',`<div id="po-review-body"></div>${check('verified','已核对本次逐箱资料，保留原支付与发货状态')}<div class="pk-error" id="po-review-error" role="alert"></div>`,button('返回核对','arrow-left','close')+button('确认保存','save','confirm-work','primary'),true)+
    dialog('device','读取单箱重量',`<p class="pk-notice" id="po-device-target"></p><div class="po-swap-grid">${field('读数来源','<select id="po-device-mode"><option value="demo">演示电子秤</option><option value="serial">串口电子秤</option></select>')}${field('波特率','<select id="po-baud"><option>9600</option><option>19200</option><option>115200</option></select>')}</div><div class="po-device-readout"><span id="po-reading">0.000</span><small>KG</small></div><p class="po-hint" id="po-device-status">等待演示称重</p><div class="pk-error" id="po-device-error" role="alert"></div>`,button('取消','undo-2','close')+button('设备连接','usb','connect')+button('读取重量','weight','read','primary'))+
    dialog('video','补传打包视频',`<p class="pk-notice" id="po-video-order"></p><div class="po-file">${field('视频文件','<input id="po-video-file" type="file" accept="video/mp4,video/webm,video/ogg">')}<small>本地视频 · MP4 / WebM / Ogg · 单个不超过 3 MB</small></div><div class="po-video-list" id="po-video-list"></div><video class="po-video" id="po-video-preview" controls hidden></video><div class="pk-error" id="po-video-error" role="alert"></div>`,button('关闭','x','close')+button('保存本地视频','check','save-video','primary'))+
    dialog('swap','单箱换单',`<p class="pk-notice" id="po-swap-order"></p><div class="po-swap-grid">${field('箱件','<select id="po-swap-box"></select>')}${field('原单号','<input id="po-old-tracking" readonly>')}${field('新快递单号 *','<input id="po-new-tracking" maxlength="80" autocomplete="off">')}${field('换单原因 *','<input id="po-swap-reason" maxlength="300">')}</div><p class="po-hint">仅替换选中箱件的单号，保留旧单记录。不会创建承运商面单。</p>${check('swap-verified','已核对新单号与实物箱件')}<div class="pk-error" id="po-swap-error" role="alert"></div>`,button('取消','undo-2','close')+button('确认换单','arrow-right-left','confirm-swap','primary'))+
    dialog('exception','转为异常件',`<p class="pk-notice" id="po-exception-summary"></p>${field('异常原因 *','<textarea id="po-reason" maxlength="300"></textarea>')}<div class="pk-error" id="po-exception-error" role="alert"></div>`,button('取消','undo-2','close')+button('确认转异常','flag','confirm-exception','danger'))+
    dialog('print','打印预览',`<p class="pk-notice" id="po-print-notice"></p><div id="po-print-body"></div>`,button('关闭','x','close')+button('打印','printer','native-print','primary'),true)+
    dialog('history','操作记录','<ol class="po-history" id="po-history-body"></ol>',button('关闭','x','close'))+
    dialog('notice','操作结果','<p class="pk-notice" id="po-notice-body"></p>',button('返回','arrow-left','close','primary'))+
    dialog('discard','放弃未保存资料？','<p class="pk-notice">本次草稿尚未保存，已保存资料与历史记录不会删除。</p>',button('继续处理','arrow-left','close')+button('放弃修改','x','discard','danger')));
  const subnav = document.querySelector('.qo-order-subnav');
  subnav.querySelector('[data-page=packing]').insertAdjacentHTML('afterend','<button type="button" data-page="packed">打包完成</button>');
  const notice = msg => { $('notice-body').textContent = msg; $('notice').showModal(); };
  function matches(rows) {
    const f = state.filters;
    return rows.filter(r => {
      const date = new Date(r[f.time || 'packedAt']).getTime();
      return (!f.start || date >= new Date(f.start+'T00:00:00').getTime()) && (!f.end || date <= new Date(f.end+'T23:59:59.999').getTime()) && (!f.customer || r.customer.toLowerCase().includes(f.customer.toLowerCase())) && (!f.warehouse || r.warehouse===f.warehouse) && (!f.route || r.route===f.route) && (!f.ids?.length || f.ids.includes(r.id.toUpperCase())) && (!f['no-video'] || !r.videos.length) && (!f.unprinted || !r.printed) && (!f.group || Boolean(r.group || r.raw.parentOrderId)) && (!f.door || r.delivery==='door') && (!f.pickup || r.delivery==='pickup');
    }).sort((a,b)=>(new Date(b.packedAt).getTime()||0)-(new Date(a.packedAt).getTime()||0));
  }
  function render() {
    const b = bundle(), rows = matches(b.rows), pages = Math.ceil(rows.length / state.size);
    state.page = Math.max(0,Math.min(state.page,pages-1));
    const chunk = rows.slice(state.page*state.size,(state.page+1)*state.size);
    for (const k of state.selected) if (!rows.some(r=>r.key===k)) state.selected.delete(k);
    $('count').textContent = b.rows.length;
    $('source-label').textContent = '订单作业 · '+(state.source==='demo'?'独立演示数据':'本地记录');
    root.querySelectorAll('[data-po-source]').forEach(n=>n.setAttribute('aria-pressed',String(n.dataset.poSource===state.source)));
    const route = $('route').value;
    $('route').innerHTML = '<option value="">全部渠道</option>'+[...new Set(b.rows.map(r=>r.route))].map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('');
    $('route').value = route;
    $('table').innerHTML = `<table class="po-table" style="width:${widths.reduce((a,b)=>a+b,0)}px"><colgroup>${widths.map(w=>`<col style="width:${w}px">`).join('')}</colgroup><thead><tr>${labels.map((l,i)=>`<th${i>=9&&i<=13?' class="pk-number"':''}>${i===0?'<input type="checkbox" id="po-select-page" aria-label="选择当前页">':esc(l)}</th>`).join('')}</tr></thead><tbody>`+chunk.map((r,j)=>{
      const v = [`<input type="checkbox" data-po-select="${esc(r.key)}" aria-label="选择${esc(r.id)}" ${state.selected.has(r.key)?'checked':''}>`,state.page*state.size+j+1,`<div class="po-ops"><button class="ib-button primary" type="button" data-po-pack="${esc(r.key)}">${icon('package-check')}打包</button><button class="ib-button" type="button" data-po-video="${esc(r.key)}">${icon('video')}补传视频</button></div>${r.videos.length?`<span class="po-video-meta">本地视频 ${r.videos.length}</span>`:''}`,esc(r.customer||'未分配'),`<span class="po-state ${r.status==='待支付'?'wait':r.status==='待发货'?'ready':''}">${esc(r.status)}</span>`,`<div class="pk-order-id"><span>${esc(r.id)}</span><button class="pk-copy" type="button" data-po-copy="${esc(r.id)}" title="复制订单号" aria-label="复制${esc(r.id)}">${icon('copy')}</button><button class="pk-copy" type="button" data-po-history="${esc(r.key)}" title="操作记录" aria-label="操作记录">${icon('history')}</button></div>${r.printed?'<span class="pk-muted">拣货单已登记打印</span>':''}`,esc(r.route),esc(r.recipient),esc(r.country),r.count,r.estimatedWeight.toFixed(3),money(r.fee),money(r.actual),esc(r.declared).replace(/\n/g,'<br>'),esc(r.bag||'—'),esc(r.group||'—'),esc(r.agent||'—')];
      return `<tr class="${state.selected.has(r.key)?'selected':''}">${v.map((s,i)=>`<td${i>=9&&i<=13?' class="pk-number"':''}>${s}</td>`).join('')}</tr>`;
    }).join('')+'</tbody></table>'+(!chunk.length?`<div class="pk-empty">${icon(b.error?'circle-alert':b.rows.length?'search-x':'package-check')}<span>${esc(b.error||(b.rows.length?'未找到匹配订单':'暂无打包完成订单'))}</span></div>`:'');
    const select = $('select-page');
    select.checked = Boolean(chunk.length)&&chunk.every(r=>state.selected.has(r.key));
    select.indeterminate = chunk.some(r=>state.selected.has(r.key))&&!select.checked;
    select.disabled = !chunk.length;
    $('selection').textContent = state.selected.size ? '已选择 '+state.selected.size+' 单' : '';
    $('feedback').textContent = b.error || '查询结果 '+rows.length+' 条';
    $('range').textContent = `条数 ${rows.length} · 页数 ${pages}`;
    $('pages').textContent = '/ '+pages;
    $('page').value = pages?state.page+1:1;
    $('page').max = pages||1;
    $('page').disabled = !pages;
    for (const a of ['first','prev','next','last']) root.querySelector(`[data-po=${a}]`).disabled = !pages || (['first','prev'].includes(a)?state.page===0:state.page===pages-1);
    for (const a of ['exception','pick-print','pack-print','delivery-print','weigh','swap']) root.querySelector(`[data-po=${a}]`).disabled = !state.selected.size || Boolean(b.error) || (['weigh','swap'].includes(a)&&state.selected.size!==1);
    icons();
  }
  function query() {
    const f = {};
    for (const k of ['time','start','end','customer','route','warehouse']) f[k]=$(k).value.trim();
    for (const k of ['no-video','unprinted','group','door','pickup']) f[k]=$(k).checked;
    f.ids = [...new Set($('query').value.split(/[\s,，;；]+/).filter(Boolean).map(v=>v.toUpperCase()))];
    const error = f.start&&f.end&&f.start>f.end?'开始时间不能晚于结束时间':f.door&&f.pickup?'仅派送与仅自提不能同时选择':f.ids.length>200?'单次查询最多200个订单号':'';
    $('filter-error').textContent = error;
    if(error)return;
    state.filters=f;state.page=0;state.selected.clear();render();
  }
  function selected() {
    const b=bundle();if(b.error)throw Error(b.error);
    const rows=b.rows.filter(r=>state.selected.has(r.key));if(!rows.length)throw Error('请先选择订单');return rows;
  }
  function fingerprint(r) { return JSON.stringify(r.raw); }
  function lockReason(row, boxId) {
    const key=state.source==='demo'?'jiyun-containers-demo':'jiyun-containers',raw=localStorage.getItem(key);
    if(raw===null)return '';
    let a;try{a=JSON.parse(raw);}catch{throw Error('箱袋记录读取失败，暂不可修改打包资料');}
    if(!Array.isArray(a)||a.some(c=>!c||typeof c.number!=='string'||!Array.isArray(c.items)))throw Error('箱袋记录格式异常，暂不可修改打包资料');
    for(const c of a)for(const u of c.items){if(!u||typeof u.key!=='string'||typeof u.store!=='string'||typeof u.orderId!=='string'||typeof u.packageId!=='string')throw Error('箱袋占用明细异常，暂不可修改');if(u.store===row.store&&u.orderId===row.id&&(!boxId||u.packageId===boxId))return `箱件已装入 ${c.number}，请先在装箱 / 装袋中移出后再修改。`;}
    return '';
  }
  // A target fingerprint and container reservations are checked again at commit time.
  function commit(rows, type, transform, guard=true) {
    if(!rows.length||new Set(rows.map(r=>r.store)).size!==1)throw Error('请选择同一来源的订单，避免部分保存');
    const key=rows[0].store,fresh=read(key),targets=new Map(rows.map(r=>[r.id,r]));
    for(const row of rows){const r=fresh.find(r=>r.id===row.id);if(!r||!completed(r)||JSON.stringify(r)!==fingerprint(row))throw Error('订单已被其他窗口更新，请关闭后刷新核对');if(r.operationHistory!=null&&!Array.isArray(r.operationHistory))throw Error('订单操作历史格式异常');if(guard){const reason=lockReason(row);if(reason)throw Error(reason);}}
    const at=new Date().toISOString();
    const next=fresh.map(r=>{const row=targets.get(r.id);if(!row)return r;const n=transform(clone(r),row,at);n.operationHistory=[...(n.operationHistory||[]),{type,at,operator:'陈龙'}];return n;});
    try{localStorage.setItem(key,JSON.stringify(next));}catch{throw Error('保存失败，原记录未修改，请检查本地存储空间');}
    for(const e of ['jiyun:quick-orders-changed','jiyun:packing-changed','jiyun:packed-changed'])window.dispatchEvent(new Event(e));
  }
  function meta(row) { return [['订单号',row.id],['订单状态',row.status],['客户ID',row.customer],['收货人',row.recipient],['收货国家',row.country],['渠道',row.route],['预计费用¥',money(row.fee)],['实际费用¥',money(row.actual)],['申报价值',row.declared],['打包时间',row.packedAt?new Date(row.packedAt).toLocaleString('zh-CN'):'未提供']].map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join(''); }
  function workSnapshot() { return JSON.stringify({boxes:work?.boxes,note:$('work-note').value}); }
  function openWork(row,mode='pack') {
    work={row:clone(row),boxes:boxesFor(row.raw),mode,active:0};
    $('work-meta').innerHTML=meta(row);$('work-note').value='';$('work-error').textContent='';
    $('lock').textContent=lockReason(row);
    $('work').querySelector('h2').textContent=mode==='weigh'?'单箱称重':'打包资料复核';
    drawBoxes();work.initial=workSnapshot();$('work').showModal();$('work').querySelector('.ib-dialog-body').scrollTop=0;icons();
  }
  function drawBoxes() {
    $('work-boxes').innerHTML=work.boxes.map((b,i)=>`<section class="po-work-box"><h3><label><input type="radio" name="po-active" data-po-active="${i}" ${work.active===i?'checked':''}><span>#${i+1} · ${esc(b.id)}</span></label><small>${esc(b.weightSource||'订单资料')} · ${esc(b.tracking||work.row.boxes.find(v=>v.id===b.id)?.tracking||'未分配单号')}</small></h3><div class="pk-measures">${['length','width','height','weight'].map((k,j)=>field(['长 CM','宽 CM','高 CM','实重 KG'][j],`<input type="number" data-po-box="${i}" data-po-field="${k}" value="${esc(b[k]??0)}" min="0" max="10000" step="${k==='weight'?'.001':'.1'}" ${$('lock').textContent||(work.mode==='weigh'&&(i!==work.active||k!=='weight'))?'disabled':''}>`)).join('')}<button type="button" class="ib-button" data-po-device="${i}" title="读取第${i+1}箱重量" aria-label="读取第${i+1}箱重量" ${$('lock').textContent?'disabled':''}>${icon('weight')}</button></div></section>`).join('');
    $('work').querySelector('[data-po=review-work]').disabled=Boolean($('lock').textContent);
    $('work').querySelector('[data-po=device]').disabled=Boolean($('lock').textContent);icons();
  }
  function reviewWork() {
    if(!work)return;
    if(!$('work-note').value.trim())throw Error('请填写复核备注 / 原因');
    for(const b of work.boxes)if(!['weight','length','width','height'].every(k=>positive(b[k])))throw Error('每箱重量与尺寸必须大于0且不超过10000');
    const reason=lockReason(work.row);if(reason)throw Error(reason);
    pending={kind:'work',row:clone(work.row),boxes:clone(work.boxes),snapshot:workSnapshot(),note:$('work-note').value.trim(),source:state.source,mode:work.mode};
    $('review-body').innerHTML=`<p class="pk-notice">${esc(work.row.id)} · 保留 ${esc(work.row.status)} · 不重算实际费用</p><table class="pk-detail-table"><thead><tr><th>箱件</th><th>原实重 KG</th><th>本次实重 KG</th><th>尺寸 CM</th><th>来源</th></tr></thead><tbody>${work.boxes.map(b=>`<tr><td>${esc(b.id)}</td><td>${esc(work.row.raw.packing.boxes.find(v=>v.id===b.id)?.weight)}</td><td>${esc(b.weight)}</td><td>${esc(b.length)} × ${esc(b.width)} × ${esc(b.height)}</td><td>${esc(b.weightSource)}</td></tr>`).join('')}</tbody></table>`;
    $('verified').checked=false;$('review-error').textContent='';$('review').showModal();icons();
  }
  function confirmWork() {
    try{
      if(!pending||pending.kind!=='work'||!work)return;
      if(!$('verified').checked)throw Error('请先勾选已核对逐箱资料');
      if(pending.source!==state.source||pending.snapshot!==workSnapshot())throw Error('资料已变化，请返回重新核对');
      commit([pending.row],pending.mode==='weigh'?'单箱称重复核':'打包资料复核',(r,row,at)=>{
        if(r.packing.revisions!=null&&!Array.isArray(r.packing.revisions))throw Error('打包复核历史格式异常');
        r.packing={...r.packing,boxes:pending.boxes,revisions:[...(r.packing.revisions||[]),{at,operator:'陈龙',reason:pending.note,previousBoxes:clone(r.packing.boxes)}],reviewedAt:at};return r;
      });
      pending=null;work.initial=workSnapshot();$('review').close();$('work').close();render();notice('打包资料已保存，原支付 / 发货状态、申报与费用资料保留。');
    }catch(e){$('review-error').textContent=e.message;}
  }
  async function release() {
    deviceEpoch++;const oldReader=reader,oldPort=port;reader=port=null;reading=null;
    try{await oldReader?.cancel();}catch{}try{oldReader?.releaseLock();}catch{}try{await oldPort?.close();}catch{}
    updateReading();
  }
  function updateReading() { $('reading').textContent=reading?reading.kg.toFixed(3):'0.000';$('device-status').textContent=reading?(reading.stable?'稳定读数':'不稳定，暂不可读取'):$('device-mode').value==='serial'?(port?'已连接，等待读数':'串口未连接'):'等待演示称重'; }
  function openDevice(index) { if(!work)return;const reason=lockReason(work.row);if(reason)throw Error(reason);work.active=index;drawBoxes();deviceTarget={key:work.row.key,id:work.boxes[index].id,source:state.source};$('device-target').textContent=work.row.id+' / '+deviceTarget.id;$('device-error').textContent='';$('device-mode').value='demo';release();$('device').showModal();icons(); }
  async function connect() {
    if($('device-mode').value!=='serial'){ $('device-status').textContent='演示模式 · 读取重量使用 2.360 KG';return; }
    if(!navigator.serial){$('device-error').textContent='此浏览器不支持串口设备，请使用支持 Web Serial 的桌面浏览器';return;}
    await release();const epoch=deviceEpoch;
    try{
      const p=await navigator.serial.requestPort();if(epoch!==deviceEpoch||!$('device').open)return;
      await p.open({baudRate:Number($('baud').value)});if(epoch!==deviceEpoch||!$('device').open){await p.close();return;}
      port=p;reader=p.readable.getReader();updateReading();let buffer='';const decoder=new TextDecoder();
      while(reader&&epoch===deviceEpoch){const current=reader,{value,done}=await current.read();if(done)break;buffer+=decoder.decode(value,{stream:true});const lines=buffer.split(/\r?\n/);buffer=lines.pop().slice(-256);for(const line of lines){const v=window.jiyunQuickOrder.parseScaleLine(line.trim());if(v){reading=v;updateReading();}}}
      if(epoch===deviceEpoch)await release();
    }catch(e){if(epoch===deviceEpoch){await release();$('device-error').textContent=e.name==='NotFoundError'?'未选择设备':'设备连接中断，请重试';}}
  }
  function applyReading() {
    try{
      if(!work||!deviceTarget||deviceTarget.key!==work.row.key||deviceTarget.source!==state.source)throw Error('称重对象已变化，请重新选择箱件');
      const v=$('device-mode').value==='demo'?{kg:2.36,stable:true,at:Date.now()}:reading;
      if(!v||!v.stable||!positive(v.kg)||Date.now()-v.at>20000)throw Error('没有20秒内的稳定有效读数');
      const reason=lockReason(work.row);if(reason)throw Error(reason);
      const b=work.boxes.find(b=>b.id===deviceTarget.id);if(!b)throw Error('箱件不存在');
      b.weight=v.kg;b.weightSource=$('device-mode').value==='demo'?'演示称重':'串口电子秤';drawBoxes();$('device').close();
    }catch(e){$('device-error').textContent=e.message;}
  }
  function openVideo(row) {
    if(row.raw.packingVideos!=null&&!Array.isArray(row.raw.packingVideos))throw Error('视频记录格式异常');
    videoWork={row:clone(row),file:null,url:null};$('video-file').value='';$('video-error').textContent='';$('video-order').textContent=row.id+' · '+(state.source==='demo'?'演示订单':'本地记录');$('video-preview').hidden=true;$('video-preview').removeAttribute('src');
    $('video-list').innerHTML=row.videos.map(v=>`<button type="button" data-po-play="${esc(v.id)}"><span>${esc(v.name||'打包视频')}</span><small>${(Number(v.size||0)/1024).toFixed(0)} KB · 本地视频</small></button>`).join('');$('video').showModal();icons();
  }
  async function loadVideo(file) {
    const target=videoWork;if(!target)return;
    const version=(target.version||0)+1;target.version=version;
    target.file=null;target.url=null;$('video-error').textContent='';$('video-preview').hidden=true;
    if(!file)return;
    try{
      if(!['video/mp4','video/webm','video/ogg'].includes(file.type)||!file.size||file.size>3*1024*1024)throw Error('请选择不超过3 MB的有效 MP4 / WebM / Ogg 视频');
      const url=await new Promise((resolve,reject)=>{const f=new FileReader();f.onload=()=>resolve(f.result);f.onerror=()=>reject(Error('视频读取失败'));f.readAsDataURL(file);});
      await new Promise((resolve,reject)=>{const v=document.createElement('video');let done=false;const finish=error=>{if(done)return;done=true;clearTimeout(timer);v.removeAttribute('src');error?reject(error):resolve();};const timer=setTimeout(()=>finish(Error('视频无法解码，请更换文件')),8000);v.preload='auto';v.onloadedmetadata=()=>{if(v.videoWidth>0&&v.videoHeight>0&&(v.duration>0||v.duration===Infinity))finish();else finish(Error('视频内容无效'));};v.onerror=()=>finish(Error('视频无法解码，请更换文件'));v.src=url;});
      if(videoWork!==target||target.version!==version||!$('video').open)return;
      target.file={name:file.name,type:file.type,size:file.size};target.url=url;$('video-preview').src=url;$('video-preview').hidden=false;
    }catch(e){if(videoWork===target&&target.version===version)$('video-error').textContent=e.message;}
  }
  function saveVideo() {
    try{
      if(!videoWork?.file||!videoWork.url)throw Error('请先选择并核对有效视频');
      const v={id:crypto.randomUUID(),...videoWork.file,url:videoWork.url,at:new Date().toISOString(),operator:'陈龙'};
      if(!validVideo(v))throw Error('视频格式无效');
      commit([videoWork.row],'保存本地打包视频',r=>{if(r.packingVideos!=null&&!Array.isArray(r.packingVideos))throw Error('视频记录格式异常');if((r.packingVideos||[]).length>=5)throw Error('每单最多保存5个本地视频');r.packingVideos=[...(r.packingVideos||[]),v];return r;},false);
      $('video').close();render();notice('本地视频已保存。未上传服务器。');
    }catch(e){$('video-error').textContent=e.message;}
  }
  function openSwap(row) {
    const reason=lockReason(row);if(reason)throw Error(reason);
    const boxes=boxesFor(row.raw);swapWork={row:clone(row),boxes};$('swap-order').textContent=row.id+' · '+row.status;
    $('swap-box').innerHTML=boxes.map((b,i)=>`<option value="${esc(b.id)}">#${i+1} · ${esc(b.id)}</option>`).join('');$('new-tracking').value='';$('swap-reason').value='';$('swap-verified').checked=false;$('swap-error').textContent='';oldTracking();$('swap').showModal();icons();
  }
  function tracking(row,b) { return b.tracking||row.boxes.find(v=>v.id===b.id)?.tracking||''; }
  function oldTracking() { const b=swapWork?.boxes.find(b=>b.id===$('swap-box').value);$('old-tracking').value=b?tracking(swapWork.row,b):''; }
  function confirmSwap() {
    try{
      if(!swapWork)return;
      const row=swapWork.row,id=$('swap-box').value,next=$('new-tracking').value.trim(),reason=$('swap-reason').value.trim(),box=swapWork.boxes.find(b=>b.id===id);
      if(!box)throw Error('请选择有效箱件');
      if(!/^[A-Za-z0-9][A-Za-z0-9_-]{3,79}$/.test(next))throw Error('新单号应为4至80位字母、数字、下划线或短横线');
      if(next.toUpperCase()===tracking(row,box).toUpperCase())throw Error('新旧单号不能相同');
      if(!reason)throw Error('请填写换单原因');if(!$('swap-verified').checked)throw Error('请先核对新单号与实物箱件');
      for(const store of keys())for(const r of read(store)){const peer=map(r,store);for(const b of Array.isArray(r.packing?.boxes)?r.packing.boxes:originalBoxes(r))if(!(store===row.store&&r.id===row.id&&b.id===id)&&tracking(peer,b).toUpperCase()===next.toUpperCase())throw Error('新单号已被其他箱件使用');}
      commit([row],'单箱换单',(r,old,at)=>{if(r.waybillHistory!=null&&!Array.isArray(r.waybillHistory))throw Error('换单历史格式异常');const b=r.packing.boxes.find(b=>b.id===id);if(!b)throw Error('箱件已变化');r.waybillHistory=[...(r.waybillHistory||[]),{boxId:id,previous:tracking(row,box),next,reason,at,operator:'陈龙'}];b.tracking=next;return r;});
      $('swap').close();render();notice('选中箱件已换单，旧单号与原因已保留。未生成承运商面单。');
    }catch(e){$('swap-error').textContent=e.message;}
  }
  function print(kind) {
    const rows=selected();
    if(kind==='delivery')throw Error('尚未接入落地配面单模板与承运商接口，不能生成有效物流面单。请先核对实际面单数据。');
    const split=$('split').checked;
    $('print-notice').textContent=`${rows.length} 单 · ${split?'分箱打印':'按订单打印'} · ${state.source==='demo'?'演示数据':'本地记录'} · 不登记打印成功`;
    $('print-body').innerHTML=rows.flatMap(r=>{
      const boxes=boxesFor(r.raw),sets=split?boxes.map(b=>[b]):[boxes];
      return sets.map(set=>`<section class="po-print-sheet"><h3>${kind==='pick'?'拣货单':'打包单'}${split?' / '+esc(set[0].id):''}</h3><dl class="pk-meta">${meta(r)}</dl><table class="pk-detail-table"><thead><tr><th>箱件 / 快递单号</th><th>尺寸 CM</th><th>实重 KG / 来源</th><th>商品申报</th></tr></thead><tbody>${set.map(b=>`<tr><td>${esc(b.id)}<br>${esc(tracking(r,b)||'未分配')}</td><td>${esc(b.length)} × ${esc(b.width)} × ${esc(b.height)}</td><td>${esc(b.weight)} / ${esc(b.weightSource||'订单资料')}</td><td>${(r.boxes.find(v=>v.id===b.id)?.items||[]).map(it=>`${esc(it.name)} × ${esc(it.qty)} ${esc(it.unit||'')} / ${esc(it.currency||'未设置币种')} ${money(it.price)}`).join('<br>')||'未提供逐箱申报'}</td></tr>`).join('')}</tbody></table><p>收货地址：${esc([r.data.province,r.data.city,r.data.street,r.data.house,r.data.address,r.data.postcode].filter(Boolean).join(' '))}\n所属袋号：${esc(r.bag||'未分配')}</p></section>`);
    }).join('');$('print').showModal();icons();
  }
  function nativePrint() {
    const f=document.createElement('iframe');f.title='打包完成打印';f.style.cssText='position:fixed;width:0;height:0;border:0';document.body.appendChild(f);
    f.onload=()=>{try{f.contentWindow.addEventListener('afterprint',()=>f.remove(),{once:true});f.contentWindow.print();}catch{f.remove();notice('无法打开浏览器打印，请重试');}};
    const d=f.contentDocument;d.open();d.write('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>订单打印</title><style>body{font:12px sans-serif;color:#222}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ddd;padding:8px;text-align:left}section{break-after:page}dt{color:#666}dd{margin:0 0 8px}p{white-space:pre-line}</style><body>'+$('print-body').innerHTML+'</body></html>');d.close();setTimeout(()=>f.remove(),60000);
  }
  function requestClose(d) { if(d.id==='po-work'&&work&&workSnapshot()!==work.initial){$('discard').showModal();return;}d.close(); }
  document.addEventListener('click',async e=>{
    const src=e.target.closest('[data-po-source]');if(src){state.source=src.dataset.poSource;state.page=0;state.selected.clear();render();return;}
    try{
      for(const [attr,fn]of [['pack',r=>openWork(r)],['video',openVideo],['history',r=>{$('history-body').innerHTML=(r.raw.operationHistory||[]).map(h=>`<li>${esc(h?.type)} · ${esc(h?.at)} · ${esc(h?.operator)}</li>`).join('')+(r.raw.waybillHistory||[]).map(h=>`<li>${esc(h?.boxId)}：${esc(h?.previous||'未分配')} → ${esc(h?.next)}<br>${esc(h?.reason)}</li>`).join('')||'<li>暂无操作记录</li>';$('history').showModal();icons();}]]){const n=e.target.closest(`[data-po-${attr}]`);if(n){const b=bundle();if(b.error)throw Error(b.error);const r=b.rows.find(r=>r.key===n.dataset['po'+attr[0].toUpperCase()+attr.slice(1)]);if(r)fn(r);return;}}
      const dev=e.target.closest('[data-po-device]');if(dev){openDevice(Number(dev.dataset.poDevice));return;}
      const play=e.target.closest('[data-po-play]');if(play){const v=videoWork?.row.videos.find(v=>v.id===play.dataset.poPlay);if(v){$('video-preview').src=v.url;$('video-preview').hidden=false;}return;}
      const copy=e.target.closest('[data-po-copy]');if(copy){try{await navigator.clipboard.writeText(copy.dataset.poCopy);$('feedback').textContent='订单号已复制';}catch{notice('复制不可用：'+copy.dataset.poCopy);}return;}
      const t=e.target.closest('[data-po]');if(!t||t.disabled)return;const a=t.dataset.po;
      if(a==='close'){requestClose(t.closest('dialog'));return;}
      if(a==='discard'){$('discard').close();if(work)work.initial=workSnapshot();$('work').close();const go=exitAction;exitAction=null;if(go)go();return;}
      if(a==='refresh'){render();return;}if(['packing','cartoning'].includes(a)){window.showPage(a);return;}
      if(a==='query'){query();return;}if(a==='reset'){for(const k of ['start','end','customer','route','warehouse','query'])$(k).value='';$('time').value='packedAt';for(const k of ['no-video','unprinted','group','door','pickup'])$(k).checked=false;query();return;}
      if(['first','prev','next','last'].includes(a)){const pages=Math.ceil(matches(bundle().rows).length/state.size);state.page=a==='first'?0:a==='last'?pages-1:state.page+(a==='prev'?-1:1);render();return;}
      if(a==='weigh'){openWork(selected()[0],'weigh');return;}if(a==='swap'){openSwap(selected()[0]);return;}
      if(a==='review-work'){try{reviewWork();}catch(err){$('work-error').textContent=err.message;}return;}if(a==='confirm-work'){confirmWork();return;}
      if(a==='device'){openDevice(work.active);return;}if(a==='connect'){await connect();return;}if(a==='read'){applyReading();return;}
      if(a==='save-video'){saveVideo();return;}if(a==='confirm-swap'){confirmSwap();return;}
      if(a==='exception'){const rows=selected();if(new Set(rows.map(r=>r.store)).size!==1)throw Error('请选择同一来源的订单');for(const r of rows){const reason=lockReason(r);if(reason)throw Error(reason);}pending={kind:'exception',rows:clone(rows),source:state.source};$('exception-summary').textContent='已选择 '+rows.length+' 单；异常订单将移出打包完成队列。';$('reason').value='';$('exception-error').textContent='';$('exception').showModal();icons();return;}
      if(a==='confirm-exception'){try{if(!pending||pending.kind!=='exception')return;const reason=$('reason').value.trim();if(!reason)throw Error('请填写异常原因');if(pending.source!==state.source)throw Error('数据来源已变化');commit(pending.rows,'打包完成转异常',(r,row,at)=>{r.exception={...(r.exception||{}),reason,at,operator:'陈龙',previousStatus:r.status};r.status='异常件';return r;});pending=null;$('exception').close();render();notice('已转为异常件，原始打包与费用资料保留。');}catch(err){$('exception-error').textContent=err.message;}return;}
      if(a.endsWith('-print')&&a!=='native-print'){print(a.split('-')[0]);return;}if(a==='native-print')nativePrint();
    }catch(err){notice(err.message);}
  });
  document.addEventListener('change',e=>{
    const n=e.target;
    if(n.matches('[data-po-select]')){n.checked?state.selected.add(n.dataset.poSelect):state.selected.delete(n.dataset.poSelect);render();}
    else if(n.id==='po-select-page'){matches(bundle().rows).slice(state.page*state.size,(state.page+1)*state.size).forEach(r=>n.checked?state.selected.add(r.key):state.selected.delete(r.key));render();}
    else if(n.id==='po-size'){state.size=Number(n.value);state.page=0;render();}
    else if(n.id==='po-page'){if(Number.isInteger(Number(n.value))&&Number(n.value)>=1)state.page=Number(n.value)-1;render();}
    else if(n.matches('[data-po-active]')&&work){work.active=Number(n.dataset.poActive);drawBoxes();}
    else if(n.id==='po-video-file')loadVideo(n.files[0]);
    else if(n.id==='po-swap-box')oldTracking();
    else if(n.id==='po-device-mode'||n.id==='po-baud')release();
  });
  $('work').addEventListener('input',e=>{const n=e.target;if(n.dataset.poField&&work){const b=work.boxes[Number(n.dataset.poBox)];b[n.dataset.poField]=n.value===''?0:Number(n.value);if(n.dataset.poField==='weight')b.weightSource='手动填写';}});
  $('work').addEventListener('cancel',e=>{e.preventDefault();requestClose($('work'));});
  $('work').addEventListener('close',()=>{work=null;if($('device').open)$('device').close();release();});
  $('device').addEventListener('close',()=>{deviceTarget=null;release();});
  $('video').addEventListener('close',()=>{videoWork=null;$('video-preview').pause();$('video-preview').removeAttribute('src');$('video-preview').load();});
  $('swap').addEventListener('close',()=>{swapWork=null;});
  $('discard').addEventListener('close',()=>{exitAction=null;});
  const priorShow=window.showPage;
  window.showPage=id=>{if(id!=='packed'&&root.classList.contains('active')&&work&&workSnapshot()!==work.initial){exitAction=()=>priorShow(id);$('discard').showModal();return;}priorShow(id);};
  document.addEventListener('click',e=>{const nav=e.target.closest('[data-page]');if(nav&&nav.dataset.page!=='packed'&&root.classList.contains('active')&&work&&workSnapshot()!==work.initial){e.preventDefault();e.stopImmediatePropagation();exitAction=()=>priorShow(nav.dataset.page);$('discard').showModal();}},true);
  const activate=()=>{const active=root.classList.contains('active');document.body.classList.toggle('packed-mode',active);subnav.querySelector('[data-page=packed]').classList.toggle('active',active);if(active){document.body.classList.add('inbound-mode');document.querySelector('.nav-item[data-page=shipment]').classList.add('active');render();}else{for(const d of document.querySelectorAll('dialog[id^=po-][open]'))d.close();release();}};
  new MutationObserver(activate).observe(root,{attributes:true,attributeFilter:['class']});
  window.addEventListener('jiyun:packing-changed',()=>{if(root.classList.contains('active'))render();});
  window.addEventListener('storage',e=>{if(keys().includes(e.key)&&root.classList.contains('active'))render();});
  window.addEventListener('pagehide',release);
  window.addEventListener('beforeunload',e=>{if(work&&workSnapshot()!==work.initial){e.preventDefault();e.returnValue='';}});
  window.jiyunPacked={rows:()=>clone(bundle()),snapshot:()=>clone({source:state.source,work,selected:[...state.selected]})};
  render();if(location.hash==='#packed')window.showPage('packed');
})();
