/* Figma homepage panels. Shares the application's existing file routes; no cloud API. */
(function () {
  'use strict';
  var app = document.querySelector('.app');
  if (!app) return;
  var ASSET = './assets/home-panels/';
  var STORAGE = 'lebuddy.persona.v1';
  var templates = {
    assistant: '身份：可靠、细致的工作助手。\n风格：简洁清晰，先给结论，再给行动建议。\n能力：资料整理、报告撰写、表格分析、日程规划。\n边界：保护隐私，不编造信息，关键操作先确认。\n记忆：记住用户的工作偏好与表达习惯。',
    creative: '身份：灵感充沛，审美高级，风格多面的创作高手。\n风格：表达犀利，具有个人辨识度。\n能力：文字、画图、视频创作。\n边界：不进行负面创作，不低俗，不引战，不侵权。\n记忆：能记住用户偏好风格，创作结果协调统一。',
    tech: '身份：严谨务实的技术专家。\n风格：表达准确，解释原理并给出可执行方案。\n能力：代码、架构、数据处理和故障排查。\n边界：说明不确定性，涉及安全和数据变更先确认。\n记忆：记住项目技术栈、约定与已确认的方案。',
    startup: '身份：关注落地与增长的创业伙伴。\n风格：直接高效，讲清取舍与下一步。\n能力：需求验证、市场研究、产品规划与执行拆解。\n边界：不夸大商业效果，不编造数据。\n记忆：记住目标、资源限制和关键决策。'
  };
  var choices = ['avatar-1.png', 'avatar-2.png', 'avatar-3.png', 'avatar-4.png', 'hero.png'];
  var labels = [['assistant','工作助手型'],['creative','创意协作型'],['tech','技术专家型'],['startup','创业冲刺型']];
  var saved = { name: '联想扫地僧', avatar: ASSET + 'hero.png', prompt: templates.creative, template: '' };
  try {
    var prior = JSON.parse(localStorage.getItem(STORAGE) || 'null');
    if (prior && typeof prior.name === 'string' && typeof prior.prompt === 'string') {
      saved = { name: prior.name.slice(0,12), prompt: prior.prompt, avatar: safeAvatar(prior.avatar) ? prior.avatar : saved.avatar, template: templates[prior.template] ? prior.template : '' };
    }
  } catch (_) {}
  var panel = null, mode = null, draft = null, opener = null, files = [], expandedFolders = {}, draggedFileId = null;
  var folderState = { folders: [], locations: {}, aliases: {} }, folderId = '', folderEditor = null;
  var folderDeleteDialog = null;
  function dismissFolderDelete() {if(!folderDeleteDialog)return;var focus=folderDeleteDialog.returnFocus;folderDeleteDialog.mask.remove();folderDeleteDialog=null;if(focus&&focus.isConnected)focus.focus();}
  function confirmFolderDelete(folder, trigger) {
    if(!folder||folder.project)return;
    var ids=[folder.id];
    for(var i=0;i<ids.length;i++)folderState.folders.forEach(function(f){if(f.parent===ids[i]&&ids.indexOf(f.id)<0)ids.push(f.id);});
    var contained=files.filter(function(r){return ids.indexOf(fileLocation(r))>=0;}),nonempty=contained.length>0||ids.length>1;
    var mask=document.createElement('div');mask.className='hp-folder-delete-mask';
    mask.innerHTML='<section class="hp-folder-delete-dialog" role="alertdialog" aria-modal="true" aria-labelledby="hpFolderDeleteTitle" aria-describedby="hpFolderDeleteDescription"><header><h3 id="hpFolderDeleteTitle">删除文件夹？</h3><button type="button" class="hp-icon-button" data-folder-delete-cancel aria-label="关闭">'+icon('basic-close-16.svg',16)+'</button></header><p id="hpFolderDeleteDescription">'+esc(folder.name)+(nonempty?' 内含 '+contained.length+' 个文件'+(ids.length>1?'、'+(ids.length-1)+' 个子文件夹':'')+'。必须一并删除内容才能删除文件夹，不会自动移动。':' 是空文件夹，删除后无法恢复。')+'</p>'+(nonempty?'<label class="hp-folder-delete-check"><input type="checkbox" data-folder-delete-content>同时删除其中的文件和子文件夹</label>':'')+'<p class="hp-folder-delete-note">仅删除个人文件中的目录与文件，已共享到项目或任务的原始材料保留。</p><footer><button type="button" class="btn btn--sm" data-folder-delete-cancel>取消</button><button type="button" class="btn btn--sm hp-delete-confirm" data-folder-delete-confirm'+(nonempty?' disabled':'')+'>'+ (nonempty?'删除文件夹及内容':'删除文件夹')+'</button></footer></section>';
    document.body.appendChild(mask);folderDeleteDialog={mask:mask,returnFocus:trigger};
    mask.addEventListener('change',function(e){if(e.target.matches('[data-folder-delete-content]'))mask.querySelector('[data-folder-delete-confirm]').disabled=!e.target.checked;});
    mask.addEventListener('click',function(e){if(e.target.closest('[data-folder-delete-cancel]')||e.target===mask){dismissFolderDelete();return;}if(!e.target.closest('[data-folder-delete-confirm]'))return;if(nonempty&&!mask.querySelector('[data-folder-delete-content]').checked)return;if(contained.length&&!window.FileRegistry.deletePersonal(contained.map(function(r){return r.file.id;}))){notify('删除未完成，浏览器存储不可用');return;}folderState.folders=folderState.folders.filter(function(f){return ids.indexOf(f.id)<0;});contained.forEach(function(r){delete folderState.locations[r.file.id];});saveFolders();dismissFolderDelete();refreshFiles();notify('文件夹'+(nonempty?'及内容':'')+'已删除');});
    mask.querySelector('[data-folder-delete-cancel]').focus();
  }
  function folderKey() { return 'leda:personal-folders:v1:'+(window.ProjectChange ? window.ProjectChange.userId() : 'demo-lin'); }
  function loadFolders() { folderId='';folderEditor=null;folderState={folders:[],locations:{},aliases:{}};try{var s=JSON.parse(localStorage.getItem(folderKey())||'null');if(s&&Array.isArray(s.folders)&&s.locations&&s.aliases)folderState=s;}catch(_){} }
  function saveFolders() { try{localStorage.setItem(folderKey(),JSON.stringify(folderState));}catch(_){notify('文件夹设置未保存，浏览器存储不可用');} }
  function fileLocation(record) { return Object.prototype.hasOwnProperty.call(folderState.locations,record.file.id)?folderState.locations[record.file.id]:record.project&&record.project.id?'project:'+record.project.id:''; }
  function folderList() {
    var list=folderState.folders.slice(),seen={};
    files.forEach(function(r){if(r.project&&r.project.id&&!seen[r.project.id]){seen[r.project.id]=true;list.push({id:'project:'+r.project.id,name:r.project.name,parent:'',project:true});}});
    return list;
  }
  function startFolderEdit(folder, parent) {
    if(folder&&folder.project)return;
    if(folderEditor)finishFolderEdit(false);
    if(!folder){var name='新建文件夹',suffix=2;while(folderList().some(function(f){return f.parent===parent&&f.name===name;}))name='新建文件夹 '+suffix++;folder={id:'folder-'+Date.now(),name:name,parent:parent};folderState.folders.unshift(folder);folderEditor={folder:folder,isNew:true};expandedFolders[parent]=true;}
    else folderEditor={folder:folder,isNew:false};
    renderFiles();
    var label=panel.querySelector('[data-hp-inline-folder]');
    if(label){label.focus();var range=document.createRange();range.selectNodeContents(label);var selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);}
  }
  function finishFolderEdit(save) {
    if(!folderEditor)return true;
    var edit=folderEditor,folder=edit.folder,label=panel&&panel.querySelector('[data-hp-inline-folder]');
    var name=(label?label.textContent.trim():folder.name).replace(/[\r\n]+/g,' ').slice(0,40);
    if(save&&name&&folderList().some(function(f){return f.parent===folder.parent&&f.name===name&&f.id!==folder.id;})){notify('已有同名文件夹');return false;}
    folderEditor=null;
    if(save&&name){if(folder.project)folderState.aliases[folder.id]=name;else folder.name=name;saveFolders();}
    else if(edit.isNew)folderState.folders=folderState.folders.filter(function(f){return f.id!==folder.id;});
    if(panel)renderFiles();return true;
  }
  function safeAvatar(src) { return typeof src === 'string' && (/^\.\/assets\//.test(src) || /^data:image\/(png|jpeg|webp);base64,/.test(src)); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function(c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function icon(name, size) { return '<img src="./assets/icons/' + name + '" width="' + size + '" height="' + size + '" alt="">'; }
  function notify(message) { if (window.leBuddyToast) window.leBuddyToast(message); }
  function flags() {
    if(window.ContextRecommendations)queueMicrotask(window.ContextRecommendations.refresh);
    ['btnPersona','btnFileSpace'].forEach(function(id) { var b = document.getElementById(id); if (b) { b.setAttribute('aria-expanded', String(mode === (id === 'btnPersona' ? 'persona' : 'files'))); b.setAttribute('aria-controls','homePanel'); } });
  }
  function close(restoreFocus) {
    if (!panel) return;
    dismissFolderDelete();
    panel.remove(); panel = null; mode = null; draft = null;
    app.classList.remove('home-panel-open'); flags();
    if (restoreFocus !== false && opener && opener.isConnected && !opener.hidden) opener.focus({preventScroll:true});
  }
  function open(next) {
    if (mode === next) { close(); return; }
    close(false);
    var legacy = document.getElementById('personaDrawer'); if (legacy) legacy.remove();
    mode = next; opener = document.getElementById(next === 'persona' ? 'btnPersona' : 'btnFileSpace');
    panel = document.createElement('aside'); panel.id = 'homePanel'; panel.className = 'hp-panel';
    panel.setAttribute('role','dialog'); panel.setAttribute('aria-labelledby','hpTitle');
    panel.innerHTML = '<header class="hp-head"><h2 id="hpTitle">' + (next === 'persona' ? '乐搭 人物设定' : '个人文件 <span class="hp-title-count" id="hpFileCount">0</span>') + '</h2><div class="hp-head-actions">'+(next==='files'?'<button type="button" class="hp-icon-button" data-hp-folder-new aria-label="新建文件夹" title="新建文件夹">'+icon('basic-plus-16.svg',16)+'</button>':'')+'<button type="button" class="hp-icon-button" data-hp-close aria-label="关闭" title="关闭">' + icon('basic-close-16.svg',16) + '</button></div></header>';
    if (next === 'persona') {
      draft = Object.assign({}, saved); renderPersona();
    } else {
      loadFolders();expandedFolders={};panel.insertAdjacentHTML('beforeend', '<div class="hp-body hp-files-body"><div id="hpFolderEditor"></div><div class="hp-file-list" id="hpFileList" data-hp-drop-folder=""></div><span class="hp-sr-only" id="hpFileStatus" role="status" aria-live="polite"></span></div>');
    }
    app.appendChild(panel); app.classList.add('home-panel-open'); flags();
    panel.addEventListener('click', onClick); panel.addEventListener('input', onInput); panel.addEventListener('change', onChange);
    panel.addEventListener('toggle',function(e){if(e.target.matches('[data-hp-tree-folder]'))expandedFolders[e.target.dataset.hpTreeFolder]=e.target.open;},true);
    panel.addEventListener('dragstart',function(e){var row=e.target.closest('[data-hp-drag-file]');if(!row)return;draggedFileId=row.dataset.hpDragFile;e.dataTransfer.setData('text/plain',draggedFileId);e.dataTransfer.effectAllowed='move';});
    panel.addEventListener('dragover',function(e){if(!draggedFileId)return;var target=e.target.closest('[data-hp-drop-folder]');if(target){e.preventDefault();panel.querySelectorAll('.is-drop-target').forEach(function(n){n.classList.remove('is-drop-target');});target.classList.add('is-drop-target');}});
    panel.addEventListener('drop',function(e){if(!draggedFileId)return;var target=e.target.closest('[data-hp-drop-folder]');if(!target)return;e.preventDefault();folderState.locations[draggedFileId]=target.dataset.hpDropFolder;expandedFolders[target.dataset.hpDropFolder]=true;draggedFileId=null;saveFolders();renderFiles();});
    panel.addEventListener('dragend',function(){draggedFileId=null;panel.querySelectorAll('.is-drop-target').forEach(function(n){n.classList.remove('is-drop-target');});});
    if (next === 'files') { refreshFiles(); panel.querySelector('[data-hp-folder-new]').focus({preventScroll:true}); }
    else panel.querySelector('[data-hp-close]').focus({preventScroll:true});
  }
  function renderPersona() {
    var avatarButtons = choices.map(function(name,i) {
      var src = ASSET + name;
      return '<button type="button" class="hp-avatar" data-hp-avatar="' + esc(src) + '" aria-label="选择形象 ' + (i+1) + '" aria-pressed="' + (draft.avatar === src) + '"><img class="hp-avatar-image" src="' + src + '" width="' + (i === 3 ? 96 : 500) + '" height="' + (i === 3 ? 96 : 500) + '" alt=""><img class="hp-avatar-check" src="' + ASSET + 'avatar-check.svg" width="22" height="22" alt="已选择"></button>';
    }).join('');
    panel.insertAdjacentHTML('beforeend', '<div class="hp-body hp-persona-body"><div class="hp-hero"><img id="hpHeroAvatar" src="' + esc(draft.avatar) + '" width="500" height="500" alt="当前助手形象"><strong id="hpHeroName">' + esc(draft.name) + '</strong></div><section class="hp-field hp-avatar-field"><h3>选择形象</h3><div class="hp-avatars"><button type="button" class="hp-avatar" data-hp-upload aria-label="上传形象" title="上传形象"><img src="' + ASSET + 'add-avatar.svg" width="24" height="24" alt=""></button>' + avatarButtons + '</div><input type="file" id="hpAvatarUpload" accept="image/png,image/jpeg,image/webp" hidden><p class="hp-error" id="hpAvatarError" role="alert" hidden></p></section><div class="hp-field"><label for="hpName">Claw 名字</label><div class="hp-name-control"><input type="text" id="hpName" value="' + esc(draft.name) + '" maxlength="12" autocomplete="off" aria-describedby="hpNameCount hpNameError"><span class="hp-count" id="hpNameCount">' + Array.from(draft.name).length + '/12</span></div><p class="hp-error" id="hpNameError" role="alert" hidden></p></div><div class="hp-field"><label for="hpPrompt">配置灵魂</label><textarea id="hpPrompt" class="hp-prompt" maxlength="6000">' + esc(draft.prompt) + '</textarea><div class="hp-templates">' + labels.map(function(t){return '<button class="hp-template" type="button" data-hp-template="' + t[0] + '" aria-pressed="' + (draft.template === t[0]) + '">' + t[1] + '</button>';}).join('') + '</div></div></div><footer class="hp-foot"><button type="button" class="hp-action" data-hp-close>取消</button><button type="button" class="hp-action hp-action--primary" data-hp-save>保存</button></footer>');
  }
  function syncAvatar() {
    if (!panel || !draft) return;
    panel.querySelector('#hpHeroAvatar').src = draft.avatar;
    panel.querySelectorAll('[data-hp-avatar]').forEach(function(b) { b.setAttribute('aria-pressed',String(b.dataset.hpAvatar === draft.avatar)); });
  }
  function error(id, message) { var el = panel && panel.querySelector('#'+id); if (el) { el.textContent = message; el.hidden = !message; } }
  function validateName() {
    var valid = !!draft.name.trim();
    error('hpNameError', valid ? '' : '请输入名字后保存');
    panel.querySelector('#hpName').setAttribute('aria-invalid', String(!valid));
    return valid;
  }
  function refreshFiles() {
    files = typeof window.leBuddyWorkspaceFiles === 'function' ? window.leBuddyWorkspaceFiles() : [];
    renderFiles();
  }
  function fileIcon(file) {
    var extension = String(file.name || '').split('.').pop().toLowerCase();
    var names = {png:'image',jpg:'image',jpeg:'image',webp:'image',svg:'image',gif:'image',xlsx:'spreadsheet',xls:'spreadsheet',csv:'spreadsheet',ppt:'presentation',pptx:'presentation',doc:'word',docx:'word',md:'markdown',txt:'txt',html:'html',zip:'archive'};
    return 'files-file-' + (names[extension] || 'other') + '-36.svg';
  }
  function renderFiles() {
    var list = panel.querySelector('#hpFileList'); var shown = 0;
    var folders=folderList(),current=folders.find(function(f){return f.id===folderId;});
    panel.querySelector('#hpFileCount').textContent=files.length;
    panel.querySelector('#hpFolderEditor').innerHTML='';
    function fileRows(parent){return files.map(function(record,i) {
      var f = record.file;
      if(fileLocation(record)!==parent)return '';
      shown++;
      return '<button type="button" draggable="true" data-hp-drag-file="'+esc(f.id)+'" class="hp-file-row" data-hp-file="' + i + '" aria-label="查看 ' + esc(f.name) + '">' + icon(fileIcon(f),36) + '<span class="hp-file-text"><span class="hp-file-name">' + esc(f.name) + '</span><span class="hp-file-date">'+esc(f.time || '日期未记录')+'</span></span><span class="hp-source-tag">'+(f.type==='upload'?'上传':'生成')+'</span></button>';
    }).join('');}
    function branch(parent,visited){return folders.filter(function(f){return f.parent===parent&&visited.indexOf(f.id)<0;}).map(function(f){var count=files.filter(function(r){return fileLocation(r)===f.id;}).length;var editing=folderEditor&&folderEditor.folder.id===f.id;return '<details class="hp-tree-folder" data-hp-tree-folder="'+esc(f.id)+'"'+(expandedFolders[f.id]!==false?' open':'')+'><summary data-hp-drop-folder="'+esc(f.id)+'"><span class="hp-tree-chevron">›</span>'+icon('files-folder-36.svg',24)+'<b'+(editing?' contenteditable="plaintext-only" data-hp-inline-folder role="textbox" aria-label="文件夹名称" spellcheck="false"':'')+'>'+esc(f.name)+'</b><small>'+count+'</small><button type="button" class="hp-icon-button" data-hp-folder-edit="'+esc(f.id)+'" aria-label="重命名 '+esc(f.name)+'" title="重命名">'+icon('basic-edit-16.svg',16)+'</button><button type="button" class="hp-icon-button" data-hp-folder-child="'+esc(f.id)+'" aria-label="新建子文件夹" title="新建子文件夹">'+icon('basic-plus-16.svg',16)+'</button></summary><div class="hp-tree-children">'+branch(f.id,visited.concat(f.id))+fileRows(f.id)+'</div></details>';}).join('');}
    list.innerHTML=branch('',[])+fileRows('');
    list.querySelectorAll('[data-hp-tree-folder]').forEach(function(el){var summary=el.querySelector(':scope > summary'),f=folders.find(function(f){return f.id===el.dataset.hpTreeFolder;});summary.querySelector('[data-hp-folder-edit]').remove();if(f.project)return;summary.querySelector('[data-hp-folder-child]').remove();var button=document.createElement('button');button.type='button';button.className='hp-icon-button';button.dataset.hpFolderMore=el.dataset.hpTreeFolder;button.setAttribute('aria-label','更多文件夹操作');button.title='更多操作';button.innerHTML=icon('basic-more-16.svg',16);summary.appendChild(button);});
    if (!shown&&!folders.length) list.innerHTML = '<div class="hp-empty"><strong>暂无文件</strong><p>你生成或上传的文件将显示在这里</p></div>';
    panel.querySelector('#hpFileStatus').textContent = '显示 ' + shown + ' 个文件';
  }
  function onClick(e) {
    if(e.target.closest('[data-hp-inline-folder]')){e.preventDefault();return;}
    var menuTrigger=e.target.closest('[data-hp-folder-more]');
    if(menuTrigger){var tree=menuTrigger.closest('details');if(tree)tree.open=true;}
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-hp-close')) { close(); return; }
    if(b.hasAttribute('data-hp-folder-more')){e.preventDefault();var existing=panel.querySelector('.hp-folder-menu');if(existing){existing.remove();existing._trigger.setAttribute('aria-expanded','false');if(existing._trigger===b)return;}var f=folderList().find(function(f){return f.id===b.dataset.hpFolderMore;});if(!f||f.project)return;var menu=document.createElement('div');menu.className='hp-folder-menu';menu.innerHTML='<button type="button" data-hp-folder-edit="'+esc(f.id)+'">'+icon('basic-edit-16.svg',16)+'重命名</button><button type="button" data-hp-folder-child="'+esc(f.id)+'">'+icon('basic-plus-16.svg',16)+'新建子文件夹</button><button type="button" data-hp-folder-delete="'+esc(f.id)+'">'+icon('basic-delete-16.svg',16)+'删除文件夹</button>';menu._trigger=b;b.setAttribute('aria-expanded','true');b.closest('summary').insertAdjacentElement('afterend',menu);return;}
    if(b.hasAttribute('data-hp-folder-delete')){var f=folderList().find(function(f){return f.id===b.dataset.hpFolderDelete;});var menu=panel.querySelector('.hp-folder-menu');if(menu){menu._trigger.setAttribute('aria-expanded','false');menu.remove();}confirmFolderDelete(f,panel.querySelector('[data-hp-folder-more="'+CSS.escape(f.id)+'"]'));return;}
    if(b.hasAttribute('data-hp-folder-child')){e.preventDefault();startFolderEdit(null,b.dataset.hpFolderChild);return;}
    if(b.hasAttribute('data-hp-folder-open')){folderId=b.dataset.hpFolderOpen;folderEditor=null;renderFiles();return;}
    if(b.hasAttribute('data-hp-folder-back')){var current=folderList().find(function(f){return f.id===folderId;});folderId=current&&current.parent||'';folderEditor=null;renderFiles();return;}
    if(b.hasAttribute('data-hp-folder-new')){startFolderEdit(null,'');return;}
    if(b.hasAttribute('data-hp-folder-edit')){e.preventDefault();startFolderEdit(folderList().find(function(f){return f.id===b.dataset.hpFolderEdit;}));return;}
    if(b.hasAttribute('data-hp-folder-cancel')){folderEditor=null;renderFiles();return;}
    if (b.hasAttribute('data-hp-avatar')) { draft.avatar = b.dataset.hpAvatar; syncAvatar(); return; }
    if (b.hasAttribute('data-hp-upload')) { panel.querySelector('#hpAvatarUpload').click(); return; }
    if (b.hasAttribute('data-hp-template')) {
      draft.template = b.dataset.hpTemplate; draft.prompt = templates[draft.template];
      panel.querySelector('#hpPrompt').value = draft.prompt;
      panel.querySelectorAll('[data-hp-template]').forEach(function(el){el.setAttribute('aria-pressed',String(el === b));}); return;
    }
    if (b.hasAttribute('data-hp-save')) {
      if (!validateName()) { panel.querySelector('#hpName').focus(); return; }
      draft.name = draft.name.trim();
      try { localStorage.setItem(STORAGE,JSON.stringify(draft)); }
      catch (_) { error('hpNameError','浏览器存储空间不足，请换用较小的头像后重试'); return; }
      saved = Object.assign({},draft); window.dispatchEvent(new CustomEvent('lebuddy:persona-change',{detail:Object.assign({},saved)}));
      close(); notify('人物设定已保存'); return;
    }
    if (b.hasAttribute('data-hp-file')) {
      var record = files[Number(b.dataset.hpFile)];
      if (record && typeof record.open === 'function') { close(false); record.open(); }
    }
  }
  function onInput(e) {
    if (e.target.id === 'hpName') {
      draft.name = e.target.value;
      panel.querySelector('#hpHeroName').textContent = draft.name.trim() || 'Claw';
      panel.querySelector('#hpNameCount').textContent = Array.from(draft.name).length + '/12';
      if (draft.name.trim()) error('hpNameError','');
    }
    if (e.target.id === 'hpPrompt') { draft.prompt = e.target.value; draft.template = ''; panel.querySelectorAll('[data-hp-template]').forEach(function(b){b.setAttribute('aria-pressed','false');}); }
  }
  function onChange(e) {
    if(e.target.hasAttribute('data-hp-file-location')){folderState.locations[e.target.dataset.hpFileLocation]=e.target.value;saveFolders();renderFiles();return;}
    if (e.target.id !== 'hpAvatarUpload') return;
    var file = e.target.files[0]; if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 2*1024*1024) { error('hpAvatarError','请选择不超过 2 MB 的 PNG、JPG 或 WebP 图片'); e.target.value = ''; return; }
    var targetPanel = panel;
    var reader = new FileReader();
    reader.onload = function() {
      var picture = new Image();
      picture.onload = function() { if (panel !== targetPanel || !draft) return; draft.avatar = String(reader.result); error('hpAvatarError',''); syncAvatar(); };
      picture.onerror = function() { if (panel === targetPanel) error('hpAvatarError','图片无法读取，请重新选择'); };
      picture.src = String(reader.result);
    };
    reader.onerror = function() { if (panel === targetPanel) error('hpAvatarError','读取失败，请重新选择图片'); };
    reader.readAsDataURL(file);
  }
  document.addEventListener('focusout',function(e) { if (panel && e.target.id === 'hpName') validateName(); });
  document.addEventListener('focusout',function(e){if(e.target.matches('[data-hp-inline-folder]')&&folderEditor){if(!finishFolderEdit(true))finishFolderEdit(false);}});
  document.addEventListener('keydown', function(e) {
    if(folderDeleteDialog){if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();dismissFolderDelete();return;}if(e.key==='Tab'){var items=Array.from(folderDeleteDialog.mask.querySelectorAll('button:not(:disabled),input'));var first=items[0],last=items[items.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}return;}
    if (!panel) return;
    var folderMenu=panel.querySelector('.hp-folder-menu');
    if(e.key==='Escape'&&folderMenu){e.preventDefault();e.stopImmediatePropagation();var more=folderMenu._trigger;folderMenu.remove();if(more){more.setAttribute('aria-expanded','false');more.focus();}return;}
    if(e.target.matches('[data-hp-inline-folder]')&&(e.key==='Enter'||e.key==='Escape')){e.preventDefault();e.stopImmediatePropagation();finishFolderEdit(e.key==='Enter');return;}
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
    if (e.key === 'Tab' && window.innerWidth <= 768) {
      var items = Array.from(panel.querySelectorAll('button:not(:disabled),input:not([hidden]),textarea')).filter(function(el){return el.getClientRects().length;});
      var first = items[0], last = items[items.length-1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  },true);
  window.HomePanels = { close: close, openFiles: function(){open('files');}, openPersona: function(){open('persona');} };
  document.addEventListener('click',function(e){if(!panel||e.target.closest('.hp-folder-menu,[data-hp-folder-more]'))return;var menu=panel.querySelector('.hp-folder-menu');if(menu){menu._trigger.setAttribute('aria-expanded','false');menu.remove();}});
  var projectTree=document.getElementById('projectTree');
  if(projectTree)new MutationObserver(function(){if(panel&&mode==='files'&&!folderEditor)refreshFiles();}).observe(projectTree,{childList:true,subtree:true,characterData:true});
  window.leBuddyPersona = window.HomePanels.openPersona;
  var fileButton = document.getElementById('btnFileSpace');
  if (fileButton) fileButton.addEventListener('click', window.HomePanels.openFiles);
  flags();
})();
