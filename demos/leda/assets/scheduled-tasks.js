(function(){
  'use strict';
  var notificationApi=window.AutomationNotifications;
  var creationJobs=Object.create(null);
  var automationSerial=0,highlightTaskId=null,highlightTimer=null,recommendationDock=null,dockObserver=null,recommendationExpanded=false;
  var ownerTones=['blue','purple','cyan','pink-purple','gold'];
  var collectionTaskId=null,runningExecutions={},executionJobs=Object.create(null),cardWidth=0,cardViewportWidth=0;
  var pendingRecordDeleteId=null;
  var scope='all',projectFilter='',panelTaskId=null,panelProjectId=null,panelRecordId=null,panelMode='history',panelView='scheduled';
  var root,active=false,tab='list',historyOpen=false,historyPanel=null,selectedRecommendation='工作推进',menu=null,dialog=null,lastFocus=null,observer=null,actionDock=null,actionView=null,limit=12,ascending=false,KEY='lebuddy:scheduled-tasks:v4';
  var templatePresets=[
    {name:'项目日报邮件推送',condition:'每天【上午 9 点】',content:'汇总【请选择所属项目】的已完成事项、当前阻塞和今天的优先行动，生成项目日报。',notificationPrompt:'结果通知：Outlook 邮件\n通知接收对象：【请填写收件邮箱】\n通知时机：每次执行结束'},
    {name:'每周项目周报',condition:'每周五【下午 5:00】',content:'汇总【请选择所属项目】的本周完成事项、项目风险和下周计划，生成项目周报。'},
    {name:'行业动态简报',condition:'每个工作日【上午 9:00】',content:'关注【人工智能】领域，从【请填写资讯来源】读取资讯，按政策、技术、产品与投融资整理要点和影响，生成行业动态简报。'},
    {name:'交付延期预警',condition:'当【请选择所属项目】的里程碑距离交付不足【3 天】且关键任务尚未完成时',content:'读取【请选择所属项目】的里程碑和待办，整理延期风险、影响范围及优先处理建议，生成交付风险摘要。'},
    {name:'每周经营复盘',condition:'每周五【下午 5:00】',content:'汇总【请选择所属项目】的核心经营指标变化、异常原因和需要决策的事项，生成经营复盘报告。'}
  ];
  var categories=[
    {name:'工作推进',icon:'work',items:[['项目日报邮件推送','每天上午 9 点生成项目日报，通过 Outlook 邮件推送执行结果。'],['会议结束后整理行动项','每次会议结束后提取决定、负责人、截止时间和待确认事项。'],['每周项目周报','每周五汇总本周完成事项、项目风险和下周计划。'],['逾期任务提醒','发现任务超过截止时间仍未完成时，提醒负责人并汇总影响。'],['待办进度跟进','每个工作日检查待办状态变化，整理需要协作推进的事项。']]},
    {name:'信息监测',icon:'news',items:[['行业动态简报','每个工作日筛选人工智能行业的重要动态，按政策、技术、产品与投融资分类。'],['竞品变化提醒','发现竞品发布新功能、调整价格或公布重要合作时，整理变化和影响。'],['重要邮件速览','收到标记为重要的邮件时，提炼要点并提示需要回复的内容。'],['文件更新摘要','项目文件有更新时，概括修改内容并通知相关协作者。'],['客户反馈每日汇总','每天汇总新收到的客户意见，归纳高频主题和紧急问题。']]},
    {name:'风险预警',icon:'risk',items:[['项目风险预警','当项目出现延期、依赖阻塞或风险升级时，提醒我并说明影响。'],['重点客户风险监测','当重点客户活跃度下降、续约临近或出现负面反馈时，提醒客户负责人。'],['交付延期预警','当里程碑临近但关键任务仍未完成时，通知项目负责人。'],['异常指标提醒','当业务指标超出设定范围时，标记异常并整理近期变化。'],['续约节点提醒','客户续约日期临近时，提醒负责人准备续约沟通和材料。']]},
    {name:'决策辅助',icon:'decision',items:[['每周经营复盘','每周汇总核心指标变化、异常原因和需要决策的事项。'],['重要决策跟进','当决策事项超过三天没有进展时，提醒负责人并汇总待确认问题。'],['会议决策追踪','每次会议后整理待决策事项，并跟踪结论与责任人。'],['销售机会周报','每周整理销售机会阶段变化、重点客户和需要支持的线索。'],['版本发布复盘','每次版本发布后汇总反馈、线上问题和后续优化建议。']]}
  ];
  var examples=categories.reduce(function(a,c){return a.concat(c.items.map(function(i){return{category:c.name,icon:c.icon,name:i[0],description:i[1]};}));},[]);
  var state;try{state=JSON.parse(localStorage.getItem(KEY)||'null');}catch(e){}
  // A fresh demo starts empty. Older versions remain in their original storage keys.
  if(!state||!Array.isArray(state.tasks)||!Array.isArray(state.history))state={tasks:[],history:[],executionReportRevision:1};
  var creationJournal;try{creationJournal=JSON.parse(localStorage.getItem(KEY+':creations')||'null');}catch(e){}
  if(Array.isArray(creationJournal)){
    state.creationChats=state.creationChats||[];
    creationJournal.forEach(function(chat){if(!state.creationChats.some(function(current){return current.id===chat.id;}))state.creationChats.push(chat);});
  }
  state.history.forEach(normalizeExecutionName);
  restoreCreatedRules();
  // One creation conversation owns one rule; retain history from legacy duplicates.
  (function(){var seen=Object.create(null),changed=false;state.tasks=state.tasks.filter(function(t){
    if(!t.conversationTaskId)return true;var kept=seen[t.conversationTaskId];
    if(!kept){seen[t.conversationTaskId]=t;return true;}
    state.history.forEach(function(r){if(r.taskId===t.id){r.taskId=kept.id;r.projectId=kept.projectId||null;}});changed=true;return false;
  });if(changed)persist();})();
  if(state.executionReportRevision!==1){state.history.forEach(function(r){if(r.status==='success')ensureExecutionConversation(r);});state.executionReportRevision=1;persist();}
  state.history.forEach(function(r){if(r.creationDemo&&r.status==='running'){var remaining=8000-(Date.now()-r.at);if(remaining<=0)completeCreatedDemo(r.id);else setTimeout(function(){completeCreatedDemo(r.id);},remaining);}});
  state.history.forEach(function(r){if(r.status==='running'&&r.executionProgress)setTimeout(function(){animateExecution(r.id);},0);});
  // Persist project color assignments so filters, renames and reloads keep them stable.
  syncOwnerTones();try{localStorage.setItem(KEY,JSON.stringify(state));}catch(e){}
  function syncOwnerTones(){
    var colors=state.projectColors,changed=false;
    if(!colors||typeof colors!=='object'||Array.isArray(colors)){colors={};state.projectColors=colors;changed=true;}
    var counts={};ownerTones.forEach(function(tone){counts[tone]=0;});
    Object.keys(colors).forEach(function(id){if(ownerTones.indexOf(colors[id])>=0)counts[colors[id]]++;});
    state.tasks.forEach(function(t){
      if(!t.projectId)return;
      if(Object.prototype.hasOwnProperty.call(colors,t.projectId)&&ownerTones.indexOf(colors[t.projectId])>=0)return;
      var tone=ownerTones.reduce(function(best,next){return counts[next]<counts[best]?next:best;},ownerTones[0]);
      Object.defineProperty(colors,t.projectId,{value:tone,writable:true,enumerable:true,configurable:true});counts[tone]++;changed=true;
    });return changed;
  }
  function ownerTone(t){return t.projectId?(state.projectColors&&state.projectColors[t.projectId]||ownerTones[0]):'independent';}
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function icon(name){var figma={time:'calendar',more:'more',delete:'delete',success:'success',failure:'failure'};return '<img src="'+(figma[name]?'./assets/automation/'+figma[name]+'.svg':'./assets/icons/basic-'+name+'-16.svg')+'" width="16" height="16" alt="">';}
  function projects(){return window.leBuddyProjects?window.leBuddyProjects():[];}
  function projectFor(t){return projects().find(function(p){return p.id===t.projectId;});}
  function owner(t){var p=projectFor(t);return t.projectId?(p?p.name:'项目已移除'):'独立任务';}
  function lifecycle(t){return t.needsConfig?{label:'待配置',status:'awaiting',cls:'attention'}:t.last==='running'?{label:'执行中',status:'doing',cls:'running'}:!t.enabled?{label:'已暂停',status:'paused',cls:'paused'}:t.last==='failure'?{label:'执行异常',status:'failed',cls:'attention'}:{label:'已开启',status:'enabled',cls:'running'};}
  function filteredTasks(){return state.tasks.filter(function(t){return scope==='independent'?!t.projectId:scope==='project'?!!t.projectId&&(!projectFilter||t.projectId===projectFilter):true;});}
  function refreshViews(){
    if(projectFilter&&!state.tasks.some(function(t){return t.projectId===projectFilter;}))projectFilter='';
    if(window.leBuddyRefreshTaskLists)window.leBuddyRefreshTaskLists();
    if(window.ProjectDetail&&window.ProjectDetail.refresh)window.ProjectDetail.refresh();
    refreshWaitingTask();render();
  }
  function persist(){
    syncOwnerTones();
    state.revision=(Number(state.revision)||0)+1;
    try{localStorage.setItem(KEY,JSON.stringify(state));localStorage.setItem(KEY+':creations',JSON.stringify(state.creationChats||[]));}catch(e){toast('浏览器未允许本地保存，本次修改仅在当前页面保留');}
    if(window.ScheduledTasks)refreshViews();
  }
  function updateTask(id,update){
    var current=state.tasks.find(function(t){return t.id===id;});
    if(!current){toast('此自动任务已删除，列表已更新');refreshViews();return false;}
    update(current);return true;
  }
  function removeTask(id){
    var task=state.tasks.find(function(t){return t.id===id;});if(!task)return false;
    state.history.forEach(function(r){if(r.taskId!==id)return;if(r.projectId===undefined)r.projectId=task.projectId||null;if(!r.definition)r.definition=cloneEditorDraft(task);});
    var chats=projects().reduce(function(all,p){return all.concat(p.tasks||[],p.convTasks||[]);},window.leBuddyStandaloneTasks?window.leBuddyStandaloneTasks().slice():[]);
    var ctx=window.TaskView&&window.TaskView.queryContext&&window.TaskView.queryContext();if(ctx&&ctx.task.automaticTask)chats.push(ctx.task);
    chats.forEach(function(chat){if((task.conversationTaskId&&chat.id===task.conversationTaskId)||(chat.automaticTask&&chat.automaticTask.scheduleId===id)){
      chat.kind='automatic-task';chat.automaticTask=Object.assign({},chat.automaticTask,{scheduleId:id,completed:true,deleted:true});
    }});
    (state.creationChats||[]).forEach(function(chat){if(chat.automaticTask&&(chat.id===task.conversationTaskId||chat.automaticTask.scheduleId===id))chat.automaticTask.deleted=true;});state.tasks=state.tasks.filter(function(t){return t.id!==id;});if(!state.tasks.length)recommendationExpanded=true;return true;
  }
  function requestDeleteTask(t){confirm('删除自动任务？','将删除「'+t.name+'」。执行记录和创建对话会保留。',function(){return removeTask(t.id);},'确认删除');}
  function cancelAutomaticCreation(id){
    var created=state.tasks.find(function(task){return task.conversationTaskId===id;});
    if(created)return removeTask(created.id);
    var job=creationJobs[id];if(job){clearTimeout(job.timer);delete creationJobs[id];}
    var current=window.TaskView&&window.TaskView.queryContext&&window.TaskView.queryContext(),chats=projects().reduce(function(all,p){return all.concat(p.tasks||[],p.convTasks||[]);},window.leBuddyStandaloneTasks?window.leBuddyStandaloneTasks().slice():[]).concat(state.creationChats||[]);
    if(current&&current.task.id===id)chats.push(current.task);
    if(job&&job.ctx)chats.push(job.ctx.task);
    var found=false;chats.forEach(function(chat){if(chat.id!==id||!chat.automaticTask)return;found=true;var auto=chat.automaticTask;auto.deleted=true;auto.pendingQuestions=null;auto.creationPhase='cancelled';chat.status='cancelled';chat.meta='已取消创建';
      (chat.clarifications||[]).forEach(function(record){record.answered=true;record.open=false;});
      var thread=auto.conversationThread||(current&&current.task===chat?current.thread:null),message=thread&&thread.messages.find(function(m){return m.id==='automation-create-progress';});
      if(message){message.steps=[];message.blocks=[{h:'自动任务创建已取消'},{p:'此任务已从列表移除，创建对话保留。'}];}
    });
    if(current&&current.task.id===id&&window.TaskView.refresh)window.TaskView.refresh();return found;
  }
  function requestDeleteAutomatic(id){
    var task=state.tasks.find(function(t){return t.id===id||t.conversationTaskId===id;});if(task){requestDeleteTask(task);return;}
    var chat=creationChat(id);if(chat&&chat.automaticTask&&!chat.automaticTask.deleted){confirm('删除自动任务？','将取消「'+chat.name+'」的创建并从列表移除，创建对话会保留。',function(){return cancelAutomaticCreation(chat.id);},'确认删除');return;}
    toast('此自动任务已不存在，列表已更新');refreshViews();
  }
  function refreshRecordDeleteConfirmation(focusAction){
    if(!historyPanel)return;
    var viewport=historyPanel.querySelector('.st-automation-history__list')||historyPanel.querySelector('.st-history-panel__body'),scroll=viewport&&viewport.scrollTop;
    renderHistoryPanel();viewport=historyPanel.querySelector('.st-automation-history__list')||historyPanel.querySelector('.st-history-panel__body');if(viewport)viewport.scrollTop=scroll||0;
    var button=historyPanel.querySelector('[data-st="'+focusAction+'"]');if(button)button.focus({preventScroll:true});
  }
  function requestDeleteRecord(id){
    if(!state.history.some(function(r){return r.id===id;}))return;
    pendingRecordDeleteId=id;refreshRecordDeleteConfirmation('cancel-record-delete');
  }
  function cancelDeleteRecord(){pendingRecordDeleteId=null;refreshRecordDeleteConfirmation('delete-record');}
  function confirmDeleteRecord(id){
    if(pendingRecordDeleteId!==id)return;
    var record=state.history.find(function(r){return r.id===id;});pendingRecordDeleteId=null;if(!record){renderHistoryPanel();return;}
    var ctx=window.TaskView&&window.TaskView.queryContext&&window.TaskView.queryContext(),current=ctx&&ctx.task.automationRun&&ctx.task.automationRun.recordId===id,task=state.tasks.find(function(t){return t.id===record.taskId;});
    if(executionJobs[id]){clearTimeout(executionJobs[id].timer);delete executionJobs[id];}
    if(runningExecutions[record.taskId]&&runningExecutions[record.taskId].id===id)delete runningExecutions[record.taskId];
    state.history=state.history.filter(function(r){return r.id!==id;});var latest=executionRows(record.taskId)[0];
    if(task){task.last=latest?latest.status:'';if(task.lastReadExecutionId===id){task.lastReadExecutionId=null;task.lastReadExecutionStatus=null;}}
    if(panelRecordId===id)panelRecordId=latest?latest.id:null;
    persist();
    if(current){if(latest)openExecution(latest);else if(task)openWaitingTask(task);else if(window.leBuddyShowWorkbench)window.leBuddyShowWorkbench();}
    toast('执行记录已删除');
  }
  function recordDeleteConfirmation(r){return '<div class="st-record-delete-confirm" role="group" aria-label="删除「'+esc(r.name)+'」的执行记录"><span>确定删除？</span><div class="st-record-delete-actions"><button type="button" data-st="cancel-record-delete" data-id="'+esc(r.id)+'">取消</button><button type="button" class="is-danger" data-st="confirm-record-delete" data-id="'+esc(r.id)+'">删除</button></div></div>';}
  function toggleTask(t){
    if(t.enabled)confirm('暂停自动任务？','暂停「'+t.name+'」后将停止自动触发，已有执行记录会保留。',function(){return updateTask(t.id,function(current){current.enabled=false;});},'确认暂停');
    else if(t.needsConfig)configPrompt(t);
    else if(updateTask(t.id,function(current){current.enabled=true;}))persist();
  }
  function syncScopeTabs(){
    var tabs=document.getElementById('scheduledTopTabs');if(!tabs)return;
    tabs.hidden=!active;if(!active)return;
    tabs.innerHTML=[{id:'all',name:'全部任务'},{id:'independent',name:'独立任务'},{id:'project',name:'项目任务'}].map(function(f){
      var count=state.tasks.filter(function(t){return f.id==='all'||(f.id==='project'?!!t.projectId:!t.projectId);}).length;
      return '<button type="button" role="tab" data-st="scope" data-scope="'+f.id+'" aria-selected="'+(scope===f.id)+'" tabindex="'+(scope===f.id?'0':'-1')+'">'+f.name+'<span class="st-scope-count">'+count+'</span></button>';
    }).join('');
    if(!tabs._bound){tabs.addEventListener('click',click);tabs.addEventListener('keydown',function(e){
      var current=e.target.closest('[data-scope]');if(!current)return;
      var keys=['ArrowLeft','ArrowRight','Home','End'];if(keys.indexOf(e.key)<0)return;e.preventDefault();
      var ids=['all','independent','project'],index=ids.indexOf(scope);index=e.key==='Home'?0:e.key==='End'?2:(index+(e.key==='ArrowRight'?1:2))%3;
      var target=tabs.querySelector('[data-scope="'+ids[index]+'"]');if(target)target.click();
    });tabs._bound=true;}
  }
  function scopeToolbar(){
    if(scope!=='project')return '';
    var projectOptions=[{id:'',name:'全部项目'}].concat(projects().filter(function(p){return state.tasks.some(function(t){return t.projectId===p.id;});}));
    var selected=projectOptions.find(function(p){return p.id===projectFilter;})||projectOptions[0];
    return '<div class="st-list-toolbar">'+(scope==='project'?'<div class="st-project-filter task-filter-field qt-list-filter"><span>所属项目</span><details class="task-filter-menu"><summary aria-label="筛选所属项目" aria-haspopup="menu" title="'+esc(selected.name)+'"><span class="st-project-option-label">'+esc(selected.name)+'</span></summary><div class="task-filter-menu__list" role="menu" aria-label="所属项目">'+projectOptions.map(function(p){return '<button type="button" data-st="project-filter" data-project="'+esc(p.id)+'" role="menuitemradio" aria-checked="'+(p.id===projectFilter)+'" title="'+esc(p.name)+'"><span class="st-project-option-label">'+esc(p.name)+'</span></button>';}).join('')+'</div></details></div>':'')+'</div>';
  }
  function toast(msg){var old=document.querySelector('.st-toast');if(old)old.remove();var el=document.createElement('div');el.className='st-toast';el.setAttribute('role','status');el.textContent=msg;document.body.appendChild(el);setTimeout(function(){el.remove();},3000);}
  function dateText(n){var d=new Date(n);return d.getFullYear()+'/'+(d.getMonth()+1)+'/'+d.getDate()+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');}
  function triggerText(t){var x=t.trigger||{type:'time',frequency:t.frequency||'daily',time:t.time||'09:00'};if(x.type==='time')return ({daily:'每天',weekdays:'工作日',weekly:'每周'+['日','一','二','三','四','五','六'][x.weekday==null?1:x.weekday]}[x.frequency]||'每天')+(x.time||'09:00');var event=x.event||'条件满足时';return /^(当|每当|一旦|收到)/.test(event)?event:'当'+event;}
  function next(t){var x=t.trigger||{},now=new Date(),d=new Date(),a=(x.time||'09:00').split(':');d.setHours(+a[0],+a[1],0,0);if(d<=now)d.setDate(d.getDate()+1);if(x.frequency==='weekdays')while(d.getDay()===0||d.getDay()===6)d.setDate(d.getDate()+1);if(x.frequency==='weekly')while(d.getDay()!==(x.weekday==null?1:x.weekday))d.setDate(d.getDate()+1);var day=d.toDateString()===now.toDateString()?'今天':d.toDateString()===new Date(now.getFullYear(),now.getMonth(),now.getDate()+1).toDateString()?'明天':(d.getMonth()+1)+'/'+d.getDate();return day+(/^(今天|明天)$/.test(day)?'':' ')+(x.time||'09:00');}
  function executionStatus(t){var meta={running:{label:'执行中',status:'running',cls:'running'},success:{label:'上次执行成功',status:'success',cls:'done'},failure:{label:'上次执行失败',status:'failure',cls:'attention'}};return meta[t.last]||null;}
  function status(t){var execution=executionStatus(t);return execution&&execution.status!=='success'?'<span class="st-lifecycle" data-state="'+execution.status+'">'+execution.label+'</span>':'';}
  function nextAutomationId(){var id='auto-'+Date.now();while(state.tasks.some(function(t){return t.id===id;}))id='auto-'+Date.now()+'-'+(++automationSerial);return id;}
  function linkedAutomation(task){var auto=task.automaticTask||{};return state.tasks.find(function(t){return t.conversationTaskId===task.id;})||state.tasks.find(function(t){return t.id===auto.scheduleId&&(!t.conversationTaskId||t.conversationTaskId===task.id);});}
  function ownerRibbon(t){
    var tone=esc(ownerTone(t)),label=esc(owner(t)),curve='<svg class="st-owner-curve" width="36" height="20" viewBox="0 0 36 20" aria-hidden="true" focusable="false"><path class="st-owner-curve__fill" d="M0 0H36V.5C18 .5 18 19.5 0 19.5Z"/><path class="st-owner-curve__line" d="M0 19.5C18 19.5 18 .5 36 .5"/></svg>',content='<span class="st-owner-name">'+label+'</span>'+curve;
    return '<div class="st-card-owner" data-owner-tone="'+tone+'">'+(t.projectId?'<button type="button" class="st-owner-badge" data-owner-tone="'+tone+'" data-st="project" data-id="'+esc(t.id)+'" title="查看项目：'+label+'">'+content+'</button>':'<span class="st-owner-badge" data-owner-tone="independent">'+content+'</span>')+'</div>';
  }
  function card(t,compact){
    compact=compact===true;
    var condition=triggerText(t),x=t.trigger||{type:'time'},nextLabel=t.needsConfig?'下次执行：待配置':!t.enabled?'下次执行：已暂停':x.type==='time'?'下次执行：'+next(t):'下次执行：待触发',available=!compact||state.tasks.some(function(task){return task.id===t.id;});
    var attributes=compact?' role="group" aria-label="自动任务摘要：'+esc(t.name)+'"':' data-st="executions" data-id="'+esc(t.id)+'" role="link" tabindex="0" aria-label="查看'+esc(t.name)+'的执行对话"';
    var title=compact?'<span class="st-card-title" title="'+esc(t.name)+'">'+esc(t.name)+'</span>':'<button type="button" class="st-card-title" title="'+esc(t.name)+'" data-st="executions" data-id="'+esc(t.id)+'">'+esc(t.name)+'</button>';
    var actions=available?'<button type="button" class="st-icon" data-st="menu" data-id="'+esc(t.id)+'" aria-label="更多操作" aria-haspopup="menu" aria-expanded="false">'+icon('more')+'</button><button type="button" class="st-switch" role="switch" aria-checked="'+t.enabled+'" aria-label="'+esc((t.enabled?'关闭':'开启')+t.name)+'" data-st="toggle" data-id="'+esc(t.id)+'"><span class="st-switch-track"></span></button>':'';
    return '<article class="st-card'+(t.enabled?'':' is-off')+(!compact&&highlightTaskId===t.id?' is-just-created':'')+(!compact&&historyOpen&&panelMode==='executions'&&panelTaskId===t.id?' is-selected':'')+'" data-schedule-id="'+esc(t.id)+'"'+attributes+'><div class="st-card-main">'+ownerRibbon(t)+'<div class="st-card-top"><div class="st-card-title-wrap">'+title+status(t)+'</div>'+actions+'</div><p class="st-card-description" title="'+esc(t.description)+'">'+esc(t.description)+'</p></div><footer class="st-card-foot">'+icon('time')+'<span class="st-trigger-condition" title="'+esc(condition)+'" aria-label="执行条件：'+esc(condition)+'">'+esc(condition)+'</span><span class="st-next" title="'+esc(nextLabel)+'">'+esc(nextLabel)+'</span></footer></article>';
  }
  function empty(text){return '<div class="st-empty"><img src="./assets/scheduled/empty.svg" width="80" height="80" alt=""><p>'+text+'</p></div>';}
  function hasRunningExecution(taskId){return !!runningExecutions[taskId]||state.history.some(function(r){return r.taskId===taskId&&r.status==='running'&&!r.conversationDemo;});}
  function retryButton(record){
    if(!record||record.status!=='failure'||!state.tasks.some(function(t){return t.id===record.taskId;}))return '';
    var running=hasRunningExecution(record.taskId);
    return '<button type="button" class="st-retry" data-st="retry" data-id="'+esc(record.taskId)+'" data-record-id="'+esc(record.id)+'" aria-label="重试'+esc(record.name)+'" title="'+(running?'此自动任务正在执行':'重新执行，保留此失败记录')+'"'+(running?' disabled':'')+'>'+icon('refresh')+'重试</button>';
  }
  function retryExecution(recordId){
    var failed=state.history.find(function(r){return r.id===recordId;});if(!failed||failed.status!=='failure')return;
    var task=state.tasks.find(function(t){return t.id===failed.taskId;});if(!task){toast('此自动任务已删除，无法重试');return;}
    var execution=run(task,failed);if(execution)openExecution(execution);
  }
  function history(){var rows=state.history.filter(function(r){var t=state.tasks.find(function(t){return t.id===r.taskId;}),pid=r.projectId===undefined?(t&&t.projectId)||null:r.projectId;if(panelTaskId)return r.taskId===panelTaskId;if(panelProjectId)return pid===panelProjectId;return scope==='independent'?!pid:scope==='project'?!!pid&&(!projectFilter||pid===projectFilter):true;}).slice().sort(function(a,b){return ascending?a.at-b.at:b.at-a.at;});if(!rows.length)return empty('暂无执行记录');return '<table class="st-history"><thead><tr><th scope="col">任务名称</th><th scope="col" aria-sort="'+(ascending?'ascending':'descending')+'"><button type="button" class="st-sort" data-st="sort" aria-label="按执行时间'+(ascending?'降序':'升序')+'排列">执行时间<span class="st-sort-icon"><img src="./assets/automation/sort.svg" width="7.5" height="11" alt=""></span></button></th><th scope="col">执行状态</th></tr></thead><tbody>'+rows.map(function(r){var selected=panelMode==='run-info'&&panelRecordId===r.id,confirming=pendingRecordDeleteId===r.id;return '<tr'+(confirming?'':' data-st="record"')+' data-id="'+esc(r.id)+'" class="'+(selected?'is-selected ':'')+(confirming?'is-delete-confirming':'')+'"'+(selected?' aria-current="true"':'')+(confirming?'':' tabindex="0" role="link" aria-label="查看'+esc(r.name)+'的执行对话"')+'><td><div class="st-history-task"><button type="button" class="st-history-name" title="'+esc(r.title||r.name)+'" data-st="record" data-id="'+esc(r.id)+'">'+esc(r.title||r.name)+'</button>'+retryButton(r)+'</div></td><td><time>'+esc(dateText(r.at))+'</time></td><td>'+executionStateHtml(r)+'<button type="button" class="st-icon st-remove" data-st="delete-record" data-id="'+esc(r.id)+'" aria-label="删除此执行记录" aria-expanded="'+confirming+'">'+icon('delete')+'</button>'+(confirming?recordDeleteConfirmation(r):'')+'</td></tr>';}).join('')+'</tbody></table>'; }
  function normalizeTemplateBrackets(text){return String(text||'').replace(/[\[［]([^\[\]［］\r\n]+)[\]］]/g,'【$1】').replace(/【(竞品名称|邮箱|项目文件夹|客户范围|项目|业务指标|阈值|产品名称|决策事项)】/g,'【请填写$1】');}
  function templatePrompt(name,summary,category){var preset=templatePresets.find(function(p){return p.name===name;});return templatePromptContent(name,summary,category)+'\n'+(preset&&preset.notificationPrompt||'结果通知：仅在任务内查看');}
  function templatePromptContent(name,summary,category){var preset=templatePresets.find(function(p){return p.name===name;});if(preset)return '请创建一个自动任务，名称为「'+preset.name+'」。\n触发条件：'+preset.condition+'。\n执行内容：'+preset.content+'\n输出要求：输出清晰的结果报告，列出要点和可执行建议。\n所属项目：【请选择所属项目】';var conditions={'项目进展晨报':'每天【上午 9:00】','会议结束后整理行动项':'当【项目例会】结束并产生会议记录时','每周项目周报':'每周五【下午 5:00】','逾期任务提醒':'当任务超过截止时间【1 天】且仍未完成时','待办进度跟进':'每个工作日【上午 9:00】','行业动态简报':'每个工作日【上午 9:00】','竞品变化提醒':'当【竞品名称】发布新功能、调整价格或公布重要合作时','重要邮件速览':'当【邮箱】收到标记为重要的邮件时','文件更新摘要':'当【项目文件夹】中的文件出现新版本时','客户反馈每日汇总':'每天【下午 6:00】','项目风险预警':'当【项目】出现延期、依赖阻塞或风险等级上升时','重点客户风险监测':'当【客户范围】近 7 天活跃度低于【30%】时','交付延期预警':'当里程碑距离交付不足【3 天】且关键任务尚未完成时','异常指标提醒':'当【业务指标】超过【阈值】时','续约节点提醒':'当【客户范围】距离续约日期不足【30 天】时','每周经营复盘':'每周五【下午 5:00】','重要决策跟进':'当【决策事项】连续超过【3 天】没有进展时','会议决策追踪':'当【项目会议】结束并产生会议记录时','销售机会周报':'每周五【下午 5:00】','版本发布复盘':'当【产品名称】发布新版本后'};return normalizeTemplateBrackets('请创建一个自动任务，名称为「'+name+'」。\n触发条件：'+(conditions[name]||'【具体时间或事件条件】')+'。\n执行内容：'+summary+'\n执行步骤：触发后读取相关项目、消息或数据；识别新增信息，按主题归纳重点、变化和影响；单独标记异常、阻塞、负责人和需要人工判断的事项。\n输出要求：给出结论、依据和可执行的下一步建议，并附原始信息来源；同一事件只处理一次，没有新增变化时不重复通知。\n所属项目：【请选择所属项目】\n任务分类：'+category+'。');}
  function categoryIcon(category){var icons={work:'./assets/automation/category-work.svg',news:'./assets/automation/category-news.svg',risk:'./assets/icons/navigation-bell-16.svg',decision:'./assets/automation/category-decision.svg'};return '<img src="'+icons[category.icon]+'" width="16" height="16" alt="">';}
  function recommendation(){return '<section class="st-recommend"><div class="st-recommend-welcome"><h2>自动任务推荐模板</h2><p>选择常用场景，或在下方对话框描述你想自动完成的事情</p></div><div class="st-recommend-content"><nav class="st-recommend-categories" aria-label="自动任务推荐分类">'+categories.map(function(c){return '<button type="button" class="st-recommend-chip'+(selectedRecommendation===c.name?' is-active':'')+'" data-st="recommend-category" data-category="'+esc(c.name)+'" aria-pressed="'+(selectedRecommendation===c.name)+'">'+categoryIcon(c)+'<span>'+esc(c.name)+'</span></button>';}).join('')+'</nav><div class="st-recommend-panels">'+categories.map(function(c){var selected=selectedRecommendation===c.name;return '<div class="st-recommend-list'+(selected?' is-active':'')+'" data-st-recommend-panel="'+esc(c.name)+'" aria-label="'+esc(c.name)+'推荐任务" aria-hidden="'+(!selected)+'"'+(selected?'':' inert')+'>'+c.items.map(function(i){return '<button class="st-recommend-row" data-st="example" data-prompt="'+esc(templatePrompt(i[0],i[1],c.name))+'"><b>'+esc(i[0])+'</b><span class="st-recommend-divider"></span><span class="st-recommend-description">'+esc(i[1])+'</span><span class="st-recommend-arrow" aria-hidden="true"><img src="./assets/automation/recommend-arrow.svg" width="12.7711" height="11.0995" alt=""></span></button>';}).join('')+'</div>';}).join('')+'</div></div></section>';}
  function syncCardGridWidth(){
    if(!active||tab!=='list'||!root||!root.style||!root.style.setProperty)return;
    var grid=root.querySelector('.st-grid');if(!grid)return;
    if(!(historyPanel&&cardWidth&&cardViewportWidth===window.innerWidth)){
      var available=Math.min(1300,grid.getBoundingClientRect().width+(historyPanel?historyPanel.getBoundingClientRect().width:0));
      if(!available)return;
      var columns=available>850?4:available>540?2:1;
      cardWidth=(available-(columns-1)*16)/columns;cardViewportWidth=window.innerWidth;
    }
    root.style.setProperty('--st-card-width',cardWidth+'px');
  }
  function ensureRecommendationDock(){
    if(recommendationDock){if(!dockObserver&&window.ResizeObserver){dockObserver=new ResizeObserver(syncComposerSpace);dockObserver.observe(recommendationDock.parentNode);}return;}
    var inner=document.querySelector('.composer-dock__inner');if(!inner)return;
    recommendationDock=document.createElement('div');recommendationDock.id='stRecommendationDock';recommendationDock.hidden=true;recommendationDock.setAttribute('aria-label','新建自动任务推荐模板');
    recommendationDock.addEventListener('click',click);inner.insertBefore(recommendationDock,inner.firstChild);
    if(window.ResizeObserver){dockObserver=new ResizeObserver(syncComposerSpace);dockObserver.observe(inner);}
  }
  function syncComposerSpace(){
    if(!active||!root)return;var dock=document.querySelector('.composer-dock');if(dock)root.style.setProperty('--st-composer-space',(Math.ceil(dock.getBoundingClientRect().height)+8)+'px');
  }
  function syncRecommendationVisibility(){
    if(!recommendationDock||!active)return;
    var grid=root.querySelector('.st-grid'),rows=[];
    if(grid)Array.prototype.forEach.call(grid.children,function(card){if(rows.indexOf(card.offsetTop)<0)rows.push(card.offsetTop);});
    var inner=document.querySelector('.composer-dock__inner'),focused=inner&&inner.contains(document.activeElement);
    recommendationDock.hidden=rows.length>2&&!focused;
    if(recommendationDock.hidden){recommendationExpanded=false;syncRecommendationExpansion();}
    syncComposerSpace();
  }
  function syncRecommendationExpansion(){
    if(!recommendationDock)return;
    recommendationDock.classList.toggle('is-expanded',recommendationExpanded);
    var panels=recommendationDock.querySelector('.st-recommend-panels');if(panels){panels.id='stTemplateOptions';panels.hidden=!recommendationExpanded;}
    recommendationDock.querySelectorAll('.st-recommend-chip').forEach(function(chip){var expanded=recommendationExpanded&&chip.dataset.category===selectedRecommendation;chip.classList.toggle('is-active',expanded);chip.setAttribute('aria-pressed',String(expanded));chip.setAttribute('aria-expanded',String(expanded));chip.setAttribute('aria-controls','stTemplateOptions');});
  }
  function renderRecommendations(keepOpen){
    ensureRecommendationDock();if(!recommendationDock)return;
    recommendationDock.innerHTML=recommendation();syncRecommendationExpansion();if(!keepOpen)syncRecommendationVisibility();syncComposerSpace();
  }
  function render(){if(!root||!active){if(historyPanel)renderHistoryPanel();return;}if(menu)closeMenu();if(observer)observer.disconnect();
    root.innerHTML='<div class="st-content">'+scopeToolbar()+(filteredTasks().length?'<div class="st-grid">'+filteredTasks().map(card).join('')+'</div>':empty(state.tasks.length?'当前筛选下没有自动任务':'还没有自动任务，选择下方模板或直接描述你希望自动执行的事情'))+'</div>';
    syncScopeTabs();syncCardGridWidth();renderRecommendations();
    if(window.ResizeObserver){observer=new ResizeObserver(function(){syncCardGridWidth();syncRecommendationVisibility();});observer.observe(root);}
    var histButton=document.getElementById('btnScheduledCreate');if(histButton){histButton.hidden=false;histButton.setAttribute('aria-expanded',String(historyOpen));histButton.title=historyOpen?'收起执行历史':'执行历史';histButton.setAttribute('aria-label',histButton.title);}
    if(historyOpen)renderHistoryPanel();else closeHistoryPanel();syncRecommendationVisibility();
  }
  function renderHistoryPanel(){if(!historyOpen)return;if(!historyPanel){historyPanel=document.createElement('aside');historyPanel.id='stHistoryPanel';historyPanel.className='st-history-panel';historyPanel.setAttribute('role','complementary');historyPanel.setAttribute('aria-labelledby','st-history-panel-title');historyPanel.innerHTML='<header><h2 id="st-history-panel-title">执行历史</h2><div class="st-history-panel__actions"><button type="button" class="st-icon" data-st="close-history" aria-label="关闭执行历史">'+icon('close')+'</button></div></header><div class="st-history-panel__body"></div>';historyPanel.addEventListener('click',click);document.querySelector('.app').appendChild(historyPanel);document.querySelector('.app').classList.add('st-history-panel-open');}
    var t=state.tasks.find(function(t){return t.id===panelTaskId;});if(panelMode==='detail'&&!t){historyOpen=false;closeHistoryPanel();return;}historyPanel.querySelector('header [data-st=close-history]').setAttribute('aria-label',panelMode==='detail'||panelMode==='run-info'?'关闭自动任务信息':'关闭执行历史');historyPanel.classList.toggle('is-automatic-info',panelMode==='run-info');historyPanel.querySelector('header h2').textContent=panelMode==='run-info'?'自动任务信息':panelMode==='detail'?t.name:panelMode==='executions'?(t?t.name:'自动任务')+' · 执行对话':panelProjectId?'项目执行历史':'执行历史';historyPanel.querySelector('.st-history-panel__body').innerHTML=panelMode==='run-info'?automaticInfoHtml():panelMode==='detail'?detailBody(t):history();syncExecutionInfoButton();
  }
  function closeHistoryPanel(){pendingRecordDeleteId=null;if(historyPanel){historyPanel.remove();historyPanel=null;}document.querySelector('.app').classList.remove('st-history-panel-open');syncExecutionInfoButton();}
  function closeMenu(){if(menu){menu.remove();menu=null;}}
  function closeDialog(){if(!dialog)return;var d=dialog;dialog=null;d.close();d.remove();if(lastFocus&&lastFocus.isConnected)lastFocus.focus();}
  function modal(title,body){if(menu)closeMenu();if(dialog)closeDialog();lastFocus=document.activeElement;dialog=document.createElement('dialog');dialog.className='st-dialog';dialog.setAttribute('aria-labelledby','st-dialog-title');dialog.innerHTML='<div class="st-dialog-head"><h2 id="st-dialog-title">'+esc(title)+'</h2><button type="button" class="st-icon" data-st-close aria-label="关闭">'+icon('close')+'</button></div>'+body;document.body.appendChild(dialog);dialog.addEventListener('click',function(e){if(e.target.closest('[data-st-close]'))closeDialog();});dialog.addEventListener('cancel',function(e){e.preventDefault();closeDialog();});dialog.showModal();return dialog;}
  function saveTask(draft,editing){
    if(editing){if(!updateTask(editing.id,function(current){Object.assign(current,draft);})){closeDialog();return;}}
    else state.tasks.unshift(draft);
    closeDialog();if(active){tab='list';scope='all';projectFilter='';if(!editing)highlightCreatedTask(draft.id);}persist();
    if(window.leBuddySyncFixedHeader)window.leBuddySyncFixedHeader();
    toast(editing?'自动任务已更新':'自动任务已创建');
  }
  function closeActionQuestion(){if(actionDock){actionDock.remove();actionDock=null;}actionView=null;}
  function actionQuestion(title,message,options){
    closeActionQuestion();var composer=document.querySelector('.composer'),parent=composer&&composer.parentNode;if(!parent)return;
    actionView=active?'scheduled':window.TaskView&&window.TaskView.queryContext&&window.TaskView.queryContext()?'task':panelView;actionDock=document.createElement('section');
    actionDock.className='scenario-approval-dock query-queue clarification-dock st-action-clarification';
    actionDock.setAttribute('role','group');actionDock.setAttribute('aria-labelledby','st-action-title');actionDock.setAttribute('aria-describedby','st-action-message');
    actionDock.innerHTML='<div class="clarification-dock__head"><strong id="st-action-title">'+esc(title)+'</strong><span>等待确认</span></div><div class="clarification-dock__content"><div class="clarify-form"><p id="st-action-message">'+esc(message)+'</p><div class="clarify-actions">'+options.map(function(o,i){return '<button type="button" class="'+(i===0?'clarify-back':'clarify-primary')+'" data-auto-choice="'+i+'">'+esc(o.label)+'</button>';}).join('')+'</div></div></div>';
    parent.insertBefore(actionDock,composer);
    actionDock.addEventListener('click',function(e){var button=e.target.closest('[data-auto-choice]');if(!button||!actionDock||!actionDock.contains(button))return;
      var option=options[Number(button.dataset.autoChoice)];if(!option)return;closeActionQuestion();if(option.action)option.action();
    });
    actionDock.addEventListener('keydown',function(e){if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeActionQuestion();}});
    var first=actionDock.querySelector('button');if(first)first.focus({preventScroll:true});
  }
  function configPrompt(t){actionQuestion('配置自动任务连接',t.needsConfig||'此触发条件需要连接数据源',[{label:'稍后配置'},{label:'一键配置',action:function(){
    if(!updateTask(t.id,function(current){current.needsConfig='';current.enabled=true;}))return;
    persist();toast('连接配置完成，自动任务已开启');
  }}]);}
  function cloneEditorDraft(task){return Object.assign({},task,{trigger:Object.assign({},task.trigger||{type:'time',frequency:'daily',time:'09:00'}),notifications:notificationApi.copy(task.notifications)});}
  function editorPrompt(task){return '请创建一个自动任务，名称为「'+task.name+'」。\n触发条件：'+triggerText(task)+'。\n执行内容：'+task.description+notificationApi.prompt(task.notifications);}
  function editor(task){
    if(!task||!state.tasks.some(function(t){return t.id===task.id;}))return;
    if(!window.leBuddyOpenAutomaticEditor){toast('对话页面暂不可用');return;}
    closeMenu();closeDialog();var chat=window.leBuddyOpenAutomaticEditor(task,editorPrompt(task),cloneEditorDraft(task),creationChat(task.id));if(chat)persist();
  }
  function refreshEditor(ctx){if(!window.TaskView)return;var current=window.TaskView.queryContext?window.TaskView.queryContext():ctx;if(current&&current.key===ctx.key){window.TaskView.refresh();var title=document.getElementById('topbarTitle');if(title)title.textContent=ctx.task.title||ctx.task.name;}}
  function editorReply(ctx,text){ctx.thread.messages.push({role:'ai',blocks:[{p:text}],time:'刚刚'});refreshEditor(ctx);}
  function editorValidation(draft){
    if(!String(draft.name||'').trim()||!String(draft.description||'').trim())return '请填写任务名称和自动执行内容。';
    if(draft.trigger.type==='time'&&!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(draft.trigger.time||''))return '请选择有效的执行时间。';
    if(draft.trigger.type==='time'&&['daily','weekdays','weekly'].indexOf(draft.trigger.frequency)<0)return '请选择有效的执行频率。';
    if(draft.trigger.type==='time'&&draft.trigger.frequency==='weekly'&&!(Number.isInteger(draft.trigger.weekday)&&draft.trigger.weekday>=0&&draft.trigger.weekday<=6))return '请选择每周执行日。';
    if(draft.trigger.type==='event'&&!String(draft.trigger.event||'').trim())return '请填写具体事件触发条件。';
    return notificationApi.validation(draft.notifications);
  }
  function commitEditorDraft(ctx,out){
    var current=linkedAutomation(ctx.task),auto=ctx.task.automaticTask;
    if(!current||auto.deleted){auto.editorError='此自动任务已删除，无法保存。';refreshEditor(ctx);return false;}
    out.id=current.id;out.projectId=current.projectId||null;out.conversationTaskId=ctx.task.id;out.last=current.last||'';
    Object.assign(current,out);ctx.task.name=current.name;if(ctx.task.title)ctx.task.title=current.name;
    ctx.task.status=current.needsConfig?'awaiting':'done';ctx.task.meta=current.needsConfig?'待配置':'已创建自动任务';
    auto.scheduleId=current.id;auto.completed=true;auto.started=true;auto.sourcePrompt=editorPrompt(current);auto.draft=current;
    auto.editDraft=cloneEditorDraft(current);auto.editorStatus='已保存';auto.editorError='';auto.editorPending=null;
    closeActionQuestion();persist();editorReply(ctx,'已保存「'+current.name+'」的修改，自动任务列表和项目任务已同步更新。');return true;
  }
  function saveEditorDraft(ctx,draft){
    var auto=ctx.task.automaticTask,current=linkedAutomation(ctx.task),out=cloneEditorDraft(draft),error=editorValidation(out);
    auto.editorError=error;if(error){refreshEditor(ctx);return false;}
    if(!current||auto.deleted){auto.editorError='此自动任务已删除，无法保存。';refreshEditor(ctx);return false;}
    out.name=out.name.trim();out.description=out.description.trim();
    if(out.trigger.type==='event')out.trigger.event=out.trigger.event.trim();
    var probe=cloneEditorDraft(out);if(probe.trigger.type==='event'&&!/^(当|每当|一旦|收到)/.test(probe.trigger.event))probe.trigger.event='当'+probe.trigger.event+'时';
    var required=parseAutomaticPrompt(editorPrompt(probe)).draft.connectionType;
    var known=current.connectionType||parseAutomaticPrompt(editorPrompt(current)).draft.connectionType;
    out.connectionType=required;out.needsConfig=required&&!(known===required&&!current.needsConfig)?required:'';
    var notifyNeeds=out.notifications.enabled&&!notificationApi.connected(out.notifications);
    if(out.needsConfig||notifyNeeds){
      auto.editorPending=out;auto.editorStatus='等待配置';
      actionQuestion('配置自动任务连接','新配置需要'+[out.needsConfig,notifyNeeds?'配置'+notificationApi.label(out.notifications)+'通知连接（本地模拟）':''].filter(Boolean).join('，')+'。请选择保存方式。',[
        {label:'稍后配置并保存',action:function(){if(auto.editorPending!==out)return;if(out.needsConfig)out.enabled=false;commitEditorDraft(ctx,out);}},
        {label:'一键配置并保存',action:function(){if(auto.editorPending!==out)return;out.needsConfig='';if(notifyNeeds)notificationApi.connect(out.notifications);if(current.needsConfig)out.enabled=true;commitEditorDraft(ctx,out);}}
      ]);return false;
    }
    return commitEditorDraft(ctx,out);
  }
  function editorCard(ctx){
    var auto=ctx.task.automaticTask,draft=auto.editDraft,t=draft.trigger,weekly=t.type==='time'&&t.frequency==='weekly';
    var options=[['daily','每天'],['weekdays','每个工作日'],['weekly','每周']];
    return '<section class="automation-editor" data-auto-editor><header class="automation-editor__head"><div><h3>自动任务配置</h3><p>直接修改配置，或在下方对话中描述你的调整</p></div><span class="automation-editor__status" aria-live="polite">'+esc(auto.editorStatus||'编辑中')+'</span></header><form novalidate><div class="automation-editor__scope">所属范围：'+esc(owner(draft))+'</div><label>任务名称<input name="name" value="'+esc(draft.name)+'" maxlength="60" required></label><label>自动执行内容<textarea name="description" rows="4" maxlength="4000" required>'+esc(draft.description)+'</textarea></label><fieldset><legend>触发条件</legend><div class="automation-editor__types"><label><input type="radio" name="triggerType" value="time"'+(t.type==='time'?' checked':'')+'><span>按时间</span></label><label><input type="radio" name="triggerType" value="event"'+(t.type==='event'?' checked':'')+'><span>按事件</span></label></div><div data-auto-time'+(t.type==='time'?'':' hidden')+'><div class="automation-editor__row"><label>执行频率<select name="frequency">'+options.map(function(o){return '<option value="'+o[0]+'"'+(t.frequency===o[0]?' selected':'')+'>'+o[1]+'</option>';}).join('')+'</select></label><label>执行时间<input name="time" type="time" value="'+esc(t.time||'09:00')+'"></label></div><label data-auto-weekday'+(weekly?'':' hidden')+'>每周执行日<select name="weekday">'+['周日','周一','周二','周三','周四','周五','周六'].map(function(day,i){return '<option value="'+i+'"'+((t.weekday==null?1:t.weekday)===i?' selected':'')+'>'+day+'</option>';}).join('')+'</select></label></div><div data-auto-event'+(t.type==='event'?'':' hidden')+'><label>发生什么事件时执行<input name="event" value="'+esc(t.event||'')+'" placeholder="例如：项目会议结束时"></label><label>关键词或对象（可选）<input name="keyword" value="'+esc(t.keyword||'')+'"></label></div></fieldset>'+notificationApi.editor(draft.notifications)+'<label class="automation-editor__enabled"><span>自动触发</span><input type="checkbox" role="switch" name="enabled"'+(draft.enabled?' checked':'')+'></label><p class="automation-editor__error" role="alert"'+(auto.editorError?'':' hidden')+'>'+esc(auto.editorError||'')+'</p><div class="automation-editor__actions"><button type="button" data-auto-editor-action="reset">还原</button><button type="submit" class="is-primary">保存修改</button></div></form></section>';
  }
  function mountEditor(container,ctx){
    var auto=ctx.task.automaticTask,current=linkedAutomation(ctx.task);if(!container||!auto||!auto.editMode||!current||auto.deleted)return;
    if(!auto.editDraft)auto.editDraft=cloneEditorDraft(current);
    var previous=container.querySelector('.automation-editor-message');if(previous)previous.remove();
    var host=document.createElement('div');host.className='automation-editor-message';host.innerHTML='<div class="tv-agent-identity"><img src="./assets/avatars/conversation-avatar-ca01.png" width="20" height="20" alt=""><strong>自动任务助手</strong></div>'+editorCard(ctx);container.appendChild(host);
    var form=host.querySelector('form');
    function sync(){
      var fields=form.elements,type=fields.triggerType.value,draft=cloneEditorDraft(auto.editDraft);
      draft.name=fields.name.value;draft.description=fields.description.value;draft.enabled=fields.enabled.checked;
      draft.trigger=type==='time'?{type:'time',frequency:fields.frequency.value,time:fields.time.value,weekday:Number(fields.weekday.value)}:{type:'event',event:fields.event.value,keyword:fields.keyword.value};
      draft.notifications=notificationApi.readEditor(form,auto.editDraft.notifications);notificationApi.syncEditor(host,draft.notifications);
      auto.editDraft=draft;auto.editorStatus='待保存';auto.editorError='';auto.editorPending=null;closeActionQuestion();
      host.querySelector('[data-auto-time]').hidden=type!=='time';host.querySelector('[data-auto-event]').hidden=type!=='event';host.querySelector('[data-auto-weekday]').hidden=type!=='time'||draft.trigger.frequency!=='weekly';
      host.querySelector('.automation-editor__status').textContent='待保存';host.querySelector('.automation-editor__error').hidden=true;
    }
    form.addEventListener('input',sync);form.addEventListener('change',sync);
    form.addEventListener('submit',function(e){e.preventDefault();sync();saveEditorDraft(ctx,auto.editDraft);});
    host.querySelector('[data-auto-editor-action="reset"]').addEventListener('click',function(){auto.editDraft=cloneEditorDraft(linkedAutomation(ctx.task)||current);auto.editorStatus='编辑中';auto.editorError='';auto.editorPending=null;closeActionQuestion();refreshEditor(ctx);});
  }
  function editorClarify(ctx,text){
    var auto=ctx.task.automaticTask,question={id:'editor-change',editor:true,label:'请说明要修改的触发条件、任务名称或执行内容',options:[]};
    auto.pendingQuestions=[question];
    if(window.LeBuddyClarification)window.LeBuddyClarification.request(ctx,text,function(merged){
      if(!auto.pendingQuestions||auto.pendingQuestions[0]!==question)return;
      var answer=((merged.split('需求澄清：')[1]||'').split(question.label+'：')[1]||'').trim();if(!answer)return;
      auto.pendingQuestions=null;handleEditorFollowup(ctx,answer,false);
    },false);
  }
  function handleEditorFollowup(ctx,text,append){
    var auto=ctx.task.automaticTask,current=linkedAutomation(ctx.task),draft=cloneEditorDraft(auto.editDraft||current),s=String(text||'').trim(),changed=false;
    function userMessage(){if(append!==false)ctx.thread.messages.push({role:'user',text:s,time:'刚刚'});}
    if(auto.editorPending&&/^(?:请)?(?:一键配置|完成配置)(?:并保存)?[。！]?$/ .test(s)){userMessage();var configured=auto.editorPending;configured.needsConfig='';if(configured.notifications.enabled)notificationApi.connect(configured.notifications);if(current.needsConfig)configured.enabled=true;return commitEditorDraft(ctx,configured);}
    if(auto.editorPending&&/稍后配置|暂不配置/.test(s)){userMessage();var later=auto.editorPending;if(later.needsConfig)later.enabled=false;return commitEditorDraft(ctx,later);}
    if(/^(?:请)?(?:保存|保存修改|确认修改|应用修改|确认保存)[。！]?$/ .test(s)){userMessage();saveEditorDraft(ctx,draft);return true;}
    var notificationChange=notificationApi.parse(s,draft.notifications);if(notificationChange.changed){draft.notifications=notificationChange.config;changed=true;}
    var name=(s.match(/(?:重命名为|改名为|(?:名称|名字|标题)(?:改为|改成|设置为|[：:]))\s*[「“\"]?([^\n」”\"，。；,;]+)/)||[])[1];
    if(name){draft.name=name.replace(/[。！]$/,'').trim();changed=true;}
    var content=(s.match(/(?:执行内容|任务内容|内容)(?:改为|改成|设置为|[：:])\s*([\s\S]+)/)||[])[1];
    if(content){draft.description=content.replace(/[。！]$/,'').trim();changed=true;}
    var keyword=(s.match(/(?:关键词|关键字)(?:改为|改成|设置为|[：:])\s*([^\n。]+)/)||[])[1];
    if(keyword){draft.trigger.keyword=keyword.trim();changed=true;}
    var explicit=(s.match(/(?:触发条件|执行条件|执行时间|时间)(?:改成|改为|改到|调整为|调整到|修改为|设置为|[：:])\s*([^，,；;\n]+)/)||[])[1];
    var candidate=explicit||s.replace(/^(?:请)?(?:把)?(?:触发条件|执行条件|执行时间|时间)?(?:改成|改为|调整为|调整到|修改为|设置为)?[：:]?\s*/,'');
    candidate=normalizeClockText(candidate);
    if(explicit||(!content&&!name&&!notificationChange.changed)){
      var event=(candidate.match(/(?:当|每当|一旦|收到)[\s\S]*?(?:时|后)/)||[])[0];
      if(event){draft.trigger={type:'event',event:event,keyword:draft.trigger.keyword||''};changed=true;}
      else if(/每天|每日|工作日|每周|周[一二三四五六日天]|\d{1,2}[:：点]|[一二两三四五六七八九十]+点/.test(candidate)){
        var hasFrequency=/每天|每日|工作日|每周|周[一二三四五六日天]/.test(candidate),hasClock=/\d{1,2}[:：点]|[一二两三四五六七八九十]+点/.test(candidate);
        var prefix=hasFrequency?'':draft.trigger.type==='time'?triggerText(Object.assign({},draft,{trigger:Object.assign({},draft.trigger,{time:''})})).replace(/09:00$/,''):'每天';
        var result=parseAutomaticPrompt('触发条件：'+prefix+' '+candidate+(hasClock?'':' '+(draft.trigger.time||'09:00')));
        if(result.question){editorClarify(ctx,'请补充有效的修改要求：'+s);return true;}
        draft.trigger=result.draft.trigger;changed=true;
      }
    }
    if(/暂停|关闭自动|停止自动/.test(s)){draft.enabled=false;changed=true;}
    if(/恢复|开启|启用/.test(s)){draft.enabled=true;changed=true;}
    if(!changed){editorClarify(ctx,s);return true;}
    userMessage();auto.editDraft=draft;auto.editorStatus='待保存';auto.editorError='';auto.editorPending=null;closeActionQuestion();ctx.task.status=current.needsConfig?'awaiting':'done';ctx.task.meta=current.needsConfig?'待配置':'已创建自动任务';editorReply(ctx,'已更新下方配置卡片，请查看后点击“保存修改”，也可以继续告诉我需要调整的内容。');return true;
  }
  function isAutomaticPrompt(text){return /自动任务|定时任务|自动执行|定期执行|每个工作日|工作日|每天|每日|每周|(?:会议结束|文件更新|版本发布).{0,30}(?:时|后|自动)|(?:当|每当|一旦|收到).{1,80}(?:时|后|则|就|自动|提醒|通知|整理|汇总|生成)/.test(String(text||''));}
  function normalizeClockText(text){
    var values={'零':0,'〇':0,'一':1,'二':2,'两':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9};
    return String(text||'').replace(/[０-９]/g,function(c){return String(c.charCodeAt(0)-0xff10);})
      .replace(/([0-9零〇一二两三四五六七八九十])\s+(?=[:：点时分半])/g,'$1').replace(/([:：点时])\s+(?=[0-9零〇一二两三四五六七八九十半])/g,'$1')
      .replace(/([零〇一二两三四五六七八九十]{1,3})(?=点|时|分)/g,function(_,n){var parts=n.split('十'),value=parts.length>1?(parts[0]?values[parts[0]]:1)*10+(parts[1]?values[parts[1]]:0):values[n];return value===undefined?n:String(value);});
  }
  function applyClockAnswer(auto,question,answer){
    if(!question||question.id!=='time')return false;
    var source=auto.sourcePrompt||'',line=(source.match(/触发条件[：:]([^\n]+)/)||[])[1]||source,period=(line.match(/每(?:个)?工作日|工作日|每天|每日|每(?:个)?周[一二三四五六日天]?|周[一二三四五六日天]/)||[])[0]||'',condition=period+' '+normalizeClockText(answer);
    auto.sourcePrompt=/触发条件[：:]/.test(source)?source.replace(/(触发条件[：:])[^\n]+/,'$1'+condition):source+'\n触发条件：'+condition;return true;
  }
  function resolveTemplateTimes(text){
    return String(text||'').replace(/【([^】]*)】|\[([^\]]*)\]|［([^］]*)］/g,function(token,cn,en,wide){
      var value=normalizeClockText((cn===undefined?(en===undefined?wide:en):cn).trim());
      return /^(?:(?:凌晨|早上|上午|中午|下午|晚上)\s*)?(?:\d{1,2}|[零〇一二两三四五六七八九十]{1,3})(?:[:：]\d{1,2}|[点时](?:半|(?:\d{1,2}|[零〇一二两三四五六七八九十]{1,3})分?)?)$/.test(value)?value:token;
    });
  }
  function resolveTemplateFields(text){
    return String(text||'').replace(/【([^】]*)】|\[([^\]]*)\]|［([^］]*)］/g,function(token,cn,en,wide){
      var value=(cn===undefined?(en===undefined?wide:en):cn).trim();
      return !value||/^[_＿.。…—-]+$/.test(value)||/^(?:请(?:填写|输入|补充|选择|设置)|待填|待补充|待选择|待设置|需要填写|需要补充|需填写|需补充|填写|输入|补充|选择|未填写|未设置|待定|具体时间或事件条件)/.test(value)?token:value;
    });
  }
  function parseAutomaticPrompt(text){
    var s=resolveTemplateFields(resolveTemplateTimes(text)).trim(),triggerLine=(s.match(/触发条件[：:]([^\n]+)/)||[])[1]||'',condition=(triggerLine||s).replace(/[。；]$/,''),contentLine=(s.match(/执行内容[：:]([^\n]+)/)||[])[1]||'',name=(s.match(/名称为[「"“]([^」"”]+)[」"”]/)||[])[1]||'自动任务',placeholder=s.match(/【([^】]*)】|\[([^\]]*)\]|［([^］]*)］/),question=null;
    var clockText=normalizeClockText(condition);
    var time=clockText.match(/(凌晨|早上|上午|中午|下午|晚上)?\s*(\d{1,2})(?:[:：](\d{1,2})|[点时](?:(半)|(\d{1,2})分?)?)/),h=time?Number(time[2]):9,m=time?Number(time[3]||time[5]||(time[4]?30:0)):0;
    if(time&&/下午|晚上/.test(time[1]||'')&&h<12)h+=12;if(time&&/中午/.test(time[1]||'')&&h<11)h+=12;if(time&&/凌晨|上午|早上/.test(time[1]||'')&&h===12)h=0;
    var hasEvent=/(?:当|每当|一旦|收到).*(?:时|后|结束|完成|变化|新增|更新|超过|低于|发布|邮件|消息)|(?:会议结束|文件更新|版本发布).*(?:时|后|自动)/.test(condition),hasFrequency=/每天|每日|工作日|每周|每个周|周[一二三四五六日天]/.test(condition),type=hasEvent?'event':'time',frequency=/工作日/.test(condition)?'weekdays':/每周|每个周|周[一二三四五六日天]/.test(condition)?'weekly':'daily',week=(condition.match(/(?:每周|每个周|周)([一二三四五六日天])/ )||[])[1],weekday=week?{'日':0,'天':0,'一':1,'二':2,'三':3,'四':4,'五':5,'六':6}[week]:1;
    if(placeholder){var hint=(placeholder[1]||placeholder[2]||placeholder[3]||'').trim()||(type==='time'&&!time?'执行时间':'具体触发条件或适用范围');question={id:'field',placeholder:placeholder[0],label:'请补充：'+hint,options:/上午|下午|晚上|时间/.test(hint)?['上午 9:00','下午 2:00','晚上 6:00']:[]};}
    else if(!hasFrequency&&!hasEvent)question={id:'condition',label:'请补充具体触发条件（时间频率，或发生什么事件时）',options:['每天上午 9 点','每个工作日早上 9 点','每周一早上 9 点','当项目会议结束时']};
    else if(type==='time'&&!time)question={id:'time',label:'请补充具体执行时间',options:['上午 9 点','下午 2 点','晚上 6 点']};
    else if(type==='time'&&(h>23||m>59))question={id:'time',label:'这个时间超出有效范围，请确认具体执行时间',options:['上午 9 点','下午 2 点','晚上 6 点']};
    var connectionText=(condition+' '+contentLine).replace(/(?:执行结果|结果通知|通知方式|通知渠道)[：:]?[\s\S]*$/,'').replace(/(?:通过|使用|用)\s*(?:Outlook|Teams|飞书|钉钉|Slack)[\s\S]*$/i,'');projects().forEach(function(project){if(project.name)connectionText=connectionText.split(project.name).join('');});
    var missing=/数据来源[：:]内置(?:演示|示例)数据/.test(s)?'':/客户|CRM|销售线索/.test(connectionText)?'连接客户或销售数据':/邮件|邮箱/.test(connectionText)?'连接邮箱数据':/业务指标|异常指标/.test(connectionText)?'连接业务指标数据':/文件|文档/.test(connectionText)?'连接文件数据':/会议/.test(connectionText)&&type==='event'?'连接会议数据':/竞品|行业动态|网页/.test(connectionText)?'配置公开信息监测来源':'';
    var notification=notificationApi.parse(s);
    return{draft:{id:'auto-'+Date.now(),name:name,description:contentLine||s,notifications:notification.config,trigger:type==='event'?{type:'event',event:condition,keyword:''}:{type:'time',frequency:frequency,weekday:weekday,time:String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')},enabled:!missing,needsConfig:missing,connectionType:missing,last:''},question:question};
  }
  function duplicateText(value){return resolveTemplateFields(String(value||'')).toLowerCase().replace(/[\s，。；：！？、,.!?:;「」“”"'【】\[\]（）()]/g,'');}
  function duplicateTrigger(task){
    var trigger=task.trigger||{};
    return trigger.type==='time'?JSON.stringify(['time',trigger.frequency,trigger.frequency==='weekly'?Number(trigger.weekday):null,trigger.time]):JSON.stringify(['event',duplicateText(trigger.event).replace(/^每当/,'当'),duplicateText(trigger.keyword)]);
  }
  function creationDescription(auto,draft){
    var lines=(auto.sourcePrompt||'').split('\n').filter(function(line){return /^(执行内容|执行步骤|输出要求|适用范围)[：:]/.test(line);}).map(function(line){return line.replace(/^[^：:]+[：:]\s*/,'').trim();}).filter(Boolean);
    return lines.length?lines.join('\n'):draft.description;
  }
  function duplicateKey(task){return JSON.stringify([task.projectId||null,duplicateTrigger(task),duplicateText(task.description),notificationApi.key(task.notifications)]);}
  function similarExecutionContent(a,b){
    // Preserve source addresses and thresholds while normalizing the surrounding wording.
    function specifics(text){return (resolveTemplateFields(String(text||'')).toLowerCase().match(/https?:\/\/[^\s，。；【】]+|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|\d+(?:\.\d+)?%?/g)||[]).sort().join('|');}
    if(specifics(a)!==specifics(b))return false;
    a=duplicateText(a);b=duplicateText(b);if(!a||!b)return false;if(a===b)return true;
    if(Math.min(a.length,b.length)<12)return false;
    var counts=Object.create(null),matches=0;
    for(var i=0;i<a.length-1;i++){var pair=a.slice(i,i+2);counts[pair]=(counts[pair]||0)+1;}
    for(var j=0;j<b.length-1;j++){var next=b.slice(j,j+2);if(counts[next]){matches++;counts[next]--;}}
    return 2*matches/(a.length+b.length-2)>=0.9;
  }
  function duplicateCandidates(draft){return state.tasks.filter(function(task){return (task.projectId||null)===(draft.projectId||null)&&duplicateTrigger(task)===duplicateTrigger(draft)&&similarExecutionContent(task.description,draft.description);});}
  function duplicateApprovalKey(draft,candidates){return JSON.stringify([duplicateKey(draft),candidates.map(function(task){return [task.id,duplicateKey(task)];}).sort(function(a,b){return String(a[0]).localeCompare(String(b[0]));})]);}
  function checkDuplicateCreation(ctx,draft,message,initial){
    if(linkedAutomation(ctx.task))return false;
    var auto=ctx.task.automaticTask,candidates=duplicateCandidates(draft);if(!candidates.length)return false;
    var key=duplicateApprovalKey(draft,candidates);if(auto.duplicateApproval===key)return false;
    var duplicate=candidates[0],question={id:'duplicate',duplicateId:duplicate.id,approvalKey:key,label:'发现'+candidates.length+'个疑似重复的自动任务：'+candidates.map(function(task){return '「'+task.name+'」';}).join('、')+'。所属范围：'+owner(duplicate)+'；触发条件：'+triggerText(duplicate)+'；执行内容：'+String(duplicate.description||'').replace(/\s+/g,' ').slice(0,120)+'；结果通知：'+notificationApi.summary(duplicate.notifications)+'。请选择处理方式',options:['查看已有任务','编辑已有任务','仍然创建']};
    message=message||ctx.thread.messages.find(function(m){return m.id==='automation-create-progress';});
    if(!message){message={id:'automation-create-progress',role:'ai',blocks:[],steps:[],time:'刚刚'};ctx.thread.messages.push(message);}
    message.blocks=[{h:'发现疑似重复任务'},{p:'已有任务与当前任务的所属范围、触发条件和执行内容相同或高度相似，确认前不会创建新任务。'}];
    message.steps=[{text:'检查已有自动任务',state:'done'},{text:'等待确认重复任务的处理方式',state:'pending'}];
    auto.creationPhase='waiting';clarifyAutomatic(ctx,question,auto.sourcePrompt,initial);updateCreationProgress(ctx,message);return true;
  }
  function answerDuplicateCreation(ctx,question,answer){
    if(!question||question.id!=='duplicate')return false;
    var auto=ctx.task.automaticTask;auto.pendingQuestions=null;
    if(/^(?:仍然|继续|确认|另外)创建|新建一份/.test(answer)){
      auto.duplicateApproval=question.approvalKey;processAutomatic(ctx,auto.sourcePrompt,false);return true;
    }
    if(!/查看|编辑|使用已有|取消|不创建/.test(answer)){
      clarifyAutomatic(ctx,question,auto.sourcePrompt,false);saveCreationConversation(ctx);return true;
    }
    var existing=state.tasks.find(function(task){return task.id===question.duplicateId;});
    if(!existing){processAutomatic(ctx,auto.sourcePrompt,false);return true;}
    auto.duplicateResolvedTo=existing.id;auto.creationPhase='cancelled';ctx.task.status='done';ctx.task.meta='已取消重复创建';
    ctx.thread.messages.push({role:'ai',blocks:[{p:'已保留原有自动任务「'+esc(existing.name)+'」，未重复创建。'}],steps:[],time:'刚刚'});
    var progress=ctx.thread.messages.find(function(m){return m.id==='automation-create-progress';});if(progress){progress.steps.forEach(function(step){step.state='done';});progress.blocks=[{h:'未重复创建'},{p:'使用已有自动任务「'+esc(existing.name)+'」。'}];}
    saveCreationConversation(ctx);if(/编辑/.test(answer))editor(existing);else openLatestExecution(existing.id);return true;
  }
  function applyAutomaticAnswer(auto,question,answer){if(notificationApi.answer(auto,question,answer)||applyClockAnswer(auto,question,answer))return;if(question&&question.id==='configuration'){auto.configDecision=/一键配置|完成配置|已配置/.test(answer)?'configured':'later';auto.configDecisionType=auto.draft&&auto.draft.connectionType||'';return;}var source=auto.sourcePrompt||'';if(question&&question.placeholder)source=source.split(question.placeholder).join(answer);else if(/【[^】]+】|\[[^\]]+\]/.test(source))source=source.replace(/【[^】]+】|\[[^\]]+\]/,answer);else{var line=(source.match(/触发条件[：:]([^\n]+)/)||[])[1]||source,period=(line.match(/每个工作日|工作日|每天|每日|每周[一二三四五六日天]?|周[一二三四五六日天]/)||[])[0]||'',condition=question&&question.id==='time'?period+' '+answer:answer;if(/触发条件[：:]/.test(source))source=source.replace(/(触发条件[：:])[^\n]+/,'$1'+condition);else source+='\n触发条件：'+condition;}auto.sourcePrompt=source;}

  function clarifyAutomatic(ctx,question,query,initial){if(!window.LeBuddyClarification)return false;ctx.task.automaticTask.pendingQuestions=[question];return window.LeBuddyClarification.request(ctx,query,function(merged){var pending=ctx.task.automaticTask.pendingQuestions;if(!pending||pending[0]!==question)return;var section=(merged.split('需求澄清：')[1]||''),prefix=question.label+'：',entry=section.split('\n').find(function(line){return line.indexOf(prefix)===0;}),answer=entry?entry.slice(prefix.length).trim():'';if(!answer)return;if(answerDuplicateCreation(ctx,question,answer))return;applyAutomaticAnswer(ctx.task.automaticTask,question,answer);ctx.task.automaticTask.pendingQuestions=null;processAutomatic(ctx,ctx.task.automaticTask.sourcePrompt,false);},initial);}
  function isProjectField(value){
    var hint=String(value||'').replace(/[【】\[\]［］]/g,'').trim();
    while(/^(?:请)?(?:补充|填写|输入|选择|指定)[：:]?\s*/.test(hint))hint=hint.replace(/^(?:请)?(?:补充|填写|输入|选择|指定)[：:]?\s*/,'');
    return /^(?:(?:所属|关联|目标|适用|已有|具体|相关|当前|所选)项目|项目(?:名称|名|信息|范围|归属|编号|ID)?)(?:[；;，,、。？?]|$)/i.test(hint)||/哪个项目|哪些项目|项目名称|项目信息|所属项目|项目、对象或数据来源/.test(hint);
  }
  function resolveProjectPrompt(text,projectId){
    var project=projectId==='__independent__'?{name:'独立任务'}:projects().find(function(p){return p.id===projectId;});if(!project)return String(text||'');
    var resolved=String(text||'').replace(/【([^】]*)】|\[([^\]]*)\]|［([^］]*)］/g,function(token,cn,en,wide){
      var hint=(cn||en||wide||'').trim();
      if(isProjectField(hint))return project.name;
      if(/^项目(?:例会|会议)$/.test(hint))return project.name+'的项目会议';
      return token;
    });
    resolved=resolved.replace(/((?:所属项目|关联项目|适用项目|项目名称|项目信息|项目范围|适用范围)[：:])\s*(?:【[^】]*】|\[[^\]]*\]|［[^］]*］|(?=\n|$))/g,'$1'+project.name);
    return resolved.replace(/适用范围[：:]当前所选项目；未选择项目时归为独立任务。?/g,'适用范围：'+project.name+'。');
  }
  function onComposerProjectChange(projectId){
    var ctx=window.TaskView&&window.TaskView.queryContext&&window.TaskView.queryContext();
    if(!projectId||!ctx||!ctx.task.automaticTask)return;
    var auto=ctx.task.automaticTask;if(auto.completed||auto.deleted||auto.editMode)return;
    if(ctx.task.projectId!==projectId&&window.leBuddyAssignAutomaticProject)window.leBuddyAssignAutomaticProject(ctx,projectId);
    auto.projectId=projectId;auto.sourcePrompt=resolveProjectPrompt(auto.sourcePrompt||ctx.task.prompt,projectId);
    var question=auto.pendingQuestions&&auto.pendingQuestions[0];
    if(question&&isProjectField(question.placeholder||question.label)){
      (ctx.task.clarifications||[]).forEach(function(record){if(!record.answered){record.questions.forEach(function(q){record.custom[q.id]=projects().find(function(p){return p.id===projectId;}).name;});record.answered=true;record.open=false;}});
      auto.pendingQuestions=null;processAutomatic(ctx,auto.sourcePrompt,false);
    }
    saveCreationConversation(ctx);var current=window.TaskView.queryContext();if(current&&current.key===ctx.key)window.TaskView.refresh();
  }
  function updateCreationProgress(ctx,message){
    saveCreationConversation(ctx);
    if(window.TaskView&&window.TaskView.syncExecutionReply)window.TaskView.syncExecutionReply(ctx,message);
  }
  function animateCreation(ctx,draft,question,initial){
    var auto=ctx.task.automaticTask,previous=creationJobs[ctx.task.id];
    if(previous)clearTimeout(previous.timer);
    var job={source:auto.sourcePrompt,timer:null,ctx:ctx};creationJobs[ctx.task.id]=job;
    var message=ctx.thread.messages.find(function(m){return m.id==='automation-create-progress';});
    if(!message){message=ctx.thread.messages.find(function(m){return m.role==='ai'&&m.steps&&!m.steps.every(function(step){return step.state==='done';});});if(message)message.id='automation-create-progress';}
    if(!message){message={id:'automation-create-progress',role:'ai',blocks:[],steps:[],open:true,time:'刚刚'};ctx.thread.messages.push(message);var current=window.TaskView&&window.TaskView.queryContext&&window.TaskView.queryContext();if(current&&current.key===ctx.key)window.TaskView.refresh();}
    var connection=draft.connectionType||'',email=(auto.sourcePrompt||'').match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i),needsSetup=draft.needsConfig&&!auto.configDecision;
    var steps=['识别自动任务内容','检查触发条件'];if(!question)steps.push('检查是否存在重复任务');
    if(!question&&connection&&auto.configDecision!=='later')steps.push((needsSetup?'检查':'连接')+connection.replace(/^连接|^配置/,'')+(email?'：'+email[0]:''));
    if(!question&&draft.notifications.enabled)steps.push(notificationApi.connected(draft.notifications)?'连接'+notificationApi.label(draft.notifications)+'并检查通知接收对象（模拟）':'保存待配置的结果通知');
    if(!question&&!needsSetup){if(connection&&auto.configDecision!=='later')steps.push('检查数据访问与触发权限');steps.push('保存自动任务并同步所属范围');}
    message.steps=steps.map(function(text,index){return{text:text,state:index===0?'running':'pending'};});
    message.blocks=[{p:question?'正在检查任务设置，缺少的信息会在对话框上方提示补充。':needsSetup?'正在检查所需的数据连接。':'正在按已确认的设置创建自动任务，数据连接过程为本地模拟。'}];
    ctx.task.status='doing';ctx.task.meta='创建中';auto.creationPhase='processing';updateCreationProgress(ctx,message);
    function advance(index){
      if(creationJobs[ctx.task.id]!==job||auto.deleted)return;
      if(index>0)message.steps[index-1].state='done';
      if(index<message.steps.length){message.steps[index].state='running';ctx.task.currentStep=message.steps[index].text;updateCreationProgress(ctx,message);job.timer=setTimeout(function(){advance(index+1);},index===2?850:600);return;}
      delete creationJobs[ctx.task.id];
      if(question||needsSetup){
        message.steps.push({text:question?'等待补充必要信息':'等待确认数据连接',state:'pending'});
        message.blocks=[{p:question?'已识别已有设置，请补充下方缺少的信息。':'触发条件可行，请确认数据连接配置后继续创建。'}];auto.creationPhase='waiting';
        clarifyAutomatic(ctx,question||{id:'configuration',label:'触发条件可行，需要'+draft.needsConfig+'。请选择配置方式',options:['一键配置并创建','稍后配置，先保存任务']},auto.sourcePrompt,initial);
        updateCreationProgress(ctx,message);return;
      }
      finishAutomatic(ctx,draft,message);
    }
    job.timer=setTimeout(function(){advance(1);},600);
  }
  function processAutomatic(ctx,text,initial){
    var auto=ctx.task.automaticTask,selected=window.leBuddyComposerProject&&window.leBuddyComposerProject(),current=window.TaskView&&window.TaskView.queryContext&&window.TaskView.queryContext();
    var projectId=selected&&current&&current.key===ctx.key?selected.id:auto.projectId||ctx.task.projectId||ctx.project&&ctx.project.id;
    if(projectId&&ctx.task.projectId!==projectId&&window.leBuddyAssignAutomaticProject)window.leBuddyAssignAutomaticProject(ctx,projectId);
    if(projectId){text=resolveProjectPrompt(text,projectId);auto.projectId=projectId;}else if(auto.explicitIndependent)text=resolveProjectPrompt(text,'__independent__');auto.sourcePrompt=text;
    var result=parseAutomaticPrompt(text),existing=linkedAutomation(ctx.task);
    if(projectId&&result.question&&isProjectField(result.question.placeholder||result.question.label)){
      var project=projects().find(function(p){return p.id===projectId;});
      if(project&&result.question.placeholder){text=text.split(result.question.placeholder).join(project.name);auto.sourcePrompt=text;result=parseAutomaticPrompt(text);}
    }
    if(result.draft.name==='自动任务'&&ctx.task.name)result.draft.name=ctx.task.name;
    var knownConnection=existing&&(existing.connectionType||parseAutomaticPrompt((existing.name||'')+' '+(existing.description||'')+' '+triggerText(existing)).draft.connectionType);
    if(result.draft.needsConfig&&knownConnection&&knownConnection!==result.draft.connectionType&&auto.configDecisionType!==result.draft.connectionType)auto.configDecision=null;
    if(result.draft.needsConfig&&existing&&!existing.needsConfig&&knownConnection===result.draft.connectionType)result.draft.needsConfig='';
    if(auto.configDecision==='configured'){result.draft.needsConfig='';result.draft.enabled=true;}
    result.draft.projectId=auto.projectId||(existing?existing.projectId||null:ctx.project&&ctx.project.id||null);result.draft.description=creationDescription(auto,result.draft);
    if(!result.question)result.question=notificationApi.question(result.draft.notifications,auto.notificationDeferredKey);
    auto.draft=result.draft;if(!result.question&&checkDuplicateCreation(ctx,result.draft,null,initial))return;animateCreation(ctx,result.draft,result.question,initial);
  }
  function finishAutomatic(ctx,draft,message){
    var task=ctx.task,auto=task.automaticTask,existing=linkedAutomation(task);if(auto.deleted)return;
    draft.description=creationDescription(auto,draft);draft.projectId=auto.projectId||(existing?existing.projectId||null:ctx.project&&ctx.project.id||null);
    if(checkDuplicateCreation(ctx,draft,message,false))return;
    draft.id=existing?existing.id:nextAutomationId();draft.last=existing?existing.last||'':draft.last||'';
    if(existing&&!existing.needsConfig&&!draft.needsConfig)draft.enabled=existing.enabled;
    auto.scheduleId=draft.id;draft.name=draft.name||task.name;draft.description=draft.description||task.prompt;draft.conversationTaskId=task.id;
    draft.projectId=auto.projectId||(existing?existing.projectId||null:ctx.project&&ctx.project.id||null);
    if(existing)Object.assign(existing,draft);else state.tasks.unshift(draft);
    task.kind='automatic-task';task.meta=draft.needsConfig?'待配置':'已创建自动任务';task.status='done';task.currentStep=draft.needsConfig?'自动任务已保存，等待数据源配置':'自动任务创建完成';
    auto.completed=true;auto.draft=draft;auto.creationPhase='completed';auto.pendingQuestions=null;task.name=draft.name;task.time='刚刚';
    (task.clarifications||[]).forEach(function(record){record.answered=true;record.open=false;});
    ctx.thread.messages.forEach(function(m){if(m.role==='ai'&&m.steps)m.steps.forEach(function(step){step.state='done';});});
    message=message||ctx.thread.messages.find(function(m){return m.id==='automation-create-progress';});
    if(message){message.steps.forEach(function(step){step.state='done';});message.time='刚刚';message.blocks=[{h:existing?'自动任务已更新':'自动任务创建完成'},{p:'触发条件：'+triggerText(draft)+'。'},{p:'所属范围：'+owner(draft)+'。'},{p:'结果通知：'+esc(notificationApi.summary(draft.notifications))+'。'},{p:draft.needsConfig?'任务已保存，完成数据源配置后即可自动运行。':'所有设置已完成，即将返回自动任务列表。'}];}
    if(!existing)simulateCreatedTask(draft);
    saveCreationConversation(ctx);
    var current=window.TaskView&&window.TaskView.queryContext&&window.TaskView.queryContext();if(current&&current.key===ctx.key&&window.TaskView.refresh)window.TaskView.refresh();
    setTimeout(function(){showCreatedResult(ctx,draft,!existing);},1000);
  }
  function restoreCreatedRules(){
    (state.creationChats||[]).forEach(function(chat){
      var auto=chat.automaticTask,draft=auto&&auto.draft;
      if(!auto||!auto.completed||auto.deleted||!draft||!draft.trigger||state.tasks.some(function(t){return t.id===auto.scheduleId||t.conversationTaskId===chat.id;}))return;
      state.tasks.push(Object.assign({},draft,{id:auto.scheduleId||draft.id,projectId:auto.projectId||chat.projectId||null,conversationTaskId:chat.id}));
    });
  }
  function showCreatedResult(ctx,draft,isNew){
    var saved=creationChat(ctx.task.id);if(ctx.task.automaticTask.deleted||(saved&&saved.automaticTask.deleted))return;
    var current=window.TaskView&&window.TaskView.queryContext&&window.TaskView.queryContext();if(!current||current.key!==ctx.key)return;
    restoreCreatedRules();
    var rule=state.tasks.find(function(t){return t.id===draft.id;});
    if(!rule){rule=cloneEditorDraft(draft);state.tasks.unshift(rule);}
    if(isNew&&!rule.needsConfig&&!state.history.some(function(r){return r.taskId===rule.id;})){rule.creationDemoSeeded=false;simulateCreatedTask(rule);}
    persist();
    var nav=document.getElementById('navScheduledTasks');if(nav)nav.click();
    // Refresh the list from the committed rule after the conversation has closed.
    if(window.ScheduledTasks){window.ScheduledTasks.showList(isNew?rule.id:null);if(isNew&&state.history.some(function(r){return r.taskId===rule.id;}))window.ScheduledTasks.openCollection(rule.id);}
  }
  function creationChat(id){return (state.creationChats||[]).find(function(chat){return chat.id===id||chat.automaticTask&&chat.automaticTask.scheduleId===id;});}
  function saveCreationConversation(ctx){
    if(!ctx||!ctx.task||!ctx.task.automaticTask)return;
    ctx.task.automaticTask.conversationThread=ctx.thread;
    var ancestors=[],snapshot=JSON.parse(JSON.stringify(ctx.task,function(key,value){
      if(key==='ctx'||key==='resume'||key==='queryTimer'||typeof value==='function')return undefined;
      if(value&&typeof value==='object'){
        while(ancestors.length&&ancestors[ancestors.length-1]!==this)ancestors.pop();
        if(ancestors.indexOf(value)>=0)return undefined;
        ancestors.push(value);
      }
      return value;
    }));
    state.creationChats=state.creationChats||[];var index=state.creationChats.findIndex(function(chat){return chat.id===snapshot.id;});
    if(index>=0)state.creationChats[index]=snapshot;else state.creationChats.push(snapshot);
    persist();
  }
  function openCreationConversation(id){
    var chat=creationChat(id);if(!chat||!window.leBuddyOpenTask)return false;
    var project=projects().find(function(p){return p.id===chat.projectId;});window.leBuddyOpenTask(project||{id:null,name:'独立任务'},chat);return true;
  }
  function startConversation(ctx){
    var task=ctx&&ctx.task;if(!task||!task.automaticTask)return;
    task.clarifications=(task.clarifications||[]).filter(function(record){return record&&Array.isArray(record.questions)&&record.questions.length&&record.questions.every(function(question){return question&&question.id;});});
    var auto=task.automaticTask,existing=linkedAutomation(task);
    if(creationJobs[task.id])return;
    if(auto.deleted||auto.duplicateResolvedTo)return;
    if(auto.started&&!auto.completed){(task.clarifications||[]).forEach(function(r){if(!r.answered){r.answered=true;r.open=false;}});auto.pendingQuestions=null;}
    if(existing&&!auto.completed){finishAutomatic(ctx,cloneEditorDraft(existing));return;}
    if(existing){if(existing.projectId&&window.leBuddyAssignAutomaticProject)window.leBuddyAssignAutomaticProject(ctx,existing.projectId);auto.scheduleId=existing.id;auto.projectId=existing.projectId||null;auto.started=true;auto.completed=true;auto.draft=existing;return;}
    if(auto.completed||auto.deleted)return;
    auto.started=true;auto.sourcePrompt=auto.sourcePrompt||task.prompt||'';
    var result=parseAutomaticPrompt(auto.sourcePrompt);processAutomatic(ctx,auto.sourcePrompt,true);saveCreationConversation(ctx);

  }
  function handleConversationFollowup(ctx,text){var task=ctx.task,auto=task.automaticTask,question=auto.pendingQuestions&&auto.pendingQuestions[0];if(auto.deleted||(auto.scheduleId&&!linkedAutomation(task))){if(window.TaskView.appendExecutionReply)window.TaskView.appendExecutionReply([{p:'此自动任务已删除。创建对话已保留，如需新的自动任务，请重新发起创建。'}],[]);return true;}if(auto.editMode&&(!question||question.editor)){(task.clarifications||[]).forEach(function(r){if(!r.answered){r.answered=true;r.open=false;}});auto.pendingQuestions=null;return handleEditorFollowup(ctx,text,true);}(task.clarifications||[]).forEach(function(record){if(!record.answered){record.answered=true;record.open=false;}});if(auto.duplicateResolvedTo){editor(state.tasks.find(function(t){return t.id===auto.duplicateResolvedTo;}));return true;}if(answerDuplicateCreation(ctx,question,text))return true;if(auto.completed){if(!/改|调整|换成|修改/.test(text)){if(window.TaskView.appendUser)window.TaskView.appendUser(text);return true;}auto.completed=false;question={id:'condition'};text=text.replace(/^(?:请)?(?:改成|改为|调整为|修改为|调整到|改到)/,'').trim();}applyAutomaticAnswer(auto,question,text);auto.pendingQuestions=null;processAutomatic(ctx,auto.sourcePrompt,false);return true;}
  function simulateCreatedTask(task){
    if(task.creationDemoSeeded||task.needsConfig||!task.enabled)return;
    task.creationDemoSeeded=true;task.demoLastOutcome=/重要邮件|客户活跃|重点客户|文件更新/.test(task.name)?'failure':'success';
    var now=Date.now(),details=[
      '已整理 3 项已完成事项：需求梳理、方案确认和实施排期。',
      '发现 1 项待跟进事项：补充验收标准，建议下一工作日优先处理。',
      '建议先确认负责人，再推进交付；以上内容来自内置演示数据。'
    ],samples=[
      {status:'running',offset:0,title:'正在执行',result:'本地模拟执行：已读取内置演示数据，正在整理结果并生成报告。'},
      {status:'success',offset:60000,title:'执行完成',result:'本地模拟回放：已整理 3 项完成事项与 1 项待跟进事项，生成结果报告。'},
      {status:'failure',offset:120000,title:'执行失败',result:'本地模拟回放：模拟读取超时，本次未生成完整结果；这不表示实际连接发生故障。'}
    ];
    samples.forEach(function(sample,i){
      var r={id:'created-demo-'+task.id+'-'+i,taskId:task.id,projectId:task.projectId||null,name:task.name,title:task.name,at:now-sample.offset,status:sample.status,result:sample.result,creationDemo:true,reportDetails:details.slice(),definition:cloneEditorDraft(task)};
      if(i)r.completedAt=r.at+1000;
      var chat=ensureExecutionConversation(r),summary=chat.automationRun.conversationThread.messages[1];
      chat.automationRun.demo=true;
      summary.blocks=[{h:sample.title},{p:'以下为创建后生成的本地模拟记录，历史时间仅用于演示倒序排列。'},{p:esc(sample.result)},{ul:details.map(esc)}];
      summary.steps=['读取内置演示数据','整理内容并检查结果','生成结果报告'].map(function(text,index){return{text:text,state:sample.status==='success'?'done':sample.status==='running'?(index===0?'done':index===1?'running':'pending'):(index===0?'failed':'pending')};});
      if(sample.status!=='running'){notificationApi.settle(r);var delivery=notificationApi.deliveryText(r);if(delivery)summary.blocks.push({h:'结果通知'},{p:esc(delivery)});}
      state.history.unshift(r);
    });
    task.last='running';persist();
    setTimeout(function(){completeCreatedDemo('created-demo-'+task.id+'-0');},8000);
  }
  function completeCreatedDemo(id){
    var record=state.history.find(function(r){return r.id===id;});if(!record||record.status!=='running')return;
    var current=state.tasks.find(function(t){return t.id===record.taskId;});if(!current)return;
    record.status=current.demoLastOutcome||'success';record.completedAt=Date.now();record.result=record.status==='failure'?'本地模拟执行失败：'+(/邮件/.test(current.name)?'邮箱读取超时':/客户/.test(current.name)?'客户数据暂时不可用':'文件版本校验未通过')+'。未生成本次报告，可点击立即运行重试。此错误仅用于演示。':'本地模拟执行完成，已整理关键信息、待跟进事项和下一步建议，并生成结果报告。';
    if(executionRows(current.id)[0]===record)current.last=record.status;syncExecutionConversation(record);persist();
  }
  function sidebarEntries(projectId){
    return state.tasks.filter(function(t){return (t.projectId||null)===(projectId||null);}).map(function(t){
      var latest=executionRows(t.id)[0],unread=!!(latest&&(latest.id!==t.lastReadExecutionId||latest.status!==t.lastReadExecutionStatus)),hasReport=latest&&latest.conversation&&latest.conversation.automationRun.conversationThread.outputs.length;
      return {id:t.id,automationTaskId:t.id,kind:'automatic-task-entry',name:t.name,projectId:t.projectId||null,status:latest?(latest.status==='running'?'doing':latest.status==='success'?'done':'failed'):'pending',meta:latest?(unread&&hasReport?'新报告':executionMeta(latest).label):t.needsConfig?'待配置':t.enabled?'待执行':'已暂停',unread:unread,createdAt:latest?latest.at:Number(t.createdAt)||0,time:latest?dateText(latest.at):'尚未执行',prompt:latest?latest.result||t.description:t.description,raw:t};
    }).concat((state.creationChats||[]).filter(function(chat){return chat.automaticTask&&!chat.automaticTask.completed&&!chat.automaticTask.deleted&&!chat.automaticTask.duplicateResolvedTo&&(chat.projectId||null)===(projectId||null)&&!state.tasks.some(function(t){return t.conversationTaskId===chat.id;});}).map(function(chat){return{id:chat.id,automationTaskId:chat.id,kind:'automatic-task-entry',name:chat.name,projectId:chat.projectId||null,status:chat.status||'doing',meta:chat.meta||'创建中',createdAt:chat.createdAt||Date.now(),prompt:chat.prompt,raw:chat};}));
  }
  function waitingExecutionChat(task){
    var condition=triggerText(task),notice=task.needsConfig?'任务已创建，尚未执行。请先完成'+task.needsConfig+'，配置完成并启用后，我会等待以下条件触发。':!task.enabled?'任务已创建，尚未执行，目前处于暂停状态。重新开启后，我会等待以下条件触发。':'任务已创建，尚未执行。',waiting=task.trigger.type==='time'?'下次执行时间：'+next(task)+'。到时我会按「'+condition+'」的设置自动执行。':'我正在等待「'+condition+'」。条件满足后，我会自动开始执行。';
    if(task.needsConfig||!task.enabled)waiting='触发条件：'+condition+'。';
    return {id:'automation-waiting-'+task.id,name:task.name,kind:'conversation',agent:'自动任务助手',projectId:task.projectId||null,createdAt:task.createdAt||Date.now(),time:'尚未执行',status:'pending',meta:task.needsConfig?'待配置':!task.enabled?'已暂停':'等待触发',prompt:task.description,
      automationRun:{waiting:true,taskId:task.id,projectId:task.projectId||null,conversationThread:{outputs:[],messages:[{id:'automation-waiting-message',role:'ai',blocks:[{p:esc(notice)},{p:esc(waiting)},{p:'执行内容：'+esc(task.description).replace(/\n/g,'<br>')},{p:'结果通知：'+esc(notificationApi.summary(task.notifications))+'。'},{p:'首次执行后，可以在右侧查看执行记录和具体结果。'}],steps:[],time:'尚未执行'}]}}};
  }
  function openWaitingTask(task){
    if(!window.leBuddyOpenTask){toast('任务详情暂不可用');return;}
    var project=projectFor(task),chat=waitingExecutionChat(task);historyOpen=false;closeHistoryPanel();
    window.leBuddyOpenTask(project||{id:task.projectId||null,name:task.projectId?'项目已移除':'独立任务'},chat);
  }
  function openWaitingInfo(taskId){
    var task=state.tasks.find(function(t){return t.id===taskId;}),ctx=window.TaskView&&window.TaskView.queryContext&&window.TaskView.queryContext();
    if(!task||!ctx||!ctx.task.automationRun||!ctx.task.automationRun.waiting||ctx.task.automationRun.taskId!==taskId)return;
    panelRecordId=null;panelTaskId=taskId;collectionTaskId=taskId;panelProjectId=null;panelMode='run-info';panelView='task';ascending=false;historyOpen=true;renderHistoryPanel();
  }
  function refreshWaitingTask(){
    var ctx=window.TaskView&&window.TaskView.queryContext&&window.TaskView.queryContext();if(!ctx||!ctx.task.automationRun||!ctx.task.automationRun.waiting)return;
    var task=state.tasks.find(function(t){return t.id===ctx.task.automationRun.taskId;});if(!task)return;
    var chat=waitingExecutionChat(task);ctx.task=chat;ctx.thread=chat.automationRun.conversationThread;if(window.TaskView.refresh)window.TaskView.refresh();
  }
  function openLatestExecution(id){var t=state.tasks.find(function(t){return t.id===id;});if(!t){openCreationConversation(id);return;}var latest=executionRows(id)[0];if(latest){panelView=t.projectId?'project':'scheduled';if(!t.projectId){scope='independent';projectFilter='';}t.lastReadExecutionId=latest.id;t.lastReadExecutionStatus=latest.status;openExecution(latest);}else openWaitingTask(t);}
  function automaticInfoHtml(){
    var rows=executionRows(panelTaskId),record=state.history.find(function(r){return r.id===panelRecordId;})||rows[0],task=state.tasks.find(function(t){return t.id===panelTaskId;}),definition=task||(record&&executionDefinition(record));
    if(!definition)return empty('此自动任务已删除');
    return '<div class="st-automation-info"><section class="st-automation-summary" aria-label="自动任务基本信息">'+card(definition,true)+(!task?'<p class="st-automation-deleted">自动任务已删除，执行记录仍保留。</p>':'')+'</section><section class="st-automation-history" aria-labelledby="st-run-history-title"><h3 id="st-run-history-title">执行历史</h3><div class="st-automation-history__list">'+history()+'</div></section></div>';
  }
  function syncExecutionInfoButton(){
    var button=document.getElementById('btnAutomationInfo');if(!button)return;
    var open=!!(historyOpen&&historyPanel&&panelView==='task'&&panelMode==='run-info');button.setAttribute('aria-expanded',String(open));button.title=open?'收起自动任务信息':'打开自动任务信息';button.setAttribute('aria-label',button.title);
    var glyph=button.querySelector('img');if(glyph)glyph.src='./assets/icons/basic-'+(open?'collapse':'expand')+'-16.svg';
  }
  function toggleExecutionInfo(){
    var ctx=window.TaskView&&window.TaskView.queryContext&&window.TaskView.queryContext(),run=ctx&&ctx.task.automationRun;if(!run)return;
    if(historyOpen&&historyPanel&&panelView==='task'&&panelMode==='run-info'){historyOpen=false;closeHistoryPanel();return;}
    if(run.waiting){if(window.TaskView.closeFilePanel)window.TaskView.closeFilePanel();openWaitingInfo(run.taskId);}else openExecutionInfo(run.recordId);
  }
  function openExecutionInfo(recordId){
    var record=state.history.find(function(r){return r.id===recordId;}),ctx=window.TaskView&&window.TaskView.queryContext&&window.TaskView.queryContext();if(!record||!ctx||!ctx.task.automationRun||ctx.task.automationRun.recordId!==recordId)return;
    if(window.TaskView.closeFilePanel)window.TaskView.closeFilePanel();
    panelRecordId=record.id;panelTaskId=record.taskId;collectionTaskId=record.taskId;panelProjectId=null;panelMode='run-info';panelView='task';ascending=false;historyOpen=true;renderHistoryPanel();
  }
  function executionRows(taskId){return state.history.filter(function(r){return r.taskId===taskId;}).slice().sort(function(a,b){return b.at-a.at||String(b.id).localeCompare(String(a.id));});}
  function executionMeta(r){return r.status==='running'?{label:'执行中',state:'running'}:r.status==='success'?{label:'执行成功',state:'success'}:{label:'执行失败',state:'failure'};}
  function executionStateHtml(r){var meta=executionMeta(r),glyph=meta.state==='running'?'<span class="st-execution-spinner" aria-hidden="true"></span>':icon(meta.state==='success'?'success':'failure');return '<span class="st-history-state is-'+meta.state+'" role="status">'+glyph+'<span>'+meta.label+'</span></span>';}
  function executionDefinition(r){var current=state.tasks.find(function(t){return t.id===r.taskId;});return r.definition||(r.definition=current?cloneEditorDraft(current):{id:r.taskId,name:r.name,description:r.result||'查看此次执行记录',projectId:r.projectId||null,trigger:{type:'event',event:'自动触发'}});}
  function ensureExecutionReport(r){
    var definition=executionDefinition(r),chat=r.conversation;if(!chat||r.status!=='success'||!/报告|资讯|简报|周报|日报|热点|汇总|总结|纪要|摘要|复盘|分析|行动项/.test((definition.name||'')+' '+(definition.description||'')))return;
    var thread=chat.automationRun.conversationThread,id='execution-report-'+r.id;
    if(thread.outputs.some(function(o){return o.id===id;}))return;
    var summary=thread.messages.find(function(m){return m.id==='automation-run-summary';}),details=r.reportDetails||(summary&&summary.blocks||[]).reduce(function(all,b){return all.concat(b.ul||[]);},[]);
    var title=(r.title||r.name)+'报告',lines=[{t:'h',v:title},{t:'p',v:'执行时间：'+dateText(r.at)},{t:'p',v:'所属范围：'+owner({projectId:r.projectId===undefined?definition.projectId:r.projectId})},{t:'p',v:'本报告为本地模拟执行生成的示例文档，内容仅用于演示。'},
      {t:'h4',v:'执行要求'},{t:'p',v:definition.description||chat.prompt},{t:'h4',v:'执行结果'},{t:'p',v:r.result||'此次任务已完成。'},{t:'h4',v:'整理内容'}];
    if(details.length)details.forEach(function(text){lines.push({t:'p',v:String(text).replace(/<[^>]*>/g,'')});});
    else lines.push({t:'p',v:r.result||definition.description||'详见执行对话中的结果说明。'});
    lines.push({t:'h4',v:'执行信息'},{t:'p',v:'触发条件：'+triggerText(definition)},{t:'p',v:'自动任务 ID：'+r.taskId},{t:'p',v:'执行记录 ID：'+r.id});
    var content=lines.map(function(line){return (line.t==='h'?'# ':line.t==='h4'?'## ':'')+line.v;}).join('\n\n');
    thread.outputs.push({id:id,name:title.replace(/[\\/:*?"<>|]/g,'-')+'.md',kind:'md',size:Math.max(1,Math.ceil(content.length*3/1024))+' KB',time:dateText(r.at),content:content,previewLines:lines,taskId:chat.id,projectId:chat.projectId,automationExecutionId:r.id});
  }
  function normalizeExecutionName(r){
    if(r.title)r.title=String(r.title).replace(/(?:\s*[·｜|—-]\s*(?:正在执行|执行中|执行完成|执行成功|执行失败|已完成|重试执行))+\s*$/,'')||r.name;
  }
  function ensureExecutionConversation(r){
    normalizeExecutionName(r);
    var definition=executionDefinition(r),projectId=r.projectId===undefined?definition.projectId||null:r.projectId;
    if(!r.conversation){
      var meta=executionMeta(r),description=definition.description||r.result||'执行自动任务';
      r.conversation={id:'automation-execution-'+r.id,name:r.name+' · '+dateText(r.at),kind:'conversation',agent:'自动任务助手',projectId:projectId,createdAt:r.at,prompt:description,time:dateText(r.at),status:r.status==='running'?'doing':r.status==='success'?'done':'failed',meta:meta.label,
        automationRun:{recordId:r.id,taskId:r.taskId,projectId:projectId,conversationThread:{outputs:[],messages:[
          {role:'user',text:'执行自动任务：'+r.name+'\n触发条件：'+triggerText(definition)+'\n执行内容：'+description,time:dateText(r.at)},
          {id:'automation-run-summary',role:'ai',blocks:[{h:meta.label},{p:esc(r.result||(r.status==='running'?'正在执行此次自动任务。':'此条历史记录未保存详细输出。')).replace(/\n/g,'<br>')}],steps:r.status==='running'?[{text:'接收触发事件并读取任务配置',state:'done'},{text:'执行任务并生成结果',state:'running'}]:[],time:dateText(r.at)}
        ]}}};
    }
    ensureExecutionReport(r);return r.conversation;
  }
  function syncExecutionConversation(r){
    var chat=ensureExecutionConversation(r),meta=executionMeta(r),summary=chat.automationRun.conversationThread.messages.find(function(m){return m.id==='automation-run-summary';});
    notificationApi.settle(r);
    chat.status=r.status==='running'?'doing':r.status==='success'?'done':'failed';chat.meta=meta.label;
    if(summary){summary.blocks=[{h:meta.label},{p:esc(r.result||'正在执行此次自动任务。').replace(/\n/g,'<br>')}].concat(notificationApi.deliveryText(r)?[{h:'结果通知'},{p:esc(notificationApi.deliveryText(r))}]:[]);if(r.status==='success')(summary.steps||[]).forEach(function(step){step.state='done';});else if(r.status==='failure'){var failed=false;(summary.steps||[]).forEach(function(step){if(!failed&&step.state!=='done'){step.state='failed';failed=true;}else if(failed)step.state='pending';});if(!failed)(summary.steps||(summary.steps=[])).push({text:'执行未完成，请查看失败原因',state:'failed'});}}
    var ctx=window.TaskView&&window.TaskView.queryContext&&window.TaskView.queryContext();if(ctx&&ctx.task.id===chat.id&&window.TaskView.refresh){ctx.task=chat;ctx.thread=chat.automationRun.conversationThread;var rule=state.tasks.find(function(t){return t.id===r.taskId;});if(rule&&rule.lastReadExecutionId===r.id)rule.lastReadExecutionStatus=r.status;window.TaskView.refresh();}
  }
  function openExecution(r){
    if(!window.leBuddyOpenTask){toast('执行对话暂不可用');return;}
    var chat=ensureExecutionConversation(r),project=projects().find(function(p){return p.id===chat.projectId;}),rule=state.tasks.find(function(t){return t.id===r.taskId;});
    if(rule&&executionRows(rule.id)[0]===r){rule.lastReadExecutionId=r.id;rule.lastReadExecutionStatus=r.status;}
    if(panelView!=='task'){chat.automationRun.returnView=panelView;chat.automationRun.returnScope=scope;chat.automationRun.returnProjectFilter=projectFilter;}
    persist();historyOpen=false;closeHistoryPanel();window.leBuddyOpenTask(project||{id:chat.projectId||null,name:chat.projectId?'项目已移除':'独立任务'},chat);
  }
  function saveExecutionConversation(ctx){
    if(!ctx||!ctx.task||!ctx.task.automationRun)return;
    var r=state.history.find(function(item){return item.id===ctx.task.automationRun.recordId;});if(!r)return;
    r.conversation=ctx.task;try{localStorage.setItem(KEY,JSON.stringify(state));}catch(e){}
  }
  function openCollection(id){
    var pendingTask=state.tasks.find(function(t){return t.id===id;});if(pendingTask&&!executionRows(id).length){openWaitingTask(pendingTask);return;}
    if(!state.tasks.some(function(t){return t.id===id;})&&!executionRows(id).length){toast('此自动任务暂无执行记录');return;}
    if(window.TaskView&&window.TaskView.closeFilePanel)window.TaskView.closeFilePanel();
    var ctx=window.TaskView&&window.TaskView.queryContext&&window.TaskView.queryContext();
    collectionTaskId=id;panelTaskId=id;panelProjectId=null;panelMode='executions';panelView=active?'scheduled':ctx?'task':'project';ascending=false;historyOpen=true;render();renderHistoryPanel();
    if(window.leBuddySyncFixedHeader)window.leBuddySyncFixedHeader();
  }
  function detailBody(t){var life=lifecycle(t);return '<section class="st-task-detail"><dl class="st-record-meta"><dt>所属范围</dt><dd>'+esc(owner(t))+'</dd><dt>触发条件</dt><dd>'+esc(triggerText(t))+'</dd><dt>当前状态</dt><dd>'+life.label+'</dd><dt>下次执行</dt><dd>'+(t.needsConfig?'待配置':!t.enabled?'已暂停':t.trigger.type==='time'?esc(next(t)):'待触发')+'</dd></dl><p class="st-task-description">'+esc(t.description)+'</p><div class="st-detail-actions"><button class="st-button" data-st="edit" data-id="'+esc(t.id)+'">编辑</button><button class="st-button" data-st="toggle" data-id="'+esc(t.id)+'">'+(t.enabled?'暂停':'开启')+'</button>'+(t.needsConfig?'<button class="st-button" data-st="configure" data-id="'+esc(t.id)+'">一键配置</button>':'<button class="st-button" data-st="run" data-id="'+esc(t.id)+'">立即运行</button>')+(t.conversationTaskId?'<button class="st-button" data-st="conversation" data-id="'+esc(t.id)+'">创建对话</button>':'')+'<button class="st-button st-danger" data-st="delete" data-id="'+esc(t.id)+'">删除</button></div><h3>执行历史</h3>'+history()+'</section>';}
  function detail(t){if(!executionRows(t.id).length){openWaitingTask(t);return;}panelView=active?'scheduled':'project';panelTaskId=t.id;panelProjectId=t.projectId||null;panelMode='detail';historyOpen=true;renderHistoryPanel();}
  function record(r){openExecution(r);}
  function executionProgressSteps(r){
    var definition=executionDefinition(r),connection=(definition.connectionType||'').replace(/^连接|^配置/,''),email=(definition.description||'').match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    if(!connection)connection=/邮件/.test(definition.name)?'邮箱':/文件/.test(definition.name)?'项目文件':/客户/.test(definition.name)?'客户数据源':'任务数据源';
    var steps=[r.retryOf?'读取任务配置并检查上次失败原因':'读取任务配置并检查触发条件',(r.retryOf?'重新连接':'连接')+connection+(email?'：'+email[0]:''),'读取数据并整理执行结果',/报告|资讯|简报|周报|汇总|纪要|摘要|复盘|分析/.test(definition.name+' '+definition.description)?'生成报告并保存执行结果':'检查并保存执行结果'];var notice=notificationApi.step(definition.notifications,'success');if(notice)steps.push(notice);return steps;
  }
  function animateExecution(id){
    if(executionJobs[id])return;
    var job={timer:null};executionJobs[id]=job;
    function advance(){
      var r=state.history.find(function(record){return record.id===id;}),current=r&&state.tasks.find(function(task){return task.id===r.taskId;});
      if(!r||!current||r.status!=='running'){delete executionJobs[id];if(r&&runningExecutions[r.taskId]&&runningExecutions[r.taskId].id===id)delete runningExecutions[r.taskId];else Object.keys(runningExecutions).forEach(function(taskId){if(runningExecutions[taskId].id===id)delete runningExecutions[taskId];});return;}
      runningExecutions[r.taskId]=r;
      var progress=r.executionProgress,steps=executionProgressSteps(r),durations=steps.map(function(step,i){return [900,1400,1400,1000][i]||1200;}),elapsed=Math.max(0,Date.now()-progress.startedAt),index=0,boundary=durations[0];
      while(index<steps.length&&elapsed>=boundary){index++;boundary+=durations[index]||0;}
      var summary=ensureExecutionConversation(r).automationRun.conversationThread.messages.find(function(m){return m.id==='automation-run-summary';});
      if(summary)summary.steps=steps.map(function(text,i){return {text:text,state:i<index?'done':i===index?'running':'pending'};});
      progress.step=index;
      if(index===steps.length){
        r.status='success';r.completedAt=Date.now();r.result='本地模拟执行完成。\n\n'+r.definition.description;
        delete runningExecutions[r.taskId];delete executionJobs[id];
      }else r.result='本地模拟执行：'+steps[index]+'。'+(r.retryOf?'原失败记录已保留。':'');
      if(executionRows(r.taskId)[0]===r)current.last=r.status;
      syncExecutionConversation(r);persist();
      if(r.status==='running')job.timer=setTimeout(advance,Math.max(1,boundary-elapsed));
      else toast('执行完成，可在执行对话中查看结果');
    }
    advance();
  }
  function run(t,retryOf){
    if(t.needsConfig){configPrompt(t);return;}
    if(hasRunningExecution(t.id)){toast('此自动任务正在执行');return;}
    var at=Date.now(),r={id:'run-'+at+'-'+(++automationSerial),taskId:t.id,projectId:t.projectId||null,name:t.name,title:t.name,at:at,status:'running',result:'正在准备执行。',retryOf:retryOf&&retryOf.id||null,definition:cloneEditorDraft(t),executionProgress:{startedAt:at,step:0}};
    ensureExecutionConversation(r);state.history.unshift(r);t.last='running';animateExecution(r.id);
    toast('正在模拟执行，已生成执行对话');return r;
  }
  function confirm(title,message,callback,label){actionQuestion(title,message,[{label:'取消'},{label:label||'确定',action:function(){if(callback()!==false)persist();}}]);}
  function openMenu(t,b){closeMenu();menu=document.createElement('div');menu.className='st-menu';menu.innerHTML='<button data-action="run">立即运行</button><button data-action="edit">编辑</button><button data-action="copy">复制</button><button data-action="delete" class="st-danger">删除</button>';document.body.appendChild(menu);var r=b.getBoundingClientRect();menu.style.left=Math.max(8,r.right-136)+'px';menu.style.top=(r.bottom+menu.offsetHeight+8<innerHeight?r.bottom+4:r.top-menu.offsetHeight-4)+'px';menu.onclick=function(e){var a=e.target.dataset.action;if(!a)return;closeMenu();if(a==='run')run(t);if(a==='edit')editor(t);if(a==='copy'){var c=Object.assign({},t,{id:nextAutomationId(),name:t.name+'（副本）',last:'',conversationTaskId:null});state.tasks.unshift(c);persist();render();}if(a==='delete')requestDeleteTask(t);};}
  function click(e){var b=e.target.closest('[data-st]');if(!b)return;var a=b.dataset.st,id=b.dataset.id,t=state.tasks.find(function(x){return x.id===id;});if(a==='delete-record'||a==='cancel-record-delete'||a==='confirm-record-delete'){e.preventDefault();e.stopPropagation();if(a==='delete-record')requestDeleteRecord(id);else if(a==='cancel-record-delete')cancelDeleteRecord();else confirmDeleteRecord(id);return;}if(a==='retry'){e.stopPropagation();retryExecution(b.dataset.recordId);return;}if(a==='back-automations'){collectionTaskId=null;historyOpen=false;closeHistoryPanel();render();return;}if(a==='executions'&&t){openCollection(t.id);return;}if(a==='project-filter'){projectFilter=b.dataset.project;render();var summary=root.querySelector('.st-project-filter summary');if(summary)summary.focus({preventScroll:true});return;}if(a==='scope'){scope=b.dataset.scope;projectFilter='';panelTaskId=null;panelProjectId=null;panelMode='history';render();var scopeTab=document.querySelector('#scheduledTopTabs [aria-selected=true]');if(scopeTab)scopeTab.focus({preventScroll:true});return;}if(a==='tab'){setTab(id);}if(a==='recommend-category'){recommendationExpanded=!(recommendationExpanded&&selectedRecommendation===b.dataset.category);selectedRecommendation=b.dataset.category;renderRecommendations(true);var chip=recommendationDock.querySelector('.st-recommend-chip.is-active');if(chip)chip.focus({preventScroll:true});}if(a==='example'){if(window.leBuddyOpenComposer){var selectedProject=window.leBuddyComposerProject&&window.leBuddyComposerProject();window.leBuddyOpenComposer(resolveProjectPrompt(normalizeTemplateBrackets(b.dataset.prompt||''),selectedProject&&selectedProject.id));recommendationExpanded=false;syncRecommendationExpansion();syncComposerSpace();}}if(a==='close-history'){historyOpen=false;closeHistoryPanel();render();}if(a==='sort'){ascending=!ascending;render();}if(a==='record'){var r=state.history.find(function(x){return x.id===id;});if(r)record(r);}if(!t)return;if(a==='detail')detail(t);if(a==='run')run(t);if(a==='edit')editor(t);if(a==='configure')configPrompt(t);if(a==='delete')requestDeleteTask(t);if(a==='project'){var p=projectFor(t);if(p&&window.leBuddyOpenProject){historyOpen=false;closeHistoryPanel();p.taskIndexOpen=false;p.projectPageTab='map';p.selectedGeneratedNodeId=null;p.selectedMapNode=null;window.leBuddyOpenProject(p);}}if(a==='conversation'){var p=projectFor(t),tasks=p?(p.tasks||[]).concat(p.convTasks||[]):window.leBuddyStandaloneTasks?window.leBuddyStandaloneTasks():[],chat=tasks.find(function(x){return x.id===t.conversationTaskId;});if(chat&&window.leBuddyOpenTask){historyOpen=false;closeHistoryPanel();window.leBuddyOpenTask(p||{id:null,name:'独立任务'},chat);}else toast('创建对话在当前会话中不可用');}if(a==='menu')openMenu(t,b);if(a==='toggle')toggleTask(t);}
  function highlightCreatedTask(id){
    if(highlightTimer)clearTimeout(highlightTimer);highlightTaskId=id;
    highlightTimer=setTimeout(function(){highlightTaskId=null;highlightTimer=null;if(root)root.querySelectorAll('.is-just-created').forEach(function(card){card.classList.remove('is-just-created');});},3000);
  }
  function setTab(value){collectionTaskId=null;tab='list';historyOpen=false;limit=12;render();if(window.leBuddySyncFixedHeader)window.leBuddySyncFixedHeader();}
  function submitInput(text){if(!active||!String(text||'').trim())return false;if(window.leBuddyCreateAutomaticTask){window.leBuddyCreateAutomaticTask(text);return true;}return false;}
  document.addEventListener('click',function(e){if(menu&&!e.target.closest('.st-menu,[data-st="menu"]'))closeMenu();});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&pendingRecordDeleteId&&e.target.closest('.st-record-delete-confirm')){e.preventDefault();e.stopPropagation();cancelDeleteRecord();}});
  document.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target.matches('.st-card[data-st="executions"],tr[data-st="record"]')){e.preventDefault();click(e);}});
  window.addEventListener('resize',syncCardGridWidth);
  document.addEventListener('keydown',function(e){
    if(!active)return;var menu=e.target.closest('#scheduledTasksView .st-project-filter details');if(!menu)return;
    var summary=menu.querySelector('summary'),buttons=Array.from(menu.querySelectorAll('[data-st="project-filter"]'));
    if(e.key==='Escape'){e.preventDefault();menu.open=false;summary.focus();}
    if((e.key==='ArrowDown'||e.key==='ArrowUp')&&buttons.length){e.preventDefault();menu.open=true;var index=buttons.indexOf(document.activeElement);index=(index+(e.key==='ArrowDown'?1:buttons.length-1)+buttons.length)%buttons.length;buttons[index].focus();}
    summary.setAttribute('aria-expanded',String(menu.open));
  });
  document.addEventListener('toggle',function(e){if(e.target.matches&&e.target.matches('#scheduledTasksView .st-project-filter details'))e.target.querySelector('summary').setAttribute('aria-expanded',String(e.target.open));},true);
  document.addEventListener('focusin',function(){if(active)syncRecommendationVisibility();});
  document.addEventListener('focusout',function(){if(active)setTimeout(syncRecommendationVisibility,0);});
  window.addEventListener('storage',function(e){if(e.key!==KEY||!e.newValue)return;try{var incoming=JSON.parse(e.newValue);if(!Array.isArray(incoming.tasks)||!Array.isArray(incoming.history))return;if((Number(incoming.revision)||0)<=(Number(state.revision)||0))return;state=incoming;state.history.forEach(normalizeExecutionName);restoreCreatedRules();syncOwnerTones();closeActionQuestion();closeDialog();var ctx=window.TaskView&&window.TaskView.queryContext&&window.TaskView.queryContext();if(ctx&&ctx.task.automationRun){var record=state.history.find(function(r){return r.id===ctx.task.automationRun.recordId;});if(record)syncExecutionConversation(record);}refreshViews();}catch(error){}});
  window.ScheduledTasks={onViewChange:function(view){if((active&&view!=='scheduled')||(historyPanel&&view!==panelView)||(actionDock&&view!==actionView))this.close();},open:function(){root=document.getElementById('scheduledTasksView');if(!root._bound){root.addEventListener('click',click);root.addEventListener('scroll',function(){closeMenu();},{passive:true});root._bound=true;}if(!active){tab='list';scope='all';projectFilter='';recommendationExpanded=!state.tasks.length;}active=true;collectionTaskId=null;historyOpen=false;root.hidden=false;document.querySelector('.main').classList.add('main--scheduled');var input=document.getElementById('composerInput');if(input)input.placeholder='描述你希望自动执行的任务，例如：每个工作日早上 9 点汇总项目进展';var mini=document.querySelector('.mini-hint');if(mini)mini.textContent='描述你希望自动执行的任务…';render();if(window.leBuddySyncFixedHeader)window.leBuddySyncFixedHeader();},close:function(){active=false;recommendationExpanded=false;if(recommendationDock)recommendationDock.hidden=true;if(dockObserver){dockObserver.disconnect();dockObserver=null;}historyOpen=false;closeActionQuestion();closeHistoryPanel();closeMenu();closeDialog();if(observer)observer.disconnect();if(root)root.hidden=true;document.querySelector('.main').classList.remove('main--scheduled');var nav=document.getElementById('navScheduledTasks');if(nav){nav.classList.remove('is-active');nav.removeAttribute('aria-current');}var tabs=document.getElementById('scheduledTopTabs');if(tabs)tabs.hidden=true;var histButton=document.getElementById('btnScheduledCreate');if(histButton)histButton.hidden=true;},isList:function(){return active&&tab==='list';},showList:function(createdId){if(!active)return;scope='all';projectFilter='';if(createdId)highlightCreatedTask(createdId);setTab('list');if(createdId&&root)root.scrollTop=0;},toggleHistory:function(){if(!active||tab!=='list')return;var wasHistory=historyOpen&&panelMode==='history';panelView='scheduled';panelMode='history';collectionTaskId=null;panelTaskId=null;panelProjectId=null;historyOpen=!wasHistory;render();},listForProject:function(id){return state.tasks.filter(function(t){return t.projectId===id;});},mountEditor:mountEditor,saveCreationConversation:saveCreationConversation,saveExecutionConversation:saveExecutionConversation,openCollection:openCollection,openExecutionInfo:openExecutionInfo,openWaitingInfo:openWaitingInfo,toggleExecutionInfo:toggleExecutionInfo,sidebarEntries:sidebarEntries,openLatestExecution:openLatestExecution,editTask:function(id){var t=state.tasks.find(function(t){return t.id===id;});if(t)editor(t);else openCreationConversation(id);},deleteTask:requestDeleteAutomatic,closeExecutionPanel:function(){historyOpen=false;collectionTaskId=null;closeHistoryPanel();if(active)render();},lifecycle:lifecycle,executionStatus:executionStatus,triggerText:triggerText,next:next,openTask:function(id){var t=state.tasks.find(function(t){return t.id===id;});if(t)openCollection(t.id);},openProjectHistory:function(id){panelView='project';panelMode='history';panelTaskId=null;panelProjectId=id;historyOpen=true;renderHistoryPanel();},onComposerProjectChange:onComposerProjectChange,isProjectField:isProjectField,resolveProjectPrompt:resolveProjectPrompt,isAutomaticPrompt:isAutomaticPrompt,startConversation:startConversation,handleConversationFollowup:handleConversationFollowup,submitInput:submitInput};
  projects().reduce(function(all,p){return all.concat(p.tasks||[],p.convTasks||[]);},window.leBuddyStandaloneTasks?window.leBuddyStandaloneTasks().slice():[]).forEach(function(chat){if(chat.automaticTask&&!creationChat(chat.id))saveCreationConversation({task:chat,thread:chat.automaticTask.conversationThread});});
  if(window.leBuddyRefreshTaskLists)window.leBuddyRefreshTaskLists();
})();
