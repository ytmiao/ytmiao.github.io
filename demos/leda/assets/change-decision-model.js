(function(root){
  'use strict';
  // The demo uses deterministic business rules. No generated code can commit a plan.
  function defaults(){return {totalImages:16,phaseImages:4,supportCount:2,option:'support'};}
  function normalize(input){
    var d=Object.assign(defaults(),input||{});
    d.totalImages=Math.max(8,Math.min(24,Math.round(Number(d.totalImages)/4)*4||16));
    d.phaseImages=Math.max(4,Math.min(d.totalImages-4,Math.round(Number(d.phaseImages)/4)*4||4));
    d.supportCount=Number(d.supportCount)===1?1:2;
    if(!['serial','support','phased'].includes(d.option))d.option='support';
    return d;
  }
  function build(pool,projectId,input){
    var d=normalize(input),deadline=pool.documents[0].deadlineOffset;
    var authorized=function(p){return (p.authorizedProjects||[]).includes(projectId);};
    var designers=pool.people.filter(function(p){return authorized(p)&&['campaign','ui-assets'].every(function(s){return p.skills.includes(s);});});
    var original=designers.find(function(p){return p.id==='designer-chen';});
    var supporters=designers.filter(function(p){return p.id!=='designer-chen';}).sort(function(a,b){
      return root.ProjectResources.availableHours(b,1,2,pool)-root.ProjectResources.availableHours(a,1,2,pool)||a.id.localeCompare(b.id);
    }).slice(0,d.supportCount);
    var agent=pool.agents.find(function(p){return authorized(p)&&['batch-export','consistency-check'].every(function(s){return p.skills.includes(s);});});
    var toolsReady=pool.tools.every(function(t){return t.projectIds.includes(projectId);});
    function option(id,title,count,people){
      var perPerson=count*.75/Math.max(people.length,1),reservations=[],assignments=[],lastDay=1,available=people.length>0;
      people.forEach(function(person){
        var left=perPerson,last=1;
        for(var day=1;day<25&&left>0;day++){
          var hours=Math.min(left,root.ProjectResources.availableHours(person,day,day+1,pool));
          if(hours>0){reservations.push({personId:person.id,start:day,end:day+1,hoursPerDay:hours});left-=hours;last=day;}
        }
        if(left>0)available=false;
        lastDay=Math.max(lastDay,last);
        assignments.push({id:person.id,name:person.name,hours:perPerson,images:count/people.length,end:last+1,role:person.role||'宣传素材设计'});
      });
      var units=agent?pool.reservations.filter(function(r){return r.agentId===agent.id&&r.start<lastDay+1&&r.end>lastDay;}).reduce(function(sum,r){return sum+(r.units||0);},0):1;
      var agentReady=!!agent&&units<agent.capacity;
      available=available&&agentReady&&toolsReady&&(id!=='support'||people.length===d.supportCount);
      if(agentReady)reservations.push({agentId:agent.id,start:lastDay,end:lastDay+1,units:1});
      var days=lastDay,schedule=root.ProjectResources.schedule(days);
      schedule.tasks[1].title=count+' 张宣传图';
      return {id:id,title:title,images:count,deferred:d.totalImages-count,hours:count*.75,assignments:assignments,agentId:agent&&agent.id,agentName:agent&&agent.name,available:available,reason:!toolsReady?'设计或素材工具授权不足':!agentReady?'素材制作 Agent 在所需时段没有可用容量':!available?'没有足够的已授权设计资源':'资源与工具可用',schedule:schedule,finish:schedule.finish,delay:Math.max(0,schedule.finish-deadline),onTime:schedule.finish<=deadline,reservations:reservations};
    }
    var options=[option('support','临时支援',d.totalImages,supporters),option('serial','原团队顺延',d.totalImages,original?[original]:[]),option('phased','分批交付',d.phaseImages,original?[original]:[])];
    return {draft:d,options:options,selected:options.find(function(o){return o.id===d.option;}),deadline:deadline,resourceVersion:pool.version};
  }
  function capture(p,pool,request){
    request.basePlanVersion=p.plan.version;
    request.resourceVersion=pool.version;
    request.baseReleaseDate=p.releaseDate;
  }
  function validate(p,pool,r,userId){
    if(!r||!['draft','pending'].includes(r.status))return {ok:false,reason:'这项变更已处理，不能重复执行。'};
    if(!root.ProjectResources.authorize(pool,p.id,userId))return {ok:false,reason:'只有项目负责人岳峰可以确认变更。'};
    if(r.basePlanVersion!==p.plan.version)return {ok:false,reason:'正式计划已更新，请重新分析并核对差异后再确认。',stale:true};
    if(r.resourceVersion!==pool.version)return {ok:false,reason:'资源安排已变化，请重新核算，再提交负责人确认。',stale:true};
    var analysis=build(pool,p.id,r.draft),chosen=analysis.selected;
    if(!chosen.available)return {ok:false,reason:chosen.reason,stale:true};
    if(r.submittedDraft&&JSON.stringify(normalize(r.submittedDraft))!==JSON.stringify(analysis.draft))return {ok:false,reason:'提交后的方案发生变化，请重新提交确认。'};
    if(r.snapshot&&JSON.stringify(r.snapshot.selected)!==JSON.stringify(chosen))return {ok:false,reason:'资源或预测结果已变化，请重新核算后再确认。',stale:true};
    return {ok:true,analysis:analysis,option:chosen};
  }
  function reserve(p,pool,r,userId){
    var result=validate(p,pool,r,userId);
    if(!result.ok)return result;
    if(pool.reservations.some(function(x){return x.requestId===r.id;}))return {ok:false,reason:'这项变更已经预留资源。'};
    result.option.reservations.forEach(function(x){pool.reservations.push(Object.assign({projectId:p.id,requestId:r.id},x));});
    pool.version++;
    return result;
  }
  var api={defaults:defaults,normalize:normalize,build:build,capture:capture,validate:validate,reserve:reserve};
  root.ChangeDecisionModel=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
