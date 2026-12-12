/* Pending requests belong to conversation keys, never to the currently visible tab. */
(function () {
  'use strict';
  var queues = Object.create(null), serial = 0, host, stamp = '', hovering = false, drag = null;
  function expandedState() {
    if (!host) return;
    var q=queues[host.dataset.key];
    host.classList.toggle('has-multiple',!!(q&&q.items.length>1));
    host.classList.toggle('has-depth',!!(q&&q.items.length>2));
    host.classList.toggle('is-expanded',!!(q&&(q.expanded||q.editing||hovering||drag||host.contains(document.activeElement))));
  }
  function motionAllowed() { return !window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function rowTop(row,list) { return list.getBoundingClientRect().top+list.clientTop+row.offsetTop-list.scrollTop; }
  function followDrag() {
    if(!drag||drag.settling)return;
    var list=drag.row.parentElement,bounds=list.getBoundingClientRect();
    var top=Math.max(bounds.top,Math.min(bounds.bottom-drag.row.offsetHeight,drag.y-drag.grab));
    drag.row.style.transform='translateY('+(top-rowTop(drag.row,list))+'px)';
  }
  function reorder(q,id,to) {
    var from=q.items.findIndex(function(x){return x.id===id;});
    to=Math.max(0,Math.min(q.items.length-1,to));
    if(from<0||from===to)return;
    var list=host.querySelector('.query-queue__list');
    var rows=Array.from(list.children),before=new Map();
    rows.forEach(function(row){before.set(row,row.getBoundingClientRect().top);if(row._queueMotion)row._queueMotion.cancel();});
    q.items.splice(to,0,q.items.splice(from,1)[0]);
    q.items.forEach(function(item,i){
      var row=list.querySelector('[data-qq-id="'+item.id+'"]');
      list.appendChild(row);
      var handle=row.querySelector('.query-queue__drag');
      if(handle)handle.setAttribute('aria-label','拖动第 '+(i+1)+' 条消息排序，或使用上下方向键');
    });
    rows.forEach(function(row){
      if(drag&&row===drag.row)return;
      var delta=before.get(row)-rowTop(row,list);
      if(motionAllowed()&&Math.abs(delta)>.5)row._queueMotion=row.animate([
        {transform:'translateY('+delta+'px)'},{transform:'translateY(0)'}
      ],{duration:200,easing:'cubic-bezier(.2,.8,.2,1)'});
    });
    followDrag();
    stamp='';
  }
  function endDrag(e) {
    if(!drag||drag.settling||e.pointerId!==drag.pointer)return;
    var active=drag;
    if(e.type==='pointercancel'){
      reorder(active.q,active.id,active.original.findIndex(function(item){return item.id===active.id;}));
    }
    active.settling=true;
    if(host.hasPointerCapture(e.pointerId))host.releasePointerCapture(e.pointerId);
    var start=active.row.style.transform||'translateY(0)';
    active.row.style.transform='';
    function finish(){
      if(drag!==active)return;
      drag=null;host.classList.remove('is-sorting');paint(true);expandedState();
    }
    if(motionAllowed()){
      var settling=active.row.animate([{transform:start},{transform:'translateY(0)'}],{duration:180,easing:'cubic-bezier(.2,.8,.2,1)'});
      settling.finished.then(finish,finish);
    }else finish();
  }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
  function current() { return window.TaskView && window.TaskView.queryContext(); }
  function bucket(ctx) {
    if (!queues[ctx.key]) queues[ctx.key] = {ctx:ctx,items:[],expanded:false,editing:'',locked:false};
    queues[ctx.key].ctx = ctx;
    return queues[ctx.key];
  }
  function lastReply(ctx) { return ctx.thread.messages.filter(function(m){return m.role !== 'user';}).slice(-1)[0]; }
  function state(ctx) {
    if (window.LeBuddyClarification && window.LeBuddyClarification.pending(ctx.task)) return 'waiting';
    if (ctx.task.scenario) return ctx.task.scenario.stage;
    if (/^(failed|error|paused|cancelled|canceled|waiting)$/.test(ctx.task.status || '')) return ctx.task.status;
    var last = lastReply(ctx);
    if (last && last.meeting && !last.meeting.confirmed) return 'waiting';
    if (last && last.steps) {
      if (last.steps.some(function(s){return s.state === 'failed';})) return 'failed';
      if (last.steps.some(function(s){return /paused|stopped|cancelled/.test(s.state);})) return 'paused';
      if (last.steps.some(function(s){return s.state === 'running';})) return 'running';
      if (last.steps.some(function(s){return s.state === 'pending';})) return 'waiting';
    }
    return 'done';
  }
  function refresh(ctx) { window.TaskView.refreshQueryContext(ctx); }
  function finishLocal(ctx, reply) {
    clearTimeout(ctx.thread.queryTimer);
    ctx.thread.queryTimer = setTimeout(function(){
      ctx.thread.queryTimer = null;
      if (state(ctx) !== 'running') return;
      (reply.steps || []).forEach(function(s){if(s.state === 'running') s.state = 'done';});
      ctx.task.status = 'done'; ctx.task.meta = '已完成';
      refresh(ctx); pump();
    },5000);
  }
  function deliver(ctx,text,clarified,original) {
    if (!clarified && window.LeBuddyClarification && window.LeBuddyClarification.request(ctx,text,function(merged){deliver(ctx,merged,true,text);})) return;
    if (ctx.task.scenario && window.LeBuddyScenario) {
      if (!window.LeBuddyScenario.followUp(ctx.task,text)) throw new Error('无法提交补充');
      if (clarified && original) {
        var flow=ctx.task.scenario;
        if(flow.updates.length)flow.updates[flow.updates.length-1]=original;
        else flow.query=original;
      }
      ctx.task.status='doing';ctx.task.meta='进行中';
      refresh(ctx);
      // A hidden conversation continues without rendering into another conversation's DOM.
      if (!current() || current().key !== ctx.key) window.LeBuddyScenario.start(null,ctx.task);
      return;
    }
    var previous = lastReply(ctx), running = state(ctx) === 'running';
    var kept = (running || clarified) && previous && previous.steps ? previous.steps.filter(function(s){return s.state === 'done';}).map(function(s){return {text:s.text,state:'done'};}) : [];
    clearTimeout(ctx.thread.queryTimer);
    if (running && previous && previous.steps) previous.steps.forEach(function(s){if(s.state === 'running')s.state = 'stopped';});
    if (!clarified) ctx.thread.messages.push({role:'user',text:text,time:'刚刚'});
    var reply = {role:'ai',time:'回复于 刚刚',steps:kept.concat([{text:running?'结合补充调整未完成内容':'理解请求并整理内容',state:'running'}]),blocks:[{p:'本轮要求：'+esc(text)}]};
    ctx.thread.messages.push(reply);
    ctx.task.status = 'doing'; ctx.task.meta = '进行中';
    refresh(ctx); finishLocal(ctx,reply);
  }
  function send(q,item) {
    if (!item || q.locked || q.editing || (drag&&drag.q===q) || item.sending) return;
    if (window.LeBuddyClarification && window.LeBuddyClarification.pending(q.ctx.task)) {
      if(window.leBuddyToast)window.leBuddyToast('请先完成当前需求澄清');
      return;
    }
    q.locked = true; item.sending = true; item.error = '';
    try {
      deliver(q.ctx,item.text);
      q.items = q.items.filter(function(x){return x.id !== item.id;});
    } catch (e) { item.error = '发送失败，内容已保留，请重试'; }
    finally { q.locked = false; item.sending = false; paint(true); }
  }
  function submit(text) {
    var ctx = current(); text = String(text || '').trim();
    if (!ctx || !text) return false;
    if(window.SidebarOrder)window.SidebarOrder.touch(ctx);
    var q = bucket(ctx), item = {id:'query-'+(++serial),text:text,error:''};
    q.items.push(item);
    if (state(ctx) === 'done' && q.items.length === 1 && !q.editing) send(q,item);
    else if (window.leBuddyToast) window.leBuddyToast('已加入待发送队列');
    paint(true); return true;
  }
  function icon(name) { return '<img src="./assets/icons/'+name+'" width="16" height="16" alt="">'; }
  function paint(force) {
    var composer = document.getElementById('composer'); if (!composer) return;
    if (!host) {
      host = document.createElement('section'); host.className = 'query-queue';
      host.setAttribute('aria-label','待发送消息'); composer.before(host);
      var dock=composer.closest('.composer-dock'),main=composer.closest('.main');
      if(dock&&main&&window.ResizeObserver)new ResizeObserver(function(){
        var scroller=main.querySelector('#taskView .tv__main'),nearBottom=scroller&&scroller.scrollHeight-scroller.scrollTop-scroller.clientHeight<64;
        main.style.setProperty('--query-dock-space',(Math.ceil(dock.getBoundingClientRect().height)+16)+'px');
        if(nearBottom)requestAnimationFrame(function(){scroller.scrollTop=scroller.scrollHeight;});
      }).observe(dock);
      host.addEventListener('click',action);
      host.addEventListener('pointerenter',function(e){if(e.pointerType==='mouse'){hovering=true;expandedState();}});
      host.addEventListener('pointerleave',function(){hovering=false;expandedState();});
      host.addEventListener('focusin',expandedState);
      host.addEventListener('focusout',function(){setTimeout(expandedState,0);});
      host.addEventListener('pointerdown',function(e){
        var handle=e.target.closest('.query-queue__drag'),ctx=current(),q=ctx&&queues[ctx.key];
        if(drag||!handle||handle.disabled||e.button!==0||!q||q.items.length<2||host.dataset.key!==ctx.key)return;
        e.preventDefault();e.stopPropagation();
        var row=handle.closest('[data-qq-id]');
        if(row._queueMotion)row._queueMotion.cancel();
        drag={q:q,id:row.dataset.qqId,pointer:e.pointerId,handle:handle,row:row,y:e.clientY,grab:e.clientY-row.getBoundingClientRect().top,original:q.items.slice()};
        host.setPointerCapture(e.pointerId);
        row.classList.add('is-dragging');
        host.classList.add('is-sorting');expandedState();
      });
      host.addEventListener('pointermove',function(e){
        if(!drag||drag.settling||e.pointerId!==drag.pointer)return;
        e.preventDefault();
        drag.y=e.clientY;
        var list=host.querySelector('.query-queue__list'),bounds=list.getBoundingClientRect();
        if(e.clientY<bounds.top+28)list.scrollTop-=12;
        else if(e.clientY>bounds.bottom-28)list.scrollTop+=12;
        var rows=Array.from(list.children),from=drag.q.items.findIndex(function(x){return x.id===drag.id;}),to=from;
        rows.forEach(function(row,i){
          var middle=rowTop(row,list)+row.offsetHeight/2;
          if(i<from&&e.clientY<middle)to=Math.min(to,i);
          if(i>from&&e.clientY>middle)to=Math.max(to,i);
        });
        reorder(drag.q,drag.id,to);
        followDrag();
      });
      host.addEventListener('pointerup',endDrag);
      host.addEventListener('pointercancel',endDrag);
      host.addEventListener('lostpointercapture',endDrag);
      host.addEventListener('input',function(e){
        if (!e.target.matches('textarea')) return;
        var ctx=current(),q=ctx&&queues[ctx.key];
        if(q)q.draft=e.target.value;
        e.target.setCustomValidity('');
      });
      host.addEventListener('keydown',function(e){
        if(e.target.matches('.query-queue__drag')&&/^(ArrowUp|ArrowDown)$/.test(e.key)){
          e.preventDefault();e.stopPropagation();
          var ctx=current(),q=ctx&&queues[ctx.key];
          if(!q||q.editing)return;
          var id=e.target.closest('[data-qq-id]').dataset.qqId,index=q.items.findIndex(function(x){return x.id===id;});
          reorder(q,id,index+(e.key==='ArrowUp'?-1:1));
          e.target.focus();expandedState();return;
        }
        if (!e.target.matches('textarea')) return;
        var cmd = e.key === 'Escape' ? 'cancel' : (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) ? 'save' : '';
        if(cmd){e.preventDefault();e.stopPropagation();action({target:host.querySelector('[data-qq-action="'+cmd+'"]')});}
      });
    }
    var ctx=current(),q=ctx&&queues[ctx.key],view=document.getElementById('taskView');
    if(drag)return;
    host.hidden=!(ctx&&view&&!view.hidden&&q&&q.items.length);
    if(host.hidden){stamp='';return;}
    var status=state(ctx), nextStamp=JSON.stringify([ctx.key,q.items,q.expanded,q.editing,status]);
    if(!force&&nextStamp===stamp)return;
    if(!force&&q.editing&&host.dataset.key===ctx.key)return;
    stamp=nextStamp;host.dataset.key=ctx.key;
    host.innerHTML='<div class="query-queue__list">'+
      q.items.map(function(item,i){
        var editing=q.editing===item.id, disabled=q.editing?' disabled':'';
        return '<div class="query-queue__item" data-qq-id="'+item.id+'">'+(q.items.length>1?'<button type="button" class="query-queue__drag" aria-label="拖动第 '+(i+1)+' 条消息排序，或使用上下方向键"'+disabled+'><svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="5" cy="3" r="1"/><circle cx="11" cy="3" r="1"/><circle cx="5" cy="8" r="1"/><circle cx="11" cy="8" r="1"/><circle cx="5" cy="13" r="1"/><circle cx="11" cy="13" r="1"/></svg></button>':'<span class="query-queue__number">1</span>')+'<div class="query-queue__body">'+
          (editing?'<label for="queryQueueEdit">编辑待发送内容</label><textarea id="queryQueueEdit" rows="3">'+esc(q.draft)+'</textarea>':'<button type="button" class="query-queue__text'+(item.full?' is-full':'')+'" data-qq-action="text" aria-expanded="'+!!item.full+'">'+esc(item.text)+'</button>')+
          (item.error?'<p class="query-queue__error" role="alert">'+esc(item.error)+'</p>':'')+'</div><div class="query-queue__actions">'+
          (i===0&&q.items.length>1?'<button type="button" class="query-queue__toggle" data-qq-action="toggle" aria-label="'+(q.expanded?'收起':'展开')+'待发送队列，共 '+q.items.length+' 条" aria-expanded="'+q.expanded+'"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4 10 4-4 4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>':'')+
          (editing?'<button type="button" data-qq-action="save">保存</button><button type="button" data-qq-action="cancel">取消</button>':'<button type="button" data-qq-action="send"'+disabled+'>'+(item.error?'重试':'立即发送')+'</button><button type="button" data-qq-action="edit" aria-label="编辑待发送消息"'+disabled+'>'+icon('basic-edit-16.svg')+'</button><button type="button" data-qq-action="delete" aria-label="删除待发送消息"'+disabled+'>'+icon('basic-delete-16.svg')+'</button>')+'</div></div>';
      }).join('')+'</div>';
    expandedState();
  }
  function action(e) {
    var button=e.target&&e.target.closest('[data-qq-action]'),ctx=current();
    if(!button||button.disabled||!ctx||host.dataset.key!==ctx.key)return;
    var q=queues[ctx.key],cmd=button.dataset.qqAction,row=button.closest('[data-qq-id]');
    var item=row&&q.items.filter(function(x){return x.id===row.dataset.qqId;})[0];
    if(cmd==='toggle'){if(q.editing)return;q.expanded=!q.expanded;}
    else if(!item)return;
    else if(cmd==='text')item.full=!item.full;
    else if(cmd==='edit'){q.editing=item.id;q.draft=item.text;q.expanded=true;}
    else if(cmd==='cancel'){q.editing='';q.draft='';}
    else if(cmd==='save'){
      var field=host.querySelector('textarea'),value=field.value.trim();
      if(!value){field.setCustomValidity('请输入待发送内容');field.reportValidity();return;}
      item.text=value;item.error='';q.editing='';q.draft='';
    }
    else if(cmd==='delete')q.items=q.items.filter(function(x){return x!==item;});
    else if(cmd==='send')send(q,item);
    paint(true);
    var focus=cmd==='edit'?host.querySelector('textarea'):host.querySelector('[data-qq-id="'+(item?item.id:'')+'"] button')||host.querySelector('button');
    if(focus&&!host.hidden)focus.focus();else document.getElementById('composerInput').focus();
  }
  function pump() {
    Object.keys(queues).forEach(function(key){
      var q=queues[key],head=q.items[0];
      var arranging=(drag&&drag.q===q)||(host&&host.dataset.key===key&&(hovering||host.contains(document.activeElement)));
      if(head&&!head.error&&!q.locked&&!q.editing&&!arranging&&state(q.ctx)==='done')send(q,head);
    });
    paint(false);
  }
  window.LeBuddyQueryQueue={resumeClarified:function(ctx,text){deliver(ctx,text,true);},submit:submit,discard:function(ctx,text){var q=ctx&&queues[ctx.key];if(!q)return false;var before=q.items.length;q.items=q.items.filter(function(item){return item.text!==String(text||'').trim();});if(q.items.length!==before)paint(true);return q.items.length!==before;},open:function(ctx){
    bucket(ctx);
    if(!ctx.task.scenario&&!ctx.thread.queryTimer&&state(ctx)==='running'){
      var reply=lastReply(ctx);if(reply&&reply.steps)finishLocal(ctx,reply);
    }
    paint(true);
  }};
  // State changes occur in existing independent execution timers, including hidden threads.
  setInterval(pump,250);
})();
