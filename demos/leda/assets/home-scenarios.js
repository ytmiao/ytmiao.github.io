(function(){
 'use strict';
 var icons={task:'navigation-nav-chat-20-default.svg',document:'basic-file-management-16.svg',meeting:'basic-user-count-16.svg',project:'basic-switch-item-16.svg',research:'basic-search-16.svg',automation:'navigation-nav-scheduled-tasks-20-default.svg'};
 var scenes={
  newcomer:{name:'全新用户',title:'从手头的一件事开始',summary:'告诉乐搭你想完成什么，或带来一份已有材料。',user:'你好，欢迎来到乐搭',usage:'0',projects:[],tasks:[],recent:[],secondary:[],logic:{intro:'没有历史，也没有已连接的工作来源。首页只帮助用户迈出第一步，不虚构个人待办。',primary:'唯一主行动是开始一件真实工作。描述目标和提供材料是同一个起点的两种方式。',secondary:'不展示。没有事实依据时，不用通用任务卡填满页面。',recent:'诚实呈现空状态。第一次提交任务后，工作会出现在这里。',personal:'先获取用户本次表达的目标；不要求先选职业、配置偏好或创建项目。'}} ,
  ongoing:{name:'有进行中的工作',user:'下午好，林然',title:'今天的工作有了这些进展',summary:'两项工作正在处理中，访谈纪要已整理，客户试点范围需要你确认。',usage:'5.8k',projects:['官网新版发布'],tasks:['客户访谈纪要','客户试点范围确认'],
   primary:{type:'meeting',kind:'待你确认',title:'确定星河客户的试点范围',description:'下午沟通前，需要确定先覆盖一个部门，还是直接开展跨部门试点。两个方向的差异已整理好。',outcome:'确认范围后，助手会据此准备会前简报与试点验收清单。',button:'查看选项并确认',source:'星河客户 · 今天 16:00 沟通',why:'下午的客户沟通是明确时间窗口。这项范围选择需要你判断，会影响简报和试点验收条件；其他两项工作仍可继续处理。',draft:['方案 A：先选一个部门试点，资料范围明确，验证成本较低。','方案 B：直接跨部门试点，能更早验证资料隔离，但需要补充权限规则。','确认后：按选定范围整理会前简报、资料清单和试点验收条件。']},
   secondary:[{type:'document',kind:'成果已就绪',title:'客户访谈的共性需求已提炼',description:'4 场访谈已整理成纪要，提炼出 3 个共性需求和 2 处待核对的分歧，可以直接查看结论。',button:'查看结论',source:'独立任务 · 今天 11:20',draft:['共性需求：缩短检索时间、明确资料权限、保留答案出处。','分歧一：不同团队对覆盖范围和响应速度的优先级不同。','分歧二：部分资料可以跨部门复用，部分资料需要单独授权。']},{type:'project',kind:'有变化',title:'客户补充了跨部门权限要求',description:'新增要求影响试点的资料范围与验收条件。相关差异已标出，可先了解影响，再决定是否调整方案。',button:'查看变化与影响',source:'客户需求记录 · 今天 13:20',draft:['新增要求：跨部门资料需要按角色隔离，并保留访问记录。','影响一：试点资料需区分公开、部门内和单独授权三个范围。','影响二：验收清单需加入权限隔离与答案来源检查。']}],
   recent:[['document','星河客户需求记录','个人文档 · 客户沟通','今天 13:20'],['research','企业知识库工具对比','独立任务 · 研究分析','昨天'],['project','官网新版发布','项目 · 协作中','今天 11:30'],['meeting','上周客户访谈纪要','会议材料 · 已整理','周一'],['automation','每周行业信息汇总','自动任务 · 已有结果','周一']],
   logic:{intro:'独立任务、项目协作和多类工作共用同一种首页结构。内容来源只影响推荐内容与排序，不再拆成不同页面状态。',primary:'会前准备有明确时间窗口和可用材料，因此成为首要行动；项目不会天然排在前面。',secondary:'保留一项个人工作接续和一项项目反馈，让用户看见重点之外的工作。',recent:'用一张列表承接全部来源。工作对象明确显示归属，不把个人材料自动并入项目。',personal:'日历时间＋已有材料＋最近研究＋本人待处理反馈。每条推荐都能解释来源和排序原因。'}},
  quiet:{name:'暂无待推进',user:'下午好，林然',title:'当前的工作都已妥善收尾',summary:'没有需要优先处理的事项。你可以回看成果，也可以开始新的工作。',usage:'1.2k',projects:[],tasks:['内部分享材料','客户访谈总结'],secondary:[],recent:[['document','内部分享材料 · 最终版','独立任务 · 已完成','今天 10:30'],['document','客户访谈总结','个人文档 · 已完成','昨天'],['research','知识库试点建议','独立研究 · 已归档','周一']],logic:{intro:'没有待办不等于没有价值，也不需要制造紧迫感。保留工作入口，允许首页安静下来。',primary:'不强推一件“应该做”的事。用轻量状态确认工作已收尾，提供回看成果的入口。',secondary:'不展示。没有合格候选，就不补上无关的行业新闻或通用任务。',recent:'把已完成文档、研究和任务保留下来，支持重新打开与复用。',personal:'尊重完成状态和用户取舍。不会因为首页需要内容，就反复推荐已完成或已忽略的事项。'}}
 };
 var active='newcomer',completed={},currentAction=null,selectedCategory=null,toastTimer,showAll=false;
 var recentResults=[
  {name:'内部分享材料.docx',meta:'最终版 · 今天 10:30',draft:['分享主题：团队如何更高效地获取和复用已有知识。','内容结构：问题背景、调研发现、典型使用场景与试点建议。','当前状态：已完成，可直接回看或继续复用。']},
  {name:'客户访谈总结.docx',meta:'已完成 · 昨天',draft:['主要发现：资料分散、检索成本高、信息来源需要可追溯。','需求整理：按使用场景归纳问题，区分共识与分歧。','后续参考：保留原始访谈依据，便于复核和二次研究。']},
  {name:'知识库试点建议.docx',meta:'研究成果 · 周一',draft:['试点范围：从一组明确的业务问题和已有资料开始。','验证方向：答案质量、资料覆盖与权限控制。','评估方式：结合实际使用反馈，决定后续扩展范围。']}
 ];
 var actionFiles={
  '完成企业知识库工具对比':{name:'企业知识库工具对比.docx',meta:'研究草稿 · 昨天编辑',icon:'files-file-word-36.svg'},
  '审阅用户访谈纪要':{name:'用户访谈纪要.docx',meta:'初稿 · 4 场访谈',icon:'files-file-word-36.svg'},
  '审阅发布说明草稿':{name:'新版官网发布说明.docx',meta:'项目文档 · 草稿',icon:'files-file-word-36.svg'},
  '确定星河客户的试点范围':{name:'星河客户需求记录.docx',meta:'决策参考 · 今天 13:20 更新',icon:'files-file-word-36.svg'},
  '客户访谈的共性需求已提炼':{name:'客户访谈纪要.docx',meta:'已整理 · 4 场访谈',icon:'files-file-word-36.svg'},
  '接着完成知识库工具对比':{name:'企业知识库工具对比.docx',meta:'研究草稿 · 待补充结论',icon:'files-file-word-36.svg'}
 };
 var $=function(s){return document.querySelector(s);};
 function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
 function image(type){return '<img src="./assets/icons/'+(icons[type]||icons.task)+'" alt="">';}
 function number(n){return '<span class="structure-number">'+n+'</span>';}
 function notify(s){clearTimeout(toastTimer);$('#previewToast').textContent=s;$('#previewToast').hidden=false;toastTimer=setTimeout(function(){$('#previewToast').hidden=true;},2200);}
 function scene(){return scenes[active];}
 function isActionScene(){return active==='ongoing';}
 function isEmptyScene(){return active==='newcomer'||active==='quiet';}
 function setComposerExpanded(expanded,focus){$('#previewPrompt').hidden=!expanded;$('#promptExpand').hidden=expanded;$('#promptExpand').setAttribute('aria-expanded',String(expanded));var draft=$('#previewInput').value.trim();$('#promptMiniHint').textContent=draft||($('#attachmentName').textContent?'已添加材料：'+$('#attachmentName').textContent:'给我一个任务，或描述你想完成的事…');$('#promptMiniHint').classList.toggle('has-draft',!!draft);if(expanded&&focus)$('#previewInput').focus();}
 function candidates(){var s=scene(),all=(s.primary?[s.primary]:[]).concat(s.secondary);return all.filter(function(a){return !(completed[active]||[]).includes(a.title);});}
 function renderTabs(){ $('#sceneTabs').innerHTML=Object.keys(scenes).map(function(id){return '<button role="tab" type="button" aria-selected="'+(id===active)+'" data-scene="'+id+'">'+scenes[id].name+'</button>';}).join('');$('#sceneTabs').setAttribute('role','tablist'); }
 function renderSidebar(){var s=scene();$('#tokenCount').textContent=s.usage;$('#sidebarGroups').innerHTML='<section class="sidebar-group"><div class="group-title"><span>项目</span><button type="button" data-start="project" aria-label="开始新项目">＋</button></div>'+(s.projects.length?s.projects.map(function(p){return '<button type="button" class="sidebar-entry" data-work-title="'+esc(p)+'">'+image('project')+esc(p)+'</button><button class="sidebar-entry child" type="button" data-work-title="核对官网移动端修改">核对官网移动端修改</button>';}).join(''):'<p class="sidebar-empty">还没有项目</p>')+'</section><section class="sidebar-group"><div class="group-title"><span>独立任务</span></div>'+(s.tasks.length?s.tasks.map(function(t){return '<button class="sidebar-entry" type="button" data-work-title="'+esc(t)+'">'+image('task')+esc(t)+'</button>';}).join(''):'<p class="sidebar-empty">还没有独立任务</p>')+'</section>';}
 function primary(a){
  var integrated=isActionScene();
  return '<article class="primary-action"><button type="button" class="primary-card-target" data-action="'+esc(a.title)+'" aria-label="'+esc(a.button+'：'+a.title)+'"></button>'+recommendationMeta(a,'action-eyebrow')+'<h3>'+esc(a.title)+'</h3><p class="action-description">'+esc(a.description)+'</p>'+primaryPreview(a)+(integrated&&actionFiles[a.title]?fileCard(a):'<div class="outcome">'+image('document')+'<span>'+esc(a.outcome||a.description)+'</span></div>')+'</article>';
 }
 function primaryPreview(a){
  var items=a.title==='确定星河客户的试点范围'?[['方案 A · 单部门试点','范围明确，验证成本较低。'],['方案 B · 跨部门试点','更早验证协作价值，需补充权限规则。']]:(a.draft||[]).slice(0,2).map(function(line){var parts=line.split('：');return [parts.shift(),parts.join('：')];});
  if(!items.length)return '';
  return '<section class="primary-preview" aria-label="核心内容预览">'+items.map(function(item){return '<div class="preview-option"><b>'+esc(item[0])+'</b><p>'+esc(item[1])+'</p></div>';}).join('')+'</section>'+(a.outcome?'<p class="primary-preview-note">'+esc(a.outcome)+'</p>':'');
 }
 function recommendationMeta(a,cls){return '<div class="'+cls+'"><span class="recommendation-kind">'+imageInline(a.type)+esc(a.kind)+'</span><span class="recommendation-source">'+esc(a.source)+'</span></div>';}
 function fileCard(a){var f=actionFiles[a.title];if(!f)return '';return '<button type="button" class="home-file-card" data-preview-file="'+esc(a.title)+'" aria-label="预览文件：'+esc(f.name)+'"><img src="./assets/icons/'+f.icon+'" width="36" height="36" alt=""><span class="home-file-copy"><b>'+esc(f.name)+'</b><small>'+esc(f.meta)+'</small></span><span class="home-file-open" aria-hidden="true">↗</span></button>';}
 function secondaryCard(a){
  var content=recommendationMeta(a,'secondary-meta')+'<h3>'+esc(a.title)+'</h3><p>'+esc(a.description)+'</p>';
  return '<article class="secondary-action"><button type="button" class="secondary-card-target" data-action="'+esc(a.title)+'" aria-label="'+esc(a.button+'：'+a.title)+'"></button>'+content+fileCard(a)+'</article>';
 }
 function imageInline(type){return '<img src="./assets/icons/'+(icons[type]||icons.task)+'" width="14" height="14" alt="">';}
 function recentRows(){return scene().recent.slice(0,showAll?20:3).map(function(r){return '<button class="recent-row" type="button" data-work-title="'+esc(r[1])+'"><span class="recent-icon">'+image(r[0])+'</span><span class="recent-copy"><b>'+esc(r[1])+'</b><small>'+esc(r[2])+'</small></span><span class="recent-time">'+esc(r[3])+'</span></button>';}).join('');}
 function workSummary(){return (completed.ongoing||[]).includes(scenes.ongoing.primary.title)?'试点范围已确认，两项工作正在处理中，访谈成果可随时查看。':scenes.ongoing.summary;}
 function renderHome(){var s=scene(),all=candidates(),body='<header class="greeting"><div class="greeting-label"><img src="./assets/figma-home/welcome-avatar.png" width="40" height="40" alt="乐搭"></div><h2><span>'+esc(s.user)+'</span><em>，'+esc(s.title)+'</em></h2><p>'+esc(isActionScene()?workSummary():s.summary)+'</p></header>';
  if(active==='newcomer'){$('#homeContent').className='home-content new-user';$('#homeContent').innerHTML=body;return;}
  if(active==='quiet'){
   $('#homeContent').className='home-content quiet-home';
   $('#homeContent').innerHTML='<header class="greeting"><div class="greeting-label"><img src="./assets/figma-home/welcome-avatar.png" width="40" height="40" alt="乐搭"></div><h2><span>'+esc(s.user)+'</span></h2><p>当前没有需要推进的事项，已有成果随时可以回看。</p></header>'+resultCards();return;
  }
  if(active==='quiet'||!all.length)body+='<article class="primary-action calm-card"><div class="action-eyebrow">工作状态</div><h3>'+(active==='quiet'?'暂时没有需要你推进的事项':'这一轮建议已处理')+'</h3><p class="action-description">'+(isActionScene()?'已有工作仍可从左侧项目与任务列表继续查看。':'不必为了填满首页再找一件事。已有成果和最近工作仍在这里。')+'</p>'+(isActionScene()?'<button class="secondary-button" data-work-title="'+esc(s.tasks[0]||s.projects[0]||'已有工作')+'">查看已有工作</button>':'<button class="secondary-button" data-scroll-recent>回看最近成果</button>')+'</article>';
  else {
   if((completed[active]||[]).length)body+='<p class="preview-completed">已更新建议：已处理的事项不再重复出现。</p>';
   body+='<section class="home-primary">'+primary(all[0])+'</section>';
   if(all.length>1)body+='<section class="home-secondary" aria-label="补充推荐"><div class="secondary-actions">'+all.slice(1,3).map(secondaryCard).join('')+'</div></section>';
  }
  if(!isActionScene())body+='<section id="recentWork"><div class="recent-head"><h3 class="section-heading">'+number(3)+'最近工作</h3>'+(s.recent.length>3?'<button data-show-all aria-expanded="'+showAll+'">'+(showAll?'收起':'查看全部')+'</button>':'')+'</div>'+(s.recent.length?'<div class="recent-list">'+recentRows()+'</div>':'<div class="empty-recents">还没有工作记录。开始后，你的任务和材料会出现在这里。</div>')+'</section>';
  $('#homeContent').className='home-content'+(isActionScene()?' work-action-layout'+(all.length>1&&(all[0].draft||[]).length>=2?' balanced-layout':''):'');$('#homeContent').innerHTML=body;
 }
 function renderLogic(){
  if(active==='newcomer')renderNewcomerLogic();else if(active==='quiet')renderQuietLogic();else renderActionSceneLogic();
  var callout=$('#logicPanel .logic-callout');
  if(callout)callout.insertAdjacentHTML('beforebegin',contentTypeGuide());else $('#logicPanel').insertAdjacentHTML('beforeend',contentTypeGuide());
 }
 function contentTypeGuide(){
  return '<section class="logic-rule content-type-guide"><h3>全部具体内容类型 · 5 类</h3><dl class="content-type-list">'+[
   ['待你确认','需要本人判断、取舍或授权。','例如：确定试点范围、确认方案方向。'],
   ['成果已就绪','助手或协作者已有可查看的产出。','例如：访谈结论、分析报告、整理好的文档。'],
   ['有变化','出现了会影响当前工作的新信息。','例如：客户新增要求、资料更新影响原结论。'],
   ['提前准备','有明确时间窗口，适合提前准备材料。','例如：会前简报、汇报提纲、交付检查。'],
   ['继续完成','已有明确进度和未完成位置，可以直接接着做。','例如：补齐报告结论、继续编辑已有草稿。']
  ].map(function(item){return '<dt>'+item[0]+'</dt><dd>'+item[1]+'<small>'+item[2]+'</small></dd>';}).join('')+'</dl><p class="content-type-note">以上是内容标识，不是五个固定栏目。按实际工作选取，一个重点加最多两个补充，无需凑齐类型。</p></section>';
 }

 function switchScene(id){if(['independent','project','mixed'].includes(id))id='ongoing';if(!scenes[id])return;active=id;showAll=false;renderTabs();renderSidebar();renderHome();renderLogic();$('#previewInput').value='';$('#attachmentName').textContent='';$('#previewAttachment').value='';setComposerExpanded(false);selectedCategory=isEmptyScene()?'Office 办公':null;renderPromptRecommendations();$('.home-scroll').scrollTop=0;history.replaceState(null,'','#'+active);}
 function findAction(title){var s=scene();return (s.primary?[s.primary]:[]).concat(s.secondary).find(function(a){return a.title===title;});}
 function openAction(a){currentAction=a;var dialog=$('#actionDialog');dialog.innerHTML='<div class="dialog-header"><h2 id="actionTitle">'+esc(a.title)+'</h2><button class="quiet-button" data-close-dialog aria-label="关闭">✕</button></div><p class="dialog-meta">'+esc(a.source||'独立任务')+' · 场景交付示例</p><p>'+esc(a.description||'回到已有工作，继续查看材料和产出。')+'</p><section class="draft-preview"><h3>可接续的内容</h3><ul>'+(a.draft||['已有材料保留在原来的工作中。','后续操作沿用当前上下文，不需要重新描述背景。']).map(function(t){return '<li>'+esc(t)+'</li>';}).join('')+'</ul></section><p class="dialog-meta">此处用于评审首页交互，不会发送消息或修改真实工作数据。</p><footer><button class="secondary-button" data-close-dialog>返回首页</button>'+(findAction(a.title)?'<button class="primary-button" data-complete>标记本次行动已处理</button>':'')+'</footer>';dialog.showModal();}
 var prompts={'创作':[['起草一份方案','帮我起草一份方案，先确认目标、受众和交付要求。'],['整理工作汇报','帮我整理工作汇报，先询问汇报对象、周期和现有材料。']],'研究':[['研究一个主题','帮我研究一个主题，先确认研究问题、范围和输出形式。'],['分析一份数据','帮我分析数据，先确认数据来源和需要回答的问题。']],'整理':[['提炼文档要点','帮我提炼文档要点，请先让我提供材料。'],['整理会议纪要','帮我整理会议纪要，请先让我提供会议记录。']]};
 // Office labels and descriptions come from Figma node 12900:53898.
 prompts['Office 办公']=[['会议纪要','整理 Teams 会议记录，提炼讨论结论、待办事项与负责人'],['邮件速览','汇总未读邮件，提炼重要信息并标记需要回复的事项'],['待办汇总','从邮件与会议记录中提取待办，整理负责人和截止时间'],['文件查找','查找 OneDrive 或 SharePoint 中的项目文件，列出位置与更新时间'],['日程速览','汇总今天的会议与日程，列出时间安排及需要提前准备的事项']];
 prompts['文档创作']=[['方案起草','围绕目标与背景，整理结构清晰、可执行的方案'],['重点提炼','提炼文档核心观点，整理结论与行动建议'],['汇报整理','将零散工作记录整理为清晰的汇报内容'],['文稿润色','优化表达、逻辑与结构，保留原意'],['内容改写','根据目标读者和使用场景调整文稿']];
 prompts['数据分析']=[['趋势分析','分析数据变化，提炼关键趋势与异常信号'],['指标对比','对比不同时间或分组的指标，找出差异'],['图表呈现','选择合适的图表，清晰展示数据结论'],['数据清理','检查缺失、重复和格式问题，整理分析基础'],['分析报告','结合数据与业务问题，整理分析结论']];
 prompts['深度调研']=[['行业研究','明确研究问题，整理行业现状与变化'],['竞品对比','围绕产品定位与功能，梳理竞品差异'],['专题研究','收集并核对资料，形成有来源的专题结论'],['用户洞察','从访谈与反馈中提炼需求、分歧与机会'],['资料综述','梳理多份资料的共识、争议与待验证问题']];
 prompts['创意设计']=[['创意脑暴','围绕目标受众和使用场景探索创意方向'],['页面构思','梳理页面目标、内容层次与关键流程'],['视觉方向','结合品牌与场景，整理视觉表达方向'],['活动策划','从活动目标出发，构思主题与参与方式'],['原型规划','把想法整理为可讨论的最小原型方案']];
 var onboardingCategories=[['Office 办公','office.svg'],['文档创作','document.svg'],['数据分析','analysis.svg'],['深度调研','research.svg'],['创意设计','design.svg']];
 function renderNewcomerLogic(){
  $('#logicPanel').innerHTML='<p class="eyebrow">CONTENT LOGIC</p><h2>全新用户</h2><p class="logic-intro">正文只保留居中的头像与问候，其他区域留白。没有历史数据，就不展示行动卡片或最近工作空列表。</p><section class="logic-rule"><h3>推荐集中在对话框上方</h3><p>默认展开 Office 办公的五条示例。分类与 Office 示例文案来自指定 Figma；其他分类补充对应的起步示例。</p></section><section class="logic-rule"><h3>先选场景，再描述需求</h3><p>五类入口覆盖 Office 办公、文档创作、数据分析、深度调研、创意设计。点击示例后填入对话框，用户可以继续补充。</p></section><section class="logic-rule"><h3>个性化依据</h3><p>新用户还没有工作历史，先提供通用能力起点。示例不代表已连接 Teams、邮箱或文档库，实际处理前需确认材料和访问范围。</p></section><div class="logic-callout"><strong>两个展开状态独立</strong>推荐列表默认展开，输入框默认单行收起。点击输入框或示例时再展开输入区。</div>';
 }
 function renderQuietLogic(){
  $('#logicPanel').innerHTML='<p class="eyebrow">CONTENT LOGIC</p><h2>暂无待推进</h2><p class="logic-intro">以居中的头像、问候和一句状态说明为主，下方直接展示少量成果文档，不重复铺设任务列表或行动卡片。</p><section class="logic-rule"><h3>状态保持轻量</h3><p>如实说明当前没有需要推进的事项，不为填满首页制造新的待办。</p></section><section class="logic-rule"><h3>成果直接可见</h3><p>状态说明下方紧凑展示三份相关文档。文件名、完成状态与更新时间便于快速识别，点击文件即可预览。</p></section><section class="logic-rule"><h3>推荐默认展开</h3><p>输入框上方展示通用场景示例，让用户随时开始新工作；输入框仍保持单行收起。</p></section><section class="logic-rule"><h3>个性化依据</h3><p>展示近期完成且与用户有关的成果，尊重已完成状态，不把旧工作重新包装成待办。</p></section>';
 }
 function resultCards(){
  return '<section class="quiet-results-list" aria-label="最近成果">'+recentResults.map(function(f,i){return '<button type="button" class="home-file-card" data-result-file="'+i+'" aria-label="预览文件：'+esc(f.name)+'"><img src="./assets/icons/files-file-word-36.svg" width="36" height="36" alt=""><span class="home-file-copy"><b>'+esc(f.name)+'</b><small>'+esc(f.meta)+'</small></span><span class="home-file-open" aria-hidden="true">↗</span></button>';}).join('')+'</section>';
 }
 function renderActionSceneLogic(){
  var l=scene().logic;
  $('#logicPanel').innerHTML='<p class="eyebrow">CONTENT LOGIC</p><h2>'+esc(scene().name)+'</h2><p class="logic-intro">用两个展示区域表达主次，内容类型随工作变化，不固定划成“行动项”和“接续”。</p>'+
   '<section class="logic-rule"><h3>一句概况，掌握状态</h3><p>说明哪些工作正在处理、有什么新成果、是否需要本人介入。仅用一句话概括，不增加展开入口或统计卡片。</p></section>'+
   '<section class="logic-rule"><h3>一个重点，最多两个补充</h3><p>左侧采用详细的重点卡，右侧采用两张摘要卡。只有现成文档才显示文件卡片，不要求每条内容都有附件。</p></section>'+
   '<section class="logic-rule"><h3>左详右简，用信息平衡高度</h3><p>左卡按“背景—核心内容预览—相关文件”组织。当前直接对比两种试点范围，并说明确认后的产出；右卡只保留类型、标题、两行左右摘要和必要文件。</p></section>'+
   '<section class="logic-rule"><h3>预览随内容类型变化</h3><p>待你确认：选项与差异；成果已就绪：两三条结论；有变化：前后差异与影响；提前准备：目标、材料和缺口；继续完成：已完成位置与剩余内容。</p></section>'+
   '<section class="logic-rule"><h3>等高优先，不用空白硬撑</h3><p>桌面端让左卡与右侧两张卡整体对齐，相关文件放在左卡底部，只在内容组之间分配少量余量。没有足够预览内容或进入窄屏时恢复自然高度，不重复文案、扩大行距或添加无关内容。</p></section>'+
   '<section class="logic-rule"><h3>个性化依据</h3><p>本人的决策职责、下午沟通的时间窗口、新生成的访谈结论与客户需求更新，共同决定内容与排序。</p></section>'+
   '<div class="logic-callout"><strong>首页与输入框各有职责</strong>首页帮助用户掌握状态、发现新进展、选择介入点。输入框上方推荐帮助用户发现能力与发起新需求。</div>';
 }
 function renderPromptRecommendations(){
  var onboarding=isEmptyScene();$('.prompt-surface').classList.toggle('is-onboarding',onboarding);
  $('.prompt-categories').innerHTML=onboarding?onboardingCategories.map(function(c){return '<button type="button" data-prompt-category="'+c[0]+'" aria-expanded="'+(selectedCategory===c[0])+'" aria-controls="promptExamples"><img src="./assets/onboarding/'+c[1]+'" alt=""><span>'+c[0]+'</span></button>';}).join(''):'<span>试试这样开始</span>'+[['创作','开始创作'],['研究','分析研究'],['整理','整理资料']].map(function(c){return '<button type="button" data-prompt-category="'+c[0]+'" aria-expanded="'+(selectedCategory===c[0])+'" aria-controls="promptExamples">'+imageInline({创作:'document',研究:'research',整理:'document'}[c[0]])+'<span>'+c[1]+'</span></button>';}).join('');
  $('#promptExamples').hidden=!selectedCategory;
  $('#promptExamples').innerHTML=selectedCategory?prompts[selectedCategory].map(function(p,i){return onboarding?'<button type="button" data-example="'+i+'" class="onboarding-example" title="'+esc(p[1])+'"><b>'+esc(p[0])+'</b><span class="example-divider"></span><span class="example-description">'+esc(p[1])+'</span><span class="example-arrow" aria-hidden="true"><img src="./assets/onboarding/recommend-arrow.svg" alt=""></span></button>':'<button type="button" data-example="'+i+'">'+esc(p[0])+' <span aria-hidden="true">↗</span></button>';}).join(''):'';
 }
 document.addEventListener('click',function(e){var n=e.target.closest('button');if(!n)return;
  if(n.dataset.scene){switchScene(n.dataset.scene);return;}
  if(n.hasAttribute('data-result-file')){var result=recentResults[Number(n.dataset.resultFile)];if(result)openAction({title:result.name,source:result.meta,description:'已完成成果，可回看或复用。',draft:result.draft});return;}
  if(n.dataset.action){openAction(findAction(n.dataset.action));return;}
  if(n.dataset.previewFile){var action=findAction(n.dataset.previewFile),file=actionFiles[n.dataset.previewFile];if(action&&file)openAction({title:file.name,source:action.source+' · '+file.meta,description:'文档预览 · '+action.description,draft:action.draft});return;}
  if(n.dataset.workTitle){openAction(findAction(n.dataset.workTitle)||{title:n.dataset.workTitle,source:'最近工作',description:'在原来的上下文中查看已有材料与成果。'});return;}
  if(n.hasAttribute('data-open')){if(scene().primary)openAction(scene().primary);return;}
  if(n.hasAttribute('data-complete')){(completed[active]||(completed[active]=[])).push(currentAction.title);$('#actionDialog').close();renderHome();notify('已处理，下一项建议已更新');return;}
  if(n.hasAttribute('data-close-dialog')){$('#actionDialog').close();return;}
  if(n.hasAttribute('data-show-all')){showAll=!showAll;renderHome();return;}
  if(n.hasAttribute('data-scroll-recent')){$('#recentWork').scrollIntoView({block:'center'});return;}
  if(n.dataset.start){if(n.dataset.start==='attachment')$('#previewAttachment').click();else{if(n.dataset.start==='project')$('#previewInput').value='我想开始一个项目，请先帮我明确目标、范围和交付要求。';setComposerExpanded(true,true);}return;}
  if(n.dataset.promptCategory){var category=n.dataset.promptCategory;selectedCategory=selectedCategory===category?null:category;renderPromptRecommendations();document.querySelector('[data-prompt-category="'+category+'"]').focus({preventScroll:true});return;}
  if(n.hasAttribute('data-example')){$('#previewInput').value=prompts[selectedCategory][Number(n.dataset.example)][1];setComposerExpanded(true,true);$('#promptExamples').hidden=true;selectedCategory=null;document.querySelectorAll('[data-prompt-category]').forEach(function(b){b.setAttribute('aria-expanded','false');});}
 });
 $('#sceneTabs').addEventListener('keydown',function(e){if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();var ids=Object.keys(scenes),index=ids.indexOf(active);switchScene(ids[e.key==='Home'?0:e.key==='End'?ids.length-1:(index+(e.key==='ArrowRight'?1:ids.length-1))%ids.length]);$('#sceneTabs [aria-selected=true]').focus();});
 $('#homeNav').addEventListener('click',function(){$('.home-scroll').scrollTop=0;});
 $('#logicToggle').addEventListener('click',function(){var hidden=$('#reviewLayout').classList.toggle('hide-logic');$('#logicPanel').hidden=hidden;this.setAttribute('aria-pressed',String(!hidden));});
 $('#promptExpand').addEventListener('click',function(){setComposerExpanded(true,true);});$('#promptCollapse').addEventListener('click',function(){setComposerExpanded(false);$('#promptExpand').focus();});
 document.addEventListener('pointerdown',function(e){if(!e.target.closest('.prompt-surface,#actionDialog'))setComposerExpanded(false);});
 $('#previewInput').addEventListener('keydown',function(e){if(e.key==='Escape'){e.preventDefault();setComposerExpanded(false);$('#promptExpand').focus();}});
 $('#attachButton').addEventListener('click',function(){$('#previewAttachment').click();});$('#previewAttachment').addEventListener('change',function(){$('#attachmentName').textContent=this.files[0]?this.files[0].name:'';setComposerExpanded(true,true);});
 $('#previewPrompt').addEventListener('submit',function(e){e.preventDefault();var value=$('#previewInput').value.trim(),file=$('#previewAttachment').files[0];if(!value&&!file){$('#previewInput').focus();return;}openAction({title:'从你的需求开始',source:'独立任务',description:value||(file?'整理材料：'+file.name:''),draft:['第一步：确认目标、已有信息和预期产出。','第二步：把需要你确认的信息集中列出。','第三步：在独立任务中接着完成，并保留材料与过程。']});});
 var more=$('#previewMore'),menu=$('#previewMoreMenu');more.addEventListener('click',function(){if(menu.matches(':popover-open'))menu.hidePopover();else{menu.showPopover();var r=more.getBoundingClientRect();menu.style.left=(r.right+8)+'px';menu.style.top=r.top+'px';}});menu.addEventListener('toggle',function(){more.setAttribute('aria-expanded',String(menu.matches(':popover-open')));});
 $('#actionDialog').addEventListener('click',function(e){if(e.target===this){var r=this.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)this.close();}});
 if(innerWidth<=900){$('#reviewLayout').classList.add('hide-logic');$('#logicPanel').hidden=true;$('#logicToggle').setAttribute('aria-pressed','false');}
 switchScene(location.hash.slice(1)||'newcomer');
})();
