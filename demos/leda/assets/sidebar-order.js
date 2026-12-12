(function(){
  'use strict';
  var order=null,activity=new Map(),drag=null,pending=null,suppressUntil=0;
  var KEY='leda:sidebar-project-order:v1';
  function time(v){var n=typeof v==='number'?v:Date.parse(v);return Number.isFinite(n)?n:0;}
  function sortProjects(projects){
    var defaults=projects.slice().sort(function(a,b){return time(b.createdAt)-time(a.createdAt);}),ids=defaults.map(function(p){return p.id;});
    if(order===null){try{order=JSON.parse(localStorage.getItem(KEY)||'null');}catch(e){}if(!Array.isArray(order))order=[];}
    if(!order.length)return defaults;
    var added=ids.filter(function(id){return order.indexOf(id)<0;});
    order=added.concat(order.filter(function(id){return ids.indexOf(id)>=0;}));
    return defaults.sort(function(a,b){return order.indexOf(a.id)-order.indexOf(b.id);});
  }
  function key(project,id){return (project&&project.id||'standalone')+':'+id;}
  function stamp(project,task){return activity.get(key(project,task.todoId||task.id))||0;}
  function touch(ctx){
    if(!ctx||!ctx.task)return;
    var now=Date.now(),id=ctx.task.todoId||ctx.task.id;
    activity.set(key(ctx.project,id),now);ctx.task.lastActionAt=now;
    if(window.leBuddyRefreshProjectNav)window.leBuddyRefreshProjectNav();
    if(window.leBuddyRefreshStandalone)window.leBuddyRefreshStandalone();
  }
  function projectRow(target){return target&&target.closest('#projectTree .project__row');}
  function id(row){return row.getAttribute('data-od-id').replace(/^project-/,'');}
  function cleanupPending(){if(!pending)return;clearTimeout(pending.timer);pending=null;}
  document.addEventListener('pointerdown',function(e){
    var row=projectRow(e.target);
    if(!row||e.button!==0||e.target.closest('button,input,.row__select')||document.body.classList.contains('is-batch'))return;
    cleanupPending();pending={x:e.clientX,y:e.clientY,row:row,pointer:e.pointerId};
    pending.timer=setTimeout(function(){
      var p=pending;if(!p||!p.row.isConnected)return;pending=null;
      var ghost=document.createElement('div');ghost.className='drag-ghost';ghost.style.pointerEvents='none';ghost.textContent=p.row.querySelector('.project__name').textContent;document.body.appendChild(ghost);
      var hint=document.createElement('small');hint.className='sidebar-order-hint';ghost.appendChild(hint);
      ghost.classList.add('sidebar-order-ghost');
      var marker=document.createElement('div');marker.className='project-insert-marker';marker.style.pointerEvents='none';document.body.appendChild(marker);
      drag={row:p.row,id:id(p.row),ghost:ghost,hint:hint,marker:marker,pointer:p.pointer,original:groups(),target:null};
      block(p.row).forEach(function(n){n.classList.add('is-project-dragging');});move(p.x,p.y);
    },420);
  });
  function move(x,y){
    drag.ghost.style.left=(x+12)+'px';drag.ghost.style.top=(y+12)+'px';
    if(!drag.row.isConnected){finish(true);return;}
    var hit=document.elementFromPoint(x,y),row=projectRow(hit),children=hit&&hit.closest('[data-project-task-list]');
    if(!row&&children)row=children.previousElementSibling;
    if(row&&row!==drag.row){
      var rect=row.getBoundingClientRect(),after=!!children||y>=rect.top+rect.height/2;
      drag.target=row;drag.after=after;
      drag.hint.textContent='移动到「'+row.querySelector('.project__name').textContent+'」'+(after?'后面':'前面');
      var next=groups().filter(function(group){return group[0]!==drag.row;}),at=next.findIndex(function(group){return group[0]===row;});
      if(at>=0){next.splice(at+(after?1:0),0,block(drag.row));arrange(next);}
    }
    var slot=drag.row.getBoundingClientRect();drag.marker.style.left=slot.left+'px';drag.marker.style.top=(slot.top-2)+'px';drag.marker.style.width=slot.width+'px';
  }
  function block(row){var next=row.nextElementSibling;return next&&next.matches('.project__tasks')?[row,next]:[row];}
  function groups(){return Array.from(document.querySelectorAll('#projectTree .project__row')).map(block);}
  function arrange(next){
    var tree=document.getElementById('projectTree'),current=groups();
    if(current.map(function(g){return id(g[0]);}).join('|')===next.map(function(g){return id(g[0]);}).join('|'))return;
    var before=new Map();current.forEach(function(group){group.forEach(function(n){before.set(n,n.getBoundingClientRect().top);if(n._sidebarMotion)n._sidebarMotion.cancel();});});
    next.forEach(function(group){group.forEach(function(n){tree.appendChild(n);});});
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)next.forEach(function(group){if(drag&&group[0]===drag.row)return;group.forEach(function(n){var delta=before.get(n)-n.getBoundingClientRect().top;if(Math.abs(delta)>.5)n._sidebarMotion=n.animate([{transform:'translateY('+delta+'px)'},{transform:'translateY(0)'}],{duration:200,easing:'cubic-bezier(.2,.8,.2,1)'});});});
  }
  document.addEventListener('pointermove',function(e){
    if(pending&&(Math.abs(e.clientX-pending.x)>6||Math.abs(e.clientY-pending.y)>6))cleanupPending();
    if(drag&&drag.pointer===e.pointerId){e.preventDefault();move(e.clientX,e.clientY);}
  },{passive:false});
  function finish(cancel){
    cleanupPending();if(!drag)return;
    var active=drag;if(cancel&&active.row.isConnected)arrange(active.original);
    active.original.forEach(function(group){group.forEach(function(n){n.classList.remove('is-project-dragging');});});active.marker.remove();drag=null;suppressUntil=Date.now()+400;
    if(!cancel&&active.target){order=groups().map(function(g){return id(g[0]);});try{localStorage.setItem(KEY,JSON.stringify(order));}catch(e){}}
    var dest=active.row.getBoundingClientRect(),from=active.ghost.getBoundingClientRect();
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){var settling=active.ghost.animate([{transform:'translate(0,0)',opacity:1},{transform:'translate('+(dest.left-from.left)+'px,'+(dest.top-from.top)+'px)',opacity:0}],{duration:180,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'});settling.finished.then(function(){active.ghost.remove();},function(){active.ghost.remove();});setTimeout(function(){active.ghost.remove();},220);}else active.ghost.remove();
  }
  document.addEventListener('pointerup',function(){finish(false);});document.addEventListener('pointercancel',function(){finish(true);});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')finish(true);});window.addEventListener('blur',function(){finish(true);});
  document.addEventListener('click',function(e){if(projectRow(e.target)&&(drag||Date.now()<suppressUntil)){e.preventDefault();e.stopImmediatePropagation();}},true);
  document.addEventListener('contextmenu',function(e){if(drag&&projectRow(e.target))e.preventDefault();});
  var actions='[data-execution-approve],[data-execution-reject],[data-execution-continue],[data-execution-archive],[data-feedback-adopt],[data-data-complete],[data-tv-meeting-confirm],[data-tv-meeting-merge]';
  document.addEventListener('click',function(e){if(e.target.closest(actions)){var ctx=window.TaskView&&window.TaskView.queryContext();queueMicrotask(function(){touch(ctx);});}},true);
  document.addEventListener('change',function(e){if(e.target.matches('[data-data-field],[data-tv-meeting-field]'))touch(window.TaskView&&window.TaskView.queryContext());},true);
  window.SidebarOrder={projects:sortProjects,stamp:stamp,touch:touch};
})();
