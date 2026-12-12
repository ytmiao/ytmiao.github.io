(function(){
  'use strict';
  function esc(s){return String(s||'').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function parse(s){var node=document.createElement('div');node.innerHTML=s;var text=node.textContent.trim();var match=text.match(/^(?:候选|选项|方案)?\s*([A-Z1-9])\s*[：:、.)）]\s*(.+)$/);return match?{key:match[1],label:match[2]}:null;}
  function html(options,more,state){return '<div class="dialogue-options">'+options.map(function(o){var reply=o.reply||'选择 '+o.key+'：'+o.label,selected=state===reply;return '<button type="button" class="dialogue-option'+(selected?' is-selected':'')+'" aria-pressed="'+selected+'"'+(state?' disabled':'')+' data-dialogue-choice="'+esc(reply)+'"><span class="dialogue-option__key">'+esc(o.key)+'</span><span class="dialogue-option__body"><b>'+esc(o.label)+'</b>'+(o.reason?'<small>'+esc(o.reason)+'</small>':'')+'</span></button>';}).join('')+'</div>'+(more?'<button type="button" class="dialogue-option-more"'+(state?' disabled':'')+' data-dialogue-choice="请给我其他建议">'+esc(more)+'</button>':'');}
  function render(blocks,fallback,state){
    var result='',i=0;
    while(i<blocks.length){var b=blocks[i];if(b.options){result+=html(b.options,b.more,state);i++;continue;}
      var options=[],j=i;
      while(j<blocks.length&&blocks[j].p&&parse(blocks[j].p)){options.push(parse(blocks[j].p));j++;}
      if(options.length>=2){result+=html(options,null,state);i=j;continue;}
      var list=b.ul||b.ol;if(list&&list.length>=2&&list.every(function(s){return !!parse(s);})){result+=html(list.map(parse),null,state);i++;continue;}
      result+=fallback(b);i++;
    }return result;
  }
  document.addEventListener('click',function(e){var button=e.target.closest('#taskView [data-dialogue-choice]');if(!button||button.disabled)return;var message=button.closest('.tv-msg');if(message){var later=message.nextElementSibling;while(later){if(later.matches('.tv-msg--user'))return;later=later.nextElementSibling;}}
    var reply=button.dataset.dialogueChoice,ctx=window.TaskView&&window.TaskView.queryContext(),index=message&&String(message.dataset.odId||'').match(/tv-msg-(\d+)$/),record=index&&ctx.thread.messages[Number(index[1])];
    if(record)record.choiceState=reply;
    var choices=message?message.querySelectorAll('[data-dialogue-choice]'):[button];choices.forEach(function(b){b.disabled=true;if(b.classList.contains('dialogue-option')){b.classList.toggle('is-selected',b===button);b.setAttribute('aria-pressed',String(b===button));}});
    var accepted=window.TaskView&&window.TaskView.submitQuery(reply);if(!accepted){if(record)delete record.choiceState;choices.forEach(function(b){b.disabled=false;b.classList.remove('is-selected');b.setAttribute('aria-pressed','false');});}
  });
  var taskRoot=document.getElementById('taskView');
  function syncHistory(){if(!taskRoot)return;var messages=Array.from(taskRoot.querySelectorAll('.tv__thread > .tv-msg'));var userAfter=false;for(var i=messages.length-1;i>=0;i--){var m=messages[i];if(m.matches('.tv-msg--user')){userAfter=true;continue;}if(userAfter)m.querySelectorAll('[data-dialogue-choice]').forEach(function(b){if(!b.disabled)b.disabled=true;if(b.title!=='历史选项，已结束选择')b.title='历史选项，已结束选择';});}}
  if(taskRoot)new MutationObserver(syncHistory).observe(taskRoot,{childList:true,subtree:true});
  window.DialogueOptions={render:render,html:html,syncHistory:syncHistory};
})();
