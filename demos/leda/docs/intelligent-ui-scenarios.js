(function(root){
'use strict';
// The report and exported AI configuration consume the same scenario metadata.
const profile=(intents,kind,shape,context,capabilities,components)=>({intents,data:{kind,shape},context,permissions:{read:'allowed',capabilities,scope:'仅当前授权数据；交互不代表正式写入'},components});
const profiles={
 dependency:profile(['understand'],'relations','graph',{goal:'定位当前阻塞点',phase:'exploring',specificity:'precise',dataStatus:'ready'},['read'],['DependencyGraph']),
 comparison:profile(['compare'],'options','matrix',{goal:'比较同一上线目标的日期、范围与资源',phase:'exploring',specificity:'precise'},['read'],['ComparisonTable']),
 simulation:profile(['plan'],'parameters','model',{goal:'调整素材量与支援人数，预览预测',phase:'exploring',dataStatus:'ready',modelVerified:true},['read','explore'],['ForecastPanel']),
 review:profile(['review'],'versions','versions',{goal:'核对 v2 → v3 的成果与差异',phase:'reviewing',dataStatus:'ready',versionBound:true},['read','draft'],['Preview']),
 feedback:profile(['review'],'feedback','collection',{goal:'逐条决定处理方式，保留自由意见',phase:'reviewing',count:3},['read','draft'],['DecisionTable']),
 fact:profile(['query'],'people','entity',{goal:'回答负责人是谁；人物在文中提及',presentation:'inline',relationship:'unknown',specificity:'precise'},['read'],['EntityLink']),
 search:profile(['query'],'files','collection',{goal:'找到已指定分类的文件',specificity:'precise',count:2,hasFacets:true},['read'],['FileCard']),
 monitor:profile(['analyze'],'series','series',{goal:'观察本周处理趋势及超时异常',phase:'exploring',dataStatus:'ready',unit:'条',asOf:'10/15 18:00'},['read'],['ProgressOverview']),
 create:profile(['create'],'draft','form',{goal:'补齐截止日期后形成任务草稿',phase:'drafting',dataStatus:'ready',missingFields:['due']},['read','draft'],['TaskDraftForm','Form']),
 schedule:profile(['plan'],'availability','time-resource',{goal:'选择连续一小时的可用时间',phase:'drafting',timezone:'UTC+8',durationMinutes:60},['read','draft'],['ResourceSchedule']),
 explain:profile(['understand'],'evidence','evidence',{goal:'解释建议并核查来源',phase:'exploring',dataStatus:'ready',versionBound:true},['read'],['EvidenceAnswer']),
 execute:profile(['execute'],'action','action',{goal:'保存排期草稿，失败后重试并查看回执',phase:'executing',versionBound:true,localOnly:true},['read','draft','confirm','execute'],['ExecutionPanel'])
};
const lookupProfiles={
 files:profiles.search,
 broad:profile(['query'],'files','collection',{goal:'查找项目文件并按状态缩小范围',specificity:'broad',count:8,hasFacets:true},['read'],['FileCard','Select']),
 tasks:profile(['query'],'tasks','collection',{goal:'定位待确认任务并进入详情',specificity:'precise',count:2,hasFacets:false},['read'],['TaskList']),
 people:profile(['query'],'people','collection',{goal:'辨认负责人，文中按需查看身份',specificity:'precise',count:1,presentation:'inline',relationship:'unknown'},['read'],['PeopleResults']),
 records:profile(['query'],'records','table',{goal:'查看变更记录的共同字段',specificity:'precise',count:2,hasFacets:false},['read'],['RecordTable'])
};
function journeyRequest(fixtures,state={}){
 const get=id=>JSON.parse(JSON.stringify(fixtures.find(f=>f.fixtureId===id).data));
 const totalImages=state.totalImages||16,supportCount=state.supportCount??1;
 return {tasks:[
  {id:'find',intent:'query',datasetId:'tasks'},
  {id:'diagnose',intent:'analyze',datasetId:'relations',dependsOn:['find']},
  {id:'forecast',intent:'plan',datasetId:'parameters',dependsOn:['diagnose'],awaitsUserInput:true,...(state.confirmed?{resolution:'confirmed'}:{})},
  {id:'save',intent:'execute',datasetId:'draft',dependsOn:['forecast'],operationId:'schedule-draft.save',...(state.receipt?{resolution:'completed'}:{})}
 ],datasets:[
  {id:'tasks',kind:'tasks',shape:'collection',access:'allowed',status:'ready',payload:get('search-tasks')},
  {id:'relations',kind:'relations',shape:'graph',access:'allowed',status:'ready',payload:get('dependency')},
  {id:'parameters',kind:'parameters',shape:'model',access:'allowed',available:state.dataReady===true,modelVerified:true,status:'ready',payload:{totalImages,supportCount},projection:{summary:state.confirmed?'已确认：'+totalImages+' 张素材，'+supportCount+' 位设计支援；仅保存排期草稿。':'已知基线：16 张素材，排期模型 v1；推演不会修改正式计划。'}},
  {id:'draft',kind:'action',shape:'action',access:'allowed',status:'ready',payload:get('execute'),projection:{summary:state.receipt?'草稿 '+state.receipt.id+' 已保存；正式计划未更新。':'待保存排期草稿；不占用真实资源。'}}
 ],context:{goal:'查找待确认任务，分析卡点，推演排期并保存草稿',phase:state.confirmed?'executing':'exploring',specificity:'precise',dataStatus:'ready'},
 permissions:{read:'allowed',explore:state.permissionGranted?'allowed':'denied',draft:state.permissionGranted?'allowed':'denied',confirm:state.permissionGranted?'allowed':'denied',execute:state.permissionGranted?'allowed':'denied',operationIds:state.permissionGranted?['schedule-draft.save']:[]},
 operations:[{id:'schedule-draft.save',datasetId:'draft',effect:'localDraft',serverAuthorized:state.permissionGranted===true,confirmed:state.confirmed===true,expectedVersion:'v1',currentVersion:'v1'}]};
}
const api={profiles,lookupProfiles,journeyRequest};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ReportScenarioRules=api;
})(typeof window==='undefined'?globalThis:window);
