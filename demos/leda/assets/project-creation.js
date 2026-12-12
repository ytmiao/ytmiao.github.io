(function () {
  'use strict';
  var catalog = window.ProjectResources.createPlanningPool().resources;
  var phases = ['intake', 'tasks', 'people', 'dependencies', 'review'];
  var labels = ['明确目标', '确认任务', '指定人员', '确认依赖', '检查启动'];
  var serial = 0;
  function esc(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function copy(value) { return JSON.parse(JSON.stringify(value)); }
  function actor() { return window.ProjectChange ? window.ProjectChange.userId() : 'demo-lin'; }
  function actorName(id) { return id === 'demo-yue' ? '岳峰' : '林然'; }
  function init(p) {
    if (!p.creation) p.creation = {phase:'intake', creatorId:actor(), approverId:actor(), generation:0};
    p.creation.mode = 'steps';
    p.creation.dependencyHints = p.creation.dependencyHints || {};
    syncAccount(p);
    return p.creation;
  }
  function syncAccount(p) {
    if (!p.creation) return;
    p.currentUserId = actor() === p.creation.creatorId ? 'new-owner' : actor();
    p.mapOwnerId = p.creation.approverId === p.creation.creatorId ? 'new-owner' : p.creation.approverId;
    var me = (p.members || []).find(function (m) { return m.id === 'new-owner'; });
    if (me) me.name = actorName(p.creation.creatorId);
  }
  function people(p) {
    var seen = {};
    return catalog.concat(p.members || [], p.agents || [], p.agentPool || []).filter(function (r) {
      if (seen[r.id]) return false; seen[r.id] = true; return true;
    }).map(function (r) { return Object.assign({}, r, {name:r.id === 'new-owner' ? actorName(p.creation.creatorId) + '（项目发起人）' : r.name}); });
  }
  function ownerName(p, id) { var r = people(p).find(function (x) { return x.id === id; }); return r ? r.name : '待指定'; }
  function nodes(p) { return p.generatedPlan ? p.generatedPlan.nodes : []; }
  function taskSignature(p) { return JSON.stringify(nodes(p).map(function (n) { return [n.id,n.title,n.output,n.acceptance]; })); }
  function peopleSignature(p) { return JSON.stringify(nodes(p).map(function (n) { return [n.id,n.ownerId,n.reviewerId]; })); }
  function dependencySignature(p) { return JSON.stringify(nodes(p).map(function (n) { return [n.id,(n.dependsOn || []).slice().sort()]; })); }
  function confirmed(p, key) { return !(p.creation[key+'Pending']||[]).length && p.creation[key + 'Baseline'] === ({tasks:taskSignature,people:peopleSignature,dependencies:dependencySignature}[key])(p); }
  function baselineRows(c,key) { try{return JSON.parse(c[key+'Baseline']||'[]');}catch(_){return [];} }
  function uniqueIds(ids,p) {return Array.from(new Set(ids)).filter(function(id){return nodes(p).some(function(n){return n.id===id;});});}
  function confirmationItems(p,key) {
    var c=p.creation,ids=c[key+'Pending'];
    return c[key+'Baseline']&&ids&&ids.length?nodes(p).filter(function(n){return ids.indexOf(n.id)>=0;}):nodes(p);
  }
  function syncTaskImpact(p) {
    var c=p.creation,old=baselineRows(c,'tasks'),changedIds=[];
    nodes(p).forEach(function(n){var before=old.find(function(row){return row[0]===n.id;});
      // A rename updates labels everywhere, but does not change assignment or handoff intent.
      if(!before||before[2]!==n.output||before[3]!==n.acceptance)changedIds.push(n.id);
      n.dependsOn=(n.dependsOn||[]).filter(function(id){return id!==n.id&&nodes(p).some(function(up){return up.id===id;});});
    });
    personSuggestions(p);
    if(c.dependenciesBaseline)dependencySuggestions(p,false);
    ['people','dependencies'].forEach(function(key){
      if(!c[key+'Baseline'])return;
      var previous=baselineRows(c,key),affected=(c[key+'Pending']||[]).concat(changedIds);
      nodes(p).forEach(function(n){var before=previous.find(function(row){return row[0]===n.id;});
        if(!before||JSON.stringify(before.slice(1))!==JSON.stringify(key==='people'?[n.ownerId,n.reviewerId]:[(n.dependsOn||[]).slice().sort()]))affected.push(n.id);
      });
      if(key==='dependencies'){
        // Recheck the changed deliverable's handoffs, including downstream joins.
        var downstream=changedIds.slice(),grew=true;
        while(grew){grew=false;nodes(p).forEach(function(n){if(downstream.indexOf(n.id)<0&&(n.dependsOn||[]).some(function(id){return downstream.indexOf(id)>=0;})){downstream.push(n.id);grew=true;}});}
        affected=affected.concat(downstream);
      }
      c[key+'Pending']=uniqueIds(affected,p);
      c.impactDetails=c.impactDetails||{};
      var details=c.impactDetails[key]||{},nextDetails={};
      c[key+'Pending'].forEach(function(id){
        var n=nodes(p).find(function(item){return item.id===id;}),taskBefore=old.find(function(row){return row[0]===id;}),before=previous.find(function(row){return row[0]===id;}),changes=[],kept=[];
        function titleOf(taskId){var current=nodes(p).find(function(item){return item.id===taskId;}),past=old.find(function(row){return row[0]===taskId;});return current?current.title:past?past[1]:'已移除任务';}
        if(!taskBefore)changes.push('新增任务');
        else {if(taskBefore[2]!==n.output)changes.push('交付物已更新');if(taskBefore[3]!==n.acceptance)changes.push('完成标准已更新');}
        if(key==='people'){
          if(!before)kept.push('已沿用或填入建议分工，请确认');
          else {['ownerId','reviewerId'].forEach(function(field,index){var label=index?'验收人':'负责人';if(before[index+1]===n[field])kept.push(label+'保留');else changes.push(label+'：'+ownerName(p,before[index+1])+' → '+ownerName(p,n[field]));});}
        }else{
          var previousDeps=before?before[1]:[],currentDeps=n.dependsOn||[],added=currentDeps.filter(function(up){return previousDeps.indexOf(up)<0;}),removed=previousDeps.filter(function(up){return currentDeps.indexOf(up)<0;});
          if(removed.length)changes.push('移除前置：'+removed.map(titleOf).join('、'));
          if(added.length)changes.push('新增前置：'+added.map(titleOf).join('、'));
          if(before&&!added.length&&!removed.length)kept.push('原依赖关系保留');
          if(!changes.length)changes.push('上游交付有调整，需复核交接');
        }
        if(!changes.length&&details[id])nextDetails[id]=details[id];
        else nextDetails[id]={changes:changes.length?changes:['任务内容有调整，需复核分工'],kept:kept};
      });
      c.impactDetails[key]=nextDetails;
      if(!c[key+'Pending'].length)c[key+'Baseline']=(key==='people'?peopleSignature:dependencySignature)(p);
    });
  }
  function impactSummary(p,key) {
    var c=p.creation,items=confirmationItems(p,key);
    if(!c[key+'Baseline']||!(c[key+'Pending']||[]).length)return '';
    var retained=nodes(p).length-items.length;
    return '<div class="creation-impact-summary"><b>本次仅复核 '+items.length+' 项</b><span>'+(retained?'其余 '+retained+' 项沿用已确认内容。':'')+'已保留已有人员选择和手动连线调整。</span></div>';
  }
  function impactNote(p,key,n) {
    if(!(p.creation[key+'Pending']||[]).includes(n.id))return '';
    var detail=p.creation.impactDetails&&p.creation.impactDetails[key]&&p.creation.impactDetails[key][n.id];
    if(!detail)detail={changes:['任务内容有调整，需复核'+(key==='people'?'分工':'交接')],kept:[]};
    var changes=detail.changes.filter(function(text){return !/^(负责人：|验收人：|新增前置：|移除前置：)/.test(text);}),kept=[],before=baselineRows(p.creation,key).find(function(row){return row[0]===n.id;});
    if(key==='people'){
      if(!before)kept=detail.kept;
      else ['ownerId','reviewerId'].forEach(function(field,index){var label=index?'验收人':'负责人';if(before[index+1]===n[field])kept.push(label+'保留');else changes.push(label+'：'+ownerName(p,before[index+1])+' → '+ownerName(p,n[field]));});
    }else{
      function titleOf(id){var item=nodes(p).find(function(up){return up.id===id;});if(!item)(p.creation.transcript||[]).slice().reverse().some(function(turn){item=(turn.nodes||[]).find(function(up){return up.id===id;});return !!item;});return item?item.title:'已移除任务';}
      var previous=before?before[1]:[],current=n.dependsOn||[],added=current.filter(function(id){return previous.indexOf(id)<0;}),removed=previous.filter(function(id){return current.indexOf(id)<0;});
      if(added.length)changes.push('新增前置：'+added.map(titleOf).join('、'));
      if(removed.length)changes.push('移除前置：'+removed.map(titleOf).join('、'));
      if(before&&!added.length&&!removed.length)kept.push('原依赖关系保留');
    }
    if(!changes.length)changes.push('任务关联已更新，需复核');
    return '<div class="creation-impact-note"><span class="creation-impact-badge">待复核</span><span>'+esc(changes.join('；'))+'</span>'+(kept.length?'<small>'+esc(kept.join('，'))+'</small>':'')+'</div>';
  }
  function nextConfirmation(p) {
    var c=p.creation;
    c.phase=!confirmed(p,'people')?'people':!confirmed(p,'dependencies')?'dependencies':'review';
    c.showMapEditor=false;
  }
  function tasksError(p) {
    if (!nodes(p).length) return '请先添加至少一项任务。';
    return nodes(p).some(function (n) { return !n.title.trim() || !n.output.trim() || !n.acceptance.trim(); }) ? '请补全每项任务的名称、交付物和完成标准。' : '';
  }
  function peopleError(p) {
    var available = people(p);
    return nodes(p).some(function (n) { return !available.some(function (r) { return r.id === n.ownerId; }) || !available.some(function (r) { return r.id === n.reviewerId && r.type === 'human'; }); }) ? '请为每项任务指定负责人和人工验收人，未分配的任务可留在草稿中。' : '';
  }
  function dependencyError(items) {
    var byId = {}, visiting = {}, done = {};
    items.forEach(function (n) { byId[n.id] = n; });
    function visit(id) {
      if (!byId[id] || visiting[id]) return false;
      if (done[id]) return true;
      visiting[id] = true;
      if (!(byId[id].dependsOn || []).every(visit)) return false;
      visiting[id] = false; done[id] = true; return true;
    }
    return items.every(function (n) { return visit(n.id); }) ? '' : '依赖存在循环或引用了已移除的任务，请调整后再确认。';
  }
  function recalculate(p) {
    var error = tasksError(p) || peopleError(p) || dependencyError(nodes(p));
    p.creation.analysis = {error:error, onTime:true, finishAt:p.projectBrief.due || '未设置', resources:people(p).filter(function (r) { return nodes(p).some(function (n) { return n.ownerId === r.id; }); })};
    return p.creation.analysis;
  }
  function stepperHtml() { return ''; }
  function archiveCurrent(p,status) {
    var c=init(p),turn=c.currentTurn;
    if(!turn)return c.lastArchivedId;
    c.transcript=c.transcript||[];
    var record={id:'creation-turn-'+Date.now()+'-'+(++serial),phase:turn.phase,user:turn.user,message:turn.message,error:c.error||c.chatError||'',proposal:c.chatProposal&&c.chatProposal.summary,status:status||'updated',goal:p.projectGoal,brief:copy(p.projectBrief||{}),nodes:copy(nodes(p)),at:Date.now()};
    c.transcript.push(record);c.currentTurn=null;c.lastArchivedId=record.id;
    return record.id;
  }
  function markArchived(p,id,status) {var item=(p.creation.transcript||[]).find(function(t){return t.id===id;});if(item)item.status=status;}
  function personSuggestions(p) {
    var available=people(p);
    nodes(p).forEach(function(n){
      if(n.personSuggestionApplied)return;
      var suggestion=/视频/.test(n.title)?available.find(function(r){return r.id==='creation-video-agent';}):available.find(function(r){return r.id===n.suggestedOwnerId;});
      if(!suggestion)suggestion=available.find(function(r){return r.role===n.suggestedRole;})||available.find(function(r){return r.id==='new-owner';});
      if(!n.ownerId&&suggestion)n.ownerId=suggestion.id;
      if(!n.reviewerId)n.reviewerId='new-owner';
      n.personSuggestionApplied=true;
    });
  }
  function dependencySuggestions(p,replace) {
    var items=nodes(p),hints=p.creation.dependencyHints||{};
    items.forEach(function(n,index){
      if(replace&&p.creation.dependenciesBaseline&&(p.creation.dependenciesPending||[]).length&&p.creation.dependenciesPending.indexOf(n.id)<0)return;
      if(n.dependencySuggestionApplied&&!replace)return;
      var suggested=(hints[n.id]||[]).filter(function(id){return id!==n.id&&items.some(function(up){return up.id===id;});});
      if(!Object.prototype.hasOwnProperty.call(hints,n.id)&&index>0){
        var previous=items.slice(0,index),input=previous.slice().reverse().find(function(up){return /资料|需求|收集|输入|方案/.test(up.title);});
        if(/检查|验收|审核|交付|汇总|复盘/.test(n.title))suggested=previous.map(function(up){return up.id;});
        else if(input)suggested=[input.id];
      }
      var old=(n.dependsOn||[]).slice();
      if(replace||!old.length)n.dependsOn=suggested;
      if(dependencyError(items))n.dependsOn=old;
      n.dependencySuggestionApplied=true;
    });
  }
  function historicalCard(p,record) {
    var items=record.nodes||[],byId={};items.forEach(function(n){byId[n.id]=n;});
    var content='';
    if(record.phase==='clarify')content='<dl class="creation-history-facts"><dt>目标</dt><dd>'+esc(record.goal)+'</dd><dt>范围</dt><dd>'+esc(record.brief.scope)+'</dd><dt>完成标准</dt><dd>'+esc(record.brief.success)+'</dd></dl>';
    else if(record.phase==='tasks')content=items.map(function(n,i){return '<div class="creation-history-task"><span>'+(i+1)+'</span><div><b>'+esc(n.title||'待命名任务')+'</b><p>交付：'+esc(n.output||'待补充')+'</p><small>完成标准：'+esc(n.acceptance||'待补充')+'</small></div></div>';}).join('');
    else if(record.phase==='people')content='<div class="creation-history-assignment-head"><span>任务</span><span>负责人</span><span>验收人</span></div>'+items.map(function(n){return '<div class="creation-history-assignment-row"><b>'+esc(n.title)+'</b><span>'+esc(ownerName(p,n.ownerId))+'</span><span>'+esc(ownerName(p,n.reviewerId))+'</span></div>';}).join('');
    else if(record.phase==='dependencies'||record.phase==='review')content=items.map(function(n){return '<div class="creation-history-dependency"><b>'+esc(n.title)+'</b><p>'+esc((n.dependsOn||[]).length?'等待 '+n.dependsOn.map(function(id){return byId[id]?byId[id].title:'已移除任务';}).join('、'):'可以独立开始')+'</p></div>';}).join('');
    if(record.proposal)content+='<p class="creation-history-proposal">修改建议：'+esc(record.proposal)+'</p>';
    var title=record.phase==='clarify'?'目标与范围':record.phase==='tasks'?'任务节点':record.phase==='people'?'人员分工':record.phase==='dependencies'?'依赖与交接':'协作地图与启动';
    var status=record.status==='confirmed'?'已确认':record.status==='modified'?'修改已确认':'已调整';
    return '<details class="creation-history-card" data-creation-record="'+record.id+'"'+((p.creation.openRecords||[]).indexOf(record.id)>=0?' open':'')+'><summary><span class="creation-history-card-title">'+title+'</span><small>'+status+'</small><span>展开回看</span></summary><div class="creation-history-card-body">'+content+'<footer><button type="button" class="btn btn--ghost btn--sm" data-creation-action="revise-record:'+record.id+'">'+(p.generatedPlan&&p.generatedPlan.status==='published'?'在地图中调整':'修改这一步')+'</button><small>查看时保留确认时的内容；修改会保留其余分工与任务。</small></footer></div></details>';
  }
  function historyHtml(p) {
    return (p.creation.transcript||[]).map(function(record){
      var card=record.phase!=='intake'?historicalCard(p,record):'';
      return '<section class="creation-past-turn">'+(record.user?'<article class="tv-msg tv-msg--user creation-user-turn"><div class="tv-msg__col"><p class="tv-msg__bubble">'+esc(record.user)+'</p></div></article>':'')+'<article class="tv-msg tv-msg--ai creation-agent-turn"><div class="tv-msg__col"><div class="tv-agent-identity"><img src="./assets/figma-final/agent-02.png" width="20" height="20" alt=""><strong>项目 Agent</strong></div><p class="creation-agent-copy">'+record.message+'</p>'+card+(record.error?'<p class="creation-inline-note">'+esc(record.error)+'</p>':'')+'</div></article></section>';
    }).join('');
  }
  function historyPageHtml(p) {return '<section class="creation-conversation creation-history-page"><header class="creation-thread-head"><span>项目创建记录</span><button type="button" data-creation-action="close-history">返回协作地图</button></header>'+historyHtml(p)+'</section>';}
  function conversationShell(p, message, body, actions) {
    var c=init(p),phase=c.phase,label=phase==='intake'||phase==='clarify'?'目标与范围':labels[phases.indexOf(phase)]||'启动确认';
    var utterance=c.lastMessage||p.projectNarrative||'';
    c.currentTurn={phase:phase,user:utterance,message:message};
    return '<section class="creation-conversation" data-creation-phase="'+phase+'"><header class="creation-thread-head"><span>项目创建</span><small>'+esc(label)+'</small><button type="button" data-creation-action="hold">保存草稿</button></header>'+historyHtml(p)+'<section class="creation-current" aria-label="当前待确认内容">'+(utterance?'<article class="tv-msg tv-msg--user creation-user-turn"><div class="tv-msg__col"><p class="tv-msg__bubble">'+esc(utterance)+'</p></div></article>':'')+'<article class="tv-msg tv-msg--ai creation-agent-turn"><div class="tv-msg__col"><div class="tv-agent-identity"><img src="./assets/figma-final/agent-02.png" width="20" height="20" alt=""><strong>项目 Agent</strong></div><p class="creation-agent-copy">'+message+'</p>'+body+(c.error?'<p class="creation-error" role="alert">'+esc(c.error)+'</p>':'')+(c.removed?'<p class="creation-inline-note">已移除任务。<button type="button" data-creation-action="undo-remove">撤销</button></p>':'')+(actions?'<div class="creation-reply-actions">'+actions+'</div>':'')+(c.savedAt?'<p class="creation-inline-note" role="status">草稿已保存，可稍后继续。</p>':'')+'</div></article></section></section>';
  }
  function initialHtml(p) {
    return conversationShell(p,'这个项目想完成什么？把目标、背景或已有资料告诉我，我会先整理范围，再和你逐步确认任务与分工。','<div class="creation-start-examples"><button type="button" data-creation-action="sample-prompt">试试：准备一套客户培训材料</button></div><p class="creation-inline-note">从下方对话框开始，已有资料可通过对话框附件补充。</p>','');
  }

  function begin(p, hooks) {
    var c = init(p);archiveCurrent(p);c.scrollToCurrent=true;c.phase = 'clarify'; c.error = ''; c.held = false; c.chatProposal = null; c.goalConfirmed = false;
    hooks.render();
  }
  function goalFields(p) {
    var c=p.creation,missing=!p.projectBrief.scope?'scope':!p.projectBrief.success?'success':'',fields=[['goal','目标',p.projectGoal],['scope','范围',p.projectBrief.scope],['success','完成标准',p.projectBrief.success]];
    return '<dl class="creation-goal-facts">'+fields.map(function(f){var editing=c.goalEditing||missing===f[0];return '<div><dt>'+f[1]+'</dt><dd>'+(editing?'<input name="'+f[0]+'" aria-label="'+f[1]+'" value="'+esc(f[2])+'" placeholder="'+(f[0]==='scope'?'这次要做什么，哪些不包含':'交付达到什么结果算完成')+'" required>':'<span>'+esc(f[2]||'待补充')+'</span><input type="hidden" name="'+f[0]+'" value="'+esc(f[2])+'">')+'</dd></div>';}).join('')+'</dl><input type="hidden" name="due" value="'+esc(p.projectBrief.due)+'">';
  }
  function clarifyHtml(p) {
    var missing=!p.projectBrief.scope?'这次具体要做什么，哪些内容不包含？':!p.projectBrief.success?'交付需要达到什么标准，才算完成？':'';
    var body='<form class="creation-goal-card" data-creation-clarify><header><b>项目目标</b><button type="button" data-creation-action="edit-goal">'+(p.creation.goalEditing?'收起编辑':'编辑')+'</button></header>'+goalFields(p)+'<footer><button type="submit" name="manual" value="yes" class="btn btn--ghost btn--sm">手动拆任务</button><button type="submit" class="btn btn--primary btn--sm">'+(missing?'补充并继续':'确认目标，拆解任务')+'</button></footer></form>';
    return conversationShell(p,missing?'我先整理了这些信息，还需要确认：<strong>'+missing+'</strong>':'我理解的目标和边界如下。确认后，我会先拆成几块任务，人员和依赖稍后再定。',body,'');
  }

  function prepare(p) {
    var c = p.creation;
    nodes(p).forEach(function (n) {
      var r = catalog.find(function (x) { return x.id === n.ownerId; });
      c.dependencyHints[n.id] = (n.dependsOn || []).slice();
      n.suggestedRole = r ? r.role : '业务执行'; n.suggestedOwnerId = n.ownerId;
      n.ownerId = ''; n.reviewerId = 'new-owner'; n.dependsOn = [];
      delete n.startAt; delete n.dueAt; delete n.startOffset; delete n.endOffset;
    });
    p.generatedPlan.source = '根据已确认目标拆解任务 · 本地模板演示';
  }
  function clarify(p, form, hooks, manual,utterance) {
    if (!form.reportValidity()) return;
    var values = new FormData(form), c = init(p);
    var recordId=archiveCurrent(p);c.scrollToCurrent=true;
    var oldGoal = p.projectGoal, oldScope = p.projectBrief.scope, oldSuccess = p.projectBrief.success;
    p.projectGoal = String(values.get('goal') || '').trim();
    ['scope','success','due'].forEach(function (key) { p.projectBrief[key] = String(values.get(key) || '').trim(); });
    if(!p.projectGoal||!p.projectBrief.scope||!p.projectBrief.success){c.error='还需要补充'+(!p.projectGoal?'项目目标':!p.projectBrief.scope?'本次范围':'完成标准')+'，再继续拆解任务。';hooks.render();return;}
    if (oldGoal !== p.projectGoal || oldScope !== p.projectBrief.scope || oldSuccess !== p.projectBrief.success) c.tasksBaseline = null;
    c.goalConfirmed = true; c.error = ''; c.phase = 'tasks'; c.generation++;
    markArchived(p,recordId,'confirmed');
    c.lastMessage=utterance||(manual?'目标确认了，我来手动拆任务。':'目标和范围没问题，先拆解任务。');
    if (!p.generatedPlan) {
      if (manual) p.generatedPlan = {id:'manual-plan-' + Date.now(), version:1, status:'draft', nodes:[], events:[]};
      else { hooks.generate(); prepare(p); }
    }
    hooks.render();
  }
  function inputField(n, key, label, multiline) {
    return '<label>' + label + (multiline ? '<textarea rows="2"' : '<input') + ' data-creation-node-field="' + key + '" data-node-id="' + esc(n.id) + '"' + (multiline ? '>' + esc(n[key]) + '</textarea>' : ' value="' + esc(n[key]) + '">') + '</label>';
  }
  function taskCards(p) {
    var c=p.creation;
    return '<div class="creation-ui-card creation-task-list"><header><b>建议的任务节点</b><span>'+nodes(p).length+' 项</span></header>'+nodes(p).map(function(n,i){var editing=c.editingTaskId===n.id;return '<article class="creation-task-row" data-task-row="'+esc(n.id)+'"><div class="creation-task-summary"><span class="creation-row-number">'+(i+1)+'</span><div><b>'+esc(n.title||'新增任务')+'</b><p>'+esc(n.output||'待补充交付物')+'</p></div><button type="button" data-creation-action="edit-task:'+esc(n.id)+'" aria-label="编辑任务 '+esc(n.title)+'">'+(editing?'收起':'编辑')+'</button><button type="button" class="creation-remove" data-creation-action="remove:'+esc(n.id)+'" aria-label="移除任务 '+esc(n.title)+'">×</button></div>'+(editing?'<div class="creation-inline-editor">'+inputField(n,'title','任务名称')+inputField(n,'output','交付物')+inputField(n,'acceptance','完成标准')+'</div>':'<small class="creation-task-criteria">完成标准：'+esc(n.acceptance||'待补充')+'</small>')+'</article>';}).join('')+'<button type="button" class="creation-add-row" data-creation-action="add-task">＋ 添加任务</button></div>';
  }

  function personSelect(p,n,key,label,humanOnly) {
    return '<label>' + label + '<select data-creation-node-field="' + key + '" data-node-id="' + esc(n.id) + '"><option value="">待指定</option>' + people(p).filter(function (r) { return !humanOnly || r.type === 'human'; }).map(function (r) { return '<option value="' + esc(r.id) + '"' + (n[key] === r.id ? ' selected' : '') + '>' + esc(r.name) + (r.type === 'agent' ? ' · Agent' : '') + '</option>'; }).join('') + '</select></label>';
  }
  function peopleCards(p) {
    return '<div class="creation-ui-card creation-assignment"><header><b>任务分工</b><span>建议已填入 · 可修改</span></header>'+impactSummary(p,'people')+'<div class="creation-assignment-head"><span>任务</span><span>负责人</span><span>验收人</span></div>'+confirmationItems(p,'people').map(function(n){return '<article class="creation-assignment-row"><div><b>'+esc(n.title)+'</b><small>建议角色：'+esc(n.suggestedRole||'业务执行')+'</small>'+impactNote(p,'people',n)+'</div>'+personSelect(p,n,'ownerId','负责人',false)+personSelect(p,n,'reviewerId','验收人',true)+'</article>';}).join('')+'</div>';
  }

  function dependencyCards(p) {
    var c=p.creation;
    return '<div class="creation-ui-card creation-links"><header><b>任务交接</b><button type="button" data-creation-action="suggest-dependencies">重新填入建议</button></header>'+impactSummary(p,'dependencies')+confirmationItems(p,'dependencies').map(function(n){var deps=(n.dependsOn||[]).map(function(id){return nodes(p).find(function(up){return up.id===id;});}).filter(Boolean),hints=(c.dependencyHints[n.id]||[]).map(function(id){return nodes(p).find(function(up){return up.id===id;});}).filter(Boolean),editing=c.dependencyFocus===n.id;return '<article class="creation-link-row"><div class="creation-link-summary"><b>'+esc(n.title)+'</b><span>'+esc(deps.length?'等待 '+deps.map(function(up){return up.title;}).join('、'):'可以独立开始')+'</span><button type="button" data-creation-action="edit-dependencies:'+esc(n.id)+'">'+(editing?'收起':'调整')+'</button></div>'+impactNote(p,'dependencies',n)+(!deps.length&&hints.length?'<p class="creation-link-hint">建议等待：'+esc(hints.map(function(up){return up.title;}).join('、'))+'</p>':'')+(editing?'<fieldset class="creation-link-options"><legend>选择前置任务</legend>'+nodes(p).filter(function(up){return up.id!==n.id;}).map(function(up){return '<label><input type="checkbox" data-creation-dep="'+esc(up.id)+'" data-node-id="'+esc(n.id)+'"'+((n.dependsOn||[]).indexOf(up.id)>=0?' checked':'')+'><span>'+esc(up.title)+'<small>交接：'+esc(up.output)+'</small></span></label>';}).join('')+'</fieldset>':'')+'</article>';}).join('')+'</div>';
  }

  function summaryHtml(p) {
    return '<div class="creation-launch-summary"><span>✓ '+nodes(p).length+' 项任务</span><span>✓ 分工已确认</span><span>✓ 依赖已确认</span></div><details class="creation-launch-settings"><summary>查看目标与启动设置</summary><p>'+esc(p.projectGoal)+'</p><p>范围：'+esc(p.projectBrief.scope)+'</p><p>完成标准：'+esc(p.projectBrief.success)+'</p><label>期望完成日期<input type="date" data-creation-field="due" value="'+esc(p.projectBrief.due)+'"></label><label>决策负责人<select data-creation-field="approver"><option value="demo-lin"'+(p.creation.approverId==='demo-lin'?' selected':'')+'>林然</option><option value="demo-yue"'+(p.creation.approverId==='demo-yue'?' selected':'')+'>岳峰</option></select></label></details>';
  }
  function chatHtml(p) {
    var c=init(p),proposal=c.chatProposal;
    return (c.chatError?'<p class="creation-error" role="alert">'+esc(c.chatError)+'</p>':'')+(proposal?'<article class="creation-ui-card creation-chat-preview" aria-label="修改建议预览"><header><b>建议这样调整</b><span>待你确认</span></header><p>'+esc(proposal.summary)+'</p><small>'+esc(proposal.impact)+'</small><footer><button type="button" class="btn btn--ghost btn--sm" data-creation-action="chat-cancel">取消</button><button type="button" class="btn btn--primary btn--sm" data-creation-action="chat-apply">确认修改</button></footer></article>':'')+(p.mapEditMode?'<p class="creation-inline-note">也可以在下方对话框描述修改；我会先给出建议，确认后再写入地图草稿。</p>':'');
  }
  function stageHtml(p,mapHtml) {
    var c=init(p),phase=c.phase,body='',message='',actions='';
    if(phase==='tasks'){message='我先拆成了这些任务。看看是否符合预期，可以直接编辑，也可以在下方告诉我怎么调整。';body=taskCards(p);actions='<button type="button" class="btn btn--ghost btn--sm" data-creation-action="step-intake">调整目标</button><button type="button" class="btn btn--primary btn--sm" data-creation-action="confirm-tasks">任务没问题，继续</button>';}
    else if(phase==='people'){message='任务已确认。我已填入建议的负责人和验收人，你只需要修改不同意的部分，再确认分工。';body=peopleCards(p);actions='<button type="button" class="btn btn--ghost btn--sm" data-creation-action="step-tasks">调整任务</button><button type="button" class="btn btn--primary btn--sm" data-creation-action="confirm-people">确认分工，继续</button>';}
    else if(phase==='dependencies'){message='分工已确认。我已填入建议的前后置关系，区分可以独立开始的任务和需要等待的交接。你只需要调整不同意的部分，再确认生成地图。';body=dependencyCards(p);actions='<button type="button" class="btn btn--ghost btn--sm" data-creation-action="step-people">调整分工</button><button type="button" class="btn btn--primary btn--sm" data-creation-action="confirm-dependencies">确认依赖，生成地图</button>';}
    else{message=phase==='pending'?'已经提交负责人确认，批准前不会启动执行。':'地图已按确认的任务、分工和依赖生成。检查一下，确认后就可以启动项目。';body=summaryHtml(p)+'<section class="creation-map-review '+(c.showMapEditor?'is-map-editing':'is-map-preview')+'"><header><b>协作地图</b><button type="button" data-creation-action="toggle-map-editor">'+(c.showMapEditor?'收起编辑':'调整地图')+'</button></header>'+mapHtml()+'</section>';if(phase==='pending')body=body.replace(/<(input|select|textarea|button)\b/g,'<$1 disabled');actions=phase==='pending'&&actor()!==c.approverId?'':'<button type="button" class="btn btn--ghost btn--sm" data-creation-action="step-dependencies">调整依赖</button><button type="button" class="btn btn--primary btn--sm" data-new-plan-publish>'+(actor()===c.approverId?'确认并启动项目':'提交负责人确认')+'</button>';}
    if((phase==='people'||phase==='dependencies')&&c[phase+'Baseline']&&(c[phase+'Pending']||[]).length){var pendingCount=confirmationItems(p,phase).length;message='任务修改已同步，请确认卡片中标出的受影响内容。';}
    if(phase==='review'&&c.tasksBaseline&&c.lastTaskEditSkipped)message='任务修改已同步到地图，原有分工和依赖确认继续有效，可以直接检查并启动。';
    return conversationShell(p,message,body+chatHtml(p),actions);
  }

  function remember(p) {
    try {
      localStorage.setItem('leda-project-draft-' + p.id, JSON.stringify({id:p.id,name:p.name,projectGoal:p.projectGoal,projectNarrative:p.projectNarrative,projectBrief:p.projectBrief,intakeFiles:p.intakeFiles,generatedPlan:p.generatedPlan,creation:p.creation}));
    } catch (_) { p.creation.error = '浏览器存储不可用，草稿仍保留在当前页面，请勿关闭。'; }
  }
  function restore(p) {
    try { var saved = JSON.parse(localStorage.getItem('leda-project-draft-' + p.id) || 'null'); if (saved && saved.creation && (!saved.generatedPlan || saved.generatedPlan.status === 'draft')) { ['projectGoal','projectNarrative','projectBrief','intakeFiles','generatedPlan','creation'].forEach(function (key) { p[key] = saved[key]; }); init(p); } } catch (_) {}
  }
  function savedDrafts() {
    var drafts = [];
    try { Object.keys(localStorage).filter(function (key) { return key.indexOf('leda-project-draft-') === 0; }).forEach(function (key) { var saved = JSON.parse(localStorage.getItem(key)); if (saved && saved.creation && saved.creation.creatorId === actor() && (!saved.generatedPlan || saved.generatedPlan.status === 'draft')) drafts.push({id:saved.id,name:saved.name,newExperience:true,tasks:[],createdAt:saved.creation.savedAt,lastActiveAt:saved.creation.savedAt}); }); } catch (_) {}
    return drafts;
  }
  function changed(p, kind) {
    p.creation.error = ''; p.creation.chatProposal = null; p.mapRevisionPreview = null;
    if (p.generatedPlan.status !== 'published' && phases.indexOf(p.creation.phase) > phases.indexOf(kind)) p.creation.phase = kind;
  }
  function newNode(title) { return {id:'step-node-' + Date.now() + '-' + (++serial),title:title || '',output:'',acceptance:'',ownerId:'',reviewerId:'new-owner',dependsOn:[],suggestedRole:'业务执行'}; }
  function action(p, name, root, hooks,utterance) {
    var c = init(p), error = '',recordId;
    if(c.phase==='pending'&&name!=='hold')return;
    if(/^(confirm-|chat-apply|chat-cancel|step-|revise-record:)/.test(name)){recordId=archiveCurrent(p);c.scrollToCurrent=true;}
    c.error = '';c.chatError='';
    if(name==='open-history')c.historyOpen=true;
    if(name==='close-history')c.historyOpen=false;
    if(name.indexOf('revise-record:')===0){
      var original=(c.transcript||[]).find(function(t){return t.id===name.slice(14);});
      if(original){
        c.openRecords=(c.openRecords||[]).filter(function(id){return id!==original.id;});c.historyOpen=false;
        if(p.generatedPlan&&p.generatedPlan.status==='published'){p.mapEditSnapshot=JSON.stringify(nodes(p));p.mapEditMode=true;c.lastMessage='我想调整之前确认的内容。';}
        else{c.phase=original.phase;c.lastMessage='我想修改之前确认的'+(original.phase==='clarify'?'目标与范围':labels[phases.indexOf(original.phase)]||'内容')+'。';if(original.phase==='clarify')c.goalEditing=true;}
      }
    }
    if(name==='edit-goal'){
      if(c.goalEditing){var editingForm=root.querySelector('[data-creation-clarify]');if(editingForm){var editingValues=new FormData(editingForm);p.projectGoal=String(editingValues.get('goal')||'').trim();['scope','success','due'].forEach(function(key){p.projectBrief[key]=String(editingValues.get(key)||'').trim();});c.tasksBaseline=null;}}
      c.goalEditing=!c.goalEditing;
    }
    if(name.indexOf('edit-task:')===0)c.editingTaskId=c.editingTaskId===name.slice(10)?null:name.slice(10);
    if(name.indexOf('edit-dependencies:')===0)c.dependencyFocus=c.dependencyFocus===name.slice(18)?null:name.slice(18);
    if(name==='toggle-map-editor')c.showMapEditor=!c.showMapEditor;
    if(name==='sample-prompt'){if(window.leBuddyOpenComposer)window.leBuddyOpenComposer('我们计划为新客户准备一套产品培训材料。本次范围包括操作指南、课件、演示视频和常见问题清单，不包含产品开发。成功标准是材料内容准确、操作可复现，通过审核后交付。');return;}
    if (name === 'edit') c.phase = 'intake';
    if (name.indexOf('step-') === 0) {
      var phase = name.slice(5);
      if (phase === 'intake') c.phase = 'clarify';
      else if (phase === 'tasks' && p.generatedPlan) c.phase = phase;
      else if (phase === 'people' && confirmed(p,'tasks')) c.phase = phase;
      else if (phase === 'dependencies' && confirmed(p,'tasks') && confirmed(p,'people')) c.phase = phase;
    }
    if (name === 'confirm-tasks') { error = tasksError(p); if (!error) { var revisiting=!!c.tasksBaseline;syncTaskImpact(p);c.tasksBaseline = taskSignature(p);nextConfirmation(p);c.lastTaskEditSkipped=revisiting&&c.phase==='review';markArchived(p,recordId,'confirmed'); } }
    if (name === 'confirm-people') { error = !confirmed(p,'tasks') ? '任务已改变，请先重新确认任务。' : peopleError(p); if (!error) { c.peoplePending=[];c.peopleBaseline = peopleSignature(p);dependencySuggestions(p,false);nextConfirmation(p);markArchived(p,recordId,'confirmed'); } }
    if (name === 'confirm-dependencies') { error = !confirmed(p,'tasks') || !confirmed(p,'people') ? '任务或人员已改变，请先确认。' : dependencyError(nodes(p)); if (!error) { c.dependenciesPending=[];c.dependenciesBaseline = dependencySignature(p);c.phase = 'review';markArchived(p,recordId,'confirmed'); } }
    if (name === 'suggest-dependencies') {
      dependencySuggestions(p,true);
      changed(p,'dependencies');
    }
    if (name === 'add-task') { var added=newNode('');nodes(p).push(added);c.editingTaskId=added.id;changed(p,'tasks'); }
    if (name.indexOf('remove:') === 0) {
      c.removed = {before:copy(nodes(p)),id:name.slice(7)};
      p.generatedPlan.nodes = nodes(p).filter(function (n) { return n.id !== name.slice(7); });
      nodes(p).forEach(function (n) { n.dependsOn = (n.dependsOn || []).filter(function (id) { return id !== name.slice(7); }); }); changed(p,'tasks');
      c.removed.after = JSON.stringify(nodes(p));
    }
    if (name === 'undo-remove' && c.removed) { if(c.removed.after!==JSON.stringify(nodes(p)))error='草稿已继续修改，无法整体撤销；可手动重新添加任务。';else{p.generatedPlan.nodes = c.removed.before; c.removed = null; changed(p,'tasks');} }
    if (name === 'hold') {
      var narrative = root.querySelector('[data-project-narrative]'), goalForm = root.querySelector('[data-creation-clarify]');
      if (narrative) p.projectNarrative = narrative.value;
      if (goalForm) { var goalData = new FormData(goalForm); p.projectGoal = String(goalData.get('goal') || '').trim(); ['scope','success','due'].forEach(function (key) { p.projectBrief[key] = String(goalData.get(key) || '').trim(); }); }
      c.savedAt = Date.now(); remember(p);
    }
    if (name === 'chat-cancel') c.chatProposal = null;
    if (name === 'chat-apply' && c.chatProposal) {
      var proposal = c.chatProposal;
      if (JSON.stringify(nodes(p)) !== proposal.base) error = '草稿已改变，请重新生成修改建议。';
      else { p.generatedPlan.nodes = proposal.after; changed(p,proposal.kind); c.chatDraft = ''; c.chatError = ''; }
      c.chatProposal = null;
    }
    if (error) c.error = error;
    if(name==='confirm-tasks'&&!error)c.lastMessage=utterance||(c.phase==='review'?'确认任务修改，更新地图。':'任务已确认，继续检查受影响的内容。');
    if(name==='confirm-people'&&!error)c.lastMessage=utterance||(c.phase==='review'?'分工已确认，更新地图。':'分工确认了，接着看看依赖关系。');
    if(name==='confirm-dependencies'&&!error)c.lastMessage=utterance||'依赖关系确认了，生成协作地图。';
    if(name==='chat-apply'&&!error){markArchived(p,recordId,'modified');c.lastMessage=utterance||'按这个建议修改，其他内容保留。';var incomplete=nodes(p).find(function(n){return !n.output||!n.acceptance;});if(incomplete)c.editingTaskId=incomplete.id;}
    if(c.savedAt)remember(p);
    hooks.render();
    if(name==='hold'&&window.leBuddyToast)window.leBuddyToast(c.error||'草稿已保存，可从左侧项目继续');
  }
  function change(p, e, hooks) {
    var field = e.target.closest('[data-creation-node-field]'), dep = e.target.closest('[data-creation-dep]');
    if (!field && !dep) return false;
    if (!p.generatedPlan || p.creation.phase === 'pending') return true;
    var n = nodes(p).find(function (item) { return item.id === (field || dep).getAttribute('data-node-id'); });
    if (!n) return true;
    var oldPhase = p.creation.phase;
    if (field) { var key = field.getAttribute('data-creation-node-field'); n[key] = field.value.trim();if(key==='ownerId'||key==='reviewerId')n.personSuggestionApplied=true;changed(p,key === 'ownerId' || key === 'reviewerId' ? 'people' : 'tasks'); }
    else {
      var before = (n.dependsOn || []).slice(), id = dep.getAttribute('data-creation-dep');
      n.dependsOn = before.filter(function (up) { return up !== id; }); if (dep.checked) n.dependsOn.push(id);
      var error = dependencyError(nodes(p));
      if (error) { n.dependsOn = before; p.creation.error = error; } else {n.dependencySuggestionApplied=true;changed(p,'dependencies');}
    }
    if(p.creation.savedAt)remember(p);
    if(field&&key!=='ownerId'&&key!=='reviewerId'&&oldPhase===p.creation.phase)return true;
    hooks.render(); return true;
  }
  function field(p,key,value,hooks) { if (p.creation.phase === 'pending') return; if (key === 'approver') { p.creation.approverId = value; syncAccount(p); } else p.projectBrief[key] = value; p.creation.error = ''; hooks.render(); }
  function submitConversation(p,text,hooks) {
    var c=init(p);archiveCurrent(p);c.scrollToCurrent=true;c.lastMessage=text;c.error='';
    var confirming=!/不确认|不能确认|确认不了|还没|还要|还需要|先别|不要|不对|但是|不过|之前|[?？]|吗/.test(text)&&/^(确认|确定|好的?$|没问题|符合预期|继续|就这样|可以|目标没问题|任务(?:节点)?没问题|分工没问题|人员没问题|依赖(?:关系)?没问题)/.test(text);
    if(c.phase==='pending'){c.error='正在等待负责人确认，执行任务尚未启动。';hooks.render();return;}
    if(c.chatProposal&&/^(确认(?:修改|应用)?[。！!]?|按这个修改|应用修改)$/.test(text)){action(p,'chat-apply',document.getElementById('projectView'),hooks,text);return;}
    if(c.chatProposal&&/^(取消|取消修改)$/.test(text)){action(p,'chat-cancel',document.getElementById('projectView'),hooks,text);return;}
    if(c.phase==='clarify'){
      var values={goal:p.projectGoal,scope:p.projectBrief.scope,success:p.projectBrief.success,due:p.projectBrief.due};
      [['goal','(?:项目)?目标'],['scope','(?:本次)?范围'],['success','(?:完成|成功|验收)标准'],['due','(?:期望完成|完成|截止)日期']].forEach(function(row){var match=text.match(new RegExp('(?:^|[；;\\n])'+row[1]+'[：:]\\s*([^；;\\n]+)'));if(match)values[row[0]]=match[1].trim();});
      p.projectGoal=values.goal;p.projectBrief.scope=values.scope;p.projectBrief.success=values.success;p.projectBrief.due=values.due;
      if(confirming&&values.goal&&values.scope&&values.success){var form=document.createElement('form');Object.keys(values).forEach(function(key){var input=document.createElement('input');input.name=key;input.value=values[key];form.appendChild(input);});clarify(p,form,hooks,false,text);return;}
      hooks.render();return;
    }
    if(confirming&&c.phase==='review'){hooks.publish();return;}
    if(confirming&&['tasks','people','dependencies'].indexOf(c.phase)>=0){action(p,'confirm-'+c.phase,document.getElementById('projectView'),hooks,text);return;}
    if(c.phase==='dependencies'&&/^(填入|采用|使用).*建议/.test(text)){action(p,'suggest-dependencies',document.getElementById('projectView'),hooks,text);return;}
    var chatForm=document.createElement('form'),message=document.createElement('input');message.name='message';message.value=text;chatForm.appendChild(message);propose(p,chatForm,hooks);
  }
  function propose(p, form, hooks) {
    var c = init(p), text = String(new FormData(form).get('message') || '').trim(), after = copy(nodes(p));
    c.chatDraft = text; c.chatError = ''; c.chatProposal = null;
    var quoted = Array.from(text.matchAll(/[“「"]([^”」"]+)[”」"]/g)).map(function (m) { return m[1]; });
    var kind = 'tasks', summary = '', error = '';
    function find(title) { var matches = after.filter(function (n) { return n.title === title; }); if (matches.length !== 1) { error = '请使用唯一且完整的任务名称，避免修改错误对象。'; return null; } return matches[0]; }
    if (!text) error = '请先描述想调整的内容。';
    else if (/^(新增|添加)/.test(text) && quoted.length === 1) { after.push(newNode(quoted[0])); summary = '新增「' + quoted[0] + '」，负责人、交付物和完成标准待你补充。'; }
    else if (/^(删除|移除)/.test(text) && quoted.length === 1) { var removed = find(quoted[0]); if (removed) { after = after.filter(function (n) { return n.id !== removed.id; }); after.forEach(function (n) { n.dependsOn = (n.dependsOn || []).filter(function (id) { return id !== removed.id; }); }); summary = '移除「' + removed.title + '」及关联依赖，其他任务保留。'; } }
    else if (/拆分|拆成/.test(text) && quoted.length >= 3) {
      var split = find(quoted[0]);
      if (split) { var children = quoted.slice(1).map(function (title) { var n = newNode(title); n.dependsOn = (split.dependsOn || []).slice();n.ownerId=split.ownerId;n.reviewerId=split.reviewerId;n.personSuggestionApplied=split.personSuggestionApplied;n.dependencySuggestionApplied=true; return n; }); after.splice.apply(after,[after.indexOf(split),1].concat(children)); after.forEach(function (n) { if ((n.dependsOn || []).indexOf(split.id) >= 0) n.dependsOn = n.dependsOn.filter(function (id) { return id !== split.id; }).concat(children.map(function (ch) { return ch.id; })); }); summary = '将「' + split.title + '」拆为 ' + children.map(function (n) { return '「' + n.title + '」'; }).join('、') + '。新任务需补充分工与交付，下游等待这些任务完成。'; }
    } else if (/合并/.test(text) && quoted.length === 3) {
      var first = find(quoted[0]), second = find(quoted[1]);
      if (first && second && first.id !== second.id) { var merged = newNode(quoted[2]), ids = [first.id,second.id];merged.ownerId=first.ownerId;merged.reviewerId=first.reviewerId;merged.personSuggestionApplied=first.personSuggestionApplied;merged.dependencySuggestionApplied=true; merged.dependsOn = Array.from(new Set((first.dependsOn || []).concat(second.dependsOn || []).filter(function (id) { return ids.indexOf(id) < 0; }))); after = after.filter(function (n) { return ids.indexOf(n.id) < 0; }); after.push(merged); after.forEach(function (n) { n.dependsOn = Array.from(new Set((n.dependsOn || []).map(function (id) { return ids.indexOf(id) >= 0 ? merged.id : id; }))); }); summary = '合并为「' + merged.title + '」，原上下游关系保留，交付与人员需重新确认。'; }
    } else if (/负责人/.test(text) && quoted.length === 2) {
      var assigned = find(quoted[0]), candidate = people(p).filter(function (r) { return r.name.replace('（项目发起人）','') === quoted[1] || quoted[1] === '我' && r.id === 'new-owner'; });
      if (assigned && candidate.length === 1) { assigned.ownerId = candidate[0].id; kind = 'people'; summary = '建议将「' + assigned.title + '」负责人改为「' + candidate[0].name + '」，确认后应用。'; } else error = error || '没有找到该人员，请从负责人列表选择。';
    } else if (/依赖/.test(text) && quoted.length === 2) {
      var target = find(quoted[0]), up = find(quoted[1]);
      if (target && up) { target.dependsOn = (target.dependsOn || []).filter(function (id) { return id !== up.id; }); if (!/取消|移除/.test(text)) target.dependsOn.push(up.id); kind = 'dependencies'; summary = /取消|移除/.test(text) ? '取消「' + target.title + '」对「' + up.title + '」的依赖。' : '「' + target.title + '」等待「' + up.title + '」交付后开始。'; }
    } else if (/改为|改名|重命名/.test(text) && quoted.length === 2) { var renamed = find(quoted[0]); if (renamed) { renamed.title = quoted[1]; summary = '将「' + quoted[0] + '」改为「' + quoted[1] + '」，分工、交付与依赖保留。'; } }
    else error = '请参考示例语句，把任务名称放在引号内；也可以直接手动编辑。';
    if (!error && !summary) error = '没有形成有效修改，请检查任务名称。';
    if (!error) error = dependencyError(after);
    if (!error && kind !== 'tasks' && p.generatedPlan.status !== 'published' && (!confirmed(p,'tasks') || kind === 'dependencies' && !confirmed(p,'people'))) error = '请先确认任务与人员，再调整后续分工或依赖。';
    if (error) c.chatError = error;
    else c.chatProposal = {base:JSON.stringify(nodes(p)),after:after,kind:kind,summary:summary,impact:p.mapEditMode ? '先应用到地图草稿，查看变更影响并发布新版本后才影响执行。' : '仅调整相关内容，受影响步骤需重新确认；尚未派发任务。'};
    hooks.render();
  }
  function approve(p) {
    var c = init(p); c.error = '';
    if (['review','pending'].indexOf(c.phase) < 0 || !c.goalConfirmed || !confirmed(p,'tasks') || !confirmed(p,'people') || !confirmed(p,'dependencies')) { c.error = '任务、人员或依赖已改变，请返回对应步骤重新确认。'; return false; }
    var error = recalculate(p).error;
    if (error) { c.error = error; return false; }
    var recordId=archiveCurrent(p);markArchived(p,recordId,'confirmed');
    if (actor() !== c.approverId) {
      c.phase = 'pending'; c.todoId = 'creation-decision-' + p.id;
      if (!(p.todos || []).some(function (t) { return t.id === c.todoId; })) p.todos.push({id:c.todoId,title:'确认项目创建方案：' + p.name,assignee:c.approverId,status:'todo',createdAt:Date.now(),desc:'审阅已分别确认的任务、人员和依赖，确认后启动。',creationDecision:true});
      if (window.leBuddyRefreshWorkbench) window.leBuddyRefreshWorkbench(); return false;
    }
    people(p).filter(function (r) { return r.type === 'human' && nodes(p).some(function (n) { return n.ownerId === r.id || n.reviewerId === r.id; }); }).forEach(function (r) { if (!p.members.some(function (m) { return m.id === r.id; })) p.members.push({id:r.id,name:r.name,type:'human',role:r.role || '项目协作者'}); });
    c.phase = 'published'; p.generatedPlan.approvedBy = actorName(actor());
    c.transcript=c.transcript||[];c.transcript.push({id:'creation-start-'+Date.now()+'-'+(++serial),phase:'published',user:c.lastMessage||'确认并启动项目',message:'项目已启动，任务将按确认的分工和依赖推进。创建时的对话和确认记录已保留。',goal:p.projectGoal,brief:copy(p.projectBrief),nodes:copy(nodes(p)),status:'confirmed',at:Date.now()});
    (p.todos || []).filter(function (t) { return t.creationDecision; }).forEach(function (t) { t.status = 'done'; });
    try { localStorage.removeItem('leda-project-draft-' + p.id); } catch (_) {}
    return true;
  }
  function pendingActions() { return (window.leBuddyProjects ? window.leBuddyProjects() : []).filter(function (p) { return p.creation && p.creation.phase === 'pending' && p.creation.approverId === actor(); }).map(function (p) { return {project:p,id:p.creation.todoId,type:'todo',title:'确认项目创建方案：' + p.name,description:'任务、人员和依赖已分别确认，等待你批准启动。',reason:'你是该项目的决策负责人。',source:'项目创建方案',priority:'高',attentionRank:-1}; }); }
  window.ProjectCreation = {init:init,begin:begin,syncAccount:syncAccount,catalog:catalog,stepperHtml:stepperHtml,initialHtml:initialHtml,clarifyHtml:clarifyHtml,clarify:clarify,stageHtml:stageHtml,chatHtml:chatHtml,submitConversation:submitConversation,propose:propose,action:action,change:change,field:field,changed:changed,restore:restore,savedDrafts:savedDrafts,approve:approve,recalculate:recalculate,pendingActions:pendingActions,dependencyError:dependencyError,historyPageHtml:historyPageHtml,reviewerFieldHtml:function(p,n){return personSelect(p,n,'reviewerId','验收人',true);},processHtml:function(p){return clarifyHtml(p);},reviewHtml:function(){return '';},clarificationRecordHtml:function(){return '';},followUpHtml:function(){return '';},release:function(){}};
})();
