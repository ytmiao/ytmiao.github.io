(function(root){
'use strict';
const esc=ReportComponents.esc;
const cfg=()=>IntelligentUIConfig;
const table=(heads,rows)=>ReportComponents.render('DataTable',{heads,rows});
const sourceLinks=ids=>ids.map(id=>{const r=cfg().designStrategy.references.find(r=>r.id===id);return '<a class="strategy-cite" href="#ref-'+id+'">'+esc(r.title.split(' · ')[0])+'</a>';}).join(' · ');

function implementationChain(){const c=cfg().implementationChain;return '<details class="report-details implementation-chain" id="implementation-chain"><summary>目标落地完整实现链路 · 复用与乐搭补充</summary><p class="report-scope">目标架构，按节点标明复用边界。实线表示主流程，虚线表示状态同步、修复和重新选型；同一回答可同时包含原生组件和新生成 UI。</p><figure><a href="./intelligent-ui/implementation-chain.svg" target="_blank" rel="noopener noreferrer" aria-label="打开完整实现链路大图"><img src="./intelligent-ui/implementation-chain.svg" alt="从用户提问到 AI 选型、组件组合或隔离生成、校验修复、状态管理、渐进呈现和业务执行的完整闭环；颜色区分 Open Intelligent UI 可复用底座、乐搭适配和补充实现。" loading="eager"></a><figcaption>点击查看大图，手机可横向滑动。A：选型与任务规划　B：生成校验　C：跨 UI 状态管理。</figcaption></figure><p class="report-scope">'+esc(c.boundaries[1])+' '+sourceLinks(c.sourceIds)+'</p><details class="report-details"><summary>复用与实施边界</summary><ul>'+[c.boundaries[0],...c.boundaries.slice(2)].map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul></details></details>';}
function technicalDetails(){return `<div class="report-technical-content">
<nav class="technical-section-nav" aria-label="技术细节分组"><a href="#composition-planning">AI 选型</a><a href="#generation-validation">生成校验</a><a href="#state-retention">状态保留</a><a href="#user-correction">用户纠错</a></nav>
<section class="report-technical-section" id="composition-planning"><h3>01 · AI 选型</h3><p>先明确任务结果，再比较表达方式的收益与操作负担。四维条件共同约束选择，场景名称和素材目录不能代替判断。</p>
${table(['判断维度','要判断什么','怎样影响 UI'],[
['用户意图','理解、查找、比较、推演或执行；一个请求可含多个目标','拆分任务并标注依赖；阻塞前置步骤时，下游等待，独立分支继续。'],
['数据结构','对象、关系、时间序列、版本、字段与计算依据','对象用卡片或列表，依赖用关系图，排期用甘特，补齐字段用表单；没有结构依据就不制造图表。'],
['任务上下文','熟悉程度、范围、阶段、数据完整度与设备','决定详细程度、筛选、渐进展开和响应式布局；缺关键数据只补当前必需项。'],
['操作权限','读取、推演、草稿、确认与正式执行','无读取权限不暴露内容和数量；可读但不可改时提供只读表达和受限原因。']])}
<h4>从候选表达到组合方案</h4>${table(['路径','选择条件'],[
['复用','现有组件的数据语义、交互和任务目标吻合，直接使用其契约与变体。'],
['组合','一个目标需要多个表达联动：按“结论 → 证据 → 操作”组织语义组，以对象 ID、版本和字段绑定共享数据与事件。'],
['生成新 UI','现有素材不能清楚表达目标关系时，生成新的布局或可视化；沿用视觉 token、数据绑定和宿主事件契约。']])}
<p class="strategy-note">三条路径共同参与选择，不因已有模板而强行套用。未知意图保留原始目标继续规划；只有影响结果的歧义才澄清。输出任务、数据绑定、选型理由和待补条件；用户目标改变时，仅重新规划受影响的语义组。</p>
<details class="report-details" id="common-selection-examples"><summary>5 类常见选择示例</summary>${table(['用户目标','表达组合','关键前提'],[
['查找对象','卡片或信息列表 + 按需筛选','按对象类型表达；条件明确或结果少时省略筛选。'],
['比较取舍','共同维度对比 + 差异强调 + 选择摘要','单位、统计口径和比较维度一致。'],
['理解关系或变化','依赖图 / 趋势 / 排期','分别依据真实关系、有序序列或起止时间。'],
['调整与决策','输入或选择 + 即时结果 + 决策摘要','精确值用输入，范围探索用滑块，批量处理用明确动作。'],
['评审与执行','成果预览 + 影响范围 + 确认 + 回执','预览保留原样，确认绑定对象与版本。']])}<p class="report-scope">这是常见组合，不是封闭的意图分类；更多实际目标切换见第三章。</p></details>
</section>
<section class="report-technical-section" id="generation-validation"><h3>02 · 生成校验</h3><p>AI 输出界面计划或新 UI 制品，宿主执行检查后再呈现。模型声明“已检查”不能作为通过依据。</p>
${table(['校验层','宿主必须检查'],[
['结构与组件契约','计划符合 Schema；原生组件 ID、版本和渲染器可用，字段、插槽、状态及事件符合契约；新 UI 走独立制品契约与隔离容器。'],
...cfg().generatedUIPolicy.checks.map(c=>[esc(c.title),c.rules.map(esc).join('<br>')]),
['权限与执行','数据来自授权投影，操作使用允许的 action ID；正式写入还需用户确认、服务端授权与一致版本，成功以真实回执为准。']])}
<div class="technical-pipeline"><span>生成计划 / 制品</span><i>→</i><span>结构与静态检查</span><i>→</i><span>隔离渲染与数据复算</span><i>→</i><span>交互检查</span><i>→</i><span>宿主发布</span></div>
<p class="strategy-note">失败返回具体诊断，最多修复两次；仍不通过时使用语义兼容的替代，保留输入并说明限制。缺数据、无权限、版本过期与渲染失败分别处理，不能统一显示空结果。</p>
<details class="report-details" id="component-contracts"><summary>组件契约与输入输出</summary>
${table(['契约项','必要信息'],[['身份与数据','componentId、版本、必要字段、单位、来源、适用任务与反例。'],['外观与行为','视觉 token、支持变体、布局插槽、响应式与可访问性；事件、动作参数及确认条件。'],['绑定与恢复','稳定实例 ID、对象 / 数据 ID、基础版本、可迁移状态和失效策略。']])}
<pre class="report-code">输入：tasks[] + datasets[] + context + permissions + operations[]
输出：steps[] + groups[]；每步含依赖、数据绑定、理由、UI 计划或待补条件
结果：ui | text | clarify | blocked | deferred | handoff</pre>
<p class="report-scope">授权、可执行操作与服务回执由宿主提供，模型不能覆盖。完整字段见本章末尾配置文件。</p></details>
</section>
<section class="report-technical-section" id="state-retention"><h3>03 · 状态保留</h3><p>状态以会话、任务、实例和对象稳定定位，不能按卡片位置保存。业务数据、用户草稿、展示状态、授权与回执分层管理。</p>
${table(['变化','保留','更新或失效'],[
['换布局、加图表或改详细程度','选择、意见、草稿及有效筛选','仅更新展示，不触发业务写入，也不因重排清空输入。'],
['筛选变化','当前范围外已选对象与草稿','提示隐藏的已选项；批量操作前核对完整范围。'],
['数据刷新或目标 / 对象变化','可安全迁移且有来源的用户修改','按基础值、服务端新值与草稿对照合并；冲突字段交给用户，受影响预测和确认失效。'],
['执行失败后重试','输入、已成功步骤及回执','仅重试失败部分，服务端校验幂等。'],
['恢复会话或权限撤销','仍获授权且符合存储策略的状态','先校验版本与权限，清除受限缓存和入口；不从本地草稿恢复执行授权或过期确认。']])}
<div class="strategy-state-story"><div><b>已选两项任务</b><span>意见已填写</span></div><i>→</i><div><b>追问成本影响</b><span>追加成本视图</span></div><i>→</i><div><b>原选择与意见保留</b><span>仅重算相关预测</span></div></div>
</section>
<section class="report-technical-section" id="user-correction"><h3>04 · 用户纠错</h3><p>先定位被纠正的任务与对象，再检查权限和版本，应用最小变更；不重置整条回答，不覆盖用户未要求修改的字段。</p>
${table(['用户修改','系统如何接续'],[
['“改成表格 / 只看摘要”','重新选择兼容表达，保留对象选择与草稿；无法满足时解释替代方式。'],
['“我指的是本周”','修正目标与数据范围，重算依赖分支，提示已选对象的范围变化。'],
['“保留日期，只换负责人”','仅改有权编辑的指定字段；沿用第三组状态规则使受影响确认失效。'],
['“撤销刚才的修改”','恢复上一草稿版本；已生效业务操作需单独授权的补偿流程。'],
['“以后默认用表格”','默认作用于当前任务；用户明确要求且宿主支持时保存个人偏好，不改变团队规则或权限。']])}
<p class="strategy-note">纠错契约记录请求与范围，不赋予执行权。处理器不可用时保留已有内容，通过对话澄清；用目标切换、字段修改和冲突恢复等任务评估选型与接续质量，而不只检查 Schema 是否通过。</p>
</section>
${implementationChain()}
<details class="report-details" id="protocol-files"><summary>AI 配置与契约文件</summary><div class="config-downloads">${[
['ui-config.json','组件与选择配置'],['ui-request.schema.json','四维请求'],['ui-request-plan.schema.json','多意图选择结果'],['ai-ui-plan.schema.json','AI 界面计划'],['generated-ui-artifact.schema.json','新 UI 制品'],['ui-session-state.schema.json','会话状态'],['ui-correction.schema.json','用户纠错'],['ui-plan.schema.json','报告样例组件树']
].map(([file,label])=>'<a href="./intelligent-ui/'+file+'" download>'+label+' JSON</a>').join('')}</div></details>
</div>`;}
function references(){const refs=cfg().designStrategy.references;return '<section class="strategy-references" id="references"><h3>参考资料与采用范围</h3><p class="report-scope">核对日期：2026-10-20。官方文档用于机制依据，视觉平台仅作设计参考。下述业务推导、四维规则和组件选型由本方案归纳。</p>'+[['industry','生成机制与人机交互'],['visual','数据可视化与视觉参考']].map(([group,label])=>'<h4>'+label+'</h4><ol>'+refs.filter(r=>r.group===group).map(r=>'<li id="ref-'+r.id+'"><a href="'+esc(r.url)+'" target="_blank" rel="noopener noreferrer">'+esc(r.title)+' ↗</a><small>'+esc(r.publisher)+'</small><p><b>采用：</b>'+esc(r.usedFor)+'<br><b>边界：</b>'+esc(r.boundary)+'</p></li>').join('')+'</ol>').join('')+'<details class="report-details"><summary>报告示例与目标产品的关系</summary><p>本页使用固定路由和本地交互展示设计规则；目标产品由 AI 复用、组合或生成新 UI，宿主负责隔离运行、质量校验、状态同步与业务执行。样例树深和节点限制仅服务演示，不定义产品能力。本文以目标设计说明预期行为，不将样例运行结果等同于生产实现或用户收益。</p></details></section>';}
function materialContract(row){const ids=row[0].split(' / '),components=cfg().components.filter(c=>ids.includes(c.componentId));return '<details class="catalog-disclosure material-contract"><summary>组件契约与组合边界</summary>'+(components.length?components.map(c=>'<section><h4>'+esc(c.componentId)+'</h4><p><b>适用：</b>'+esc(c.contract.selection.useWhen)+'<br><b>不适用：</b>'+esc(c.contract.selection.avoidWhen)+'</p><p><b>必要字段：</b>'+esc(c.contract.data.requiredFields.join('、')||'依所选变体的数据契约')+'<br><b>状态与动作：</b>稳定实例绑定对象；保留兼容的选择与草稿。'+esc(c.events.length?'仅使用注册动作 '+c.events.join('、'):'只读表达，不承担业务提交')+'。</p></section>').join(''):'<p>该材料进入生产目录前须注册 Schema、渲染器、状态与动作契约；可先用标准素材组合，也可通过 GeneratedUI 契约生成；不能把展示名称伪装成已经注册的原生组件 ID。</p>')+'<p>目标产品依据宿主当前发布目录决定可用性；组件版本、视觉规范、权限和确认门槛由宿主固定。</p></details>';}
root.ReportStrategyView={technicalDetails,references,materialContract,implementationChain};
})(window);
