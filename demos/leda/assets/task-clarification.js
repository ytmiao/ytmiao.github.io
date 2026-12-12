/* Conversation-local clarification. Rules are a prototype, not model inference. */
(function () {
  'use strict';
  var serial=0;
  function esc(value){return String(value==null?'':value).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function pending(task){return (task.clarifications||[]).find(function(r){return !r.answered;});}
  function questions(text,task){
    if(task&&task.automaticTask&&task.automaticTask.pendingQuestions)return task.automaticTask.pendingQuestions;
    var q=[],s=String(text).trim(),competitive=/竞品|竞争对手/.test(s),dataAnalysis=/分析数据|数据分析/.test(s);
    function add(id,label,options,multi){q.push({id:id,label:label,options:options||[],multi:!!multi});}
    if(competitive){
      var subject=s.replace(/请|帮我|帮忙|做一下|做个|一份|进行|竞品分析|分析竞品|竞争对手分析|分析竞争对手|竞品|分析|报告|调研|研究|一下|的|[，。！？、\s]/g,'');
      if(!subject||/^(做|个|一|需要|想要|我要|看看)+$/.test(subject))add('subject','要分析什么产品或竞品？');
      if(!/目标|为了|定位|定价|价格|功能|体验|市场|策略|选型|差异|优势|劣势|商业模式/.test(s))add('goal','这次分析主要帮助你做什么决定？',['产品定位','功能规划','定价决策','产品选型']);
      if(!/功能|价格|定价|体验|商业模式|用户|渠道|市场|全面|综合/.test(s))add('focus','重点比较哪些方面？',['核心功能','使用体验','价格方案','目标用户','综合对比'],true);
    }else if(dataAnalysis){
      if(!/销售|客户|用户|订单|营收|成本|利润|转化|留存|流量|投放|库存|工单|问卷|日志|表格|文件|数据集|CRM/.test(s))add('data_scope','要分析哪一份数据或哪个业务范围？');
      if(!/今天|本周|上周|本月|上月|季度|年度|近\s*\d+\s*(天|周|月)|\d{4}/.test(s))add('time_range','数据需要覆盖什么时间范围？',['近 7 天','近 30 天','本季度','自定义时间']);
      if(!/趋势|异常|原因|增长|转化|对比|预测|结论|建议|机会/.test(s))add('analysis_goal','这次最希望得到什么结论？',['趋势与异常','原因分析','增长机会','行动建议']);
    }else if(/^(请|帮我|帮忙|我想|需要|做个|做一份|写个|写一份|进行|一下|\s)*(分析|调研|报告|方案|总结|文案|数据分析|市场分析)[。！\s]*$/.test(s)){
      add('subject','这次要处理的具体对象或主题是什么？');
      add('goal','希望得到什么结果？',['辅助决策','提炼重点','形成可执行方案']);
    }
    return q.slice(0,3);
  }
  function request(ctx,text,resume,initial){
    if(pending(ctx.task))return false;
    var list=questions(text,ctx.task);if(!list.length)return false;
    var record={id:'clarify-'+(++serial),query:text,questions:list,values:{},custom:{},projectSelections:{},answered:false,open:false,initial:!!initial,resume:resume,ctx:ctx};
    // Bind to the originating turn before hold/resume changes execution state.
    if(ctx.task.scenario){
      var flow=ctx.task.scenario,round=flow.round||1;
      record.turnId='scenario-turn-'+(initial?round:flow.stage==='done'?round+1:round)+'-'+(initial||flow.stage==='done'?0:(flow.updates||[]).length+1);
    }
    (ctx.task.clarifications||(ctx.task.clarifications=[])).push(record);
    clearTimeout(ctx.thread.queryTimer);ctx.thread.queryTimer=null;
    if(ctx.task.scenario&&window.LeBuddyScenario.hold)window.LeBuddyScenario.hold(ctx.task);
    ctx.task.status='waiting';ctx.task.meta='等待澄清';
    if(!ctx.task.scenario){
      if(!ctx.task.automaticTask){
        if(initial)ctx.thread.messages=[{role:'user',text:text,time:'刚刚'}];
        else ctx.thread.messages.push({role:'user',text:text,time:'刚刚'});
      }
      record.messageIndex=ctx.thread.messages.length-1;
    }
    window.TaskView.refreshQueryContext(ctx);return true;
  }
  function init(ctx){
    if(ctx.task.clarificationChecked||!ctx.task.prompt||ctx.task.meeting)return;
    ctx.task.clarificationChecked=true;
    if(ctx.task.automaticTask)return;
    request(ctx,ctx.task.prompt,function(merged){
      if(ctx.task.scenario){ctx.task.scenario=window.LeBuddyScenario.plan(merged);ctx.task.scenario.query=ctx.task.prompt;ctx.task.status='doing';ctx.task.meta='进行中';window.TaskView.refreshQueryContext(ctx);if(window.TaskView.currentKey()!==ctx.key)window.LeBuddyScenario.start(null,ctx.task);}
      else window.LeBuddyQueryQueue.resumeClarified(ctx,merged);
    },true);
  }
  function answer(r,q){var a=(r.values[q.id]||[]).slice(),custom=(r.custom[q.id]||'').trim();if(custom)a.push(custom);return a.join('、');}
  function identity(ctx){ctx=ctx||{};return '<div class="tv-agent-identity"><img src="./assets/avatars/conversation-avatar-ca01.png" width="20" height="20" alt=""><strong>'+esc(ctx.agent||'入口 Agent')+'</strong></div>';}
  function isProjectQuestion(q){
    if(q.id==='duplicate')return false;
    if(window.ScheduledTasks&&window.ScheduledTasks.isProjectField&&[q.placeholder,q.label].some(window.ScheduledTasks.isProjectField))return true;
    if(q.inputType==='project'||q.type==='project'||/^(project|project_id|project_scope|project_info)$/.test(q.id))return true;
    return [q.placeholder,q.label].filter(Boolean).some(function(value){
      var hint=String(value).replace(/[【】\[\]［］]/g,'').replace(/^(?:请)?(?:补充|选择|填写)[：:]?\s*/,'').trim();
      return /^(?:(?:所属|关联|目标|适用|已有)项目|项目(?:名称|信息|范围|归属)?)(?:[；;，,。？?]|$)/.test(hint)||/哪个项目|哪些项目|项目名称|项目信息|所属项目|项目、对象或数据来源/.test(hint);
    });
  }
  function availableProjects(){return window.leBuddyProjects?window.leBuddyProjects().filter(function(p){return p&&p.id;}):[];}
  function projectPicker(r,q,id){
    if(!isProjectQuestion(q))return '';
    var selected=r.projectSelections&&r.projectSelections[q.id],list=availableProjects(),current=list.find(function(p){return p.id===selected;})||(selected==='__independent__'?{name:'独立任务'}:null);
    return '<label class="clarify-custom" id="'+id+'-project-label">选择已有项目</label><details class="task-filter-menu clarify-project-menu" data-clarify-project-menu="'+q.id+'"><summary aria-labelledby="'+id+'-project-label" aria-haspopup="menu" title="'+esc(current?current.name:'选择已有项目')+'"><span class="clarify-project-value'+(current?'':' is-placeholder')+'">'+esc(current?current.name:'选择已有项目')+'</span></summary><div class="task-filter-menu__list" role="menu" aria-labelledby="'+id+'-project-label">'+'<button type="button" role="menuitemradio" aria-checked="'+(selected==='__independent__')+'" data-clarify-project-choice="__independent__" data-project-question="'+q.id+'"><span>独立任务</span></button>'+(list.length?list.map(function(p){return '<button type="button" role="menuitemradio" aria-checked="'+(selected===p.id)+'" data-clarify-project-choice="'+esc(p.id)+'" data-project-question="'+q.id+'" title="'+esc(p.name)+'"><span>'+esc(p.name)+'</span></button>';}).join(''):'<p class="clarify-project-empty">暂无已有项目，可在下方直接填写</p>')+'</div></details>';
  }
  function syncProjectPicker(el,r,key){
    var menu=el.querySelector('[data-clarify-project-menu="'+key+'"]');if(!menu)return;
    var selected=r.projectSelections&&r.projectSelections[key],project=availableProjects().find(function(p){return p.id===selected;})||(selected==='__independent__'?{name:'独立任务'}:null);
    var value=menu.querySelector('.clarify-project-value'),summary=menu.querySelector('summary');
    value.textContent=project?project.name:'选择已有项目';value.classList.toggle('is-placeholder',!project);summary.title=value.textContent;
    menu.querySelectorAll('[data-clarify-project-choice]').forEach(function(button){button.setAttribute('aria-checked',String(button.dataset.clarifyProjectChoice===selected));});
  }
  function selectProject(el,r,button){
    var key=button.dataset.projectQuestion,project=availableProjects().find(function(p){return p.id===button.dataset.clarifyProjectChoice;})||(button.dataset.clarifyProjectChoice==='__independent__'?{id:'__independent__',name:'独立任务'}:null),input=el.querySelector('[data-custom="'+key+'"]'),error=el.querySelector('[data-error="'+key+'"]'),menu=button.closest('details');
    if(!project){error.hidden=false;error.textContent='该项目已不可用，请重新选择或直接填写。';menu.open=false;return;}
    (r.projectSelections||(r.projectSelections={}))[key]=project.id;r.custom[key]=project.name;r.values[key]=[];input.value=project.name;input.setAttribute('aria-invalid','false');error.hidden=true;
    el.querySelectorAll('[data-question="'+key+'"]:checked').forEach(function(option){option.checked=false;});
    syncProjectPicker(el,r,key);menu.open=false;menu.querySelector('summary').focus({preventScroll:true});
  }
  function commitProjectSelection(r){
    if(!r.ctx||!r.ctx.task||!r.ctx.task.automaticTask)return true;
    var selections=r.projectSelections||{},selected=r.questions.filter(function(q){return selections[q.id];}).pop();
    if(!selected)return true;
    var projectId=selections[selected.id];
    if(projectId==='__independent__'){r.ctx.task.automaticTask.explicitIndependent=true;return !!(window.leBuddyAssignAutomaticProject&&window.leBuddyAssignAutomaticProject(r.ctx,null));}
    r.ctx.task.automaticTask.explicitIndependent=false;
    if(!availableProjects().some(function(p){return p.id===projectId;}))return false;
    return !!(window.leBuddyAssignAutomaticProject&&window.leBuddyAssignAutomaticProject(r.ctx,projectId));
  }
  function html(r){
    if(r.answered)return '<details class="clarify-review is-complete" data-clarify-review="'+r.id+'"'+(r.open?' open':'')+'><summary><span>需求澄清已回答</span><img src="./assets/icons/basic-caret-down-16.svg" width="14" height="14" alt=""></summary><dl>'+r.questions.map(function(q){return '<div><dt>'+esc(q.label)+'</dt><dd>'+esc(answer(r,q))+'</dd></div>';}).join('')+'</dl></details>';
    return '<form class="clarify-form" novalidate><div class="clarify-heading"><strong>需求澄清</strong><span>等待回答</span></div>'+r.questions.map(function(q,i){var id=r.id+'-'+q.id;return '<fieldset'+(q.id==='duplicate'?' class="clarify-duplicate"':'')+'><legend>'+ (i+1)+'. '+esc(q.label)+' <span class="clarify-required">必填'+(q.multi?' · 可多选':'')+'</span></legend>'+(q.options.length?'<div class="clarify-options">'+q.options.map(function(o,n){return '<label><input type="'+(q.multi?'checkbox':'radio')+'" name="'+id+'" data-question="'+q.id+'" value="'+esc(o)+'"'+((r.values[q.id]||[]).indexOf(o)>=0?' checked':'')+'><span>'+esc(o)+'</span></label>';}).join('')+'</div>':'')+projectPicker(r,q,id)+'<label class="clarify-custom" for="'+id+'">'+(q.inputLabel||(isProjectQuestion(q)?'项目信息（也可直接填写）':q.options.length?'补充或自定义':'补充具体内容'))+'</label><input class="clarify-input" id="'+id+'" data-custom="'+q.id+'" value="'+esc(r.custom[q.id]||'')+'" placeholder="'+(q.inputPlaceholder||(q.options.length?'也可以填写自己的答案':'请填写具体内容'))+'" aria-describedby="'+id+'-error"><p class="clarify-error" id="'+id+'-error" data-error="'+q.id+'" hidden></p></fieldset>';}).join('')+'<div class="clarify-actions"><button type="submit">提交回答</button></div></form>';
  }
  function place(container,task,r,el){
    var anchor=r.turnId?container.querySelector('#'+r.turnId):container.querySelector('[data-od-id="tv-msg-'+r.messageIndex+'"]');
    if(!anchor){container.appendChild(el);return;}
    var next=anchor.nextElementSibling;
    while(next&&next.classList.contains('clarify-record'))next=next.nextElementSibling;
    if(r.answered&&next&&next.classList.contains('tv-msg--ai')&&!next.classList.contains('scenario-revision-message')){
        var col=next.querySelector('.tv-msg__col');
        if(col){
          var process=col.querySelector('.tv-process__body,.execution-disclosure__body');
          if(process){process.prepend(el);return;}
        var status=col.querySelector('.scenario-simple-status,.tv-run-context__status');
        var identity=col.querySelector('.tv-agent-identity');
        if(status)status.after(el);
        else if(identity)identity.after(el);
        else col.prepend(el);
        return;
      }
    }
    // A later supplement must not pull this step past its original turn.
    anchor.parentNode.insertBefore(el,next);
  }
  function mount(container,task){
    task.clarifications=(task.clarifications||[]).filter(function(r){return r&&Array.isArray(r.questions)&&r.questions.length&&r.questions.every(function(q){return q&&q.id;});});
    if(!container)return;
    container.querySelectorAll('.clarify-record').forEach(function(el){el.remove();});
    var dock=document.getElementById('clarificationDock');
    if(dock)dock.remove();
    var pendingRecord=(task.clarifications||[]).find(function(r){return !r.answered;});
    if(pendingRecord){
      var composer=document.getElementById('composer');
      var composerInner=composer&&composer.closest('.composer-dock__inner');
      if(composerInner){
        dock=document.createElement('section');dock.id='clarificationDock';dock.className='scenario-approval-dock query-queue clarification-dock';dock.setAttribute('aria-label','需要补充信息');
        dock.innerHTML='<div class="clarification-dock__head"><strong>需要补充信息</strong><span>回答后继续处理</span></div><div class="clarification-dock__content"></div>';
        composerInner.insertBefore(dock,composer);
      }
    }
    (task.clarifications||[]).forEach(function(r){
      if(!r.ctx&&window.TaskView&&window.TaskView.queryContext){var current=window.TaskView.queryContext();if(current&&current.task.id===task.id)r.ctx=current;}
      var el=document.createElement('section');el.className='clarify-record';el.dataset.record=r.id;
      el.innerHTML=(r.answered?'':identity(r.ctx))+(!r.initial&&!r.answered&&task.scenario?'<p class="clarify-query">'+esc(r.query)+'</p>':'')+html(r);
      if(!r.answered&&dock){dock.querySelector('.clarification-dock__content').appendChild(el);}else place(container,task,r,el);
      var detail=el.querySelector('.clarify-review');if(detail){detail.addEventListener('toggle',function(){r.open=detail.open;});return;}
      var form=el.querySelector('form'),fields=Array.from(form.querySelectorAll('fieldset')),submit=form.querySelector('[type="submit"]');
      var back=document.createElement('button');back.type='button';back.className='clarify-back';back.textContent='上一步';submit.before(back);
      var progress=form.querySelector('.clarify-heading>span');progress.setAttribute('aria-live','polite');
      r.step=Math.max(0,Math.min(r.questions.length-1,r.step||0));
      function showStep(focus){
        fields.forEach(function(field,i){field.hidden=i!==r.step;field.disabled=i!==r.step;});
        progress.textContent='第 '+(r.step+1)+' / '+r.questions.length+' 题';
        back.hidden=r.step===0;submit.textContent=r.step===r.questions.length-1?'提交回答':'下一步';
        if(focus){var legend=fields[r.step].querySelector('legend');legend.tabIndex=-1;legend.focus();}
      }
      back.addEventListener('click',function(){if(r.step>0){r.step--;showStep(true);}});
      showStep(false);
      el.addEventListener('input',function(e){var key=e.target.dataset.custom;if(!key)return;r.custom[key]=e.target.value;
        if(r.projectSelections&&r.projectSelections[key]){delete r.projectSelections[key];syncProjectPicker(el,r,key);}
      });
      el.addEventListener('click',function(e){var button=e.target.closest('[data-clarify-project-choice]');if(button)selectProject(el,r,button);});
      el.addEventListener('keydown',function(e){if(e.key!=='Escape')return;var menu=e.target.closest('.clarify-project-menu');if(menu&&menu.open){e.preventDefault();e.stopPropagation();menu.open=false;menu.querySelector('summary').focus({preventScroll:true});}});
      el.addEventListener('change',function(e){var key=e.target.dataset.question;if(!key)return;r.values[key]=Array.from(el.querySelectorAll('[data-question="'+key+'"]:checked')).map(function(x){return x.value;});});
      el.querySelector('form').addEventListener('submit',function(e){
        e.preventDefault();if(r.answered)return;
        var q=r.questions[r.step],missing=!answer(r,q),err=el.querySelector('[data-error="'+q.id+'"]'),input=el.querySelector('[data-custom="'+q.id+'"]');
        err.hidden=!missing;err.textContent=missing?'请选择一个答案，或填写自定义内容。':'';input.setAttribute('aria-invalid',String(missing));
        if(missing){input.focus();return;}
        if(r.step<r.questions.length-1){r.step++;showStep(true);return;}
        var unanswered=r.questions.findIndex(function(question){return !answer(r,question);});
        if(unanswered>=0){r.step=unanswered;showStep(true);return;}
        if(!commitProjectSelection(r)){err.hidden=false;err.textContent='该项目已不可用，请重新选择已有项目。';input.setAttribute('aria-invalid','true');input.focus();return;}
        r.answered=true;r.open=false;
        var merged=r.query+'\n需求澄清：\n'+r.questions.map(function(q){return q.label+'：'+answer(r,q);}).join('\n');
        r.resume(merged);window.TaskView.refreshQueryContext(r.ctx);
        var target=document.querySelector('[data-clarify-review="'+r.id+'"] summary');if(target)target.focus();
      });
    });
  }
  document.addEventListener('click',function(e){document.querySelectorAll('.clarify-project-menu[open]').forEach(function(menu){if(!menu.contains(e.target))menu.open=false;});});
  window.LeBuddyClarification={pending:pending,request:request,init:init,mount:mount};
})();
