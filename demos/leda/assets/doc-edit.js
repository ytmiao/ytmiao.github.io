/* ============================================================
   文档编辑 · assets/doc-edit.js
   为「项目资产 / 任务生成物」的预览提供本地演示编辑能力：
   - kindOf(name)：按扩展名判断文档类型；
   - docHtml / sheetHtml：生成可编辑的文档 / 表格内容骨架；
   - bind(scope, target, opts)：绑定直接编辑、选区浮动菜单与行内评论；
   - 选区菜单：鼠标滑动选中文字后，在选区上方浮出横向小菜单，
     支持「评论 / 删除 / AI 编辑」；「AI 编辑」复用页面底部常驻对话框，
     将选中内容作为上下文注入，由对话框接收改写指令后写回（本地演示改写）；
     「评论」在选中位置锚定一条评论，可 @ 成员并推送通知（本地演示）。
   编辑结果写回 target.__deHtml、评论写回 target.__deComments，重绘后仍可保留；
   纯本地演示，不接入后端 / 模型。
   ============================================================ */
(function () {
  'use strict';

  /* ---------- 0. 工具 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function icon(name, size) {
    return '<img src="./assets/icons/' + name + '" width="' + (size || 16) + '" height="' + (size || 16) + '" alt="">';
  }
  function toast(msg) { if (window.leBuddyToast) window.leBuddyToast(msg); }

  /* ---------- 1. 文档类型 ---------- */
  var EDITABLE = { markdown: 1, word: 1, sheet: 1 };

  function kindOf(name) {
    var ext = String(name || '').split('.').pop().toLowerCase();
    if (['md', 'markdown', 'txt'].indexOf(ext) >= 0) return 'markdown';
    if (['doc', 'docx', 'rtf'].indexOf(ext) >= 0) return 'word';
    if (['xlsx', 'xls', 'csv'].indexOf(ext) >= 0) return 'sheet';
    if (['html', 'htm'].indexOf(ext) >= 0) return 'html';
    if (['pdf'].indexOf(ext) >= 0) return 'pdf';
    if (['ppt', 'pptx'].indexOf(ext) >= 0) return 'ppt';
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp'].indexOf(ext) >= 0) return 'image';
    return 'doc';
  }
  function isEditable(kind) { return !!EDITABLE[kind]; }

  /* ---------- 2. 默认内容（本地演示） ---------- */
  var REPORT_BLOCKS = [
    { t: 'h3', v: 'Q3 客户续约风险分析' },
    { t: 'p', v: '本季度整体续约风险可控，但部分高价值客户出现活跃度下滑，需要提前介入。' },
    { t: 'h4', v: '核心发现' },
    { t: 'li', v: '星海科技近 30 天活跃度下降 52%，续约概率降至 0.28。' },
    { t: 'li', v: '澜图数据、云栖智能呈同类趋势，风险等级为高。' },
    { t: 'li', v: '天工制造续约概率 0.74，可作为标杆案例沉淀。' },
    { t: 'h4', v: '下一步建议' },
    { t: 'li', v: '按风险等级分批安排客户成功团队回访。' },
    { t: 'li', v: '下周输出风险客户挽留方案初稿。' }
  ];
  var SLIDE_BLOCKS = [
    { t: 'h3', v: '客户续约风险 · 汇报提纲' },
    { t: 'li', v: '01 整体续约形势' },
    { t: 'li', v: '02 高风险客户清单' },
    { t: 'li', v: '03 原因归因' },
    { t: 'li', v: '04 挽留动作与排期' },
    { t: 'h3', v: '01 整体续约形势' },
    { t: 'li', v: '续约概率中位数 0.49，环比下降 6%。' },
    { t: 'li', v: '高价值客户风险敞口约占整体 28%。' }
  ];
  var HTML_BLOCKS = [
    { t: 'h3', v: '客户成功周刊' },
    { t: 'p', v: '本期聚焦高价值客户的续约风险与挽留进展。' },
    { t: 'h4', v: '本周进展' },
    { t: 'li', v: '完成 12 家重点客户健康度复盘。' },
    { t: 'li', v: '上线续约风险预警看板。' },
    { t: 'h4', v: '待关注' },
    { t: 'li', v: '星海科技、澜图数据风险等级上调至高。' }
  ];
  function defaultBlocks(kind) {
    if (kind === 'ppt') return SLIDE_BLOCKS;
    if (kind === 'html') return HTML_BLOCKS;
    return REPORT_BLOCKS;
  }
  function blockHtml(b) {
    if (b.t === 'h' || b.t === 'h3') return '<h3>' + esc(b.v) + '</h3>';
    if (b.t === 'h4') return '<h4>' + esc(b.v) + '</h4>';
    if (b.t === 'li') return '<p class="is-li">' + esc(b.v) + '</p>';
    if (b.t === 'cite') return '<p class="is-cite">' + esc(b.v) + '</p>';
    return '<p>' + esc(b.v) + '</p>';
  }

  var SHEET_COLS = ['客户', '续约概率', '风险', '活跃度'];
  var SHEET_ROWS = [
    ['星海科技', '0.28', '高', '-52%'],
    ['澜图数据', '0.34', '高', '-41%'],
    ['云栖智能', '0.39', '高', '-33%'],
    ['东岸传媒', '0.61', '中', '-12%'],
    ['天工制造', '0.74', '低', '+6%']
  ];
  var RISK_CLASS = { '高': 'is-high', '中': 'is-mid', '低': 'is-low' };
  function sheetInner(editable) {
    var head = '<thead><tr>' + SHEET_COLS.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead>';
    var body = '<tbody>' + SHEET_ROWS.map(function (r) {
      return '<tr>' + r.map(function (v, i) {
        var cls = 'de-cell' + (i === 2 && RISK_CLASS[v] ? ' ' + RISK_CLASS[v] : '');
        var attr = editable ? ' class="' + cls + '" contenteditable="true" spellcheck="false"' : ' class="' + cls + '"';
        return '<td' + attr + '>' + esc(v) + '</td>';
      }).join('') + '</tr>';
    }).join('') + '</tbody>';
    var add = editable
      ? '<button class="de-sheet__add" type="button" data-de-addrow>' + icon('basic-plus-16.svg', 14) + '添加一行</button>'
      : '<div class="de-sheet__local">本地演示数据</div>';
    return '<div class="de-sheet__scroll"><table class="de-sheet__table">' + head + body + '</table></div>' + add;
  }

  function barHtml(kind, editable) {
    if (editable) return '';
    return '<div class="de-bar">' + icon('basic-hint-16.svg', 14) + '<span>选中文字可评论、AI 编辑（本地演示）</span></div>';
  }
  function readable(target, kind, opts) {
    if (!target || (opts && opts.readonly)) return '';
    if (target.__deHtml && target.__deKind === kind) return target.__deHtml;
    return '';
  }

  /* ---------- 3. 生成文档 / 表格骨架 ---------- */
  function docHtml(target, opts) {
    opts = opts || {};
    var kind = opts.kind || kindOf(opts.name);
    var editable = !opts.readonly && opts.editable !== false && isEditable(kind);
    var stored = readable(target, kind, opts);
    var inner = stored || (opts.blocks && opts.blocks.length ? opts.blocks : defaultBlocks(kind)).map(blockHtml).join('');
    var cls = 'de-doc' + (kind === 'ppt' ? ' de-doc--ppt' : '');
    return barHtml(kind, editable) +
      '<div class="' + cls + '" data-de-root data-de-kind="' + kind + '" data-de-editable="' + (editable ? '1' : '0') + '"' +
        (editable ? ' contenteditable="true" spellcheck="false"' : '') + '>' + inner + '</div>';
  }
  function sheetHtml(target, opts) {
    opts = opts || {};
    var editable = !opts.readonly && opts.editable !== false;
    var stored = readable(target, 'sheet', opts);
    var inner = stored || sheetInner(editable);
    return barHtml('sheet', editable) +
      '<div class="de-sheet" data-de-root data-de-kind="sheet" data-de-editable="' + (editable ? '1' : '0') + '">' + inner + '</div>';
  }

  /* ---------- 4. 绑定直接编辑与评论上下文 ---------- */
  function persist(root) {
    if (!root || !root.__deTarget) return;
    root.__deTarget.__deHtml = root.innerHTML;
    root.__deTarget.__deKind = root.getAttribute('data-de-kind');
  }
  function addRow(root) {
    var tbody = root.querySelector('tbody');
    if (!tbody) return;
    var rows = tbody.querySelectorAll('tr');
    var n = rows.length ? rows[rows.length - 1].children.length : SHEET_COLS.length;
    var tr = document.createElement('tr');
    for (var i = 0; i < n; i++) {
      var td = document.createElement('td');
      td.className = 'de-cell';
      td.setAttribute('contenteditable', 'true');
      td.setAttribute('spellcheck', 'false');
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
    persist(root);
    notifyModified(root);
    var first = tr.querySelector('.de-cell');
    if (first) first.focus();
  }
  function bind(scopeEl, target, opts) {
    if (!scopeEl) return;
    var root = scopeEl.querySelector('[data-de-root]');
    if (!root) return;
    root.__deTarget = target || null;
    root.__deOpts = opts || {};   /* { members, me, projectId, assetId, fileName, readonly } */
    root.__deScope=scopeEl;
    restoreCommentAnchors(root,target);
    var legacyList=scopeEl.querySelector('[data-de-comment-list]');if(legacyList)legacyList.remove();
    registerCommentOverlay(root);
    if (root.getAttribute('data-de-editable') === '1' && !root.__deEditBound) {
      root.__deEditBound = true;
      root.addEventListener('focusin', function () { root.__deDirty = false; });
      root.addEventListener('input', function () { persist(root); root.__deDirty = true; });
      root.addEventListener('focusout', function () {
        if (root.__deDirty) { root.__deDirty = false; notifyModified(root); }
      });
      var add = root.querySelector('[data-de-addrow]');
      if (add) add.addEventListener('click', function (e) { e.preventDefault(); addRow(root); });
    }
  }

  /* ---------- 5. 选区浮动横向菜单 ---------- */
  var activeRoot = null;
  var savedRange = null;
  var menuEl = null;

  function rootOf(node) {
    var el = node && node.nodeType === 3 ? node.parentNode : node;
    while (el && el !== document) {
      if (el.nodeType === 1 && el.hasAttribute && el.hasAttribute('data-de-root')) return el;
      el = el.parentNode;
    }
    return null;
  }
  function selectRange(range) {
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }
  function hideMenu() {
    if (menuEl) { menuEl.remove(); menuEl = null; }
  }
  function canComment(root) {
    if (!root || !root.__deTarget) return false;
    /* 评论不依赖可编辑性：PDF / PPT / HTML 等只读文本也允许选中评论；
       仅历史版本预览（readonly）禁用评论。 */
    if (root.__deOpts && root.__deOpts.readonly) return false;
    return true;
  }
  function showMenu(rect) {
    hideMenu();
    var commentBtn = canComment(activeRoot)
      ? '<button class="de-selmenu__item" type="button" role="menuitem" data-de-action="comment">' +
          icon('navigation-nav-chat-20-default.svg', 14) + '<span>评论</span></button>'
      : '';
    menuEl = document.createElement('div');
    menuEl.className = 'de-selmenu';
    menuEl.setAttribute('role', 'menu');
    menuEl.innerHTML = commentBtn +
      '<button class="de-selmenu__item is-danger" type="button" role="menuitem" data-de-action="delete">' +
        icon('basic-delete-16.svg', 14) + '<span>删除</span></button>' +
      '<button class="de-selmenu__item" type="button" role="menuitem" data-de-action="ai">' +
        icon('basic-quick-command-16.svg', 14) + '<span>AI 编辑</span></button>';
    document.body.appendChild(menuEl);
    var mw = menuEl.offsetWidth;
    var mh = menuEl.offsetHeight;
    var left = Math.max(8, Math.min(rect.left + rect.width / 2 - mw / 2, window.innerWidth - mw - 8));
    var top = rect.top - mh - 8;
    if (top < 8) top = rect.bottom + 8;
    menuEl.style.left = Math.round(left) + 'px';
    menuEl.style.top = Math.round(top) + 'px';
    menuEl.addEventListener('mousedown', function (e) { e.preventDefault(); });
    menuEl.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-de-action]');
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      var action = btn.getAttribute('data-de-action');
      if (action === 'delete') applyDelete();
      else if (action === 'comment') requestComment();
      else requestAiEdit();
    });
  }
  function checkSelection() {
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) { hideMenu(); return; }
    if (!String(sel.toString()).trim()) { hideMenu(); return; }
    var root = rootOf(sel.anchorNode);
    if (!root || !root.contains(sel.focusNode)) { hideMenu(); return; }
    activeRoot = root;
    savedRange = sel.getRangeAt(0).cloneRange();
    showMenu(savedRange.getBoundingClientRect());
  }

  /* ---------- 6. 删除选中内容 ---------- */
  function flash(root) {
    if (!root) return;
    root.classList.add('is-de-flash');
    setTimeout(function () { root.classList.remove('is-de-flash'); }, 720);
  }
  function applyDelete() {
    if (!savedRange || !activeRoot) { hideMenu(); return; }
    var root = activeRoot;
    try {
      savedRange.deleteContents();
      savedRange.collapse(true);
      selectRange(savedRange);
    } catch (e) {}
    persist(root);
    flash(root);
    hideMenu();
    notifyModified(root);
    toast('已删除选中内容 · 本地演示');
  }

  /* ---------- 7. AI 编辑（复用底部常驻对话框，本地演示改写） ---------- */
  function aiTransform(text, ins) {
    var s = String(ins || '');
    if (/精简|缩短|简化|短一点|两句话/.test(s)) {
      var segs = text.split(/[。；;\n]/).filter(function (x) { return x.trim(); });
      var out = segs.slice(0, 2).join('。');
      if (out && out !== text) return out + '。';
      return text;
    }
    if (/要点|列表|分点|结构化|整理/.test(s)) {
      var arr = text.split(/[。；;\n]/).filter(function (x) { return x.trim(); });
      return arr.map(function (x, i) { return (i + 1) + '. ' + x.trim() + '。'; }).join('\n');
    }
    if (/扩写|丰富|展开|详细|补充/.test(s)) {
      return text + '（结合近三个月使用率与工单趋势综合评估，建议按风险等级分批跟进。）';
    }
    if (/正式|书面|严谨/.test(s)) {
      return text.replace(/[啦呀吧呢嘛]/g, '').replace(/！/g, '。');
    }
    if (/口语|轻松|亲切/.test(s)) {
      return text + '，咱们一起跟进～';
    }
    if (/翻译|英文|english/i.test(s)) {
      return '[EN] ' + text.replace(/[\u4e00-\u9fa5]+/g, 'translated').slice(0, 240);
    }
    return '【AI 改写】' + text;
  }
  function requestAiEdit() {
    if (!savedRange || !activeRoot) return;
    var original = savedRange.toString();
    if (!original.trim()) return;
    var root = activeRoot;
    var range = savedRange.cloneRange();
    hideMenu();
    if (!window.leBuddyAiEdit) {
      toast('AI 编辑入口不可用 · 本地演示');
      return;
    }
    window.leBuddyAiEdit({
      text: original,
      apply: function (instruction) {
        var next = aiTransform(original, instruction);
        try {
          range.deleteContents();
          var node = document.createTextNode(next);
          range.insertNode(node);
          var r = document.createRange();
          r.selectNodeContents(node);
          savedRange = r.cloneRange();
          selectRange(r);
        } catch (e) {}
        persist(root);
        flash(root);
        notifyModified(root);
      }
    });
  }

  /* ---------- 8. 行内评论：选中位置锚定 + @成员通知（本地演示） ---------- */
  var CM = { pop: null, root: null, target: null, anchorId: null, quote: '', range: null, mentions: [] };

  function nowText() {
    var d = new Date();
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function commentsOf(target) {
    if (!target) return [];
    if (!target.__deComments) target.__deComments = [];
    return target.__deComments;
  }
  function restoreCommentAnchors(root,target){
    commentsOf(target).forEach(function(c){
      if(!c.quote||root.querySelector('[data-de-anchor="'+c.anchor+'"]'))return;
      var walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),node,nodes=[],text='';
      while((node=walker.nextNode())){if(node.parentElement.closest('.de-cmt-anchor,script,style'))continue;nodes.push({node:node,start:text.length});text+=node.textContent;}
      var index=text.indexOf(c.quote);if(index<0)return;
      var first=nodes.find(function(n){return index<n.start+n.node.length;}),last=nodes.find(function(n){return index+c.quote.length<=n.start+n.node.length;});
      if(first&&last){var range=document.createRange();range.setStart(first.node,index-first.start);range.setEnd(last.node,index+c.quote.length-last.start);wrapRange(range,c.anchor);}
    });
    root.querySelectorAll('.de-cmt-anchor').forEach(function(anchor){var n=commentsOf(target).filter(function(c){return c.anchor===anchor.dataset.deAnchor;}).length;anchor.title='查看 '+n+' 条评论';anchor.dataset.commentCount=n;anchor.tabIndex=0;});
    registerCommentOverlay(root);
  }
  function docLabel(root) {
    var opts = (root && root.__deOpts) || {};
    var t = root && root.__deTarget;
    return opts.fileName || (t && t.name) || '文档';
  }
  var commentRoots=new Set(),overlayFrame=0;
  function queueCommentOverlays(){if(!overlayFrame)overlayFrame=requestAnimationFrame(function(){overlayFrame=0;paintCommentOverlays();});}
  function registerCommentOverlay(root){
    if(!root||!root.__deTarget)return;
    commentRoots.add(root);
    if(!root.__deOverlayObserver&&window.ResizeObserver){root.__deOverlayObserver=new ResizeObserver(queueCommentOverlays);root.__deOverlayObserver.observe(root);}
    if(!root.__deOverlayDomObserver&&root.__deScope){root.__deOverlayDomObserver=new MutationObserver(queueCommentOverlays);root.__deOverlayDomObserver.observe(root.__deScope,{childList:true,subtree:true});}
    queueCommentOverlays();
  }
  function paintCommentOverlays(){
    var nativeHighlights=window.CSS&&CSS.highlights&&window.Highlight,ranges=[];
    commentRoots.forEach(function(root){
      if(!root.isConnected){if(root.__deOverlay)root.__deOverlay.remove();if(root.__deOverlayObserver)root.__deOverlayObserver.disconnect();if(root.__deOverlayDomObserver)root.__deOverlayDomObserver.disconnect();commentRoots.delete(root);return;}
      var layer=root.__deOverlay;
      if(!layer){layer=document.createElement('div');layer.className='de-comment-overlay';document.body.appendChild(layer);root.__deOverlay=layer;}
      layer.replaceChildren();
      var bounds=root.getBoundingClientRect(),scrollArea=root.closest('.tv-aside__body,.pd-asset-preview__body'),clip=scrollArea?scrollArea.getBoundingClientRect():{top:0,bottom:innerHeight,left:0,right:innerWidth};
      var groups={};root.querySelectorAll('.de-cmt-anchor').forEach(function(span){var id=span.dataset.deAnchor;if(!groups[id])groups[id]=[];groups[id].push(span);});
      Object.keys(groups).forEach(function(id){
        var rects=[],seen=new Set();groups[id].forEach(function(span){var range=document.createRange();range.selectNodeContents(span);ranges.push(range);Array.from(range.getClientRects()).forEach(function(rect){var key=[rect.left,rect.top,rect.width,rect.height].join(':');if(!rect.width||!rect.height||seen.has(key))return;seen.add(key);rects.push(rect);});});
        if(!nativeHighlights)rects.forEach(function(rect){var top=Math.max(rect.top,clip.top,0),bottom=Math.min(rect.bottom,clip.bottom,innerHeight),left=Math.max(rect.left,clip.left,0),right=Math.min(rect.right,clip.right,innerWidth);if(bottom<=top||right<=left)return;var highlight=document.createElement('span');highlight.className='de-comment-highlight';Object.assign(highlight.style,{left:left+'px',top:top+'px',width:(right-left)+'px',height:(bottom-top)+'px'});layer.appendChild(highlight);});
        var first=rects.find(function(rect){return rect.top>=clip.top&&rect.bottom<=clip.bottom;});if(!first)return;
        var count=commentsOf(root.__deTarget).filter(function(c){return c.anchor===id;}).length,button=document.createElement('button');button.type='button';button.className='de-comment-pin';button.title='查看 '+count+' 条评论';button.setAttribute('aria-label',button.title);button.innerHTML=icon('navigation-nav-chat-20-default.svg',16);
        Object.assign(button.style,{left:Math.min(innerWidth-28,bounds.right+4)+'px',top:first.top+'px'});
        button.onclick=function(e){e.stopPropagation();openAnchorComments(root,groups[id][0]);};layer.appendChild(button);
      });
    });
    if(nativeHighlights)CSS.highlights.set('de-comments',new Highlight(...ranges));
  }
  document.addEventListener('scroll',queueCommentOverlays,true);
  window.addEventListener('resize',queueCommentOverlays);
  document.addEventListener('input',queueCommentOverlays);
  function memberListOf(root) {
    var opts = (root && root.__deOpts) || {};
    return opts.members || [];
  }
  function meOf(root) {
    var opts = (root && root.__deOpts) || {};
    return opts.me || null;
  }
  function relatedNames(root) {
    var me = meOf(root);
    return memberListOf(root).filter(function (m) { return !me || m.id !== me.id; })
      .map(function (m) { return m.name; });
  }
  function findAnchor(node) {
    var el = node && node.nodeType === 3 ? node.parentNode : node;
    while (el && el !== document) {
      if (el.nodeType === 1 && el.classList && el.classList.contains('de-cmt-anchor')) return el;
      el = el.parentNode;
    }
    return null;
  }
  function wrapRange(range, anchorId) {
    if (!range) return null;
    try {
      var root=rootOf(range.startContainer),walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),node,parts=[];
      while((node=walker.nextNode())){
        if(!range.intersectsNode(node)||!node.length)continue;
        var start=node===range.startContainer?range.startOffset:0,end=node===range.endContainer?range.endOffset:node.length;
        if(start<end)parts.push({node:node,start:start,end:end});
      }
      var first=null;
      parts.reverse().forEach(function(part){
        var fragment=document.createRange();fragment.setStart(part.node,part.start);fragment.setEnd(part.node,part.end);
        var span=document.createElement('span');span.className='de-cmt-anchor';span.dataset.deAnchor=anchorId;span.setAttribute('role','button');span.title='查看评论';
        fragment.surroundContents(span);first=span;
      });return first;
    } catch (e) { return null; }
  }
  function hideComments() {
    if (CM.pop) CM.pop.remove();
    CM.pop = null; CM.root = null; CM.target = null; CM.anchorId = null;
    CM.quote = ''; CM.range = null; CM.mentions = [];
  }
  function threadHtml() {
    var list = commentsOf(CM.target).filter(function (c) { return c.anchor === CM.anchorId; });
    if (!list.length) return '<p class="de-cmt__empty">还没有评论，写下第一条吧。</p>';
    return '<ul class="de-cmt__list">' + list.map(function (c) {
      var ats = (c.mentions || []).map(function (m) { return '<span class="de-cmt__mat">@' + esc(m.name) + '</span>'; }).join('');
      return '<li class="de-cmt__item">' +
        '<span class="de-cmt__av">' + esc(String(c.author || '我').charAt(0)) + '</span>' +
        '<div class="de-cmt__body">' +
          '<div class="de-cmt__meta"><b>' + esc(c.author || '我') + '</b><span>' + esc(c.time || '') + '</span></div>' +
          '<div class="de-cmt__text">' + esc(c.text) + '</div>' +
          (ats ? '<div class="de-cmt__ats">' + ats + '</div>' : '') +
        '</div></li>';
    }).join('') + '</ul>';
  }
  function peopleHtml() {
    var list = memberListOf(CM.root);
    if (!list.length) return '<p class="de-cmt__empty">暂无可提及的成员</p>';
    return list.map(function (m) {
      var agent = m.type === 'agent';
      return '<button class="de-cmt__person" type="button" data-de-cmt-person="' + esc(m.id) + '">' +
        '<span class="de-cmt__person-av' + (agent ? ' is-agent' : '') + '">' + esc(agent ? 'AI' : String(m.name || '?').charAt(0)) + '</span>' +
        '<span class="de-cmt__person-name">' + esc(m.name) + '</span>' +
        '<span class="de-cmt__person-role">' + esc(agent ? 'Agent' : (m.role || '成员')) + '</span>' +
      '</button>';
    }).join('');
  }
  function renderMentions() {
    if (!CM.pop) return;
    var box = CM.pop.querySelector('[data-de-cmt-mentions]');
    if (!box) return;
    box.innerHTML = CM.mentions.map(function (m) {
      return '<span class="de-cmt__chip">@' + esc(m.name) +
        '<button class="de-cmt__chip-x" type="button" data-de-cmt-unmention="' + esc(m.id) + '" aria-label="移除">×</button></span>';
    }).join('');
    box.hidden = CM.mentions.length === 0;
  }
  function openCommentPop(rect) {
    if (CM.pop) { CM.pop.remove(); CM.pop = null; }
    var hasMembers = memberListOf(CM.root).length > 0;
    var pop = document.createElement('div');
    pop.className = 'de-cmt';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', '评论');
    pop.setAttribute('data-od-id', 'de-comment-pop');
    pop.innerHTML =
      '<div class="de-cmt__head">' +
        '<span class="de-cmt__title">' + icon('navigation-nav-chat-20-default.svg', 14) + '<b>评论</b></span>' +
        '<button class="de-cmt__x" type="button" data-de-cmt-close aria-label="关闭">' + icon('basic-close-16.svg', 12) + '</button>' +
      '</div>' +
      '<blockquote class="de-cmt__quote">' + esc(CM.quote || '（未选中文本）') + '</blockquote>' +
      '<div class="de-cmt__scroll" data-de-cmt-list>' + threadHtml() + '</div>' +
      '<div class="de-cmt__editor">' +
        '<div class="de-cmt__mentions" data-de-cmt-mentions hidden></div>' +
        '<textarea class="de-cmt__input" data-de-cmt-input rows="2" maxlength="500" placeholder="' +
          (hasMembers ? '写下评论，输入 @ 可提醒成员…' : '写下评论…') + '"></textarea>' +
        '<div class="de-cmt__foot">' +
          (hasMembers
            ? '<button class="de-cmt__at" type="button" data-de-cmt-at>' + icon('basic-user-notice-16.svg', 13) + '<span>@ 提及</span></button>'
            : '<span></span>') +
          '<span class="de-cmt__tip">Enter 发送 · 本地演示</span>' +
          '<button class="de-cmt__send" type="button" data-de-cmt-send>' + icon('basic-invoke-16.svg', 13) + '<span>发送</span></button>' +
        '</div>' +
      '</div>' +
      '<div class="de-cmt__people" data-de-cmt-people hidden>' +
        '<div class="de-cmt__people-head">选择要 @ 的成员</div>' +
        '<div class="de-cmt__people-list">' + peopleHtml() + '</div>' +
      '</div>';
    document.body.appendChild(pop);
    CM.pop = pop;
    renderMentions();
    var w = pop.offsetWidth;
    var h = pop.offsetHeight;
    var left = Math.max(8, Math.min(rect.left, window.innerWidth - w - 8));
    var top = rect.bottom + 8;
    if (top + h > window.innerHeight - 8) top = Math.max(8, rect.top - h - 8);
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.round(top) + 'px';
    bindCommentPop();
    var ta = pop.querySelector('[data-de-cmt-input]');
    if (ta) setTimeout(function () { ta.focus(); }, 0);
  }
  function bindCommentPop() {
    var pop = CM.pop;
    if (!pop) return;
    pop.addEventListener('mousedown', function (e) { e.stopPropagation(); });
    pop.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest('[data-de-cmt-close]')) { hideComments(); return; }
      if (t.closest('[data-de-cmt-send]')) { submitComment(); return; }
      if (t.closest('[data-de-cmt-at]')) { togglePeople(); return; }
      var person = t.closest('[data-de-cmt-person]');
      if (person) { pickPerson(person.getAttribute('data-de-cmt-person')); return; }
      var un = t.closest('[data-de-cmt-unmention]');
      if (un) { removeMention(un.getAttribute('data-de-cmt-unmention')); return; }
    });
    var ta = pop.querySelector('[data-de-cmt-input]');
    if (ta) {
      ta.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitComment(); }
      });
    }
  }
  function togglePeople() {
    if (!CM.pop) return;
    var p = CM.pop.querySelector('[data-de-cmt-people]');
    if (p) p.hidden = !p.hidden;
  }
  function pickPerson(id) {
    var m = memberListOf(CM.root).filter(function (x) { return x.id === id; })[0];
    if (!m || !CM.pop) return;
    if (!CM.mentions.some(function (x) { return x.id === m.id; })) {
      CM.mentions.push({ id: m.id, name: m.name, type: m.type });
    }
    var ta = CM.pop.querySelector('[data-de-cmt-input]');
    if (ta) {
      var sep = ta.value && !/\s$/.test(ta.value) ? ' ' : '';
      ta.value = ta.value + sep + '@' + m.name + ' ';
      ta.focus();
    }
    renderMentions();
    var p = CM.pop.querySelector('[data-de-cmt-people]');
    if (p) p.hidden = true;
  }
  function removeMention(id) {
    CM.mentions = CM.mentions.filter(function (x) { return x.id !== id; });
    renderMentions();
  }
  function requestComment() {
    if (!savedRange || !activeRoot) { hideMenu(); return; }
    var root = activeRoot;
    var range = savedRange.cloneRange();
    var existing = findAnchor(range.startContainer);
    var quote = range.toString().trim();
    hideMenu();
    CM.root = root;
    CM.target = root.__deTarget;
    CM.mentions = [];
    CM.quote = quote;
    if (existing) {
      CM.anchorId = existing.getAttribute('data-de-anchor');
      CM.range = null;
      openCommentPop(existing.getBoundingClientRect());
    } else {
      CM.anchorId = 'a' + Date.now().toString(36) + Math.floor(Math.random() * 1000);
      CM.range = range;
      openCommentPop(range.getBoundingClientRect());
    }
  }
  function openAnchorComments(root, anchor) {
    CM.root = root;
    CM.target = root.__deTarget;
    CM.anchorId = anchor.getAttribute('data-de-anchor');
    CM.quote = (commentsOf(CM.target).find(function(c){return c.anchor===CM.anchorId;})||{}).quote||anchor.textContent.trim();
    CM.range = null;
    CM.mentions = [];
    openCommentPop(anchor.getBoundingClientRect());
  }
  function submitComment() {
    if (!CM.pop) return;
    var ta = CM.pop.querySelector('[data-de-cmt-input]');
    var text = ta ? ta.value.trim() : '';
    if (!text) { if (ta) ta.focus(); return; }
    var root = CM.root;
    var target = CM.target;
    var anchorId = CM.anchorId;
    if (!root || !target) { hideComments(); return; }
    var me = meOf(root);
    var quote = CM.quote;
    if (CM.range) {
      var span = wrapRange(CM.range, anchorId);
      if (span) quote = CM.quote;
    }
    var mentionList = CM.mentions.map(function (m) { return { id: m.id, name: m.name }; });
    var comment = {
      id: 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1000),
      anchor: anchorId, quote: quote, text: text,
      author: me ? me.name : '我', time: nowText(), mentions: mentionList
    };
    commentsOf(target).push(comment);
    persist(root);
    hideComments();
    restoreCommentAnchors(root,target);
    flash(root);
    notifyComment(root, comment);
    var names = mentionList.map(function (m) { return m.name; });
    if (names.length) toast('评论已发送，已通知 ' + names.join('、') + ' · 本地演示');
    else toast('评论已发送，相关成员将收到通知 · 本地演示');
  }
  function notifyComment(root, comment) {
    if(root.__deOpts&&root.__deOpts.onComment)root.__deOpts.onComment(comment);
    if (!window.leBuddyNotify) return;
    var opts = root.__deOpts || {};
    var label = docLabel(root);
    var names = (comment.mentions || []).map(function (m) { return m.name; });
    var related = relatedNames(root);
    var title = names.length ? ('评论已发送 · @了 ' + names.join('、')) : ('《' + label + '》有新评论');
    var text = comment.author + '：' + comment.text +
      (!names.length && related.length ? '（已通知相关成员）' : '');
    window.leBuddyNotify({
      id: 'cmt-' + (opts.assetId || label) + '-' + comment.id,
      type: 'comment', title: title, text: text, time: '刚刚', unread: true,
      projectId: opts.projectId || null, assetId: opts.assetId || null
    });
  }
  function notifyModified(root) {
    if (!root || !root.__deTarget) return;
    var opts = root.__deOpts || {};
    if (opts.readonly) return;
    if(opts.onModified)opts.onModified(root);
    if (!window.leBuddyNotify) return;
    var label = docLabel(root);
    var me = meOf(root);
    var related = relatedNames(root);
    window.leBuddyNotify({
      id: 'edit-' + (opts.assetId || label) + '-' + Date.now(),
      type: 'edit',
      title: '《' + label + '》有新的修改',
      text: (me ? me.name : '我') + ' 更新了文档内容' +
        (related.length ? '，已通知相关成员：' + related.join('、') : '') + '。',
      time: '刚刚', unread: true,
      projectId: opts.projectId || null, assetId: opts.assetId || null
    });
  }

  /* ---------- 9. 全局监听（仅注册一次） ---------- */
  document.addEventListener('mouseup', function (e) {
    if (e.target.closest && e.target.closest('.de-selmenu')) return;
    setTimeout(checkSelection, 0);
  });
  document.addEventListener('keyup', function (e) {
    if (e.key === 'Shift' || String(e.key).indexOf('Arrow') === 0) setTimeout(checkSelection, 0);
  });
  document.addEventListener('mousedown', function (e) {
    if (menuEl && !menuEl.contains(e.target) && !(e.target.closest && e.target.closest('.de-selmenu'))) hideMenu();
    if (CM.pop && !CM.pop.contains(e.target) && !(e.target.closest && e.target.closest('.de-cmt-anchor'))) {
      hideComments();
    }
  }, true);
  document.addEventListener('click', function (e) {
    var anchor = e.target.closest && e.target.closest('.de-cmt-anchor');
    if (!anchor) return;
    var root = rootOf(anchor);
    if (!root) return;
    e.preventDefault();
    e.stopPropagation();
    openAnchorComments(root, anchor);
  }, true);
  document.addEventListener('selectionchange', function () {
    if (!menuEl) return;
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) hideMenu();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && CM.pop) hideComments();
    if((e.key==='Enter'||e.key===' ')&&e.target.matches('.de-cmt-anchor')){e.preventDefault();e.target.click();}
  });
  window.addEventListener('scroll', function () { hideMenu(); hideComments(); }, true);
  window.addEventListener('resize', function () { hideMenu(); hideComments(); });

  /* 关闭「AI 编辑」入口：改为复用底部常驻对话框后，
     通知页面清除对话框上激活的 AI 编辑上下文（无激活时为无操作）。 */
  function closeDialog() {
    if (window.leBuddyAiEditClear) window.leBuddyAiEditClear();
  }

  window.DocEdit = {
    kindOf: kindOf,
    isEditable: isEditable,
    docHtml: docHtml,
    sheetHtml: sheetHtml,
    bind: bind,
    closeMenu: hideMenu,
    closeComments: hideComments,
    closeDialog: closeDialog
  };
})();
