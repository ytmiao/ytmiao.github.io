/* ============================================================
   文件版本模型（项目资产 / 任务生成物共用） · assets/file-versions.js
   为「项目资产」与「任务生成物」提供统一的版本历史：
   - ensure(asset)：补齐 versions，首版视为当前版本；
   - addVersion(asset, meta)：追加新版本并置为当前（用于「修改后自动同步」）；
   - restore(asset, vid)：把某个历史版本恢复为当前版本；
   - reg(asset, onChange) + versionListHtml(asset, handle, opts)：渲染可选中的版本列表；
   - openVersionModal(asset, opts)：两栏弹窗（左版本列表 / 右所选版本预览）。
   纯本地演示，不冒充真实后端存储。
   ============================================================ */
(function () {
  'use strict';

  var registry = {};
  var seq = 0;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function icon(name, size) {
    return '<img src="./assets/icons/' + name + '" width="' + (size || 16) + '" height="' + (size || 16) + '" alt="">';
  }
  function nowText() { return '刚刚'; }

  /* 补齐版本列表；已有资产以自身 size / time 作为第一版 */
  function ensure(asset) {
    if (!asset) return asset;
    if (!Array.isArray(asset.versions) || !asset.versions.length) {
      asset.versions = [{
        id: (asset.id || 'f') + '-v1',
        version: 1,
        name: asset.name,
        size: asset.size || '',
        time: asset.time || '初始版本',
        note: '初始版本',
        current: true
      }];
    }
    return asset;
  }
  function list(asset) { ensure(asset); return asset.versions; }
  function current(asset) { ensure(asset); return asset.versions[0]; }
  function count(asset) { return list(asset).length; }

  /* 追加新版本，并同步资产的展示字段（名称 / 大小 / 时间） */
  function addVersion(asset, meta) {
    if (!asset) return null;
    ensure(asset);
    meta = meta || {};
    var no = asset.versions.length + 1;
    var v = {
      id: (asset.id || 'f') + '-v' + no + '-' + Date.now(),
      version: no,
      name: meta.name || asset.name,
      size: meta.size || asset.size || '',
      time: meta.time || nowText(),
      note: meta.note || '内容更新',
      current: true
    };
    asset.versions.forEach(function (x) { x.current = false; });
    asset.versions.unshift(v);
    if (v.name) asset.name = v.name;
    asset.size = v.size;
    asset.time = v.time;
    delete asset.__deHtml;
    delete asset.__deKind;
    return v;
  }

  /* 重命名：同步资产展示名与当前版本名 */
  function rename(asset, name) {
    if (!asset) return asset;
    name = String(name == null ? '' : name).trim();
    if (!name) return asset;
    ensure(asset);
    asset.name = name;
    if (asset.versions && asset.versions[0]) asset.versions[0].name = name;
    return asset;
  }

  /* 恢复历史版本：该版本移动到列表首位并标记为当前 */
  function restore(asset, vid) {
    if (!asset) return null;
    ensure(asset);
    var idx = -1;
    asset.versions.forEach(function (x, i) { if (x.id === vid) idx = i; });
    if (idx < 0) return null;
    var v = asset.versions.splice(idx, 1)[0];
    asset.versions.forEach(function (x) { x.current = false; });
    v.current = true;
    v.restored = true;
    v.time = nowText();
    asset.versions.unshift(v);
    asset.size = v.size;
    if (v.name) asset.name = v.name;
    delete asset.__deHtml;
    delete asset.__deKind;
    return v;
  }

  /* 注册资产，返回 handle；恢复时回调 onChange(asset) 以便调用方重绘 */
  function reg(asset, onChange) {
    var h = 'fv' + (++seq);
    registry[h] = { asset: asset, onChange: onChange };
    return h;
  }

  /* 版本列表：可选中；选中项联动右侧预览 */
  function versionListHtml(asset, handle, opts) {
    ensure(asset);
    opts = opts || {};
    var selected = opts.selected || (current(asset) || {}).id;
    var rows = asset.versions.map(function (v) {
      var sel = v.id === selected;
      return '<div class="fv-row' + (v.current ? ' is-current' : '') + (sel ? ' is-selected' : '') +
          '" role="button" tabindex="0" aria-pressed="' + (sel ? 'true' : 'false') +
          '" data-fv-select="' + esc(v.id) + '" data-od-id="fv-row-' + esc(v.id) + '">' +
        '<span class="fv-row__dot"></span>' +
        '<div class="fv-row__main">' +
          '<div class="fv-row__title">v' + v.version + ' · ' + esc(v.note) +
            (v.current ? '<span class="fv-row__tag">当前</span>' : '') + '</div>' +
          '<div class="fv-row__sub">' + esc(v.time || '') + (v.size ? ' · ' + esc(v.size) : '') + '</div>' +
        '</div>' +
        (v.current ? '' :
          '<button class="btn btn--ghost btn--sm fv-row__restore" type="button" data-fv-restore="' + esc(v.id) +
          '" data-fv-scope="' + esc(handle) + '" aria-label="恢复此版本" data-od-id="fv-restore-' + esc(v.id) + '">恢复</button>') +
      '</div>';
    }).join('');
    return '<section class="fv" data-od-id="fv-panel">' +
      '<div class="fv__head">' + icon('basic-time-16.svg', 14) +
        '<b>历史版本</b>' +
        '<span class="fv__count">' + asset.versions.length + ' 个版本</span>' +
      '</div>' +
      '<div class="fv__list" data-fv-scope="' + esc(handle) + '">' + rows + '</div>' +
    '</section>';
  }

  /* 通用预览（调用方未提供 opts.preview 时的兜底）：按扩展名给出占位内容 */
  function genericPreviewHtml(asset, ver) {
    var name = String((ver && ver.name) || asset.name || '');
    var ext = (name.split('.').pop() || '').toLowerCase();
    var badge = '<div class="fv-pv__meta">v' + ver.version + ' · ' + esc(ver.note || '') +
      (ver.size ? ' · ' + esc(ver.size) : '') + '</div>';
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].indexOf(ext) >= 0) {
      return badge + '<div class="fv-pv__image">' + icon('files-file-image-36.svg', 40) +
        '<span>图片预览 · 本地演示占位</span></div>';
    }
    if (['xlsx', 'xls', 'csv'].indexOf(ext) >= 0) {
      return badge + '<table class="fv-pv__table"><thead><tr><th>客户</th><th>续约概率</th><th>风险</th><th>活跃度</th></tr></thead><tbody>' +
        '<tr><td>星海科技</td><td>0.28</td><td class="is-high">高</td><td>-52%</td></tr>' +
        '<tr><td>澜图数据</td><td>0.34</td><td class="is-high">高</td><td>-41%</td></tr>' +
        '<tr><td>云栖智能</td><td>0.39</td><td class="is-high">高</td><td>-33%</td></tr>' +
        '<tr><td>东岸传媒</td><td>0.61</td><td class="is-mid">中</td><td>-12%</td></tr>' +
        '<tr><td>天工制造</td><td>0.74</td><td class="is-low">低</td><td>+6%</td></tr>' +
        '<tr><td>天工制造</td><td>0.74</td><td class="is-low">低</td><td>+6%</td></tr>' +
        '</tbody></table>';
    }
    return badge + '<div class="fv-pv__doc">' +
      '<h3>' + esc(name.replace(/\.[^.]+$/, '')) + '</h3>' +
      '<div class="fv-pv__lines"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>' +
      '</div>';
  }

  /* ---------- 版本管理弹窗（项目资产 / 任务生成物共用） ---------- */
  var modalEl = null;
  var modalCtx = null;
  function closeVersionModal() {
    if (!modalEl) return;
    modalEl.remove();
    modalEl = null;
    modalCtx = null;
    document.removeEventListener('keydown', onVersionKey, true);
  }
  function onVersionKey(e) { if (e.key === 'Escape' && !document.querySelector('.composer.is-ai-edit')) closeVersionModal(); }
  function updateVersionModalHead(asset) {
    var t = modalEl && modalEl.querySelector('.fv-dialog__title p');
    if (t) t.textContent = asset.name || '';
  }
  function findVersion(asset, vid) {
    var found = null;
    asset.versions.forEach(function (x) { if (x.id === vid) found = x; });
    return found;
  }
  /* 两栏：左侧版本列表（可选中），右侧所选版本预览 */
  function renderVersionModalBody(asset, handle, opts) {
    if (!modalEl || !modalCtx) return;
    var body = modalEl.querySelector('.fv-dialog__body');
    if (!body) return;
    var v = findVersion(asset, modalCtx.selected) || current(asset);
    modalCtx.selected = v.id;
    var previewHtml = opts.preview ? opts.preview(asset, v) : genericPreviewHtml(asset, v);
    body.innerHTML = '<div class="fv-cols">' +
        '<div class="fv-cols__side" data-od-id="fv-versions">' +
          versionListHtml(asset, handle, { selected: modalCtx.selected }) +
        '</div>' +
        '<div class="fv-cols__main" data-od-id="fv-preview" aria-live="polite">' + previewHtml + '</div>' +
      '</div>';
    updateVersionModalHead(asset);
    if (window.DocEdit) window.DocEdit.bind(body, null, { readonly: true });
  }
  function selectVersion(vid) {
    if (!modalCtx || !modalEl) return;
    if (modalCtx.selected === vid) return;
    modalCtx.selected = vid;
    renderVersionModalBody(modalCtx.asset, modalCtx.handle, modalCtx.opts);
  }
  function openVersionModal(asset, opts) {
    if (!asset) return;
    opts = opts || {};
    closeMenu();
    closeVersionModal();
    ensure(asset);
    var handle = reg(asset, function () {
      renderVersionModalBody(asset, handle, opts);
      if (opts.onChange) opts.onChange(asset);
    });
    modalCtx = { asset: asset, handle: handle, opts: opts, selected: (current(asset) || {}).id };
    modalEl = document.createElement('div');
    modalEl.className = 'fv-mask';
    modalEl.id = 'fvVersionMask';
    modalEl.innerHTML = '<div class="fv-dialog" role="dialog" aria-modal="true" aria-label="版本管理">' +
      '<div class="fv-dialog__head"><div class="fv-dialog__title">' +
        '<h3>版本管理</h3>' +
        '<p></p>' +
      '</div>' +
      '<button class="icon-btn" type="button" data-fv-modal-close aria-label="关闭" title="关闭">' +
        icon('basic-close-16.svg', 16) + '</button></div>' +
      '<div class="fv-dialog__body"></div>' +
      '<div class="fv-dialog__foot"><span class="fv-dialog__hint-sm">仅本地演示，不会修改真实文件</span>' +
        (opts.hint ? '<span class="fv-dialog__hint-sm fv-dialog__hint-extra">· ' + esc(opts.hint) + '</span>' : '') +
        '</div>' +
    '</div>';
    document.body.appendChild(modalEl);
    renderVersionModalBody(asset, handle, opts);
    modalEl.addEventListener('click', function (e) {
      if (e.target === modalEl || e.target.closest('[data-fv-modal-close]')) closeVersionModal();
    });
    modalEl.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var row = e.target.closest('[data-fv-select]');
      if (!row) return;
      e.preventDefault();
      selectVersion(row.getAttribute('data-fv-select'));
    });
    setTimeout(function () { document.addEventListener('keydown', onVersionKey, true); }, 0);
  }

  /* ---------- 共用下拉菜单（文件「⋯」操作） ---------- */
  var menuEl = null;
  function closeMenu() {
    if (!menuEl) return;
    menuEl.remove();
    menuEl = null;
    document.removeEventListener('mousedown', onMenuDown, true);
  }
  function onMenuDown(e) {
    if (!menuEl) return;
    if (menuEl.contains(e.target)) return;
    var a = menuEl.__anchor;
    if (a && (a === e.target || a.contains(e.target))) return;
    closeMenu();
  }
  function openMenu(anchor, items) {
    if (!anchor) return;
    if (menuEl && menuEl.__anchor === anchor) { closeMenu(); return; }
    closeMenu();
    menuEl = document.createElement('div');
    menuEl.className = 'fv-menu';
    menuEl.setAttribute('role', 'menu');
    menuEl.__anchor = anchor;
    (items || []).forEach(function (it) {
      var b = document.createElement('button');
      b.className = 'fv-menu__item' + (it.danger ? ' is-danger' : '');
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      b.innerHTML = (it.icon ? icon(it.icon, 16) : '') + '<span></span>';
      b.querySelector('span').textContent = it.label;
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        closeMenu();
        if (it.onClick) it.onClick();
      });
      menuEl.appendChild(b);
    });
    document.body.appendChild(menuEl);
    var r = anchor.getBoundingClientRect();
    var mw = menuEl.offsetWidth;
    var mh = menuEl.offsetHeight;
    var left = Math.max(8, Math.min(r.right - mw, window.innerWidth - mw - 8));
    var top = r.bottom + 4;
    if (top + mh > window.innerHeight - 8) top = Math.max(8, r.top - mh - 4);
    menuEl.style.left = left + 'px';
    menuEl.style.top = top + 'px';
    setTimeout(function () { document.addEventListener('mousedown', onMenuDown, true); }, 0);
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-fv-restore]');
    if (btn) {
      e.stopPropagation();
      var scope = btn.getAttribute('data-fv-scope');
      var rec = registry[scope];
      if (!rec) return;
      var v = restore(rec.asset, btn.getAttribute('data-fv-restore'));
      if (!v) return;
      if (modalCtx && modalCtx.asset === rec.asset) modalCtx.selected = v.id;
      if (window.leBuddyToast) window.leBuddyToast('已恢复到 v' + v.version + ' · 本地演示');
      if (rec.onChange) rec.onChange(rec.asset);
      return;
    }
    var row = e.target.closest('[data-fv-select]');
    if (row) selectVersion(row.getAttribute('data-fv-select'));
  });

  window.FileVersions = {
    ensure: ensure,
    list: list,
    current: current,
    count: count,
    addVersion: addVersion,
    rename: rename,
    restore: restore,
    reg: reg,
    versionListHtml: versionListHtml,
    openMenu: openMenu,
    closeMenu: closeMenu,
    openVersionModal: openVersionModal,
    closeVersionModal: closeVersionModal
  };
})();
