(function () {
  'use strict';
  // Suggestions describe ways to start work. Existing tasks and priorities belong on the home page.
  var catalog={
    workbench:[['开始创作','basic-edit-16.svg',[['起草一份方案','从目标到可执行步骤','帮我起草一份方案，先询问目标、受众和交付要求。'],['整理一份汇报','把零散信息组织成清晰表达','帮我整理工作汇报，先询问汇报对象、周期和现有材料。']]],['分析研究','basic-search-16.svg',[['研究一个主题','明确问题与研究范围','帮我研究一个主题，先确认研究问题、范围和输出形式。'],['分析一份数据','寻找趋势和可验证的结论','帮我分析数据，请先确认数据来源和我希望回答的问题。']]],['整理资料','basic-file-management-16.svg',[['提炼文档要点','整理结论、分歧与行动项','帮我提炼文档要点，请先让我提供材料。'],['整理会议纪要','形成可以跟进的行动清单','帮我整理会议纪要，请先让我提供会议记录。']]]],
    project:[['规划推进','basic-switch-item-16.svg',[['拆解下一步','明确交付物和任务依赖','请根据当前项目已有信息，梳理下一步任务、交付物与依赖；缺失信息先向我确认。'],['检查里程碑','识别风险和需要决策的事项','请检查当前项目的里程碑，列出有依据的风险、影响和建议行动。']]],['项目协作','basic-user-count-16.svg',[['准备项目同步','汇总进展与待对齐事项','根据当前项目已有记录准备项目同步提纲，标出待确认事项。'],['汇总交付物','检查材料是否齐备','梳理当前项目已有交付物，指出仍需补充的内容。']]]],
    task:[['继续处理','basic-invoke-16.svg',[['推进下一步','结合当前对话继续执行','根据当前任务的对话和已有产出，说明下一步并继续处理，缺失信息先确认。'],['检查当前结果','核对目标与遗漏','请检查当前任务已有结果是否符合原始要求，列出遗漏和修改建议。']]],['整理产出','basic-file-management-16.svg',[['整理交付说明','形成可审阅的结果摘要','根据当前任务已有产出，整理结果、验证方式和待确认事项。'],['提炼行动项','明确负责人和后续步骤','从当前任务对话中提炼行动项，未明确的负责人和时间标为待确认。']]]],
    experts:[['寻找专家','basic-user-count-16.svg',[['匹配专业能力','按目标选择合适的专家','我想找到合适的专家协助工作，请先确认目标、领域和交付要求。'],['组合专家协作','明确各自职责与交接','帮我设计一个专家协作方案，先确认我的任务和需要的专业能力。']]],['表达需求','basic-edit-16.svg',[['完善任务简报','补齐背景、目标与约束','帮我完善给专家的任务简报，先询问背景、目标与约束。']]]],
    skills:[['选择技能','basic-quick-command-16.svg',[['匹配工作技能','从重复步骤发现可复用能力','请先了解我的工作流程，再推荐适合复用的技能类型。'],['梳理技能需求','明确输入、步骤和输出','帮我梳理一个技能需求，先确认使用场景、输入和预期输出。']]],['优化流程','basic-switch-item-16.svg',[['减少重复操作','识别适合复用的步骤','帮我分析日常工作中哪些步骤适合沉淀为技能，请先询问我的工作流程。']]]],
    inspiration:[['探索场景','navigation-nav-inspiration-20-default.svg',[['寻找场景灵感','从业务问题出发','请先了解我的业务问题，再帮我探索可落地的应用场景。'],['延展一个创意','从灵感到实现路径','帮我延展一个创意，先确认我选中的灵感、目标用户和使用场景。']]],['做出原型','basic-edit-16.svg',[['定义最小版本','明确核心流程与验收标准','帮我把一个灵感整理成最小可用版本，请先询问灵感内容和目标。']]]],
    plugins:[['连接工具','basic-connector-16.svg',[['规划工具连接','明确数据和协作范围','帮我梳理工作需要连接哪些工具，先确认工作场景和数据范围。'],['梳理文档协作','明确文档来源与处理方式','帮我规划 Office 文档协作流程，先了解文档来源和处理目标。']]],['协作流程','basic-user-count-16.svg',[['规划消息协作','明确频道与通知时机','帮我规划 Teams 协作流程，先了解团队、频道与通知需求。']]]],
    organization:[['团队协作','basic-user-count-16.svg',[['梳理团队分工','明确职责与交接','帮我梳理团队分工，先询问团队目标、成员职责和当前协作问题。']]],['知识沉淀','basic-file-management-16.svg',[['整理团队流程','沉淀可复用的操作指引','帮我整理团队工作流程，先确认使用场景和现有资料。']]]],
    files:[['处理文件','basic-file-management-16.svg',[['总结材料','提炼文档要点与行动项','帮我总结文件材料，请先让我选择或提供文件。'],['比较文档','整理差异与待确认事项','帮我比较两份文档，请先让我提供文件和比较目标。']]],['整理归档','basic-switch-item-16.svg',[['整理文件结构','按用途组织资料','帮我梳理文件整理方案，先询问现有资料和使用方式。']]]]
  };
  var dock=document.createElement('div');dock.id='contextRecommendationDock';dock.setAttribute('aria-label','当前页面推荐');
  var inner=document.querySelector('.composer-dock__inner');if(!inner)return;inner.prepend(dock);
  var activeKey='',activeCategory=-1;
  function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function context(){return window.leBuddyRecommendationContext?window.leBuddyRecommendationContext():{view:'workbench'};}
  function key(c){if(c.view==='scheduled')return 'scheduled';if(document.querySelector('.hp-files-body'))return 'files';return c.view==='capability'?c.capability:catalog[c.view]?c.view:'workbench';}
  function draw(){
    var groups=catalog[activeKey]||catalog.workbench;
    dock.classList.toggle('is-expanded',activeCategory>=0);
    dock.innerHTML='<section class="st-recommend"><div class="st-recommend-welcome"><h2>试试这样开始</h2></div><div class="st-recommend-content"><nav class="st-recommend-categories" aria-label="当前页面推荐分类">'+groups.map(function(g,i){var on=i===activeCategory;return '<button type="button" class="st-recommend-chip'+(on?' is-active':'')+'" data-context-category="'+i+'" aria-expanded="'+on+'" aria-pressed="'+on+'" aria-controls="contextRecommendationOptions"><img src="./assets/icons/'+g[1]+'" width="16" height="16" alt=""><span>'+g[0]+'</span></button>';}).join('')+'</nav><div id="contextRecommendationOptions" class="st-recommend-panels"'+(activeCategory<0?' hidden':'')+'>'+(activeCategory<0?'':'<div class="st-recommend-list is-active">'+groups[activeCategory][2].map(function(item,i){return '<button type="button" class="st-recommend-row" data-context-prompt="'+i+'"><b>'+item[0]+'</b><span class="st-recommend-divider"></span><span class="st-recommend-description">'+item[1]+'</span><span class="st-recommend-arrow" aria-hidden="true"><img src="./assets/automation/recommend-arrow.svg" width="12" height="11" alt=""></span></button>';}).join('')+'</div>')+'</div></div></section>';
    measure();
  }
  function measure(){document.querySelector('.main').style.setProperty('--context-composer-space',Math.ceil(document.querySelector('.composer-dock').getBoundingClientRect().height+16)+'px');}
  function refresh(){var next=key(context());dock.hidden=next==='scheduled';if(next!==activeKey){activeKey=next;activeCategory=-1;if(!dock.hidden)draw();}measure();}
  dock.addEventListener('click',function(e){
    var chip=e.target.closest('[data-context-category]');if(chip){var index=Number(chip.dataset.contextCategory);activeCategory=index===activeCategory?-1:index;draw();dock.querySelector('[data-context-category="'+index+'"]').focus({preventScroll:true});return;}
    var row=e.target.closest('[data-context-prompt]');if(row){var groups=catalog[activeKey]||catalog.workbench,prompt=groups[activeCategory][2][Number(row.dataset.contextPrompt)][2];activeCategory=-1;draw();if(window.leBuddyOpenComposer)window.leBuddyOpenComposer(prompt);}
  });
  dock.addEventListener('keydown',function(e){if(e.key==='Escape'&&activeCategory>=0){var index=activeCategory;activeCategory=-1;draw();dock.querySelector('[data-context-category="'+index+'"]').focus();e.stopPropagation();}});
  if(window.ResizeObserver)new ResizeObserver(measure).observe(inner);
  window.ContextRecommendations={refresh:refresh};refresh();
})();
