/* Dynamic orchestration graph demo. All actions and outputs are local simulations. */
(function () {
  'use strict';

  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
  function agentAvatar(name) {
    var avatars = {
      '入口 Agent':'conversation-avatar-ca01.png',
      '编排 Agent':'conversation-avatar-ca02.png',
      '数据分析 Agent':'conversation-avatar-ca03.png',
      '资料研究 Agent':'conversation-avatar-ca04.png',
      '报告撰写 Agent':'conversation-avatar-ca05.png',
      '质量核对 Agent':'conversation-avatar-ca07.png',
      '交付 Agent':'conversation-avatar-cm04.png'
    };
    return avatars[name] || 'conversation-avatar-ca02.png';
  }
  var agents = [
    { id:'data', name:'数据分析 Agent', job:'整理数据口径与趋势' },
    { id:'research', name:'资料研究 Agent', job:'核对背景与约束' },
    { id:'writer', name:'报告撰写 Agent', job:'整合可阅读的结果' },
    { id:'review', name:'质量核对 Agent', job:'检查遗漏与依据' }
  ];
  var tools = [
    { id:'sales', name:'销售数据连接器', scope:'只读：近 7 天销售记录' },
    { id:'team', name:'团队消息工具', scope:'发送前预览并确认，不自动发布' }
  ];
  var agentProfiles = {
    '入口 Agent':{role:'理解用户意图并选择处理路径',mode:'自主判断，必要时交给编排 Agent',output:'任务目标、复杂度判断与路由结论',skills:['意图识别','需求澄清','复杂度判断','上下文摘要'],external:[]},
    '编排 Agent':{role:'拆解复杂任务并协调多个 Agent',mode:'按依赖关系调度，支持并行与局部重排',output:'执行计划、依赖关系和统一结果',skills:['任务拆解','依赖分析','并行编排','执行调整'],external:[{name:'Agent 能力目录',scope:'读取可用 Agent、Skill 与能力边界'}]},
    '数据分析 Agent':{role:'建立数据口径并识别趋势与异常',mode:'受编排 Agent 调度，读取权限按任务申请',output:'分析维度、数据限制与结论摘要',skills:['指标分析','数据清洗','趋势识别','异常检测'],external:[{id:'sales',name:'销售数据连接器',scope:'只读：近 7 天销售记录'}]},
    '资料研究 Agent':{role:'补充背景、约束与可核验依据',mode:'受编排 Agent 调度，优先使用只读来源',output:'研究摘要、限制条件与来源说明',skills:['背景研究','约束核对','来源整理','信息归纳'],external:[{name:'项目知识库',scope:'只读检索项目资料与已有文档'}]},
    '报告撰写 Agent':{role:'把多分支结果组织成统一交付稿',mode:'等待必需分支后汇总，不独立改变事实结论',output:'结构化报告、摘要与行动建议',skills:['结构化写作','结果归纳','行动提取','受众适配'],external:[{name:'生成物文档编辑器',scope:'创建和更新任务生成物'}]},
    '质量核对 Agent':{role:'核对事实边界、遗漏项和交付格式',mode:'在汇总后执行，问题回传给相关节点',output:'核对意见、风险标记与修订建议',skills:['事实核对','一致性检查','格式审校','风险标记'],external:[{name:'文档比对工具',scope:'比对生成物版本与任务要求'}]},
    '交付 Agent':{role:'准备外部交付内容并控制发送边界',mode:'发送前必须预览并获得用户确认',output:'发送预览、接收范围与交付状态',skills:['交付整理','渠道适配','接收范围核对'],external:[{id:'team',name:'团队消息工具',scope:'发送前预览并确认，不自动发布'}]}
  };
  var timers = new WeakMap();
  var hosts = new WeakMap();

  function route(q) {
    var data = /销售|客户|CRM|数据|增长|分析|趋势/.test(q);
    var writing = /周报|报告|总结|方案|整理|撰写/.test(q);
    var share = /发到|发送|团队群|群里|同步给|发布/.test(q);
    var analyzeData = /分析数据/.test(q);
    var competitorAnalysis = /竞品分析|分析竞品|竞争对手分析|分析竞争对手/.test(q);
    var complex = analyzeData || (!competitorAnalysis && ((data && writing) || (writing && share) || (/[，,]|并且|同时|然后|另外/.test(q) && q.length > 28)));
    return { complex:complex, data:data, share:share, reason:complex ? '包含不同职责和交付步骤，需要拆分、协调并核对结果。' : '目标和交付物单一，入口 Agent 可以直接处理。' };
  }
  function now() { return new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',second:'2-digit'}); }
  function event(step,message) { if (!step) return; (step.events || (step.events=[])).push({ at:now(), message:message }); }
  function stepBy(s,id) { return s.steps.filter(function(x){return x.id===id;})[0]; }
  function log(s,message,stepId) { s.history.push({ v:s.version,at:now(),message:message }); event(stepBy(s,stepId || 'plan') || stepBy(s,'route'),message); }

  function steps(s) {
    if(!s.decision.complex)return[{ id:'direct',lane:'direct',actor:'入口 Agent',title:'处理任务',input:s.currentQuery,output:'',status:'queued',events:[{at:now(),message:'已接收任务，准备处理'}] }];
    var list = [{ id:'route', lane:'route', actor:'入口 Agent', title:'理解与判断', input:s.currentQuery, output:'', status:'queued', events:[{at:now(),message:'已接收任务，准备判断'}] }];
    list.push({ id:'plan', lane:'plan', actor:'编排 Agent', title:'拆解与编排', input:'入口判断、目标、交付物和约束', output:'', status:'queued', deps:['route'], events:[{at:now(),message:'等待入口 Agent 的判断结果'}] });
    var branchIds=[];
    s.selectedAgents.filter(function(id){return id!=='writer'&&id!=='review';}).forEach(function(id){
      var a=agents.filter(function(x){return x.id===id;})[0]; branchIds.push(id);
      list.push({ id:id,lane:'parallel',actor:a.name,title:a.job,input:s.currentQuery,output:'',status:'queued',requires:id==='data'?'sales':'',deps:['plan'],events:[] });
    });
    list.push({ id:'merge',lane:'merge',actor:s.selectedAgents.indexOf('writer')>-1?'报告撰写 Agent':'编排 Agent',title:'汇总交付',input:'所有并行步骤的输出与原始目标',output:'',status:'queued',deps:branchIds,events:[] });
    if (s.selectedAgents.indexOf('review')>-1) list.push({ id:'review',lane:'review',actor:'质量核对 Agent',title:'核对结果',input:'交付稿、证据与用户要求',output:'',status:'queued',deps:['merge'],events:[] });
    if (s.tools.some(function(t){return t.id==='team';})) list.push({ id:'deliver',lane:'delivery',actor:'交付 Agent',title:'准备团队同步',input:'最终报告与接收范围',output:'',status:'queued',requires:'team',deps:[s.selectedAgents.indexOf('review')>-1?'review':(s.decision.complex?'merge':'direct')],events:[] });
    return list;
  }
  function plan(query) {
    var decision=route(query);
    var chosen=decision.complex?(decision.data?['data','research','writer']:['research','writer']):[];
    var selectedTools=(decision.data?['sales']:[]).concat(decision.share?['team']:[]).map(function(id){var t=tools.filter(function(x){return x.id===id;})[0];return{id:id,name:t.name,scope:t.scope,status:'pending'};});
    var s={query:query,currentQuery:query,decision:decision,selectedAgents:chosen,tools:selectedTools,stage:'ready',version:1,round:1,rounds:[],artifacts:[],history:[],archives:[],updates:[],revisions:[],lastAdjustment:null,scrollToTurn:'',activeTurn:'scenario-turn-1-0',expanded:true,graphExpanded:decision.complex,editPanelOpen:false,expandedNodes:{},inspectNode:'',selectedEdge:'',edgePopover:null,selectedAgent:'',editing:false,result:'',token:0,graphView:{x:0,y:0,scale:1},focusKey:''};
    s.steps=steps(s);
    return s;
  }
  function cancel(s){var list=timers.get(s)||[];list.forEach(function(t){clearTimeout(t);});timers.delete(s);s.token++;}
  function archive(s){s.archives.push({version:s.version,steps:s.steps.map(function(x){return Object.assign({},x,{events:(x.events||[]).slice()});})});}
  function later(s,fn,ms){var token=s.token,speed=Number(window.__LEBUDDY_SCENARIO_SPEED)||1,list=timers.get(s)||[],id=setTimeout(function(){var current=timers.get(s)||[];timers.set(s,current.filter(function(t){return t!==id;}));if(s.token===token)fn();},ms*speed);list.push(id);timers.set(s,list);}
  function liveParts(col){return Array.prototype.filter.call(col.children,function(el){return el.matches('.scenario-simple-status,.execution-disclosure__body,.scenario-simple-structured,.tv-process,.scenario-resume,.scenario-map-inline,.scenario-result');});}
  function ensureLiveHost(root){
    var host=root.querySelector('[data-scenario-live]');if(host)return host;
    var col=root.querySelector('.scenario-agent-message--current .tv-msg__col');if(!col)return null;
    var parts=liveParts(col);if(!parts.length)return null;
    host=document.createElement('div');host.setAttribute('data-scenario-live','');host.className='scenario-live-region';host.style.display='contents';
    col.insertBefore(host,parts[0]);parts.forEach(function(el){host.appendChild(el);});return host;
  }
  function refreshLive(container,task){
    if(!task||!task.scenario)return false;
    var root=container.querySelector('.scenario-flow'),host=root&&ensureLiveHost(root);if(!root||!host)return false;
    var s=task.scenario,execution=s.decision.complex?executionListHtml(s):simpleHtml(s);
    if(s.decision.complex&&s.stage!=='done')execution='<div class="scenario-simple-status"><strong>'+(s.stage==='running'?'正在执行':s.stage==='paused'?'已暂停':'等待执行')+'</strong>'+window.LeBuddyExecution.time(s)+'</div>'+execution;
    host.innerHTML=execution+(s.decision.complex?mapDrawerHtml(s):'')+resultHtml(s);
    root.classList.toggle('is-complete',s.stage==='done');root.classList.toggle('is-expanded',!!s.expanded);
    if(window.TaskView&&window.TaskView.setScenarioOutputs)window.TaskView.setScenarioOutputs(task,allArtifacts(s));
    bindGraph(root,container,task);return true;
  }
  function rememberHost(s,container){
    if(!s||!container)return;
    var list=(hosts.get(s)||[]).filter(function(node){return node&&node.isConnected;});
    if(container.isConnected&&list.indexOf(container)<0)list.push(container);
    hosts.set(s,list);
  }
  function update(container,task){
    if(!task||!task.scenario)return;
    var s=task.scenario;rememberHost(s,container);
    var list=(hosts.get(s)||[]).filter(function(node){return node&&node.isConnected;});
    hosts.set(s,list);
    list.forEach(function(host){if(!refreshLive(host,task))render(host,task);});
    var view=document.getElementById('taskView');
    var active=list.filter(function(host){return view&&view.contains(host);})[0]||container;
    syncApprovalDock(active,task);
    var conversation=window.TaskView&&window.TaskView.queryContext&&window.TaskView.queryContext();
    if(conversation&&conversation.task===task&&window.leBuddySyncTodoPrompt)window.leBuddySyncTodoPrompt(conversation);
  }
  function toolState(s,id){return s.tools.filter(function(t){return t.id===id;})[0];}
  function depsDone(s,x){return (x.deps||[]).every(function(id){var d=stepBy(s,id);return d&&d.status==='done';});}
  function waitingHuman(s,x){var t=x.requires&&toolState(s,x.requires);return x.status==='queued'&&depsDone(s,x)&&t&&t.status==='pending';}
  function approvalDockHtml(s){
    var human=s.steps.filter(function(x){return waitingHuman(s,x);})[0];
    if(!human)return'';
    var tool=toolState(s,human.requires),index=s.tools.indexOf(tool);
    if(!tool||index<0)return'';
    return '<div class="query-queue__list"><div class="query-queue__item scenario-approval-item">'+
      '<span class="scenario-approval-item__mark" aria-hidden="true">!</span>'+
      '<div class="query-queue__body"><strong>需要你的同意</strong><p>允许使用'+esc(tool.name)+'？</p><small>'+esc(tool.scope)+' · 仅影响“'+esc(human.title)+'”</small></div>'+
      '<div class="query-queue__actions"><button type="button" data-scenario-decline="'+index+'">跳过</button><button type="button" class="scenario-approval-item__primary" data-scenario-grant="'+index+'">允许使用</button></div>'+
    '</div></div>';
  }
  function syncApprovalDock(container,task){
    var composer=document.getElementById('composer'),view=document.getElementById('taskView'),host=document.getElementById('scenarioApprovalDock');
    var visible=!!(composer&&view&&!view.hidden&&container&&container.isConnected&&view.contains(container));
    var html=visible?approvalDockHtml(task.scenario):'';
    if(!html){if(host)host.remove();return;}
    if(!host){host=document.createElement('section');host.id='scenarioApprovalDock';host.className='scenario-approval-dock query-queue';host.setAttribute('aria-label','需要用户同意');composer.before(host);host.addEventListener('click',function(e){var grant=e.target.closest('[data-scenario-grant]'),decline=e.target.closest('[data-scenario-decline]'),activeContainer=host._scenarioContainer,activeTask=host._scenarioTask;if(grant)authorize(activeContainer,activeTask,Number(grant.getAttribute('data-scenario-grant')),'granted');else if(decline)authorize(activeContainer,activeTask,Number(decline.getAttribute('data-scenario-decline')),'denied');});}
    host._scenarioContainer=container;host._scenarioTask=task;host.innerHTML=html;
  }
  function readyStep(s,x){if(!depsDone(s,x))return false;var t=x.requires&&toolState(s,x.requires);return !t||t.status!=='pending';}
  function activity(step){
    if(step.id==='route')return '识别任务目标、交付物、约束和复杂度';
    if(step.id==='plan')return '拆分步骤、判断依赖并安排执行顺序';
    if(step.id==='data')return '检查字段、时间范围和可用数据源';
    if(step.id==='research')return '整理目标、背景与交付边界';
    if(step.id==='merge')return '读取各分支输出并消除重复内容';
    if(step.id==='review')return '核对事实边界、遗漏项与交付格式';
    if(step.id==='deliver')return '准备可预览的团队同步内容';
    return '组织问题并生成答复';
  }
  function output(s,step){
    if(step.id==='route')return s.decision.reason;
    if(step.id==='plan')return '已生成执行依赖：独立步骤并行，汇总步骤等待所有分支返回。';
    if(step.id==='data')return toolState(s,'sales')&&toolState(s,'sales').status==='granted'?'确定按时间、客户和产品拆分的分析口径；没有读取真实数据。':'未取得销售数据，输出分析框架，不生成未经核验的数值。';
    if(step.id==='research')return '梳理了任务目标、时间范围和分享边界。';
    if(step.id==='merge')return '并行步骤已合并为一份报告结构和下一步建议。';
    if(step.id==='review')return '标注了缺少真实数据及外部发送需确认的限制。';
    if(step.id==='deliver')return toolState(s,'team')&&toolState(s,'team').status==='granted'?'已生成团队同步预览，等待用户最终发送。':'团队消息未授权，保留交付稿，不执行外部发送。';
    return '入口 Agent 已完成单一步骤并形成简要答复。';
  }
  function finalText(s){
    if(!s.decision.complex)return /什么是工作流|解释.*工作流/.test(s.currentQuery)?'工作流是把一项工作拆成有顺序和依赖的步骤，明确每步的输入、执行者与输出。简单任务可以直接完成；复杂任务可以并行处理独立步骤，再汇总结果。':'入口 Agent 已按“'+s.currentQuery+'”形成单步骤演示答复。此处未接入模型或事实来源，具体结论仍需核验。';
    var sales=toolState(s,'sales');
    return '交付草案：围绕“'+s.query+'”组织一份报告，依次呈现本周变化、客户与产品维度、增长机会和下一步动作。\n数据核验：先检查时间口径、缺失值、环比基线，再定位增长及下滑来源。'+(sales?(sales.status==='granted'?'销售数据只完成模拟授权，没有读取真实记录。':'销售数据未授权，以上仅为分析框架。'):'')+'\n行动建议：由负责人核对关键数字与客户名单后，再确定优先跟进对象。'+(toolState(s,'team')?'团队消息仅生成待确认的分享建议，本页不会自动发送。':'')+'\n你可以继续输入修正或补充。';
  }
  function buildArtifacts(s){
    var lines=String(s.result||'').split('\n').filter(Boolean);
    if(!s.decision.complex)return[{id:'scenario-r'+s.round+'-result',name:'处理结果.md',kind:'md',size:'12 KB',time:'刚刚',previewLines:[{t:'h',v:'处理结果'}].concat(lines.map(function(x){return{t:'p',v:x};}))}];
    return[
      {id:'scenario-r'+s.round+'-report',name:'销售分析周报草案.md',kind:'md',size:'36 KB',time:'刚刚',previewLines:[{t:'h',v:'销售分析周报草案'}].concat(lines.map(function(x){return{t:'p',v:x};}))},
      {id:'scenario-r'+s.round+'-summary',name:'执行摘要.md',kind:'md',size:'8 KB',time:'刚刚',previewLines:[{t:'h',v:'执行摘要'},{t:'p',v:'本轮编排共完成 '+s.steps.length+' 个步骤。'},{t:'li',v:'已汇总任务目标、数据边界与执行结论'},{t:'li',v:'已记录授权状态和未核验限制'},{t:'li',v:'可在右侧直接编辑并保存当前内容'}]}
    ];
  }
  function allArtifacts(s){var list=[];(s.rounds||[]).forEach(function(r){list=list.concat(r.artifacts||[]);});return list.concat(s.artifacts||[]);}
  function artifactIconName(o){
    var icons={pdf:'files-file-other-36.svg',doc:'files-file-word-36.svg',sheet:'files-file-spreadsheet-36.svg',slide:'files-file-presentation-36.svg',image:'files-file-image-36.svg',md:'files-file-markdown-36.svg',txt:'files-file-txt-36.svg',html:'files-file-html-36.svg',zip:'files-file-archive-36.svg'};
    return icons[o&&o.kind]||icons.md;
  }
  function wave(container,task){
    var s=task.scenario;if(s.stage!=='running')return;
    var queued=s.steps.filter(function(x){return x.status==='queued';}),running=s.steps.filter(function(x){return x.status==='running';});
    if(!queued.length){if(running.length)return;s.stage='done';s.result=finalText(s);s.artifacts=buildArtifacts(s);s.expanded=false;s.graphExpanded=false;log(s,s.decision.complex?'全部步骤完成，工作流已收起':'全部步骤完成，执行过程已收起',s.steps[s.steps.length-1].id);update(container,task);return;}
    var available=queued.filter(function(x){return readyStep(s,x);});
    if(!available.length){if(running.length){update(container,task);return;}s.stage='waiting';s.inspectNode='';var wait=queued.filter(function(x){return waitingHuman(s,x);})[0];if(wait&&!(wait.events||[]).some(function(e){return e.message==='等待用户确认后继续';}))event(wait,'等待用户确认后继续');update(container,task);return;}
    var lane=available[0].lane;var group=available.filter(function(x){return x.lane===lane;});
    group.forEach(function(x){x.status='running';x.actionIndex=0;x.output=activity(x)+'…';event(x,'开始处理');});s.focusKey='';update(container,task);
    later(s,function(){group.forEach(function(x){x.actionIndex=1;x.output='已完成第一轮处理，正在核对中间结果…';event(x,'完成第一轮处理');});update(container,task);
      later(s,function(){group.forEach(function(x){x.actionIndex=2;x.output='核对完成，正在整理本步产出…';event(x,'中间结果核对完成');});update(container,task);
        later(s,function(){group.forEach(function(x){x.status='done';x.actionIndex=nodeActions(x).length;x.output=output(s,x);event(x,'输出已返回');});update(container,task);later(s,function(){wave(container,task);},900);},1500);
      },1700);
    },1500);
  }
  function start(container,task){var s=task.scenario;if(window.LeBuddyClarification&&window.LeBuddyClarification.pending(task))return;if(s.stage==='running'||s.stage==='done'||s.stage==='paused')return;s.stage='running';s.focusKey='';update(container,task);later(s,function(){wave(container,task);},900);}

  function statusMeta(s,x){
    if(waitingHuman(s,x))return{key:'human',label:'需要你确认'};
    if(x.status==='done')return{key:'done',label:'已完成'};
    if(x.status==='running')return{key:'running',label:'执行中'};
    if(x.status==='paused')return{key:'paused',label:'已暂停'};
    return{key:'queued',label:depsDone(s,x)?'准备执行':'等待上游'};
  }
  function graphLayout(s){
    var p={},edges=[];
    if(!s.decision.complex){p.route={x:32,y:142};p.direct={x:332,y:142};edges.push(['route','direct']);return{positions:p,edges:edges,width:620,height:410};}
    p.route={x:32,y:142};p.plan={x:312,y:142};
    var branch=s.steps.filter(function(x){return x.lane==='parallel';});
    if(branch.length===1)p[branch[0].id]={x:592,y:142};
    else branch.forEach(function(x,i){p[x.id]={x:592,y:i===0?54:230};});
    p.merge={x:872,y:142};if(stepBy(s,'review'))p.review={x:1152,y:142};if(stepBy(s,'deliver'))p.deliver={x:1432,y:142};
    edges.push(['route','plan']);branch.forEach(function(x){edges.push(['plan',x.id]);edges.push([x.id,'merge']);});
    if(stepBy(s,'review'))edges.push(['merge','review']);if(stepBy(s,'deliver'))edges.push([stepBy(s,'review')?'review':'merge','deliver']);
    return{positions:p,edges:edges,width:1684,height:430};
  }
  function pathFor(a,b){var x1=a.x+220,y1=a.y+62,x2=b.x,y2=b.y+62,dx=Math.max(42,(x2-x1)*.5);return'M '+x1+' '+y1+' C '+(x1+dx)+' '+y1+', '+(x2-dx)+' '+y2+', '+x2+' '+y2;}
  function edgeState(s,from,to){var a=stepBy(s,from),b=stepBy(s,to);if(a&&b&&a.status==='done'&&b.status==='done')return'done';if(a&&b&&a.status==='done'&&b.status==='running')return'flowing';return'idle';}
  function artifactForNode(s,id){
    if(!s.artifacts||!s.artifacts.length)return null;
    var suffix=(id==='merge'||id==='review'||id==='deliver')?'-report':(id==='data'||id==='research'?'-summary':'');
    return suffix?s.artifacts.filter(function(o){return o.id.indexOf(suffix)>-1;})[0]||null:null;
  }
  function artifactButton(o,label){return o?'<button type="button" class="scenario-file-link" data-scenario-file="'+esc(o.id)+'"><span><img src="./assets/icons/'+artifactIconName(o)+'" width="20" height="20" alt=""></span><b>'+esc(label||o.name)+'</b><em>右侧查看</em></button>':'';}
  function agentPanelHtml(s){
    var p=agentProfiles[s.selectedAgent];if(!p)return'';
    var skillHtml=p.skills.map(function(name){return'<span>'+esc(name)+'</span>';}).join('');
    var externalHtml=p.external.length?p.external.map(function(item){var taskTool=item.id&&toolState(s,item.id),status=taskTool?(taskTool.status==='granted'?'本次任务已授权':taskTool.status==='denied'?'本次任务已跳过':'使用时需确认'):'按需使用';return'<article><div><b>'+esc(item.name)+'</b><em>'+esc(status)+'</em></div><p>'+esc(item.scope)+'</p></article>';}).join(''):'<p class="scenario-agent-profile__empty">该 Agent 不直接调用外部工具。</p>';
    return'<aside class="scenario-agent-profile"><button type="button" data-scenario-agent-close aria-label="关闭">×</button><header><span>✦</span><div><small>Agent 具体信息</small><h4>'+esc(s.selectedAgent)+'</h4></div></header><section><b>基本设置</b><dl><dt>主要职责</dt><dd>'+esc(p.role)+'</dd><dt>工作模式</dt><dd>'+esc(p.mode)+'</dd><dt>输出规范</dt><dd>'+esc(p.output)+'</dd></dl></section><section><b>可使用的 Skill</b><div class="scenario-agent-profile__skills">'+skillHtml+'</div></section><section><b>外部工具</b><div class="scenario-agent-profile__tools">'+externalHtml+'</div></section></aside>';
  }
  function edgeDelivery(s,from,to){var a=stepBy(s,from),b=stepBy(s,to),artifact=artifactForNode(s,to)||artifactForNode(s,from);return{title:a.title+' → '+b.title,input:a.output||'等待上游节点输出',output:b.status==='done'?'已被下游节点接收并处理':b.status==='running'?'正在传递给下游节点':'将在上游完成后传递',from:a.actor,to:b.actor,artifact:artifact};}
  function visibleSteps(s){
    if(!s.decision.complex)return s.steps;
    var routeStep=stepBy(s,'route'),planStep=stepBy(s,'plan');
    if(routeStep&&routeStep.status!=='done')return[routeStep];
    if(planStep&&planStep.status!=='done')return[routeStep,planStep].filter(Boolean);
    return s.steps;
  }
  function nodeActions(x){
    var map={route:['提取任务目标与交付物','判断任务复杂度与边界','输出路由结论'],plan:['拆分可执行任务单元','确认依赖关系与并行分支','生成执行计划'],data:['确认数据范围与字段','检查口径、缺失项和基线','整理分析维度与结论'],research:['梳理背景和限制条件','核对目标、范围与交付边界','输出研究摘要'],merge:['读取所有分支输出','消除重复并处理冲突','组织统一交付稿'],review:['检查事实与依据边界','核对遗漏项和交付格式','输出质量检查意见'],deliver:['生成团队同步预览','核对接收范围与发送限制','形成待确认交付内容'],direct:['理解问题与预期结果','组织直接答复','检查表达并输出结果']};
    return map[x.id]||['理解本步输入','执行当前任务','整理本步输出'];
  }
  function nodeBrief(x){
    var map={route:'识别用户目标、交付物和任务复杂度，决定是否需要进入多 Agent 编排。',plan:'把目标拆成可执行节点，明确依赖、并行关系、执行者和工具范围。',data:'建立数据范围、字段和分析口径，形成可供汇总使用的分析依据。',research:'补充任务背景、约束和交付边界，避免最终结论偏离用户目标。',merge:'接收各并行分支的输出，消除重复和冲突，形成统一交付稿。',review:'核对事实边界、遗漏项和交付格式，并标明尚未验证的内容。',deliver:'生成可供用户确认的团队同步内容，不在未确认时执行外部发送。',direct:'直接理解并处理单一目标，形成简洁答复。'};
    return map[x.id]||'完成当前节点任务，并向下游提供明确、可复用的结果。';
  }
  function keyEvents(x){return(x.events||[]).filter(function(e){return/用户|允许|跳过|补充|调整|暂停|恢复|失败|重试|取消|降级|版本/.test(e.message);});}
  function nodeHtml(s,x,pos){
    var meta=statusMeta(s,x),open=!!s.expandedNodes[x.id],actions=nodeActions(x),index=x.actionIndex||0,current=actions[Math.min(index,actions.length-1)],changes=keyEvents(x),tool=x.requires&&toolState(s,x.requires),artifact=artifactForNode(s,x.id),selected=(s.selectedEdge||'').split('|'),edgeRole=selected[0]===x.id?' is-edge-source':selected[1]===x.id?' is-edge-target':'';
  var actionList='<div class="scenario-node__actions"><b>执行步骤</b><ol>'+actions.map(function(name,i){var state=x.status==='done'||i<index?'done':(x.status==='running'&&i===index?'current':'pending');return'<li class="is-'+state+'"><span>'+(state==='done'?'<img src="./assets/icons/feedback-success-16.svg" width="16" height="16" alt="">':i+1)+'</span><div><b>'+esc(name)+'</b><small>'+(state==='done'?'已完成':state==='current'?'正在执行':'等待执行')+'</small></div></li>';}).join('')+'</ol></div>';
    var currentHtml=meta.key==='running'?'<div class="scenario-node__current"><small>当前步骤</small><span>'+esc(current)+'</span></div>':'';
    var toolHtml=tool?'<section class="scenario-node__tool"><b>工具与数据</b><div><span>'+esc(tool.name)+'</span><em>'+(tool.status==='granted'?'已授权':tool.status==='denied'?'已跳过':'等待确认')+'</em></div><p>'+esc(tool.scope)+'</p></section>':'';
    var changesHtml=changes.length?'<section class="scenario-node__events"><b>关键变更</b>'+changes.map(function(e){return'<p><time>'+esc(e.at)+'</time>'+esc(e.message)+'</p>';}).join('')+'</section>':'';
    var detail='<div class="scenario-node__detail" role="dialog" aria-modal="true" aria-label="'+esc(x.title)+'节点详情"><header class="scenario-node__detail-head"><div><small>节点详情 · '+esc(x.actor)+'</small><h3>'+esc(x.title)+'</h3></div><button type="button" data-scenario-node-close aria-label="关闭节点详情">×</button></header><div class="scenario-node__detail-body"><section class="scenario-node__brief"><b>任务说明</b><p>'+esc(nodeBrief(x))+'</p></section>'+actionList+'<section class="scenario-node__io"><b>输入与产出</b><div><small>任务输入</small><p>'+esc(x.input)+'</p></div><div><small>产出摘要</small><p>'+esc(x.output||(meta.key==='human'?'等待用户确认':'等待执行'))+'</p>'+artifactButton(artifact)+'</div></section>'+toolHtml+changesHtml+'<p class="scenario-node__intervene">发现方向不对？可在下方对话框输入补充或修改。</p></div></div>';
    if(open)s.activeDetailHtml=detail;
    var nodeFooter='<footer class="scenario-node__footer"><span>'+(tool?esc(tool.name):'内部执行')+'</span><em>'+(meta.key==='done'?'已交付':Math.min(index+1,actions.length)+' / '+actions.length+' 步')+'</em></footer>';
    return '<article class="scenario-graph-node is-'+meta.key+(open?' is-open':'')+edgeRole+'" data-scenario-step="'+esc(x.id)+'" data-x="'+pos.x+'" data-y="'+pos.y+'" style="left:'+pos.x+'px;top:'+pos.y+'px" tabindex="0" role="button" aria-expanded="'+open+'"><span class="scenario-node__port scenario-node__port--in" aria-hidden="true"></span><span class="scenario-node__port scenario-node__port--out" aria-hidden="true"></span><div class="scenario-node__head"><span class="scenario-node__state">'+(meta.key==='done'?'<img src="./assets/icons/feedback-success-16.svg" width="16" height="16" alt="">':meta.key==='running'?'●':meta.key==='human'?'!':'○')+'</span><div><b>'+esc(x.title)+'</b><button type="button" data-scenario-agent="'+esc(x.actor)+'"><img src="./assets/avatars/'+esc(agentAvatar(x.actor))+'" width="18" height="18" alt=""><span>'+esc(x.actor)+'</span></button></div><em>'+meta.label+'</em></div>'+currentHtml+nodeFooter+'</article>';
  }
  function editPanelHtml(s){
    if(!s.editPanelOpen)return'';
    return '<aside class="scenario-edit-drawer" role="dialog" aria-modal="false" aria-label="修改流程"><header><div><small>流程调整</small><h4>补充或修改当前任务</h4></div><button type="button" data-scenario-edit-close aria-label="关闭修改面板">×</button></header><form data-scenario-edit-form><label for="scenario-edit-query">修改要求</label><textarea id="scenario-edit-query" data-scenario-edit-query rows="5" placeholder="例如：保留已完成步骤，增加竞品数据核对，并将最终输出改为表格"></textarea><p>已完成步骤会保留，仅重新编排未完成部分。</p><div><button type="button" data-scenario-edit-close>取消</button><button type="submit">应用修改</button></div></form></aside>';
  }
  function graphHtml(s){
    var layout=graphLayout(s),visible=visibleSteps(s),visibleIds=visible.map(function(x){return x.id;});s.activeDetailHtml='';var nodes=visible.map(function(x){return nodeHtml(s,x,layout.positions[x.id]);}).join(''),nodeDetail=s.activeDetailHtml||'';s.activeDetailHtml='';
    var panelWidth='100%',panelHeight=Math.min(520,280+visible.length*32);
    var paths=layout.edges.filter(function(pair){return visibleIds.indexOf(pair[0])>-1&&visibleIds.indexOf(pair[1])>-1;}).map(function(pair,i){var a=layout.positions[pair[0]],b=layout.positions[pair[1]],state=edgeState(s,pair[0],pair[1]),key=pair[0]+'|'+pair[1],selected=s.selectedEdge===key?' is-selected':'';return'<path class="scenario-edge is-'+state+selected+'" data-scenario-edge-line="'+key+'" d="'+pathFor(a,b)+'" marker-end="url(#scenarioArrow)"/><path class="scenario-edge-hit'+selected+'" data-scenario-edge="'+key+'" d="'+pathFor(a,b)+'"/><circle class="scenario-edge-packet is-'+state+selected+'" r="4"><animateMotion dur="1.7s" repeatCount="indefinite" path="'+pathFor(a,b)+'"/></circle>';}).join('');
    var edgeInfo='';if(s.selectedEdge){var pair=s.selectedEdge.split('|'),d=edgeDelivery(s,pair[0],pair[1]),popStyle=s.edgePopover?' style="left:'+s.edgePopover.x+'px;top:'+s.edgePopover.y+'px;transform:none"':'';edgeInfo='<aside class="scenario-edge-popover"'+popStyle+'><button type="button" data-scenario-edge-close aria-label="关闭">×</button><div class="scenario-edge-popover__drag" data-scenario-edge-drag><small>已选中交付连线</small><span aria-hidden="true">⠿</span></div><h4>'+esc(d.title)+'</h4><div class="scenario-edge-parties"><span>'+esc(d.from)+'</span><i>→</i><span>'+esc(d.to)+'</span></div><section><b>交付输入</b><p>'+esc(d.input)+'</p></section><section><b>接收状态</b><p>'+esc(d.output)+'</p>'+artifactButton(d.artifact,'查看关联生成物')+'</section></aside>';}
    var human=s.steps.filter(function(x){return waitingHuman(s,x);})[0];
    var progress=visible.filter(function(x){return x.status==='done';}).length+'/'+visible.length;
    var collapseAttr=s.stage==='done'?' class="is-collapsible" data-scenario-collapse role="button" tabindex="0" aria-label="收起执行过程"':'';
    return '<section class="scenario-graph-panel" style="--scenario-panel-width:'+panelWidth+'px;--scenario-panel-height:'+panelHeight+'px"><header'+collapseAttr+'><div><small>编排流程 · 方案 v'+s.version+(s.lastAdjustment?' · 已局部更新':'')+'</small><h3>'+(s.stage==='paused'?'执行已暂停':s.stage==='done'?'任务已完成':human?'等待你的确认':s.stage==='running'?'正在执行':'准备执行')+'</h3></div><div class="scenario-graph-summary"><button type="button" class="scenario-edit-trigger" data-scenario-edit>修改流程</button><span>'+progress+' 完成</span><small>'+(s.stage==='done'?'点击标题栏收起':'可随时调整未完成步骤')+'</small></div></header><div class="scenario-graph-viewport" data-scenario-viewport><div class="scenario-graph-canvas" data-scenario-canvas style="width:'+layout.width+'px;height:'+layout.height+'px;transform:translate('+s.graphView.x+'px,'+s.graphView.y+'px) scale('+s.graphView.scale+')"><svg width="'+layout.width+'" height="'+layout.height+'" aria-label="节点依赖关系"><defs><marker id="scenarioArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z"/></marker></defs>'+paths+'</svg>'+nodes+'</div><div class="scenario-graph-controls"><button type="button" data-scenario-zoom="out" aria-label="缩小">−</button><span data-scenario-scale>'+Math.round(s.graphView.scale*100)+'%</span><button type="button" data-scenario-zoom="in" aria-label="放大">＋</button><button type="button" data-scenario-focus>定位当前</button></div><div class="scenario-graph-hint">拖拽移动 · 滚轮缩放 · 点击节点、Agent 名或连线查看详情</div>'+edgeInfo+agentPanelHtml(s)+nodeDetail+editPanelHtml(s)+'</div>'+(s.stage==='paused'?'<button type="button" class="scenario-resume" data-scenario-resume>继续执行</button>':'')+'</section>';
  }
  function completedProcessHtml(s,body){
    return '<div class="tv-process is-complete'+(s.expanded?' is-open':'')+'" data-od-id="scenario-completed-process">'+
      '<button class="tv-process__head" type="button" data-scenario-process aria-expanded="'+!!s.expanded+'">'+
        '<span class="tv-process__summary">执行完成</span>'+window.LeBuddyExecution.time(s)+
        '<img class="tv-process__caret" src="./assets/icons/basic-caret-down-16.svg" width="14" height="14" alt="">'+
      '</button><div class="tv-process__body">'+body+'</div></div>';
  }
  function simpleHtml(s){
    var x=stepBy(s,'direct'),meta=statusMeta(s,x),actions=nodeActions(x),current=Math.max(0,Number(x.actionIndex)||0);
    var stateLabel=meta.key==='done'?'已完成':meta.key==='paused'?'已暂停':meta.key==='running'?'正在执行':'等待执行';
    var steps=actions.map(function(action,index){
      var state=meta.key==='done'||index<current?'done':meta.key==='running'&&index===current?'current':'pending';
        return'<li class="is-'+state+'"><span aria-hidden="true">'+(state==='done'?'<img src="./assets/icons/feedback-success-16.svg" width="16" height="16" alt="">':index+1)+'</span><div><b>'+(state==='current'?'<img class="execution-agent-avatar" src="./assets/avatars/conversation-avatar-ca01.png" width="20" height="20" alt="">':'')+esc(action)+'</b></div></li>';
    }).join('');
    var process=meta.key==='done'
      ? completedProcessHtml(s,'<div class="scenario-simple-plan"><ol>'+steps+'</ol></div>')
      : '<div class="execution-disclosure__body"><div class="scenario-simple-plan"><ol>'+steps+'</ol></div></div>';
    return'<section class="scenario-simple-structured is-'+meta.key+'">'+
      (meta.key==='done'?'':'<div class="scenario-simple-status"><span class="scenario-simple-status__mark" aria-hidden="true"></span><strong>'+stateLabel+'</strong>'+window.LeBuddyExecution.time(s)+'</div>')+
      process+
      (s.stage==='paused'?'<button type="button" class="scenario-resume" data-scenario-resume>继续执行</button>':'')+
    '</section>';
  }
  function resultHtml(s){
    if(!s.result)return'';
    var deliverables=s.artifacts.length?'<div class="scenario-deliverables">'+s.artifacts.map(function(o){return'<article><span><img src="./assets/icons/'+artifactIconName(o)+'" width="36" height="36" alt=""></span><div><b>'+esc(o.name)+'</b><small>'+esc(o.kind.toUpperCase())+' · '+esc(o.size)+' · 可查看编辑</small></div><button type="button" data-tv-file="'+esc(o.id)+'" aria-label="查看 '+esc(o.name)+'">查看编辑</button></article>';}).join('')+'</div>':'';
    return'<section class="scenario-result scenario-result-plain tv-prose"><p>'+esc(s.result)+'</p>'+deliverables+'</section>';
  }
  function collapsedHtml(s){return'<button type="button" class="scenario-graph-collapsed is-complete" data-scenario-expand aria-expanded="false"><span>执行完成</span>'+window.LeBuddyExecution.time(s)+'<img src="./assets/icons/basic-caret-down-16.svg" width="14" height="14" alt=""></button>';}
  function executionListHtml(s){
    var rows=visibleSteps(s).map(function(x){
      var meta=statusMeta(s,x),tool=x.requires&&toolState(s,x.requires);
      return '<li class="is-'+(meta.key==='running'?'current':meta.key)+'"><span aria-hidden="true">'+(meta.key==='done'?'<img src="./assets/icons/feedback-success-16.svg" width="16" height="16" alt="">':'')+'</span><div><b>'+esc(x.title)+'</b><small class="execution-actor">'+esc(x.actor)+'</small>'+(tool?'<span class="execution-tool">'+esc(tool.name)+'</span>':'')+'</div></li>';
    }).join('');
    var workflow='<li class="scenario-workflow-step'+(s.graphExpanded?' is-open':'')+'"><span aria-hidden="true">'+(s.stage==='done'?'<img src="./assets/icons/feedback-success-16.svg" width="16" height="16" alt="">':'')+'</span><div><button type="button" class="scenario-flow-disclosure" data-scenario-map aria-expanded="'+!!s.graphExpanded+'"><b>自动编排工作流</b><span class="scenario-flow-disclosure__arrow'+(s.graphExpanded?' is-expanded':'')+'" aria-hidden="true"><img src="./assets/icons/basic-caret-down-16.svg" width="14" height="14" alt=""></span></button></div></li>';
    var body='<div class="scenario-simple-plan"><ol>'+rows+workflow+'</ol></div>';
    return (s.stage==='done'?completedProcessHtml(s,body):'<div class="execution-disclosure__body">'+body+'</div>')+(s.stage==='paused'?'<button type="button" class="scenario-resume" data-scenario-resume>继续执行</button>':'');
  }
  function mapDrawerHtml(s){
    if(!s.graphExpanded)return'';
    return '<section class="scenario-map-inline" aria-label="自动编排工作流">'+graphHtml(s)+'</section>';
  }
  function turnId(round,index){return'scenario-turn-'+round+'-'+index;}
  function userMessageHtml(text,round,index,label){return'<article class="tv-msg tv-msg--user scenario-user-message" id="'+turnId(round,index)+'"><div class="tv-msg__avatar">我</div><div class="tv-msg__col"><div class="tv-msg__bubble">'+esc(text)+'</div><div class="tv-msg__meta">'+esc(label)+'</div></div></article>';}
  function agentIdentityHtml(name,avatar){return'<div class="tv-agent-identity"><img src="./assets/avatars/'+esc(avatar||'conversation-avatar-ca02.png')+'" width="20" height="20" alt=""><strong>'+esc(name)+'</strong></div>';}
  function pastRoundHtml(r){
    var messages=userMessageHtml(r.query,r.round,0,'第 '+r.round+' 轮任务')+(r.updates||[]).map(function(q,i){return userMessageHtml(q,r.round,i+1,'执行中的补充');}).join('');
    var steps='<details class="scenario-past-process"><summary><span>执行计划 · '+r.steps.length+' 步</span><img src="./assets/icons/basic-caret-down-16.svg" width="14" height="14" alt=""></summary><div>'+r.steps.map(function(x){return'<article><span><img src="./assets/icons/feedback-success-16.svg" width="16" height="16" alt=""></span><div><b>'+esc(x.title)+'</b><small>'+esc(x.actor)+'</small></div></article>';}).join('')+'</div></details>';
    var agentName=r.decision&&r.decision.complex?'编排 Agent':'入口 Agent';
    return messages+'<article class="tv-msg tv-msg--ai scenario-agent-message"><div class="tv-msg__avatar">✦</div><div class="tv-msg__col">'+agentIdentityHtml(agentName,r.decision&&r.decision.complex?'conversation-avatar-ca02.png':'conversation-avatar-ca01.png')+'<div class="tv-prose scenario-result-plain"><p>'+esc(r.result)+'</p></div>'+steps+'</div></article>';
  }
  function tocHtml(s){
    var items=[];(s.rounds||[]).forEach(function(r){items.push({id:turnId(r.round,0),round:r.round,text:r.query});(r.updates||[]).forEach(function(q,i){items.push({id:turnId(r.round,i+1),round:r.round,text:q});});});items.push({id:turnId(s.round||1,0),round:s.round||1,text:s.query});s.updates.forEach(function(q,i){items.push({id:turnId(s.round||1,i+1),round:s.round||1,text:q});});
    return'<nav class="scenario-conversation-nav" aria-label="对话目录"><header><small>对话目录</small><b>'+items.length+'</b></header>'+items.map(function(item){return'<button type="button" title="'+esc(item.text)+'" aria-label="定位到：'+esc(item.text)+'" data-scenario-jump="'+item.id+'"'+(item.id===(s.activeTurn||items[items.length-1].id)?' class="is-active"':'')+'><span>'+item.round+'</span><em>'+esc(item.text)+'</em></button>';}).join('')+'</nav>';
  }
  function revisionHtml(rev){return'<article class="tv-msg tv-msg--ai scenario-revision-message"><div class="tv-msg__avatar">✦</div><div class="tv-msg__col"><div class="scenario-revision-placeholder"><span>方案 v'+rev.version+'</span><b>之前的流程已根据后续输入更新</b><small>'+rev.doneCount+' / '+rev.total+' 个节点当时已完成</small></div></div></article>';}
  function adjustmentHtml(s){var a=s.lastAdjustment;if(!a)return'';var changes=[];if(a.added.length)changes.push('新增：'+a.added.join('、'));if(a.removed.length)changes.push('移除：'+a.removed.join('、'));if(!changes.length)changes.push('已更新当前节点和后续输入');return'<div class="scenario-adjustment-feedback"><p>已收到补充。保留 '+a.preserved+' 个已完成节点，从“'+esc(a.resumeAt)+'”继续调整。</p><div><span>局部更新</span>'+changes.map(function(x){return'<em>'+esc(x)+'</em>';}).join('')+'</div></div>';}

  function focusIds(s){if(s.inspectNode&&stepBy(s,s.inspectNode))return[s.inspectNode];if(s.selectedEdge){var pair=s.selectedEdge.split('|');if(pair.length===2)return pair;}var human=s.steps.filter(function(x){return waitingHuman(s,x);});if(human.length)return[human[0].id];var running=s.steps.filter(function(x){return x.status==='running';});if(running.length)return[running[0].id];var ready=s.steps.filter(function(x){return x.status==='queued'&&readyStep(s,x);});return ready.length?[ready[0].id]:[s.steps[s.steps.length-1].id];}
  function applyView(root,s){var canvas=root.querySelector('[data-scenario-canvas]'),label=root.querySelector('[data-scenario-scale]');if(!canvas)return;canvas.style.transform='translate('+s.graphView.x+'px,'+s.graphView.y+'px) scale('+s.graphView.scale+')';if(label)label.textContent=Math.round(s.graphView.scale*100)+'%';}
  function overlapArea(a,b){var w=Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left)),h=Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));return w*h;}
  function placeEdgePopover(root,s){
    var viewport=root.querySelector('[data-scenario-viewport]'),popover=root.querySelector('.scenario-edge-popover');if(!viewport||!popover)return;
    var vr=viewport.getBoundingClientRect(),w=popover.offsetWidth,h=popover.offsetHeight,pad=16;
    if(s.edgePopover){popover.style.left=s.edgePopover.x+'px';popover.style.top=s.edgePopover.y+'px';popover.style.transform='none';return;}
    var pair=(s.selectedEdge||'').split('|'),source=root.querySelector('[data-scenario-step="'+pair[0]+'"]'),target=root.querySelector('[data-scenario-step="'+pair[1]+'"]'),line=root.querySelector('[data-scenario-edge-line="'+s.selectedEdge+'"]'),human=root.querySelector('.scenario-human-card');
    var obstacles=[source,target,human].filter(Boolean).map(function(el){var r=el.getBoundingClientRect();return{left:r.left-vr.left-12,top:r.top-vr.top-12,right:r.right-vr.left+12,bottom:r.bottom-vr.top+12,weight:5};});
    if(line){var lr=line.getBoundingClientRect(),mx=(lr.left+lr.right)/2-vr.left,my=(lr.top+lr.bottom)/2-vr.top;obstacles.push({left:mx-80,top:my-55,right:mx+80,bottom:my+55,weight:3});}
    var maxX=Math.max(pad,vr.width-w-pad),maxY=Math.max(pad,vr.height-h-pad),candidates=[{x:pad,y:pad},{x:maxX,y:pad},{x:pad,y:maxY},{x:maxX,y:maxY},{x:Math.max(pad,(vr.width-w)/2),y:pad},{x:Math.max(pad,(vr.width-w)/2),y:maxY}];
    var best=candidates.map(function(c){var box={left:c.x,top:c.y,right:c.x+w,bottom:c.y+h},score=obstacles.reduce(function(sum,o){return sum+overlapArea(box,o)*o.weight;},0);return{x:c.x,y:c.y,score:score};}).sort(function(a,b){return a.score-b.score;})[0];
    s.edgePopover={x:Math.round(best.x),y:Math.round(best.y)};popover.style.left=s.edgePopover.x+'px';popover.style.top=s.edgePopover.y+'px';popover.style.transform='none';
  }
  function placeNodeDetail(root,s){
    if(!s.inspectNode)return;
    var viewport=root.querySelector('[data-scenario-viewport]'),detail=root.querySelector('.scenario-node__detail'),node=root.querySelector('[data-scenario-step="'+s.inspectNode+'"]');
    if(!viewport||!detail||!node)return;
    var layout=graphLayout(s),pos=layout.positions[s.inspectNode];if(!pos)return;
    var narrow=viewport.clientWidth<=720,placeLeft=!narrow&&(pos.x+node.offsetWidth/2)>layout.width/2;
    detail.classList.toggle('is-left',placeLeft);detail.classList.toggle('is-bottom',narrow);
    var scale=s.graphView.scale,reservedWidth=narrow?0:Math.min(detail.offsetWidth+32,viewport.clientWidth-260),reservedHeight=narrow?Math.min(detail.offsetHeight+28,viewport.clientHeight-150):0;
    var visibleLeft=placeLeft?reservedWidth:0,visibleRight=!narrow&&!placeLeft?viewport.clientWidth-reservedWidth:viewport.clientWidth,visibleBottom=narrow?viewport.clientHeight-reservedHeight:viewport.clientHeight;
    var targetX=visibleLeft+(visibleRight-visibleLeft)/2,targetY=visibleBottom/2;
    s.graphView.x=targetX-(pos.x+node.offsetWidth/2)*scale;s.graphView.y=targetY-(pos.y+node.offsetHeight/2)*scale;s.focusKey='inspect-positioned';applyView(root,s);
    node.focus({preventScroll:true});
  }
  function centerCurrent(root,s,force){var viewport=root.querySelector('[data-scenario-viewport]');if(!viewport)return;var ids=focusIds(s),key=ids.slice().sort().join('|')+'@'+s.version+'@'+(s.inspectNode?'inspect':s.selectedEdge?'edge':'auto');if(!force&&s.focusKey===key){applyView(root,s);return;}var layout=graphLayout(s),pts=ids.map(function(id){var p=layout.positions[id],node=root.querySelector('[data-scenario-step="'+id+'"]');return p?{x:p.x,y:p.y,w:node?node.offsetWidth:220,h:node?node.offsetHeight:124}:null;}).filter(Boolean);if(!pts.length)return;var minX=Math.min.apply(null,pts.map(function(p){return p.x;})),maxX=Math.max.apply(null,pts.map(function(p){return p.x+p.w;})),minY=Math.min.apply(null,pts.map(function(p){return p.y;})),maxY=Math.max.apply(null,pts.map(function(p){return p.y+p.h;}));var w=maxX-minX,h=maxY-minY,vw=viewport.clientWidth,vh=viewport.clientHeight;var scale=Math.max(.58,Math.min(1.08,Math.min((vw-170)/w,(vh-150)/h)));s.graphView={scale:scale,x:vw/2-(minX+maxX)/2*scale,y:vh/2-(minY+maxY)/2*scale};s.focusKey=key;applyView(root,s);}
  function bindGraph(root,container,task){var s=task.scenario,viewport=root.querySelector('[data-scenario-viewport]');if(!viewport)return;requestAnimationFrame(function(){centerCurrent(root,s,false);requestAnimationFrame(function(){placeNodeDetail(root,s);placeEdgePopover(root,s);});});
    viewport.addEventListener('wheel',function(e){if(e.target.closest('.scenario-human-card,.scenario-edge-popover,.scenario-agent-profile'))return;e.preventDefault();var r=viewport.getBoundingClientRect(),old=s.graphView.scale,next=Math.max(.45,Math.min(1.45,old*(e.deltaY<0?1.1:.9))),px=e.clientX-r.left,py=e.clientY-r.top;s.graphView.x=px-(px-s.graphView.x)*next/old;s.graphView.y=py-(py-s.graphView.y)*next/old;s.graphView.scale=next;s.focusKey='manual';applyView(root,s);},{passive:false});
    var drag=null;viewport.addEventListener('pointerdown',function(e){if(e.target.closest('button,[data-scenario-step],[data-scenario-edge],.scenario-edge-popover,.scenario-human-card,.scenario-agent-profile'))return;drag={x:e.clientX,y:e.clientY,ox:s.graphView.x,oy:s.graphView.y};viewport.setPointerCapture(e.pointerId);viewport.classList.add('is-dragging');});viewport.addEventListener('pointermove',function(e){if(!drag)return;s.graphView.x=drag.ox+e.clientX-drag.x;s.graphView.y=drag.oy+e.clientY-drag.y;s.focusKey='manual';applyView(root,s);});viewport.addEventListener('pointerup',function(){drag=null;viewport.classList.remove('is-dragging');});
    var popover=root.querySelector('.scenario-edge-popover'),handle=root.querySelector('[data-scenario-edge-drag]'),popDrag=null;if(popover&&handle){handle.addEventListener('pointerdown',function(e){e.preventDefault();e.stopPropagation();var r=popover.getBoundingClientRect(),vr=viewport.getBoundingClientRect();popDrag={x:e.clientX,y:e.clientY,left:r.left-vr.left,top:r.top-vr.top};handle.setPointerCapture(e.pointerId);popover.classList.add('is-dragging');});handle.addEventListener('pointermove',function(e){if(!popDrag)return;var maxX=Math.max(8,viewport.clientWidth-popover.offsetWidth-8),maxY=Math.max(8,viewport.clientHeight-popover.offsetHeight-8),x=Math.max(8,Math.min(maxX,popDrag.left+e.clientX-popDrag.x)),y=Math.max(8,Math.min(maxY,popDrag.top+e.clientY-popDrag.y));s.edgePopover={x:Math.round(x),y:Math.round(y)};popover.style.left=s.edgePopover.x+'px';popover.style.top=s.edgePopover.y+'px';popover.style.transform='none';});handle.addEventListener('pointerup',function(){popDrag=null;popover.classList.remove('is-dragging');});}
  }
  function render(container,task){
    rememberHost(task&&task.scenario,container);
    if(!container||!task||!task.scenario)return;var s=task.scenario,root=document.createElement('section');root.className='scenario-flow scenario-graph-flow'+(s.stage==='done'?' is-complete':'')+(s.expanded?' is-expanded':'');root.setAttribute('aria-label','动态编排流程本地模拟');
    var execution=s.decision.complex?executionListHtml(s):simpleHtml(s);
    var clarifying=window.LeBuddyClarification&&window.LeBuddyClarification.pending(task);
    if(clarifying)execution='';
    else if(s.decision.complex&&s.stage!=='done')execution='<div class="scenario-simple-status"><strong>'+(s.stage==='running'?'正在执行':s.stage==='paused'?'已暂停':'等待执行')+'</strong>'+window.LeBuddyExecution.time(s)+'</div>'+execution;
    if(window.TaskView&&window.TaskView.setScenarioOutputs)window.TaskView.setScenarioOutputs(task,allArtifacts(s));
    var previous=(s.rounds||[]).map(pastRoundHtml).join('');
    var current=userMessageHtml(s.query,s.round||1,0,'第 '+(s.round||1)+' 轮任务'),used=0;
    (s.revisions||[]).forEach(function(rev,i){current+=revisionHtml(rev);if(s.updates[i]){current+=userMessageHtml(s.updates[i],s.round||1,i+1,'执行中的补充');used=i+1;}});
    for(var i=used;i<s.updates.length;i++)current+=userMessageHtml(s.updates[i],s.round||1,i+1,'执行中的补充');
    var feedback=s.lastAdjustment?'我已根据你的新输入局部更新后续安排。':(s.decision.complex?'我会按依赖关系协调多个 Agent，并持续更新执行进展。':'我会直接处理这个问题。');
    var currentAgent=s.decision.complex?'编排 Agent':'入口 Agent';
    var intro='';
    var disclaimer='';
    var mapDrawer=!clarifying&&s.decision.complex?mapDrawerHtml(s):'';
    var actionButtons=window.TaskView&&window.TaskView.replyActionsHtml?window.TaskView.replyActionsHtml(null,false):'<div class="tv-msg__actions"><button class="tv-act tv-act--icon" type="button" data-tv="copy" aria-label="复制" title="复制"><img src="./assets/icons/basic-copy-16.svg" width="14" height="14" alt=""></button><button class="tv-act tv-act--icon" type="button" data-tv="branch" aria-label="压缩当前上下文并新开对话" title="压缩当前上下文并新开对话"><img src="./assets/icons/basic-invoke-16.svg" width="14" height="14" alt=""></button></div>';
    var replyActions='<div class="tv-msg__footer">'+actionButtons+'<div class="tv-msg__meta"><span>回复于 刚刚</span></div></div>';
    var agent=clarifying?'':'<article class="tv-msg tv-msg--ai scenario-agent-message scenario-agent-message--current"><div class="tv-msg__avatar">✦</div><div class="tv-msg__col">'+agentIdentityHtml(currentAgent,s.decision.complex?'conversation-avatar-ca02.png':'conversation-avatar-ca01.png')+execution+intro+adjustmentHtml(s)+mapDrawer+resultHtml(s)+disclaimer+replyActions+'</div></article>';
    root.innerHTML=tocHtml(s)+'<main class="scenario-conversation">'+previous+current+agent+'</main>';
    var old=container.querySelector('.scenario-flow');if(old)old.replaceWith(root);else container.insertBefore(root,container.firstChild);
    syncApprovalDock(container,task);
    if(window.LeBuddyClarification)window.LeBuddyClarification.mount(root.querySelector('.scenario-conversation'),task);
    var inner=container.closest('.tv__inner');if(inner)inner.classList.add('tv__inner--scenario');
    if(s.scrollToTurn){var scrollId=s.scrollToTurn;s.scrollToTurn='';requestAnimationFrame(function(){var target=container.querySelector('#'+scrollId),reply=container.querySelector('.scenario-agent-message--current');if(target){target.scrollIntoView({behavior:'smooth',block:'start'});target.animate([{opacity:.45,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{duration:280,easing:'ease-out'});}if(reply)reply.animate([{opacity:.35,transform:'translateY(12px)'},{opacity:1,transform:'translateY(0)'}],{duration:360,easing:'ease-out'});});}
    root.addEventListener('click',function(e){
      var file=e.target.closest('[data-scenario-file]');if(file){if(window.TaskView&&window.TaskView.openOutput)window.TaskView.openOutput(file.getAttribute('data-scenario-file'));return;}
      var agent=e.target.closest('[data-scenario-agent]');if(agent){s.selectedAgent=agent.getAttribute('data-scenario-agent');s.selectedEdge='';s.edgePopover=null;render(container,task);return;}
      if(e.target.closest('[data-scenario-agent-close]')){s.selectedAgent='';render(container,task);return;}
      if(e.target.closest('[data-scenario-node-close]')){s.expandedNodes={};s.inspectNode='';render(container,task);return;}
      var node=e.target.closest('[data-scenario-step]');if(node&&!e.target.closest('button')&&!e.target.closest('.scenario-node__detail')){var id=node.getAttribute('data-scenario-step'),opening=!s.expandedNodes[id];s.expandedNodes={};s.expandedNodes[id]=opening;s.inspectNode=opening?id:'';s.selectedEdge='';s.edgePopover=null;s.focusKey='';render(container,task);return;}
      var jump=e.target.closest('[data-scenario-jump]');if(jump){s.activeTurn=jump.getAttribute('data-scenario-jump');var target=root.querySelector('#'+s.activeTurn);if(target)target.scrollIntoView({behavior:'smooth',block:'start'});root.querySelectorAll('[data-scenario-jump]').forEach(function(x){x.classList.toggle('is-active',x===jump);});return;}
      var edge=e.target.closest('[data-scenario-edge]');if(edge){var edgeKey=edge.getAttribute('data-scenario-edge');if(s.selectedEdge!==edgeKey)s.edgePopover=null;s.selectedEdge=edgeKey;s.expandedNodes={};s.inspectNode='';s.focusKey='';render(container,task);return;}
      if(e.target.closest('[data-scenario-edge-close]')){s.selectedEdge='';s.edgePopover=null;render(container,task);return;}
      var grant=e.target.closest('[data-scenario-grant]');if(grant){authorize(container,task,Number(grant.getAttribute('data-scenario-grant')),'granted');return;}
      var decline=e.target.closest('[data-scenario-decline]');if(decline){authorize(container,task,Number(decline.getAttribute('data-scenario-decline')),'denied');return;}
      var zoom=e.target.closest('[data-scenario-zoom]');if(zoom){s.graphView.scale=Math.max(.45,Math.min(1.45,s.graphView.scale+(zoom.getAttribute('data-scenario-zoom')==='in'?.12:-.12)));s.focusKey='manual';applyView(root,s);return;}
      if(e.target.closest('[data-scenario-focus]')){s.inspectNode='';s.focusKey='';centerCurrent(root,s,true);return;}
      if(e.target.closest('[data-scenario-edit]')){s.editPanelOpen=true;render(container,task);return;}
      if(e.target.closest('[data-scenario-edit-close]')){s.editPanelOpen=false;render(container,task);return;}
      if(e.target.closest('[data-scenario-map]')){s.graphExpanded=!s.graphExpanded;if(!s.graphExpanded)s.mapDrawerSeen=false;render(container,task);return;}
      if(e.target.closest('[data-scenario-process]')){s.expanded=!s.expanded;if(!s.expanded){s.graphExpanded=false;s.mapDrawerSeen=false;}render(container,task);return;}
      if(e.target.closest('[data-scenario-collapse]')){s.expanded=false;s.mapDrawerSeen=false;render(container,task);return;}
      if(e.target.closest('[data-scenario-expand]')){s.expanded=!s.expanded;render(container,task);return;}
      if(e.target.closest('[data-scenario-resume]'))resume(container,task);
    });
    root.addEventListener('submit',function(e){
      var form=e.target.closest('[data-scenario-edit-form]');if(!form)return;
      e.preventDefault();var input=form.querySelector('[data-scenario-edit-query]'),value=(input&&input.value||'').trim();
      if(!value){if(input){input.setAttribute('aria-invalid','true');input.focus();}return;}
      s.editPanelOpen=false;if(followUp(task,value))render(container,task);
    });
    bindGraph(root,container,task);if(s.stage==='ready')start(container,task);
  }
  function resume(container,task){var s=task.scenario;s.steps.forEach(function(x){if(x.status==='paused'||x.status==='running')x.status='queued';});s.stage='ready';s.focusKey='';start(container,task);}
  function completedRound(s){return{round:s.round||1,query:s.query,updates:s.updates.slice(),result:s.result,artifacts:(s.artifacts||[]).slice(),decision:Object.assign({},s.decision),steps:s.steps.map(function(x){return Object.assign({},x,{events:(x.events||[]).slice()});})};}
  function beginNewRound(s,text){
    var records=(s.rounds||[]).concat([completedRound(s)]),round=(s.round||1)+1,next=plan(text);
    if(/不要发|不发群|无需发送|别发|不要同步/.test(text)){next.tools=next.tools.filter(function(x){return x.id!=='team';});next.steps=steps(next);}
    Object.keys(s).forEach(function(key){delete s[key];});Object.keys(next).forEach(function(key){s[key]=next[key];});s.rounds=records;s.round=round;s.activeTurn=turnId(round,0);s.scrollToTurn=s.activeTurn;
  }
  function followUp(task,text){
    if(!task||!task.scenario)return false;
    var s=task.scenario;cancel(s);
    if(s.stage==='done'){beginNewRound(s,text);return true;}
    s.updates.push(text);s.activeTurn=turnId(s.round||1,s.updates.length);s.scrollToTurn=s.activeTurn;
    if(/停止|暂停|先别做|取消执行|打断/.test(text)){
      s.stage='paused';s.steps.forEach(function(x){if(x.status==='running'){x.status='paused';event(x,'用户暂停：'+text);}});s.focusKey='';return true;
    }
    archive(s);var previous=s.steps.slice(),oldVersion=s.version;s.revisions.push({version:oldVersion,doneCount:previous.filter(function(x){return x.status==='done';}).length,total:previous.length});s.currentQuery+='\n补充要求：'+text;s.version++;
    var nextDecision=route(s.currentQuery),compact=/只要|仅需|只需/.test(text)&&/一句话|简单回答|直接回答|摘要/.test(text);
    if(compact){nextDecision.complex=false;nextDecision.reason='用户缩小了交付范围，已改由入口 Agent 直接处理。';}
    else nextDecision.reason='已结合最新补充重新判断任务，并自动调整后续流程。';
    s.decision=nextDecision;
    s.selectedAgents=nextDecision.complex?(nextDecision.data?['data','research','writer']:['research','writer']):[];
    if(nextDecision.complex&&/核对|审校|复核|检查/.test(text)&&s.selectedAgents.indexOf('review')<0)s.selectedAgents.push('review');
    if(/不要核对|不用核对|无需核对/.test(text))s.selectedAgents=s.selectedAgents.filter(function(id){return id!=='review';});
    var desired=[];if(!compact&&nextDecision.data)desired.push('sales');if(!compact&&nextDecision.share&&!/不要发|不发群|无需发送|别发|不要同步/.test(s.currentQuery))desired.push('team');
    var oldTools=s.tools;s.tools=desired.map(function(id){var old=oldTools.filter(function(x){return x.id===id;})[0],source=tools.filter(function(x){return x.id===id;})[0];return old||{id:id,name:source.name,scope:source.scope,status:'pending'};});
    var rebuilt=steps(s);rebuilt.forEach(function(x){var old=previous.filter(function(item){return item.id===x.id;})[0];if(!old)return;x.events=(old.events||[]).slice();if(old.status==='done'){x.status='done';x.output=old.output;}else if(old.status==='running'||old.status==='paused'){x.status='queued';x.output='已收到补充，准备按新要求继续';event(x,'当前节点收到补充，后续处理已更新');}else{x.output=old.output||'';}});s.steps=rebuilt;
    var oldIds=previous.map(function(x){return x.id;}),newIds=rebuilt.map(function(x){return x.id;}),added=rebuilt.filter(function(x){return oldIds.indexOf(x.id)<0;}).map(function(x){return x.title;}),removed=previous.filter(function(x){return newIds.indexOf(x.id)<0;}).map(function(x){return x.title;}),resumeNode=rebuilt.filter(function(x){return x.status!=='done';})[0]||rebuilt[rebuilt.length-1];s.lastAdjustment={preserved:rebuilt.filter(function(x){return x.status==='done';}).length,added:added,removed:removed,resumeAt:resumeNode.title};
    var marker=stepBy(s,'plan')||s.steps.filter(function(x){return x.status!=='done';})[0]||s.steps[0];event(marker,'收到补充，已局部调整未完成流程：'+text);s.result='';s.expanded=true;s.stage='ready';s.inspectNode='';s.focusKey='';return true;
  }
  function authorize(container,task,index,status){var s=task.scenario,t=s.tools[index];if(!t||t.status!=='pending')return;t.status=status;var node=s.steps.filter(function(x){return x.requires===t.id;})[0];event(node,t.name+(status==='granted'?' 已允许使用':' 已跳过，按受限范围继续'));s.focusKey='';if(s.stage==='waiting'){s.stage='ready';render(container,task);return;}render(container,task);if(s.stage==='running')later(s,function(){wave(container,task);},60);}
  window.LeBuddyScenario={hold:function(task){cancel(task.scenario);if(task.scenario.stage!=='done')task.scenario.stage='clarifying';},matches:function(q){if(/竞品分析|分析竞品|竞争对手分析|分析竞争对手/.test(q)&&!/分析数据/.test(q))return false;return/分析数据/.test(q)||(/销售|客户|CRM|周报|团队群|增长机会|业务数据/.test(q)&&/分析|周报|报告|总结|机会/.test(q));},plan:plan,render:render,followUp:followUp,route:route,start:start};
})();
