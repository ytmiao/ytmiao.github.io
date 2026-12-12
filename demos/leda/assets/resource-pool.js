(function (root) {
  'use strict';
  function createPool() {
    return {
      id: 'organization-resource-pool', version: 1,
      people: [
        { id:'demo-lin', name:'林然', skills:['content','coordination'], dailyHours:4, authorizedProjects:['p-demo-release'] },
        { id:'demo-yue', name:'岳峰', skills:['decision'], dailyHours:2, authorizedProjects:['p-demo-release'] },
        { id:'designer-chen', name:'陈默', skills:['campaign','ui-assets'], dailyHours:8, authorizedProjects:['p-demo-release'], commitments:[{start:1,end:4,hoursPerDay:4,project:'客户发布会'}] },
        { id:'designer-su', name:'苏岚', skills:['campaign','ui-assets'], dailyHours:6, authorizedProjects:['p-demo-release'], commitments:[], evidence:'已完成 3 次官网宣传图更新', role:'品牌设计', avatar:'conversation-avatar-ca03.png' },
        { id:'designer-zhou', name:'周宁', skills:['campaign','ui-assets'], dailyHours:6, authorizedProjects:['p-demo-release'], commitments:[], evidence:'熟悉产品截图与移动端宣传素材', role:'产品视觉', avatar:'conversation-avatar-ca04.png' },
        { id:'designer-he', name:'何悦', skills:['campaign','ui-assets'], dailyHours:6, authorizedProjects:['p-demo-release'], commitments:[{start:1,end:3,hoursPerDay:6,project:'季度品牌活动'}], evidence:'品牌设计专家' },
        { id:'engineer-li', name:'李航', skills:['frontend'], dailyHours:6, authorizedProjects:['p-demo-release'], commitments:[], evidence:'官网集成经验' }
      ],
      agents:[{id:'demo-design-agent',name:'页面设计 Agent',skills:['ui-edit','page-integration'],capacity:1},{id:'promo-agent',name:'素材制作 Agent',skills:['batch-export','consistency-check'],capacity:1,authorizedProjects:['p-demo-release'],role:'素材自动化专家',evidence:'支持多尺寸批量导出、UI 与品牌一致性核对',avatar:'../figma-final/agent-02.png'},{id:'demo-test-agent',name:'测试 Agent',skills:['release-check'],capacity:1}],
      skills:[{id:'skill-promo',name:'宣传图多尺寸导出',agentId:'promo-agent',formats:['官网头图','社媒方图','移动端截图'],durationHours:1},{id:'skill-visual-check',name:'UI 与宣传图一致性核对',agentId:'promo-agent',durationHours:1}],
      tools:[{id:'tool-design',name:'设计文件服务',permission:'project-write',projectIds:['p-demo-release']},{id:'tool-assets',name:'企业素材库',permission:'project-read',projectIds:['p-demo-release']}],
      businessData:[{id:'product-new',name:'LeStudio 新产品',uiVersion:'v2',campaignImages:16,designHours:12,originalOwnerDailyHours:4}],
      documents:[{id:'doc-launch',name:'LeStudio 官网上线计划',deadlineOffset:4},{id:'doc-brand',name:'品牌与宣传图规范',version:3}],
      context:[{id:'ctx-promo',name:'历史宣传图更新',note:'先锁定 UI，再并行更新头图与产品截图；自动导出后做一致性核对。',parallelGroups:['主视觉与社媒图','产品截图与移动端图']}],
      decisionRules:[{projectId:'p-demo-release',changeType:'ui-and-campaign',approverId:'demo-yue',authority:'批准范围、临时支援与排期变更'}],
      reservations:[]
    };
  }
  function availableHours(person,start,end,pool) {
    var min=person.dailyHours;
    for(var day=start;day<end;day++) {
      var busy=(person.commitments||[]).concat(pool.reservations.filter(function(r){return r.personId===person.id;})).reduce(function(hours,r){return hours+(r.start<=day&&r.end>day?r.hoursPerDay:0);},0);
      min=Math.min(min,Math.max(0,person.dailyHours-busy));
    }
    return min;
  }
  function schedule(imageDays) {
    var tasks=[{id:'ui',title:'产品 UI 更新',start:0,end:1},{id:'graphics',title:'16 张宣传图',start:1,end:1+imageDays},{id:'integration',title:'官网集成',start:1+imageDays,end:2+imageDays},{id:'qa',title:'一致性与验收',start:2+imageDays,end:3+imageDays},{id:'release',title:'上线',start:3+imageDays,end:3+imageDays}];
    return {tasks:tasks,finish:3+imageDays};
  }
  function analyze(pool,projectId) {
    var product=pool.businessData[0],work=product.designHours,deadline=pool.documents[0].deadlineOffset;
    var originalOwner=pool.people.filter(function(p){return p.id==='designer-chen';})[0];
    var originalHours=availableHours(originalOwner,1,4,pool);
    var candidates=pool.people.filter(function(p){return p.id.indexOf('demo-')!==0;}).map(function(p){
      var hours=availableHours(p,1,2,pool),qualified=['campaign','ui-assets'].every(function(skill){return p.skills.indexOf(skill)>=0;}),authorized=p.authorizedProjects.indexOf(projectId)>=0;
      return {id:p.id,name:p.name,hours:hours,qualified:qualified,authorized:authorized,eligible:qualified&&authorized&&hours>=work/2,reason:!qualified?'缺少宣传图与 UI 素材能力':!authorized?'未获本项目支援授权':hours<work/2?'空闲 '+hours+' 小时，不足 6 小时':'能力匹配，空闲 '+hours+' 小时，已获临时支援授权',evidence:p.evidence||'',avatar:p.avatar};
    });
    var selected=candidates.filter(function(p){return p.eligible;}).slice(0,2);
    var agentCandidates=pool.agents.map(function(agent){
      var busy=pool.reservations.filter(function(r){return r.agentId===agent.id&&r.start<2&&r.end>1;}).reduce(function(total,r){return total+(r.units||0);},0);
      var available=Math.max(0,agent.capacity-busy),qualified=['batch-export','consistency-check'].every(function(skill){return agent.skills.indexOf(skill)>=0;}),authorized=(agent.authorizedProjects||[]).indexOf(projectId)>=0;
      return {id:agent.id,name:agent.name,type:'agent',role:agent.role,avatar:agent.avatar,evidence:agent.evidence||'',eligible:qualified&&authorized&&available>0,available:available,workHours:2,reason:!qualified?'缺少素材导出与核对能力':!authorized?'未获本项目授权':!available?'执行容量已占用':'能力匹配，执行容量空闲，已获项目授权'};
    });
    var selectedAgents=agentCandidates.filter(function(agent){return agent.eligible;}).slice(0,1);
    var toolReady=pool.tools.every(function(t){return t.projectIds.indexOf(projectId)>=0;}),skillReady=pool.skills.length>=2&&selectedAgents.length===1;
    var serialDays=originalHours>0?Math.ceil(work/originalHours):8;
    var days=selected.length===2&&toolReady&&skillReady?Math.ceil((work/2)/Math.min(selected[0].hours,selected[1].hours)):serialDays;
    var baseline=schedule(1),changed=schedule(serialDays),recommended=schedule(days);
    return {workHours:work,deadline:deadline,baseline:baseline,changed:changed,recommended:recommended,delay:changed.finish-deadline,recovered:changed.finish-recommended.finish,onTime:recommended.finish<=deadline,candidates:candidates,selected:selected,agentCandidates:agentCandidates,selectedAgents:selectedAgents,toolReady:toolReady,skillReady:skillReady,approverId:pool.decisionRules.filter(function(r){return r.projectId===projectId;})[0].approverId,resourceVersion:pool.version};
  }
  function authorize(pool,projectId,userId) { return pool.decisionRules.some(function(r){return r.projectId===projectId&&r.approverId===userId;}); }
  function reserve(pool,projectId,requestId,analysis,userId) {
    if(!authorize(pool,projectId,userId))return {ok:false,reason:'只有项目负责人岳峰可以批准本次变更'};
    if(pool.reservations.some(function(r){return r.requestId===requestId;}))return {ok:false,reason:'该变更已执行'};
    var fresh=analyze(pool,projectId),ids=analysis.selected.map(function(p){return p.id;});
    if(!fresh.onTime||ids.length!==2||!ids.every(function(id){return fresh.candidates.some(function(c){return c.id===id&&c.eligible;});}))return {ok:false,reason:'候选人空闲或能力条件已变化，请重新分析后再确认',analysis:fresh};
    if(!analysis.selectedAgents||analysis.selectedAgents.length!==1||!analysis.selectedAgents.every(function(agent){return fresh.agentCandidates.some(function(candidate){return candidate.id===agent.id&&candidate.eligible;});}))return {ok:false,reason:'Agent 容量、能力或授权已变化，请重新分析后再确认',analysis:fresh};
    ids.forEach(function(id){pool.reservations.push({personId:id,projectId:projectId,requestId:requestId,start:1,end:2,hoursPerDay:6});});pool.version+=1;
    analysis.selectedAgents.forEach(function(agent){pool.reservations.push({agentId:agent.id,projectId:projectId,requestId:requestId,start:1,end:2,units:1});});
    return {ok:true};
  }
  var executionContexts=[];
  function createPlanningPool() {
    return {
      resources:[
        {id:'new-owner',name:'项目发起人',type:'human',role:'业务负责人',skills:['decision'],hours:4},
        {id:'new-research-agent',name:'资料研究 Agent',type:'agent',role:'资料与方案研究',skills:['research'],hours:8},
        {id:'new-copy-agent',name:'内容策划 Agent',type:'agent',role:'内容编排',skills:['content'],hours:8},
        {id:'new-design-agent',name:'页面设计 Agent',type:'agent',role:'页面与素材设计',skills:['design'],hours:8,busyUntil:1},
        {id:'new-test-agent',name:'测试 Agent',type:'agent',role:'交付质量检查',skills:['test'],hours:8},
        {id:'creation-video-agent',name:'视频制作 Agent',type:'agent',role:'培训视频制作',skills:['design','video'],hours:8,busyUntil:1,supplemental:true},
        {id:'creation-su',name:'苏岚',type:'human',role:'产品视觉',skills:['design'],hours:6,busyUntil:0}
      ],
      context:{documents:['项目交付与验收规范','成员能力与容量记录'],skills:['资料归纳','页面设计','交付检查'],tools:['项目素材库','页面预览工具'],history:'同类项目的任务依赖与交付经验',archives:executionContexts}
    };
  }
  var api={createPool:createPool,createPlanningPool:createPlanningPool,availableHours:availableHours,analyze:analyze,authorize:authorize,reserve:reserve,schedule:schedule};
  api.recordExecution=function(projectId,archive){executionContexts.push({projectId:projectId,kind:'approved-project-context',archive:archive});};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.ProjectResources=api;
})(typeof window==='undefined'?globalThis:window);
