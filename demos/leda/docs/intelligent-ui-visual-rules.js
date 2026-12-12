(function(root){
'use strict';
const row=(id,group,label,question,fields,preferred,why,guard,availability,source)=>({id,group,label,question,fields,preferred,why,guard,availability,source});
const dimensions=[
row('identity','对象与协作','人员身份与资料','这个人是谁，负责什么？',['personId','name','role','department'],['轻量身份','人员卡片'],'文中辨认与独立了解人员资料，复用同一身份组件。','文中提及用轻量入口；正式列出按任务与关系选择卡片详细程度。','现有字段','assets/resource-pool.js'),
row('objects','对象与协作','文件、任务与事件','找到的对象是什么，如何打开？',['entityId','title','meta','status','detailRef'],['文件卡片','对象摘要行'],'文件用固定宽度卡片流式排列；任务、事件与业务记录摘要共用行式布局，按类型更换关键属性。','这是单个结果的展示定义；分组、筛选和排序由查找结果组织引用。需要多字段横向比较时改用记录表格。','现有字段','assets/file-registry.js'),
row('hierarchy','对象与协作','任务与交付物层级','项目如何分解，范围属于哪一层？',['parentId','children','deliverableId'],['树形列表 / WBS','矩形树图（仅看规模占比）'],'树表达包含关系，面积表达量。','没有可加总规模时不用矩形树图；层级不等于依赖。','现有字段 / 层级需规范','assets/project-detail.js'),
row('dependency','对象与协作','依赖与阻塞传播','谁在等谁，卡点影响哪些下游？',['taskId','from','to','dependencyType'],['有向依赖图','关系明细'],'空间连线表达汇合、分叉与多跳影响。','没有真实依赖不连线；有依赖并不一定有可用排期。','现有字段','assets/change-decision-model.js'),
row('status','对象与协作','任务状态与流转','哪些要处理、在哪个阶段？',['taskId','status','assignee','priority'],['看板','带状态任务列表'],'工作项按状态组织，方便直接处理。','只看分布可补状态计数图；看板列不是数量刻度。','现有字段','assets/project-detail.js'),
row('responsibility','对象与协作','人员、职责与授权','谁负责、谁审批、谁有权操作？',['personId','role','approverId','authorizedProjects'],['职责矩阵 / RACI','权限矩阵'],'矩阵呈现对象与职责或权限的交叉。','不从关系或姓名推断授权；职责和权限分别标明。','现有字段','assets/resource-pool.js'),
row('schedule','计划与资源','任务起止、重叠与排期','什么时候开始结束，能否并行？',['taskId','start','end','dependencies','baseline'],['甘特图','任务明细表'],'时间轴上的条宽是持续时间，位置是起止，连线是依赖。','甘特图本身就是区间条形图；没有起止信息时不能伪装成甘特图。','现有字段','assets/resource-pool.js / assets/change-decision-model.js'),
row('milestone','计划与资源','里程碑与关键事件','何时评审、交付、发布？',['eventId','date','type','status'],['里程碑时间线 · 竖排 / 横排','日历'],'竖排便于逐项阅读，横排便于概览少量关键节点；共用事件卡片、状态与详情入口。','多事件或窄屏优先竖排；少量节点概览可横排，等距只代表顺序，不代表时长；日期密集且需预约用日历。','现有字段','assets/resource-pool.js'),
row('resource','计划与资源','资源 × 时间占用','哪天谁有空，哪里冲突？',['resourceId','start','end','hoursPerDay','capacity'],['资源热力图','资源甘特图'],'热力图扫密度，区间图定位具体占用。','相同色阶、时区和工时口径；无数据格标未知，不能当空闲。','现有字段','assets/resource-pool.js'),
row('capacity','计划与资源','容量、负载与阈值','需求距上限多远，缺口多少？',['demand','capacity','reserved','threshold'],['子弹图 / 阈值刻度','容量指标','缺口提示'],'把当前值与明确目标、上限放在同一刻度。','超过上限仍显示准确数值；不将超载率当故障概率。','现有字段 / 请求负载为报告示例','assets/resource-pool.js'),
row('size','统计与经营','规模、计数与单值','有多少、当前是多少？',['count','value','unit','asOf'],['指标卡','一句话 + 数值'],'单值无需画复杂图。','必须带单位与统计口径；不装饰成仪表盘。','现有字段','assets/resource-pool.js / docs/intelligent-ui/scenario-fixtures.json'),
row('ranking','统计与经营','类别差异与排名','哪类最多，谁的工作量更高？',['category','value','unit'],['排序条形图','点图'],'统一基线比较长度或位置，精确比较更直接。','条形图通常从零开始；类别无顺序时不能用折线连接。','可由现有字段聚合','assets/resource-pool.js'),
row('composition','统计与经营','互斥部分与整体构成','成本或资源都花在哪里？',['category','amount','wholeId'],['饼图 / 环图','100% 堆积图'],'少量互斥部分组成同一个整体，环图可同时展示总额。','本报告默认不超过 5 类；非负、同单位且不重复；类别多或要精确排名改条形图。','成本为报告示例','docs/intelligent-ui-forecast.js'),
row('profit','统计与经营','正负增减与净结果','收入如何扣除成本得到利润？',['label','signedAmount','sequence','total'],['瀑布图','收支明细表'],'表达正负贡献与累积后的结果。','收入、成本、利润有重叠关系，不能作为同一饼图的扇区。','报告示例','docs/intelligent-ui-forecast.js'),
row('trend','统计与经营','有序时间趋势','变化变快了吗、哪里开始异常？',['timestamp','value','unit'],['折线图','按期柱形图'],'有序位置表达变化；离散期间总量可用柱形图。','缺测断线；不能用一两个结果伪造走势；口径改变需标记。','报告已有序列 / 实际采集待接入','docs/intelligent-ui/scenario-fixtures.json'),
row('conversion','统计与经营','流程转化与去向','哪些环节流失，流向哪里？',['cohortId','stage','count','from','to'],['阶段漏斗 + 去向旁注','桑基图（多向流量）'],'漏斗看同一批对象逐步留存，桑基看流量去向。','需同一人群和时间窗；流量需守恒或标清损失；普通任务状态不等于转化漏斗。','需新增采集','任务状态不能替代同批次流转记录'),
row('distribution','质量与风险','耗时与质量值分布','多数多久、尾部有多慢？',['samples','unit','cohort'],['直方图','箱线图 / 分位数'],'呈现离散程度与长尾，避免只有均值。','需要原始样本；没有分位数数据不能画箱线图。','需新增采集','实际执行耗时样本'),
row('correlation','质量与风险','两个数值变量的关系','投入多的任务是否更快？',['x','y','entityId'],['散点图','回归线（有依据时）'],'每个点是一个对象，查看关系、簇与离群点。','相关不等于因果；气泡面积只有在第三个量有意义时使用。','需新增采集','同批任务的投入与实际完成数据'),
row('risk','质量与风险','风险概率 × 影响','优先处理哪类风险？',['riskId','probability','impact','basis'],['概率 × 影响矩阵','风险清单'],'在两条明确轴上定位风险，而不是只给抽象分数。','当前优先级不是概率；无概率依据只列风险与影响，不画概率矩阵。','需新增评估依据','当前项目仅有状态、优先级及约束'),
row('acceptance','质量与风险','对象 × 验收条件覆盖','哪个成果漏了哪项要求？',['artifactId','criterionId','status','evidenceRef'],['验收覆盖矩阵','缺失项列表','成果预览'],'矩阵定位对象与标准交叉处的缺口，预览核对实际成果。','满足 / 缺失 / 不适用 / 未知分开；不能把未知当通过；覆盖率不等于质量分数。','现有记录 / 细项结构需规范','assets/file-registry.js / assets/structured-review.js'),
row('uncertainty','质量与风险','预测范围与不确定性','结果可能落在哪，置信程度如何？',['estimate','lower','upper','method'],['区间图','带状预测图'],'同时展示估计与上下界。','有可核验区间才画；上下界不是实际完成值，不编造置信度。','需新增统计或计算依据','当前确定性排期模型不提供概率区间'),
row('scope','变化与追溯','范围增删与集合差异','本次新增、移除、保留什么？',['baselineIds','proposedIds','reason'],['增删对照清单','集合覆盖矩阵','WBS'],'先看具体对象，集合变化不能只用面积占比代替。','对象可重叠时不用饼图；数量变化需说明交付项。','现有字段','assets/change-decision-model.js'),
row('version','变化与追溯','版本、字段差异与成果','改在哪里，最终效果是什么？',['artifactId','version','oldValue','newValue','preview'],['保真预览 + 差异清单','字段对照表'],'实际效果与具体变化相互核验。','不改成果正文颜色来提示差异；版本更新使原确认失效。','现有字段','assets/file-registry.js / assets/file-versions.js'),
row('options','变化与追溯','多方案与共同维度','哪种方案符合当前目标？',['optionId','dimensions','values','tradeoffs'],['同维度比较表','单位一致时分组柱图 / 哑铃图'],'方案对齐到共同维度，明确代价。','混合单位不放同一刻度；雷达图需有合理归一化和同向指标，不作为默认。','现有字段','assets/change-decision-model.js'),
row('sensitivity','变化与追溯','参数变化与敏感性','改哪个条件最影响结果？',['parameter','sampledValues','computedOutputs','baseline'],['离散响应点图 / 连续响应曲线','双参数热力图','敏感性排序图'],'横轴是主动改变的参数，纵轴是模型输出；时间趋势的横轴则是实际日期。整数人数优先用离散点，连续参数才按模型考虑响应曲线。','需要多个真实计算点；保持其他条件一致，不能从一次结果推导曲线。','可由现有模型多点计算','assets/change-decision-model.js'),
row('evidence','变化与追溯','证据、引用与执行记录','依据在哪，操作是否生效？',['sourceId','version','locator','stage','resultId'],['引用 + 按需展开','执行阶段 + 回执时间线'],'可核查信息入口和真实阶段，比统计图更适合。','模型推断与事实分开；服务返回结果后才标成功。','现有字段','assets/file-registry.js / assets/project-execution.js')
];
dimensions.splice(1,0,row('records','对象与协作','记录与共同字段','如何扫描多条记录的属性与状态？',['id','fields','columns','status'],['记录表格','类型专属列表'],'任务也是业务记录的一种；需要横向比较多个字段时，两者都用表格；只需辨认并打开对象时，两者都用摘要行。','文件、人物优先使用专属卡片；记录只有共同字段时才共用表格。','现有字段','assets/file-registry.js'));
const families=[
['entities','对象与记录',['identity','objects','records']],
['relations','关系与层级',['hierarchy','dependency']],
['time','时间与排期',['schedule','milestone','resource']],
['metrics','指标与比较',['size','ranking','capacity','options']],
['parts','构成与增减',['composition','profit','conversion']],
['change','趋势与响应',['trend','sensitivity']],
['statistics','分布与关联',['distribution','correlation','uncertainty']],
['coverage','状态与覆盖',['status','responsibility','acceptance','scope']],
['risk','风险矩阵',['risk']],
['trace','版本与追溯',['version','evidence']]
].map(([id,label,variants])=>({id,label,variants,group:['entities','relations'].includes(id)?'对象与关系':['time','metrics','parts','change','statistics'].includes(id)?'计划与分析':'核对与追溯'}));
const policy={families,version:'leda-visualization/1.0',dimensions,selectionOrder:['user-question','data-relationship','available-fields-and-units','registered-renderer','context-and-permissions'],principle:'先判断要比较、构成、变化、关系、分布、覆盖还是操作；图形服务于问题，不为追求多样而换图。',defaultCategoryLimitForDonut:5,registeredCharts:['GanttChart','DonutChart','WaterfallChart','AcceptanceMatrix'],referenceOnly:'索引中的其他图型是选择建议；只有注册组件及已支持适配器可进入运行时，未实现或缺字段时退回表格、清单或澄清。',invariants:['exact-values-and-units','baseline-and-prediction-distinct','no-3d-decoration','color-with-labels','unknown-is-not-zero-or-pass','table-or-list-alternative','do-not-invent-probabilities-or-causality'],sources:[{title:'Google Charts · Gantt',url:'https://developers.google.com/chart/interactive/docs/gallery/ganttchart'},{title:'Datawrapper · Pie charts',url:'https://www.datawrapper.de/academy/how-to-create-a-pie-chart'},{title:'Plotly · Waterfall',url:'https://plotly.com/javascript/reference/waterfall/'}]};
if(typeof module!=='undefined'&&module.exports)module.exports=policy;else root.ReportVisualRules=policy;
})(typeof window==='undefined'?globalThis:window);
