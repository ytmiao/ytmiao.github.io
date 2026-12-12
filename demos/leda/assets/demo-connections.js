(function () {
  'use strict';
  var definitions = {
    teams: { name: 'Teams', icon: 'basic-configure-message-channel-20.svg', description: '保存团队或频道链接，作为协作入口。', placeholder: 'https://teams.microsoft.com/…' },
    office: { name: 'Office', icon: 'basic-configure-email-20.svg', description: '保存 Office 工作空间或文档库链接，方便继续处理文档。', placeholder: 'https://你的组织.sharepoint.com/…' }
  };
  var saved = {}, dialog, trigger;
  try { saved = JSON.parse(localStorage.getItem('leda:tool-links:v1') || '{}') || {}; } catch (_) {}
  function esc(s) { return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
  function cards() {
    return '<div class="plugin-grid">' + Object.keys(definitions).map(function (id) {
      var d = definitions[id];
      return '<article class="plugin-card"><header><img src="./assets/icons/'+d.icon+'" width="24" height="24" alt=""><b>Microsoft '+d.name+'</b></header><p>'+d.description+'</p><footer><small data-connection-status="'+id+'">'+(saved[id]?'链接已保存':'尚未配置')+'</small><button type="button" class="btn btn--sm" data-connection="'+id+'">配置链接</button></footer></article>';
    }).join('') + '</div>';
  }
  function open(id,button) {
    var d=definitions[id];if(!d)return;
    if(dialog)dialog.close();
    trigger=button;dialog=document.createElement('dialog');dialog.className='connection-dialog';dialog.setAttribute('aria-labelledby','connectionTitle');
    dialog.innerHTML='<form><h2 id="connectionTitle">'+d.name+' 连接配置</h2><p>'+d.description+'</p><p>此 Demo 仅保存链接，不会执行账号授权或同步数据。</p><label for="connectionUrl">'+d.name+' 链接</label><input id="connectionUrl" type="url" required autocomplete="off" placeholder="'+esc(d.placeholder)+'" value="'+esc(saved[id]||'')+'"><p class="connection-error" role="alert" hidden></p><footer><button class="btn btn--sm" type="button" data-connection-cancel>取消</button><button class="btn btn--primary btn--sm" type="submit">保存链接</button></footer></form>';
    document.body.appendChild(dialog);
    var current=dialog;
    current.addEventListener('close',function(){current.remove();if(dialog===current)dialog=null;if(trigger&&trigger.isConnected)trigger.focus();});
    current.querySelector('[data-connection-cancel]').addEventListener('click',function(){current.close();});
    current.addEventListener('click',function(e){if(e.target===current){var r=current.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)current.close();}});
    current.querySelector('form').addEventListener('submit',function(e){
      e.preventDefault();var value=current.querySelector('input').value.trim(),error=current.querySelector('[role=alert]');
      var url;try{url=new URL(value);}catch(_){error.hidden=false;error.textContent='请输入有效链接';return;}
      if(url.protocol!=='https:'||url.username||url.password){error.hidden=false;error.textContent='请输入不含账号密码的 HTTPS 链接';return;}
      var next=Object.assign({},saved);next[id]=url.href;
      try{localStorage.setItem('leda:tool-links:v1',JSON.stringify(next));}catch(_){error.hidden=false;error.textContent='链接未保存，请检查浏览器存储权限';return;}
      saved=next;document.querySelectorAll('[data-connection-status="'+id+'"]').forEach(function(node){node.textContent='链接已保存';});current.close();if(window.leBuddyToast)window.leBuddyToast(d.name+' 链接已保存');
    });current.showModal();
  }
  document.addEventListener('click',function(e){var button=e.target.closest('[data-connection]');if(button)open(button.dataset.connection,button);});
  window.DemoConnections={cards:cards};
})();
