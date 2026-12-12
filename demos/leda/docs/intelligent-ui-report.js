(function(){
'use strict';
const scenarios=[
{id:'dependency',name:'理解关系',question:'上线为什么卡住？',units:'Text + DependencyGraph + EntityLink',data:'nodes(id,title,status,ownerId)；edges(from,to,type)',rule:'存在汇合或多跳依赖 → 局部图；点击节点联动说明；单一因果退回文字。',benefit:'把前置条件放在空间关系中，定位真正阻塞点。',limit:'节点和边必须来自项目依赖，不根据措辞虚构；大图先显示相关子图。'},
{id:'comparison',name:'比较取舍',question:'周五上线有哪些方案？',units:'Text + ComparisonTable + SelectionSummary',data:'options(id,label)；dimensions(key,label,unit)；values；tradeoffs',rule:'共享比较维度 → 同维度列对齐；选择只生成草稿，不等于批准。',benefit:'日期、范围、资源放在同一视线内，减少跨段查找。',limit:'不同单位不放同一刻度；缺失值显示未知；不把不可比项强行打分。'},
{id:'simulation',name:'改变条件',question:'多一位支援能提前吗？',units:'ForecastPanel / ImpactForecast(Input / Select / Checkbox + Metric / Chart / Preview + Assumption)',data:'parameter(min,max,step,unit)；计算模型版本；baseline；forecast',rule:'先验证模型与参数，再按结果结构选 UI：时段用时间线；金额用指标与构成；负载用阈值与缺口；内容范围用增删清单、预览与验收项。多类影响可并列，不能只显示时间。',benefit:'改条件马上看结果，减少反复提问。',limit:'精确数值用数字输入；没有计算依据时先解释假设，不伪造实时预测。'},
{id:'review',name:'核对成果',question:'新版按钮和链接改对了吗？',units:'ViewSwitch + Preview + DiffSummary + Checkbox + Button',data:'artifactId；oldVersion；newVersion；变更字段；核对项',rule:'指定版本 → 原样预览；差异放在预览外；确认绑定该版本。',benefit:'同时看到实际效果与待核对项，确认有依据。',limit:'预览不改正文颜色；版本更新后原确认失效；只有权限允许才可写入。'},
{id:'feedback',name:'逐项决策',question:'三条反馈分别如何处理？',units:'DecisionTable(DataTable + Checkbox + Select + Textarea + Button + Receipt)',data:'items(id,text,count)；AI建议；人的决定；补充意见',rule:'逐行下拉节省空间；多选后直接按钮批量应用；其他意见必须可自由填写。',benefit:'每个决定对应具体反馈，减少漏项与歧义。',limit:'批量作用范围必须明确；使用建议不覆盖手动决定；仅看趋势时用分布图。'},
{id:'fact',name:'简单事实',question:'这个项目由谁拍板？',units:'Text + EntityLink(Avatar + Link)',data:'answer；person(id,name,avatar,role)；source；updatedAt',rule:'先一句话回答；人物使用统一头像姓名标签，点击原位展开人物卡片。',benefit:'熟悉的人快速读结论，不熟悉的人随时查身份。',limit:'不能只凭同名匹配人物；缺头像显示姓名缩写；没有依据就明确未知。'},
{id:'search',name:'按类型展示查找结果',question:'找到内容后，应该怎样呈现？',units:'QueryContext + TypedResults(FileCard / TaskRow / EntityLink / RecordTable) + StatusTag + ConditionalFilter + EmptyState',data:'queryContext；entityType；results(id,typedFields)；total；availableFacets；querySpecificity',rule:'对话负责表达查找条件 → 根据对象类型选择结果组件 → 再按结果数量、条件明确度与筛选维度决定是否补筛选。',benefit:'文件看名称和版本，任务看负责人和进度，人物看身份，业务记录看字段；不同对象的关键判断信息直接可见。',limit:'不重复添加搜索框；少量结果、已指定细分类或没有有效筛选维度时不加筛选；混合类型按对象分组，不强行套一类卡片。',plain:'找到 2 份待评审的设计文件：首屏设计 v3，HTML，24 KB；移动端设计 v2，PNG，1.8 MB。条件已经明确、结果很少，直接给文件卡片，不再添加筛选。'},
{id:'monitor',name:'进展与异常',question:'本周反馈处理得怎么样？',units:'Metric + Chart + Alert + ResultList',data:'datedSeries(date,value,unit)；当前值；基线；阈值；异常实体',rule:'规模看指标、变化看趋势、需处理的异常列清单；三者用同一口径。',benefit:'先识别总体变化，再定位需要处理的异常。',limit:'没有时间序列就不画趋势；图轴、单位和统计时间必须可见；不把相关性当因果。',plain:'10/12 至 10/15，累计处理反馈分别为 6、10、14、18 条；总计 24 条，当前已处理 18 条、未处理 6 条，其中 2 条超过 2 天未处理。数据更新于 10/15 18:00。'},
{id:'create',name:'创建与补齐信息',question:'帮我建一个首屏复核任务',units:'Form(Input + EntitySelect + DateInput) + InlineValidation + Button',data:'fieldSchema；已有信息；defaults及来源；required；validation；actionId',rule:'同一对象、同一次提交的字段统一组织为 Form：标题与说明 → 字段分组 → 必填和补充状态 → 就地校验 → 统一提交与回执；已知值预填，缺失值留空。',benefit:'明确还缺哪些信息，减少多轮来回追问。',limit:'不悄悄猜负责人或日期；日期控件须经适配验收；本例只保存报告草稿。',plain:'拟建任务为“首屏复核”，负责人林然；截止日期还未指定。请补充截止日期，再检查标题、负责人和日期。此处仅保存草稿，不创建真实任务。'},
{id:'schedule',name:'时间与资源安排',question:'哪天可以安排一小时设计复核？',units:'ResourceSelect + Timeline + SelectionSummary + Button',data:'resourceId；slots(start,end,timezone,capacity)；busyIntervals；duration',rule:'日期和占用决定可行性 → 资源排期；只展示符合时长与容量的候选时间。',benefit:'直接看到占用和可选时间，不用在文字里计算交集。',limit:'时间必须带时区；选择不等于占用资源；提交时重新校验冲突。',plain:'以北京时间为准，复核需要 1 小时。林然周二 14–15 点有空、15–16 点已占用；苏琪周二 14–15 点已占用、15–16 点有空。这里选择时间只形成草稿。'},
{id:'explain',name:'解释与追溯依据',question:'为什么建议分批发布？',units:'Text + KeyValue + Disclosure + Citation',data:'结论；理由；sourceId/version/locator；原文片段；推断标识',rule:'先给结论，依据按需展开；事实与推断分开；引用指向具体版本和位置。',benefit:'快速理解理由，存在疑问时能核查原始依据。',limit:'引用不是装饰；无法取到依据时标为未验证，不编造链接或置信度。',plain:'建议本周先发布 4 张素材，其余 12 张后续交付。依据：范围记录 v2 第 3 条允许首发只含 4 张核心素材；排期模型显示全量发布需延后 2 个工作日。“因此先保日期”是基于这两项信息的建议，不是已经批准的决定。'},
{id:'execute',name:'执行与结果回执',question:'确认后如何知道操作是否成功？',units:'ActionSummary + Button + StepStatus + Alert + Receipt + Retry',data:'actionId；targets；expectedVersion；idempotencyKey；status；resultId/error',rule:'执行前显示影响范围；执行中显示真实阶段；成功给回执，失败保留输入并按可重试条件恢复。',benefit:'区分已选择、执行中和已生效，失败时知道怎么继续。',limit:'执行由授权 API 完成；模型不能自报成功，失败时保留输入并提供恢复入口。',plain:'待提交：首屏复核任务的排期草稿。需要先校验版本，再写入草稿。第一次写入因网络失败未成功；校验已通过，草稿内容保留。重试成功后显示草稿编号和回执，不宣称正式排期已更新。'}
];
const units=[
['DecisionTable / DecisionSelect','业务组合','逐项决策与批量处理','items(id,text,advice)；decisions；notes；selection','由表格、Checkbox、Select、Textarea、Button 组合；建议不覆盖人工决定；自定义意见校验后确认','组合 Checkbox、公共 Select、自由意见与确认动作；对象和决定按行绑定'],
['ForecastPanel / ImpactForecast','推演组合','条件变化对时间、成本收益、容量与交付内容的影响','parameters；modelVersion；baseline；typedOutcomes；units；thresholds；assumptions','固定条件输入、基线、预测与假设；按结果结构组合 Metric / Chart / Timeline / Alert / Preview / 明细表；只显示有模型支持的结果','ForecastPanel 为排期适配；ImpactForecast 为已注册的金额、容量、内容范围模型适配；无概率或区间依据时不补造'],
['FileCard / TaskRow / EventCard','对象卡片与状态','文件、任务、事件的结果展示与状态扫描','entityId/title/meta；status(code,label,tone)；detailRef','标题与摘要在左；状态标签放卡片内部右侧。人工待确认紫色、进行中橙色、完成绿色、失败红色、未开始中性灰；颜色不能代替文字','复用规范文件卡与 Tag；任务/事件为业务适配'],
['QueryContext / TypedResults / ConditionalFilter','查找结果组合','对话查找文件、任务、人物与业务记录','queryContext；entityType；typedFields；total；facets；querySpecificity','对话承担搜索；结果复用数据素材：文件用固定宽度卡片，人物用身份组件；任务与其他记录在摘要阅读时共用对象行，多字段比较时共用表格；结果多、范围宽且筛选有效时才补充 Select','按文件规范与实体模式适配；类型与字段须注册'],
['Stack / Inline / Grid / Section','布局原语','安排顺序、分组、列布局','children；gap/density/columns 枚举；语义标题','内容先后按任务；不套无限卡片；容器嵌套和列数受限；窄屏按预设重排','需作为渲染协议的基础层实现'],
['Citation / Assumption / SourceCard','引用与假设','来源定位、预测假设、事实与推断区分','sourceId/version/locator；modelRef；assumptions','业务组合：复用文字、链接、标签和折叠的视觉规范；没有专属 Citation 或 Assumption 组件原稿；来源与假设分层，不编造引用','需与数据源及计算模型绑定'],
['SelectionSummary / ActionSummary','上下文组合','选择摘要、影响范围、提交前复核','targetIds；changes；scope；expectedVersion','由 Text + KeyValue + Tag 组成；显示目标数量，区分草稿与正式动作','需绑定选择状态和动作契约'],
['Text / KeyValue','内容原子','一句结论、解释、少量属性','text；可选 label/value/unit/sourceRef','先结论后依据；少量字段不强行做卡片；禁止编造数据','已有文字排版'],
['Avatar / Link / EntityLink / PersonCard / PersonCapabilityChart','身份信息','文中提及人物；正式列出或强调身份与职责','entityId/name/avatar；level(compact/detailed/full)；可选 role/department/project/projectRole/responsibilities/workEmail/location/expertise/bio；context.relationship/intent','文中提及用 Avatar + Link；独立列出用 PersonCard：熟悉且仅辨认用简洁版，关系未知或询问职责用详细版，主动查看完整资料用完整版；支持逐级展开与收起；轻量身份原位展示详细版人物卡片，可按需在原位展开完整资料，独立卡片可逐级展开完整资料','已有基础组件'],
['StatusTag / Tag','状态标签','快速识别对象状态；补充类别与归属标签','status(label,tone)；可选 categoryLabel','状态颜色遵循统一语义，必须同时有文字；类别标签用中性色；状态放在所属对象卡片内部右侧，不代替按钮或选择器','复用统一状态标签组件'],
['Tooltip / Popover / Disclosure','按需展开','术语提示、人物卡、补充依据','triggerLabel；content；可选 sourceRef','短提示用 Tooltip，人物详情用 Popover，长内容用折叠正文','前两者已有；Disclosure 为组合适配'],
['Input / SearchInput / Textarea','输入原子','关键词、精确数值、自由意见','value/type/required/maxLength/validation','精确数值优先输入；文字保留；悬停和输入中原边框变黑','已有基础组件'],
['Select / Dropdown','选择原子','表格行内决定、较多离散选项、筛选','options(id,label,disabledReason)；value','标签明确；空选项有提示；提供其他意见出口；展开时黑边','已有基础组件'],
['Radio / Checkbox / Switch','选择原子','少量选项解释、多选、立即生效开关','options；value/values；scope；effect','Radio 单选、Checkbox 多选；Switch 只表达二元设置，不代替提交','已有基础组件；缺失状态需补充'],
['Slider / NumberInput','参数原子','范围探索、敏感性分析、精确参数','min/max/step/unit/value；computeRef','滑块适合探索；重要精确值提供数字输入；变更不直接写计划','需基于规范封装并验收'],
['DateInput / EntitySelect / ResourceSelect','基础输入控件','截止日期、负责人、资源对象','ISO date/timezone；entityId；候选项与权限','日期不确定先留空；整块点击唤起圆角日历，支持键盘；日历为业务扩展，复用输入与菜单的基础规范；实体按 ID 绑定','业务适配项，非已证实完整规范'],
['Button / ActionGroup','动作原子与组合','确认、批量应用、重试、打开对象','actionId/label/targets；disabledReason','同一区域主动作清晰；四个批量动作可直接按钮；动作多且次要再收进菜单','Button 已有；ActionGroup 为组合'],
['Tabs / ViewSwitch','导航与视图','切换任务内容、同一区域视图','tabs(id,label)；active；panelId','Tabs 切内容；有限互斥视图用 Segmented；保留当前输入','已有基础组件'],
['ResultList / DataTable / AcceptanceMatrix','集合组合','类型专属结果的容器、行间比较、逐项处理','rows(id,fields)；columns；sort/filter/selection','容器不替代类型语义；文件用 FileCard、任务用 TaskRow；同维度记录用表；长数据分页，窄屏重排','列表/表格为业务组合，需定义契约'],
['ComparisonTable','业务组合','方案共同维度取舍','options；dimensions；values/unit/missing','对齐指标；明确代价；不擅自计算综合排名','由 Table + Selection 组成'],
['Metric / Chart / DonutChart / WaterfallChart','数据表达组合','规模、趋势、分布','value/unit/asOf；series；axes；baseline','趋势用折线/柱形；类别比较用条形；无序列只显示指标；提供数据表替代','需新增图表适配与视觉验收'],
['DependencyGraph','关系组合','依赖、汇合、影响传播','nodes(id,status)；edges(from,to,type)','局部相关子图；节点色沿用 Demo；选节点联动说明；提供列表替代','基于 Demo 节点规范适配'],
['Timeline / ResourceSchedule / GanttChart','时间组合','排期、占用、资源冲突','start/end/timezone/resource/capacity','统一刻度；区分预测/正式；选择时间后重新校验容量','需新增业务适配'],
['Preview / DiffSummary','成果组合','核对网页、文档和版本变化','artifactId/version/url；old/new；diffFields','预览保真；颜色标在外框和差异说明；核对绑定版本','需按成果类型实现预览适配'],
['Form / InlineValidation','表单组合','同一对象的创建、编辑和信息补齐','title；description；fields(key,label,type,value,required,source,group,options)；submitLabel','统一容器、字段分组与提交区；可变化字段类型、数量、分组、预填值和提示；必填校验、错误位置、间距与控件视觉固定；提交不丢输入','Form 是通用组合；TaskDraftForm 按业务字段适配并直接复用 Form'],
['Alert / StepStatus / Receipt / ExecutionSteps','反馈组合','风险、执行进度、成功与失败','status/message/stages/resultId/retryable','状态来自后端；风险有原因；回执指向对象和版本；失败不伪装成功','Alert 已有；阶段与回执为组合'],
['Loading / EmptyState / Error / Permission','状态模式','所有数据与动作组件的边界','requestState；reason；recoveryAction','按无数据、筛选无结果、无权限分别表达；保留条件，不无限加载','作为组合统一补齐与验收']
];
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const renderTableRaw=(heads,rows)=>'<div class="mapping-scroll"><table class="report-table"><thead><tr>'+heads.map(x=>'<th scope="col">'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
ReportComponents.register('DataTable',{render:p=>renderTableRaw(p.heads,p.rows)});
const table=(heads,rows)=>ReportComponents.render('DataTable',{heads,rows});
function recipe(s){return '<div class="recipe"><h4>这一例如何由控件规则生成</h4><p><b>组合：</b><code>'+ReportCatalog.links(s.units,units)+'</code></p><p><b>数据要求：</b>'+s.data+'</p><p><b>选择规则：</b>'+s.rule+'</p><p><b>边界与降级：</b>'+s.limit+'</p></div>';}
function renderWidgetOriginal(id){
if(id==='search')return IntelligentUIExamples.userMessage('', 'data-report-query')+'<div data-report-filters></div><p data-report-result-count class="report-status" aria-live="polite"></p><div data-report-results></div>';

if(id==='monitor')return '<div class="report-metrics"><div><small>已处理 / 总反馈</small><b>18 / 24</b></div><div><small>待处理超过 2 天</small><b class="ae-warn">2 条</b></div></div><p class="report-scope">累计处理数量 · 单位：条 · 10/12—10/15</p><div class="report-chart" role="img" aria-label="累计已处理反馈：10月12日6条、13日10条、14日14条、15日18条">'+[6,10,14,18].map((v,i)=>'<div style="height:'+v/18*70+'px"><b>'+v+'</b><small>10/'+(12+i)+'</small></div>').join('')+'</div><p class="report-note">需关注：6 条未处理，其中 2 条超过 2 天。</p><details><summary>查看相同口径的数据表</summary>'+table(['日期','累计已处理（条）'],[6,10,14,18].map((v,i)=>['10/'+(12+i),v]))+'</details><p class="report-status">更新于 10/15 18:00</p>';
if(id==='create')return ReportComponents.render('Form',{title:'创建任务',description:'补齐高亮字段后保存。',fields:[{key:'title',label:'任务标题',type:'text',value:'首屏复核',required:true,source:'来自当前会话',group:'任务信息'},{key:'owner',label:'负责人',type:'select',value:'lin',required:true,source:'来自当前会话',group:'任务信息',options:[{id:'lin',label:'林然'},{id:'su',label:'苏琪'}]},{key:'due',label:'截止日期',type:'date',value:'',required:true,source:'尚未指定，请补充',group:'任务信息'}],submitLabel:'保存草稿'});

if(id==='schedule')return '<div class="report-controls"><label for="report-resource">参与人</label><select id="report-resource" data-report-resource><option value="lin">林然</option><option value="su">苏琪</option></select></div><p class="report-scope">周二 · 北京时间 UTC+8 · 需连续 1 小时</p><table class="report-timeline"><thead><tr><th>参与人</th><th>14:00–15:00</th><th>15:00–16:00</th></tr></thead><tbody><tr><th>林然</th><td class="available" data-report-slot="lin">可选</td><td class="occupied">已占用</td></tr><tr><th>苏琪</th><td class="occupied">已占用</td><td class="available" data-report-slot="su">可选</td></tr></tbody></table><div style="margin-top:16px"><button type="button" class="ae-secondary-button" data-report-choose-slot>选择该参与人的可用时间</button></div><p data-report-schedule-status class="report-status" role="status">尚未选择；选择时间后生成排期草稿。</p>';
if(id==='explain')return '<p style="margin:0"><b>建议分批发布：本周先交付 4 张，剩余 12 张后续完成。</b></p><p>这样可以保留周五上线日期，同时明确后续范围。</p><span class="report-chip report-status-tag" data-tone="attention">建议 · 尚未批准</span>'+ReportComponents.render('SourceCard',{title:'范围记录',locator:'v2 · 第 3 条',quote:'首发可只包含 4 张核心素材，其余 12 张可在后续批次交付。'})+ReportComponents.render('SourceCard',{title:'排期模型',locator:'v1 · 计算结果',quote:'原团队完成 16 张素材：下周二上线，比周五晚 2 个工作日。'})+'<p class="report-status">“优先保日期”是基于上述事实的建议，尚未批准。</p>';

return '<p><b>待保存：首屏复核的排期草稿</b></p><p class="report-scope">影响范围：1 条草稿；不更新正式日期，不占用真实资源。</p>'+ReportComponents.render('ExecutionSteps',{stages:[{label:'校验版本',status:'待执行',tone:'neutral'},{label:'写入草稿',status:'待执行',tone:'neutral'}]})+'<button class="ae-button" type="button" data-report-execute>提交草稿</button><p class="report-status" data-report-execution-status role="status">请确认以上内容后提交。</p>';
}
function renderWidgetRaw(id,data){const original=renderWidgetOriginal(id);if(!data)return original;const t=document.createElement('template');t.innerHTML=original;const q=sel=>t.content.querySelector(sel);
if(id==='monitor'){const last=data.series.at(-1).value;q('.report-metrics>div:first-child b').textContent=last+' / '+data.total;q('.report-metrics>div:last-child b').textContent=data.overdue+' 条';q('.report-scope').textContent='累计处理数量 · 单位：条 · '+data.series[0].date+'—'+data.series.at(-1).date;const max=Math.max(...data.series.map(x=>x.value),1);q('.report-chart').innerHTML=data.series.map(x=>'<div style="height:'+x.value/max*70+'px"><b>'+x.value+'</b><small>'+esc(x.date)+'</small></div>').join('');q('.report-chart').setAttribute('aria-label','累计处理反馈：'+data.series.map(x=>x.date+' '+x.value+'条').join('、'));q('.report-note').textContent='需关注：'+(data.total-last)+' 条未处理，其中 '+data.overdue+' 条超过 2 天。';q('details').innerHTML='<summary>查看相同口径的数据表</summary>'+table(['日期','累计已处理（条）'],data.series.map(x=>[esc(x.date),x.value]));q('.report-status').textContent='更新于 '+data.updatedAt;}
if(id==='create'){q('input[name=title]').setAttribute('value',data.title);q('input[name=due]').setAttribute('value',data.due);t.content.querySelectorAll('select[name=owner] option').forEach(o=>{o.removeAttribute('selected');if(o.value===data.ownerId)o.setAttribute('selected','');});t.content.querySelectorAll('.report-form-field').forEach(field=>{const control=field.querySelector('input,select,textarea'),missing=control.required&&!control.value.trim();field.classList.toggle('is-missing',missing);const badge=field.querySelector('.report-form-missing');if(badge)badge.hidden=!missing;});}
if(id==='schedule')t.content.querySelectorAll('[data-report-resource] option').forEach(o=>{o.removeAttribute('selected');if(o.value===data.selectedPerson)o.setAttribute('selected','');});
if(id==='explain'){q('p>b').textContent=data.conclusion;const block=t.content.querySelectorAll('.report-citation');block.forEach(x=>x.remove());const badge=q('.report-chip');badge.insertAdjacentHTML('afterend',data.sources.map(x=>ReportComponents.render('SourceCard',{title:x.title,locator:'来源 '+x.id,quote:x.quote})).join(''));q('.report-status').textContent=data.inference;}
if(id==='execute'){q('p>b').textContent='待保存：'+data.title;q('.report-scope').textContent='影响范围：'+data.scope;}
return t.innerHTML;}
function extra(s,i){return '<section class="panel" id="'+s.id+'"><div class="example-title"><div><span class="section-no">'+String(i+1).padStart(2,'0')+' / '+s.name+'</span><h3>'+s.question+'</h3></div><span class="ui-type">'+(s.id==='search'?'按对象类型展示 + 按需筛选':s.units.split(' + ').slice(0,2).join(' + '))+'</span></div><div class="answer-examples report-example"><div class="ae-pair"><section class="ae-answer ae-plain"><header>同一内容 · 纯文本</header><div class="ae-answer-body"><p data-ae-plain>'+s.plain+'</p></div></section><section class="ae-answer ae-chosen"><header>按用途组织 · '+s.name+'</header><div class="ae-answer-body">'+(s.id==='search'?'':IntelligentUIExamples.userMessage(s.question))+widget(s.id)+'</div></section></div><div class="ae-explanation"><div><b>为什么更合适</b><p>'+s.benefit+'</p></div><div><b>什么时候不用它</b><p>'+s.limit+'</p></div></div>'+recipe(s)+'</div></section>';}
const scenarioComponents={monitor:'ProgressOverview',create:'TaskDraftForm',schedule:'ResourceSchedule',explain:'EvidenceAnswer',execute:'ExecutionPanel'};
Object.entries(scenarioComponents).forEach(([scene,id])=>ReportComponents.register(id,{layer:'composite',render:(p)=>renderWidgetRaw(scene,p.data),mount:(node,p)=>{node.innerHTML=renderWidgetRaw(scene,p.data);bindNewScene(node,scene);}}));
function widget(id){return scenarioComponents[id]?ReportComponents.render(scenarioComponents[id]):renderWidgetRaw(id);}
window.ReportScenarioWidgets={render:widget};
function executionStepItems(stages){const t=document.createElement('template');t.innerHTML=ReportComponents.render('ExecutionSteps',{stages});return t.content.firstElementChild.innerHTML;}
let instanceNumber=0;
function bindNewScene(container,id){if(container.dataset.sceneBound)return;container.dataset.sceneBound=id;const q=sel=>container.querySelector(sel),qa=sel=>container.querySelectorAll(sel),suffix='-instance-'+(++instanceNumber);qa('[id]').forEach(el=>{const old=el.id;el.id+=suffix;qa('[for="'+old+'"],[aria-describedby="'+old+'"]').forEach(ref=>{if(ref.hasAttribute('for'))ref.setAttribute('for',el.id);if(ref.hasAttribute('aria-describedby'))ref.setAttribute('aria-describedby',el.id);});});

if(id==='schedule'){q('[data-report-choose-slot]').addEventListener('click',()=>{const person=q('[data-report-resource]').value;qa('[data-report-slot]').forEach(el=>el.classList.toggle('chosen',el.dataset.reportSlot===person));q('[data-report-schedule-status]').textContent='已选草稿：'+(person==='lin'?'林然 · 周二 14:00–15:00':'苏琪 · 周二 15:00–16:00')+'（北京时间）；未占用资源。';});q('[data-report-resource]').addEventListener('change',()=>{qa('[data-report-slot]').forEach(el=>el.classList.remove('chosen'));q('[data-report-schedule-status]').textContent='参与人已更换，请重新选择可用时间。';});}
if(id==='execute'){let attempt=0;q('[data-report-execute]').addEventListener('click',function(){const status=q('[data-report-execution-status]'),steps=q('[data-report-execution-steps]');if(!attempt++){steps.innerHTML=executionStepItems([{label:'校验版本',status:'已通过',tone:'success'},{label:'写入草稿',status:'失败',tone:'error'}]);status.textContent='输入已保留，仅重试未成功的写入步骤。';status.className='report-status is-warn';this.textContent='重试保存草稿';}else{steps.innerHTML=executionStepItems([{label:'校验版本',status:'已通过',tone:'success'},{label:'写入草稿',status:'已保存',tone:'success'}]);status.innerHTML='草稿已保存 · v1 <button type="button" role="link" class="report-inline-link" data-report-nav="排期草稿详情">查看草稿</button>';status.className='report-status is-good';this.textContent='已完成';this.disabled=true;}});}}
function framework(){return `
<section class="panel" id="composition"><span class="section-no">01 / 思路总览</span><h2>让 AI 按目标组织回答</h2><p class="strategy-position">先看用户要理解、比较或完成什么，再选择最有帮助的表达；同一份数据可以随目标变化，重新组织成文字、图表、表单或组合界面。</p><div class="strategy-route-summary strategy-overview-flow"><article><b>01 理解目标</b><p>结合意图、数据、任务上下文与权限</p></article><article><b>02 组织界面</b><p>复用组件、按需组合，或生成新 UI</p></article><article><b>03 校验呈现</b><p>检查设计、数据和交互，保留用户修改</p></article></div><p class="strategy-note">素材库是起点，不是能力上限。对标 ChatGPT Intelligent UI 的目标驱动体验，以 Open Intelligent UI 为渲染底座，补充乐搭的业务数据、权限与状态管理。</p><a class="overview-detail-link" href="#implementation-details">实现链路与推导，见第四章技术细节 →</a></section>
<section class="panel" id="library"><span class="section-no">02 / 组件素材库</span><h2>基础控件、组合组件与数据展示素材</h2><p class="report-scope">素材是起点，不是能力上限。基础控件稳定交互，业务组合保留任务契约；数据展示精简为 10 个表达家族，具体图型作为变体参考。AI 可复用、组合或生成新 UI。</p><details class="material-strategy"><summary>素材保留与合并原则</summary>${table(["层级","保留什么","精简原则"],IntelligentUIConfig.materialStrategy.layers.map(x=>[esc(x.name),esc(x.role),esc(x.rule)]))}<p class="report-scope">不因换业务名称、字段、颜色或单次布局新增组件。重复使用、语义稳定且通过评审的新 UI，才沉淀为公共素材；现有 33 个样例适配器是实现复用资产，不是 33 种能力边界。</p></details>${ReportCatalog.render(units,scenarios)}</section>

<section class="panel" id="contract"><span class="section-no">04 / AI 使用协议</span><h2>模型负责组织，宿主保证可信与可执行</h2><div class="contract-role-summary"><article><h3>AI 负责</h3><p>理解目标、规划步骤，选择并复用、组合或生成合适的 UI。</p></article><article><h3>宿主负责</h3><p>提供可信数据与权限，校验生成结果，保存状态并调用业务服务。</p></article></div><div class="compact-rule"><b>三条底线：</b>缺数据或权限先处理；用户修改优先保留；正式操作经过确认，成功以服务回执为准。</div><details class="report-details" id="implementation-details"><summary>技术细节 · AI 选型、生成校验、状态保留与用户纠错</summary>${ReportStrategyView.technicalDetails()}</details><details class="report-details" id="reference-details"><summary>参考资料与采用范围</summary>${ReportStrategyView.references()}</details></section>`;}
const fileRows=[
{id:'f1',title:'首屏设计',version:'v3',type:'HTML',size:'24 KB',icon:'html',status:'review',label:'待评审'},
{id:'f2',title:'移动端设计',version:'v2',type:'PNG',size:'1.8 MB',icon:'image',status:'review',label:'待评审'},
{id:'f3',title:'品牌素材包',version:'v4',type:'ZIP',size:'8.2 MB',icon:'archive',status:'done',label:'已确认'},
{id:'f4',title:'发布说明',version:'v1',type:'MD',size:'12 KB',icon:'markdown',status:'done',label:'已确认'},
{id:'f5',title:'交互说明',version:'v2',type:'DOCX',size:'320 KB',icon:'word',status:'review',label:'待评审'},
{id:'f6',title:'验收清单',version:'v1',type:'XLSX',size:'48 KB',icon:'spreadsheet',status:'done',label:'已确认'},
{id:'f7',title:'项目介绍',version:'v2',type:'PPTX',size:'2.4 MB',icon:'presentation',status:'done',label:'已确认'},
{id:'f8',title:'接口说明',version:'v1',type:'TXT',size:'6 KB',icon:'txt',status:'done',label:'已确认'}];
const lookupCases={
 files:{label:'文件 · 条件明确',query:'找出待评审的首屏和移动端设计文件',reason:'条件明确，只有 2 份结果：直接展示文件卡片，不提供筛选。',plain:scenarios.find(s=>s.id==='search').plain},
 tasks:{label:'信息列表',query:'找出本周待我确认的任务',reason:'只有 2 个明确的任务：使用任务行，突出负责人、截止时间和状态，无需筛选。',plain:'找到 2 个待你确认的任务：首屏文案复核，林然负责，周四截止；发布范围确认，岳峰负责，周五截止。两项均待确认，无需筛选。'},
 people:{label:'人物',query:'找一下能审批本项目变更的人',reason:'复用例 06 的头像姓名链接与同一详情入口。查找只是命中对象，不因任务不同另造人物卡；单个结果不加筛选。',plain:'找到岳峰：官网新版发布项目负责人、变更决策人，可以批准范围、设计支援与排期变更。只有 1 位结果，无需筛选。'},
 records:{label:'业务记录',query:'找出还没确认的变更记录',reason:'业务记录按共同字段对齐；2 条均为待确认，不再重复提供状态筛选。',plain:'找到 2 条待确认的变更记录：CR-01，增加设计支援，提出人林然；CR-02，分批交付素材，提出人岳峰。用记录表对齐编号、内容、提出人和状态。'},
 broad:{label:'文件 · 范围较宽',query:'看看这个项目的所有相关文件',reason:'范围较宽、结果占多行，且评审状态能有效缩小范围：提供状态筛选。是否出现由结果密度和任务需要决定，不设全局固定数量门槛。',plain:'找到 8 份相关文件：首屏设计 v3、移动端设计 v2、品牌素材包 v4、发布说明 v1、交互说明 v2、验收清单 v1、项目介绍 v2、接口说明 v1。其中 3 份待评审、5 份已确认；范围较宽，可以按状态筛选。'}
};
let lookupKind='files';
function statusTag(label,tone){return ReportComponents.render('StatusTag',{label,tone});}
function renderTaskRow(title,owner,due,status,tone,entityType='任务',meta){return '<button type="button" role="link" class="report-task-row" data-report-nav="'+esc(entityType)+'详情 · '+esc(title)+'"><span class="report-task-title"><b>'+esc(title)+'</b><small>'+esc(meta||[owner,due?due+'截止':''].filter(Boolean).join(' · '))+'</small></span>'+statusTag(status,tone)+'<span class="report-row-arrow" aria-hidden="true">›</span></button>';}
function renderFileCards(rows){return '<div class="report-file-grid">'+rows.map(x=>'<button type="button" role="link" class="report-file-card" data-report-nav="文件详情 · '+esc(x.title)+'（'+esc(x.version)+'）"><img src="../assets/icons/files-file-'+x.icon+'-36.svg" alt="" width="36" height="36"><span class="report-file-info"><b>'+esc(x.title)+'</b><small>'+esc(x.type)+' · '+esc(x.size)+' · '+esc(x.version)+'</small></span>'+statusTag(x.label,x.status==='done'?'success':'attention')+'</button>').join('')+'</div>';}
ReportComponents.register('FileCard',{render:p=>renderFileCards(p.rows)});
ReportComponents.register('TaskRow',{render:p=>renderTaskRow(p.title,p.owner,p.due,p.status,p.tone,p.entityType,p.meta)});
function fileCards(rows){return ReportComponents.render('FileCard',{rows});}
function taskRow(title,owner,due,status,tone){return ReportComponents.render('TaskRow',{title,owner,due,status,tone});}
window.ReportPatterns={fileCards:()=>fileCards(fileRows.slice(0,1)),taskRow:()=>taskRow('首屏文案复核','林然','周四','待确认','attention'),statusTag:statusTag};
function renderResults(){
const c=lookupCases[lookupKind],broad=lookupKind==='broad',filterHost=document.querySelector('[data-report-filters]');
const status=filterHost.querySelector('select')?.value||'all';
document.querySelector('[data-report-query]').textContent=c.query;document.querySelector('#search .ae-explanation>div:first-child p').textContent=c.reason;
document.querySelector('#search [data-ae-plain]').textContent=c.plain;
let html='',count='';
const fixtureId={files:'search',broad:'search-broad',tasks:'search-tasks',people:'search-people',records:'search-records'}[lookupKind],fixture=IntelligentUIFixtures.find(f=>f.fixtureId===fixtureId),resultData=structuredClone(fixture.data);if(lookupKind==='files'||broad){resultData.rows=resultData.rows.filter(x=>status==='all'||x.status===status);count=resultData.rows.length+' 份文件'+(broad?' / 共 8 份':'');}else count=resultData.rows.length+({tasks:' 个任务',people:' 位人物',records:' 条记录'}[lookupKind]);
const plan=ReportUIEngine.generate(fixture.context,resultData);document.querySelector('[data-report-result-count]').textContent=count;if(!plan.filter)filterHost.innerHTML='';ReportUIEngine.renderPlan(document.querySelector('[data-report-results]'),plan,resultData,{filterTarget:filterHost,filterValue:status,filterSource:fixture.data});
document.querySelectorAll('[data-report-lookup]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.reportLookup===lookupKind)));
}
document.addEventListener('DOMContentLoaded',function(){
 document.querySelector('#additional-scenarios').innerHTML=scenarios.slice(6).map((s,i)=>extra(s,i+6)).join('');
 document.querySelector('#search .report-example').insertAdjacentHTML('afterbegin','<div class="report-lookup-switch"><span>查看不同查找场景</span><div class="ae-view-switch" role="group" aria-label="切换查找示例">'+['files','broad','people','tasks'].map(id=>[id,lookupCases[id]]).map(([id,c])=>'<button type="button" data-report-lookup="'+id+'" aria-pressed="'+(id==='files')+'">'+c.label+'</button>').join('')+'</div></div>');
 scenarios.slice(0,6).forEach(s=>document.querySelector('#'+s.id).insertAdjacentHTML('beforeend',recipe(s)));

 document.querySelector('#search .recipe').insertAdjacentHTML('beforeend','<h4 style="margin-top:16px">按结果数据类型选择表达</h4>'+table(['对象类型','展示单元','需要的关键字段','为何这样展示'],[
 ['文件','FileCard','fileId、文件名、类型、大小、版本、访问权限','沿用规范文件图标和卡片结构；可打开对应版本。'],
 ['任务','TaskRow','taskId、标题、负责人、截止时间、状态','先判断任务是否相关及是否需行动，不将任务伪装成附件。'],
 ['人物','EntityLink（与简单事实共用）','personId、姓名、头像、角色、职责','与例 06 共用头像姓名入口，点击原位展开人物卡片；与文中身份使用相同预览。'],
 ['业务记录','RecordTable / KeyValue','recordId、字段定义、字段值、单位、状态','多条共同字段用表格；一条少字段可直接用属性摘要。'],
 ['混合类型','TypedResults 分组','entityType + 对应类型的字段契约','按文件、任务等分组，各组使用自己的表达，保留总数和分组数量。']
 ]));
 document.querySelector('#report-framework').innerHTML=framework();
 document.querySelector('main').insertBefore(document.querySelector('#contract'),document.querySelector('#demo-video'));
 const sidebar=document.querySelector('.report-sidebar'),navDetails=sidebar.querySelector('details'),mobile=matchMedia('(max-width:1100px)');
 const syncNav=()=>{navDetails.open=!mobile.matches;};syncNav();mobile.addEventListener('change',syncNav);
 sidebar.addEventListener('click',e=>{if(e.target.closest('a,[data-scene-tab]')&&mobile.matches)navDetails.open=false;});
 const navLinks=Array.from(sidebar.querySelectorAll('a[href^="#"]'));
 function revealTechnical(hash){if(!hash||hash==='#')return;let target;try{target=document.querySelector(hash);}catch(_){return;}if(!target||!target.closest('#implementation-details,#reference-details'))return;let node=target;while(node){if(node.tagName==='DETAILS')node.open=true;node=node.parentElement;}requestAnimationFrame(()=>target.scrollIntoView({block:'start'}));}
 document.addEventListener('click',e=>{const link=e.target.closest('a[href^="#"]');if(link)revealTechnical(link.hash);});
 window.addEventListener('hashchange',()=>revealTechnical(location.hash));revealTechnical(location.hash);

 let navFrame=false;
 // Links are grouped by chapter, so choose the nearest passed section by document position.
 function trackNav(){let best=-Infinity,index=0;navLinks.forEach((link,i)=>{const el=document.querySelector(link.getAttribute('href'));if(!el||el.closest('[hidden]'))return;const top=el.getBoundingClientRect().top;if(top<=140&&top>best){best=top;index=i;}});if(scrollY+innerHeight>=document.documentElement.scrollHeight-4){const last=navLinks.findIndex(a=>a.getAttribute('href')==='#demo-video');if(last>=0)index=last;}navLinks.forEach((a,i)=>{if(i===index)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');});navFrame=false;}
 window.addEventListener('scroll',()=>{if(!navFrame){navFrame=true;requestAnimationFrame(trackNav);}},{passive:true});trackNav();
 ReportCatalog.hydrate();
 renderResults();
 document.querySelector('#search').addEventListener('click',e=>{const choice=e.target.closest('[data-report-lookup]');if(choice){lookupKind=choice.dataset.reportLookup;document.querySelector('[data-report-filters]').innerHTML='';renderResults();}});
 document.body.insertAdjacentHTML('beforeend','<div class="report-toast" role="status" aria-live="polite" hidden></div>');
 let toastTimer;function showToast(message){const toast=document.querySelector('.report-toast');toast.textContent=message;toast.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{toast.hidden=true;},2600);}
 document.addEventListener('click',e=>{const link=e.target.closest('[data-report-nav]');if(link){e.preventDefault();showToast('跳转至：'+link.dataset.reportNav);}});
 document.querySelector('[data-report-filters]').addEventListener('change',renderResults);
 ['create','schedule','execute'].forEach(id=>bindNewScene(document.querySelector('#'+id+' .ae-chosen .ae-answer-body'),id));
 document.dispatchEvent(new CustomEvent('intelligent-ui:ready'));

});
})();
