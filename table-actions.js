/* 统一列序：把「操作」列移动到表格最后一列
   适用于所有动态渲染的表格（含分页、弹窗内的表格），
   新增表格无需额外改动，只要表头文字是「操作」即可。 */
(() => {
  const LABEL = '操作';
  const label = th => (th?.textContent || '').trim();

  function moveActionColumn(table) {
    const head = table.tHead?.rows?.[0];
    if (!head) return;
    const ths = [...head.cells];
    const total = ths.length;
    const index = ths.findIndex(th => label(th) === LABEL);
    if (index < 0 || index === total - 1) return;

    // 表头
    head.appendChild(ths[index]);

    // 列宽（<col> 数量与表头一致时才同步移动）
    const cols = table.querySelector('colgroup')?.children;
    if (cols && cols.length === total && cols[index]) cols[total - 1].after(cols[index]);

    // 数据行与合计行（跳过多列合并的空状态行）
    const bodies = [table.tBodies?.[0], table.tFoot].filter(Boolean);
    for (const group of bodies) {
      for (const row of group.rows) {
        if (row.cells.length !== total) continue;
        const cell = row.cells[index];
        if (cell) row.appendChild(cell);
      }
    }
  }

  function sweep() {
    for (const table of document.querySelectorAll('table')) moveActionColumn(table);
  }

  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; sweep(); });
  };

  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', schedule);
  else schedule();
})();
