(function(){
  'use strict';
  var pool=window.ProjectResources.createPool(),M=window.ChangeDecisionModel,U=window.ChangeDecisionUI,userId='demo-lin',analysisTimer;
  try{localStorage.removeItem('leda-ui-change-v1');localStorage.removeItem('leda-ui-change-v2');}catch(_){}
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function currentProject(){return (window.leBuddyProjects?window.leBuddyProjects():[]).find(function(p){return p.demoV2;});}
  function person(id){return pool.people.concat(pool.agents).find(function(p){return p.id===id;})||{name:'项目成员'};}
  function dateAt(p,offset){var d=new Date(p.changeScenario.start+'T12:00:00');while(offset>0){d.setDate(d.getDate()+1);if(d.getDay()!==0&&d.getDay()!==6)offset--;}return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
  function seed(p){
    if(p.changeScenario)return p;
    if(!p.detailReady&&window.ProjectDetail)return window.ProjectDetail.seed(p);
    var d=new Date(p.releaseDate+'T12:00:00');for(var days=0;days<4;){d.setDate(d.getDate()-1);if(d.getDay()!==0&&d.getDay()!==6)days++;}
    p.changeScenario={start:d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),currentOffset:1};
    p.changeRequest=null;p.changeNotices=[];p.currentUserId=userId;return p;
  }
  function matches(text){return /(UI|界面|产品|素材|宣传图)/i.test(text)&&/(更新|修改|调整|变更|增加|更改|换)/.test(text);}
  function begin(p,text){
    seed(p);
    if(p.changeRequest){openAnalysis(p);return;}
    var id='change-'+Date.now();
    p.changeRequest={id:id,todoId:'decision-'+id,text:text,requesterId:userId,status:'draft',analysisReady:false,createdAt:new Date().toISOString(),draft:M.defaults(),uiStep:0,replies:[]};
    M.capture(p,pool,p.changeRequest);p.selectedMapNode=null;openAnalysis(p);startAnalysis(p);
  }
  function analyze(p){var r=p.changeRequest;r.analysis=window.ProjectResources.analyze(pool,p.id);r.snapshot=M.build(pool,p.id,r.draft);r.draft=r.snapshot.draft;r.analysisReady=true;}
  function notify(p,recipient,title,text){var r=p.changeRequest,id=r.id+'-'+title+'-'+recipient+(title==='待确认：产品 UI 变更'?'-'+r.submission:'');if(p.changeNotices.some(function(n){return n.id===id;}))return;var n={id:id,recipientId:recipient,title:title,text:text,projectId:p.id,todoId:r.todoId,type:'todo',unread:true,time:'刚刚'};p.changeNotices.push(n);if(window.leBuddyNotify)window.leBuddyNotify(n);}
  function recordReply(p,status,text){var r=p.changeRequest;if(r.replies.some(function(x){return x.status===status;}))return;r.replies.push({id:r.id+'-'+status,status:status,text:text,createdAt:Date.now()});}
  function addNode(p,node,todo){
    p.meetingMapNodes=p.meetingMapNodes||[];
    if(!p.meetingMapNodes.some(function(n){return n.id===node.id;}))p.meetingMapNodes.push(node);
    if(!p.todos.some(function(t){return t.id===todo.id;}))p.todos.push(todo);
    if(!p.plan.nodes.includes(node.id))p.plan.nodes.push(node.id);
  }
  function edge(p,from,to){if(!p.plan.edges.some(function(e){return e.from===from&&e.to===to;}))p.plan.edges.push({from:from,to:to,deliverable:'新版素材与核对记录'});}
  function addDecision(p){
    var r=p.changeRequest,o=r.snapshot.selected;
    var todo={id:r.todoId,nodeId:'change-decision',title:'确认 UI 变更 · '+o.title,status:'todo',assignee:'demo-yue',nextActorId:'demo-yue',planVersionId:p.plan.id,changeRequestId:r.id,changeDecision:true,due:dateAt(p,1),desc:'本次 '+o.images+' 张素材；预测 '+U.date(p,o.finish)+'上线。确认后更新分工、排期与协作地图。',comments:[],history:[]};
    addNode(p,{id:'change-decision',title:'UI 变更 · 待决策',ownerId:'demo-yue',todoId:r.todoId,changeRequestId:r.id},todo);edge(p,'design','change-decision');
  }
  function removeDecision(p){var r=p.changeRequest;p.todos=p.todos.filter(function(t){return t.id!==r.todoId;});p.meetingMapNodes=(p.meetingMapNodes||[]).filter(function(n){return n.id!=='change-decision';});p.plan.nodes=p.plan.nodes.filter(function(n){return n!=='change-decision';});p.plan.edges=p.plan.edges.filter(function(e){return e.from!=='change-decision'&&e.to!=='change-decision';});}
  function submit(p){
    var r=p.changeRequest;if(!r||r.status!=='draft'||!r.analysisReady||userId!==r.requesterId)return;
    if(r.basePlanVersion!==p.plan.version||r.resourceVersion!==pool.version){r.error='正式计划或资源记录已更新，请重新分析后再提交。';update(p);return;}
    if(!r.snapshot.selected.available){r.error=r.snapshot.selected.reason;update(p);return;}
    r.submission=(r.submission||0)+1;r.status='pending';r.submittedDraft=Object.assign({},r.draft);r.uiStep=2;addDecision(p);var task=ensureTask(p);
    if(window.TaskView)window.TaskView.relinkActive(p,task,p.todos.find(function(t){return t.id===r.todoId;}));
    notify(p,'demo-yue','待确认：产品 UI 变更',person(userId).name+'提交了「'+r.snapshot.selected.title+'」，请核对差异与上线日期。');
    recordReply(p,'pending-'+r.submission,'已将变更方案提交给岳峰。批准前，原分工与排期保持不变。');refresh(p);update(p);
  }
  function applyPlan(p,result){
    var r=p.changeRequest,o=result.option,nextVersion=p.plan.version+1,workIds=[];
    function work(nodeId,title,assignee,depends,desc,due){
      var id='launch-'+nodeId;workIds.push(id);
      var todo={id:id,nodeId:nodeId,title:title,status:'waiting',done:false,assignee:assignee,nextActorId:assignee,planVersionId:p.plan.id,sourceChangeRequestId:r.id,dependsOn:depends,desc:desc,acceptanceCriteria:desc,due:dateAt(p,due),createdAt:Date.now(),comments:[],history:[],delivery:{state:'waiting',versions:[],generation:0}};
      addNode(p,{id:nodeId,title:title,ownerId:assignee,todoId:id,sourceChangeRequestId:r.id},todo);return todo;
    }
    work('ui-update','更新产品 UI 至 v3','demo-design-agent',['demo-design'],'基于已确认的 UI v2 更新导航与主按钮样式，交付可预览的 UI v3 与素材引用说明。',1);
    edge(p,'design','ui-update');edge(p,'change-decision','ui-update');
    o.assignments.forEach(function(a,i){
      var member=person(a.id);if(!p.members.some(function(x){return x.id===a.id;}))p.members.push({id:a.id,name:a.name,role:'成员',type:'human',projectRole:'宣传素材设计 · '+a.hours+' 小时'});
      work('graphics-'+i,(o.assignments.length>1?i?'产品截图与移动端图':'主视觉与社媒图':'宣传素材更新')+' · '+a.images+' 张',a.id,['launch-ui-update'],'按 UI v3 与宣传图规范更新 '+a.images+' 张素材，交付可编辑源文件；设计投入 '+a.hours+' 小时。',a.end);
      edge(p,'ui-update','graphics-'+i);edge(p,'change-decision','graphics-'+i);edge(p,'graphics-'+i,'graphics-export');
    });
    if(!p.agents.some(function(x){return x.id===o.agentId;}))p.agents.push({id:o.agentId,name:o.agentName,type:'agent',projectRole:'素材导出与一致性核对'});
    p.agentPool=(p.agentPool||[]).filter(function(x){return x.id!==o.agentId;});
    var designIds=workIds.filter(function(id){return /^launch-graphics-/.test(id);});
    work('graphics-export','导出并核对 '+o.images+' 张宣传图',o.agentId,designIds,'设计素材全部交付后，导出 '+o.images+' 张多尺寸素材，核对 UI v3、文案与品牌规范，交付素材包与一致性报告。',o.schedule.tasks[1].end);
    work('graphics-review','确认新版宣传素材','demo-lin',['launch-graphics-export'],'核对 '+o.images+' 张宣传素材中的产品信息、UI 版本与导出结果；确认验收后再交给测试。',o.schedule.tasks[2].end);
    edge(p,'graphics-export','graphics-review');edge(p,'graphics-review','test');
    var test=p.todos.find(function(t){return t.id==='demo-release-check';});
    if(test){test.due=dateAt(p,o.schedule.tasks[3].end);if(p.execution&&(test.done||test.delivery&&['checking','review','executing','delivered'].includes(test.delivery.state)))window.ProjectExecution.invalidate(p,test,'素材与 UI 已变更，需按新版本重新验收。');test.dependsOn=Array.from(new Set((test.dependsOn||[]).concat('launch-graphics-review')));}
    var release=p.todos.find(function(t){return t.id==='demo-release';});if(release){release.due=dateAt(p,o.finish);if(p.execution&&(release.done||release.delivery&&['review','delivered'].includes(release.delivery.state)))window.ProjectExecution.invalidate(p,release,'本次变更需要重新完成最终验收。');}
    if(o.deferred){p.changeFollowUps=p.changeFollowUps||[];p.changeFollowUps.push({id:r.id+'-phase-two',title:'第二批宣传素材 · '+o.deferred+' 张',ownerId:'designer-chen',status:'planned',after:'本次上线验收后',images:o.deferred,sourceChangeRequestId:r.id});}
    var decision=p.todos.find(function(t){return t.id===r.todoId;});if(decision){decision.status='done';decision.done=true;}
    (p.meetingMapNodes||[]).forEach(function(n){if(n.id==='change-decision')n.title='UI 变更 · 已批准';});
    p.plan.version=nextVersion;p.releaseDate=dateAt(p,o.finish);p.changeSchedule=JSON.parse(JSON.stringify(o.schedule));if(p.brief)p.brief.deliveryDate=p.releaseDate;p.changeApprovedScope={images:o.images,deferred:o.deferred,uiVersion:'v3',sourceChangeRequestId:r.id};p.changeMapNeedsFit=true;
    r.decisionRecord={id:r.id+'-record',at:new Date().toISOString(),actor:userId,baseVersion:r.basePlanVersion,planVersion:nextVersion,option:JSON.parse(JSON.stringify(o)),snapshot:JSON.parse(JSON.stringify(result.analysis)),workIds:workIds};
    p.sources.push({id:r.id,type:'变更决定',title:'UI 变更 · '+o.title,owner:person(userId).name,status:'已确认',note:r.text+'；本次 '+o.images+' 张，后续 '+o.deferred+' 张；'+U.date(p,o.finish)+'上线。'});
    p.assets.push({id:r.decisionRecord.id,name:'UI 变更决定 · 地图 v'+nextVersion+'.json',type:'gen',kind:'code',language:'json',content:JSON.stringify(r.decisionRecord,null,2),sourceChangeRequestId:r.id});
    p.events.push({id:r.id+'-approved',type:'plan-revised',actor:person(userId).name,summary:'采用'+o.title+'；地图 v'+nextVersion+'；'+U.date(p,o.finish)+'上线'});
    if(window.ProjectExecution)window.ProjectExecution.init(p);
  }
  function decide(p,approved){
    var r=p.changeRequest;if(!r||!r.analysisReady||!['draft','pending'].includes(r.status))return;
    if(!window.ProjectResources.authorize(pool,p.id,userId)){r.error='只有岳峰可以确认变更；请提交负责人待办。';update(p);return;}
    if(approved){var result=M.reserve(p,pool,r,userId);if(!result.ok){r.error=result.reason;update(p);return;}r.status='approved';r.decidedBy=userId;applyPlan(p,result);
      p.members.concat(p.agents).forEach(function(m){notify(p,m.id,'变更已生效 · 地图 v'+p.plan.version,'已采用'+result.option.title+'；本次 '+result.option.images+' 张素材，'+U.date(p,result.option.finish)+'上线。请按新分工与依赖执行。');});
      recordReply(p,'approved','变更已确认并生效，协作地图已同步。分工、资源预留与本地成员通知已写入；请继续执行与验收。');
    }else{r.status='rejected';r.decidedBy=userId;removeDecision(p);notify(p,r.requesterId,'UI 变更未批准','原分工、范围与上线计划继续生效。');recordReply(p,'rejected','本次变更未通过，原计划保持有效，没有新增资源预留。');}
    r.uiStep=3;r.error='';refresh(p);update(p);
  }
  function ensureTask(p){var r=p.changeRequest;if(!r)return null;p.convTasks=p.convTasks||[];var t=p.convTasks.find(function(t){return t.changeRequestId===r.id;});if(!t){t={id:'task-'+r.id,title:'产品 UI 变更决策',status:'doing',agent:'项目 Agent',time:'刚刚',createdAt:Date.parse(r.createdAt),changeRequestId:r.id,creatorId:r.requesterId};p.convTasks.push(t);}var todo=p.todos.find(function(t){return t.id===r.todoId;});if(todo){t.todoId=todo.id;todo.conversationTask=t;todo.changeAnalysis=r.analysis;todo.changeText=r.text;}else delete t.todoId;t.status=['approved','rejected'].includes(r.status)?'done':'doing';return t;}
  function openAnalysis(p){if(!p||!p.changeRequest)return;p.changeAnalysisOpen=false;window.leBuddyOpenTask(p,ensureTask(p));}
  function refresh(p){if(window.ProjectDetail)window.ProjectDetail.refresh();if(window.leBuddyRefreshProjectNav)window.leBuddyRefreshProjectNav();if(window.leBuddyRefreshWorkbench)window.leBuddyRefreshWorkbench();if(window.leBuddyRefreshNotifications)window.leBuddyRefreshNotifications();var ctx=window.TaskView&&window.TaskView.queryContext();if(ctx&&ctx.project===p&&ctx.task.changeRequestId){ensureTask(p);window.TaskView.syncChangeReplies(p);}}
  function update(p){U.update(p,pool,userId);}
  function startAnalysis(p){if(analysisTimer)clearTimeout(analysisTimer);var r=p.changeRequest;function tick(){if(p.changeRequest!==r||r.analysisReady)return;var elapsed=Date.now()-Date.parse(r.createdAt);if(elapsed>=3600){analyze(p);var ctx=window.TaskView&&window.TaskView.queryContext();if(ctx&&ctx.task.changeRequestId===r.id)window.TaskView.refresh();return;}document.querySelectorAll('.change-progress li').forEach(function(li,i){li.className=i<Math.floor(elapsed/1200)?'is-complete':i===Math.floor(elapsed/1200)?'is-current':'';});analysisTimer=setTimeout(tick,200);}tick();}
  function renderThread(container,p){var r=p.changeRequest;if(!r)return;if(r.analysisReady!==false){if(!r.snapshot)analyze(p);container.innerHTML=U.render(p,pool,userId);syncThread(container,p,false);return;}container.innerHTML='<section class="change-analysis intelligent-change" data-reply-stream-skip><article class="tv-msg tv-msg--user"><div class="tv-msg__col"><p class="tv-msg__bubble">'+esc(r.text)+'</p></div></article><article class="tv-msg tv-msg--ai"><div class="tv-msg__col"><header class="tv-agent-identity"><img src="./assets/figma-final/agent-02.png" width="20" height="20" alt=""><strong>项目 Agent</strong></header><p class="decision-intro">识别到项目变更，正在整理决策所需的内容。</p><ol class="change-progress">'+['关联 UI 与宣传素材的依赖','核算工时与上线影响','匹配资源与可选方案'].map(function(s){return '<li><i></i><span>'+s+'</span></li>';}).join('')+'</ol><small class="decision-demo-label">本地模拟分析 · 正式计划尚未改变</small></div></article></section>';}
  function syncThread(container,p,follow){var r=p.changeRequest,root=container&&container.querySelector('[data-change-request-id]');if(!root||root.dataset.changeRequestId!==r.id)return;var latest;(r.replies||[]).forEach(function(reply){if(Array.from(root.querySelectorAll('[data-change-reply]')).some(function(n){return n.dataset.changeReply===reply.id;}))return;root.insertAdjacentHTML('beforeend','<article class="tv-msg tv-msg--ai change-status-reply" data-change-reply="'+esc(reply.id)+'" data-reply-stream-skip><div class="tv-msg__col"><p>'+esc(reply.text)+'</p></div></article>');latest=root.lastElementChild;});if(latest&&follow!==false){/* Keep the current decision workspace in view. */}}
  function decorateHome(p){
    var hero=document.querySelector('.focus-hero');if(!hero||!p)return;var actions=hero.querySelector('.focus-hero__actions');
    if(actions&&!actions.querySelector('[data-change-action="sample"]'))actions.insertAdjacentHTML('beforeend','<button type="button" class="btn btn--ghost" data-change-action="sample">'+(p.changeRequest?'继续变更决策':'体验变更决策')+'</button>');
    var r=p.changeRequest;if(!r||r.status!=='pending'||userId!=='demo-yue')return;
    hero.querySelector('h3').textContent='确认 UI 变更 · '+r.snapshot.selected.title;hero.querySelector('.focus-hero__copy p').textContent='需确认本次范围、分工与 '+U.date(p,r.snapshot.selected.finish)+' 的上线安排。';
    var primary=actions.querySelector('.btn--primary');if(primary){Array.from(primary.attributes).forEach(function(a){if(a.name.indexOf('data-')===0)primary.removeAttribute(a.name);});primary.dataset.changeAction='home-analysis';primary.textContent='查看并确认';}
  }
  function syncIdentity(){var b=document.getElementById('profileMenuToggle');if(b){b.textContent=person(userId).name.charAt(0);b.title=person(userId).name+'的个人设置';b.setAttribute('aria-label',b.title);}var select=document.getElementById('changeAccountSelect');if(select)select.value=userId;}
  function switchUser(id){if(!pool.people.some(function(p){return p.id===id;}))return;userId=id;var p=currentProject();if(!p)return;seed(p);p.currentUserId=id;if(window.ProjectCreation)(window.leBuddyProjects?window.leBuddyProjects():[]).filter(function(p){return p.newExperience;}).forEach(window.ProjectCreation.syncAccount);syncIdentity();var menu=document.querySelector('.product-menu-button');if(menu&&document.body.classList.contains('product-nav-open'))menu.click();if(window.leBuddyShowWorkbench)window.leBuddyShowWorkbench();refresh(p);}
  function changeDraft(p,key,value){if(!['option','totalImages','phaseImages','supportCount'].includes(key))return;var r=p.changeRequest;if(!r||r.status!=='draft'||userId!==r.requesterId&&!window.ProjectResources.authorize(pool,p.id,userId))return;r.draft=M.normalize(Object.assign({},r.draft,{[key]:value}));r.snapshot=M.build(pool,p.id,r.draft);r.error='';update(p);var control=document.querySelector('[data-decision-field="'+key+'"]'+(key==='option'?'[value="'+r.draft.option+'"]':''));if(control)control.focus();}
  document.addEventListener('change',function(e){if(e.target.id==='changeAccountSelect'){switchUser(e.target.value);document.getElementById('capabilityManage').hidden=true;return;}var field=e.target.dataset.decisionField,p=currentProject();if(field&&p)changeDraft(p,field,e.target.value);});
  document.addEventListener('click',function(e){var b=e.target.closest('[data-change-action],[data-decision-step]');if(!b)return;var p=currentProject();if(!p)return;e.preventDefault();e.stopPropagation();var r=p.changeRequest,action=b.dataset.changeAction;
    if(b.dataset.decisionStep!=null){if(r&&r.analysisReady){var step=Number(b.dataset.decisionStep);if(step<3||['approved','rejected'].includes(r.status)){r.uiStep=step;update(p);}}return;}
    if(action==='sample'){if(r)openAnalysis(p);else begin(p,'更新 LeStudio 产品 UI 的导航与主按钮样式，16 张官网与宣传素材同步更新，请分析如何保持原上线目标。');return;}
    if(action==='compose'){if(window.leBuddyOpenComposer)window.leBuddyOpenComposer('更新产品 UI 与全部宣传图，请比较处理方案。');return;}
    if(action==='map'||action==='home-map'){p.changeAnalysisOpen=false;window.leBuddyOpenProject(p);return;}
    if(action==='analysis'||action==='home-analysis'){openAnalysis(p);return;}
    if(!r||!r.analysisReady)return;
    if(action==='receipt'){r.uiStep=3;update(p);}
    if(action==='next'){r.uiStep=Math.min(2,(r.uiStep||0)+1);update(p);}
    if(action==='back'){r.uiStep=Math.max(0,(r.uiStep||0)-1);update(p);}
    if(action==='submit')submit(p);if(action==='approve')decide(p,true);if(action==='reject')decide(p,false);
    if(action==='review-as-owner'){switchUser('demo-yue');r.uiStep=2;openAnalysis(p);}
    if(action==='withdraw'&&r.status==='pending'&&userId===r.requesterId){removeDecision(p);r.status='draft';r.submittedDraft=null;r.uiStep=1;M.capture(p,pool,r);analyze(p);recordReply(p,'withdrawn-'+r.submission,'已撤回为工作草稿，原计划仍然有效。');refresh(p);openAnalysis(p);}
    if(action==='recalculate'&&['draft','pending'].includes(r.status)&&(userId===r.requesterId||window.ProjectResources.authorize(pool,p.id,userId))){if(r.status==='pending')removeDecision(p);r.status='draft';r.submittedDraft=null;r.error='';r.uiStep=1;M.capture(p,pool,r);analyze(p);refresh(p);openAnalysis(p);}
  },true);
  document.addEventListener('DOMContentLoaded',function(){syncIdentity();var p=currentProject();if(p){seed(p);refresh(p);if(new URLSearchParams(location.search).get('sample')==='change-decision')setTimeout(function(){begin(p,'更新 LeStudio 产品 UI 的导航与主按钮样式，16 张官网与宣传素材同步更新，请比较处理方案并评估上线影响。');},250);}});
  window.ProjectChange={seed:seed,matches:matches,begin:begin,openAnalysis:openAnalysis,renderThread:renderThread,syncThread:syncThread,decorateHome:decorateHome,showAnalysis:function(){},userId:function(){return userId;},identity:function(){return person(userId);},switchUser:switchUser,decide:decide,submit:submit,pool:pool,changeDraft:changeDraft};
})();
