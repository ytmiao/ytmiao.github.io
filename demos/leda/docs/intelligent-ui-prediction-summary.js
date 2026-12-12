(function(root){
'use strict';
const esc=ReportComponents.esc,render=(id,p)=>'<div data-scene-ui-component="'+id+'">'+ReportComponents.render(id,p)+'</div>',tag=label=>render('StatusTag',{label,tone:'neutral'});
function snapshot(section,key){const host=section.querySelector('[data-scene-current]'),cache=section.querySelector('[data-ae-plain]').textContent;
 if(key==='time'){const rows=[...host.querySelectorAll('.ae-result>div')].map((n,i)=>[esc(n.querySelector('small').textContent),'<b class="scene-result-value">'+esc(n.querySelector('b').textContent)+'</b>',i===0?'原计划周五上线':'相对原计划的变化']);const count=host.querySelector('[data-ae-sim=totalImages]').value,people=host.querySelector('[data-ae-workers][aria-pressed=true]').dataset.aeWorkers;return '<div class="scene-result-conditions">'+tag(count+' 张素材')+tag(people+' 位支援')+'</div>'+render('DataTable',{heads:['预测指标','当前结果','比较口径'],rows})+'<details class="catalog-disclosure"><summary>查看计算口径</summary>'+render('Text',{text:host.querySelector('.ae-assumption').textContent})+'</details>';}
 const source=host.querySelector('.impact-forecast'),input=source.querySelector('[data-impact-input]'),def=ReportForecast.definitions[key];if(!input.value||!input.validity.valid)return render('StatusTag',{label:'待补充条件 · 暂停预测',tone:'warning'})+render('Text',{text:cache});
 const toggle=source.querySelector('[data-impact-enabled]'),conditions='<div class="scene-result-conditions">'+tag(def.inputLabel+'：'+input.value)+tag(def.toggle+'：'+(toggle.checked?'开启':'关闭'))+'</div>';
 if(key==='scope'){const matrix=source.querySelector('[data-impact-results] .project-chart');return conditions+'<div data-scene-ui-component="AcceptanceMatrix">'+matrix.outerHTML+'</div>';}
 const rows=[...source.querySelectorAll('.impact-metric')].map(n=>[esc(n.querySelector('small').textContent),'<b class="scene-result-value" data-tone="'+esc(n.dataset.tone)+'">'+esc(n.querySelector('b').textContent)+'</b>',esc(n.querySelector('span').textContent)]);let html=conditions+render('DataTable',{heads:['预测指标','当前结果','基线与变化'],rows});const alert=source.querySelector('.impact-alert');if(alert)html+=alert.outerHTML;return html+'<details class="catalog-disclosure"><summary>查看计算口径</summary>'+render('Text',{text:def.basis})+'</details>';
}
root.ReportPredictionSummary={render:snapshot};
})(window);
