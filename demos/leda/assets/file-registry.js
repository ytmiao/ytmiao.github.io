(function () {
  'use strict';
  // Views retain the original asset object; handoff metadata never copies file content.
  function todos(p) { return window.ProjectExecution ? window.ProjectExecution.todos(p) : p.todos || []; }
  function source(p, f) { return todos(p).find(function(t){return t.id === f.sourceTodoId;}); }
  function formal(p, f) {
    var t = source(p, f), d = t && t.delivery;
    return !!(f.formalDelivery || d && d.versions.some(function(v){return v.number === f.deliveryVersion && (v.handedOffAt || v.imported || v.state==='accepted'&&(t.done || d.state === 'delivered'));}));
  }
  function deliveries(p) {
    var groups = Object.create(null);
    (p.assets || []).filter(function(f){return f.metadataVisibility !== 'hidden' && formal(p,f);}).forEach(function(f){
      var key = (f.sourceTodoId || f.id) + ':' + (f.artifactRole || 'main');
      (groups[key] || (groups[key] = [])).push(f);
    });
    return Object.keys(groups).map(function(key){
      var versions = groups[key].sort(function(a,b){return (b.deliveryVersion || 1)-(a.deliveryVersion || 1);}), f = versions[0], t = source(p,f);
      var receivers = todos(p).filter(function(next){return next !== t && window.ProjectExecution && window.ProjectExecution.deps(p,next).indexOf(t)>=0;});
      var reviewers=receivers.filter(function(next){var c=next.collaboration||{},member=(p.agents||[]).find(function(m){return m.id===next.assignee;});return !member&&!/agent/.test(next.assignee||'')&&(!c.reviewKind||c.reviewKind===f.artifactRole)&&(!c.inputKinds||c.inputKinds.indexOf(f.kind)>=0);});
      var records=(p.deliveryReviews||[]).filter(function(r){return r.assetId===f.id&&r.version===f.deliveryVersion&&r.state==='accepted';});
      var approved=records.some(function(r){return r.final;})||(reviewers.length?reviewers.every(function(next){return records.some(function(r){return r.reviewerTodoId===next.id;});}):records.length>0);
      var revising=t&&t.delivery&&t.delivery.state==='revision'||(p.deliveryReviews||[]).some(function(r){return r.assetId===f.id&&r.version===f.deliveryVersion&&r.state==='revoked';});
      return {file:f, versions:versions, source:t, status:revising?'修订中':approved?'已通过':'待下游验收', receivers:receivers, acceptanceRecords:records};
    });
  }
  function taskFiles(ctx) {
    var seen = Object.create(null), task = ctx.task || {}, p = ctx.project || {}, files = [];
    var threadFiles=(ctx.thread || {}).outputs || [];
    threadFiles.concat((p.assets || []).filter(function(f){return task.todoId && f.sourceTodoId === task.todoId || task.id && f.taskId === task.id;})).forEach(function(f){if(!seen[f.id]){seen[f.id]=true;files.push(f);}});
    var lineages=threadFiles.filter(function(f){return f.executionResult&&f.sourceTodoId;}).map(function(f){return f.sourceTodoId+':'+(f.artifactRole||'main');});
    (p.assets||[]).forEach(function(f){var key=f.sourceTodoId+':'+(f.artifactRole||'main');if(f.executionResult&&f.sourceTodoId&&lineages.indexOf(key)>=0&&!seen[f.id]){seen[f.id]=true;files.push(f);}});
    var groups = Object.create(null), standalone = [];
    files.forEach(function(f){
      if(!f.executionResult || !f.sourceTodoId){standalone.push(f);return;}
      var key=f.sourceTodoId+':'+(f.artifactRole||'main');
      (groups[key]||(groups[key]=[])).push(f);
    });
    Object.keys(groups).forEach(function(key){
      var versions=groups[key].sort(function(a,b){return (a.deliveryVersion||1)-(b.deliveryVersion||1);}),latest=versions[versions.length-1];
      var history=versions.map(function(file,index){
        var snapshot=Object.assign({},file);delete snapshot.versions;delete snapshot.__deHtml;delete snapshot.__deComments;
        return {id:file.id+'-history',version:file.deliveryVersion||index+1,name:file.name,size:file.size||'',time:file.time||'刚刚',note:file.revisionNote|| (index?'修订交付':'首次交付'),current:file.id===latest.id,snapshot:snapshot,webpage:file.webpage,previewUrl:file.previewUrl};
      }).sort(function(a,b){return b.version-a.version;});
      standalone.push(Object.assign({},latest,{versions:history}));
    });
    return standalone;
  }
  function category(p,f){if(formal(p,f))return 'delivery';if(f.fileCategory)return f.fileCategory;return f.type==='upload'||f.type==='external'?'reference':'process';}
  function references(p){return (p.assets||[]).filter(function(f){return f.metadataVisibility!=='hidden'&&category(p,f)==='reference';});}
  function mine(record, id) {
    var f=record.file, p=record.project, t=p && source(p,f);
    var owner=f.ownerId || f.uploaderId || f.creatorId || t && t.assignee || record.ownerId;
    if(owner==='new-owner' && p && p.creation)owner=p.creation.creatorId;
    return owner === id;
  }
  var personalSamples = Object.create(null);
  function samples(id) {
    if(!personalSamples[id])personalSamples[id]=[
      {id:'personal-'+id+'-brief',name:'客户访谈笔记.md',kind:'md',type:'upload',ownerId:id,time:'今天 09:30',size:'2 KB',content:'客户访谈笔记\n\n客户希望减少跨团队交接时的信息遗漏。\n重点需求：明确负责人、集中查看交付物、及时提醒待确认事项。\n下一步：整理培训材料，安排一次试用回访。'},
      {id:'personal-'+id+'-summary',name:'本周工作总结.md',kind:'md',type:'gen',ownerId:id,time:'今天 10:20',size:'1 KB',content:'本周工作总结\n\n已完成：整理客户反馈、确认协作方案、核对培训素材。\n待推进：培训资料评审、试用回访安排。\n关注事项：设计资源排期与材料交付时间。'},
      {id:'personal-'+id+'-image',name:'协作方案参考图.png',kind:'image',type:'upload',ownerId:id,time:'昨天 16:45',size:'186 KB',previewUrl:'./assets/collaboration-map-preview.png'}
    ];
    var project=(window.leBuddyProjects?window.leBuddyProjects():[]).find(function(p){return p.demoV2;});
    if(project&&!personalSamples[id].some(function(f){return f.sampleProjectId;})){
      personalSamples[id].push({id:'personal-'+id+'-project-review',name:'首页内容评审意见.md',kind:'md',type:'gen',ownerId:id,time:'今天 11:10',size:'2 KB',sampleProjectId:project.id,content:'首页内容评审意见\n\n主标题突出团队协作价值，副标题补充人与 Agent 的分工关系。\n行动按钮保持清晰，移动端避免文案遮挡主要视觉。'});
      personalSamples[id].push({id:'personal-'+id+'-project-reference',name:'品牌表达参考.md',kind:'md',type:'upload',ownerId:id,time:'昨天 14:20',size:'1 KB',sampleProjectId:project.id,content:'品牌表达参考\n\n语气：简洁、可信、具有协作感。\n核心表达：让团队与 Agent 一起把事情做完。\n避免：夸张承诺、过度技术化的介绍。'});
    }
    return personalSamples[id].map(function(file){if(file.content&&!file.previewLines)file.previewLines=file.content.split('\n').filter(Boolean).map(function(line,i){return {t:i?'p':'h',v:line};});return {file:file,project:file.sampleProjectId&&project,ownerId:id,scope:file.sampleProjectId||'personal',open:function(){
      var task={id:'personal-file-task-'+file.id,name:file.name,creatorId:id,status:'done',agent:'个人助手',filePreviewOnly:true,previewFiles:[file]};
      window.leBuddyOpenTask(null,task);
      var ctx=window.TaskView.queryContext();
      if(ctx){if(!ctx.thread.outputs.some(function(f){return f.id===file.id;}))ctx.thread.outputs.push(file);window.TaskView.openOutput(file.id);}
    }};});
  }
  var searchResults=Object.create(null);
  function deletedKey(){return 'leda:personal-deleted:v1:'+(window.ProjectChange?window.ProjectChange.userId():'demo-lin');}
  function personalDeleted(id){try{return JSON.parse(localStorage.getItem(deletedKey())||'[]').indexOf(id)>=0;}catch(_){return false;}}
  function deletePersonal(ids){try{var list=JSON.parse(localStorage.getItem(deletedKey())||'[]');localStorage.setItem(deletedKey(),JSON.stringify(Array.from(new Set(list.concat(ids)))));return true;}catch(_){return false;}}
  function search(text) {
    var query=text.replace(/^(?:请|帮我)?\s*(?:搜索|查找|搜一下|找一下|搜)\s*/,'').replace(/(?:相关的)?(?:文件|内容|资料)$/,'').trim();
    var results=[],seen=Object.create(null),actor=window.ProjectChange?window.ProjectChange.userId():'demo-lin';
    function add(key,result){result.resultKey=actor+':'+key;result.actor=actor;results.push(result);}
    (window.leBuddyWorkspaceFiles ? window.leBuddyWorkspaceFiles() : []).forEach(function(r){if(!seen[r.file.id]){seen[r.file.id]=true;add('personal:'+r.file.id,{title:r.file.name,text:[r.file.name,r.file.content,r.file.text].join(' '),file:r.file,personal:true,open:r.open});}});
    (window.leBuddyProjects ? window.leBuddyProjects() : []).forEach(function(p){
      var id=window.ProjectChange?window.ProjectChange.userId():'demo-lin';
      if(!(p.members||[]).some(function(m){return m.id===id;})&&p.currentUserId!==id)return;
      add('project:'+p.id,{title:p.name,text:JSON.stringify(p.brief||p.projectBrief||{})+' '+p.name,project:p,open:function(){window.leBuddyOpenProject(p);}});
      (p.assets||[]).filter(function(f){return f.metadataVisibility!=='hidden'&&!seen[f.id];}).forEach(function(f){seen[f.id]=true;add('asset:'+p.id+':'+f.id,{title:f.name,text:[f.name,f.content,f.text].join(' '),project:p,file:f,open:function(){window.leBuddyOpenProject(p);window.ProjectDetail.openAssetById(f.id);}});});
      todos(p).forEach(function(t){add('todo:'+p.id+':'+t.id,{title:t.title,text:[t.title,t.desc,t.description,t.completionSummary].join(' '),project:p,open:function(){window.leBuddyOpenProject(p);window.ProjectDetail.openTodoById(t.id);}});});
    });
    var matches=results.filter(function(r){return !query||r.text.toLowerCase().indexOf(query.toLowerCase())>=0;}).slice(0,20);
    matches.forEach(function(r){searchResults[r.resultKey]=r;});return matches;
  }
  function openSearchResult(key){
    var r=searchResults[key],id=window.ProjectChange?window.ProjectChange.userId():'demo-lin';
    if(!r){try{r=searchResults[decodeURIComponent(key)];}catch(_){return false;}}
    if(!r||r.actor!==id||r.file&&r.file.metadataVisibility==='hidden'||r.personal&&personalDeleted(r.file.id))return false;
    if(r.project&&(!(window.leBuddyProjects?window.leBuddyProjects():[]).includes(r.project)||!(r.project.members||[]).some(function(m){return m.id===id;})&&r.project.currentUserId!==id))return false;
    r.open();return true;
  }
  document.addEventListener('click',function(e){var b=e.target.closest('[data-global-search-result]');if(b&&!openSearchResult(b.dataset.globalSearchResult)&&window.leBuddyToast)window.leBuddyToast('该结果已不可访问，请重新搜索');});
  window.FileRegistry = {deliveries:deliveries, formal:formal, category:category, references:references, taskFiles:taskFiles, mine:mine, samples:samples, search:search, openSearchResult:openSearchResult, personalDeleted:personalDeleted, deletePersonal:deletePersonal};
})();
