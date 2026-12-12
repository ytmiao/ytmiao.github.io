(function(){
  'use strict';
  var resetMask=null,resetTrigger=document.getElementById('btnRedBook');
  if(!resetTrigger)return;
  resetTrigger.addEventListener('click',function(){
    if(resetMask)return;
    var mask=document.createElement('div');resetMask=mask;mask.className='hp-folder-delete-mask';
    mask.innerHTML='<section class="hp-folder-delete-dialog" role="alertdialog" aria-modal="true" aria-labelledby="demoResetTitle"><header><h3 id="demoResetTitle">重置当前演示？</h3></header><p>将重新开始项目演示，清除个人文件夹、文件删除记录和手动项目排序。人物设定与布局偏好保留。</p><footer><button class="btn btn--sm" type="button" data-reset-cancel>取消</button><button class="btn btn--primary btn--sm" type="button" data-reset-confirm>确认重置</button></footer></section>';
    document.body.appendChild(mask);
    function close(){mask.remove();resetMask=null;document.removeEventListener('keydown',key,true);resetTrigger.focus();}
    function key(e){
      if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();}
      if(e.key==='Tab'){var buttons=mask.querySelectorAll('button');if(e.shiftKey&&document.activeElement===buttons[0]){e.preventDefault();buttons[1].focus();}else if(!e.shiftKey&&document.activeElement===buttons[1]){e.preventDefault();buttons[0].focus();}}
    }
    document.addEventListener('keydown',key,true);
    mask.addEventListener('click',function(e){
      if(e.target===mask||e.target.closest('[data-reset-cancel]')){close();return;}
      if(!e.target.closest('[data-reset-confirm]'))return;
      try{Object.keys(localStorage).filter(function(k){return /^leda:personal-(folders|deleted):v1:/.test(k)||k==='leda:sidebar-project-order:v1';}).forEach(function(k){localStorage.removeItem(k);});}
      catch(_){if(window.leBuddyToast)window.leBuddyToast('重置未完成，浏览器存储不可用');return;}
      location.reload();
    });
    mask.querySelector('[data-reset-cancel]').focus();
  });
  window.DemoShellControls={openReset:function(){resetTrigger.click();}};
})();
