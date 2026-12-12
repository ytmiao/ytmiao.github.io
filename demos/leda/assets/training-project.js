(function(){
  'use strict';
  function copy(value){return JSON.parse(JSON.stringify(value));}
  function matches(text){return /培训/.test(text)&&/课件|指南|视频|材料/.test(text);}
  function templates(){return [
    ['整理操作指南、FAQ与视频脚本','操作指南正文、FAQ与审核后的演示脚本','产品操作准确，FAQ覆盖主要使用问题',[], 'new-copy-agent',8],
    ['制作指南操作配图','带操作配图的完整指南','步骤与截图对应，关键操作可复现',[0],'new-design-agent',16],
    ['完成培训课件','完整排版的培训课件','内容与指南一致，图文层级清晰',[0],'new-design-agent',16],
    ['制作演示视频','可播放的产品演示视频','视频覆盖已确认操作脚本',[0],'new-design-agent',8],
    ['检查培训材料','内容、素材与播放检查报告','所有本期材料一致且检查通过',[1,2,3],'new-test-agent',8],
    ['审核并交付客户成功团队','负责人验收与交付记录','负责人确认本期全部材料和版本',[4],'new-owner',4]
  ];}
  function options(p,evaluate,workDate){
    var c=p.creation,base=copy(p.generatedPlan.nodes),brief=copy(p.projectBrief);
    if(!c.trainingBrief||c.trainingNarrative!==p.projectNarrative){c.trainingBrief=brief;c.trainingNarrative=p.projectNarrative;}
    brief=copy(c.trainingBrief);
    var full={id:'delay',name:'完整交付，调整日期',description:'保留全部范围和原有资源，接受延期后交付。',nodes:base,brief:copy(brief),decision:'接受延期并发布'};
    var original=evaluate(p,full).creation.analysis;
    c.trainingBaseline={finish:original.finish,finishAt:original.finishAt,target:brief.due};
    full.brief.due=original.finishAt;
    var phased=copy(base);
    phased[1].effortHours=8;phased[1].output='使用已有截图的完整操作指南';
    phased[2].effortHours=8;phased[2].title='制作基础版培训课件';phased[2].output='内容完整的模板版课件';phased[2].acceptance='基础排版清晰，内容准确，不含精修视觉';
    phased[3].ownerId='new-copy-agent';phased[3].requiredSkills=['content'];phased[3].effortHours=8;phased[3].title='整理截图操作示例';phased[3].output='替代视频的带截图操作示例';phased[3].acceptance='关键操作逐步可复现，本期不包含视频';
    var followUp=[{id:'training-slides-followup',title:'精修培训课件',ownerId:'new-design-agent',effortHours:8,startAt:workDate(c.start,5),dueAt:workDate(c.start,5)},
      {id:'training-video-followup',title:'制作并审核演示视频',ownerId:'new-design-agent',effortHours:8,startAt:workDate(c.start,6),dueAt:workDate(c.start,7)}];
    var phase={id:'phased',name:'按期交付，分期完善',description:'本期提供指南、基础课件、FAQ与截图示例；视频和精修课件明确进入第二期。',nodes:phased,
      brief:{scope:'完整操作指南、基础版课件、FAQ和截图示例；视频及精修课件在第二期交付',success:'本期材料准确、步骤可复现，经负责人验收后交给客户成功团队；第二期补齐视频与精修课件',due:brief.due},followUp:followUp,decision:'确认分期交付并发布'};
    var staffed=copy(base);staffed[2].ownerId='creation-su';staffed[2].effortHours=12;staffed[3].ownerId='creation-video-agent';staffed[3].effortHours=16;staffed[3].requiredSkills=['video'];
    var support={id:'staffed',name:'补充资源，完整按期',description:'临时调用苏岚排版课件、视频 Agent 制作视频；原设计 Agent 专注指南配图。',nodes:staffed,brief:copy(brief),decision:'批准补充资源并发布'};
    return {delay:full,phased:phase,staffed:support};
  }
  window.TrainingProject={matches:matches,templates:templates,options:options};
})();
