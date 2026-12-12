(function () {
  'use strict';
  var timers = {}, committing = false, STEP_MS = 1800;
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
  function supported(p) { return !!(p && (p.demoV2 || p.newExperience && p.generatedPlan && p.generatedPlan.status === 'published')); }
  function handles(p,t) {return supported(p)&&!!t&&!t.creationDecision&&!t.changeDecision&&!t.changeRequestId&&!(p.changeRequest&&p.changeRequest.todoId===t.id);}
  function todos(p) { return (p.todos || []).concat((p.workPackages || []).reduce(function(a,g){return a.concat(g.todos||[]);},[])).filter(function(t){return !t.creationDecision && !t.changeDecision && !t.changeRequestId && !(p.changeRequest && t.id===p.changeRequest.todoId);}); }
  function person(p,id) { return (p.members||[]).concat(p.agents||[]).find(function(m){return m.id===id;}); }
  function actorAvatar(p,id,fallbackName) {
    var m=person(p,id),name=m&&m.name||fallbackName||'',folder='avatars/',file='';
    if(m&&m.type==='agent'||/agent/i.test(String(id||''))){folder='figma-final/';file=/测试|test/i.test(name)?'agent-04.png':/设计|UI|页面/i.test(name)?'agent-01.png':'agent-02.png';}
    else {var known={'林然':'ca01','岳峰':'ca02','陈默':'ca03','苏岚':'ca04','周宁':'ca05'};var avatar=known[name];if(!avatar){var sum=String(id||name||'').split('').reduce(function(n,ch){return n+ch.charCodeAt(0);},0);avatar='ca0'+(sum%7+1);}file='conversation-avatar-'+avatar+'.png';}
    return '<img src="./assets/'+folder+file+'" width="20" height="20" alt="">';
  }
  function actorIdentity(p,id,fallbackName) {
    var m=person(p,id),name=m&&m.name||fallbackName||'负责人';
    return actorAvatar(p,id,name)+'<strong>'+esc(name)+'</strong>';
  }
  function actorInline(p,id,fallbackName) {
    var m=person(p,id),name=m&&m.name||fallbackName||'负责人';
    return '<span class="execution-actor-inline">'+actorAvatar(p,id,name)+'<strong>'+esc(name)+'</strong></span>';
  }
  function agent(p,t) { var m=person(p,t.assignee);return !!(m && m.type==='agent' || /agent/.test(t.assignee||'')); }
  function owner(p) { return p.mapOwnerId || (p.demoV2?'demo-yue':'new-owner'); }
  function deps(p,t) {
    var all=todos(p),ids=t.dependsOn||[];
    if(t.blockedBy&&ids.indexOf(t.blockedBy)<0)ids=ids.concat(t.blockedBy);
    if(t.projectAcceptance&&!t.nodeId) return all.filter(function(x){return !x.projectAcceptance;});
    return ids.map(function(id){return all.find(function(x){return x.id===id||x.nodeId===id;});});
  }
  function ready(p,t) { return deps(p,t).every(function(x){return x && (x.done || x.status==='done') && (!x.delivery || x.delivery.state==='delivered');}); }
  function finalTodo(p) { return todos(p).find(function(t){return t.projectAcceptance;}); }
  function pendingDeferred(p){return (p.deferredDeliveries||[]).filter(function(item){return item.status!=='completed'&&item.status!=='transferred';});}
  function recordAcceptance(p,reviewer,version,all) {
    if(agent(p,reviewer))return;
    p.deliveryReviews=p.deliveryReviews||[];
    var inputs=all?todos(p).filter(function(t){return t.delivery;}).map(function(t){return {todoId:t.id,version:t.delivery.acceptedVersion};}):version.inputs||[];
    var c=reviewer.collaboration||{};
    (p.assets||[]).forEach(function(a){
      if(!inputs.some(function(i){return i.todoId===a.sourceTodoId&&i.version===a.deliveryVersion;}))return;
      if(!all&&c.reviewKind&&a.artifactRole!==c.reviewKind)return;
      if(!all&&c.inputKinds&&c.inputKinds.indexOf(a.kind)<0)return;
      if(!p.deliveryReviews.some(function(r){return r.assetId===a.id&&r.reviewerTodoId===reviewer.id&&r.reviewerVersion===version.number&&r.state==='accepted';}))p.deliveryReviews.push({assetId:a.id,sourceTodoId:a.sourceTodoId,version:a.deliveryVersion,reviewerTodoId:reviewer.id,reviewerVersion:version.number,reviewerId:reviewer.assignee,at:new Date().toISOString(),state:'accepted',final:!!all&&!pendingDeferred(p).length});
    });
  }
  function startDeferredPhase(p,stage) {
    stage.projectAcceptance=false;stage.stageAcceptance=true;
    p.execution.deferredStarted=true;p.execution.phase='active';
    var nodes=p.generatedPlan.nodes,stageNode=nodes.find(function(n){return n.id===stage.nodeId;}),items=pendingDeferred(p),group={id:'execution-phase-two-'+p.id,title:'第二期交付',todos:[]},created=Date.now();
    if(stageNode)stageNode.title=stage.title='第一期交付验收';
    function add(id,title,assignee,dependencies,output,criteria,entry){
      var nodeId=id+'-node',task={id:id,nodeId:nodeId,title:title,assignee:assignee,dependsOn:dependencies.map(function(t){return t.id;}),status:'waiting',createdAt:created,description:criteria,acceptanceCriteria:criteria,delivery:{state:'waiting',versions:[],generation:0},deferredId:entry&&entry.id,due:entry&&entry.dueAt};
      group.todos.push(task);nodes.push({id:nodeId,title:title,ownerId:assignee,dependsOn:dependencies.map(function(t){return t.nodeId;}),output:output,acceptance:criteria,startAt:entry&&entry.startAt,dueAt:entry&&entry.dueAt,effortHours:entry&&entry.effortHours||4});return task;
    }
    var work=items.map(function(item){item.status='active';return add('execution-'+p.id+'-'+item.id,item.title,item.ownerId,[stage],item.title+'正式交付物','完成第二期约定内容并提供可核对的交付材料',item);});
    var tester=(p.agents||[]).find(function(m){return /test/.test(m.id);});
    var check=add('execution-phase-check-'+p.id,'检查第二期交付材料',tester?tester.id:owner(p),work,'第二期检查报告','核对视频、精修课件与第一期材料一致，检查通过');
    var final=add('execution-final-'+p.id,'项目最终验收',owner(p),[check],'全部范围最终验收记录','负责人确认全部两期材料与正式版本');final.projectAcceptance=true;
    p.workPackages.push(group);p.generatedPlan.version=(p.generatedPlan.version||1)+1;
    event(p,'第一期已验收，自动接续第二期交付，项目尚未完成');notify(p,final,'第一期已完成，第二期继续执行；全部交付后再最终验收。');advance(p);
  }
  function archiveTodo(p,t){
    t.archived=true;t.archivedAt=new Date().toISOString();
    if(t.conversationTask)t.conversationTask.archived=true;
    if(t.executionConversationId)(p.convTasks||[]).concat(p.tasks||[]).filter(function(task){return task.id===t.executionConversationId;}).forEach(function(task){task.archived=true;task.status='done';task.meta='已归档';});
    var ctx=window.TaskView&&window.TaskView.queryContext();
    if(ctx&&ctx.project===p&&ctx.task.todoId===t.id){p.taskIndexOpen=false;p.projectPageTab='map';p.selectedMapNode=null;p.selectedGeneratedNodeId=null;window.leBuddyOpenProject(p);if(window.leBuddyToast)window.leBuddyToast('待办已完成并归档');}
  }
  function init(p) {
    if(!supported(p))return false;
    if(p.execution){advance(p);return true;}
    p.execution={phase:'active',events:[],sequence:0,released:false};
    var list=todos(p),last=p.newExperience?list[list.length-1]:list.find(function(t){return t.id==='demo-release';});
    if(last && /验收|确认交付|确认上线/.test(last.title) && !(p.creation&&p.creation.mode==='steps'&&agent(p,last))) {
      last.projectAcceptance=true;
      if(!(p.creation&&p.creation.mode==='steps')){last.assignee=owner(p);var n=p.generatedPlan&&(p.generatedPlan.nodes||[]).find(function(x){return x.id===last.nodeId;});if(n)n.ownerId=last.assignee;}
    } else {
      last={id:'execution-accept-'+p.id,title:'项目最终验收',assignee:owner(p),status:'waiting',projectAcceptance:true,desc:'按已确认目标、范围与验收标准确认整体交付结果。',createdAt:Date.now(),context:{goal:p.projectGoal,scope:p.projectBrief&&p.projectBrief.scope,success:p.projectBrief&&p.projectBrief.success}};
      p.todos.push(last);
    }
    list=todos(p);
    if(pendingDeferred(p).length&&!p.execution.deferredStarted){last.title='第一期交付验收';var stageNode=node(p,last);if(stageNode)stageNode.title=last.title;}
    list.forEach(function(t){
      t.done=!!(t.done||t.status==='done');t.delivery={state:t.done?'delivered':'ready',versions:[],generation:0};
      if(t.done){t.delivery.acceptedVersion=1;t.delivery.versions.push({number:1,state:'accepted',imported:true,summary:t.completionSummary||t.desc||t.description||'已有确认记录',criteria:t.acceptanceCriteria||t.description||'既有交付记录',actor:(person(p,t.assignee)||{}).name||'原负责人',inputs:[]});}
      if(t.done&&window.ExecutionCollaboration){var v=t.delivery.versions[0],artifact=window.ExecutionCollaboration.createArtifact(p,t,v);if(artifact){p.assets=p.assets||[];p.assets.push(artifact);v.assetId=artifact.id;}}
    });
    advance(p);return true;
  }
  function event(p,text) { p.execution.events.push({id:++p.execution.sequence,text:text,time:new Date().toISOString()}); }
  function notify(p,t,text) {
    if(t.coveredByReview&&!t.done)return;
    if(!window.leBuddyNotify)return;
    var recipient=t.delivery&&t.delivery.state==='review'&&t.delivery.reviewerId||t.assignee;
    var id=recipient==='new-owner'&&p.creation?p.creation.creatorId:recipient;
    window.leBuddyNotify({id:'execution-'+p.id+'-'+p.execution.sequence+'-'+t.id+'-'+id,type:'todo',title:t.title,text:text,projectId:p.id,todoId:t.id,recipientId:id,unread:true,time:'刚刚'});
  }
  function refresh(p) {
    if(window.leBuddyRefreshProjectNav)window.leBuddyRefreshProjectNav();
    if(window.leBuddyRefreshWorkbench)window.leBuddyRefreshWorkbench();
    if(window.ProjectDetail&&window.ProjectDetail.isOpen())window.ProjectDetail.refresh();
    if(window.TaskView){window.TaskView.refreshLinkedTodo();var ctx=window.TaskView.queryContext();if(ctx&&ctx.project===p)mount(document.querySelector('#taskView .tv__thread'),ctx);}
  }
  function schedule(p,t,stages,done) {
    var d=t.delivery,key=p.id+':'+t.id,gen=++d.generation;
    clearTimeout(timers[key]);d.stages=stages;d.step=0;
    function tick(){
      if(!p.execution||d.generation!==gen)return;
      if(d.step<stages.length){event(p,stages[d.step]+' · '+t.title);d.step++;refresh(p);timers[key]=setTimeout(tick,STEP_MS);}
      else {delete timers[key];done();refresh(p);}
    }
    timers[key]=setTimeout(tick,STEP_MS);refresh(p);
  }
  function inputVersions(p,t) { return deps(p,t).filter(Boolean).map(function(x){return {todoId:x.id,title:x.title,version:x.delivery&&x.delivery.acceptedVersion||0};}); }
  function remind(ctx,text) {
    if(!/(?:催(?:一下|一催|办|促|上游)?|提醒.{0,12}(?:上游|交付|完成)|通知.{0,12}(?:上游|交付))/.test(text))return null;
    var p=ctx.project,t=todos(p).find(function(item){return item.id===ctx.task.todoId;});
    if(!t)return null;
    window.TaskView.appendUser(text);
    if(t.assignee!==p.currentUserId){window.TaskView.appendExecutionReply([{p:'只有当前待办的负责人可以发起催办。'}]);return true;}
    if(t.done||p.execution.phase==='archived'){window.TaskView.appendExecutionReply([{p:'当前工作已完成，无需催办上游。'}]);return true;}
    var upstream=deps(p,t).filter(function(up){return up&&(!up.done||!up.delivery||up.delivery.state!=='delivered');});
    var named=upstream.filter(function(up){var m=person(p,up.assignee);return [up.title,m&&m.name,m&&m.name.replace(/\s*Agent$/,'')].some(function(label){return label&&text.indexOf(label)>=0;});});
    if(named.length)upstream=named;
    if(!upstream.length){window.TaskView.appendExecutionReply([{p:'上游已交付，当前没有需要催办的依赖。'}]);return true;}
    if(t.reminderPending){window.TaskView.appendExecutionReply([{p:'正在发送本次催办，请稍候。'}]);return true;}
    t.reminderPending=true;
    var actorId=p.currentUserId,actor=(person(p,actorId)||{}).name||'待办负责人';
    var reply=window.TaskView.appendExecutionReply([{p:'正在根据待办依赖整理催办消息。'}],[{text:'识别未交付的上游与负责人',state:'running'},{text:'生成消息并发送通知',state:'pending'}]);
    setTimeout(function(){reply.steps[0].state='done';reply.steps[1].state='running';window.TaskView.syncExecutionReply(ctx,reply);},900);
    setTimeout(function(){
      var sent=[];
      upstream.forEach(function(up){
        if(up.done&&up.delivery&&up.delivery.state==='delivered')return;
        var recipient=up.assignee==='new-owner'&&p.creation?p.creation.creatorId:up.assignee;
        if(!recipient)return;
        var message=actor+' 正在等待「'+up.title+'」的交付，以继续「'+t.title+'」。请同步预计完成时间；如有阻塞，请反馈需要协助的事项。'+(t.due?'下游计划时间：'+t.due+'。':'')+'\n补充要求：'+text;
        var notice={id:'upstream-reminder-'+p.id+'-'+t.id+'-'+up.id+'-'+Date.now(),type:'todo',title:'催办：'+up.title,text:message,projectId:p.id,todoId:up.id,recipientId:recipient,unread:true,time:'刚刚'};
        if(window.leBuddyNotify)window.leBuddyNotify(notice);
        up.upstreamReminders=up.upstreamReminders||[];up.upstreamReminders.push({id:notice.id,from:actorId,fromName:actor,downstreamTodoId:t.id,text:message,at:new Date().toISOString()});
        sent.push((person(p,up.assignee)||{}).name||'上游负责人');
      });
      t.reminderPending=false;reply.steps.forEach(function(step){step.state='done';});
      reply.blocks=[{p:sent.length?'已向 '+Array.from(new Set(sent)).map(esc).join('、')+' 发送催办通知，请对方同步交付时间与阻塞情况。':'上游已在处理期间完成交付，无需再发送催办。'}];
      window.TaskView.syncExecutionReply(ctx,reply);
    },1800);
    return true;
  }
  function recognizesCompletion(text) {
    text=String(text||'').trim();
    if(!text||/[?？]|(?:怎么|如何|是否|能否|有没有|要不要)|(?:还没|尚未|未完成|没完成|没有完成|未做完|没做完|还未|未通过|没通过|没有通过|还需要|正在|计划|准备|打算)/.test(text))return false;
    return /^(?:完成|好了|做完|搞定)[。！!\s]*$/.test(text)||/(?:完成了|做完了|弄好了|搞定了|已完成|已做好|已处理|已确认|已核对|已整理|已补齐|已执行|已提交|已经完成|全部完成|确认完成|检查通过|校验通过|最终.{0,12}(?:采用|确定)|结论[：:])/.test(text);
  }
  function conversationContext(t,ctx) {
    var thread=ctx&&ctx.thread||t.conversationThread||{},messages=thread.messages||[];
    var replies=messages.filter(function(m){return m.role==='ai'&&!m.meeting;});
    var latest=replies[replies.length-1];
    function prose(m){return (m&&m.blocks||[]).map(function(b){return b.options?b.options.map(function(o){return '候选 '+o.key+'：「'+o.label+'」';}).join('\n'):b.p||b.h||b.h4||(b.ul||[]).join('\n')||'';}).join('\n').replace(/<[^>]+>/g,'');}
    return {requirements:[t.title,t.desc,t.description,t.acceptanceCriteria,t.acceptance].filter(Boolean).join('\n'),replies:replies.map(prose),latest:prose(latest)};
  }
  function contextOptions(source) {
    var options=[],pattern=/(?:候选|选项|方案)?\s*([A-Z]|[1-9])\s*[：:、.)）]\s*(?:[「“"『]([^」”"』\n]+)[」”"』]|([^\n；;]+))/g,match;
    while((match=pattern.exec(source))){var label=(match[2]||match[3]||'').trim();if(label)options.push({key:match[1],label:label});}
    return options.length>=2?options:[];
  }
  function resolveCompletion(p,t,text,ctx) {
    text=String(text||'').trim();
    if(!text||/[?？]|怎么|如何|是否|能否|要不要|还没|尚未|未完成|没完成|没有完成|未做完|没做完|还未|未通过|没通过|没有通过|不一致|不符合|不正常|不正确|无法|打不开|失败|(?<!没)有问题|还需要|(?:^|[，。；\s])(?:正在|准备|打算|计划)/.test(text))return null;
    var context=conversationContext(t,ctx),options=[];
    var custom=window.ExecutionCollaboration&&window.ExecutionCollaboration.resolveCustom(t,text);if(custom)return custom;
    // Newer conversational choices supersede the original task's choices.
    context.replies.slice().reverse().concat([context.requirements]).some(function(source){options=contextOptions(source);return options.length>0;});
    var choice=text.match(/^(?:(?:我)?(?:选|选择|采用|用|确认)(?:候选|选项|方案)?\s*|(?:候选|选项|方案)\s*)?([A-Z1-9])(?:\s*(?:方案|选项))?[。！!\s]*$/i);
    var fullChoice=text.match(/^选择\s+([A-Z1-9])[：:]\s*(.+)$/i);
    if(fullChoice&&options.some(function(o){return o.key===fullChoice[1].toUpperCase()&&o.label===fullChoice[2];}))choice=fullChoice;
    var selected=options.find(function(option){return choice?option.key===choice[1].toUpperCase():text.replace(/^(?:选|选择|采用|用)/,'').trim()===option.label;});
    if(selected)return {summary:'选择候选 '+selected.key+'：'+selected.label+'。',selection:selected};
    if(recognizesCompletion(text))return {summary:text};
    var checking=/核对|检查|校验|验证/.test(t.title||'');
    var deciding=/确认|选择|确定|审批/.test(t.title||'');
    var readyReply=/结果[：:]|结论[：:]|建议采用|已(?:生成|整理|完成)|最终方案|交付成果/.test(context.latest);
    if(/^(?:可以|没问题|没有问题|正确|一致|通过|核对无误|符合要求|确认|同意|就这个)[。！!\s]*$/.test(text)&&(checking||deciding&&readyReply)){
      return {summary:(context.latest||context.requirements)+'\n用户核对结果：'+text};
    }
    var result=/指向|一致|正常|可访问|无误|通过|符合|没有问题|正确|(?:成果|交付|方案|报告|文档|结论)[：:]/.test(text);
    var related=(context.requirements.match(/[\u4e00-\u9fff]{2,}|\/[a-zA-Z0-9/_-]+/g)||[]).some(function(word){
      if(word[0]==='/')return text.indexOf(word)>=0;
      for(var i=0;i<word.length-1;i++){if(text.indexOf(word.slice(i,i+2))>=0)return true;}return false;
    });
    return result&&related?{summary:text}:null;
  }
  function submit(p,t,text,simulated) {
    if(!handles(p,t))return false;
    if(!p.execution)init(p);
    if(!t||!t.delivery)return false;
    if(p.execution.phase==='archived'||t.projectAcceptance)return false;
    var d=t.delivery;
    if(!ready(p,t)){d.error='上游尚未交付通过，暂不能提交。';refresh(p);return false;}
    if(['checking','executing','handoff','delivered','review'].indexOf(d.state)>=0)return false;
    if(t.assignee!==p.currentUserId&&!simulated){d.error='只有当前待办负责人可以提交成果。';refresh(p);return false;}
    if(!String(text||'').trim())return false;
    if(window.StructuredReview&&!window.StructuredReview.guard(p,t))return false;
    d.error='';d.state='checking';t.status='checking';
    var ctx=window.TaskView&&window.TaskView.queryContext();
    var resolved=resolveCompletion(p,t,text,ctx&&ctx.project===p&&ctx.task.todoId===t.id?ctx:null);
    var v={number:d.versions.length+1,summary:resolved?resolved.summary:text.trim(),selection:resolved&&resolved.selection,criteria:t.acceptanceCriteria||t.acceptance||node(p,t)&&node(p,t).acceptance||p.projectBrief&&p.projectBrief.success||t.desc||t.description,inputs:inputVersions(p,t),createdAt:new Date().toISOString(),actor:simulated?'模拟成员提交':(person(p,t.assignee)||{}).name||'负责人',state:'submitted',simulated:!!simulated};
    d.versions.push(v);
    if(!agent(p,t)&&!simulated){d.state='review';d.reviewerId=t.reviewerId||t.assignee;t.status='awaiting';event(p,'已记录结果，等待验收人确认 · '+t.title);notify(p,t,'成果已提交，等待指定验收人确认。');refresh(p);return true;}
    schedule(p,t,['识别提交成果与完成依据','校验前置交付版本与验收要求','生成可追溯的交付包'],function(){
      if(!ready(p,t)||!v.criteria||v.inputs.some(function(i){var x=todos(p).find(function(x){return x.id===i.todoId;});return !x||!x.done||(x.delivery.acceptedVersion||0)!==i.version;})){
        d.state='revision';d.error='检查未通过：验收标准缺失或上游版本已变化，请补齐后重新提交。';v.state='rejected';t.status='todo';return;
      }
      v.checks=['提交内容与完成依据已记录','前置交付已通过且版本一致','验收标准已关联'];
      if(p.creation&&p.creation.mode==='steps'&&t.reviewerId){d.state='review';d.reviewerId=t.reviewerId;t.status='awaiting';event(p,'成果检查完成，等待人工验收 · '+t.title);notify(p,t,'成果已准备好，请验收后交接给下游。');}
      else if(agent(p,t)||v.simulated&&t.assignee!==p.currentUserId){accept(p,t);}
      else {d.state='review';d.reviewerId=t.assignee;t.status='awaiting';event(p,'识别到完成结果，等待负责人确认 · '+t.title);notify(p,t,'AI 识别到完成结果，请确认待办是否已经完成。');}
    });return true;
  }
  function node(p,t) {return p.generatedPlan&&(p.generatedPlan.nodes||[]).find(function(n){return n.id===t.nodeId;});}
  function accept(p,t) {
    var d=t.delivery,v=d.versions[d.versions.length-1];
    if(!v)return;
    recordAcceptance(p,t,v,false);
    if(t.id==='demo-data'&&p.demoV2)createFeedbackRevision(p,t);
    if(t.id==='demo-feedback-review'){
      var shared=todos(p).find(function(x){return x.id==='demo-share';});
      if(shared&&shared.coveredByReview===t.id&&!shared.done&&ready(p,shared)){
        shared.delivery.state='ready';
        if(submit(p,shared,'已在集中验收中确认新版分享图与页面一致。',true)){var sharedVersion=shared.delivery.versions.slice(-1)[0];sharedVersion.actor=v.actor;sharedVersion.confirmationTodoId=t.id;sharedVersion.checks=['已由当前负责人在集中验收中确认'];accept(p,shared);}
      }
    }
    var binding=t.decisionBinding;
    if(v.selection&&binding&&binding.values&&Object.prototype.hasOwnProperty.call(binding.values,v.selection.key))p[binding.projectField]=binding.values[v.selection.key];
    if(v.selection&&binding&&binding.textField)p[binding.textField]=v.selection.label;
    d.state='handoff';d.acceptedVersion=v.number;v.state='accepted';t.status='doing';
    v.assetId='execution-result-'+p.id+'-'+t.id+'-v'+v.number;
    var content='# '+t.title+'\n\n'+v.summary+'\n\n完成标准：'+v.criteria+'\n\n上游：'+v.inputs.map(function(i){return i.title+' v'+i.version;}).join('；');
    var artifact=window.StructuredReview&&window.StructuredReview.createArtifact(p,t,v)||window.ExecutionCollaboration&&window.ExecutionCollaboration.createArtifact(p,t,v);
    var handoffAssets=[artifact||{id:v.assetId,name:t.title+' · v'+v.number+'.md',type:'gen',kind:'doc',size:Math.ceil(content.length/1024)+' KB',time:'刚刚',text:content,content:content,executionResult:true,sourceTodoId:t.id,author:(person(p,t.assignee)||{}).name||'负责人',deliveryVersion:v.number}].concat(artifact&&artifact.relatedOutputs||[]);
    schedule(p,t,['登记并锁定已确认的交付版本','合并上下文与接收方通知','检查全部依赖并解锁下游'],function(){
      var completedCtx=window.TaskView&&window.TaskView.queryContext();
      if(completedCtx&&completedCtx.project===p&&completedCtx.task.todoId===t.id){preserveReply(completedCtx);completedCtx.thread.messages.push({role:'ai',time:'刚刚',blocks:[{p:'已完成并归档，相关下游任务已按依赖自动接续。'}]});}
      p.assets=p.assets||[];handoffAssets.forEach(function(asset){if(!p.assets.some(function(existing){return existing.id===asset.id;}))p.assets.push(asset);});
      d.state='delivered';v.handedOffAt=new Date().toISOString();committing=true;
      try {window.leBuddyCompleteLinkedTodo(p,t,t.conversationTask||{status:'doing'},v.summary,[{name:t.title+' · v'+v.number+'.md'}]);} finally {committing=false;}
      t.handoffContext={summary:v.summary,outputs:[v.assetId],inputs:v.inputs,version:v.number};
      if(t.deferredId){var deferred=(p.deferredDeliveries||[]).find(function(item){return item.id===t.deferredId;});if(deferred){deferred.status='completed';deferred.acceptedVersion=v.number;}}
      event(p,'交付通过 · '+t.title+' v'+v.number);
      advance(p);
      archiveTodo(p,t);
    });
  }
  function createFeedbackRevision(p,t){
    if(p.feedbackRevisionCreated)return;
    var rows=t.dataReview&&t.dataReview.rows||[],current=rows.filter(function(r){return r.decision==='current';});
    if(!current.length)return;
    var targets=[];
    if(current.some(function(r){return r.id!=='F-01';}))targets.push('desktop');
    if(current.some(function(r){return r.id!=='F-02';}))targets.push('mobile');
    var created=Date.now(),newIds=[];
    targets.forEach(function(target){
      var id='demo-feedback-'+target,nodeId='feedback-'+target,mobile=target==='mobile';
      p.todos.push({id:id,nodeId:nodeId,title:mobile?'按反馈修改移动端页面':'按反馈修改桌面页面',assignee:mobile?'demo-mobile-agent':'demo-design-agent',status:'waiting',dependsOn:mobile?['demo-data','demo-mobile','demo-design']:['demo-data','demo-design'],createdAt:created,createdByRule:'由林然确认的本次修改意见自动生成',acceptanceCriteria:'按本次处理清单修改页面并提交新版预览与修改记录',collaboration:{outputType:'webpage',feedbackRevision:target},desc:'根据本次修改意见生成新版页面，交给林然验收。',delivery:{state:'waiting',versions:[],generation:0}});
      newIds.push(id);p.plan.nodes.splice(p.plan.nodes.indexOf('test'),0,nodeId);
      p.plan.edges.push({from:'product-data',to:nodeId,deliverable:'已确认的本次修改意见'},{from:nodeId,to:'feedback-review',deliverable:'新版页面与修改记录'});
    });
    p.todos.push({id:'demo-feedback-review',nodeId:'feedback-review',title:'集中验收修改结果',assignee:'demo-lin',status:'waiting',dependsOn:newIds,createdAt:created,conversationIntro:'各 Agent 已交付修改结果，请一次核对桌面、移动端及分享图；有问题可评论并请求对应 Agent 修订。',acceptanceCriteria:'一次确认本次修改的页面和分享图全部通过，再交接测试',collaboration:{feedbackAcceptance:true,inputKinds:['html','image']},desc:'对照本次修改意见验收新版；不通过则退回对应 Agent，通过后解锁测试。',delivery:{state:'waiting',versions:[],generation:0}});
    p.plan.nodes.splice(p.plan.nodes.indexOf('test'),0,'feedback-review');
    p.plan.edges=p.plan.edges.filter(function(e){return !(e.from==='product-data'&&e.to==='test');});
    p.plan.edges.push({from:'feedback-review',to:'test',deliverable:'林然验收通过的修改版本'});
    var test=todos(p).find(function(x){return x.id==='demo-release-check';});
    test.dependsOn=(test.dependsOn||[]).filter(function(id){return id!=='demo-data';}).concat('demo-feedback-review');
    targets.forEach(function(target){var original=target==='desktop'?'demo-design':'demo-mobile';test.dependsOn=test.dependsOn.map(function(id){return id===original?'demo-feedback-'+target:id;});});
    if(targets.includes('desktop')){
      var share=todos(p).find(function(x){return x.id==='demo-share';});
      share.dependsOn=['demo-feedback-desktop'];share.blockedBy='demo-feedback-desktop';share.collaboration.artifactSource='demo-feedback-desktop';
      if(share.done||share.delivery.versions.length){invalidate(p,share,'页面已修改，分享图片需要按新版重新核对。');share.delivery.state='waiting';}
      share.coveredByReview='demo-feedback-review';
    }
    var shareTask=todos(p).find(function(x){return x.id==='demo-share';});
    if(!shareTask.done)shareTask.coveredByReview='demo-feedback-review';
    var grouped=todos(p).find(function(x){return x.id==='demo-feedback-review';});
    if(shareTask.coveredByReview)grouped.collaboration.artifactSource=shareTask.collaboration.artifactSource;
    syncExecutionEdges(p);
    p.feedbackRevisionCreated=true;p.plan.version++;
    p.feedbackMapFocusPending=true;
    newIds.concat('demo-feedback-review').forEach(function(id){var task=todos(p).find(function(t){return t.id===id;});task.nextActorId=task.assignee;});
    event(p,'根据本次修改意见新增 Agent 修改与人工验收节点');
  }
  function syncExecutionEdges(p){
    if(!p.demoV2||!p.plan)return;
    var list=todos(p),owned=new Set(list.map(function(t){return t.nodeId;})),existing=p.plan.edges||[];
    p.plan.edges=existing.filter(function(e){return !owned.has(e.from)||!owned.has(e.to);}).concat(list.flatMap(function(t){return deps(p,t).filter(Boolean).map(function(up){var previous=existing.find(function(e){return e.from===up.nodeId&&e.to===t.nodeId;});return {from:up.nodeId,to:t.nodeId,deliverable:previous&&previous.deliverable||up.title+'的已通过交付'};});}));
  }
  function advance(p) {
    var list=todos(p),final=finalTodo(p);
    list.filter(function(t){return !t.done&&!t.projectAcceptance;}).forEach(function(t){
      var d=t.delivery;if(!d||['executing','checking','handoff','review','revision'].indexOf(d.state)>=0)return;
      if(!ready(p,t)){d.state='waiting';t.status='waiting';return;}
      if(d.state==='waiting'||!d.started){
        d.started=true;d.state='ready';t.status='todo';
        t.handoffContext={summary:deps(p,t).filter(Boolean).map(function(x){var v=x.delivery.versions.find(function(v){return v.number===x.delivery.acceptedVersion;});return x.title+'：'+(v?v.summary:x.completionSummary||x.desc||'已确认');}).join('\n'),inputs:inputVersions(p,t)};
        event(p,'前置输入就绪 · '+t.title);notify(p,t,agent(p,t)?'前置已通过，Agent 自动接续。':'前置已通过，可以开始处理，无需重新说明项目背景。');
      }
      if(agent(p,t)){
        if(list.some(function(other){return other!==t&&other.assignee===t.assignee&&other.delivery&&['executing','checking','handoff'].indexOf(other.delivery.state)>=0;})){d.state='queued';t.status='waiting';return;}
        d.state='executing';t.status='doing';
        schedule(p,t,t.collaboration&&t.collaboration.feedbackRevision?['读取已确认反馈并匹配当前端的修改项','修改页面并生成新版预览','核对修改清单，交接林然验收']:['读取授权上下文与已通过的交付包','调用匹配能力执行任务','整理成果与校验依据'],function(){
          d.state='ready';
          submit(p,t,'模拟 Agent 成果：'+(node(p,t)&&node(p,t).output||t.title)+'。依据已确认的项目范围完成，前置资料版本一致；完成要求：'+(node(p,t)&&node(p,t).acceptance||t.acceptanceCriteria||t.desc||'按交付标准检查')+'。',true);
        });
      }
    });
    if(final&&!final.done&&list.filter(function(t){return t!==final;}).every(function(t){return t.done&&t.delivery.state==='delivered';})&&['checking','review'].indexOf(final.delivery.state)<0){
      p.execution.phase='acceptance';final.delivery.state='checking';final.status='checking';
      schedule(p,final,['汇总全部交付版本与检查记录','核对项目整体目标、范围与缺口','整理最终验收清单与责任人'],function(){
        final.delivery.state='review';final.delivery.reviewerId=p.creation&&p.creation.mode==='steps'?(final.reviewerId||final.assignee):owner(p);final.status='awaiting';
        event(p,'验收资料齐备，等待授权负责人确认');notify(p,final,'所有执行节点交付通过，等待你进行最终业务验收。');
      });
    } else if(final&&!final.done&&final.delivery.state!=='checking'&&final.delivery.state!=='review'){final.delivery.state='waiting';final.status='waiting';}
  }
  function invalidate(p,target,reason) {
    var list=todos(p),ids=[target.id],changed=true;
    while(changed){changed=false;list.forEach(function(t){if(ids.indexOf(t.id)<0&&!t.projectAcceptance&&deps(p,t).some(function(x){return x&&ids.indexOf(x.id)>=0;})){ids.push(t.id);changed=true;}});}
    list.forEach(function(t){if(ids.indexOf(t.id)<0&&!t.projectAcceptance)return;
      clearTimeout(timers[p.id+':'+t.id]);t.delivery.generation++;t.done=false;t.status='waiting';
      t.archived=false;t.archivedAt=null;if(t.conversationTask)t.conversationTask.archived=false;
      if(t.executionConversationId)(p.convTasks||[]).concat(p.tasks||[]).filter(function(task){return task.id===t.executionConversationId;}).forEach(function(task){task.archived=false;task.status='paused';task.meta='等待修订';});
      if(t.dataReview){t.dataReview.analyzed=false;t.dataReview.generation=(t.dataReview.generation||0)+1;t.dataReview.phase='idle';}
      if(p.demoV2&&t.id==='demo-title')p.demoDecision=false;
      t.delivery.state=t===target?'revision':'waiting';t.delivery.started=false;
      t.delivery.error=t===target?reason:'';
      var v=t.delivery.versions[t.delivery.versions.length-1];if(v)v.state='superseded';
      if(t.deferredId){var deferred=(p.deferredDeliveries||[]).find(function(item){return item.id===t.deferredId;});if(deferred)deferred.status='active';}
    });
    (p.deliveryReviews||[]).forEach(function(r){if(ids.indexOf(r.sourceTodoId)>=0||ids.indexOf(r.reviewerTodoId)>=0||r.final){r.state='revoked';r.reason=reason;}});
    p.execution.phase='active';event(p,'退回「'+target.title+'」：'+reason+'；重检受影响下游。');notify(p,target,reason);advance(p);refresh(p);
  }
  function decide(p,t,pass,reason,targetId) {
    if(!t.delivery||t.delivery.state!=='review'||p.currentUserId!==(t.delivery.reviewerId||t.assignee))return false;
    if(!pass){if(!String(reason||'').trim())return false;var target=t.projectAcceptance?todos(p).find(function(x){return x.id===targetId&&!x.projectAcceptance;}):t;if(!target)return false;invalidate(p,target,reason.trim());return true;}
    if(t.projectAcceptance){
      if(!todos(p).filter(function(x){return x!==t;}).every(function(x){return x.done&&x.delivery.state==='delivered';}))return false;
      if(p.execution.deferredStarted&&pendingDeferred(p).length)return false;
      p.execution.approvedBy=(person(p,p.currentUserId)||{}).name;
      t.delivery.state='checking';t.status='checking';
      schedule(p,t,['记录负责人审批结论','核对最终材料版本与完成状态'],function(){
        t.done=true;t.status='done';t.delivery.state='delivered';p.execution.phase='completed';
        t.delivery.acceptedVersion=1;
        var approvalId='execution-approval-'+p.id+'-'+t.id;
        t.delivery.versions.push({number:1,state:'accepted',handedOffAt:new Date().toISOString(),summary:'项目全部交付已由 '+p.execution.approvedBy+' 审批通过。',assetId:approvalId,inputs:inputVersions(p,t)});
        p.assets.push({id:approvalId,name:'项目完成审批记录.md',kind:'doc',type:'gen',sourceTodoId:t.id,deliveryVersion:1,author:p.execution.approvedBy,executionResult:true,content:'项目：'+p.name+'\n负责人：'+p.execution.approvedBy+'\n结论：全部交付审批通过，项目已完成。\n归档：等待负责人单独确认。'});
        var staged=pendingDeferred(p).length&&!p.execution.deferredStarted;
        recordAcceptance(p,t,t.delivery.versions[t.delivery.versions.length-1],true);
        if(staged){var approval=p.assets[p.assets.length-1];approval.name='第一期交付验收记录.md';approval.content='第一期已由负责人验收通过，第二期继续执行，项目尚未完成。';startDeferredPhase(p,t);var stageCtx=window.TaskView&&window.TaskView.queryContext();if(stageCtx&&stageCtx.project===p&&stageCtx.task.todoId===t.id){preserveReply(stageCtx);window.TaskView.appendExecutionReply([{p:'第一期已验收，已自动交接第二期任务。全部交付完成后再进行最终验收，当前项目不会归档。'}]);}return;}
        event(p,'负责人审批通过，项目已完成，等待归档确认');
        notify(p,t,'项目已完成，是否归档当前项目？');
        var ctx=window.TaskView&&window.TaskView.queryContext();
        if(ctx&&ctx.project===p&&ctx.task.todoId===t.id){preserveReply(ctx);window.TaskView.appendExecutionReply([{p:'项目已完成，全部交付材料已保留。是否归档当前项目？'}]);}
      });
    } else {
      if(!ready(p,t))return false;
      var v=t.delivery.versions.slice(-1)[0];
      t.delivery.state='checking';t.status='checking';
      schedule(p,t,['核对交付依据与上游版本','分析受影响的下游任务'],function(){
        if(!v||!v.criteria||!ready(p,t)||v.inputs.some(function(i){var up=todos(p).find(function(x){return x.id===i.todoId;});return !up||up.delivery.acceptedVersion!==i.version;})){
          t.delivery.state='revision';t.status='todo';t.delivery.error='上游版本或交付依据有变化，请重新确认。';return;
        }
        v.checks=['交付依据已记录','上游版本一致','下游依赖已检查'];accept(p,t);
      });
    }
    return true;
  }
  function reviseUpstream(p,reviewer,id,reason,html,onAccepted) {
    if(p.execution.phase==='completed')return false;
    if(p.execution.phase==='archived'||reviewer.assignee!==p.currentUserId||!ready(p,reviewer))return false;
    var seen={},target=null;function findUpstream(t){deps(p,t).filter(Boolean).forEach(function(up){if(seen[up.id])return;seen[up.id]=true;if(up.id===id)target=up;else findUpstream(up);});}findUpstream(reviewer);if(!target)return false;
    var sourceAsset=(p.assets||[]).filter(function(a){return a.sourceTodoId===id&&a.webpage;}).slice(-1)[0];
    target.pendingRevision={reason:reason,html:html||(sourceAsset&&(sourceAsset.__deHtml||sourceAsset.webpage)),requestedBy:reviewer.assignee,comments:(reviewer.reviewFeedback||[]).filter(function(f){return f.kind==='comment'&&sourceAsset&&f.assetId===sourceAsset.id;}).map(function(f){return {anchor:f.anchor,quote:f.quote,text:f.commentText||f.text};})};
    reviewer.revisionNotice={sourceId:target.id,expectedVersion:target.delivery.versions.length+1,finished:false};
    if(onAccepted)onAccepted();
    invalidate(p,target,reason);
    if(agent(p,target)){target.delivery.state='waiting';advance(p);refresh(p);}
    return true;
  }
  function status(p,t) {
    if(!p.execution||!t||!t.delivery)return null;
    if(t.coveredByReview&&!t.done)return '并入集中验收';
    return {waiting:'等待上游',queued:'等待资源',ready:'可执行',executing:'执行中',checking:'AI 检查中',handoff:'AI 交接中',review:t.projectAcceptance?'待最终验收':'待确认交付',revision:'待修订',delivered:'已交付'}[t.delivery.state];
  }
  function archiveProject(p){
    var t=finalTodo(p);
    if(!t||p.execution.phase!=='completed'||p.currentUserId!==owner(p)||pendingDeferred(p).length)return false;
    p.execution.phase='archiving';t.delivery.state='checking';
    schedule(p,t,['归档成果与审批记录','释放资源并沉淀项目经验'],function(){
      p.execution.phase='archived';p.execution.released=true;t.delivery.state='delivered';
      p.execution.archive={at:new Date().toISOString(),approvedBy:p.execution.approvedBy,goal:p.projectGoal||p.name,deliveries:todos(p).filter(function(x){return !x.projectAcceptance;}).map(function(x){return {todoId:x.id,version:x.delivery.acceptedVersion,assets:materialAssets(p,[x]).map(function(a){return a.id;})};})};
      if(window.ProjectCreation&&window.ProjectCreation.release)window.ProjectCreation.release(p);
      if(window.ProjectResources&&window.ProjectResources.recordExecution)window.ProjectResources.recordExecution(p.id,p.execution.archive);
      if(window.ProjectChange&&window.ProjectChange.pool){var pool=window.ProjectChange.pool;pool.reservations=pool.reservations.filter(function(r){return r.projectId!==p.id;});pool.version++;}
      p.contextRecords=p.contextRecords||[];p.contextRecords.push({kind:'project-archive',summary:'项目已完成并经负责人确认归档',archive:p.execution.archive});
      event(p,'项目归档完成');
      (p.members||[]).concat(p.agents||[]).forEach(function(m){notify(p,Object.assign({},t,{assignee:m.id}),'项目已完成并归档，材料与记录可追溯。');});
      var ctx=window.TaskView&&window.TaskView.queryContext();if(ctx&&ctx.project===p&&ctx.task.todoId===t.id){preserveReply(ctx);ctx.thread.messages.push({role:'ai',time:'刚刚',blocks:[{p:'项目已归档，全部材料和审批记录已保留。'}]});}
      t.archived=true;
      if(window.leBuddyArchiveCompletedProject)window.leBuddyArchiveCompletedProject(p);
    });return true;
  }
  function materialAssets(p,list){
    var all=todos(p),ids=list.map(function(t){return t.id;});
    list.forEach(function(t){deps(p,t).filter(Boolean).forEach(function(up){if(ids.indexOf(up.id)<0)ids.push(up.id);});});
    list.forEach(function(t){if(t.collaboration&&t.collaboration.artifactSource&&ids.indexOf(t.collaboration.artifactSource)<0)ids.push(t.collaboration.artifactSource);});
    return (p.assets||[]).filter(function(a){
      if(ids.indexOf(a.sourceTodoId)<0)return false;
      var t=all.find(function(t){return t.id===a.sourceTodoId;});
      if(!t)return false;
      if(t.delivery&&(!t.done||t.delivery.state!=='delivered'))return false;
      if(list.length===1&&a.sourceTodoId!==list[0].id){var c=list[0].collaboration||{};if(c.reviewKind&&a.artifactRole!==c.reviewKind)return false;if(c.inputKinds&&c.inputKinds.indexOf(a.kind)<0)return false;}
      return !a.deliveryVersion||!t.delivery||a.deliveryVersion===t.delivery.acceptedVersion;
    });
  }
  function materials(p,list,alreadyShown){
    var assets=materialAssets(p,list).filter(function(a){return !alreadyShown||!alreadyShown.has(a.id);});if(!assets.length)return '';
    return '<section class="execution-materials"><h4>交付材料</h4><div class="tv-gen__grid">'+assets.map(function(a){var author=a.author||'项目成员',member=(p.members||[]).concat(p.agents||[]).find(function(m){return m.name===author;});var authorHtml=member?actorInline(p,member.id,author):esc(author);return '<button class="tv-file" type="button" data-tv-file="'+esc(a.id)+'" data-execution-material="'+esc(a.id)+'"><span class="tv-file__icon"><img src="./assets/icons/'+(a.kind==='image'?'files-file-image-36.svg':a.webpage?'files-file-html-36.svg':a.kind==='sheet'?'files-file-spreadsheet-36.svg':'files-file-txt-36.svg')+'" width="36" height="36" alt=""></span><span class="tv-file__body"><span class="tv-file__name">'+esc(a.name)+'</span><span class="tv-file__meta">'+authorHtml+' · v'+(a.deliveryVersion||1)+'</span></span></button>';}).join('')+'</div></section>';
  }
  function openMaterial(p,id){
    var a=(p.assets||[]).find(function(a){return a.id===id;});if(!a)return;
    var ctx=window.TaskView&&window.TaskView.queryContext();
    if(!ctx||ctx.project!==p){window.leBuddyOpenProject(p);window.ProjectDetail.openTodoById(a.sourceTodoId);}
    if(window.TaskView.openExecutionAsset)window.TaskView.openExecutionAsset(a);
  }
  document.addEventListener('click',function(e){var button=e.target.closest('.map-selection [data-execution-material],.workflow-inspector [data-execution-material]');if(!button)return;var p=(window.leBuddyProjects?window.leBuddyProjects():[]).find(function(p){return (p.assets||[]).some(function(a){return a.id===button.dataset.executionMaterial;});});if(p)openMaterial(p,button.dataset.executionMaterial);});
  window.ExecutionMaterials={markup:materials,assets:materialAssets,archive:archiveProject};
  function banner(p) {
    if(!p.execution)return '';
    var list=todos(p),running=list.filter(function(t){return t.delivery&&['executing','checking','handoff'].indexOf(t.delivery.state)>=0;}),final=finalTodo(p);
    return '<div class="execution-summary"><span>交付进度 <b>'+list.filter(function(t){return t.done&&!t.projectAcceptance;}).length+' / '+list.filter(function(t){return !t.projectAcceptance;}).length+'</b></span><span>'+esc(p.execution.phase==='archived'?'验收通过 · 已归档':p.execution.phase==='acceptance'?'正在完成最终验收':running.length?running.map(function(t){return t.title+' · '+status(p,t);}).join('；'):'按依赖自动推进')+'</span>'+(final&&final.delivery.state==='review'?'<button class="btn btn--ghost btn--sm" data-execution-open="'+esc(final.id)+'">查看最终验收</button>':'')+'</div>';
  }
  function progressLabel(p){if(!supported(p))return '';var list=todos(p).filter(function(t){return !t.projectAcceptance;});return '<small class="execution-map-progress">'+(p.execution&&p.execution.phase==='archived'?'已验收归档':'已交付 '+list.filter(function(t){return t.done||t.status==='done';}).length+'/'+list.length)+'</small>';}
  function mount(container,ctx) {
    if(!container||!ctx||!ctx.task.todoId||!ctx.project.execution)return;
    var p=ctx.project,t=todos(p).find(function(t){return t.id===ctx.task.todoId;});if(!t||!t.delivery)return;
    var d=t.delivery,panel=container.querySelector('.execution-panel');
    var notice=t.revisionNotice,revisionSource=notice&&todos(p).find(function(up){return up.id===notice.sourceId;}),newRevisionResult=false;
    if(notice&&!notice.finished&&revisionSource&&revisionSource.delivery.state==='delivered'&&revisionSource.delivery.acceptedVersion>=notice.expectedVersion&&ready(p,t)){
      if(panel){preserveReply(ctx);panel=null;}
      notice.finished=true;newRevisionResult=true;
    }
    var hasUserReply=ctx.thread.messages.some(function(m){return m.role==='user';}),shownMaterials=new Set();
    // Previous replies keep their cards; only genuinely new versions belong in a later turn.
    ctx.thread.messages.forEach(function(m){if(!m.executionHtml)return;var snapshot=document.createElement('div');snapshot.innerHTML=m.executionHtml;snapshot.querySelectorAll('[data-execution-material]').forEach(function(card){shownMaterials.add(card.dataset.executionMaterial);});});
    var materialHtml=materials(p,t.projectAcceptance?todos(p):[t],shownMaterials);
    if(materialHtml&&t.projectAcceptance&&p.execution.phase==='completed')materialHtml='<details class="execution-material-disclosure"><summary>查看新增交付材料</summary>'+materialHtml+'</details>';
    if(window.ExecutionCollaboration)window.ExecutionCollaboration.attach(ctx);
    var structuredUi=window.StructuredReview?window.StructuredReview.markup(ctx):'';
    var artifactCards=materialHtml+structuredUi;
    if(hasUserReply&&['ready','revision'].includes(d.state)&&!d.error&&!artifactCards){if(panel)panel.remove();return;}
    if(!panel){panel=document.createElement('div');panel.className='tv-msg tv-msg--ai execution-panel';container.appendChild(panel);requestAnimationFrame(function(){var scroller=container.closest('.tv__main');if(scroller)scroller.scrollTop=scroller.scrollHeight;});}
    if(newRevisionResult)panel.dataset.revisionResult=String(notice.expectedVersion);
    var drafts={},focused=panel.contains(document.activeElement)?document.activeElement:null,focusName=focused&&focused.name,start=focused&&focused.selectionStart,finish=focused&&focused.selectionEnd;
    panel.querySelectorAll('[name]').forEach(function(input){drafts[input.name]=input.value;});
    var busy=['checking','executing','handoff'].indexOf(d.state)>=0,version=d.versions[d.versions.length-1],canReview=d.state==='review'&&p.currentUserId===(d.reviewerId||t.assignee);
    panel.toggleAttribute('data-reply-stream-skip',busy||!!(t.dataReview&&t.dataReview.phase==='checking'));
    var html='<div class="tv-msg__col"><div class="tv-agent-identity">'+actorIdentity(p,'project-agent','项目 Agent')+'</div><div class="tv-prose"><p>'+esc(status(p,t))+'</p>';
    var waiting=!ready(p,t),blocked=deps(p,t).filter(function(up){return up&&(!up.done||up.delivery&&up.delivery.state!=='delivered');});
    if(hasUserReply&&!busy)html=html.replace('<p>'+esc(status(p,t))+'</p>','');
    if(waiting){html='<div class="tv-msg__col"><div class="tv-agent-identity">'+actorIdentity(p,'project-agent','项目 Agent')+'</div><div class="tv-prose"><p>正在等待上游完成：</p>'+blocked.map(function(up){var owner=person(p,up.assignee);return '<p><button type="button" class="execution-upstream" data-execution-upstream="'+esc(up.id)+'"><span>'+esc(up.title)+'</span>'+actorInline(p,up.assignee,owner&&owner.name||'负责人')+'</button></p>';}).join('')+'<p>上游交付后即可开始处理。</p>'+(blocked.length&&!t.done&&t.assignee===p.currentUserId?'<div class="execution-review"><button type="button" class="execution-action" data-execution-remind'+(t.reminderPending?' disabled':'')+'><img src="./assets/icons/basic-user-notice-16.svg" width="16" height="16" alt="">催一下上游</button></div>':'');artifactCards='';}
    if(waiting&&notice&&!notice.finished&&revisionSource){
      var sourceDelivery=revisionSource.delivery,working=['executing','checking','handoff'].includes(sourceDelivery.state);
      html='<div class="tv-msg__col"><div class="tv-agent-identity">'+actorIdentity(p,'project-agent','项目 Agent')+'</div><div class="tv-prose"><div class="execution-process" role="status" data-reply-stream-skip>'+(working?'<span class="execution-process__spinner"></span>':'')+actorInline(p,revisionSource.assignee,'上游负责人')+'<span>'+esc(working?(sourceDelivery.stages||[])[sourceDelivery.step]||'正在整理修订结果':'等待上游开始修订')+'</span></div>';
    }
    if(t.coveredByReview&&!t.done){html='<div class="tv-msg__col"><div class="tv-agent-identity">'+actorIdentity(p,'project-agent','项目 Agent')+'</div><div class="tv-prose"><p>新版分享图已并入集中验收，无需单独确认。</p><button class="execution-action" data-execution-open="'+esc(t.coveredByReview)+'">打开集中验收</button>';artifactCards='';}
    if(notice&&panel.dataset.revisionResult===String(notice.expectedVersion))html+='<p>上游已完成修改，请查看新版结果并继续验收。</p>';
    else if(['ready','revision'].includes(d.state)&&!hasUserReply){
      var suggestions=window.ExecutionCollaboration&&window.ExecutionCollaboration.initialBlocks(t)||[];
      var summary=esc(t.conversationIntro||(t.desc||t.description||t.title).split(/[。；]/)[0]+'。');
      html=html.replace('<p>'+esc(status(p,t))+'</p>','<p>'+summary+'</p>'+(suggestions.length?window.DialogueOptions.render(suggestions,function(b){return '<p>'+b.p+'</p>';}):'<p>建议：'+esc(t.acceptanceCriteria||'对照上游成果完成核对，有问题可评论并提出修改意见。')+'</p>'));
    }
    if(busy)html+='<div class="execution-process" role="status" data-reply-stream-skip><span class="execution-process__spinner"></span><span>'+esc((d.stages||[])[d.step]||'整理本次结果')+'</span></div>';
    if(!hasUserReply&&!t.done&&(t.upstreamReminders||[]).length){var reminder=t.upstreamReminders[t.upstreamReminders.length-1];html+='<p class="execution-reminder">'+actorInline(p,reminder.from,reminder.fromName)+' 的催办消息<br>'+esc(reminder.text).replace(/\n/g,'<br>')+'</p>';}
    if(!busy)html+=artifactCards;
    if(canReview&&!t.projectAcceptance&&version)html+='<p>'+esc(version.selection?'已确认选择：'+version.selection.label:'已记录你的完成结果。')+'</p>';
    if(version&&!busy&&d.state==='delivered')html+=(version.assetId?'<button class="btn btn--ghost btn--sm" data-execution-asset="'+esc(version.assetId)+'">查看交付版本</button>':'');
    if(t.projectAcceptance&&d.state==='review'&&!hasUserReply)html+='<p>全部执行任务已完成，请审阅交付材料并确认项目完成；有问题可退回修订。</p>';
    if(canReview){html+=(t.projectAcceptance?'':'<p>这项工作已经完成了吗？确认后我会交接给下游。</p>')+'<div class="execution-review"><button class="execution-action execution-action--primary" type="button" data-execution-approve><img src="./assets/icons/basic-selected-16.svg" width="16" height="16" alt="">'+(t.projectAcceptance?'确认项目完成':'确认完成')+'</button>'+(t.projectAcceptance?'<button class="execution-action" type="button" data-execution-feedback aria-expanded="'+!!d.feedbackOpen+'"><img src="./assets/icons/basic-edit-16.svg" width="16" height="16" alt="">退回修订</button>':'<button class="execution-action" type="button" data-execution-continue><img src="./assets/icons/basic-edit-16.svg" width="16" height="16" alt="">继续处理</button>')+'</div>';if(t.projectAcceptance)html+='<div class="execution-feedback" '+(d.feedbackOpen?'':'hidden')+'><label>问题任务<select name="target">'+todos(p).filter(function(x){return !x.projectAcceptance;}).map(function(x){return '<option value="'+esc(x.id)+'">'+esc(x.title)+'</option>';}).join('')+'</select></label><label>修订意见<textarea name="reason" rows="2" placeholder="说明需要修订的问题"></textarea></label><button class="execution-action" data-execution-reject type="button">确认退回</button></div>';}
    else if(d.state==='review')html+='<p>等待 '+actorInline(p,d.reviewerId||t.assignee,'授权负责人')+' 确认，当前账号无权批准。</p>';
    if(d.state==='delivered')html+='<p class="execution-completed">'+(p.execution.phase==='archived'?'项目已验收归档，成果与经验已沉淀。':t.projectAcceptance?'负责人审批通过，项目已完成。':'交付已通过，版本已归档，下游按依赖自动接续。')+'</p>';
    if(t.projectAcceptance&&p.execution.phase==='completed')html+='<p>项目已完成，是否归档当前项目？</p>'+(p.currentUserId===owner(p)?'<div class="execution-review"><button class="execution-action execution-action--primary" data-execution-archive>归档项目</button><button class="execution-action" data-execution-keep>暂不归档</button></div>':'<p>等待项目负责人确认归档。</p>');
    if(d.error)html+='<p role="alert" class="execution-error">'+esc(d.error)+'</p>';
    html+='</div></div>';
    panel.innerHTML=html;
    if(t.projectAcceptance&&p.execution.phase==='completed'&&!d.archivePromptShown){d.archivePromptShown=true;[100,1200].forEach(function(delay){setTimeout(function(){var scroller=container.closest('.tv__main');if(scroller&&panel.isConnected)scroller.scrollTop=scroller.scrollHeight;},delay);});}
    panel.querySelectorAll('[name]').forEach(function(input){if(Object.prototype.hasOwnProperty.call(drafts,input.name))input.value=drafts[input.name];});
    if(focusName){var next=panel.querySelector('[name="'+focusName+'"]');if(next){next.focus({preventScroll:true});if(next.setSelectionRange&&start!=null)next.setSelectionRange(start,finish);}}
    panel.onclick=function(e){
      var reminderButton=e.target.closest('[data-execution-remind]');if(reminderButton&&!reminderButton.disabled){window.TaskView.submitQuery('催一下上游');return;}
      var upstream=e.target.closest('[data-execution-upstream]');if(upstream){e.stopPropagation();var up=todos(p).find(function(x){return x.id===upstream.dataset.executionUpstream;});window.leBuddyOpenProject(p);if(p.demoV2)window.ProjectDetail.focusDemoNode(up.nodeId);else window.ProjectDetail.focusGeneratedNode(up.nodeId);return;}
      var material=e.target.closest('[data-execution-material]');
      if(material){openMaterial(p,material.dataset.executionMaterial);return;}
      if(e.target.closest('[data-execution-archive]')&&p.currentUserId===owner(p)){window.TaskView.appendUser('归档项目');archiveProject(p);return;}
      if(e.target.closest('[data-execution-keep]')&&p.currentUserId===owner(p)){window.TaskView.appendUser('暂不归档');p.execution.archiveDeferred=true;window.TaskView.appendExecutionReply([{p:'项目保持已完成状态，材料可继续查看，之后可从最终验收待办归档。'}]);return;}
      var asset=e.target.closest('[data-execution-asset]');if(asset){var result=(p.assets||[]).find(function(a){return a.id===asset.dataset.executionAsset;});if(result&&window.TaskView.openExecutionAsset){window.TaskView.openExecutionAsset(result);return;}window.leBuddyOpenProject(p);window.ProjectDetail.openAssetById(asset.dataset.executionAsset);return;}
      if(e.target.closest('[data-execution-approve]')&&canReview){window.TaskView.appendUser(t.projectAcceptance?'确认项目完成':'确认完成');decide(p,t,true);}
      if(e.target.closest('[data-execution-feedback]')){d.feedbackOpen=!d.feedbackOpen;panel.querySelector('.execution-feedback').hidden=!d.feedbackOpen;e.target.closest('[data-execution-feedback]').setAttribute('aria-expanded',String(d.feedbackOpen));}
      if(e.target.closest('[data-execution-continue]')&&canReview&&!t.projectAcceptance){window.TaskView.appendUser('继续处理');d.state='revision';d.error='';t.status='todo';if(version)version.state='rejected';window.TaskView.appendExecutionReply([{p:'好的，继续告诉我需要调整的内容，结果确定后再确认完成。'}]);}
      if(e.target.closest('[data-execution-reject]')){
        var feedback=(panel.querySelector('[name="reason"]')||{}).value;
        if(String(feedback||'').trim()){var target=(panel.querySelector('[name="target"]')||{}).value;window.TaskView.appendUser('退回修订：'+feedback);decide(p,t,false,feedback,target);return;}
        if(!decide(p,t,false,(panel.querySelector('[name="reason"]')||{}).value,(panel.querySelector('[name="target"]')||{}).value)){var reason=panel.querySelector('[name="reason"]');if(reason){reason.setCustomValidity('请填写具体修订问题');reason.reportValidity();reason.oninput=function(){reason.setCustomValidity('');};}}
      }
    };
  }
  document.addEventListener('click',function(e){var b=e.target.closest('[data-execution-open]');if(!b)return;var p=(window.leBuddyProjects?window.leBuddyProjects():[]).find(function(p){return p.execution&&todos(p).some(function(t){return t.id===b.dataset.executionOpen;});});if(p){window.leBuddyOpenProject(p);window.ProjectDetail.openTodoById(b.dataset.executionOpen);}});
  // Keep past replies immutable when a new user turn starts.
  function preserveReply(ctx){
    var container=document.querySelector('#taskView .tv__thread'),panel=container&&container.querySelector('.execution-panel');
    if(!panel||!ctx)return;
    panel.querySelectorAll('.execution-review,.execution-feedback').forEach(function(el){el.remove();});
    panel.querySelectorAll('.execution-process').forEach(function(el){el.textContent='处理过程已记录';});
    panel.querySelectorAll('input,select,textarea').forEach(function(el){el.disabled=true;});
    ctx.thread.messages.push({role:'ai',time:'刚刚',executionHtml:panel.innerHTML});
    panel.classList.remove('execution-panel');panel.classList.add('execution-history');
  }
  Object.defineProperty(window,'__executionPreserveReply',{value:preserveReply});
  window.ProjectExecution={init:init,invalidate:invalidate,supported:supported,handles:handles,remind:remind,recognizesCompletion:recognizesCompletion,resolveCompletion:resolveCompletion,submit:submit,decide:decide,reviseUpstream:reviseUpstream,status:status,mount:mount,banner:banner,progressLabel:progressLabel,ready:ready,deps:deps,todos:todos,isCommitting:function(){return committing;},simulate:function(p,t){return submit(p,t,'模拟成员成果：'+t.title+'。已按完成要求提交可核对的交付依据与关键结论。',true);}};
})();
