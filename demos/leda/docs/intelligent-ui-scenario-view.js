(function(){
'use strict';
const {profiles,lookupProfiles,journeyRequest}=ReportScenarioRules,esc=ReportComponents.esc;
const labels={query:'查询与定位',understand:'理解与解释',compare:'比较与选择',analyze:'分析与诊断',plan:'推演与规划',create:'创建与编辑',review:'评审与决策',execute:'执行与跟进'};
const shapes={hierarchy:'目录 → 子目录 → 文件',entity:'单个对象',collection:'同类集合',matrix:'选项 × 共同维度',graph:'节点 + 有向关系',series:'时间序列',model:'参数 + 计算模型',versions:'新旧版本 + 差异',form:'字段 + 校验约束','time-resource':'时段 + 资源 + 容量',evidence:'结论 + 来源 + 推断',action:'操作 + 版本 + 回执',table:'共同字段记录'};
const caps={read:'查看',explore:'条件推演',draft:'编辑草稿',confirm:'明确确认',execute:'提交指定操作'};
function axes(p){const c=p.context,detail=[c.goal,c.count!=null?c.count+' 个结果':'',c.specificity==='broad'?'范围宽，可按有效维度筛选':c.specificity==='precise'?'条件明确':'',c.relationship==='unknown'?'人物关系未知，按需展开':'',c.modelVerified?'已核验模型，预测不改正式计划':'',c.dataStatus==='missing'?'关键参数待补齐':'',c.timezone?'时区 '+c.timezone:'',c.versionBound?'绑定当前版本':'',c.localOnly?'仅本页草稿':''].filter(Boolean).join('；');return '<dl class="scenario-axes" aria-label="四维选择条件"><div><dt>意图</dt><dd>'+p.intents.map(i=>esc(labels[i]||i)).join(' → ')+'</dd></div><div><dt>数据结构</dt><dd>'+(p.data.shapes||[p.data.shape]).map(shape=>esc(shapes[shape])).join(' → ')+'<small>'+esc(p.data.kind)+' → '+p.components.map(esc).join(' / ')+'</small></dd></div><div><dt>任务上下文</dt><dd>'+esc(detail)+'</dd></div><div><dt>操作权限</dt><dd>'+p.permissions.capabilities.map(x=>esc(caps[x])).join('、')+'<small>'+esc(p.permissions.scope)+'</small></dd></div></dl>';}
const button=(label,attr,secondary=false,disabled=false)=>ReportComponents.render('Button',{label,attributes:attr,secondary,disabled});
const tag=(label,tone)=>ReportComponents.render('StatusTag',{label,tone});
let state={dataReady:false,permissionGranted:false,confirmed:false,totalImages:16,supportCount:1,receipt:null};
function current(){const request=journeyRequest(IntelligentUIFixtures,state);return {request,plan:ReportUIEngine.planRequest(request)};}
function stageName(){return state.receipt?'已保存':state.confirmed?'确认后继续':!state.dataReady?'缺少数据':!state.permissionGranted?'权限受限':'待确认';}
function renderJourney(){
 const host=document.querySelector('#multi-intent'),{request,plan}=current();
 host.dataset.journeyStage=stageName();
 host.querySelector('[data-journey-stage]').innerHTML=tag(stageName(),state.receipt?'success':state.permissionGranted?'attention':'warning');
 const permission=host.querySelector('[data-journey-permission]');permission.value=state.permissionGranted?'editor':'reader';permission.disabled=state.confirmed;
 const progress=host.querySelector('[data-journey-progress]');
 const names={find:'查找任务',diagnose:'分析卡点',forecast:'推演并确认',save:'保存草稿'};
 progress.innerHTML=plan.steps.map((s,i)=>{const done=i<2||s.reason==='resolved-step',waiting=s.outcome==='deferred',tone=done?'success':s.outcome==='blocked'?'error':s.outcome==='clarify'||s.reason==='interaction-permission'?'warning':waiting?'neutral':'attention';return '<li><span class="journey-step-number">'+(i+1)+'</span><span>'+names[s.id]+'</span>'+tag(done?'已完成':s.reason==='missing-data'?'缺数据':s.reason==='interaction-permission'?'权限受限':s.reason==='resolved-step'?'已完成':waiting?'等待前置':s.outcome==='handoff'?'待保存':'待确认',tone)+'</li>';}).join('');
 const past=host.querySelector('[data-journey-results]');past.innerHTML='<details><summary>已找到 2 个待确认任务 · 查看任务列表</summary><div data-journey-query></div></details><details><summary>卡点在「产品信息核对」 · 查看依赖关系</summary><div data-journey-graph></div></details>';
 for(const [id,selector] of [['find','[data-journey-query]'],['diagnose','[data-journey-graph]']]){const step=plan.steps.find(s=>s.id===id);ReportUIEngine.renderPlan(past.querySelector(selector),step.plan,request.datasets.find(d=>d.id===step.datasetId).payload);}
 const active=host.querySelector('[data-journey-active]'),forecast=plan.steps.find(s=>s.id==='forecast'),save=plan.steps.find(s=>s.id==='save');
 if(forecast.reason==='missing-data'){
  active.innerHTML='<h4>还缺本次推演的素材数量</h4><p>已找到任务和卡点。补齐数量后，再计算支援对排期的影响；保存步骤继续等待。</p><form data-journey-data><label>本次素材数量'+ReportComponents.render('Input',{label:'本次素材数量',type:'number',required:true,attributes:'name="totalImages" min="8" max="24" step="4" placeholder="8–24，按 4 张递增"'})+'</label><p class="report-status">使用已核验的排期模型 v1 · 每张 0.75 小时 · 每位支援每天 6 小时。</p>'+ReportComponents.render('Button',{label:'补齐并继续',type:'submit'})+'</form>';
 }else if(forecast.reason==='interaction-permission'){
  active.innerHTML='<h4>可以查看，暂不能调整或保存</h4>'+ReportComponents.render('Text',{text:request.datasets.find(d=>d.id==='parameters').projection.summary})+'<div class="journey-notice" role="status">当前角色仅有查看权限。需要具备条件推演与草稿操作权限，才能继续；已查到的内容和补齐的数据会保留。</div>';
 }else if(!state.confirmed){
  active.innerHTML='<h4>调整条件，核对后继续</h4><div data-journey-forecast></div><div class="journey-confirm"><p data-journey-scope></p>'+button('确认方案并继续','data-journey-confirm')+'</div>';
  ReportUIEngine.renderPlan(active.querySelector('[data-journey-forecast]'),forecast.plan,request.datasets.find(d=>d.id==='parameters').payload);updateScope();
 }else if(save.outcome==='handoff'){
  active.innerHTML='<h4>方案已确认，继续保存草稿</h4>'+ReportComponents.render('Text',{text:request.datasets.find(d=>d.id==='parameters').projection.summary})+'<p>目标：官网发布排期草稿 · 基于 v1；不更新正式发布日期，不占用资源。</p>'+tag('确认与版本检查已通过','success')+'<div class="journey-actions">'+button('保存排期草稿','data-journey-save')+button('返回调整','data-journey-edit',true)+'</div>';
 }else if(state.receipt&&save.reason==='resolved-step'){
  active.innerHTML='<h4>排期草稿已保存</h4><div class="journey-receipt">'+tag('已保存','success')+'<b>'+esc(state.receipt.id)+'</b><p>'+state.receipt.totalImages+' 张素材 · '+state.receipt.supportCount+' 位支援 · 基于 v1</p><small>保存于 '+esc(state.receipt.savedAt)+' · 仅本页草稿，正式计划未更新</small></div>'+button('查看草稿回执','data-report-nav="排期草稿回执 · '+esc(state.receipt.id)+'"',true);
 }else active.innerHTML=ReportComponents.render('Text',{text:save.message});
 host.querySelector('[data-journey-flow-note]').textContent=!state.dataReady?'缺少推演输入 → 保留查找与分析结果 → 等待补齐，不计算、不提交。':!state.permissionGranted?'数据已补齐，但无交互权限 → 展示授权摘要 → 保留输入，等待宿主授权。':state.receipt?'本页草稿存储返回回执 → 展示结果；确认、准备执行和已保存分别表达。':state.confirmed?'确认记录 + 操作白名单 + 版本一致 → 解除下游等待 → 提供保存入口。':'数据与权限均满足 → 复用推演组件 → 等待明确确认，暂不保存。';
 window.ReportJourney.lastDecision=plan;document.dispatchEvent(new CustomEvent('intelligent-ui:scene-context',{detail:{id:'multi-intent'}}));
}
function updateScope(){const node=document.querySelector('[data-journey-scope]');if(node)node.textContent='待确认范围：'+state.totalImages+' 张素材、'+state.supportCount+' 位设计支援；仅形成排期草稿。';}
function createJourney(){
 const section=document.createElement('section');section.id='multi-intent';section.className='panel';
 section.innerHTML='<div class="example-title"><div><span class="section-no">13 / 多意图组合</span><h3>查找任务 → 分析卡点 → 推演排期 → 确认并保存</h3></div><span class="ui-type">依赖驱动的渐进回答</span></div>'+axes({intents:['query','analyze','plan','execute'],data:{kind:'tasks / relations / parameters / action',shapes:['collection','graph','model','action']},context:{goal:'同一目标分四步；后续依赖输入、权限和确认；独立结果先展示',versionBound:true,localOnly:true},permissions:{capabilities:['read','explore','draft','confirm','execute'],scope:'查看与操作分开；操作白名单、确认记录、版本须同时满足'},components:['TaskList','DependencyGraph','ForecastPanel']})+'<div class="journey-controls"><label>权限条件（宿主提供）'+ReportComponents.render('Select',{label:'组合场景权限条件',value:'reader',attributes:'data-journey-permission',options:[{id:'reader',label:'仅查看'},{id:'editor',label:'可推演、确认与保存草稿'}]})+'</label>'+button('重新开始','data-journey-reset',true)+'<p>示例数据；此处仅保存本页草稿。权限条件用于切换授权输入，AI 不能自行授权。</p></div><div class="answer-examples ae-answer-body journey-answer">'+IntelligentUIExamples.userMessage('找出官网发布的待确认任务，分析卡点，推演设计支援的影响，确认后保存排期草稿。')+'<div class="journey-heading"><b>官网发布 · 处理方案</b><span data-journey-stage></span></div><ol class="journey-progress" data-journey-progress></ol><div data-journey-results class="journey-results"></div><div class="journey-active" data-journey-active aria-live="polite"></div></div><p class="journey-flow-note" data-journey-flow-note></p><details class="report-details"><summary>组合逻辑与适用边界</summary><p>四步分别绑定 tasks、relations、parameters、draft 数据；依赖为 find → diagnose → forecast → save。每次补齐、权限变化和确认后，重新调用同一个四维规划器。</p><p>查找复用 TaskList，诊断复用 DependencyGraph，推演复用 ForecastPanel；缺数据复用 Input + Button，权限与结果复用 Text + StatusTag。前置确认后，执行步骤仅交接给已授权操作；本页存储成功才显示回执。</p><p>本地存储失败时保留确认与输入，可重试；正式应用由服务端校验身份、版本和幂等，再返回真实执行结果。权限被撤回或版本变化必须重新检查。</p></details>';
 document.querySelector('main').append(section);
 renderJourney();
}
window.ReportScenarioAxes=axes;
window.ReportJourney={request:()=>current().request,decision:()=>current().plan};
document.addEventListener('intelligent-ui:ready',()=>{for(const [id,p] of Object.entries(profiles))document.querySelector('#'+id+' .example-title').insertAdjacentHTML('afterend',axes(p));createJourney();});
document.addEventListener('click',e=>{
 const lookup=e.target.closest('[data-report-lookup]');if(lookup){const old=document.querySelector('#search .scenario-axes');old.outerHTML=axes(lookupProfiles[lookup.dataset.reportLookup]);}
 if(e.target.closest('[data-journey-reset]')){state={dataReady:false,permissionGranted:false,confirmed:false,totalImages:16,supportCount:1,receipt:null};renderJourney();}
 if(e.target.closest('[data-journey-confirm]')){const p=current().plan.steps.find(s=>s.id==='forecast');if(p.outcome!=='ui'||!state.permissionGranted)return;state.confirmed=true;renderJourney();}
 if(e.target.closest('[data-journey-edit]')){state.confirmed=false;renderJourney();}
 if(e.target.closest('[data-journey-save]')){const step=current().plan.steps.find(s=>s.id==='save');if(step.outcome!=='handoff'||state.receipt)return;try{const receipt={id:'DRAFT-'+Date.now().toString(36).toUpperCase(),totalImages:state.totalImages,supportCount:state.supportCount,savedAt:new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'}),version:'v1'};sessionStorage.setItem('leda-report-schedule-draft',JSON.stringify(receipt));state.receipt=JSON.parse(sessionStorage.getItem('leda-report-schedule-draft'));renderJourney();}catch(error){const active=document.querySelector('[data-journey-active]');if(!active.querySelector('[data-save-error]'))active.insertAdjacentHTML('beforeend','<p class="journey-notice" data-save-error role="alert">草稿未保存：本页存储不可用。输入和确认已保留，请重试。</p>');}}
});
document.addEventListener('submit',e=>{if(!e.target.matches('[data-journey-data]'))return;e.preventDefault();if(!e.target.reportValidity())return;state.totalImages=Number(new FormData(e.target).get('totalImages'));state.dataReady=true;renderJourney();});
document.addEventListener('change',e=>{if(e.target.matches('[data-journey-permission]')){state.permissionGranted=e.target.value==='editor';state.confirmed=false;renderJourney();}});
document.addEventListener('input',e=>{if(!e.target.closest('[data-journey-forecast]'))return;const key=e.target.dataset.aeSim;if(key){state[key]=key==='totalImages'?Math.round(Number(e.target.value)/4)*4:Number(e.target.value);updateScope();}});
// Capture before the shared widget repaints its buttons and detaches the target.
document.addEventListener('click',e=>{const worker=e.target.closest('[data-journey-forecast] [data-ae-workers]');if(worker){state.supportCount=Number(worker.dataset.aeWorkers);updateScope();}},true);
})();
