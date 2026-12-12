/* ============================================================
   项目详情视图 · assets/project-detail.js
   点击左侧项目后，在右侧工作台展示项目完整信息。
   数据均为本地演示，未接入后端；不冒充真实业务成功。
   ============================================================ */
(function () {
  'use strict';

  var view = document.getElementById('projectView');
  var activeProject = null;
  var activeTab = 'overview';
  var seq = 0;

  var ROLE_OPTS = ['所有者', '管理员', '成员', '只读'];
  var AV = [
    '--qt-palette-blue-6', '--qt-palette-purple-6', '--qt-palette-cyan-7',
    '--qt-palette-orange-6', '--qt-palette-green-6', '--qt-palette-magenta-6'
  ];
  var TABS = [
    { id: 'pulse', name: '当前进展', icon: 'basic-analysis-16.svg' },
    { id: 'work', name: '协作计划', icon: 'basic-switch-item-16.svg' },
    { id: 'memory', name: '项目记忆', icon: 'navigation-nav-file-space-20-default.svg' }
  ];
  var TODO_COLS = [
    { id: 'todo', name: '待开始', dot: 'var(--qt-fill-6)' },
    { id: 'doing', name: '进行中', dot: 'var(--qt-palette-blue-6)' },
    { id: 'done', name: '已完成', dot: 'var(--qt-success)' },
    { id: 'cancelled', name: '已取消', dot: 'var(--qt-fill-5)' }
  ];
  var STATUS_META = {
    todo: { label: '待开始', cls: 'muted' },
    doing: { label: '进行中', cls: 'info' },
    done: { label: '已完成', cls: 'ok' },
    cancelled: { label: '已取消', cls: 'muted' }
  };

  /* ---------- A. 工具函数 ---------- */
  function toast(m) { if (window.leBuddyToast) window.leBuddyToast(m); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function icon(name, size) {
    return '<img src="./assets/icons/' + name + '" width="' + (size || 16) + '" height="' + (size || 16) + '" alt="">';
  }
  var CURRENT_USER_NAME = '\u6797\u7136';
  function isCurrentUserName(name) {
    return String(name || '').trim() === CURRENT_USER_NAME;
  }
  function currentUserAvatar(name, extraClass, size) {
    size = size || 24;
    return '<span class="pd-avatar pd-avatar--current' + (extraClass ? ' ' + extraClass : '') + '" title="' + esc(name || CURRENT_USER_NAME) + '">' +
      '<span class="pd-avatar__initial" aria-hidden="true">林</span></span>';
  }
  function avatar(name, i) {
    if (isCurrentUserName(name)) return currentUserAvatar(name);
    var ch = String(name || '?').trim().charAt(0) || '?';
    var c = AV[(i == null ? ch.charCodeAt(0) : i) % AV.length];
    return '<span class="pd-avatar" style="background:var(' + c + ')" title="' + esc(name) + '">' + esc(ch) + '</span>';
  }
  function commentAvatar(name, i) {
    if (isCurrentUserName(name)) return currentUserAvatar(name, 'pd-comment__avatar', 22);
    var agentMap = { '页面设计 Agent': 'agent-01.png', '测试 Agent': 'agent-04.png', '编排 Agent': 'agent-02.png' };
    var people = ['conversation-avatar-ca01.png', 'conversation-avatar-ca02.png', 'conversation-avatar-ca03.png', 'conversation-avatar-ca04.png', 'conversation-avatar-ca05.png', 'conversation-avatar-ca07.png', 'conversation-avatar-cm04.png'];
    var file = agentMap[name] || people[(i == null ? String(name || '').length : i) % people.length];
    var folder = agentMap[name] ? 'figma-final/' : 'avatars/';
    return '<span class="pd-avatar pd-comment__avatar" title="' + esc(name || '我') + '"><img src="./assets/' + folder + file + '" width="22" height="22" alt=""></span>';
  }
  function allMembers(p) {
    p = p || activeProject || {};
    return (p.members || []).concat(p.agents || []);
  }
  function memberById(id) {
    return allMembers().filter(function (m) { return m.id === id; })[0];
  }
  function isAgent(m) { return !!m && m.type === 'agent'; }
  function memberRoleLabel(m) { return isAgent(m) ? 'Agent' : (m.role || '成员') + (m.projectRole ? ' · ' + m.projectRole : ''); }
  function memberAvatar(m, i) {
    if (!m) return '';
    if (isAgent(m)) {
      return '<span class="pd-avatar pd-avatar--agent" title="' + esc(m.name) + '">' +
        icon('navigation-nav-experts-20-default.svg', 18) + '</span>';
    }
    return avatar(m.name, i);
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  /* 相对今天生成 YYYY-MM-DD，保证演示中的逾期/临近状态稳定 */
  function dayOffset(n) {
    var d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + n);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function statusLabel(id) {
    return (STATUS_META[id] || STATUS_META.todo).label;
  }
  function dueInfo(due) {
    if (!due) return null;
    var parts = String(due).split('-');
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (isNaN(d.getTime())) return { text: due, diff: null, overdue: false, soon: false };
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var diff = Math.round((d - today) / 86400000);
    var text = (d.getMonth() + 1) + '月' + d.getDate() + '日';
    if (diff === 0) text = '今天到期';
    else if (diff === 1) text = '明天到期';
    else if (diff === -1) text = '昨天逾期';
    return { text: text, diff: diff, overdue: diff < 0, soon: diff === 0 };
  }
  function dueBadgeHtml(due) {
    var info = dueInfo(due);
    if (!info || info.diff === null) return '';
    var cls = ' is-safe', label = '剩 ' + info.diff + ' 天';
    if (info.diff < 0) { cls = ' is-overdue'; label = '逾期 ' + Math.abs(info.diff) + ' 天'; }
    else if (info.diff === 0) { cls = ' is-today'; label = '今天'; }
    else if (info.diff <= 2) { cls = ' is-near'; }
    return '<span class="pd-todo__duebadge' + cls + '">' + label + '</span>';
  }
  function todoTags(t) {
    if (!t.tags) return [];
    return String(t.tags).split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  }
  /* 当前登录用户（演示中取项目所有者），用于判断待办是否属于「我」 */
  function currentMember() {
    if (!activeProject) return null;
    var list = activeProject.members || [];
    var currentId = activeProject.currentUserId;
    var current = currentId ? list.filter(function (m) { return m.id === currentId; })[0] : null;
    if (current) return current;
    if (activeProject.demoV2 && window.ProjectChange) return window.ProjectChange.identity();
    return list.filter(function (m) { return m.role === '所有者'; })[0] || list[0] || null;
  }
  function commentsOf(t) {
    if (!t.comments) t.comments = [];
    return t.comments;
  }
  function historyOf(t) {
    if (!t.history) t.history = [];
    return t.history;
  }
  function todoChangedBy() {
    var me = currentMember();
    return me ? me.name : '我';
  }
  var TODO_FIELD_LABELS = {
    title: '标题', status: '状态', priority: '优先级', assignee: '处理人',
    start: '开始日期', due: '截止日期', tags: '标签', desc: '描述'
  };
  function todoFieldText(key, val) {
    if (key === 'status') return statusLabel(val);
    if (key === 'assignee') { var m = memberById(val); return m ? m.name : '未指定'; }
    if (key === 'start' || key === 'due') return val || '未设置';
    return val ? String(val) : '空';
  }
  function recordTodoChange(t, changes) {
    if (!t || !changes || !changes.length) return;
    historyOf(t).unshift({ id: 'h' + (++seq), time: nowText(), author: todoChangedBy(), kind: 'update', changes: changes });
  }
  function nowText() {
    var d = new Date();
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function memberName(p, id) {
    var m = allMembers(p).filter(function (x) { return x.id === id; })[0];
    return m ? m.name : '';
  }
  function delta(d) {
    if (!d) return '';
    var cls = d.tone === 'up' ? 'is-up' : d.tone === 'down' ? 'is-down' : d.tone === 'warn' ? 'is-warn' : 'is-flat';
    var arrow = '';
    if (d.dir === 'up') {
      arrow = '<svg viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M6 10V2M2.6 5.4 6 2l3.4 3.4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"></path></svg>';
    } else if (d.dir === 'down') {
      arrow = '<svg viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M6 2v8M2.6 6.6 6 10l3.4-3.4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"></path></svg>';
    }
    return '<span class="pd-delta ' + cls + '">' + arrow + '较上周 ' + esc(d.delta) + '</span>';
  }

  /* ---------- B. 演示数据种子（仅本地） ---------- */
  function seedFocusProject(p) {
    p.detailReady = true;
    p.mapOwnerId = 'demo-yue';
    p.currentUserId = 'demo-lin';
    seq = 200;
    p.demoScenarioDate = dayOffset(0);
    var nextFriday = new Date();
    nextFriday.setDate(nextFriday.getDate() + ((5 - nextFriday.getDay() + 7) % 7 || 7));
    p.releaseDate = nextFriday.getFullYear() + '-' + pad2(nextFriday.getMonth() + 1) + '-' + pad2(nextFriday.getDate());
    p.desc = p.desc || '本周五发布新版官网首页，让访客更快理解产品价值。';
    p.currentUserId = 'demo-lin';
    p.bg = p.bg || '范围只包含首页内容与移动端适配；定价页和客户案例留到下一版。';
    p.brief = {
      id: 'brief-01', goal: '周五发布新版官网首页，让新访客更快理解产品价值',
      success: '10 秒内理解产品定位；移动端首屏完整展示',
      scope: '首页内容、桌面稿和移动端适配', excluded: '定价页、客户案例',
      ownerId: 'demo-yue', sourceId: 'source-kickoff', status: 'confirmed'
    };
    p.sources = [
      { id: 'source-kickoff', type: '启动讨论', title: '官网改版启动讨论', owner: '岳峰', status: '已确认', note: '确定目标、上线时间和验收人。' },
      { id: 'decision-scope', type: '范围决定', title: 'D-01 · 本次发布范围', owner: '岳峰', status: '已确认', note: '只发布首页与移动端适配；定价页、客户案例进入下一版。' },
      { id: 'source-copy', type: '讨论与产物', title: '首页内容讨论 · 文案 v2', owner: '林然', status: '引用资料', note: '页面设计 Agent 提供两个主标题候选及移动端长度检查。' },
      { id: 'source-checklist', type: '验收清单', title: '发布前检查清单', owner: '岳峰', status: '已确认', note: '首页主按钮指向 /experience；页面标题、分享图片需与最终设计版本一致；发布前完成 12 项检查。' }
    ];
    p.plan = { id: 'map-v1', version: 1, status: 'published', approvedBy: '岳峰', briefId: 'brief-01', sourceIds: ['source-kickoff', 'decision-scope'], nodes: ['scope', 'copy', 'design', 'mobile', 'page-review', 'copy-share', 'product-data', 'test', 'release'], edges: [
      { from: 'scope', to: 'copy', deliverable: '范围决定 D-01' },
      { from: 'copy', to: 'design', deliverable: '最终主标题 D-02 与行数约束' },
      { from: 'copy', to: 'mobile', deliverable: '最终文案校验输入' },
      { from: 'design', to: 'test', deliverable: '桌面端最终页面预览' },
      { from: 'mobile', to: 'test', deliverable: '390px 首屏校验结果' },
      { from: 'design', to: 'page-review', deliverable: '桌面页面生成物' },
      { from: 'mobile', to: 'page-review', deliverable: '移动端适配结果' },
      { from: 'page-review', to: 'copy-share', deliverable: '已验收的页面版本' },
      { from: 'copy-share', to: 'test', deliverable: '分享内容核对结论' },
      { from: 'scope', to: 'product-data', deliverable: '已确认的发布范围' },
      { from: 'design', to: 'product-data', deliverable: '桌面预览与试用反馈' },
      { from: 'mobile', to: 'product-data', deliverable: '移动端预览与试用反馈' },
      { from: 'product-data', to: 'test', deliverable: '反馈评审结论，无修改时直接接续' },
      { from: 'test', to: 'release', deliverable: '12 项发布检查报告' }
    ] };
    p.events = [
      { id: 'event-plan', type: 'plan-published', targetId: 'map-v1', actor: '岳峰', summary: '审阅目标、范围、节点和依赖后发布协作地图 v1' },
      { id: 'event-scope', type: 'decision-confirmed', targetId: 'demo-scope', actor: '岳峰', summary: '确认 D-01 发布范围' },
      { id: 'event-acceptance-change', type: 'major-change', targetId: 'source-checklist', actor: '岳峰', summary: '验收标准调整：390px 移动端首屏完整展示纳入周五发布前检查。' },
      { id: 'event-mobile', type: 'task-waiting', targetId: 'demo-mobile', actor: '页面设计 Agent', summary: '移动端适配等待首页最终主标题与文案约束确认' }
    ];
    p.deliverables = [{ id: 'deliverable-copy-options', nodeId: 'copy', sourceId: 'source-copy', title: '两个主标题候选与移动端行数检查', status: 'ready' }];
    p.stats = {
      todo: { v: 1, delta: '待确认', dir: 'up', tone: 'warn' },
      files: { v: 3, delta: '均为最新', dir: 'up', tone: 'up' },
      active: { v: 4, delta: '按计划', dir: 'up', tone: 'up' }
    };
    p.members = [
      { id: 'demo-lin', name: '林然', email: 'linran@corp.com', role: '成员', projectRole: '内容负责人', type: 'human' },
      { id: 'demo-yue', name: '岳峰', email: 'yuefeng@corp.com', role: '所有者', type: 'human' }
    ];
    p.agents = [
      { id: 'demo-design-agent', name: '页面设计 Agent', desc: '根据确认内容完成页面与移动端适配', type: 'agent' },
      { id:'demo-mobile-agent',name:'移动端适配 Agent',desc:'并行完成移动端适配和移动端反馈修改',type:'agent' },
      { id: 'demo-test-agent', name: '测试 Agent', desc: '执行发布前检查并回写结果', type: 'agent' }
    ];
    p.todos = [
      { id: 'demo-title', title: '确认首页主标题', status: 'doing', priority: '高', assignee: 'demo-lin', focus: true,
        dependsOn:['demo-scope'],
        decisionBinding: { projectField: 'selectedTitleOption', textField: 'selectedTitleText', values: { A: 'short', B: 'long' } },
        collaboration: { type: 'decision', options: [{key:'A',label:'让复杂工作，协作更简单',reason:'突出协作价值，短句适合移动端首屏。'},{key:'B',label:'每个团队，都有自己的智能协作者',reason:'突出人和 Agent 的共同协作，更直接传达产品定位。'}], alternatives: [{key:'A',label:'让想法落地，让协作接续',reason:'更强调从需求到交付的完整闭环。'},{key:'B',label:'人和 Agent，一起把项目做成',reason:'更具体地表达团队与智能成员共同执行。'}] },
        start: dayOffset(0), due: dayOffset(0), tags: '决策',
        desc: '请确定首页首发主标题。候选 A：「让复杂工作，协作更简单」；候选 B：「每个团队，都有自己的智能协作者」。首屏需要清晰体现协作价值，并保持移动端两行展示。',
        source: { title: '首页内容讨论', agent: '页面设计 Agent', time: '今天 10:20' } },
      { id: 'demo-metadata', title: '核对页面标题与描述', status: 'todo', priority: '中', assignee: 'demo-lin', blockedBy: 'demo-design',
        dependsOn:['demo-design','demo-mobile'],
        collaboration:{inputKinds:['html']},
        conversationIntro:'看看交付页面的标题和描述是否符合你的决定。有需要调整的地方，直接告诉我。',
        due: dayOffset(1), tags: '发布准备', desc: '核对设计 Agent 交付网页中的浏览器标题、页面主标题和搜索结果描述是否与已确认的定位一致。' },
      { id: 'demo-share', title: '核对首页分享图片', status: 'todo', priority: '低', assignee: 'demo-lin', blockedBy: 'demo-design',
        dependsOn:['demo-design'],
        collaboration:{reviewKind:'share-image',artifactSource:'demo-design'},
        due: dayOffset(1), tags: '发布准备', desc: '对照已确认主标题核对设计 Agent 交付的分享图片；与页面内容核对并行，页面修改后需核对新版图片。' },
      { id: 'demo-design', title: '完成桌面端最终视觉', status: 'todo', priority: '中', assignee: 'demo-design-agent',
        executionConversationId:'demo-design-handoff',
        dependsOn:['demo-title'],
        collaboration: { outputType: 'webpage' },
        due: dayOffset(1), tags: '设计', desc: '根据已确认的主标题和页面约束完成桌面端最终视觉，并交给林然核对页面内容与分享图片。' },
      { id: 'demo-mobile', title: '完成移动端适配', status: 'todo', priority: '中', assignee: 'demo-mobile-agent', blockedBy: 'demo-title',
        dependsOn:['demo-title'],
        collaboration:{outputType:'webpage',viewport:390},
        executionConversationId:'demo-mobile',
        start: dayOffset(0), due: dayOffset(1), tags: '设计', desc: '等待首页主标题与文案约束确认后，完成 390px 宽度下的首屏排版与校验。' },
      { id: 'demo-release-check', title: '执行发布前检查', status: 'todo', priority: '中', assignee: 'demo-test-agent',
        executionConversationId:'demo-release-check',
        dependsOn:['demo-design','demo-mobile','demo-metadata','demo-share','demo-data'],
        due: dayOffset(1), tags: '测试', desc: '等待最终文案后自动执行 12 项检查。' },
      { id: 'demo-scope', title: '确认本次发布范围', status: 'done', priority: '中', assignee: 'demo-yue',
        collaboration: { outputType: 'document' },
        due: dayOffset(-2), tags: '范围', desc: '本次只发布首页，定价页和案例页进入下一版。' },
      { id: 'demo-release', title: '确认上线发布', status: 'todo', priority: '中', assignee: 'demo-yue',
        projectAcceptance:true,
        dependsOn:['demo-release-check'],
        due: p.releaseDate, tags: '发布', desc: '设计交付与发布检查均完成后，由岳峰确认正式上线。' }
    ];
    p.todos.splice(p.todos.length-1,0,{id:'demo-feedback-input',nodeId:'feedback-input',title:'整理官网试用反馈',assignee:'demo-test-agent',status:'waiting',dependsOn:['demo-metadata'],collaboration:{outputType:'feedback-report'},desc:'页面内容核对通过后，测试 Agent 基于桌面与移动端预览模拟试用，归并反馈与证据，交给林然评审。'});
    p.todos.splice(p.todos.length-1,0,{id:'demo-data',title:'评审官网试用反馈',status:'todo',priority:'中',assignee:'demo-lin',dependsOn:['demo-scope','demo-feedback-input'],conversationIntro:'试用反馈已归并为四项，我会给出影响和建议，由你确定处理优先级。',due:dayOffset(1),tags:'反馈评审',desc:'确定试用反馈中本次必须验证、下一版跟进及不采纳的事项。AI 汇总证据，林然决定优先级，本次处理事项交给页面设计 Agent 修改，再由林然验收，最后进入测试，最终上线仍由岳峰批准。',collaboration:{type:'structured',inputKinds:['sheet'],rows:[
      {id:'F-01',name:'移动端预约入口',count:8,evidence:'12 位试用者中，8 位未在首屏找到预约入口；按钮位于第二屏。',suggestion:'current',reason:'影响核心转化，上线前验证入口可发现性。',decision:'',note:''},
      {id:'F-02',name:'产品能力说明',count:5,evidence:'5 位试用者分不清人类与 Agent 的职责；两类成员使用相同说明。',suggestion:'current',reason:'影响产品定位理解，上线前核验说明。',decision:'',note:''},
      {id:'F-03',name:'深色模式',count:3,evidence:'3 位试用者提出深色模式诉求；已确认范围仅包含浅色页面。',suggestion:'next',reason:'新增体验需求，不阻塞本次发布。',decision:'',note:''},
      {id:'F-04',name:'首屏自动播放视频',count:2,evidence:'2 位试用者建议自动播放视频；项目要求移动端首屏轻量、快速加载。',suggestion:'dismiss',reason:'与首屏性能目标冲突，暂不采纳。',decision:'',note:''}
    ]}});
    var actionOrigins = {
      'demo-feedback-input':['feedback-input','source-checklist','页面内容核对通过后整理模拟试用反馈','提供带页面版本、反馈人数与证据的反馈报告','demo-data'],
      'demo-feedback-desktop': ['feedback-desktop','source-checklist','反馈评审完成后修改桌面页面','按本次处理事项生成可预览的新版页面与修改记录','demo-feedback-review'],
      'demo-feedback-mobile': ['feedback-mobile','source-checklist','反馈评审完成后修改移动端页面','按本次处理事项生成可预览的移动端页面与修改记录','demo-feedback-review'],
      'demo-feedback-review': ['feedback-review','source-checklist','Agent 修改交付后由林然验收','核对本次处理事项与新版页面，确认通过或请求修订','demo-release-check'],
      'demo-title': ['copy', 'source-copy', '发布地图 v1 后，首页内容节点需要林然选择最终主标题', '最终文案体现已确认的产品定位，移动端首屏最多两行，并由林然确认', 'demo-design'],
      'demo-metadata': ['page-review', 'source-checklist', '桌面与移动端交付后，核对页面标题与描述', '核对交付页面中的标题和描述与 D-02 一致', 'demo-feedback-input'],
      'demo-share': ['copy-share', 'source-checklist', '桌面稿交付后并行核对分享内容', '确认分享图片与最终主标题、当前设计版本一致', 'demo-release-check'],
      'demo-design': ['design', 'source-copy', '主标题决定 D-02 交付后，Agent 完成桌面最终稿', '提交带版本的桌面页面预览', 'demo-metadata'],
      'demo-mobile': ['mobile', 'source-copy', '主标题决定 D-02 交付后，启动移动端适配', '提交符合 D-02 文案约束的 390px 首屏适配结果', 'demo-release-check'],
      'demo-release-check': ['test', 'source-checklist', '设计与人工核对全部通过后，执行发布检查', '12 项检查结果全部通过并生成报告', 'demo-release'],
      'demo-scope': ['scope', 'source-kickoff', '项目负责人确认本次范围', '形成范围决定 D-01', 'demo-title'],
      'demo-release': ['release', 'source-checklist', '检查报告通过后请求岳峰批准上线', '岳峰确认发布版本与时间', '']
      ,'demo-data': ['product-data','source-checklist','桌面与移动端交付后评审试用反馈','每项反馈有处理决定与理由，本次处理项交接给页面设计 Agent','demo-feedback-desktop']
    };
    p.todos.forEach(function (t) {
      var origin = actionOrigins[t.id];
      t.planVersionId = p.plan.id; t.nodeId = origin[0]; t.originId = origin[1];
      t.createdByRule = origin[2]; t.acceptanceCriteria = origin[3]; t.handoffTo = origin[4];
      t.nextActorId = t.assignee; t.nextAction = t.title;
    });
    p.todos.forEach(function (t) { commentsOf(t); historyOf(t); });
    p.plan.nodes.splice(p.plan.nodes.indexOf('product-data'),0,'feedback-input');
    var originalEdges=p.plan.edges;
    p.plan.edges=p.todos.flatMap(function(t){return (t.dependsOn||[]).map(function(id){var up=p.todos.find(function(x){return x.id===id;});var old=originalEdges.find(function(e){return e.from===up.nodeId&&e.to===t.nodeId;});return {from:up.nodeId,to:t.nodeId,deliverable:old&&old.deliverable||up.title+'的交付结果'};});});
    p.todos[0].comments = [
      { id: 'demo-comment-1', author: '页面设计 Agent', time: '今天 10:20', text: '两个版本都已检查，建议使用更短的版本，移动端可保持两行。', kind: 'comment' }
    ];
    p.convTasks = [
      { id: 'demo-copy', title: '生成首页主标题候选', status: 'done', agent: '页面设计 Agent', time: '5 分钟前', latest: '两个候选标题与移动端长度检查已交付，接下来由林然决定。', currentStep: '已交付候选文案', workItem: '首页内容', creator: '林然', outputs: 1 },
      { id: 'demo-mobile', title: '移动端适配', status: 'paused', agent: '移动端适配 Agent', time: '12 分钟前', latest: '等待 D-02 最终主标题与文案约束确认后开始适配。', currentStep: '等待最终文案', workItem: '移动端适配', creator: '岳峰', outputs: 0 },
      { id: 'demo-design-handoff', title: '完成桌面端最终稿', status: 'paused', agent: '页面设计 Agent', time: '28 分钟前', latest: '等待 D-02 最终主标题交付。', currentStep: '等待最终文案', workItem: '页面设计', creator: '林然', outputs: 0 },
      { id: 'demo-copy-review', title: '检查首页文案长度', status: 'done', unread: true, agent: '页面设计 Agent', time: '今天 10:20', latest: '两条候选在 390px 移动端均可保持两行；最终主标题待确认。', currentStep: '已形成检查结果', workItem: '首页内容', creator: '林然', outputs: 0, prompt: '请检查两条首页主标题候选在 390px 移动端的文案长度，并把检查结果交给「确认首页主标题」待办，方便我决定最终版本。' },
      { id: 'demo-release-check', title: '执行发布前检查', status: 'paused', agent: '测试 Agent', time: '今天 09:40', latest: '等待最终页面交付后继续执行 12 项检查。', currentStep: '等待页面设计交付', workItem: '发布检查', creator: '岳峰', outputs: 0 },
      { id: 'demo-scope-task', title: '确认本次发布范围', status: 'done', agent: '通用助手', time: '昨天 16:30', latest: '已确认本次只发布首页和移动端适配。', currentStep: '已完成', workItem: '发布范围', creator: '岳峰', outputs: 1 },
      { id: 'demo-summary', title: '整理项目启动摘要', status: 'done', agent: '报告撰写 Agent', time: '周一 11:10', latest: '已整理共同目标、范围和暂不包含项。', currentStep: '已完成', workItem: '项目启动', creator: '林然', outputs: 2 }
    ];
    var taskOrigins = {
      'demo-copy': ['copy', 'source-copy', 'demo-title'], 'demo-mobile': ['mobile', 'source-copy', ''],
      'demo-design-handoff': ['design', 'decision-title', 'demo-metadata'], 'demo-copy-review': ['copy', 'source-copy', 'demo-title'],
      'demo-release-check': ['test', 'source-checklist', 'demo-release'], 'demo-scope-task': ['scope', 'source-kickoff', 'demo-scope'],
      'demo-summary': ['scope', 'source-kickoff', '']
    };
    p.convTasks.forEach(function (task) { var origin = taskOrigins[task.id]; task.nodeId = origin[0]; task.originId = origin[1]; task.handoffActionId = origin[2]; task.planVersionId = p.plan.id; });
    p.scheduled = [];
    p.assets = [
      { id: 'demo-copy-file', name: '首页文案 v2.docx', size: '82 KB', time: '今天 10:20', type: 'gen', fileCategory:'process' },
      { id: 'demo-preview-file', name: '首页设计预览.png', size: '1.2 MB', time: '今天 09:45', type: 'gen', fileCategory:'reference' },
      { id: 'demo-check-file', name: '发布检查清单.md', size: '16 KB', time: '昨天 18:10', type: 'upload', fileCategory:'reference' }
    ];
    if (window.FileVersions) p.assets.forEach(function (f) { window.FileVersions.ensure(f); });
    p.connectors = [{ id: 'demo-docs', name: '企业网盘', auth: 'shared', on: true }];
    p.skills = [{ id: 'demo-meeting', name: '会议纪要', on: true }];
    p.invitePool = [];
    p.agentPool = [
      { id: 'promo-agent', name: '素材制作 Agent', desc: '批量导出宣传图并核对 UI 一致性', type: 'agent' },
      { id: 'meeting-agent', name: '会议纪要 Agent', desc: '整理会议结论、行动项与协作上下文', type: 'agent' }
    ];
    p.invitedRole = '成员';
    p.aiIntro = {
      progress: '发布范围已经确认，页面制作正在进行；当前只需确认首页主标题。',
      conclusion: ['本次只发布首页；定价页和客户案例进入下一版。']
    };
    return p;
  }

  function seed(p) {
    if (p.detailReady) { if(p.newExperience&&window.ProjectCreation)window.ProjectCreation.syncAccount(p);return p.demoV2 && window.ProjectChange ? window.ProjectChange.seed(p) : p; }
    if (p.demoV2) { seedFocusProject(p); return window.ProjectChange ? window.ProjectChange.seed(p) : p; }
    if (p.newExperience) {
      p.detailReady = true;
      p.desc = '先明确共同目标，再逐步组织人与 Agent 的协作。';
      p.projectGoal = p.projectGoal || '';
      p.projectNarrative = p.projectNarrative || '';
      p.intakeFiles = p.intakeFiles || [];
      p.mapOwnerId = 'new-owner';
      p.currentUserId = 'new-owner';
      p.projectBrief = p.projectBrief || { scope: '', success: '', due: '' };
      p.generatedPlan = p.generatedPlan || null;
      p.workPackages = p.workPackages || [];
      p.members = p.members || [{ id: 'new-owner', name: '我', role: '所有者', type: 'human' }];
      p.agents = p.agents || [];
      p.todos = p.todos || [];
      p.convTasks = p.convTasks || [];
      p.scheduled = p.scheduled || [];
      p.assets = p.assets || [];
      p.connectors = p.connectors || [];
      p.skills = p.skills || [];
      p.invitePool = p.invitePool || [];
      p.agentPool = p.agentPool || [];
      ensureNewProjectAgents(p);
      if(window.ProjectCreation){window.ProjectCreation.init(p);window.ProjectCreation.catalog.filter(function(r){return r.id!=='new-owner';}).forEach(function(r){if(!p.agentPool.some(function(a){return a.id===r.id;}))p.agentPool.push({id:r.id,name:r.name,type:r.type,desc:r.role});});window.ProjectCreation.restore(p);}
      return p;
    }
    p.detailReady = true;
    seq = (p.id && p.id.length) || 0;

    p.desc = p.desc || '面向销售团队的智能协作空间：集中管理 Agent 对话任务、定时任务与团队共享资产。';
    p.bg = p.bg || '本项目的目标是跟进华东区重点客户的续约与增购。请统一使用「客户成功」语气，输出中文，数据保留一位小数，涉及金额一律以人民币计。';
    p.stats = {
      todo: { v: 8, delta: '+3', dir: 'up', tone: 'warn' },
      files: { v: 26, delta: '+6', dir: 'up', tone: 'up' },
      active: { v: 12, delta: '+2', dir: 'up', tone: 'up' }
    };

    p.members = [
      { id: 'm' + (++seq), name: '李然', email: 'liran@corp.com', role: '所有者', type: 'human' },
      { id: 'm' + (++seq), name: '王敏', email: 'wangmin@corp.com', role: '管理员', type: 'human' },
      { id: 'm' + (++seq), name: '陈涛', email: 'chentao@corp.com', role: '成员', type: 'human' },
      { id: 'm' + (++seq), name: '赵蕾', email: 'zhaolei@corp.com', role: '只读', type: 'human' }
    ];

    p.todos = [
      { id: 't' + (++seq), title: '整理 Q3 客户拜访记录', status: 'todo', priority: '中', assignee: p.members[1].id,
        start: dayOffset(0), due: dayOffset(3), tags: '记录,客户',
        desc: '汇总 Q3 重点客户的拜访纪要，输出可按客户检索的拜访档案。',
        source: { title: '梳理销售话术知识库', agent: '知识管理专家', time: '昨天 18:40' } },
      { id: 't' + (++seq), title: '准备渠道伙伴培训材料', status: 'todo', priority: '高', assignee: p.members[2].id,
        start: dayOffset(-2), due: dayOffset(-1), tags: '培训',
        desc: '面向渠道伙伴输出培训课件与考核题，并在培训前完成内部评审。' },
      { id: 't' + (++seq), title: '核对续约报价单', status: 'todo', priority: '低', assignee: null,
        due: dayOffset(7), tags: '报价' },
      { id: 't' + (++seq), title: '跟进华东区续约名单', status: 'doing', priority: '高', assignee: p.members[0].id,
        start: dayOffset(-3), due: dayOffset(1), tags: '续约,高风险',
        desc: '逐一跟进高风险客户的续约意愿，记录关键进展与下一步动作。',
        source: { title: '亚太区续约风险分析', agent: '数据分析专家', time: '今天 10:24' } },
      { id: 't' + (++seq), title: '输出竞品价格对比', status: 'doing', priority: '中', assignee: p.members[2].id,
        start: dayOffset(-1), due: dayOffset(0), tags: '竞品' },
      { id: 't' + (++seq), title: '完成 8 月销售月报', status: 'done', priority: '中', assignee: p.members[1].id,
        due: dayOffset(-5), tags: '月报' },
      { id: 't' + (++seq), title: '同步 CRM 字段清洗结果', status: 'done', priority: '低', assignee: p.members[3].id,
        due: dayOffset(-2), tags: '数据' },
      { id: 't' + (++seq), title: '暂缓线下沙龙排期', status: 'cancelled', priority: '低', assignee: null,
        tags: '线下' }
    ];

    /* 为待办补齐评论，并演示「其他负责人待办」的评论 / 提醒场景 */
    p.todos.forEach(function (t) { commentsOf(t); });
    if (p.todos[0]) {
      p.todos[0].comments = [
        { id: 'cm' + (++seq), author: '李然', time: '今天 09:40', text: '拜访记录请按客户维度整理，附上关键联系人与下一步动作。', kind: 'comment' },
        { id: 'cm' + (++seq), author: '王敏', time: '今天 10:05', text: '收到，先整理华东区 TOP10，明天中午前给你初稿。', kind: 'comment' },
        { id: 'cm' + (++seq), author: '李然', time: '今天 10:12', text: '好，注意标注续约风险等级。', kind: 'comment' }
      ];
    }
    if (p.todos[3]) {
      p.todos[3].comments = [
        { id: 'cm' + (++seq), author: '陈涛', time: '今天 10:30', text: '高风险客户建议优先电话沟通，记录真实续约意愿。', kind: 'comment' }
      ];
    }
    /* 为待办补齐修改记录（最近变更在前，本地演示） */
    p.todos.forEach(function (t) { historyOf(t); });
    if (p.todos[1]) {
      p.todos[1].history = [
        { id: 'h' + (++seq), time: '昨天 15:10', author: '李然', kind: 'update', changes: [
          { key: '截止日期', from: '未设置', to: dayOffset(-1) },
          { key: '处理人', from: '未指定', to: '陈涛' }
        ] },
        { id: 'h' + (++seq), time: '昨天 09:30', author: '李然', kind: 'create', changes: [] }
      ];
    }
    if (p.todos[3]) {
      p.todos[3].history = [
        { id: 'h' + (++seq), time: '今天 10:40', author: '李然', kind: 'update', changes: [
          { key: '优先级', from: '中', to: '高' },
          { key: '截止日期', from: dayOffset(3), to: dayOffset(1) }
        ] },
        { id: 'h' + (++seq), time: '今天 10:24', author: '数据分析专家', kind: 'create', changes: [] }
      ];
    }
    /* 项目首次打开时推送一条「待办逾期」通知（本地演示，按 id 去重） */
    if (window.leBuddyNotify && p.todos[1]) {
      var dueTodo = p.todos[1];
      window.leBuddyNotify({
        id: 'todo-due-' + p.id, type: 'todo', title: '待办已逾期',
        text: '「' + dueTodo.title + '」已逾期，等待 ' + (memberName(p, dueTodo.assignee) || '未指定处理人') + ' 处理。',
        time: '刚刚', unread: true, projectId: p.id, todoId: dueTodo.id
      });
    }

    p.convTasks = [
      { id: 'c' + (++seq), title: '亚太区续约风险分析', status: 'done', agent: '数据分析专家', time: '今天 10:24' },
      { id: 'c' + (++seq), title: '生成客户成功案例初稿', status: 'doing', agent: '文案写作助手', time: '今天 09:12' },
      { id: 'c' + (++seq), title: '梳理销售话术知识库', status: 'done', agent: '知识管理专家', time: '昨天 18:40' },
      { id: 'c' + (++seq), title: '生成 8 月销售月报与数据看板', status: 'done', agent: '数据分析专家', time: '今天 11:05' }
    ];
    p.scheduled = [
      { id: 's' + (++seq), title: '每周一销售数据简报', cron: '每周一 09:00', on: true },
      { id: 's' + (++seq), title: '每日客户流失预警扫描', cron: '每天 08:30', on: true },
      { id: 's' + (++seq), title: '每月续约名单提醒', cron: '每月 1 日 10:00', on: false }
    ];
    if (!p.tasks || !p.tasks.length) {
      p.tasks = [
        { id: 'lt' + (++seq), name: '亚太区续约风险分析', meta: '已完成' },
        { id: 'lt' + (++seq), name: '生成客户成功案例初稿', meta: '进行中' },
        { id: 'lt' + (++seq), name: '生成 8 月销售月报与数据看板', meta: '已完成' }
      ];
    }

    p.assets = [
      { id: 'f' + (++seq), name: '亚太区续约风险分析.pdf', size: '1.8 MB', time: '今天 10:24', type: 'gen' },
      { id: 'f' + (++seq), name: '客户成功案例初稿.docx', size: '640 KB', time: '今天 09:15', type: 'gen' },
      { id: 'f' + (++seq), name: '8月销售月报.xlsx', size: '2.1 MB', time: '昨天 17:30', type: 'gen' },
      { id: 'f' + (++seq), name: '渠道伙伴名单.xlsx', size: '512 KB', time: '周一 14:02', type: 'upload' },
      { id: 'f' + (++seq), name: '竞品价格调研.pdf', size: '3.4 MB', time: '上周五 11:20', type: 'upload' }
    ];
    /* 为资产补齐版本历史，并演示若干历史版本（最新在前） */
    if (window.FileVersions) {
      var FV = window.FileVersions;
      p.assets.forEach(function (f) { FV.ensure(f); });
      var apPdf = p.assets[0], apXlsx = p.assets[2];
      if (apPdf) {
        FV.addVersion(apPdf, { size: '1.6 MB', time: '今天 11:08', note: '补充高风险名单' });
        FV.addVersion(apPdf, { size: '1.8 MB', time: '今天 11:32', note: '按最新数据更新' });
      }
      if (apXlsx) {
        FV.addVersion(apXlsx, { size: '2.0 MB', time: '今天 08:40', note: '补充渠道拆分' });
      }
    }

    p.connectors = [
      { id: 'cn' + (++seq), name: '飞书', auth: 'personal', on: true },
      { id: 'cn' + (++seq), name: '钉钉', auth: 'personal', on: true },
      { id: 'cn' + (++seq), name: 'Salesforce CRM', auth: 'shared', on: true },
      { id: 'cn' + (++seq), name: '企业网盘', auth: 'shared', on: true },
      { id: 'cn' + (++seq), name: 'Jira', auth: 'shared', on: false }
    ];
    /* Agent 成员：与人类成员并列的一类项目成员，可被分配待办 */
    p.agents = [
      { id: 'a' + (++seq), name: '数据分析专家', desc: '拆解指标、生成图表与结论', type: 'agent' },
      { id: 'a' + (++seq), name: '文案写作助手', desc: '生成营销与商务文案', type: 'agent' },
      { id: 'a' + (++seq), name: '知识管理专家', desc: '沉淀与检索团队知识', type: 'agent' },
      { id: 'a' + (++seq), name: '客户洞察助手', desc: '汇总客户画像与跟进建议', type: 'agent' }
    ];
    p.skills = [
      { id: 'k' + (++seq), name: '会议纪要', on: true },
      { id: 'k' + (++seq), name: '数据看板', on: true },
      { id: 'k' + (++seq), name: '邮件撰写', on: false },
      { id: 'k' + (++seq), name: '周报生成', on: false },
      { id: 'k' + (++seq), name: '竞品监控', on: false }
    ];
    p.invitePool = [
      { id: 'o' + (++seq), name: '周航', dept: '销售运营部', email: 'zhouhang@corp.com' },
      { id: 'o' + (++seq), name: '孙悦', dept: '市场部', email: 'sunyue@corp.com' },
      { id: 'o' + (++seq), name: '何斌', dept: '技术支持部', email: 'hebin@corp.com' },
      { id: 'o' + (++seq), name: '林珊', dept: '财务部', email: 'linshan@corp.com' }
    ];
    /* 可邀请加入项目的 Agent（智能体广场中尚未加入本项目的智能体） */
    p.agentPool = [
      { id: 'ap' + (++seq), name: '合同审查专家', desc: '审阅合同条款、标记风险与缺失项', type: 'agent' },
      { id: 'ap' + (++seq), name: '竞品分析专家', desc: '跟踪竞品动态、输出差异对比', type: 'agent' },
      { id: 'ap' + (++seq), name: '会议纪要专家', desc: '提炼会议要点并自动生成待办', type: 'agent' }
    ];
    p.invitedRole = '成员';
    return p;
  }

  function ensureNewProjectAgents(p) {
    var catalog = [
      { id: 'new-copy-agent', name: '内容策划 Agent', desc: '整理内容结构与文案建议', type: 'agent' },
      { id: 'new-design-agent', name: '页面设计 Agent', desc: '制作页面设计与移动端适配', type: 'agent' },
      { id: 'new-test-agent', name: '测试 Agent', desc: '执行交付前检查', type: 'agent' },
      { id: 'new-research-agent', name: '资料研究 Agent', desc: '整理项目输入与方案依据', type: 'agent' }
    ];
    var existing = (p.agents || []).concat(p.agentPool || []);
    catalog.forEach(function (agent) { if (!existing.some(function (item) { return item.id === agent.id; })) p.agentPool.push(agent); });
  }
  function canEditProjectMap(p) { return !!(p && p.newExperience && p.mapOwnerId === p.currentUserId); }
  function canRenameProject(p) { return !!(p && p.mapOwnerId && p.currentUserId && p.mapOwnerId === p.currentUserId); }

  function demoTodo(p, id) { return (p.todos || []).filter(function (t) { return t.id === id; })[0]; }
  function demoReady(p, t) {
    if (!t || t.coveredByReview || t.status === 'done' || t.status === 'cancelled') return false;
    if(t.delivery&&window.ProjectExecution)return window.ProjectExecution.ready(p,t)&&['ready','revision','review'].indexOf(t.delivery.state)>=0;
    if (!p.plan || p.plan.status !== 'published' || t.planVersionId !== p.plan.id) return false;
    if (t.dependsOn && !t.dependsOn.every(function(id){var dependency=demoTodo(p,id);return dependency&&dependency.status==='done';})) return false;
    if (!t.blockedBy) return true;
    var upstream = demoTodo(p, t.blockedBy);
    return !!upstream && upstream.status === 'done';
  }
  function demoActions(p) {
    if (!p || !p.demoV2) return [];
    return (p.todos || []).filter(function (t) { return !t.coveredByReview && t.nextActorId === p.currentUserId && demoReady(p, t); });
  }
  function startContentDesign(p) {
    if (!p || !p.demoDecision) return;
    ['demo-design', 'demo-mobile'].forEach(function (id) {
      var todo = demoTodo(p, id);
      if (todo && todo.status !== 'done' && todo.status !== 'cancelled') todo.status = 'doing';
    });
    (p.convTasks || []).concat(p.tasks || []).forEach(function (task) {
      if (task.id !== 'demo-mobile' && task.id !== 'demo-design-handoff' || task.status === 'done') return;
      task.status = 'doing';
      task.meta = 'Agent 进行中';
      task.latest = task.id === 'demo-mobile' ? '已收到 D-02，正在完成 390px 首屏适配与校验。' : '已收到 D-02，正在完成桌面端最终稿。';
      task.currentStep = task.id === 'demo-mobile' ? '根据最终文案完成移动端适配' : '根据最终文案完成桌面稿';
    });
  }
  function demoTestReady(p) {
    var check=demoTodo(p,'demo-release-check');
    if(p.execution&&check&&window.ProjectExecution)return window.ProjectExecution.ready(p,check);
    var required=check&&check.dependsOn?check.dependsOn.slice():[];
    if(p.changeRequest&&p.changeRequest.status==='approved')required.push('launch-graphics-export');
    return required.every(function (id) {
      var todo = demoTodo(p, id); return todo && todo.status === 'done';
    });
  }
  function demoEvent(p, type, targetId, actor, summary) {
    p.events.push({ id: 'event-' + (++seq), type: type, targetId: targetId, actor: actor, summary: summary, time: nowText() });
  }
  function demoSource(p, id) { return (p.sources || []).filter(function (s) { return s.id === id; })[0]; }
  function homeListLabel(key) { return { needs: '需要我', agents: '正在推进', waiting: '等待与风险', results: '结果与交付', todos: '待处理事项', recent: '最近任务' }[key] || '我的工作'; }
  function todoFocusCrumb(p, closeAction) {
    return '<nav class="todo-focus__crumb" aria-label="当前位置">'+
      (p._homeListReturnKey?'<button type="button" data-home-list-project-back>‹ 返回'+homeListLabel(p._homeListReturnKey)+'</button>':'<button type="button" '+closeAction+'>‹ 返回协作地图</button>')+
      '<span>/</span><button type="button" data-todo-project-open aria-label="打开项目 '+esc(p.name)+'">'+esc(p.name)+'</button></nav>';
  }

  /* ---------- C. 各区块渲染 ---------- */
  function headerHtml(p) {
    var mapVersion = p.demoV2 && p.plan ? '协作地图 v' + p.plan.version + ' 已发布' : p.generatedPlan && p.generatedPlan.status === 'published' ? '协作地图 v' + (p.generatedPlan.version || 1) + ' 已发布' : '项目准备中';
    var owner = p.demoV2 ? '岳峰' : '我';
    var detailSummary = p.demoV2 ? [
      '<div><dt>项目负责人</dt><dd>' + owner + '</dd></div>',
      '<div><dt>协作地图</dt><dd>' + esc(mapVersion) + '</dd></div>',
      '<div><dt>计划上线</dt><dd>' + esc(p.releaseDate || '待确认') + '</dd></div>',
      '<div><dt>共同目标</dt><dd>' + esc(p.brief && p.brief.goal || '待补充') + '</dd></div>',
      '<div><dt>成功标准</dt><dd>' + esc(p.brief && p.brief.success || '待补充') + '</dd></div>'
    ].join('') : [
      '<div><dt>项目负责人</dt><dd>' + owner + '</dd></div>',
      '<div><dt>协作地图</dt><dd>' + esc(mapVersion) + '</dd></div>',
      '<div><dt>项目说明</dt><dd>' + esc(p.desc || p.projectGoal || '暂未补充项目说明') + '</dd></div>'
    ].join('');
    return '<header class="pd__header' + (p.taskIndexOpen ? ' pd__header--task-index' : '') + '" data-od-id="pd-header">' +
      (p._homeListReturnKey ? '<button class="pd__origin-back" type="button" data-home-list-project-back>‹ 返回' + homeListLabel(p._homeListReturnKey) + '</button>' : '') +
      '<div class="pd__title-row">' +
        '<span class="pd__folder">' + icon('files-folder-36.svg', 22) + '</span>' +
        '<h2 id="pdTitle" data-od-id="pd-title"' + (canRenameProject(p) ? ' title="双击重命名"' : '') + '>' + esc(p.name) + '</h2>' +
        (canRenameProject(p) ? '<button class="pd__icon-action" type="button" id="pdRename" data-od-id="pd-rename" aria-label="重命名项目" title="重命名项目">' + icon('basic-edit-16.svg', 16) + '</button>' : '') +
        (p.newExperience ? '' : '<span class="pd__badge" title="本地演示数据，未接入后端">演示数据</span>') +
        '<span class="pd__title-spacer"></span>' +
        (!p.taskIndexOpen ? '<button class="pd__icon-action" type="button" data-basic-project-panel="activity" aria-label="查看项目动态" title="查看项目动态">' + icon('basic-time-16.svg', 16) + '</button><button class="pd__icon-action" type="button" data-basic-project-panel="assets" aria-label="查看项目资产" title="查看项目资产">' + icon('navigation-nav-file-space-20-default.svg', 16) + '</button>' : '') +
        '<details class="pd-project-details"><summary aria-label="查看项目详情" title="查看项目详情">' + icon('basic-expert-info-16.svg', 16) + '</summary><div class="pd-project-details__panel" role="group" aria-label="项目详情"><header><b>' + esc(p.name) + '</b><small>' + esc(mapVersion) + '</small></header><dl>' + detailSummary + '</dl>' + (p.demoV2 && p.releaseAcceptance ? '<p><b>最新变更</b><span>' + esc(p.releaseAcceptance) + '</span></p>' : '') + '</div></details>' +
      '</div>' +
    '</header>';
  }

  function consensusHtml(p) {
    if (!p || !p.demoV2) return '';
    return '<section class="project-consensus' + (p.consensusExpanded ? ' is-expanded' : '') + '" data-od-id="project-consensus">' +
      '<header><div><span>PROJECT ALIGNMENT</span><h3>项目共识</h3></div>' +
        '<button type="button" data-consensus-toggle aria-expanded="' + (p.consensusExpanded ? 'true' : 'false') + '">' +
          (p.consensusExpanded ? '收起背景' : '查看背景') + ' <i>⌄</i></button></header>' +
      '<div class="consensus-grid">' +
        '<article class="consensus-goal"><small>共同目标</small><b>周五发布新版官网首页</b><p>让第一次访问的人更快理解乐搭的核心价值。</p></article>' +
        '<article><small>成功标准</small><ul><li>10 秒内理解产品定位</li><li>移动端首屏完整展示</li></ul></article>' +
        '<article><small>范围边界</small><p><em>本次</em> 首页内容、移动端适配</p><p><em>暂不</em> 定价页、客户案例</p></article>' +
        '<article><small>关键责任</small><p><b>岳峰</b> 确认范围</p><p><b>林然</b> 确认内容</p><p><b>Agent</b> 设计与检查</p></article>' +
      '</div>' +
      '<div class="consensus-background"><small>项目背景</small><p>现有首页信息较多，新访客难以快速理解产品。团队决定先聚焦首页表达，验证清晰度后再扩展其他页面。</p><span>来源：官网改版启动讨论 · 岳峰确认</span></div>' +
    '</section>';
  }

  /* ---------- C0. AI 项目引导（首次访问该项目时默认展开，之后默认折叠，可手动切换） ---------- */
  function guideTodoRank(t) {
    var d = dueInfo(t.due);
    var s = 0;
    if (t.status === 'doing') s += 2;
    if (t.priority === '高') s += 3; else if (t.priority === '中') s += 1;
    if (d && d.overdue) s += 4;
    return s;
  }
  function guideHtml(p) {
    if (!p) return '';
    var collapsed = !!p.guideCollapsed;
    var gi = p.aiIntro || {};
    var todos = p.todos || [];
    var doing = todos.filter(function (t) { return t.status === 'doing'; });
    var overdue = todos.filter(function (t) { var d = dueInfo(t.due); return d && d.overdue && t.status !== 'done' && t.status !== 'cancelled'; });
    var done = todos.filter(function (t) { return t.status === 'done'; });
    var progress = gi.progress || ('当前共 ' + todos.length + ' 项待办，' + doing.length + ' 项进行中' +
      (overdue.length ? '、' + overdue.length + ' 项已逾期' : '') + '，已完成 ' + done.length + ' 项。');

    var members = allMembers(p).slice(0, 6);
    var people = members.map(function (m, i) {
      return '<span class="pd-guide__person">' + memberAvatar(m, i) +
        '<b>' + esc(m.name) + '</b><i>' + esc(memberRoleLabel(m)) + '</i></span>';
    }).join('');

    var imp = todos.filter(function (t) { return t.status !== 'done' && t.status !== 'cancelled'; })
      .sort(function (a, b) { return guideTodoRank(b) - guideTodoRank(a); }).slice(0, 3);
    var impHtml = imp.length ? imp.map(function (t) {
      var meta = STATUS_META[t.status] || STATUS_META.todo;
      var m = memberById(t.assignee);
      var d = dueInfo(t.due);
      return '<li class="pd-guide__todo">' +
        '<span class="pd-tag pd-tag--' + meta.cls + '">' + esc(meta.label) + '</span>' +
        '<b>' + esc(t.title) + '</b>' +
        '<span class="pd-guide__todo-meta">' + (m ? esc(m.name) : '未指定处理人') +
          (d ? ' · ' + esc(d.text) : '') + '</span></li>';
    }).join('') : '<li class="pd-guide__todo pd-guide__todo--empty">暂无进行中的待办</li>';

    var conclusions = gi.conclusion || [];
    if (!conclusions.length) {
      var meet = (p.assets || []).filter(function (f) {
        return f.type === 'meeting' && f.meeting && f.meeting.summary && (f.meeting.summary.conclusion || []).length;
      })[0];
      if (meet) conclusions = meet.meeting.summary.conclusion;
    }
    if (!conclusions.length && imp[0]) {
      conclusions = ['优先推进「' + imp[0].title + '」，建议尽快明确负责人与截止时间。'];
    }
    var conclHtml = conclusions.length
      ? '<ul class="pd-guide__concl">' + conclusions.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>'
      : '<p class="pd-guide__none">暂无关键结论</p>';

    return '<section class="pd-guide' + (collapsed ? ' is-collapsed' : '') + '" data-od-id="pd-guide">' +
      '<button class="pd-guide__head" type="button" data-guide-toggle aria-expanded="' + (collapsed ? 'false' : 'true') + '" aria-label="' + (collapsed ? '展开项目引导' : '折叠项目引导') +'" title="' + (collapsed ? '展开' : '折叠') + '">' +
        '<span class="pd-guide__avatar" aria-hidden="true">AI</span>' +
        '<span class="pd-guide__heading"><b>LeBuddy 项目引导</b>' +
          '<span>已为你快速了解「' + esc(p.name) + '」，以下是关键信息</span></span>' +
        '<span class="pd-guide__toggle" aria-hidden="true">' +
          icon('basic-caret-down-16.svg', 14) + '</span>' +
      '</button>' +
      '<div class="pd-guide__grid">' +
        '<article class="pd-guide__cell pd-guide__cell--wide">' +
          '<h4>' + icon('basic-hint-16.svg', 14) + '项目背景</h4>' +
          '<p>' + esc(p.bg || p.desc || '暂无背景说明') + '</p></article>' +
        '<article class="pd-guide__cell">' +
          '<h4>' + icon('basic-analysis-16.svg', 14) + '当前进展</h4>' +
          '<p>' + esc(progress) + '</p></article>' +
        '<article class="pd-guide__cell">' +
          '<h4>' + icon('basic-user-count-16.svg', 14) + '参与人员</h4>' +
          '<div class="pd-guide__people">' + (people || '<span class="pd-guide__none">暂无成员</span>') + '</div></article>' +
        '<article class="pd-guide__cell pd-guide__cell--wide">' +
          '<h4>' + icon('basic-file-management-16.svg', 14) + '重要待办</h4>' +
          '<ul class="pd-guide__todos">' + impHtml + '</ul></article>' +
        '<article class="pd-guide__cell pd-guide__cell--wide">' +
          '<h4>' + icon('basic-expert-info-16.svg', 14) + '关键结论</h4>' + conclHtml + '</article>' +
      '</div>' +
      '<p class="pd-guide__foot">由 LeBuddy 根据项目数据自动生成 · 本地演示，未接入后端</p>' +
    '</section>';
  }

  function statsHtml(p) {
    var items = [
      { label: '待办数量', unit: '项', d: p.stats.todo },
      { label: '项目文件', unit: '个', d: p.stats.files },
      { label: '活跃天数', unit: '天', d: p.stats.active }
    ];
    return '<section class="pd-stats" data-od-id="pd-stats">' + items.map(function (it, i) {
      return '<article class="pd-stat" data-od-id="pd-stat-' + i + '">' +
        '<div class="pd-stat__label">' + esc(it.label) + '</div>' +
        '<div class="pd-stat__value">' + esc(it.d.v) + '<i>' + esc(it.unit) + '</i></div>' +
        delta(it.d) +
      '</article>';
    }).join('') + '</section>';
  }

  function tabsHtml() {
    return '<nav class="pd-tabs" id="pdTabs" role="tablist" data-od-id="pd-tabs">' + TABS.map(function (t) {
      var on = t.id === activeTab;
      return '<button class="pd-tab' + (on ? ' is-active' : '') + '" type="button" role="tab" data-tab="' + t.id + '"' +
        ' aria-selected="' + on + '" data-od-id="pd-tab-' + t.id + '">' + icon(t.icon, 16) + '<span>' + esc(t.name) + '</span></button>';
    }).join('') + '</nav>';
  }

  function todoCard(t) {
    var m = memberById(t.assignee);
    var priCls = t.priority === '高' ? 'danger' : t.priority === '中' ? 'warning' : 'muted';
    var meta = STATUS_META[t.status] || STATUS_META.todo;
    var due = dueInfo(t.due);
    var tags = todoTags(t).slice(0, 2);
    var dueHtml = due
      ? '<span class="kcard__due' + (due.overdue ? ' is-overdue' : due.soon ? ' is-soon' : '') + '" title="截止日期 ' + esc(t.due) + '">' +
          icon('basic-time-16.svg', 12) + '<span>' + esc(due.text) + '</span></span>'
      : '';
    var transfer = t.source
      ? '<span class="kcard__transfer" title="由任务流转生成：' + esc(t.source.title || '') + '">' +
          icon('basic-switch-item-16.svg', 12) + '流转</span>'
      : '';
    return '<article class="kcard kcard--clickable" role="button" tabindex="0" data-todo-open="' + t.id + '" data-od-id="pd-todo-' + t.id + '">' +
      '<div class="kcard__top">' +
        '<span class="pd-tag pd-tag--' + meta.cls + ' kcard__status">' + esc(meta.label) + '</span>' +
        transfer +
      '</div>' +
      '<div class="kcard__title">' + esc(t.title) + '</div>' +
      (dueHtml || tags.length
        ? '<div class="kcard__meta">' + dueHtml +
            (tags.length ? '<span class="kcard__tags" title="' + esc(t.tags) + '">' + esc(tags.map(function (x) { return '#' + x; }).join(' ')) + '</span>' : '') +
          '</div>'
        : '') +
      '<div class="kcard__foot">' +
        '<span class="pd-tag pd-tag--' + priCls + '">' + esc(t.priority) + '</span>' +
        '<button class="kcard__assign" type="button" data-assign="' + t.id + '" title="分配给成员或 Agent" data-od-id="pd-assign-' + t.id + '">' +
          (m ? memberAvatar(m) : '<span class="pd-avatar pd-avatar--empty">' + icon('basic-user-center-16.svg', 14) + '</span>') +
        '</button>' +
      '</div>' +
    '</article>';
  }

  function todosHtml(p) {
    var cols = TODO_COLS.map(function (c) {
      var items = p.todos.filter(function (t) { return t.status === c.id; });
      return '<div class="kanban__col" data-od-id="kanban-' + c.id + '">' +
        '<div class="kanban__head">' +
          '<span class="kanban__dot" style="background:' + c.dot + '"></span>' +
          '<span class="kanban__name">' + esc(c.name) + '</span>' +
          '<span class="kanban__count">' + items.length + '</span>' +
          '<button class="icon-btn kanban__add" type="button" data-add-todo="' + c.id + '" aria-label="添加待办" title="添加待办" data-od-id="kanban-add-' + c.id + '">' + icon('basic-plus-16.svg', 14) + '</button>' +
        '</div>' +
        '<div class="kanban__body">' + items.map(todoCard).join('') + '</div>' +
      '</div>';
    }).join('');
    return '<section class="pd-block" data-od-id="pd-todos">' +
      '<div class="pd-block__head"><h3>项目待办</h3><p>看板形式，用于给项目成员分配任务；点击卡片查看详情</p></div>' +
      '<div class="kanban">' + cols + '</div>' +
    '</section>';
  }

  function tasksHtml(p) {
    var conv = (p.convTasks || []).map(function (t) {
      var done = t.status === 'done';
      return '<article class="rowcard rowcard--clickable" data-conv-task="' + t.id + '" data-od-id="pd-conv-' + t.id + '">' +
        '<span class="rowcard__icon">' + icon('navigation-nav-chat-20-default.svg', 18) + '</span>' +
        '<div class="rowcard__main">' +
          '<div class="rowcard__title">' + esc(t.title) + '</div>' +
          '<div class="rowcard__sub"><span class="pd-tag pd-tag--' + (done ? 'ok' : 'info') + '">' + (done ? '已完成' : '进行中') + '</span>' + esc(t.agent) + ' · ' + esc(t.time) + '</div>' +
        '</div>' +
        '<button class="btn btn--ghost btn--sm" type="button" data-open-task data-task-id="' + t.id + '" data-od-id="pd-open-' + t.id + '">打开</button>' +
      '</article>';
    }).join('');
    var sch = (p.scheduled || []).map(function (t) {
      return '<article class="rowcard" data-od-id="pd-sched-' + t.id + '">' +
        '<span class="rowcard__icon">' + icon('navigation-nav-scheduled-tasks-20-default.svg', 18) + '</span>' +
        '<div class="rowcard__main">' +
          '<div class="rowcard__title">' + esc(t.title) + '</div>' +
          '<div class="rowcard__sub">' + icon('basic-time-16.svg', 13) + esc(t.cron) + '</div>' +
        '</div>' +
        '<label class="pd-switch" title="启用 / 停用"><input type="checkbox" data-sched="' + t.id + '"' + (t.on ? ' checked' : '') + ' aria-label="启用定时任务"><span></span></label>' +
      '</article>';
    }).join('');
    return '<section class="pd-block" data-od-id="pd-tasks">' +
      '<div class="pd-block__head"><h3>对话任务</h3><p>属于当前项目的 Agent 对话任务</p></div>' +
      '<div class="rowlist">' + conv + '</div>' +
      '<div class="pd-block__head pd-block__head--gap"><h3>定时任务</h3><p>按计划自动执行的任务</p></div>' +
      '<div class="rowlist">' + sch + '</div>' +
    '</section>';
  }

  function fileExt(name) {
    var m = /\.([a-z0-9]+)$/i.exec(String(name || ''));
    return m ? m[1].toUpperCase() : 'FILE';
  }
  function kindOfFile(name) {
    var ext = String(name || '').split('.').pop().toLowerCase();
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp'].indexOf(ext) >= 0) return 'image';
    if (['xlsx', 'xls', 'csv'].indexOf(ext) >= 0) return 'sheet';
    if (['pdf'].indexOf(ext) >= 0) return 'pdf';
    if (['doc', 'docx'].indexOf(ext) >= 0) return 'doc';
    return 'file';
  }
  var ASSET_ICON = {
    pdf: 'files-file-other-36.svg',
    doc: 'files-file-word-36.svg',
    sheet: 'files-file-spreadsheet-36.svg',
    image: 'files-file-image-36.svg'
  };
  function assetIcon(f) {
    if (f.type === 'meeting') return 'basic-user-count-16.svg';
    if (/\.html?$/i.test(f.name || '')) return 'files-file-html-36.svg';
    if (/\.(md|markdown)$/i.test(f.name || '')) return 'files-file-markdown-36.svg';
    if (/\.txt$/i.test(f.name || '')) return 'files-file-txt-36.svg';
    return ASSET_ICON[kindOfFile(f.name)] || 'basic-attachment-16.svg';
  }
  function verPill(f) {
    if (!window.FileVersions) return '';
    var n = window.FileVersions.count(f);
    return n > 1 ? '<span class="pd-ver">' + n + ' 个版本</span>' : '';
  }
  function pdMeetingTimeText(mt) {
    if (!mt) return '';
    var dur = mt.duration ? mt.duration + ' 分钟' : '';
    if (mt.mode === 'now') return '即时会议' + (dur ? ' · ' + dur : '');
    var when = ((mt.date || '') + ' ' + (mt.time || '')).trim();
    return (when || '待定') + (dur ? ' · ' + dur : '');
  }
  function pdMeetingPreview(mt) {
    var s = mt.summary || {};
    var isGc = mt.kind === 'groupchat';
    var sec = function (title, arr, fmt) {
      if (!arr || !arr.length) return '';
      return '<div class="pd-meet__sec"><h4>' + esc(title) + '</h4><ul class="pd-meet__list">' +
        arr.map(function (t) { return '<li>' + esc(fmt ? fmt(t) : t) + '</li>'; }).join('') + '</ul></div>';
    };
    var chainFmt = function (c) {
      if (!c) return '';
      return (c.topic ? c.topic + '：' : '') + (c.result || '') + (c.owner ? '（' + c.owner + '）' : '');
    };
    var meta = isGc
      ? icon('basic-user-count-16.svg', 14) + '<span>' + ((mt.participants && mt.participants.length) || 0) + ' 位群成员</span>' +
        '<span class="pd-meet__dot">·</span><span>' + esc(mt.channel || 'Microsoft Teams') + '</span>'
      : icon('basic-time-16.svg', 14) + '<span>' + esc(pdMeetingTimeText(mt)) + '</span>' +
        '<span class="pd-meet__dot">·</span><span>' + esc(mt.channel || 'Microsoft Teams') + '</span>';
    return '<div class="pd-meet__meta">' + meta + '</div>' +
      sec(isGc ? '讨论要点' : '会议结论', s.conclusion) +
      sec(isGc ? '讨论脉络' : '决策链', s.chain, chainFmt) +
      sec('待办（已同步到项目待办）', s.todos) +
      sec(isGc ? '群成员' : '参会人', mt.participants) +
      '<p class="pd-fileprev__note">本地演示记录 · 未接入真实会议后端</p>';
  }

  function fileRow(f, tag) {
    return '<article class="rowcard rowcard--clickable" data-asset-open="' + esc(f.id) + '" data-od-id="pd-asset-' + f.id + '">' +
      '<span class="rowcard__icon">' + icon(assetIcon(f), 18) + '</span>' +
      '<div class="rowcard__main">' +
        '<div class="rowcard__title">' + esc(f.name) + '</div>' +
        '<div class="rowcard__sub">' + esc(f.size) + ' · ' + esc(f.time) + ' · ' + esc(tag) + verPill(f) + '</div>' +
      '</div>' +
      '<button class="btn btn--ghost btn--sm" type="button" data-asset-open="' + esc(f.id) + '" data-od-id="pd-asset-preview-' + f.id + '">预览</button>' +
    '</article>';
  }

  function assetsHtml(p) {
    var gen = p.assets.filter(function (f) { return f.type === 'gen'; });
    var byTime = function (a, b) { return String(b.time || '').localeCompare(String(a.time || '')); };
    var meet = p.assets.filter(function (f) { return f.type === 'meeting' && f.meeting && f.meeting.kind !== 'groupchat'; })
      .sort(byTime);
    var gc = p.assets.filter(function (f) { return f.type === 'meeting' && f.meeting && f.meeting.kind === 'groupchat'; })
      .sort(byTime);
    var external = p.assets.filter(function (f) { return f.type === 'external'; });
    var up = p.assets.filter(function (f) { return f.type !== 'gen' && f.type !== 'meeting' && f.type !== 'external'; });
    var meetBlock = meet.length
      ? '<div class="pd-block__head pd-block__head--gap"><h3>会议讨论记录</h3><p>会后取得材料后生成纪要草稿；来源与待办可追溯</p></div>' +
        '<div class="rowlist">' + meet.map(function (f) { return fileRow(f, '会议归档'); }).join('') + '</div>'
      : '';
    var gcBlock = gc.length
      ? '<div class="pd-block__head pd-block__head--gap"><h3>群聊讨论记录</h3><p>对话中发起的 Teams 群聊，确认后自动归档，待办已同步到项目</p></div>' +
        '<div class="rowlist">' + gc.map(function (f) { return fileRow(f, '群聊归档'); }).join('') + '</div>'
      : '';
    return '<section class="pd-block" data-od-id="pd-assets">' +
      '<div class="pd-block__head"><h3>对话任务生成物</h3><p>任务内过程文件仅留在任务中；完成交接后自动收录成果</p></div>' +
      '<div class="rowlist">' + gen.map(function (f) { return fileRow(f, '对话生成'); }).join('') + '</div>' +
      meetBlock +
      gcBlock +
      (external.length ? '<div class="pd-block__head pd-block__head--gap"><h3>外部共享文件</h3><p>保留来源、版本、权限和同步状态的文件引用</p></div><div class="rowlist">' + external.map(function (f) { return fileRow(f, '外部引用 · ' + (f.syncStatus || '待同步')); }).join('') + '</div>' : '') +
      '<div class="pd-block__head pd-block__head--gap"><h3>手动上传</h3><p>成员主动上传到项目的文件</p></div>' +
      '<div class="rowlist">' + up.map(function (f) { return fileRow(f, '手动上传'); }).join('') + '</div>' +
    '</section>';
  }

  function projectAssetsPageHtml(p) {
    var files = (p.assets || []).filter(function (f) { return f.metadataVisibility !== 'hidden'; });
    var sources = (p.sources || []);
    var meetings = files.filter(function (f) { return f.type === 'meeting'; });
    var docs = files.filter(function (f) { return f.type !== 'meeting'; });
    var filters = [
      { id: 'docs', name: '文档与文件', count: docs.length },
      { id: 'meetings', name: '会议与讨论', count: meetings.length },
      { id: 'context', name: '项目依据', count: sources.length + (p.demoV2 ? 2 : 0) }
    ];
    var current = ['docs', 'meetings', 'context'].indexOf(p.assetFilter) >= 0 ? p.assetFilter : 'docs';
    var query = String(p.assetQuery || '').toLowerCase();
    var item = function (o) {
      var haystack = (o.title + ' ' + o.desc + ' ' + o.meta + ' ' + o.type).toLowerCase();
      if (query && haystack.indexOf(query) < 0) return '';
      var action = o.assetId ? 'data-asset-open="' + esc(o.assetId) + '"' : o.todoId ? 'data-pulse-todo="' + esc(o.todoId) + '"' : 'data-project-asset-node="' + esc(o.nodeId || 'scope') + '"';
      return '<button type="button" class="project-asset-card" data-asset-entry ' + action + '><span class="project-asset-card__icon">' + icon(o.icon || 'files-file-other-36.svg', 24) + '</span><span class="project-asset-card__main"><b>' + esc(o.title) + '</b><small>' + esc(o.desc) + '</small><em>' + esc(o.type) + ' · ' + esc(o.meta) + '</em></span><span class="project-asset-card__status">' + esc(o.status) + '</span><span class="project-asset-card__arrow">›</span></button>';
    };
    var section = function (id, title, subtitle, list) {
      if (current !== 'all' && current !== id) return '';
      var rows = list.map(item).filter(Boolean).join('');
      return rows ? '<section class="project-assets__section" data-asset-group><header><div><h3>' + title + '</h3><p>' + subtitle + '</p></div><span>' + list.length + ' 项</span></header><div class="project-assets__list">' + rows + '</div></section>' : '';
    };
    var documentItems = docs.map(function (f) {
      var linked = f.nodeId ? ' · 关联' + ({ copy: '首页内容', mobile: '移动端适配', test: '发布检查' }[f.nodeId] || '工作节点') : '';
      return { type: f.type === 'external' ? '外部引用' : f.type === 'gen' ? '生成物' : '项目文件', icon: assetIcon(f), title: f.name, desc: (f.type === 'external' ? '来自会议共享 · ' + (f.permission || '权限待核验') : '项目文件 · 可查看当前版本') + linked,
        meta: (f.time || '时间待确认') + (f.externalVersion ? ' · ' + f.externalVersion : '') + (f.sourceMeetingId ? ' · 关联会议' : ''), status: f.syncStatus || '可预览', assetId: f.id };
    });
    var meetingItems = meetings.map(function (f) {
      return { type: '会议记录', icon: 'basic-user-count-16.svg', title: f.name, desc: '关联外部会议与会后整理结果', meta: (f.time || '刚刚') + ' · ' + ((f.meeting && f.meeting.channel) || 'Microsoft Teams') + ' · 本地模拟', status: f.size || '纪要草稿', assetId: f.id };
    });
    var nodeForSource = { 'source-kickoff': 'scope', 'decision-scope': 'scope', 'source-copy': 'copy', 'source-checklist': 'test' };
    var contextItems = sources.map(function (s) {
      return { type: s.type || '项目来源', icon: 'files-file-other-36.svg', title: s.title, desc: s.note || '项目协作依据', meta: (s.owner || '项目成员') + ' · 关联协作地图', status: s.status || '引用资料', nodeId: nodeForSource[s.id] || 'scope' };
    });
    if (p.demoV2) {
      contextItems.unshift({ type: '项目简报', icon: 'files-file-txt-36.svg', title: '官网新版发布 · 目标与范围', desc: p.brief.goal + '；范围：' + p.brief.scope, meta: '岳峰确认 · 协作地图 v' + p.plan.version, status: '已确认', nodeId: 'scope' });
      contextItems.push({ type: p.demoDecision ? '正式决定' : '待确认决定', icon: 'files-file-txt-36.svg', title: 'D-02 · 首页主标题', desc: p.demoDecision ? '林然已确认主标题并交接给页面设计。' : '会议讨论只能补充证据，仍需林然在原待办中确认。', meta: '关联待办：确认首页主标题', status: p.demoDecision ? '已确认' : '待林然确认', todoId: 'demo-title' });
    }
    var groups = section('docs', '文档与文件', '项目生成物、上传文件与外部共享引用', documentItems) +
      section('meetings', '会议与讨论', '会后整理与外部协作记录', meetingItems) +
      section('context', '项目依据', '目标、范围、正式决定与可追溯的来源', contextItems);
    return '<section class="project-assets" data-od-id="project-assets-page"><header class="project-assets__hero"><div><small>PROJECT ASSETS · ' + esc(p.name) + '</small><h2>项目资产</h2><p>文件、会议与项目依据汇在一处；每项都能回到相关工作。</p></div><div class="project-assets__summary"><span><b>' + docs.length + '</b>文档与文件</span><span><b>' + meetings.length + '</b>会议记录</span><span><b>' + contextItems.length + '</b>项目依据</span></div></header>' +
      '<div class="project-assets__toolbar"><div class="project-assets__filters" role="group" aria-label="资产分类">' + filters.map(function (f) { return '<button type="button" data-project-assets-filter="' + f.id + '" class="' + (current === f.id ? 'is-active' : '') + '" aria-pressed="' + (current === f.id) + '">' + f.name + '<span>' + f.count + '</span></button>'; }).join('') + '</div><label class="project-assets__search">' + icon('basic-search-16.svg', 16) + '<input type="search" data-project-assets-search value="' + esc(p.assetQuery || '') + '" placeholder="搜索标题、来源或关联信息" aria-label="搜索项目资产"></label></div>' +
      '<div class="project-assets__content">' + (groups || '<div class="project-assets__empty">没有找到匹配的项目资产。可换个关键词或分类。</div>') + '</div><p class="project-assets__privacy">仅展示当前项目成员可查看的条目；受限文件的标题和来源不会出现在列表中。</p></section>';
  }

  /* ---------- C2. 项目资产预览（右侧面板，含版本管理弹窗） ---------- */
  var previewAssetId = null;
  var assetFullscreen = false;
  var pvRenameTarget = null;
  var pvMoveTarget = null;
  var ASSET_DIRS = [
    { type: 'gen', name: '对话任务生成物', desc: '完成交接后自动收录成果' },
    { type: 'upload', name: '手动上传', desc: '成员主动上传到项目的文件' }
  ];
  function assetPreviewBody(f, ver) {
    if(f.executionResult){if((f.webpage||f.previewUrl)&&window.ExecutionCollaboration)return window.ExecutionCollaboration.preview(f,{webpage:f.webpage});return '<div class="pd-fileprev__note"><b>交付成果 · v'+esc(f.deliveryVersion)+'</b><pre style="white-space:pre-wrap;overflow-wrap:anywhere;font:inherit">'+esc(f.content||f.text||'')+'</pre></div>';}
    if (f.type === 'external') {
      return '<div class="pd-fileprev__note"><b>外部文件引用 · 本地模拟</b><p>来源会议：' + esc(f.sourceMeetingId || '') + '</p><p>关联节点：移动端适配 · ' + esc(f.externalVersion || 'v1') + '</p><p>权限：' + esc(f.permission || '未验证') + ' · 同步：' + esc(f.syncStatus || '待检查') + '</p></div>';
    }
    if (f.type === 'meeting' && f.meeting) {
      return pdMeetingPreview(f.meeting);
    }
    var kind = kindOfFile(f.name);
    var cur = ver || (window.FileVersions ? window.FileVersions.current(f) : { version: 1 });
    var badge = ver
      ? '<div class="fv-pv__meta">v' + ver.version + ' · ' + esc(ver.note || '') + (ver.size ? ' · ' + esc(ver.size) : '') + '</div>'
      : '<p class="pd-fileprev__note">本地演示预览 · 当前 v' + cur.version + '</p>';
    if (kind === 'image') {
      return badge + '<div class="pd-fileprev__image">' + icon('files-file-image-36.svg', 40) +
        '<span>图片预览 · 本地演示占位</span></div>';
    }
    /* 文本类（md / word / Excel）可直接编辑；其他格式支持选中文字删除 / AI 编辑 */
    if (window.DocEdit) {
      var dk = window.DocEdit.kindOf(f.name);
      if (dk === 'sheet') return badge + window.DocEdit.sheetHtml(f, { editable: !ver, readonly: !!ver });
      if (dk !== 'image') return badge + window.DocEdit.docHtml(f, { name: f.name, kind: dk, editable: !ver, readonly: !!ver });
    }
    if (kind === 'sheet') {
      return badge + '<table class="pd-fileprev__table"><thead><tr><th>客户</th><th>续约概率</th><th>风险</th><th>活跃度</th></tr></thead><tbody>' +
        '<tr><td>星海科技</td><td>0.28</td><td class="is-high">高</td><td>-52%</td></tr>' +
        '<tr><td>澜图数据</td><td>0.34</td><td class="is-high">高</td><td>-41%</td></tr>' +
        '<tr><td>云栖智能</td><td>0.39</td><td class="is-high">高</td><td>-33%</td></tr>' +
        '<tr><td>东岸传媒</td><td>0.61</td><td class="is-mid">中</td><td>-12%</td></tr>' +
        '<tr><td>天工制造</td><td>0.74</td><td class="is-low">低</td><td>+6%</td></tr>' +
        '</tbody></table>';
    }
    return badge + '<div class="pd-fileprev__doc">' +
      '<h3>' + esc(String(f.name).replace(/\.[^.]+$/, '')) + '</h3>' +
      '<div class="pd-fileprev__lines"><i></i><i></i><i></i><i></i><i></i><i></i></div>' +
      '</div>';
  }
  /* 预览面板开合：同步下方拖拽分隔条的显隐 */
  function showPreviewAside() {
    var aside = document.getElementById('pdAside');
    if (aside) {
      aside.hidden = false;
      aside.classList.toggle('is-fullscreen', assetFullscreen);
      if (!assetFullscreen) mountProjectAppDock(aside, 'project-preview');
    }
    var r = document.getElementById('pdResizer');
    if (r) {
      r.hidden = assetFullscreen;
      if (window.leBuddyBindResizer) window.leBuddyBindResizer(r);
      if (window.leBuddyApplyPreviewWidth) window.leBuddyApplyPreviewWidth(aside);
    }
  }
  function hidePreviewAside() {
    var aside = document.getElementById('pdAside');
    if (aside) { aside.hidden = true; aside.innerHTML = ''; }
    var r = document.getElementById('pdResizer');
    if (r) r.hidden = true;
    releaseProjectAppDock(aside);
  }
  function renderAssetPreview(f) {
    var aside = document.getElementById('pdAside');
    if (!aside) return;
    aside.classList.add('has-file-tabs');
    if (window.DocEdit) { window.DocEdit.closeMenu(); window.DocEdit.closeComments(); window.DocEdit.closeDialog(); }
    aside.innerHTML = '<header class="pd-aside__head">' +
        '<button class="pd-aside__back" type="button" data-asset-close aria-label="返回项目资产" title="返回" data-od-id="pd-asset-back">' +
          icon('basic-arrow-16.svg', 16) + '</button>' +
        '<div class="pd-aside__title"><b>文件预览</b></div>' +
        '<div class="pd-aside__tools">' +
          '<button class="icon-btn" type="button" data-asset-fullscreen aria-label="' + (assetFullscreen ? '退出全屏' : '全屏查看') + '" title="' + (assetFullscreen ? '退出全屏' : '全屏查看') + '" aria-pressed="' + assetFullscreen + '" data-od-id="pd-asset-fullscreen">' + icon(assetFullscreen ? 'basic-exit-fullscreen-16.svg' : 'basic-enter-fullscreen-16.svg', 16) + '</button>' +
          '<button class="icon-btn" type="button" data-asset-more aria-label="更多操作" title="更多操作" aria-haspopup="menu" aria-expanded="false" data-od-id="pd-asset-more">' +
            icon('basic-more-16.svg', 16) + '</button>' +
        '</div>' +
      '</header>' +
      '<div class="file-preview-tabs" data-file-preview-tabs role="tablist" aria-label="已打开的文件">' +
        (window.FilePreviewTabs ? window.FilePreviewTabs.markup() : '') + '</div>' +
      '<div class="pd-aside__body">' +
        '<div class="pd-aside__meta">' + icon(assetIcon(f), 16) +
          '<span>' + esc(f.type === 'meeting' ? (f.meeting && f.meeting.kind === 'groupchat' ? '群聊记录' : '会议记录') : fileExt(f.name)) + '</span><span>·</span><span>' + esc(f.size || '') + '</span>' +
          '<span class="spacer"></span><span>' + esc(f.time || '') + '</span></div>' +
        '<div class="pd-aside__preview">' + assetPreviewBody(f) + '</div>' +
      '</div>';
    if (window.DocEdit) window.DocEdit.bind(aside, f, {
      members: allMembers(activeProject),
      me: currentMember(),
      projectId: activeProject ? activeProject.id : null,
      assetId: f.id,
      fileName: f.name
    });
  }
  function restorePreview() {
    if (!activeProject) return;
    if (previewTodoId) { restoreTodoDetail(); return; }
    if (!previewAssetId) return;
    var f = (activeProject.assets || []).filter(function (x) { return x.id === previewAssetId; })[0];
    if (!f) { closeAssetPreview(); return; }
    if (view) view.classList.add('is-preview');
    showPreviewAside();
    renderAssetPreview(f);
  }
  function openAssetPreview(f) {
    if (!f) return;
    if (previewTodoId) closeTodoDetail();
    previewAssetId = f.id;
    if (window.FilePreviewTabs) {
      var project = activeProject;
      window.FilePreviewTabs.open({
        key: 'project:' + project.id + ':' + f.id,
        label: function () { return f.name; },
        activate: function () {
          var currentFile = (project.assets || []).filter(function (item) { return item.id === f.id; })[0];
          if (!currentFile) {
            if (window.FilePreviewTabs) window.FilePreviewTabs.close('project:' + project.id + ':' + f.id);
            return;
          }
          if (activeProject === project && view && !view.hidden) {
            openAssetPreview(currentFile);
            return;
          }
          if (window.leBuddyOpenProject) window.leBuddyOpenProject(project);
          if (window.ProjectDetail) window.ProjectDetail.openAssetById(f.id);
        },
        close: closeAssetPreview
      });
    }
    restorePreview();
  }
  function toggleAssetFullscreen(force) {
    if (!previewAssetId) return;
    assetFullscreen = typeof force === 'boolean' ? force : !assetFullscreen;
    var aside = document.getElementById('pdAside');
    if (aside) aside.classList.toggle('is-fullscreen', assetFullscreen);
    var resizer = document.getElementById('pdResizer');
    if (resizer) resizer.hidden = assetFullscreen;
    var button = aside && aside.querySelector('[data-asset-fullscreen]');
    if (button) {
      var label = assetFullscreen ? '退出全屏' : '全屏查看';
      button.setAttribute('aria-label', label);
      button.setAttribute('title', label);
      button.setAttribute('aria-pressed', String(assetFullscreen));
      button.innerHTML = icon(assetFullscreen ? 'basic-exit-fullscreen-16.svg' : 'basic-enter-fullscreen-16.svg', 16);
    }
  }
  function closeAssetPreview() {
    if (window.FileVersions) window.FileVersions.closeMenu();
    if (window.DocEdit) { window.DocEdit.closeMenu(); window.DocEdit.closeComments(); window.DocEdit.closeDialog(); }
    previewAssetId = null;
    assetFullscreen = false;
    var aside = document.getElementById('pdAside');
    if (aside) aside.classList.remove('has-file-tabs');
    if (view) view.classList.remove('is-preview');
    hidePreviewAside();
  }

  /* ---------- C3. 待办详情（右侧面板，含流转来源与对话框继续处理） ---------- */
  var previewTodoId = null;
  var previewGeneratedTodoId = null;
  var remindTarget = null;
  function todoById(id) {
    return (activeProject && activeProject.todos || []).filter(function (x) { return x.id === id; })[0];
  }
  function generatedTodoByNode(nodeId) {
    return (activeProject && activeProject.workPackages || []).reduce(function(out,item){return out.concat(item.todos||[]);},[]).filter(function(todo){return todo.nodeId===nodeId;})[0];
  }
  function renderGeneratedActionFocus(p) {
    var root=document.getElementById('pdGeneratedActionPage'),todo=(p.workPackages||[]).reduce(function(out,item){return out.concat(item.todos||[]);},[]).filter(function(item){return item.id===previewGeneratedTodoId;})[0];
    if(!root||!todo||!p.generatedPlan)return;
    var node=(p.generatedPlan.nodes||[]).filter(function(item){return item.id===todo.nodeId;})[0];if(!node)return;
    var byNode={};(p.workPackages||[]).forEach(function(item){(item.todos||[]).forEach(function(record){if(record.nodeId)byNode[record.nodeId]=record;});});
    var blocked=(node.dependsOn||[]).filter(function(id){return !byNode[id]||!byNode[id].done;});
    var status=todo.done?'已完成':blocked.length?'等待上游':'需要我';
    var history=(p.generatedPlan.events||[]).filter(function(event){return event.targetId===node.id;});
    root.innerHTML=
      '<header class="todo-focus__head"><div class="todo-focus__title-block"><h1>'+esc(node.title)+'</h1><div class="todo-focus__summary"><span class="todo-focus__state">'+status+'</span><span>我</span><span>'+(todo.due?'截止 '+esc(todo.due):'未设置截止日期')+'</span></div></div><div class="todo-focus__head-actions">'+(todo.done?'<span>已完成</span>':blocked.length?'<span>等待前置节点完成</span>':'<button class="btn btn--primary btn--sm" type="button" data-generated-focus-done>标记完成</button>')+'</div></header>'+
      '<div class="todo-focus__grid"><main class="todo-focus__primary"><section class="todo-focus__section todo-focus__brief"><div class="todo-focus__section-head"><h2>任务目标</h2></div><p class="pd-todo__desc">'+esc(node.output)+'</p></section><section class="todo-focus__section todo-focus__criteria"><div class="todo-focus__section-head"><h2>完成标准</h2></div><div class="todo-focus__criteria-box"><p>'+esc(node.acceptance)+'</p></div></section>'+(history.length?'<section class="todo-focus__section todo-focus__comments"><h2>协作记录</h2><ul>'+history.map(function(event){return'<li>'+esc(event.summary)+'</li>';}).join('')+'</ul></section>':'')+'</main>'+
      '<aside class="todo-focus__context"><section class="todo-focus__panel"><h2>处理信息</h2><div class="pd-todo__meta"><div class="pd-todo__row"><span class="pd-todo__row-key">状态</span><span class="pd-todo__row-val">'+status+'</span></div><div class="pd-todo__row"><span class="pd-todo__row-key">处理人</span><span class="pd-todo__row-val">我</span></div><div class="pd-todo__row"><span class="pd-todo__row-key">截止日期</span><span class="pd-todo__row-val">'+esc(todo.due||'未设置')+dueBadgeHtml(todo.due)+'</span></div></div></section>'+
      '<section class="todo-focus__panel"><h2>协作地图节点</h2><button class="todo-focus__node-link" type="button" data-generated-map-node="'+esc(node.id)+'"><span><strong>'+esc(node.title)+'</strong></span><em>查看节点</em></button></section></aside></div>';
  }
  function openGeneratedAction(nodeId) {
    if(!activeProject||!activeProject.newExperience||!activeProject.generatedPlan||activeProject.generatedPlan.status!=='published')return false;
    var todo=generatedTodoByNode(nodeId);
    if(!todo||todo.assignee!==activeProject.currentUserId&&!(todo.delivery&&todo.delivery.state==='review'&&todo.delivery.reviewerId===activeProject.currentUserId))return false;
    if (window.leBuddyOpenLinkedTodo) { window.leBuddyOpenLinkedTodo(activeProject, todo); return true; }
    previewGeneratedTodoId=todo.id;
    activeProject.taskIndexOpen=false;
    render();
    if(window.leBuddySelectProjectTodo)window.leBuddySelectProjectTodo(todo.id);
    return true;
  }
  function todoStatusSelect(t) {
    var current = TODO_COLS.filter(function (c) { return c.id === t.status; })[0] || TODO_COLS[0];
    return '<button class="pd-select pd-todo__status pd-todo__status-button" type="button" data-status-menu="' + t.id + '" aria-label="修改待办状态，当前为' + esc(current.name) + '" aria-haspopup="menu" aria-expanded="false" data-od-id="pd-todo-status">' +
      '<span class="pd-status-mark is-' + esc(current.id) + '" aria-hidden="true"></span>' +
      '<span>' + esc(current.name) + '</span>' + icon('basic-caret-down-16.svg', 12) + '</button>';
  }
  function todoPrioritySelect(t) {
    var opts = ['高', '中', '低'].map(function (p) {
      return '<option value="' + p + '"' + (p === t.priority ? ' selected' : '') + '>' + p + '优先级</option>';
    }).join('');
    return '<select class="pd-select pd-todo__status" data-todo-field="priority" aria-label="待办优先级" data-od-id="pd-todo-priority">' + opts + '</select>';
  }
  /* 详情页内联编辑：写入字段并记录变更（本地演示） */
  function applyTodoInlineField(t, key, after) {
    if (!t) return false;
    var before = t[key] == null ? '' : t[key];
    var a = after == null ? '' : after;
    if (String(before) === String(a)) return false;
    recordTodoChange(t, [{ key: TODO_FIELD_LABELS[key], from: todoFieldText(key, before), to: todoFieldText(key, a) }]);
    t[key] = after;
    return true;
  }
  function todoSourceHtml(t) {
    var s = t.source;
    return '<div class="pd-todo__source" data-od-id="pd-todo-source">' +
      '<span class="pd-todo__source-icon">' + icon('basic-switch-item-16.svg', 14) + '</span>' +
      '<div class="pd-todo__source-main">' +
        '<div class="pd-todo__source-label">由任务流转生成</div>' +
        '<div class="pd-todo__source-title">' + esc(s.title || '来源任务') + '</div>' +
        '<div class="pd-todo__source-sub">' + esc(s.agent || '') + (s.time ? ' · ' + esc(s.time) : '') + '</div>' +
      '</div>' +
      '<button class="btn btn--ghost btn--sm" type="button" data-todo-source data-od-id="pd-todo-source-open">打开来源任务</button>' +
    '</div>';
  }
  function commentItemHtml(c, i) {
    if (c.kind === 'reminder') {
      return '<li class="pd-comment pd-comment--event">' +
        '<span class="pd-comment__event-icon">' + icon('basic-user-notice-16.svg', 14) + '</span>' +
        '<div class="pd-comment__main">' +
          '<div class="pd-comment__text">' + esc(c.text) + '</div>' +
          '<div class="pd-comment__meta">' + esc(c.author || '我') + ' 发送提醒 · ' + esc(c.time) + '</div>' +
        '</div></li>';
    }
    return '<li class="pd-comment">' +
      commentAvatar(c.author, i) +
      '<div class="pd-comment__main">' +
        '<div class="pd-comment__top"><b>' + esc(c.author || '我') + '</b><span>' + esc(c.time) + '</span></div>' +
        '<div class="pd-comment__text">' + esc(c.text) + '</div>' +
      '</div></li>';
  }
  function commentsHtml(t) {
    var list = commentsOf(t);
    return '<div class="pd-todo__sec" data-od-id="pd-todo-comments">' +
      '<h4>评论' + (list.length ? '<span class="pd-comment__count">' + list.length + '</span>' : '') + '</h4>' +
      (list.length
        ? '<ul class="pd-comments">' + list.map(commentItemHtml).join('') + '</ul>'
        : '<p class="pd-todo__hint">还没有评论。补充待办相关信息，或给处理人留言。</p>') +
      '<div class="pd-comment__editor">' +
        '<textarea class="pd-comment__input" data-todo-comment-input rows="2" maxlength="500" placeholder="补充待办相关信息，或 @处理人…"></textarea>' +
        '<div class="pd-comment__foot"><span class="pd-comment__tip">Enter 发送 · Shift+Enter 换行</span>' +
          '<button class="btn btn--primary btn--sm" type="button" data-todo-comment-send data-od-id="pd-todo-comment-send">' + icon('basic-invoke-16.svg', 14) + '发送</button></div>' +
      '</div>' +
    '</div>';
  }
  function histHtml(t) {
    var list = historyOf(t);
    var body;
    if (!list.length) {
      body = '<p class="pd-todo__hint">暂无修改记录。修改待办后，会在这里按时间保留变更内容。</p>';
    } else {
      body = '<ol class="pd-hist">' + list.map(function (h) {
        var detail;
        if (h.kind === 'create') {
          detail = '<p class="pd-hist__create">创建了该待办</p>';
        } else {
          detail = '<ul class="pd-hist__changes">' + (h.changes || []).map(function (c) {
            return '<li><b>' + esc(c.key) + '</b>' +
              '<span class="pd-hist__from">' + esc(c.from) + '</span>' +
              '<span class="pd-hist__arrow">→</span>' +
              '<span class="pd-hist__to">' + esc(c.to) + '</span></li>';
          }).join('') + '</ul>';
        }
        return '<li class="pd-hist__item">' +
          '<span class="pd-hist__dot"></span>' +
          '<div class="pd-hist__main">' +
            '<div class="pd-hist__top"><b>' + esc(h.author) + '</b><span>' + esc(h.time) + '</span></div>' +
            detail +
          '</div></li>';
      }).join('') + '</ol>';
    }
    return '<div class="pd-todo__sec pd-todo__sec--history-content" data-od-id="pd-todo-history">' +
      body + '</div>';
  }
  function reminderBtnHtml(t) {
    var m = memberById(t.assignee);
    var me = currentMember();
    if (!m || (me && m.id === me.id)) return '';
    return '<button class="btn btn--primary btn--sm pd-aside__remind" type="button" data-todo-remind data-od-id="pd-todo-remind">' +
      icon('basic-user-notice-16.svg', 14) + '发送提醒</button>';
  }
  function renderTodoDetail(t) {
    var isFocusPage = !!(activeProject && activeProject.demoV2);
    var aside = document.getElementById(isFocusPage ? 'pdTodoPage' : 'pdAside');
    if (!aside) return;
    aside.classList.remove('has-file-tabs');
    var m = memberById(t.assignee);
    var due = dueInfo(t.due);
    var dueBadge = dueBadgeHtml(t.due);
    var personBtn = '<button class="pd-todo__person pd-todo__field-btn" type="button" data-assign="' + t.id + '" aria-label="修改处理人" data-od-id="pd-todo-assignee">' +
      (m ? memberAvatar(m) : '<span class="pd-avatar pd-avatar--empty">' + icon('basic-user-center-16.svg', 14) + '</span>') +
      '<span>' + esc(m ? m.name : '未指定') + '</span>' +
      (isAgent(m) ? '<span class="pd-tag pd-tag--info">Agent</span>' : '') +
      icon('basic-caret-down-16.svg', 14) + '</button>';
    var rows = [
      ['状态', todoStatusSelect(t)],
      ['优先级', todoPrioritySelect(t)],
      ['处理人', personBtn],
      ['开始日期', '<input class="pd-todo__field" type="date" data-todo-field="start" value="' + esc(t.start || '') + '" aria-label="开始日期" data-od-id="pd-todo-start">'],
      ['截止日期', '<input class="pd-todo__field" type="date" data-todo-field="due" value="' + esc(t.due || '') + '" aria-label="截止日期" data-od-id="pd-todo-due">' + dueBadge],
      ['标签', '<input class="pd-todo__field" type="text" maxlength="60" data-todo-field="tags" value="' + esc(t.tags || '') + '" placeholder="用逗号分隔标签" aria-label="待办标签" data-od-id="pd-todo-tags">']
    ].map(function (r) {
      return '<div class="pd-todo__row"><span class="pd-todo__row-key">' + esc(r[0]) + '</span><span class="pd-todo__row-val">' + r[1] + '</span></div>';
    }).join('');
    var demoDecisionHtml = activeProject && activeProject.demoV2 && t.id === 'demo-title'
      ? '<section class="demo-decision' + (activeProject.demoDecision ? ' is-done' : '') + '">' +
          '<small>' + (activeProject.demoDecision ? '已确认并交接' : '请选择首发版本') + '</small>' +
          '<button type="button" class="demo-decision__option' + ((activeProject.selectedTitleOption || 'short') === 'short' ? ' is-recommended' : '') + '" data-title-option="short" ' + (activeProject.demoDecision ? 'disabled' : '') + '><span><b>让复杂工作，协作更简单</b><em>推荐 · 移动端两行</em></span><i>✓</i></button>' +
          '<button type="button" class="demo-decision__option' + (activeProject.selectedTitleOption === 'long' ? ' is-recommended' : '') + '" data-title-option="long" ' + (activeProject.demoDecision ? 'disabled' : '') + '><span><b>每个团队，都有自己的智能协作者</b><em>信息更完整，但首屏较长</em></span><i>✓</i></button>' +
          (activeProject.demoDecision
            ? '<p>最终文案和页面约束已发送给页面设计 Agent，决策已写入项目记忆。</p>'
            : '<button type="button" class="btn btn--primary demo-decision__confirm" data-demo-approve>确认并交给设计 Agent</button>') +
        '</section>'
      : '';
    if (isFocusPage) {
      var downstream = demoTodo(activeProject, t.handoffTo);
      var mapNodeNames = { scope: '发布范围', copy: '首页内容', design: '页面设计', mobile: '移动端适配', test: '发布检查', release: '上线发布' };
      var mapNodeName = mapNodeNames[t.nodeId] || t.nodeId || '未关联节点';
      var focusRows = [
        ['状态', todoStatusSelect(t)],
        ['处理人', personBtn],
        ['截止日期', '<input class="pd-todo__field" type="date" data-todo-field="due" value="' + esc(t.due || '') + '" aria-label="截止日期">' + dueBadge]
      ].map(function (r) { return '<div class="pd-todo__row"><span class="pd-todo__row-key">' + r[0] + '</span><span class="pd-todo__row-val">' + r[1] + '</span></div>'; }).join('');
      var focusState = m && currentMember() && m.id === currentMember().id && t.status !== 'done'
        ? '需要处理'
        : statusLabel(t.status);
      var focusDue = t.due ? ('截止 ' + t.due) : '未设置截止日期';
      aside.innerHTML =
        '<header class="todo-focus__head">' +
          '<div class="todo-focus__title-block"><h1 data-todo-inline="title" contenteditable="true" spellcheck="false" aria-label="待办标题">' + esc(t.title) + '</h1>' +
            '<div class="todo-focus__summary"><span class="todo-focus__state">' + esc(focusState) + '</span><span>' + esc(m ? m.name : '未指定处理人') + '</span><span>' + esc(focusDue) + '</span></div>' +
          '</div><div class="todo-focus__head-actions"><button class="pd__icon-action" type="button" data-todo-edit aria-label="修改待办" title="修改待办">' + icon('basic-edit-16.svg', 16) + '</button>' + reminderBtnHtml(t) + '</div>' +
        '</header>' +
        '<div class="todo-focus__grid"><main class="todo-focus__primary">' +
          '<section class="todo-focus__section todo-focus__brief"><div class="todo-focus__section-head"><h2>任务目标</h2></div><p class="pd-todo__desc" data-todo-inline="desc" contenteditable="true" spellcheck="false" data-placeholder="点击补充任务背景与目标…" aria-label="待办描述">' + esc(t.desc || '') + '</p></section>' +
          '<section class="todo-focus__section todo-focus__criteria"><div class="todo-focus__section-head"><h2>完成标准</h2></div><div class="todo-focus__criteria-box"><p>' + esc(t.acceptanceCriteria || '尚未设置完成标准') + '</p>' + (downstream ? '<div class="todo-focus__handoff"><span>下一步</span><strong>' + esc(downstream.title) + '</strong></div>' : '') + '</div></section>' +
          '<section class="todo-focus__section todo-focus__comments">' + commentsHtml(t) + '</section>' +
        '</main><aside class="todo-focus__context"><section class="todo-focus__panel"><h2>处理信息</h2><div class="pd-todo__meta">' + focusRows + '</div>' +
          '</section>' +
          '<section class="todo-focus__panel"><h2>协作地图节点</h2>' + (t.nodeId ? '<button class="todo-focus__node-link" type="button" data-todo-map-node="' + esc(t.nodeId) + '"><span><strong>' + esc(mapNodeName) + '</strong></span><em>查看节点</em></button>' : '<p class="todo-focus__node-empty">未关联协作地图节点</p>') + '</section>' +
          (activeProject.events.some(function (event) { return event.targetId === t.id; }) ? '<details class="todo-focus__history"><summary>执行事件</summary><ul>' + activeProject.events.filter(function (event) { return event.targetId === t.id; }).map(function (event) { return '<li>' + esc(event.summary) + ' · ' + esc(event.actor) + '</li>'; }).join('') + '</ul></details>' : '') +
          '<details class="todo-focus__history"><summary>修改记录</summary>' + histHtml(t) + '</details>' +
        '</aside></div>';
      return;
    }
    aside.innerHTML = '<header class="pd-aside__head">' +
        '<button class="pd-aside__back" type="button" data-todo-close aria-label="返回项目待办" title="返回" data-od-id="pd-todo-back">' +
          icon('basic-arrow-16.svg', 16) + '<span>返回</span></button>' +
        '<div class="pd-aside__title"><b data-todo-inline="title" contenteditable="true" spellcheck="false" aria-label="待办标题" data-od-id="pd-todo-title-edit">' + esc(t.title) + '</b></div>' +
        '<div class="pd-aside__tools">' +
          '<button class="pd__icon-action" type="button" data-todo-edit aria-label="修改待办" title="修改待办" data-od-id="pd-todo-edit">' +
            icon('basic-edit-16.svg', 16) + '</button>' +
          reminderBtnHtml(t) + '</div>' +
      '</header>' +
      '<div class="pd-aside__body">' +
        '<div class="pd-aside__meta">' + icon('basic-file-management-16.svg', 16) +
          '<span>项目待办</span><span>·</span><span>' + esc(statusLabel(t.status)) + '</span>' +
          '<span class="spacer"></span><span>' + esc(t.id) + '</span></div>' +
        demoDecisionHtml +
        (t.source ? '<div class="pd-todo__sec">' + todoSourceHtml(t) + '</div>' : '') +
        '<div class="pd-todo__meta">' + rows + '</div>' +
        '<div class="pd-todo__sec"><h4>描述</h4><p class="pd-todo__desc" data-todo-inline="desc" contenteditable="true" spellcheck="false" data-placeholder="点击补充待办背景、交付标准…" aria-label="待办描述" data-od-id="pd-todo-desc-edit">' + esc(t.desc || '') + '</p></div>' +
        commentsHtml(t) +
        histHtml(t) +
        '<div class="pd-todo__sec"><h4>继续处理</h4>' +
          '<p class="pd-todo__hint">在下方对话框输入即可自动对齐该待办上下文，继续与 Agent 协作。</p>' +
          '<button class="pd-todo__continue" type="button" data-todo-continue data-od-id="pd-todo-continue">' + icon('basic-invoke-16.svg', 14) + '在对话框继续处理</button>' +
        '</div>' +
        '<p class="pd-fileprev__note">本地演示数据 · 未接入后端</p>' +
      '</div>';
  }
  function restoreTodoDetail() {
    if (!activeProject || !previewTodoId) return;
    var t = todoById(previewTodoId);
    if (!t) { closeTodoDetail(); return; }
    if (activeProject.demoV2) { renderTodoDetail(t); return; }
    if (view) view.classList.add('is-preview');
    showPreviewAside();
    renderTodoDetail(t);
  }
  function openTodoDetail(t) {
    if (!t) return;
    if (window.leBuddyOpenLinkedTodo) { window.leBuddyOpenLinkedTodo(activeProject, t); return; }
    if (window.FileVersions) window.FileVersions.closeMenu();
    previewAssetId = null;
    previewTodoId = t.id;
    if (activeProject && activeProject.demoV2) render();
    else restoreTodoDetail();
    if (window.leBuddySelectProjectTodo) window.leBuddySelectProjectTodo(t.id);
    if (window.leBuddyTodoContext) window.leBuddyTodoContext(activeProject, t);
  }
  function closeTodoDetail() {
    var closedTodoId = previewTodoId;
    previewTodoId = null;
    if (window.leBuddyClearProjectTodoSelection) window.leBuddyClearProjectTodoSelection(closedTodoId);
    if (window.leBuddyTodoContextClear) window.leBuddyTodoContextClear();
    if (previewAssetId) { restorePreview(); return; }
    if (activeProject && activeProject.demoV2) { render(); return; }
    if (view) view.classList.remove('is-preview');
    hidePreviewAside();
  }
  function openTodoSource() {
    var t = todoById(previewTodoId);
    if (!t || !t.source) return;
    var c = (activeProject.convTasks || []).filter(function (x) { return x.title === t.source.title; })[0];
    if (c && window.leBuddyOpenTask) {
      window.leBuddyOpenTask(activeProject, { id: c.id, title: c.title, status: c.status, agent: c.agent, time: c.time });
    } else {
      toast('来源任务为本地演示记录（未接入后端）');
    }
  }
  /* 添加评论：写入待办数据，供处理人查看（本地演示） */
  function submitTodoComment() {
    var input = document.querySelector('[data-todo-comment-input]');
    if (!input) return;
    var text = input.value.trim();
    if (!text) { input.focus(); return; }
    var t = todoById(previewTodoId);
    if (!t) return;
    var me = currentMember();
    commentsOf(t).push({ id: 'cm' + (++seq), author: me ? me.name : '我', time: nowText(), text: text, kind: 'comment' });
    renderTodoDetail(t);
    toast('已添加评论 · 本地演示');
  }
  /* 提醒其他负责人：可编辑提醒内容，发送后写入待办评论并推送通知 */
  function openRemind(t) {
    var m = t ? memberById(t.assignee) : null;
    if (!m) return;
    var due = dueInfo(t.due);
    var when = due
      ? (due.overdue ? '该待办已逾期（截止 ' + t.due + '）' : due.soon ? '今天是截止日期' : '截止日期为 ' + t.due)
      : '该待办尚未设置截止日期';
    var preset = '「' + t.title + '」' + when + '，请尽快处理，完成后同步一下进展。';
    var targetText = isAgent(m) ? (m.name + '（Agent 成员）') : (m.name + '（' + m.email + '）');
    pdDialog('pdRemindMask', '提醒 ' + m.name,
      '<label class="pd-field pd-field--box"><span>提醒内容</span>' +
        '<textarea id="pdRemindInput" class="pd-textarea" rows="4" maxlength="300" placeholder="输入提醒内容…">' + esc(preset) + '</textarea></label>' +
        '<p class="pd-remind__to">将通过 Teams 提醒 ' + esc(targetText) + '</p>',
      'pdRemindConfirm', '发送提醒', '本地演示，不会真实发送消息');
    remindTarget = t;
    var ta = document.getElementById('pdRemindInput');
    if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
  }
  function submitRemind() {
    if (!remindTarget) return;
    var ta = document.getElementById('pdRemindInput');
    var text = ta ? ta.value.trim() : '';
    var t = remindTarget;
    if (!text) { if (ta) ta.focus(); return; }
    var m = memberById(t.assignee);
    var me = currentMember();
    commentsOf(t).push({ id: 'cm' + (++seq), author: me ? me.name : '我', time: nowText(), text: text, kind: 'reminder' });
    closePdDialogs();
    renderTodoDetail(t);
    if (window.leBuddyNotify) {
      window.leBuddyNotify({
        id: 'remind-' + t.id + '-' + Date.now(), type: 'todo',
        title: '已提醒 ' + (m ? m.name : '处理人'),
        text: text, time: '刚刚', unread: true,
        projectId: activeProject ? activeProject.id : null, todoId: t.id
      });
    }
    toast('已向 ' + (m ? m.name : '处理人') + ' 发送待办提醒 · 本地演示');
  }
  /* 新建 / 修改待办：弹窗填写内容，修改后写入修改记录（本地演示） */
  var todoFormMode = 'create';
  var todoFormTarget = null;
  function openTodoForm(mode, t, status) {
    var isEdit = mode === 'edit' && !!t;
    var src = t || { title: '', status: status || 'todo', priority: '中', assignee: '', start: '', due: '', tags: '', desc: '' };
    var statusOpts = TODO_COLS.map(function (c) {
      return '<option value="' + c.id + '"' + (c.id === src.status ? ' selected' : '') + '>' + esc(c.name) + '</option>';
    }).join('');
    var priOpts = ['高', '中', '低'].map(function (p) {
      return '<option value="' + p + '"' + (p === src.priority ? ' selected' : '') + '>' + p + '</option>';
    }).join('');
    var memberOpts = '<option value=""' + (!src.assignee ? ' selected' : '') + '>不指定</option>' +
      allMembers().map(function (m) {
        return '<option value="' + m.id + '"' + (m.id === src.assignee ? ' selected' : '') + '>' +
          esc(m.name) + (isAgent(m) ? '（Agent）' : '') + '</option>';
      }).join('');
    var body = '<div class="pd-form">' +
      '<label class="pd-field"><span>标题</span>' +
        '<input id="pdTodoTitle" type="text" maxlength="80" value="' + esc(src.title) + '" placeholder="输入待办标题" aria-label="待办标题"></label>' +
      '<div class="pd-form__row">' +
        '<label class="pd-field"><span>状态</span><select id="pdTodoStatus" class="pd-select" aria-label="待办状态">' + statusOpts + '</select></label>' +
        '<label class="pd-field"><span>优先级</span><select id="pdTodoPriority" class="pd-select" aria-label="待办优先级">' + priOpts + '</select></label>' +
      '</div>' +
      '<label class="pd-field"><span>处理人</span><select id="pdTodoAssignee" class="pd-select" aria-label="待办处理人">' + memberOpts + '</select></label>' +
      '<div class="pd-form__row">' +
        '<label class="pd-field"><span>开始日期</span><input id="pdTodoStart" type="date" value="' + esc(src.start || '') + '" aria-label="开始日期"></label>' +
        '<label class="pd-field"><span>截止日期</span><input id="pdTodoDue" type="date" value="' + esc(src.due || '') + '" aria-label="截止日期"></label>' +
      '</div>' +
      '<label class="pd-field"><span>标签</span>' +
        '<input id="pdTodoTags" type="text" maxlength="60" value="' + esc(src.tags || '') + '" placeholder="多个标签用逗号分隔" aria-label="待办标签"></label>' +
      '<label class="pd-field"><span>描述</span>' +
        '<textarea id="pdTodoDesc" rows="3" maxlength="500" placeholder="补充待办背景、交付标准…" aria-label="待办描述">' + esc(src.desc || '') + '</textarea></label>' +
    '</div>';
    pdDialog('pdTodoMask', isEdit ? '修改待办' : '新建待办', body, 'pdTodoConfirm',
      isEdit ? '保存' : '创建', '仅本地演示，不会同步到后端');
    todoFormMode = isEdit ? 'edit' : 'create';
    todoFormTarget = isEdit ? t : null;
    var input = document.getElementById('pdTodoTitle');
    if (input) { input.focus(); input.select(); }
  }
  function val(id) { var el = document.getElementById(id); return el ? el.value : ''; }
  function submitTodoForm() {
    var titleEl = document.getElementById('pdTodoTitle');
    if (!titleEl) return;
    var title = titleEl.value.trim();
    if (!title) { titleEl.focus(); return; }
    var next = {
      title: title,
      status: val('pdTodoStatus') || 'todo',
      priority: val('pdTodoPriority') || '中',
      assignee: val('pdTodoAssignee') || null,
      start: val('pdTodoStart'),
      due: val('pdTodoDue'),
      tags: val('pdTodoTags').trim(),
      desc: val('pdTodoDesc').trim()
    };
    if (todoFormMode === 'edit' && todoFormTarget) {
      var t = todoFormTarget;
      var changes = [];
      Object.keys(TODO_FIELD_LABELS).forEach(function (k) {
        var before = t[k] == null ? '' : t[k];
        var after = next[k] == null ? '' : next[k];
        if (before !== after) {
          changes.push({ key: TODO_FIELD_LABELS[k], from: todoFieldText(k, before), to: todoFieldText(k, after) });
        }
      });
      if (!changes.length) { closePdDialogs(); toast('未修改任何内容 · 本地演示'); return; }
      Object.keys(next).forEach(function (k) { t[k] = next[k]; });
      if (activeProject.demoV2) t.nextActorId = t.assignee;
      recordTodoChange(t, changes);
      closePdDialogs();
      render();
      renderTodoDetail(t);
      toast('已保存待办修改 · 本地演示');
      return;
    }
    var nt = {
      id: 't' + (++seq), title: next.title, status: next.status, priority: next.priority, createdAt: Date.now(),
      assignee: next.assignee, start: next.start, due: next.due, tags: next.tags, desc: next.desc
    };
    commentsOf(nt);
    historyOf(nt).unshift({ id: 'h' + (++seq), time: nowText(), author: todoChangedBy(), kind: 'create', changes: [] });
    activeProject.todos.push(nt);
    closePdDialogs();
    render();
    toast('已创建待办「' + next.title + '」· 本地演示');
  }
  /* 版本管理：弹窗展示历史版本并支持恢复 */
  function openAssetVersions(f) {
    if (!f || !window.FileVersions) return;
    window.FileVersions.ensure(f);
    window.FileVersions.openVersionModal(f, {
      hint: '修改后自动同步新版本',
      preview: function (asset, v) { return assetPreviewBody(asset, v); },
      onChange: function () { if (previewAssetId === f.id) renderAssetPreview(f); }
    });
  }
  /* 「⋯」菜单：重命名 / 移动到其他资产目录 / 下载 / 版本管理 / 删除 */
  function openAssetMenu(anchor, f) {
    if (!window.FileVersions || !f) return;
    if (f.type === 'meeting') {
      var isGc = f.meeting && f.meeting.kind === 'groupchat';
      window.FileVersions.openMenu(anchor, [
        { label: isGc ? '复制群聊链接' : '打开会议链接', icon: 'basic-link-16.svg', onClick: function () { toast('演示环境：' + (isGc ? '复制 Teams 群聊链接' : '打开 Teams 会议链接') + '（未接入后端）'); } },
        { label: isGc ? '导出群聊记录' : '下载会议纪要', icon: 'basic-download-16.svg', onClick: function () { toast('演示环境：' + (isGc ? '导出群聊记录' : '下载会议纪要') + '（未接入后端）'); } },
        { label: '删除', icon: 'basic-delete-16.svg', danger: true, onClick: function () { deleteAsset(f); } }
      ]);
      return;
    }
    window.FileVersions.openMenu(anchor, [
      { label: '重命名', icon: 'basic-edit-16.svg', onClick: function () { openAssetRename(f); } },
      { label: '移动到其他资产目录', icon: 'files-folder-36.svg', onClick: function () { openAssetMove(f); } },
      { label: '下载', icon: 'basic-download-16.svg', onClick: function () { toast('演示环境：下载文件（未接入后端）'); } },
      { label: '版本管理', icon: 'basic-time-16.svg', onClick: function () { openAssetVersions(f); } },
      { label: '删除', icon: 'basic-delete-16.svg', danger: true, onClick: function () { deleteAsset(f); } }
    ]);
  }
  function pdDialog(id, title, body, confirmId, confirmLabel, hint) {
    closePdDialogs();
    var mask = document.createElement('div');
    mask.className = 'pd-mask';
    mask.id = id;
    mask.innerHTML = '<div class="pd-dialog" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<div class="pd-dialog__head"><h3>' + esc(title) + '</h3>' +
        '<button class="icon-btn" type="button" data-pd-dialog-close aria-label="关闭">' + icon('basic-hide-input-16.svg', 16) + '</button></div>' +
      '<div class="pd-dialog__body">' + body + '</div>' +
      '<div class="pd-dialog__foot"><span class="pd-dialog__hint-sm">' + esc(hint || '仅本地演示，不会修改真实文件') + '</span><span class="spacer"></span>' +
        '<button class="btn btn--ghost btn--sm" type="button" data-pd-dialog-close>取消</button>' +
        '<button class="btn btn--primary btn--sm" type="button" id="' + confirmId + '">' + esc(confirmLabel) + '</button></div>' +
    '</div>';
    document.body.appendChild(mask);
    return mask;
  }
  function closePdDialogs() {
    ['pdRenameMask', 'pdMoveMask', 'pdRemindMask', 'pdTodoMask', 'pdNodeDeleteMask'].forEach(function (id) {
      var m = document.getElementById(id);
      if (m) m.remove();
    });
    pvRenameTarget = null;
    pvMoveTarget = null;
    remindTarget = null;
    todoFormTarget = null;
    todoFormMode = 'create';
  }
  function openAssetRename(f) {
    if (!f) return;
    pdDialog('pdRenameMask', '重命名文件',
      '<label class="pd-field"><span>文件名</span>' +
        '<input id="pdRenameInput" type="text" maxlength="80" value="' + esc(f.name) + '" aria-label="文件名"></label>',
      'pdRenameConfirm', '确定');
    pvRenameTarget = f;
    var input = document.getElementById('pdRenameInput');
    if (input) { input.focus(); input.select(); }
  }
  function submitAssetRename() {
    var input = document.getElementById('pdRenameInput');
    if (!input || !pvRenameTarget) return;
    var name = input.value.trim();
    if (!name) { input.focus(); return; }
    var f = pvRenameTarget;
    f.name = name;
    if (window.FileVersions) window.FileVersions.rename(f, name);
    closePdDialogs();
    renderPanel();
    if (previewAssetId === f.id) renderAssetPreview(f);
    toast('已重命名为「' + name + '」· 本地演示');
  }
  function openAssetMove(f) {
    if (!f) return;
    var rows = ASSET_DIRS.map(function (d) {
      var cur = (d.type === 'gen') === (f.type === 'gen');
      return '<label class="pd-dir' + (cur ? ' is-current' : '') + '">' +
        '<input type="radio" name="pdMoveDir" value="' + d.type + '"' + (cur ? ' checked disabled' : '') + '>' +
        '<span class="pd-dir__icon">' + icon('files-folder-36.svg', 20) + '</span>' +
        '<span class="pd-dir__main"><b>' + esc(d.name) + '</b><span>' + esc(d.desc) + '</span></span>' +
        (cur ? '<span class="pd-dir__tag">当前目录</span>' : '') +
      '</label>';
    }).join('');
    pdDialog('pdMoveMask', '移动到其他资产目录',
      '<div class="pd-dirlist">' + rows + '</div>', 'pdMoveConfirm', '移动');
    pvMoveTarget = f;
  }
  function submitAssetMove() {
    if (!pvMoveTarget) return;
    var checked = document.querySelector('input[name="pdMoveDir"]:checked');
    var type = checked ? checked.value : pvMoveTarget.type;
    var f = pvMoveTarget;
    closePdDialogs();
    if (type !== f.type) {
      f.type = type;
      renderPanel();
      if (previewAssetId === f.id) renderAssetPreview(f);
      toast('已移动到「' + (type === 'gen' ? '对话任务生成物' : '手动上传') + '」· 本地演示');
    }
  }
  function deleteAsset(f) {
    if (!f || !activeProject) return;
    activeProject.assets = (activeProject.assets || []).filter(function (x) { return x !== f; });
    if (window.FilePreviewTabs) window.FilePreviewTabs.close('project:' + activeProject.id + ':' + f.id);
    else if (previewAssetId === f.id) closeAssetPreview();
    render();
    toast('已删除「' + f.name + '」· 本地演示');
  }

  function memberMoreBtn(id, label) {
    return '<button class="icon-btn" type="button" data-member-more="' + id + '" aria-label="' + esc(label) +
      '" title="' + esc(label) + '" aria-haspopup="menu" aria-expanded="false" data-od-id="pd-member-more-' + id + '">' +
      icon('basic-more-16.svg', 16) + '</button>';
  }
  function humanMemberRow(m, i) {
    var select = '<select class="pd-select" data-role="' + m.id + '" aria-label="成员角色" data-od-id="pd-role-' + m.id + '">' +
      ROLE_OPTS.map(function (r) { return '<option' + (r === m.role ? ' selected' : '') + '>' + r + '</option>'; }).join('') +
    '</select>';
    var tail = m.role === '所有者'
      ? '<span class="member__lock" title="项目所有者不可移除">' + icon('basic-selected-16.svg', 16) + '</span>'
      : memberMoreBtn(m.id, '更多操作');
    return '<article class="member" data-od-id="pd-member-' + m.id + '">' +
      avatar(m.name, i) +
      '<div class="member__main"><div class="member__name">' + esc(m.name) + '</div><div class="member__sub">' + esc(m.email) + '</div></div>' +
      select + tail +
    '</article>';
  }
  function agentMemberRow(a, i) {
    return '<article class="member member--agent" data-od-id="pd-agent-' + a.id + '">' +
      memberAvatar(a, i) +
      '<div class="member__main">' +
        '<div class="member__name">' + esc(a.name) + '<span class="pd-tag pd-tag--info member__kind">Agent</span></div>' +
        '<div class="member__sub">' + esc(a.desc) + '</div>' +
      '</div>' +
      memberMoreBtn(a.id, '更多操作') +
    '</article>';
  }
  /* 「⋯」二级菜单：删除成员（人类 / Agent 统一管理） */
  function openMemberMenu(anchor, id) {
    if (!window.FileVersions || !activeProject) return;
    var isAg = (activeProject.agents || []).some(function (a) { return a.id === id; });
    var person = allMembers().filter(function (m) { return m.id === id; })[0];
    if (!person) return;
    window.FileVersions.openMenu(anchor, [
      { label: '删除成员', icon: 'basic-delete-16.svg', danger: true, onClick: function () { deleteMember(id, isAg); } }
    ]);
  }
  /* 将分配给该成员的待办置为未指定，避免出现已删除的负责人 */
  function clearAssignee(id) {
    (activeProject.todos || []).forEach(function (t) { if (t.assignee === id) { t.assignee = null; if (activeProject.demoV2) t.nextActorId = null; } });
  }
  function deleteMember(id, isAg) {
    if (!activeProject) return;
    if (isAg) {
      var a = (activeProject.agents || []).filter(function (x) { return x.id === id; })[0];
      if (!a) return;
      activeProject.agents = activeProject.agents.filter(function (x) { return x.id !== id; });
      /* 删除的 Agent 回到「可邀请的 Agent 成员」，可再次邀请 */
      activeProject.agentPool = activeProject.agentPool || [];
      activeProject.agentPool.unshift({ id: 'ap' + (++seq), name: a.name, desc: a.desc, type: 'agent' });
      clearAssignee(id);
      render();
      toast('已删除 Agent 成员「' + a.name + '」· 本地演示');
      return;
    }
    var m = (activeProject.members || []).filter(function (x) { return x.id === id; })[0];
    if (!m) return;
    activeProject.members = activeProject.members.filter(function (x) { return x.id !== id; });
    clearAssignee(id);
    render();
    toast('已删除成员「' + m.name + '」· 本地演示');
  }
  function membersHtml(p) {
    var humans = p.members || [];
    var agents = p.agents || [];
    return '<section class="pd-block" data-od-id="pd-members">' +
      '<div class="pd-block__head"><h3>成员管理</h3><p>' + humans.length + ' 位人类成员 · ' + agents.length + ' 个 Agent 成员</p>' +
        '<button class="btn btn--primary btn--sm pd-block__action" type="button" data-invite data-od-id="pd-invite">' + icon('basic-plus-16.svg', 14) + '邀请成员</button>' +
      '</div>' +
      '<div class="members-cols">' +
        '<div class="members-col">' +
          '<div class="pd-block__head"><h3>人类成员</h3><p>可登录协作的团队成员</p></div>' +
          '<div class="memberlist">' + humans.map(humanMemberRow).join('') + '</div>' +
        '</div>' +
        '<div class="members-col">' +
          '<div class="pd-block__head"><h3>Agent 成员</h3><p>可被分配待办的智能体，具备专项能力</p></div>' +
          '<div class="memberlist memberlist--agent">' + agents.map(agentMemberRow).join('') + '</div>' +
        '</div>' +
      '</div>' +
    '</section>';
  }

  function projectMemberPermission(m) {
    var agent = isAgent(m);
    var current = agent ? (m.projectRole || '可执行') : (m.role || '成员');
    if (!agent && current === '所有者') return '<span class="pd-project-members__owner">所有者</span>';
    var choices = agent ? ['可执行', '仅建议', '只读'] : ['管理员', '成员', '只读'];
    return '<details class="pd-project-members__role-menu">' +
      '<summary aria-label="修改' + esc(m.name) + '的项目权限" aria-haspopup="menu">' +
        '<span data-project-member-role-label>' + esc(current) + '</span>' +
        '<svg aria-hidden="true" viewBox="0 0 16 16"><path d="m5.5 6.5 2.5 2.5 2.5-2.5"/></svg>' +
      '</summary>' +
      '<div class="pd-project-members__role-options" role="menu">' +
        choices.map(function (role) {
          return '<button class="pd-project-members__role-option' + (role === current ? ' is-selected' : '') + '" type="button" role="menuitemradio" aria-checked="' + (role === current ? 'true' : 'false') + '" data-project-member-role-option="' + esc(m.id) + '" data-role-value="' + esc(role) + '">' +
            '<span>' + esc(role) + '</span><span class="pd-project-members__role-check" aria-hidden="true">✓</span>' +
          '</button>';
        }).join('') +
      '</div>' +
    '</details>';
  }

  function projectMemberCompactRow(m, i) {
    var agent = isAgent(m);
    var locked = !agent && (m.role || '') === '所有者';
    return '<article class="pd-project-members__row" data-project-member="' + esc(m.id) + '">' +
      memberAvatar(m, i) +
      '<div class="pd-project-members__identity"><b>' + esc(m.name) + '</b><span>' +
        (agent ? 'Agent · ' + esc(m.desc || '项目智能成员') : esc(m.email || '团队成员')) +
      '</span></div>' +
      projectMemberPermission(m) +
      (locked ? '<span class="pd-project-members__locked" aria-label="项目所有者不可移除">' + icon('basic-selected-16.svg', 14) + '</span>' : memberMoreBtn(m.id, '移除' + m.name)) +
    '</article>';
  }

  function projectMembersMenuHtml(p) {
    var humans = p.members || [];
    var agents = p.agents || [];
    return '<details class="pd-project-members" data-od-id="pd-project-members">' +
      '<summary aria-label="项目成员" title="项目成员" aria-haspopup="dialog">' + icon('basic-user-count-16.svg', 16) + '</summary>' +
      '<div class="pd-project-members__panel" role="dialog" aria-label="项目成员管理">' +
        '<header><div><b>项目成员</b><small>' + humans.length + ' 位成员 · ' + agents.length + ' 个 Agent</small></div>' +
          '<button class="btn btn--primary btn--sm" type="button" data-invite>' + icon('basic-plus-16.svg', 13) + '邀请成员</button></header>' +
        '<section><h4>人类成员</h4><div>' + humans.map(projectMemberCompactRow).join('') + '</div></section>' +
        '<section><h4>Agent 成员</h4><div>' + agents.map(projectMemberCompactRow).join('') + '</div></section>' +
      '</div>' +
    '</details>';
  }

  function connectorRow(c) {
    var shared = c.auth === 'shared';
    return '<article class="rowcard" data-od-id="pd-conn-' + c.id + '">' +
      '<span class="rowcard__icon">' + icon('basic-connector-16.svg', 18) + '</span>' +
      '<div class="rowcard__main">' +
        '<div class="rowcard__title">' + esc(c.name) + '</div>' +
        '<div class="rowcard__sub"><span class="pd-tag pd-tag--' + (shared ? 'info' : 'muted') + '">' + (shared ? '项目共享授权' : '个人授权') + '</span>' + (c.on ? '已连接' : '未连接') + '</div>' +
      '</div>' +
      '<button class="btn btn--ghost btn--sm" type="button" data-connector="' + c.id + '" data-od-id="pd-conn-toggle-' + c.id + '">' + (c.on ? '断开' : '连接') + '</button>' +
    '</article>';
  }

  function configHtml(p) {
    var personal = p.connectors.filter(function (c) { return c.auth === 'personal'; });
    var shared = p.connectors.filter(function (c) { return c.auth !== 'personal'; });
    var skills = p.skills.map(function (s) {
      return '<button class="skill-chip' + (s.on ? ' is-on' : '') + '" type="button" data-skill="' + s.id + '" data-od-id="pd-skill-' + s.id + '">' +
        (s.on ? icon('basic-selected-16.svg', 14) : icon('basic-plus-16.svg', 14)) + esc(s.name) + '</button>';
    }).join('');
    return '<section class="pd-block" data-od-id="pd-config">' +
      '<div class="pd-block__head"><h3>项目背景设定</h3><p>为该项目提供统一上下文，Agent 对话将默认遵循</p></div>' +
      '<div class="pd-bg">' +
        '<textarea class="pd-textarea" id="pdBg" rows="4" placeholder="描述项目背景、目标与输出偏好…" data-od-id="pd-bg-input">' + esc(p.bg) + '</textarea>' +
        '<div class="pd-bg__foot"><span>仅本地保存（演示）</span>' +
          '<button class="btn btn--primary btn--sm" type="button" data-save-bg data-od-id="pd-save-bg">保存</button></div>' +
      '</div>' +

      '<div class="pd-block__head pd-block__head--gap"><h3>可使用的连接器</h3><p>区分个人授权与项目共享授权</p></div>' +
      '<div class="rowlist">' + shared.map(connectorRow).join('') + personal.map(connectorRow).join('') + '</div>' +

      '<div class="pd-block__head pd-block__head--gap"><h3>可用技能</h3><p>项目中可直接调用的技能</p></div>' +
      '<div class="skill-chips">' + skills + '</div>' +
    '</section>';
  }

  function pulseHtml(p) {
    var focus = (p.todos || []).filter(function (t) { return t.focus; })[0];
    var decided = !!p.demoDecision;
    return '<section class="pulse-view" data-od-id="project-pulse">' +
      '<div class="pulse-stage"><div><span class="pulse-eyebrow">当前阶段 · 发布准备</span>' +
        '<h3>' + (decided ? '最终页面正在生成' : '页面已进入最终确认') + '</h3><p>' + (decided ? '关键决定已经完成，设计与测试正在自动接续。' : '发布范围和页面结构已经确定，只剩一个需要你判断的内容。') + '</p></div>' +
        '<div class="pulse-progress"><span><i style="width:' + (decided ? '84%' : '72%') + '"></i></span><b>' + (decided ? '3.5 / 4' : '3 / 4') + '</b><small>关键步骤已完成</small></div></div>' +
      '<article class="pulse-focus">' +
        '<div class="pulse-focus__head"><span>' + (decided ? '正在推进' : '现在需要你') + '</span><small>' + (decided ? '预计 30 分钟完成' : '今天 15:00 前') + '</small></div>' +
        '<div class="pulse-focus__grid"><div><h3>' + (decided ? '页面设计 Agent 正在完成最终稿' : '确认首页主标题') + '</h3>' +
          '<p>' + (decided ? '主标题和页面约束已完成交接，设计交付后先核对页面与分享图，并评审试用反馈；必要修改验收通过后再进入发布检查。' : '选择后会自动交给页面设计 Agent，交付后由林然核对页面、分享图和试用反馈，必要修改验收通过后再进入发布检查。') + '</p>' +
          '<div class="pulse-impact"><span>' + (decided ? 'Agent 执行中' : '阻塞 2 个 Agent') + '</span><span>' + (decided ? '无需你介入' : '预计 5 分钟') + '</span><span>周五发布</span></div></div>' +
          '<aside><small>' + (decided ? '已确认' : '建议采用') + '</small><b>让复杂工作，协作更简单</b><p>' + (decided ? '林然确认 · 最新版本已同步给下游。' : '表达直接，移动端可稳定显示为两行。') + '</p></aside></div>' +
        '<div class="pulse-actions">' + (decided ? '<button class="btn btn--primary" type="button" data-pulse-tab="work">查看执行进度</button>' : '<button class="btn btn--primary" type="button" data-pulse-todo="' + esc(focus ? focus.id : '') + '">继续确认</button>') +
          '<button class="btn btn--ghost" type="button" data-pulse-tab="memory">查看讨论依据</button></div>' +
      '</article>' +
      '<div class="pulse-bottom"><section><header><h3>项目健康</h3><small>只显示变化和异常</small></header>' +
        '<div class="health-row"><span class="health-dot' + (decided ? '' : ' health-dot--warn') + '"></span><div><b>内容</b><small>' + (decided ? '主标题已确认并同步' : '主标题待确认') + '</small></div><em>' + (decided ? '正常' : '需要你') + '</em></div>' +
        '<div class="health-row"><span class="health-dot"></span><div><b>进度</b><small>移动端适配按计划进行</small></div><em>正常</em></div>' +
        '<div class="health-row"><span class="health-dot"></span><div><b>质量</b><small>测试 Agent 已准备 12 项检查</small></div><em>正常</em></div>' +
      '</section><section><header><h3>下一检查点</h3><small>明天 11:00</small></header>' +
        '<div class="checkpoint"><span class="queue-avatar queue-avatar--agent">测</span><div><b>发布前检查完成</b><p>需要最终页面、主标题和移动端预览。</p></div></div>' +
        '<button class="text-link" type="button" data-pulse-tab="work">查看完整工作图 ›</button>' +
      '</section></div>' +
    '</section>';
  }

  function workGraphHtml(p) {
    var decided = !!p.demoDecision;
    var steps = [
      { who: '岳', owner: '岳峰', title: '确认发布范围', state: '已完成', cls: 'done' },
      { who: '林', owner: '林然', title: '确认首页主标题', state: decided ? '已完成' : '需要你', cls: decided ? 'done' : 'active', todo: 'demo-title' },
      { who: '设', owner: '页面设计 Agent', title: '完成页面适配', state: '进行中', cls: decided ? 'active' : 'running' },
      { who: '测', owner: '测试 Agent', title: '发布前检查', state: '等待输入', cls: 'waiting' }
    ];
    return '<section class="work-graph-view" data-od-id="project-work-graph"><div class="pd-block__head"><h3>工作图</h3><p>同一条工作线上看清人和 Agent 如何接力</p></div>' +
      '<div class="work-graph">' + steps.map(function (s, i) {
        return '<article class="work-node work-node--' + s.cls + '"' + (s.todo ? ' role="button" tabindex="0" data-todo-open="' + s.todo + '"' : '') + '>' +
          '<div class="work-node__top"><span class="queue-avatar' + (i > 1 ? ' queue-avatar--agent' : '') + '">' + s.who + '</span><span><b>' + s.owner + '</b><small>' + (i > 1 ? 'Agent' : '项目成员') + '</small></span></div>' +
          '<h4>' + s.title + '</h4><span class="work-state">' + s.state + '</span>' +
        '</article>' + (i < steps.length - 1 ? '<span class="work-arrow">→</span>' : '');
      }).join('') + '</div>' +
      '<div class="handoff-summary"><span class="handoff-summary__icon">↗</span><div><b>当前交接</b><p>' + (decided ? '最终文案和页面约束已交给页面设计 Agent；原始讨论与确认版本均已保存。' : '林然确认主标题后，系统会把最终文案和页面约束一起交给页面设计 Agent。') + '</p></div><button class="btn btn--ghost btn--sm" type="button" data-pulse-todo="demo-title">查看输入</button></div>' +
    '</section>';
  }

  function memoryHtml(p) {
    var decided = !!p.demoDecision;
    return '<section class="memory-view" data-od-id="project-memory"><div class="pd-block__head"><h3>项目记忆</h3><p>只保留会影响后续工作的事实</p></div>' +
      '<div class="memory-list">' +
        '<article class="memory-item"><span class="memory-type">决策</span><div><h4>本次只发布官网首页</h4><p>定价页和客户案例进入下一版，避免扩大本周发布范围。</p><small>岳峰确认 · 周一 16:20 · 来源：发布范围讨论</small></div><span class="pd-tag pd-tag--ok">已确认</span></article>' +
        '<article class="memory-item"><span class="memory-type">' + (decided ? '决策' : '待确认') + '</span><div><h4>首页主标题采用短版本</h4><p>页面设计 Agent 建议使用“让复杂工作，协作更简单”' + (decided ? '，林然已确认并交接给下游。' : '，等待林然确认。') + '</p><small>今天 ' + (decided ? nowText() : '10:20') + ' · 来源：首页内容讨论</small></div><span class="pd-tag ' + (decided ? 'pd-tag--ok' : 'pd-tag--warning') + '">' + (decided ? '已确认' : '需要你') + '</span></article>' +
        '<article class="memory-item"><span class="memory-type">依据</span><div><h4>移动端首屏最多两行主标题</h4><p>超过 16 个汉字会挤压主要行动按钮，影响首屏阅读。</p><small>页面设计 Agent · 来源：首页设计预览</small></div></article>' +
      '</div>' +
      '<div class="memory-files"><div class="pd-block__head"><h3>关联文件</h3><p>3 份当前版本</p></div>' +
        (p.assets || []).map(function (f) { return '<button type="button" data-asset-open="' + f.id + '"><span>▤</span><b>' + esc(f.name) + '</b><small>' + esc(f.time) + '</small></button>'; }).join('') +
      '</div></section>';
  }

  function projectStoryHtml(p) {
    var decided = !!p.demoDecision;
    var focus = todoById('demo-title');
    var steps = [
      { n: '01', who: '岳峰', title: '确认发布范围', state: '已完成', cls: 'done' },
      { n: '02', who: '林然', title: '确认首页主标题', state: decided ? '已完成' : '需要你', cls: decided ? 'done' : 'active' },
      { n: '03', who: '页面设计 Agent', title: '完成最终页面', state: decided ? '进行中' : '等待决定', cls: decided ? 'active' : 'waiting' },
      { n: '04', who: '测试 Agent', title: '执行发布检查', state: '等待页面', cls: 'waiting' }
    ];
    return '<section class="project-story" data-od-id="project-story">' +
      '<section class="story-goal">' +
        '<div class="story-section-index"><span>01</span><b>共同目标</b></div>' +
        '<div class="story-goal__main"><small>我们要共同达成什么</small><h2>周五发布新版官网首页</h2><p>让第一次访问的人能在 10 秒内理解乐搭的核心价值，移动端首屏完整展示。</p></div>' +
        '<div class="story-goal__boundary"><small>本次边界</small><p><b>包含</b> 首页内容、移动端适配</p><p><b>暂不</b> 定价页、客户案例</p></div>' +
        '<button type="button" class="story-evidence-link" data-consensus-toggle>为什么这样定 ›</button>' +
      '</section>' +
      '<div class="story-background' + (p.consensusExpanded ? ' is-open' : '') + '"><p>现有首页信息较多，新访客难以快速理解产品。团队决定先聚焦首页表达，验证清晰度后再扩展其他页面。</p><span>范围由岳峰确认 · 来源：官网改版启动讨论</span></div>' +

      '<section class="story-gap">' +
        '<div class="story-section-index"><span>02</span><b>当前差距</b></div>' +
        '<div class="story-gap__status"><span class="story-status-dot ' + (decided ? 'is-running' : 'is-blocked') + '"></span><div><h3>' +
          (decided ? '最终页面尚未完成' : '主标题尚未确认') + '</h3><p>' +
          (decided ? '主标题已交接，页面设计 Agent 正在完成最终稿。' : '页面结构已经完成，但最终文案未定，设计与发布检查无法继续。') +
          '</p></div></div>' +
        '<div class="story-gap__impact"><small>影响</small><b>' + (decided ? '测试 Agent 等待页面' : '2 个 Agent 正在等待') + '</b><span>距离发布还有 2 天</span></div>' +
      '</section>' +

      '<section class="story-decision">' +
        '<div class="story-section-index"><span>03</span><b>' + (decided ? '当前执行' : '需要你的决定') + '</b></div>' +
        '<div class="story-decision__main"><small>' + (decided ? '页面设计 Agent · 执行中' : '林然 · 今天 15:00 前') + '</small><h2>' +
          (decided ? '完成最终页面与移动端适配' : '确认首页主标题') + '</h2><p>' +
          (decided ? '最终文案和页面约束已经交接，完成后会自动启动发布检查。' : '两个候选版本已经完成校验。确认后，系统会自动把最终文案和页面约束交给设计 Agent。') +
          '</p><div class="story-decision__meta"><span>' + (decided ? '预计 30 分钟' : '预计 5 分钟') + '</span><span>周五发布</span><span>' + (decided ? '无需你介入' : '影响 2 个下游步骤') + '</span></div></div>' +
        '<aside><small>' + (decided ? '已确认版本' : 'LeBuddy 建议') + '</small><b>让复杂工作，协作更简单</b><p>' +
          (decided ? '林然确认 · 已同步给设计与测试。' : '表达直接，移动端可以稳定显示为两行。') + '</p>' +
          (decided ? '<span class="story-confirmed">✓ 已写入项目记录</span>' : '<button class="btn btn--primary" type="button" data-pulse-todo="' + esc(focus ? focus.id : '') + '">继续确认</button>') +
          '</aside>' +
      '</section>' +

      '<section class="story-handoff">' +
        '<div class="story-handoff__head"><div class="story-section-index"><span>04</span><b>接下来如何协作</b></div><p>当前决定会自动推动后续工作，不需要手动建任务。</p></div>' +
        '<div class="story-chain">' + steps.map(function (s, i) {
          return '<article class="story-step story-step--' + s.cls + '"><span>' + s.n + '</span><small>' + s.who + '</small><b>' + s.title + '</b><em>' + s.state + '</em></article>' +
            (i < steps.length - 1 ? '<i class="story-chain__arrow">→</i>' : '');
        }).join('') + '</div>' +
      '</section>' +

      '<section class="story-proof">' +
        '<div class="story-section-index"><span>05</span><b>如何判断完成</b></div>' +
        '<div class="story-proof__summary"><b>通过 2 项结果确认发布就绪</b><p>移动端首屏完整显示；测试 Agent 的 12 项发布检查全部通过。</p></div>' +
        '<div class="story-proof__files">' +
          '<button type="button" data-asset-open="demo-preview-file"><span>▤</span><div><b>首页设计预览</b><small>当前页面依据</small></div><i>查看 ›</i></button>' +
          '<button type="button" data-asset-open="demo-check-file"><span>✓</span><div><b>发布检查清单</b><small>12 项完成标准</small></div><i>查看 ›</i></button>' +
        '</div>' +
      '</section>' +
    '</section>';
  }

  function projectTasks(p) {
    var list=[],seen={},automations=window.ScheduledTasks?window.ScheduledTasks.listForProject(p.id):[];
    function add(t){
      if(!t||!t.id||t.todoId)return;
      // Completed creation chats are represented by their shared automation record.
      if((t.kind==='automatic-task'&&t.automaticTask&&t.automaticTask.completed)||automations.some(function(a){return a.conversationTaskId===t.id;}))return;
      var current=seen[t.id];
      if(current){Object.keys(t).forEach(function(k){if(current[k]==null||current[k]==='')current[k]=t[k];});return;}
      var status=t.status||(t.meta==='已完成'?'done':/进行中/.test(t.meta||'')?'doing':/需要你|待确认/.test(t.meta||'')?'awaiting':'doing');
      var origin = t.originId && demoSource(p, t.originId);
      var item={id:t.id,title:t.title||t.name||'未命名任务',kind:t.kind==='automatic-task'?'automatic-task':'conversation',status:status,unread:!!t.unread,agent:t.agent||(/自动任务/.test(t.kind||'')?'自动任务助手':/移动端|设计|文案/.test(t.title||t.name||'')?'页面设计 Agent':'通用助手'),time:t.time||'刚刚',latest:t.latest||t.prompt||'从项目对话中发起的任务。',currentStep:t.currentStep||(status==='done'?'已完成':status==='paused'?'等待条件恢复':status==='awaiting'?'等待用户处理':t.kind==='automatic-task'?'正在检查触发条件':'Agent 正在处理'),workItem:t.workItem||'项目任务',creator:t.creator||'我',sourceLabel:origin?origin.title:t.originId==='decision-title'?'等待 D-02 决定':'',outputs:Number(t.outputs||0),order:list.length,raw:t};
      seen[t.id]=item;list.push(item);
    }
    (p.convTasks||[]).forEach(add);(p.tasks||[]).forEach(add);
    automations.forEach(function(t){
      var api=window.ScheduledTasks,life=api.lifecycle(t),condition=api.triggerText(t),next=t.needsConfig?'待配置':!t.enabled?'已暂停':t.trigger.type==='time'?api.next(t):'待触发';
      var item={id:t.id,title:t.name,kind:'automatic-task',status:life.status,unread:false,agent:'自动任务助手',time:'下次执行：'+next,latest:t.description,currentStep:condition,workItem:p.name,creator:'我',sourceLabel:'',outputs:0,order:list.length,raw:t,automation:true};
      seen[t.id]=item;list.push(item);
    });
    (p.todos||[]).forEach(function(t){
      if(!t||!t.id||seen[t.id])return;
      var owner=(p.members||[]).concat(p.agents||[]).filter(function(member){return member.id===t.assignee;})[0];
      var todoStatus=t.status==='done'?'done':t.status==='doing'?'doing':'awaiting';
      var item={id:t.id,title:t.title||'未命名待办',kind:'todo',status:todoStatus,unread:false,agent:owner?owner.name:'未指派',time:t.due||'未设置截止时间',latest:t.desc||'等待补充说明',currentStep:todoStatus==='done'?'已完成':todoStatus==='doing'?'处理中':'等待处理',workItem:'项目待办',creator:t.creator||'项目成员',sourceLabel:t.source&&t.source.title?t.source.title:'',outputs:0,order:list.length,raw:t};
      seen[t.id]=item;list.push(item);
    });
    if (p.newExperience) newProjectWorkState(p).all.forEach(function (record) {
      if(seen[record.id])return;
      var owner=(p.members||[]).concat(p.agents||[]).filter(function(member){return member.id===record.ownerId;})[0];
      var todo=(p.workPackages||[]).reduce(function(items,group){return items.concat(group.todos||[]);},[]).filter(function(item){return item.id===record.id;})[0];
      var item={id:record.id,nodeId:record.nodeId,title:record.title,kind:'todo',status:record.status,unread:false,agent:owner?owner.name:'未指派',time:record.dueAt||'未设置截止时间',latest:todo.description,currentStep:record.status==='waiting'?'等待前置节点':record.status==='done'?'已完成':record.kind==='agent-task'?'Agent 执行中':record.status==='awaiting'?'等待我处理':'等待成员交付',workItem:record.kind==='agent-task'?'Agent 执行待办':'项目待办',creator:'协作地图 v'+p.generatedPlan.version,sourceLabel:record.source,outputs:0,order:list.length,raw:todo};
      seen[item.id]=item;list.push(item);
    });
    list.forEach(function(item){if(item.kind==='todo'){
      item.isMine=!!(item.raw&&item.raw.assignee===p.currentUserId);
      if(item.raw&&item.raw.delivery){
        var state=item.raw.delivery.state;
        item.status=state==='delivered'?'done':state==='waiting'||state==='queued'?'waiting':state==='checking'||state==='executing'||state==='handoff'?'doing':item.isMine?'awaiting':'paused';
        item.currentStep=window.ProjectExecution.status(p,item.raw);
      }
    }});
    function score(t){if(t.status==='awaiting')return 0;if(t.status==='failed')return 1;if(t.unread)return 2;if(t.status==='doing'||t.status==='enabled')return 3;if(t.status==='paused')return 4;return 5;}
    return list.sort(function(a,b){return score(a)-score(b);});
  }
  function taskStatusMeta(task){
    if(task.automation&&window.ScheduledTasks)return window.ScheduledTasks.executionStatus(task.raw)||{label:'—',cls:'paused'};
    if(task.raw&&task.raw.delivery){var state=task.raw.delivery.state;return {label:{waiting:'等待上游',queued:'等待资源',handoff:'AI 交接中',checking:'AI 检查中',executing:'执行中',review:task.raw.projectAcceptance?'待最终验收':'待确认交付',revision:'待修订',ready:'可执行',delivered:'已交付'}[state],cls:state==='delivered'?'done':state==='checking'||state==='executing'||state==='handoff'?'running':state==='review'||state==='revision'?'attention':'paused'};}
    if(task.status==='waiting')return{label:'等待上游',cls:'paused'};
    if(task.status==='awaiting')return{label:'需要我',cls:'attention'};
    if(task.status==='doing')return{label:'执行中',cls:'running'};
    if(task.status==='paused'||task.status==='failed')return{label:task.status==='failed'?'执行失败':'已暂停',cls:'paused'};
    return{label:'已完成',cls:'done'};
  }
  function allTasksPageHtml(p){
    var allTasks=projectTasks(p),type=p.taskListType||'all',filter=p.taskListFilter||'all',sort=p.taskListSort||'priority';
    var mine=allTasks.filter(function(t){return t.kind!=='todo'||t.isMine;});
    var myTodos=allTasks.filter(function(t){return t.kind==='todo'&&t.isMine;});
    var otherTodos=allTasks.filter(function(t){return t.kind==='todo'&&!t.isMine;});
    var conversations=allTasks.filter(function(t){return t.kind==='conversation';});
    var automaticTasks=allTasks.filter(function(t){return t.kind==='automatic-task';});
    var taskScope=type==='todo'?myTodos:type==='conversation'?conversations:type==='automatic'?automaticTasks:mine;
    var defs=[{id:'all',name:'全部状态',count:taskScope.length},{id:'awaiting',name:type==='automatic'?'待配置':'需要我',count:taskScope.filter(function(t){return t.status==='awaiting';}).length},{id:'enabled',name:'已开启',count:taskScope.filter(function(t){return t.status==='enabled';}).length},{id:'waiting',name:'等待上游',count:taskScope.filter(function(t){return t.status==='waiting';}).length},{id:'doing',name:'执行中',count:taskScope.filter(function(t){return t.status==='doing';}).length},{id:'unread',name:'有新结果',count:taskScope.filter(function(t){return t.unread;}).length},{id:'failed',name:'执行异常',count:taskScope.filter(function(t){return t.automation&&t.status==='failed';}).length},{id:'paused',name:'已暂停',count:taskScope.filter(function(t){return t.status==='paused'||(!t.automation&&t.status==='failed');}).length},{id:'done',name:'已完成',count:taskScope.filter(function(t){return t.status==='done';}).length} ];
    if(type==='automatic')defs=[{id:'all',name:'全部状态',count:taskScope.length}].concat([{id:'running',name:'执行中'},{id:'success',name:'上次执行成功'},{id:'failure',name:'上次执行失败'}].map(function(d){return{id:'run-'+d.id,name:d.name,count:taskScope.filter(function(t){return t.automation&&t.raw.last===d.id;}).length};}));
    var categoryOptions=defs.filter(function(d){return d.id==='all'||d.count>0||d.id===filter;}).map(function(d){return'<option value="'+d.id+'"'+(filter===d.id?' selected':'')+'>'+d.name+'</option>';}).join('');
    function matchesFilter(t){if(filter==='all')return true;if(filter.indexOf('run-')===0)return t.automation&&t.raw.last===filter.slice(4);if(filter==='unread')return t.unread;if(filter==='paused')return t.status==='paused'||(!t.automation&&t.status==='failed');return t.status===filter;}
    function sortTasks(tasks){if(sort==='updated')tasks.sort(function(a,b){return a.order-b.order;});else if(sort==='created')tasks.sort(function(a,b){return b.order-a.order;});return tasks;}
    function taskRow(t){var meta=taskStatusMeta(t),isTodo=t.kind==='todo',taskLabel=isTodo?'待办':t.kind==='automatic-task'?'自动任务':'对话任务',search=[t.title,t.latest,t.agent,t.workItem,t.creator,t.sourceLabel].join(' ').toLowerCase();return'<button type="button" class="project-task-row is-'+t.kind+'" data-task-kind="'+t.kind+'" data-all-task="'+esc(t.id)+'" data-task-search-text="'+esc(search)+'"><span class="project-task-row__type" aria-hidden="true"></span><span class="project-task-row__main"><span class="project-task-row__title"><b>'+esc(t.title)+'</b>'+(t.unread?'<i>新结果</i>':'')+'</span><small>'+esc(t.latest)+'</small><span class="project-task-row__context">'+taskLabel+' · '+esc(t.workItem)+(t.sourceLabel?' · 来源：'+esc(t.sourceLabel):'')+'</span></span><span class="project-task-row__progress"><small>'+(t.automation?'触发条件':isTodo?'当前状态':'当前步骤')+'</small><b>'+esc(t.currentStep)+'</b></span><span class="project-task-row__agent"><small>'+(isTodo?'负责人':'执行 Agent')+'</small><b>'+esc(t.agent)+'</b></span><span class="project-task-row__tail"><b class="status-'+meta.cls+'">'+meta.label+'</b><small>'+(t.automation?esc(t.time):isTodo?'截止 '+esc(t.time):(t.outputs?t.outputs+' 个生成物 · ':'')+esc(t.time))+'</small><em>打开</em></span></button>';}
    var visibleTasks=sortTasks(taskScope.slice()).filter(matchesFilter);
    var rows=visibleTasks.map(taskRow).join('');
    var visibleOtherTodos=sortTasks(otherTodos.slice()).filter(matchesFilter);
    var otherSection=type==='todo'&&otherTodos.length?'<div class="project-task-other-group"><button type="button" class="project-task-other-toggle" data-toggle-other-todos aria-expanded="'+!!p.taskListShowOtherTodos+'"><span>'+(p.taskListShowOtherTodos?'收起其他人的待办':'查看其他人的待办')+'</span><b>'+otherTodos.length+'</b><i aria-hidden="true"></i></button>'+(p.taskListShowOtherTodos?'<div class="project-task-other-list">'+visibleOtherTodos.map(taskRow).join('')+'</div>':'')+'</div>':'';
    return'<section class="project-task-index" data-od-id="project-all-tasks"><nav class="project-task-types" aria-label="任务类型"><button type="button" data-task-type="all" class="'+(type==='all'?'is-active':'')+'">全部 <b>'+mine.length+'</b></button><button type="button" data-task-type="todo" class="'+(type==='todo'?'is-active':'')+'">待办 <b>'+myTodos.length+'</b></button><button type="button" data-task-type="conversation" class="'+(type==='conversation'?'is-active':'')+'">对话任务 <b>'+conversations.length+'</b></button><button type="button" data-task-type="automatic" class="'+(type==='automatic'?'is-active':'')+'">自动任务 <b>'+automaticTasks.length+'</b></button></nav><div class="project-task-toolbar"><label class="project-task-select"><span>状态</span><select data-task-filter-select aria-label="任务状态">'+categoryOptions+'</select></label><label class="project-task-select"><span>排序</span><select data-task-sort aria-label="任务排序"><option value="priority"'+(sort==='priority'?' selected':'')+'>按关注优先级</option><option value="updated"'+(sort==='updated'?' selected':'')+'>按最近更新</option><option value="created"'+(sort==='created'?' selected':'')+'>按创建顺序</option></select></label>'+'</div><div class="project-task-list"><div class="project-task-list__head"><span>任务</span><span>当前进展</span><span>负责人 / Agent</span><span>状态</span></div>'+rows+otherSection+'<p class="project-task-empty"'+(rows||otherSection?' hidden':'')+'>当前筛选条件下没有任务</p></div></section>';
  }

  function enhanceTaskMenus() {
    view.querySelectorAll('[data-task-filter-select], [data-task-sort]').forEach(function (select) {
      var isFilter = select.hasAttribute('data-task-filter-select');
      var wrapper = select.parentElement;
      var menu = document.createElement('details');
      menu.className = 'task-filter-menu';
      menu.dataset.taskMenu = isFilter ? 'filter' : 'sort';
      menu.style.setProperty('--list-filter-width',isFilter?'144px':'160px');
      var trigger = document.createElement('summary');
      trigger.setAttribute('aria-label', select.getAttribute('aria-label'));
      trigger.setAttribute('aria-haspopup', 'menu');
      var valueLabel=document.createElement('span');valueLabel.className='qt-list-filter__value';valueLabel.textContent=select.options[select.selectedIndex].textContent;trigger.appendChild(valueLabel);
      trigger.title=trigger.textContent;trigger.setAttribute('aria-expanded','false');
      var list = document.createElement('div');
      list.className = 'task-filter-menu__list';
      list.setAttribute('role', 'menu');
      list.setAttribute('aria-label', select.getAttribute('aria-label'));
      Array.from(select.options).forEach(function (option) {
        var button = document.createElement('button');
        button.type = 'button';
        var optionLabel=document.createElement('span');optionLabel.textContent=option.textContent;button.appendChild(optionLabel);
        button.setAttribute('role', 'menuitemradio');
        button.setAttribute('aria-checked', String(option.selected));
        button.addEventListener('click', function (event) {
          event.stopPropagation();
          activeProject[isFilter ? 'taskListFilter' : 'taskListSort'] = option.value;
          render();
          var next = view.querySelector('[data-task-menu="' + (isFilter ? 'filter' : 'sort') + '"] > summary');
          if (next) next.focus({preventScroll:true});
        });
        list.appendChild(button);
      });
      menu.append(trigger, list);
      var field = document.createElement('div');
      field.className = 'project-task-select task-filter-field qt-list-filter';
      var label = document.createElement('span');
      label.textContent = isFilter ? '状态' : '排序';
      field.append(label, menu);
      wrapper.replaceWith(field);
      menu.addEventListener('toggle', function () {
        trigger.setAttribute('aria-expanded', String(menu.open));
        if (menu.open) view.querySelectorAll('.task-filter-menu[open]').forEach(function (other) { if (other !== menu) other.open = false; });
      });
      menu.addEventListener('keydown', function (event) {
        var buttons = Array.from(list.querySelectorAll('button'));
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); menu.open = false; trigger.focus(); }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault(); menu.open = true;
          var index = buttons.indexOf(document.activeElement);
          buttons[(index + (event.key === 'ArrowDown' ? 1 : buttons.length - 1) + buttons.length) % buttons.length].focus();
        }
      });
    });
  }
  document.addEventListener('click', function (event) {
    document.querySelectorAll('.task-filter-menu[open]').forEach(function (menu) {
      if (!menu.parentElement.contains(event.target)) menu.open = false;
    });
  });

  function workflowLayout(nodes, edges, cardW, cardH, gapX, gapY) {
    var byId = {}, levels = {}, groups = {};
    nodes.forEach(function (node) { byId[node.id] = node; });
    function level(id, seen) {
      if (levels[id] !== undefined) return levels[id];
      if (seen[id]) return 0;
      seen[id] = true;
      var incoming = edges.filter(function (edge) { return edge.to === id && byId[edge.from]; });
      var result = incoming.length ? 1 + Math.max.apply(null, incoming.map(function (edge) { return level(edge.from, seen); })) : 0;
      delete seen[id]; levels[id] = result; return result;
    }
    nodes.forEach(function (node) { var col = level(node.id, {}); (groups[col] = groups[col] || []).push(node); });
    var rank={};nodes.forEach(function(n,i){rank[n.id]=i;});
    function reorder(col,forward){
      var neighbors=edges.filter(function(e){return forward?levels[e.to]===col:levels[e.from]===col;});
      function score(n){var adjacent=neighbors.filter(function(e){return forward?e.to===n.id:e.from===n.id;}).map(function(e){var id=forward?e.from:e.to,g=groups[levels[id]]||[];return g.findIndex(function(x){return x.id===id;})/Math.max(1,g.length-1);});return adjacent.length?adjacent.reduce(function(a,b){return a+b;},0)/adjacent.length:0.5;}
      groups[col].sort(function(a,b){return score(a)-score(b)||rank[a.id]-rank[b.id];});
    }
    var columns = Object.keys(groups).map(Number), maxLevel = Math.max.apply(null, columns.concat([0]));
    for(var pass=0;pass<4;pass++){columns.slice(1).forEach(function(c){reorder(c,true);});columns.slice(0,-1).reverse().forEach(function(c){reorder(c,false);});}
    var routeEdges=edges.filter(function(e){return !edges.some(function(other){if(other===e||other.from!==e.from)return false;var seen={};function reaches(id){if(id===e.to)return true;if(seen[id])return false;seen[id]=true;return edges.filter(function(x){return x.from===id&&x!==e;}).some(function(x){return reaches(x.to);});}return reaches(other.to);});});
    var longEdges=routeEdges.filter(function(e){return levels[e.to]-levels[e.from]>1;}),gutter=longEdges.length*18;
    var maxRows = Math.max.apply(null, columns.map(function (col) { return groups[col].length; }).concat([1]));
    var width = Math.max(760, 48 + (maxLevel + 1) * (cardW + gapX));
    var height = Math.max(420, 96 + gutter * 2 + maxRows * (cardH + gapY));
    var positions = {};
    columns.forEach(function (col) { groups[col].forEach(function (node, row) {
      positions[node.id] = { x: 26 + col * (cardW + gapX), y: 64 + gutter + (maxRows - groups[col].length) * (cardH + gapY) / 2 + row * (cardH + gapY) };
    }); });
    nodes.forEach(function (node) { if (node.mapPosition) {
      positions[node.id] = { x: Math.max(16, node.mapPosition.x), y: Math.max(16, node.mapPosition.y) };
      width = Math.max(width, positions[node.id].x + cardW + 26);
      height = Math.max(height, positions[node.id].y + cardH + 26);
    } });
    var bottomLane=Math.max.apply(null,Object.keys(positions).map(function(id){return positions[id].y+cardH;}))+32;
    height=Math.max(height,bottomLane+gutter+24);
    var layout = { width: width, height: height, positions: positions, byId: byId, levels: levels, groups: groups, maxLevel: maxLevel,routeEdges:routeEdges,longEdges:longEdges,bottomLane:bottomLane };
    if (window.WorkflowLayout && nodes.length && !nodes.some(function (n) { return n.mapPosition; })) {
      var entry = window.WorkflowLayout.request(nodes, routeEdges, cardW, cardH, gapX, gapY);
      layout.key = entry.key;
      if (entry.result) Object.assign(layout, entry.result);
      else entry.promise.then(function (result) {
        if (!result) return;
        // Update only the graph that requested this result, never the conversation or editor.
        document.querySelectorAll('.workflow-canvas').forEach(function (canvas) {
          if (canvas.getAttribute('data-layout-key') !== entry.key) return;
          var current = Object.assign({}, layout, result), mode = canvas.getAttribute('data-workflow-mode');
          canvas.querySelectorAll('.workflow-node').forEach(function (element) {
            var id = element.getAttribute(mode === 'demo' ? 'data-map-node' : 'data-new-map-node'), pos = result.positions[id];
            if (pos) { element.style.left = pos.x + 'px'; element.style.top = pos.y + 'px'; }
            current.byId[id] = { cls: element.classList.contains('is-done') ? 'done' : '' };
          });
          canvas.style.width = result.width + 'px'; canvas.style.height = result.height + 'px';
          var svg = canvas.querySelector('svg'); svg.setAttribute('width', result.width); svg.setAttribute('height', result.height);
          canvas.querySelector('[data-workflow-paths]').innerHTML = workflowPaths(current, routeEdges, cardW, cardH, mode, activeProject && activeProject.selectedWorkflowEdge);
          canvas.setAttribute('data-layout-engine', 'elk');
        });
      });
    }
    return layout;
  }
  function workflowPaths(layout, edges, cardW, cardH, mode, selectedEdge) {
    return (layout.routeEdges||edges).filter(function (edge) { return layout.positions[edge.from] && layout.positions[edge.to]; }).map(function (edge) {
      var a = layout.positions[edge.from], b = layout.positions[edge.to], x1 = a.x + cardW, y1 = a.y + cardH / 2, x2 = b.x, y2 = b.y + cardH / 2, mid = (x1 + x2) / 2;
      var done = layout.byId[edge.from].cls === 'done';
      var path = 'M' + x1 + ' ' + y1 + ' C' + mid + ' ' + y1 + ' ' + mid + ' ' + y2 + ' ' + x2 + ' ' + y2;
      var lane=(layout.longEdges||[]).indexOf(edge);
      if(lane>=0 && !layout.paths){
        var top=24+lane*18,bottom=layout.bottomLane+lane*18;
        var routeY=Math.abs(y1-bottom)+Math.abs(y2-bottom)<=Math.abs(y1-top)+Math.abs(y2-top)?bottom:top;
        var direction=routeY>y1?1:-1,exit=x1+40,entry=x2-40,radius=Math.min(24,Math.abs(routeY-y1)/3,Math.abs(routeY-y2)/3);
        path='M'+x1+' '+y1+
          ' C'+(x1+radius)+' '+y1+' '+exit+' '+y1+' '+exit+' '+(y1+direction*radius)+
          ' C'+exit+' '+(routeY-direction*radius)+' '+exit+' '+routeY+' '+(exit+radius)+' '+routeY+
          ' C'+(exit+radius*2)+' '+routeY+' '+(entry-radius*2)+' '+routeY+' '+(entry-radius)+' '+routeY+
          ' C'+entry+' '+routeY+' '+entry+' '+(y2+direction*radius*2)+' '+entry+' '+(y2+direction*radius)+
          ' C'+entry+' '+y2+' '+(x2-radius)+' '+y2+' '+x2+' '+y2;
      }
      var key = edge.from + '|' + edge.to, selected = selectedEdge === key;
      if (layout.paths && layout.paths[key]) path = layout.paths[key];
      return '<path class="workflow-edge' + (done ? ' is-done' : '') + (selected ? ' is-selected' : '') + '" d="' + path + '" data-workflow-edge-line="' + esc(key) + '" marker-end="url(#workflowArrow-' + mode + ')"/>' + (mode === 'draft' ? '<path class="workflow-edge-hit" d="' + path + '" data-workflow-link-remove="' + esc(key) + '"><title>点击移除这条依赖连线</title></path>' : '<path class="workflow-edge-hit workflow-edge-hit--inspect' + (selected ? ' is-selected' : '') + '" d="' + path + '" data-workflow-edge-open="' + esc(key) + '"><title>查看节点间的交付</title></path>');
    }).join('');
  }
  function workflowOwnerAvatar(name) {
    var label = String(name || '');
    var file = /页面设计/.test(label) ? 'agent-01.png' : /测试/.test(label) ? 'agent-04.png' : /Agent/i.test(label) ? 'agent-02.png' : '';
    if (file) return '<i class="workflow-node__owner-avatar is-agent"><img src="./assets/figma-final/' + file + '" width="20" height="20" alt=""></i>';
    if (/林然|^我$/.test(label)) return '<i class="workflow-node__owner-avatar is-person">林</i>';
    if (/岳峰/.test(label)) return '<i class="workflow-node__owner-avatar is-person"><img src="./assets/home-panels/avatar-1.png" width="20" height="20" alt=""></i>';
    return '<i class="workflow-node__owner-avatar is-person">' + esc((label || '人').slice(0, 1)) + '</i>';
  }
  function workflowGraphBody(nodes, edges, selected, mode, scale, panX, panY, selectedEdge, edgeInfo) {
      var cardW = 210, cardH = 100;
    var layout = workflowLayout(nodes, edges, cardW, cardH, 90, 34);
    var width = layout.width, height = layout.height, positions = layout.positions;
    var paths = workflowPaths(layout, edges, cardW, cardH, mode, selectedEdge);
    var layoutAttributes = ' data-layout-key="' + esc(layout.key || '') + '" data-layout-engine="' + (layout.paths ? 'elk' : 'pending') + '"';
    var currentActions = {};
    nodes.forEach(function (node) { if (node.cls === 'mine') currentActions[node.id] = true; });
    return '<div class="workflow-viewport' + (edgeInfo ? ' has-edge-popover' : '') + '" data-workflow-viewport aria-label="工作节点与依赖关系"><div class="workflow-canvas" data-workflow-mode="' + mode + '"' + layoutAttributes + ' data-workflow-edges="' + esc(JSON.stringify(layout.routeEdges||edges)) + '" style="width:' + width + 'px;height:' + height + 'px;transform:translate(' + (panX || 0) + 'px,' + (panY || 0) + 'px) scale(' + (scale || 1) + ')"><svg width="' + width + '" height="' + height + '" aria-hidden="true"><defs><marker id="workflowArrow-' + mode + '" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10 Z"/></marker></defs><g data-workflow-paths>' + paths + '</g></svg>' + nodes.map(function (node, i) {
      var pos = positions[node.id], status = node.cls === 'done' ? 'done' : node.cls === 'mine' ? 'human' : node.cls === 'active' || node.cls === 'running' ? 'running' : node.cls === 'waiting' || node.cls === 'blocked' ? 'blocked' : 'queued';
      var edgeRole = selectedEdge && selectedEdge.split('|')[0] === node.id ? ' is-edge-source' : selectedEdge && selectedEdge.split('|')[1] === node.id ? ' is-edge-target' : '';
      if (status === 'blocked' && edges.some(function (edge) { return edge.to === node.id && currentActions[edge.from]; })) edgeRole += ' is-dependent';
      var progressValue = Math.max(0, Math.min(100, parseInt(node.progress, 10) || (status === 'done' ? 100 : status === 'running' ? 56 : 0)));
      return '<button type="button" class="workflow-node is-' + status + (selected === node.id ? ' is-selected' : '') + (node.animateNew ? ' is-meeting-new' : '') + edgeRole + '" style="left:' + pos.x + 'px;top:' + pos.y + 'px;--workflow-progress:' + progressValue + '%" data-' + (mode === 'demo' ? 'map-node' : 'new-map-node') + '="' + esc(node.id) + '"><span class="workflow-node__port workflow-node__port--in" aria-hidden="true"></span><span class="workflow-node__port workflow-node__port--out" aria-hidden="true"></span><span class="workflow-node__body"><b class="workflow-node__title">' + esc(node.title) + '</b><small class="workflow-node__owner">' + workflowOwnerAvatar(node.who) + '<span>' + esc(node.who) + '</span></small></span><span class="workflow-node__footer"><span class="workflow-node__todos"><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 4.25h1.5M6 4.25h7M3 8h1.5M6 8h7M3 11.75h1.5M6 11.75h5" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></svg><span>待办</span><strong>' + esc(node.progress) + '</strong></span><em class="workflow-node__status">' + esc(node.state) + '</em></span></button>';
    }).join('') + '</div><div class="workflow-hint">拖动节点调整位置 · 拖拽空白处移动 · 滚轮缩放 · 点击节点或连线查看详情</div>' + (edgeInfo || '') + '</div>';
  }
  function workflowEdgeInfoHtml(p, mode, nodes) {
    if (!p.selectedWorkflowEdge) return '';
    var pair=p.selectedWorkflowEdge.split('|'),from=nodes.filter(function(node){return node.id===pair[0];})[0],to=nodes.filter(function(node){return node.id===pair[1];})[0];
    if (!from || !to) return '';
    var edge=mode==='demo'?(p.plan.edges||[]).filter(function(item){return item.from===pair[0]&&item.to===pair[1];})[0]:null;
    var work=mode==='new'?newProjectWorkState(p).all:[],source=work.filter(function(item){return item.nodeId===pair[0];})[0];
    var deliverable=edge&&edge.deliverable || from.output || '上游节点交付物';
    var fromActor=from.who || memberName(p,from.ownerId) || '上游负责人';
    var toActor=to.who || memberName(p,to.ownerId) || '下游负责人';
    var delivered=mode==='demo'?(from.cls==='done' || from.id==='copy' && !!p.demoDecision):!!(source && source.status==='done');
    var state=delivered?'已交付给“'+to.title+'”，下游可按该输入继续。':'等待“'+from.title+'”完成后传递给下游。';
    var asset=(p.assets||[]).filter(function(f){return f.nodeId===from.id && f.metadataVisibility!=='hidden';})[0];
    if(!asset && mode==='demo') { var assetIds={copy:'demo-copy-file',design:'demo-preview-file',mobile:'demo-preview-file',test:'demo-check-file'};asset=(p.assets||[]).filter(function(f){return f.id===assetIds[from.id];})[0]; }
    var position=p.workflowEdgePopover,style=position?' style="left:'+Math.round(position.x)+'px;top:'+Math.round(position.y)+'px"':'';
    return '<aside class="workflow-edge-popover workflow-edge-info" aria-label="连线交付详情"'+style+'><button type="button" data-workflow-edge-close aria-label="关闭连线详情">×</button><div class="workflow-edge-popover__drag" data-workflow-edge-drag><small>已选中交付连线</small><span aria-hidden="true">⠿</span></div><h4>'+esc(from.title)+' → '+esc(to.title)+'</h4><div class="workflow-edge-parties"><span>'+esc(fromActor)+'</span><i>→</i><span>'+esc(toActor)+'</span></div><section><b>交付输入</b><p>'+esc(deliverable)+'</p></section><section><b>接收状态</b><p>'+esc(state)+'</p>'+(asset?'<button type="button" class="workflow-edge-file" data-asset-open="'+esc(asset.id)+'">'+icon(assetIcon(asset),16)+'<span>'+esc(asset.name)+'</span><em>查看关联文件 ›</em></button>':'')+'</section><footer>协作地图 v'+(mode==='demo'?p.plan.version:p.generatedPlan.version)+' · '+(delivered?'交付可追溯':'等待上游')+'</footer></aside>';
  }
  function placeMapPopover(viewport, popover, stateKey, elements, line) {
    var vr=viewport.getBoundingClientRect(),w=popover.offsetWidth,h=popover.offsetHeight,pad=16;
    var maxX=Math.max(pad,viewport.clientWidth-w-pad),maxY=Math.max(pad,viewport.clientHeight-h-pad);
    var saved=activeProject[stateKey];
    var obstacles=elements.filter(Boolean).map(function(el){var r=el.getBoundingClientRect();return {left:r.left-vr.left-12,top:r.top-vr.top-12,right:r.right-vr.left+12,bottom:r.bottom-vr.top+12,weight:5};});
    if(line){var lr=line.getBoundingClientRect(),mx=(lr.left+lr.right)/2-vr.left,my=(lr.top+lr.bottom)/2-vr.top;obstacles.push({left:mx-80,top:my-55,right:mx+80,bottom:my+55,weight:3});}
    var candidates=[{x:pad,y:pad},{x:maxX,y:pad},{x:pad,y:maxY},{x:maxX,y:maxY},{x:Math.max(pad,(viewport.clientWidth-w)/2),y:pad},{x:Math.max(pad,(viewport.clientWidth-w)/2),y:maxY}];
    function overlap(a,b){return Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));}
    var best=saved||candidates.map(function(c){var box={left:c.x,top:c.y,right:c.x+w,bottom:c.y+h};return {x:c.x,y:c.y,score:obstacles.reduce(function(sum,o){return sum+overlap(box,o)*o.weight;},0)};}).sort(function(a,b){return a.score-b.score;})[0];
    activeProject[stateKey]={x:Math.round(Math.max(pad,Math.min(maxX,best.x))),y:Math.round(Math.max(pad,Math.min(maxY,best.y)))};
    popover.style.setProperty('left',activeProject[stateKey].x+'px','important');
    popover.style.setProperty('top',activeProject[stateKey].y+'px','important');
  }
  function placeWorkflowEdgePopover() {
    if (!view || !activeProject || !activeProject.selectedWorkflowEdge) return;
    var viewport=view.querySelector('.workflow-viewport'),popover=viewport&&viewport.querySelector('.workflow-edge-popover');
    if (!viewport || !popover) return;
    var line=Array.prototype.filter.call(viewport.querySelectorAll('[data-workflow-edge-line]'),function(el){return el.getAttribute('data-workflow-edge-line')===activeProject.selectedWorkflowEdge;})[0];
    if (!line) return;
    var pair=activeProject.selectedWorkflowEdge.split('|');
    var source=Array.prototype.filter.call(viewport.querySelectorAll('.workflow-node'),function(el){return el.getAttribute('data-map-node')===pair[0] || el.getAttribute('data-new-map-node')===pair[0];})[0];
    var target=Array.prototype.filter.call(viewport.querySelectorAll('.workflow-node'),function(el){return el.getAttribute('data-map-node')===pair[1] || el.getAttribute('data-new-map-node')===pair[1];})[0];
    placeMapPopover(viewport,popover,'workflowEdgePopover',[source,target],line);
  }

  function mountWorkflowNodePopover() {
    if (!view || !activeProject) return;
    var canvas=view.querySelector('.project-map-canvas.workflow-map-canvas');
    var viewport=canvas&&canvas.querySelector('.workflow-viewport');
    var popover=canvas&&canvas.querySelector('.map-selection, .workflow-inspector');
    if (!viewport || !popover) return;
    popover.classList.add('workflow-node-popover');
    if(popover.parentElement!==viewport)viewport.appendChild(popover);
    var header=popover.querySelector(':scope > header');
    if (header) {
      header.setAttribute('data-workflow-node-drag','');
      if (!header.querySelector('.workflow-node-popover__grip')) header.insertAdjacentHTML('afterbegin','<span class="workflow-node-popover__grip" aria-hidden="true">⠿</span>');
    }
    var selectedId=activeProject.selectedMapNode||activeProject.selectedGeneratedNodeId;
    var node=selectedId&&viewport.querySelector('[data-map-node="'+selectedId+'"],[data-new-map-node="'+selectedId+'"]');
    if (!node) return;
    // Reserve a real, non-overlapping area before measuring or panning the graph.
    var pad=16,gap=16,vw=viewport.clientWidth,vh=viewport.clientHeight;
    var keys=graphKeys(viewport),scale=graphScale(activeProject,keys);
    var side=vw>=600,detailWidth=Math.min(330,vw-2*pad);
    if(side)detailWidth=Math.min(detailWidth,vw-node.offsetWidth*scale-2*pad-gap);
    var nodeHeight=node.offsetHeight*scale;
    if(!side && nodeHeight>vh-2*pad-gap-120){
      scale=Math.max(.45,Math.min(scale,(vh-2*pad-gap-120)/node.offsetHeight));
      activeProject[keys.scale]=scale;
      nodeHeight=node.offsetHeight*scale;
    }
    popover.style.setProperty('--node-detail-width',detailWidth+'px');
    popover.style.setProperty('--node-detail-height',(side?vh-2*pad:Math.max(80,vh-nodeHeight-2*pad-gap))+'px');
    var x=side?vw-pad-detailWidth:Math.max(pad,(vw-detailWidth)/2);
    var y=side?pad:vh-pad-popover.offsetHeight;
    var saved=activeProject.workflowNodePopover;
    if(saved){x=Math.max(pad,Math.min(vw-popover.offsetWidth-pad,saved.x));y=Math.max(pad,Math.min(vh-popover.offsetHeight-pad,saved.y));}
    activeProject.workflowNodePopover={x:x,y:y};
    popover.style.setProperty('left',x+'px','important');
    popover.style.setProperty('top',y+'px','important');
    if(!saved){
      var targetX=side?(x-gap)/2:vw/2;
      var targetY=side?vh/2:(y-gap)/2;
      activeProject[keys.x]=targetX-(parseFloat(node.style.left)+node.offsetWidth/2)*scale;
      activeProject[keys.y]=targetY-(parseFloat(node.style.top)+node.offsetHeight/2)*scale;
      applyGraphView(viewport,activeProject);
      popover.scrollTop=0;
    }
  }

  function projectMapExperienceHtml(p) {
    var decided = !!p.demoDecision;
    var contentMine = p.currentUserId === 'demo-lin';
    var releaseMine = p.currentUserId === 'demo-yue';
    var pendingPersonal = demoActions(p).filter(function (t) { return t.id !== 'demo-title'; });
    var designTodo = demoTodo(p, 'demo-design');
    var designDelivered = designTodo && designTodo.status === 'done';
    var mobileDone = demoTodo(p, 'demo-mobile').status === 'done';
    var testDone = demoTodo(p, 'demo-release-check').status === 'done';
    var releaseDone = demoTodo(p, 'demo-release').status === 'done';
    var testReady = demoTestReady(p);
    var contentTodos = (p.todos || []).filter(function (t) { return t.nodeId==='copy'; });
    var contentDone = contentTodos.filter(function (t) { return t.status === 'done'; }).length;
    var contentProgress = contentDone + '/' + contentTodos.length;
    var selected = p.selectedMapNode || null;
    var groupedShare=demoTodo(p,'demo-share').coveredByReview;
    if(groupedShare&&selected==='copy-share'){selected='feedback-review';p.selectedMapNode=selected;}
    var nodes = [
      { id: 'scope', n: '01', who: '岳峰', title: '发布范围', state: '已完成', progress: '3/3', cls: 'done', pos: 'scope' },
      { id: 'copy', n: '02', who: '林然', title: '首页内容', state: contentDone === contentTodos.length ? '已完成' : !decided ? contentMine ? '需要你' : '待林然确认' : contentTodos.some(function(t){return demoReady(p,t);}) ? contentMine ? '需要你' : '待林然核对' : '等待设计交付', progress: contentProgress, cls: contentDone === contentTodos.length ? 'done' : contentMine && contentTodos.some(function(t){return demoReady(p,t);}) ? 'mine' : 'waiting', pos: 'copy' },
      { id: 'design', n: '03', who: '页面设计 Agent', title: '页面设计', state: designDelivered ? '已交付' : decided ? '进行中' : '等待决定', progress: designDelivered ? '1/1' : '0/1', cls: designDelivered ? 'done' : decided ? 'active' : 'waiting', pos: 'design' },
      { id: 'mobile', n: '04', who: '移动端适配 Agent', title: '移动端适配', state: mobileDone ? '已完成' : decided ? '进行中' : '等待最终文案', progress: mobileDone ? '1/1' : '0/1', cls: mobileDone ? 'done' : decided ? 'running' : 'waiting', pos: 'mobile' },
      { id: 'test', n: '05', who: '测试 Agent', title: p.releaseAcceptance ? '发布检查 v2' : '发布检查', state: testDone ? '已完成' : testReady ? '可执行' : '等待输入', progress: testDone ? '1/1' : '0/1', cls: testDone ? 'done' : testReady ? 'active' : 'waiting', pos: 'test' },
      { id: 'release', n: '06', who: '岳峰', title: '上线发布', state: releaseDone ? '已完成' : testDone ? releaseMine ? '需要你' : '待岳峰批准' : '等待检查', progress: releaseDone ? '1/1' : '0/1', cls: releaseDone ? 'done' : testDone && releaseMine ? 'mine' : 'waiting', pos: 'release' }
    ];
    var reviewNodes=[{id:'page-review',title:'页面内容核对',todoId:'demo-metadata'},{id:'copy-share',title:'分享图核对',todoId:'demo-share'},{id:'feedback-input',title:'试用反馈整理',todoId:'demo-feedback-input',who:'测试 Agent'},{id:'product-data',title:'反馈评审',todoId:'demo-data'},{id:'feedback-desktop',title:'桌面反馈修改',todoId:'demo-feedback-desktop',who:'页面设计 Agent'},{id:'feedback-mobile',title:'移动端反馈修改',todoId:'demo-feedback-mobile',who:'移动端适配 Agent'},{id:'feedback-review',title:'集中验收',todoId:'demo-feedback-review'}];
    reviewNodes=reviewNodes.filter(function(item){return (p.todos||[]).some(function(t){return t.id===item.todoId;});});
    reviewNodes.forEach(function(item){nodes.push({id:item.id,who:item.who||'林然',title:item.title,state:'等待上游',progress:'0/1',cls:'waiting'});});
    if(groupedShare)nodes=nodes.filter(function(n){return n.id!=='copy-share';});
    nodes.sort(function(a,b){return p.plan.nodes.indexOf(a.id)-p.plan.nodes.indexOf(b.id);});
    nodes.forEach(function(node,index){node.n=pad2(index+1);});
    (p.meetingMapNodes || []).forEach(function (item, index) {
      var todo = (p.todos || []).filter(function (row) { return row.id === item.todoId; })[0];
      var person = (p.members || []).concat(p.agents || []).filter(function (row) { return row.id === item.ownerId; })[0];
      var done = todo && todo.status === 'done';
      nodes.push({ id: item.id, n: pad2(index + 10), who: person ? person.name : '待分配', title: item.title,
        state: done ? '已完成' : todo && todo.dependsOn && !demoReady(p,todo) ? '等待素材交付' : person && person.type==='agent' ? '待 Agent 处理' : person && person.id === p.currentUserId ? '需要你' : '待处理', progress: done ? '1/1' : '0/1',
        cls: done ? 'done' : todo && todo.dependsOn && !demoReady(p,todo) ? 'waiting' : person && person.id === p.currentUserId ? 'mine' : 'waiting',
        animateNew: Date.now() < (p.meetingMapHighlightUntil || 0) });
    });
    nodes.forEach(function (node) { node.mapPosition = (p.mapNodePositions || {})[node.id]; });
    var details = {
      scope: { title: '发布范围', who: '岳峰', progress: '1/1', condition: '无阻塞：范围已确认，仅包含首页与移动端适配。', myAction: '目前无需你操作；可查看范围决定。', action: '查看范围决定', source: '范围决定 D-01', todos: [{ id: 'demo-scope', cls: 'done', title: '确认本次发布范围', meta: '已完成' }] },
      copy: { title: '首页内容', who: '林然 · 你在这里', progress: contentProgress, condition: !decided ? '卡在最终主标题未确认；设计正在等待这一决定。' : !designDelivered ? '主标题已交接；页面标题与分享图片等待设计稿交付。' : '设计稿已交付；发布前核对事项按依赖顺序推进。', myAction: !decided ? '确认主标题并交给设计 Agent。' : pendingPersonal.length ? '处理当前需要你核对的内容。' : '等待设计交付后继续核对。', action: decided ? (pendingPersonal.length ? '处理下一项待办' : '查看内容记录') : '继续确认主标题', source: '首页内容讨论', todos: contentTodos.map(function (t) { return { id: t.id, cls: t.status === 'done' ? 'done' : demoReady(p, t) ? 'mine' : 'waiting', title: t.title, meta: t.status === 'done' ? '已完成' : demoReady(p, t) ? '待处理' : '等待上游' }; }) },
      design: { title: '页面设计', who: '页面设计 Agent', progress: designDelivered ? '1/1' : '0/1', condition: designDelivered ? '桌面稿已交付，页面标题核对已解锁。' : decided ? '已收到 D-02 最终文案，正在完成桌面最终稿。' : '等待 D-02 最终文案与移动端行数约束。', myAction: designDelivered ? '查看交付页面。' : decided ? '可在演示中触发 Agent 交付，查看下游如何解锁。' : '先确认首页主标题。', action: designDelivered ? '查看设计交付' : decided ? '查看设计交接' : '去确认主标题', source: '首页设计预览 v2', todos: [{ id: 'demo-design', cls: designDelivered ? 'done' : decided ? 'active' : 'waiting', title: '完成桌面端最终视觉', meta: designDelivered ? '已交付' : decided ? '进行中' : '等待文案' }] },
      mobile: { title: '移动端适配', who: '移动端适配 Agent', progress: mobileDone ? '1/1' : '0/1', condition: mobileDone ? '移动端最终校验已交付给发布检查。' : decided ? '已收到 D-02，正在完成 390px 首屏适配与校验。' : '等待首页最终主标题与文案约束 D-02，确认后开始移动端适配。', myAction: '查看适配结果与交付条件。', action: '查看适配依据', source: '移动端适配清单', todos: [{ id: 'demo-mobile', cls: mobileDone ? 'done' : decided ? 'active' : 'waiting', title: '完成移动端适配', meta: mobileDone ? '已完成' : decided ? '进行中' : '等待文案' }] },
      test: { title: '发布检查', who: '测试 Agent', progress: testDone ? '1/1' : '0/1', condition: testDone ? '12 项发布检查已通过，报告已交给岳峰。' : testReady ? '所有必需交付已到齐，可以执行 12 项发布检查。' : '等待当前页面版本、分享图核对、反馈评审及必要修改验收全部通过。', myAction: '查看检查标准与当前输入。', action: '查看检查标准', source: '发布检查清单', todos: [{ id: 'demo-release-check', cls: testDone ? 'done' : 'waiting', title: '执行发布前检查', meta: testDone ? '已完成' : testReady ? '可执行' : '等待输入' }] },
      release: { title: '上线发布', who: '岳峰', progress: releaseDone ? '1/1' : '0/1', condition: releaseDone ? '岳峰已确认上线版本与时间。' : testDone ? '检查报告已通过，等待岳峰批准上线。' : '等待发布检查报告通过。', myAction: '由岳峰确认发布版本与时间。', action: '查看发布门槛', source: '发布前检查清单', todos: [{ id: 'demo-release', cls: releaseDone ? 'done' : 'waiting', title: '确认上线发布', meta: releaseDone ? '已完成' : testDone ? '待岳峰批准' : '等待检查' }] }
    };
    nodes.find(function(n){return n.id==='copy';}).title='主标题决策';
    Object.assign(details.copy,{title:'主标题决策',condition:decided?'最终主标题已确认并交接。':'等待林然确定最终主标题。',myAction:decided?'查看已确认的决定。':'选择最终主标题。',action:decided?'查看决定':'确认主标题'});
    reviewNodes.forEach(function(item){var todo=demoTodo(p,item.todoId),dependencies=window.leBuddyTodoDependencies(p,todo),blocked=dependencies.filter(function(d){return !d.done;});details[item.id]={title:item.title,who:item.who||'林然',progress:'0/1',condition:blocked.length?'等待 '+blocked.map(function(d){return d.title;}).join('、')+' 交付。':'前置成果已就绪。',myAction:todo.assignee===p.currentUserId?'核对成果并确认，有问题时请求上游修订。':item.who?(todo.desc||'由 '+item.who+' 执行并交接。'):'由林然核对交付成果。',action:'打开待办',source:todo.acceptanceCriteria,todos:[{id:todo.id,cls:'waiting',title:todo.title,meta:'等待上游'}]};});
    (p.meetingMapNodes || []).forEach(function (item) {
      var todo = (p.todos || []).filter(function (row) { return row.id === item.todoId; })[0];
      var person = (p.members || []).concat(p.agents || []).filter(function (row) { return row.id === item.ownerId; })[0];
      details[item.id] = { title: item.title, who: person ? person.name : '待分配', progress: todo && todo.status === 'done' ? '1/1' : '0/1',
        condition: item.changeRequestId || item.sourceChangeRequestId ? '由已确认的项目变更生成，按前置交付接续。' : '由会议纪要自动生成，关联项目待办。', myAction: todo && todo.desc || '查看会议结论并完成行动项。',
        action: '打开待办', source: item.changeRequestId || item.sourceChangeRequestId ? 'UI 变更决定' : '会议纪要 · ' + item.meetingId,
        todos: [{ id: item.todoId, cls: todo && todo.status === 'done' ? 'done' : 'waiting', title: item.title, meta: todo && todo.status === 'done' ? '已完成' : '待处理' }] };
    });
    if (p.releaseAcceptance) {
      details.test.condition += ' 地图 v2 新增验收：' + p.releaseAcceptance + '；原 12 项检查保留。';
      details.test.myAction = '查看 v2 新增标准与测试 Agent 的执行要求。';
      details.test.source = '发布检查清单 · 地图 v2 · 会议来源';
    }
    details.copy.who = contentMine ? '林然 · 你在这里' : '林然';
    if(!contentMine){details.copy.myAction='这项内容由林然确认，你可以查看进展与交付依据。';details.copy.action='查看内容记录';}
    var mineActions=demoActions(p);
    var mineWaiting=(p.todos||[]).filter(function(t){return t.nextActorId===p.currentUserId&&t.status!=='done'&&t.status!=='cancelled'&&!demoReady(p,t);});
    Object.keys(details).forEach(function (key) {
      var entry = details[key];
      entry.todos.forEach(function (row) {
        var todo = (p.todos || []).filter(function (item) { return item.id === row.id; })[0];
        if (!todo) return;
        row.title = todo.title;
        if (todo.status === 'done') { row.cls = 'done'; row.meta = '已完成'; }
        else if (todo.status === 'doing') { row.cls = 'active'; row.meta = '进行中'; }
        else if (todo.status === 'cancelled') { row.cls = 'waiting'; row.meta = '已取消'; }
        if(todo.status!=='done'&&todo.status!=='cancelled'&&todo.assignee!==p.currentUserId&&row.cls==='mine'){row.cls='waiting';row.meta='待负责人处理';}
        if(todo.delivery){row.meta=window.ProjectExecution.status(p,todo);row.cls=todo.done?'done':['checking','executing','handoff'].includes(todo.delivery.state)?'active':demoReady(p,todo)&&todo.assignee===p.currentUserId?'mine':'waiting';}
        else if(todo.status!=='done'&&todo.status!=='cancelled'){row.cls=demoReady(p,todo)&&todo.assignee===p.currentUserId?'mine':'waiting';row.meta=demoReady(p,todo)?todo.assignee===p.currentUserId?'待处理':'待负责人处理':'等待上游';}
      });
      entry.progress = entry.todos.filter(function (row) { return row.cls === 'done'; }).length + '/' + entry.todos.length;
      entry.primaryTodoId=entry.todos.map(function(row){return demoTodo(p,row.id);}).filter(function(todo){return todo&&todo.assignee===p.currentUserId&&demoReady(p,todo);}).map(function(todo){return todo.id;})[0];
    });
    nodes.forEach(function (node) {
      node.progress = details[node.id].progress;
      if(node.id==='copy-share'&&demoTodo(p,'demo-share').coveredByReview&&!demoTodo(p,'demo-share').done){node.state='并入集中验收';node.cls='waiting';details[node.id].primaryTodoId='demo-feedback-review';details[node.id].action='打开集中验收';return;}
      if (details[node.id].todos.every(function (row) { return row.cls === 'done'; })) { node.state = '已完成'; node.cls = 'done'; }
      else {var group=details[node.id].todos.map(function(row){return demoTodo(p,row.id);}).filter(Boolean),busy=group.find(function(t){return t.delivery&&['executing','checking','handoff'].includes(t.delivery.state);}),action=group.find(function(t){return demoReady(p,t);});if(busy){node.state=window.ProjectExecution.status(p,busy);node.cls='active';}else if(action){node.state=action.assignee===p.currentUserId?'需要你':'待负责人处理';node.cls=action.assignee===p.currentUserId?'mine':'waiting';}else{node.state=group.some(function(t){return t.delivery&&t.delivery.state==='queued';})?'等待资源':'等待上游';node.cls='waiting';}}
    });
    var detail = details[selected] || null;
return '<section class="project-map-page map-focused workflow-project-page' + (p.mapOverviewOpen ? ' is-overview-open' : '') + (p.mapPersonalOpen ? ' is-personal-open' : '') + '" data-od-id="project-map-page">' +
      (p.mapRevision && p.mapRevision.status === 'pending' ? '<section class="demo-map-change demo-map-change--pending" aria-label="地图修订待审阅"><div><small>林然已提交 · 待岳峰审阅</small><h3>发布检查验收标准修订尚未生效</h3><p>建议增加“低网速首屏 5 秒内显示主要按钮”；当前仍按地图 v1 的 12 项标准执行。</p></div><p class="demo-map-change__reason">岳峰确认并发布新版本后，测试 Agent 的执行要求才会更新。</p></section>' : '') +
      (p.mapRevision && p.mapRevision.status === 'rejected' ? '<section class="demo-map-change demo-map-change--pending" aria-label="地图修订已驳回"><div><small>岳峰已审阅 · 修订未通过</small><h3>地图保持 v1</h3><p>新增验收标准未生效；原 12 项发布检查继续使用。</p></div></section>' : '') +
      (p.releaseAcceptance ? '<section class="demo-map-change" aria-label="地图 v2 变更"><div><small>岳峰已发布 · 协作地图 v2</small><h3>发布检查新增一项验收标准</h3><p>低网速首屏 5 秒内显示主要按钮。原 12 项检查保留；测试 Agent 按新标准执行，再把结果交给岳峰。</p></div><div class="demo-map-change__diff"><span><b>v1</b> 12 项发布检查</span><em>→</em><span><b>v2</b> 12 项检查 + 低网速首屏验收</span></div><p class="demo-map-change__reason">变化归入现有“发布检查”节点，保留现有协作节点和依赖。</p></section>' : '') +
      '<header class="project-map-status">' +
        '<div class="map-status-goal"><small>共同目标</small><b>' + esc(p.brief.goal) + '</b><span>' + esc(p.brief.success) + '</span></div>' +
        '<div><small>当前阶段</small><b>发布准备</b><span>' + nodes.length + ' 个工作节点</span></div>' +
        '<div><small>项目健康</small><b class="map-health"><i></i>' + (decided ? '正常推进' : '1 项等待决定') + '</b><span>' + (decided ? '暂无新增风险' : '影响 2 个下游节点') + '</span></div>' +
        '<div><small>下一里程碑</small><b>发布检查完成</b><span>明天 11:00</span></div>' +
        '<div class="map-status-actions"><button type="button" data-consensus-toggle>' + (p.consensusExpanded ? '收起共识' : '项目共识') + '</button><button type="button" data-map-node="release">发布门槛</button></div>' +
      '</header>' +
      '<div class="map-context-drawer' + (p.consensusExpanded ? ' is-open' : '') + '"><div><small>成功标准</small><b>首屏完整展示 · 10 秒理解定位</b></div><div><small>本次范围</small><b>首页内容 · 移动端适配</b></div><div><small>暂不包含</small><b>定价页 · 客户案例</b></div><span>岳峰确认 · 启动讨论 D-01</span></div>' +

      '<div class="project-map-layout">' +
        '<section class="project-map-card"><header><div><small>' + esc(p.name) + ' · 所有者岳峰 · 结构只读，可调整个人视图</small><h2>协作地图</h2></div><div class="map-card-actions"><button type="button" data-workflow-arrange title="自动排列节点" aria-label="自动排列节点"><img src="./assets/icons/basic-switch-item-16.svg" width="16" height="16" alt=""></button><button type="button" data-workflow-zoom="out" aria-label="缩小协作地图">−</button><button type="button" data-workflow-zoom="fit">适应画布</button><button type="button" data-workflow-zoom="in" aria-label="放大协作地图">＋</button><button type="button" data-workflow-focus>定位当前</button><button type="button" data-map-toggle="personal" aria-expanded="' + !!p.mapPersonalOpen + '">与我有关</button></div></header>' +
          '<div class="project-map-canvas workflow-map-canvas">' +
            workflowGraphBody(nodes, groupedShare?p.plan.edges.map(function(e){return {from:e.from==='copy-share'?'feedback-review':e.from,to:e.to==='copy-share'?'feedback-review':e.to,deliverable:e.deliverable};}).filter(function(e,i,list){return e.from!==e.to&&list.findIndex(function(x){return x.from===e.from&&x.to===e.to;})===i;}):p.plan.edges, selected, 'demo', p.mapGraphScale, p.mapPanX, p.mapPanY, p.selectedWorkflowEdge, workflowEdgeInfoHtml(p, 'demo', nodes)) +
            (detail ? '<article class="map-selection' + (['design', 'mobile', 'test', 'release'].indexOf(selected) >= 0 ? ' is-left' : '') + '" aria-label="' + esc(detail.title) + '节点详情"><header class="map-selection__header"><h3>' + esc(detail.title) + '<span>' + esc(detail.progress) + ' 待办</span></h3><button type="button" class="map-selection__close" data-map-close aria-label="关闭节点详情">×</button></header>' +
              '<div class="map-selection__answers"><div><small>谁负责</small><b>' + esc(detail.who) + '</b></div><div><small>卡在什么条件</small><p>' + esc(detail.condition) + '</p></div><div><small>我能做什么</small><p>' + esc(detail.myAction) + '</p>' +
                (detail.primaryTodoId ? '<button type="button" class="btn btn--primary btn--sm" data-pulse-todo="'+esc(detail.primaryTodoId)+'">'+esc(detail.action)+'</button>' : '<button type="button" class="btn btn--ghost btn--sm" data-map-evidence="' + selected + '">' + esc(detail.action) + '</button>') + (selected === 'design' && decided && !designDelivered ? '<button type="button" class="btn btn--primary btn--sm" data-demo-deliver-design>查看 Agent 执行过程</button>' : '') + (selected === 'mobile' && decided && !mobileDone ? '<button type="button" class="btn btn--primary btn--sm" data-demo-deliver-mobile>查看移动端执行过程</button>' : '') + (selected === 'test' && testReady && !testDone ? '<button type="button" class="btn btn--primary btn--sm" data-demo-run-check>查看检查过程</button>' : '') + (selected === 'release' && releaseMine && testDone && !releaseDone ? '<button type="button" class="btn btn--primary btn--sm" data-demo-approve-release>查看最终验收</button>' : '') + '</div></div>' +
              '<div class="map-selection__foot"><div class="work-package-todos"><div><b>当前待办</b></div><ul>' + detail.todos.map(function (t) { return '<li class="todo-' + t.cls + '"><button type="button" data-todo-open="' + esc(t.id) + '"><i></i><b>' + esc(t.title) + '</b><span>' + esc(t.meta) + '</span><em>查看详情 ›</em></button></li>'; }).join('') + '</ul></div>' +
              '<div class="map-selection__source"><small>完成依据</small><b>' + esc(detail.source) + '</b></div>'+(window.ExecutionMaterials?window.ExecutionMaterials.markup(p,detail.todos.map(function(row){return demoTodo(p,row.id);}).filter(Boolean)):'')+'</div></article>' : '') +
          '</div>' +
        '</section>' +

        '<aside class="personal-project-lens"><header><div><small>与我有关</small><h2>我的项目事项</h2></div><span>当前视角</span></header>' +
          '<section class="lens-group lens-need"><div class="lens-title"><b>需要我</b><span>' + mineActions.length + '</span></div>' +
            (mineActions.length ? mineActions.map(function(t){return '<button type="button" data-todo-open="'+esc(t.id)+'"><i></i><span><b>'+esc(t.title)+'</b><small>'+esc(t.due||'待处理')+'</small></span><em>处理 ›</em></button>';}).join('') : '<p class="lens-empty">当前没有需要你处理的事项</p>') + '</section>' +
          '<section class="lens-group"><div class="lens-title"><b>我在等待</b><span>'+mineWaiting.length+'</span></div>' +
            (mineWaiting.map(function(t){return '<button type="button" data-todo-open="'+esc(t.id)+'"><i class="future-dot"></i><span><b>'+esc(t.title)+'</b><small>等待上游交付</small></span><em>查看 ›</em></button>';}).join('')||'<p class="lens-empty">暂无等待中的个人事项</p>')+'</section>' +
          '<section class="lens-group lens-impact"><div class="lens-title"><b>我影响的下游</b></div><div class="lens-people"><p>'+ (contentMine ? decided ? '内容已交接，下游正在推进' : '桌面设计与移动端校验等待林然的最终文案' : releaseMine ? '你负责变更决策与上线批准' : '宣传图支援交付后进入发布检查')+'</p></div></section>' +
          '<footer><button type="button" data-org-open>添加协作者</button><button type="button" data-map-evidence="records">项目记录</button></footer>' +
        '</aside>' +
      '</div>' +
    '</section>';
  }

  function sampleProjectNarrative(){var d=new Date(),remaining=4;while(d.getDay()===0||d.getDay()===6)d.setDate(d.getDate()+1);while(remaining--){do{d.setDate(d.getDate()+1);}while(d.getDay()===0||d.getDay()===6);}var due=d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate());return '我们计划为新客户准备一套产品培训材料。本次范围包括完整操作指南、培训课件、演示视频和常见问题清单，不包含产品功能开发。成功标准是全部材料内容准确、操作可复现，通过审核后交给客户成功团队。希望在 '+due+' 前完成，也就是 5 个工作日内交付。内容策划 Agent 整理指南、FAQ和视频脚本，现有页面设计 Agent 负责配图、课件排版和视频，最后由我审核。';}
  function creationHooks(p){return {render:function(){if(activeProject===p&&!view.hidden)render();},generate:function(){generateNewProjectPlan(p);},publish:function(){var button=view.querySelector('[data-new-plan-publish]');if(button)button.click();}};}
  function projectIntakeHtml(p) {
    var files = p.intakeFiles || [];
    return '<section class="project-map-page new-project-page project-intake-page" data-od-id="new-project-page"><div class="project-intake">' + window.ProjectCreation.stepperHtml(p) + '<header><small>新建项目 · 一段说明即可开始</small><h2>告诉我们这个项目要完成什么</h2><p>用自然语言描述目标、背景和协作要求；可以附上已有资料。先确认目标与任务，再由你指定人员、核对依赖，最后生成协作地图。</p></header><div class="project-intake__guide"><b>建议说清楚</b><span>要交付的结果</span><span>本次范围与不包含的内容</span><span>怎样算完成、期望时间</span><span>希望谁或哪些 Agent 参与</span></div><label class="project-intake__text"><span>项目说明</span><textarea data-project-narrative rows="8" placeholder="例如：我们计划举办一场客户共创沙龙，邀请重点客户讨论需求，月底前完成议题、邀请、会务和复盘。">' + esc(p.projectNarrative || '') + '</textarea></label><div class="project-intake__attachments"><div><b>补充资料</b><small>支持 TXT、Markdown、PDF、Word、图片。Demo 会读取文本文件内容；其他格式仅记录文件名，不解析正文。</small></div><label class="btn btn--ghost btn--sm">＋ 添加文件<input type="file" data-project-file multiple accept=".txt,.md,.pdf,.doc,.docx,.png,.jpg,.jpeg,.webp" hidden></label></div>' + (files.length ? '<ul class="project-intake__files">' + files.map(function (file, i) { return '<li><span>' + esc(file.name) + '</span><small>' + (file.text ? '文本已读取' : '已添加 · Demo 不解析正文') + '</small><button type="button" data-project-file-remove="' + i + '" aria-label="移除文件">×</button></li>'; }).join('') + '</ul>' : '<p class="project-intake__empty">还没有添加资料。你也可以只凭项目说明生成草案。</p>') + '<footer><button type="button" class="btn btn--ghost" data-project-sample>填入演示项目说明</button><button type="button" class="btn btn--ghost" data-creation-action="hold">保存草稿</button><button type="button" class="btn btn--primary" data-project-intake-submit>继续确认目标</button></footer><p class="project-intake__disclaimer">先保留阶段和大任务；每步可手动调整，也可以通过对话提出修改，确认后再应用。</p></div></section>';
  }
  function deriveProjectBrief(p) {
    var narrative = (p.projectNarrative || '').trim();
    var fileText = (p.intakeFiles || []).map(function (file) { return file.text || ''; }).join('\n');
    var combined = narrative + '\n' + fileText;
    var first = narrative.split(/[。！？\n]/)[0].trim();
    p.projectGoal = first.replace(/^我们(?:计划|希望|想要|要)/, '').slice(0, 100) || '新项目';
    var scope = combined.match(/(?:本次范围(?:只)?包括|范围包括|只做|主要包括|包含)([^。；\n]+)/);
    var success = combined.match(/(?:成功标准(?:是|为)?|验收标准(?:是|为)?|希望达到)([^。；\n]+)/);
    var isoDate = combined.match(/\b(20\d{2})[-/.年](\d{1,2})[-/.月](\d{1,2})日?\b/);
    p.projectBrief = { scope: scope ? scope[1].trim() : '', success: success ? success[1].trim() : '', due: isoDate ? isoDate[1] + '-' + pad2(isoDate[2]) + '-' + pad2(isoDate[3]) : '' };
  }
  function suggestedProjectName(p) {
    var text=p.projectNarrative||p.projectGoal||'';
    if(window.TrainingProject&&window.TrainingProject.matches(text))return '客户培训交付';
    if(/客户.*(?:共创|沙龙)|(?:共创|沙龙).*客户/.test(text))return '客户共创沙龙';
    if(/沙龙|线下活动|共创活动|研讨会|工作坊/.test(text))return /研讨会/.test(text)?'客户研讨会':/工作坊/.test(text)?'共创工作坊':'线下活动筹备';
    if(/官网|首页|网页|网站|落地页/.test(text))return /官网/.test(text)?'官网更新发布':/落地页/.test(text)?'落地页建设':'网站更新发布';
    return (p.projectGoal||'新项目').replace(/^(?:计划|希望|想要|完成|开展|举办|组织|推进|建立|搭建|制作|进行)+/,'').split(/[，,；;：:]/)[0].trim().slice(0,12)||'新项目';
  }
  function newProjectWorkState(p) {
    if (!p || !p.generatedPlan || p.generatedPlan.status !== 'published') return { actions: [], agentTasks: [], waiting: [], all: [] };
    var byNode = {}, nodes = p.generatedPlan.nodes || [], records = [];
    (p.workPackages || []).forEach(function (item) { (item.todos || []).forEach(function (todo) { if (todo.nodeId) byNode[todo.nodeId] = todo; }); });
    nodes.forEach(function (node) {
      var todo = byNode[node.id]; if (!todo) return;
      var blockedBy = (node.dependsOn || []).filter(function (id) { return !byNode[id] || !byNode[id].done; });
      var human=(p.members||[]).some(function(m){return m.id===node.ownerId;}),reviewing=todo.delivery&&todo.delivery.state==='review',mineReview=reviewing&&todo.delivery.reviewerId===p.currentUserId;
      records.push({ id: todo.id, createdAt: todo.createdAt, nodeId: node.id, projectId: p.id, planVersionId: todo.planVersionId, title: node.title, kind: human||mineReview ? 'action' : 'agent-task', ownerId: mineReview ? p.currentUserId : node.ownerId, status: todo.done ? 'done' : mineReview ? 'awaiting' : reviewing ? 'waiting' : todo.delivery && todo.delivery.state==='waiting' || blockedBy.length ? 'waiting' : todo.delivery && ['executing','checking','handoff'].indexOf(todo.delivery.state)>=0 ? 'doing' : node.ownerId === p.currentUserId ? 'awaiting' : 'doing', blockedBy: blockedBy, prerequisiteCount: (node.dependsOn || []).length, nextAction: mineReview ? '审阅成果并确认交付' : node.ownerId === p.currentUserId ? '确认交付与完成标准' : human ? '等待成员交付' : '等待 Agent 交付', output: node.output, acceptance: node.acceptance, dueAt: todo.due || '', source: todo.source });
    });
    return { actions: records.filter(function (item) { return item.kind === 'action' && item.status === 'awaiting'; }), agentTasks: records.filter(function (item) { return item.kind === 'agent-task' && item.status === 'doing'; }), waiting: records.filter(function (item) { return item.status === 'waiting'; }), all: records };
  }
  function mapRevisionDiff(before, after) {
    var oldById={}, nextById={}, changes=[], materialIds=[];
    before.forEach(function(node){oldById[node.id]=node;}); after.forEach(function(node){nextById[node.id]=node;});
    after.forEach(function(node){var old=oldById[node.id];if(!old){changes.push('新增「'+node.title+'」');materialIds.push(node.id);return;}
      var fields=[];if(old.title!==node.title)fields.push('名称');if(old.ownerId!==node.ownerId)fields.push('负责人');if(old.reviewerId!==node.reviewerId)fields.push('验收人');if(old.output!==node.output)fields.push('交付物');if(old.acceptance!==node.acceptance)fields.push('完成标准');if(JSON.stringify((old.dependsOn||[]).slice().sort())!==JSON.stringify((node.dependsOn||[]).slice().sort()))fields.push('依赖');
      if(fields.length)changes.push('修改「'+node.title+'」：'+fields.join('、'));
      if(fields.some(function(field){return field!=='名称';}))materialIds.push(node.id);
    });
    before.forEach(function(node){if(!nextById[node.id]){changes.push('移除「'+node.title+'」');materialIds.push(node.id);}});
    var affected=materialIds.slice(),expanded=true;
    while(expanded){expanded=false;after.forEach(function(node){if(affected.indexOf(node.id)<0&&(node.dependsOn||[]).some(function(id){return affected.indexOf(id)>=0;})){affected.push(node.id);expanded=true;}});}
    return {changes:changes,affectedIds:affected.filter(function(id){return !!nextById[id];}),layoutOnly:!changes.length};
  }
  function syncPublishedPlan(p) {
    var plan = p.generatedPlan, ids = plan.nodes.map(function (node) { return node.ownerId; });
    plan.nodes.forEach(function(node){if(node.reviewerId&&ids.indexOf(node.reviewerId)<0)ids.push(node.reviewerId);});
    (p.agentPool||[]).filter(function(person){return ids.indexOf(person.id)>=0&&person.type==='human';}).forEach(function(person){if(!(p.members||[]).some(function(m){return m.id===person.id;}))p.members.push({id:person.id,name:person.name,type:'human',role:person.desc||'项目协作者'});});
    var joining = (p.agentPool || []).filter(function (agent) { return ids.indexOf(agent.id) >= 0 && agent.type !== 'human'; });
    p.agents = (p.agents || []).concat(joining);
    p.agentPool = (p.agentPool || []).filter(function (agent) { return ids.indexOf(agent.id) < 0; });
    var oldGenerated = (p.workPackages || []).filter(function (item) { return item.generated; });
    var packages = plan.nodes.map(function (node) {
      var oldPackage = oldGenerated.filter(function (item) { return item.id === 'wp-' + node.id; })[0];
      var todo = oldPackage && oldPackage.todos && oldPackage.todos[0] || { id: 'wpt-' + node.id, done: false };
      if(!todo.createdAt)todo.createdAt=Date.now();
      todo.nodeId = node.id; todo.planVersionId = plan.id + '-v' + plan.version; todo.source = '项目说明 → 协作地图 v' + plan.version;
      if(p.creation)todo.context={goal:p.projectGoal,scope:p.projectBrief.scope,success:p.projectBrief.success,narrative:p.projectNarrative,inputNodeIds:(node.dependsOn||[]).slice(),attachments:(p.intakeFiles||[]).filter(function(file){return !!file.text;}).map(function(file){return {name:file.name,text:file.text};})};
      todo.title = node.title; todo.description = '交付：' + node.output + '。完成标准：' + node.acceptance;
      todo.assignee = node.ownerId; todo.reviewerId = node.reviewerId; todo.kind = (p.members||[]).some(function(m){return m.id===node.ownerId;}) ? 'action' : 'agent-task'; todo.due = node.dueAt || p.projectBrief.due || ''; todo.dependsOn = (node.dependsOn || []).slice();
      if (p.mapRevisionResetIds && p.mapRevisionResetIds.indexOf(node.id) >= 0) {
        todo.done = false;
        if(todo.delivery){todo.delivery.generation=(todo.delivery.generation||0)+1;todo.delivery.state='waiting';todo.delivery.started=false;todo.delivery.acceptedVersion=0;todo.status='waiting';(todo.delivery.versions||[]).forEach(function(version){version.state='superseded';});}
      }
      return { id: 'wp-' + node.id, title: node.title, generated: true, todos: [todo] };
    });
    p.workPackages = packages.concat((p.workPackages || []).filter(function (item) { return !item.generated; }));
    p.activePackageId = packages[0] && packages[0].id || null;
    p.mapRevisionResetIds = null;
    if(p.creation&&p.creation.phase==='published'&&window.ProjectExecution&&!p.execution)window.ProjectExecution.init(p);
  }
  function generateNewProjectPlan(p) {
    var sourceText = (p.projectNarrative || '') + ' ' + p.projectGoal + ' ' + (p.intakeFiles || []).map(function (file) { return file.text || ''; }).join(' ');
    var eventProject = /沙龙|线下活动|共创活动|研讨会|工作坊/.test(sourceText);
    var website = /官网|首页|网页|网站|落地页/.test(sourceText);
    var training = window.TrainingProject&&window.TrainingProject.matches(sourceText);
    var brief = p.projectBrief || {};
    var templates = training ? window.TrainingProject.templates() : eventProject ? [
      ['整理嘉宾名单与客户资料', '符合已确认范围的嘉宾名单、联系方式与客户背景资料', '名单来源可追溯、联系方式齐全，覆盖已确认客户范围', []],
      ['梳理客户议题', '客户痛点与讨论议题清单', '议题有客户来源，可供议程使用', [0]],
      ['拟定邀请与议程', '邀请文案与活动议程', '邀请对象、时间和议程经所有者核对', [1]],
      ['准备现场素材', '现场展示与讨论素材', '素材与已确认议题一致，可现场使用', [1]],
      ['核对报名与会务', '报名名单与会务检查结果', '嘉宾信息、场地与素材全部到位', [2, 3]],
      ['完成复盘与客户跟进', '需求清单和跟进责任人', brief.success ? '复盘结果满足「' + brief.success + '」' : '需求与责任人得到确认', [4]]
    ] : website ? [
      ['整理产品资料与发布素材', '本次发布所需的产品信息、品牌规范与现有素材', '资料覆盖已确认发布范围，版本及素材使用权限明确', []],
      ['确定首页内容', '首页内容与主标题', '内容符合项目目标', [0]],
      ['完成桌面页面', '桌面页面预览', '页面可按成功标准验收', [1]],
      ['适配移动端', '移动端首屏预览', '目标宽度下内容完整可读', [1]],
      ['执行发布检查', '检查结果', '必需输入到齐且检查通过', [2, 3]],
      ['确认交付', '负责人验收记录', brief.success ? '负责人按「' + brief.success + '」确认结果与交付版本' : '负责人确认结果与交付版本', [4]]
    ] : [
      ['汇集执行资料与关键输入', '执行所需的业务资料、数据和访问权限清单', '输入覆盖已确认范围，资料来源和使用权限明确', []],
      ['整理方案与关键输入', '可审阅的方案草稿', '关键输入及其来源可查看', [0]],
      ['完成核心交付物', '可验收的交付物', '交付物满足项目成功标准', [1]],
      ['验收与交付', '负责人验收记录', brief.success ? '负责人按「' + brief.success + '」确认结果与交付版本' : '负责人确认结果与交付版本', [2]]
    ];
    var ids = templates.map(function () { return 'node-' + (++seq); });
    p.generatedPlan = { id: 'plan-' + (++seq), version: 1, status: 'draft', source: '项目说明' + ((p.intakeFiles || []).length ? '与 ' + p.intakeFiles.length + ' 个附件' : '') + ' · 本地模板识别', approvedBy: '', nodes: templates.map(function (row, i) {
      var suggestedOwners = eventProject ? ['new-owner', 'new-research-agent', 'new-copy-agent', 'new-design-agent', 'new-owner', 'new-owner'] : website ? ['new-owner', 'new-copy-agent', 'new-design-agent', 'new-design-agent', 'new-test-agent', 'new-owner'] : ['new-owner', 'new-research-agent', 'new-copy-agent', 'new-owner'];
      return { id: ids[i], title: row[0], ownerId: row[4]||suggestedOwners[i], effortHours:row[5], output: row[1], acceptance: row[2], dependsOn: row[3].map(function (index) { return ids[index]; }) };
    }), events: [{ type: 'draft-generated', summary: '根据项目目标与简报生成可编辑草案 · 本地模板演示' }] };
  }
  function draftWorkflowGraphHtml(p) {
    var nodes=p.generatedPlan.nodes||[],edges=nodes.reduce(function(out,node){return out.concat((node.dependsOn||[]).map(function(id){return{from:id,to:node.id};}));},[]);
    var layout=workflowLayout(nodes,edges,220,124,90,34),paths=workflowPaths(layout,edges,220,124,'draft');
    var selected=nodes.filter(function(node){return node.id===p.selectedDraftNodeId;})[0]||nodes[0];
    if(selected)p.selectedDraftNodeId=selected.id;
    var agents=(p.agents||[]).concat(p.agentPool||[],(p.members||[]).filter(function(m){return m.id!=='new-owner';})).filter(function(m,i,all){return all.findIndex(function(x){return x.id===m.id;})===i;});
    var cards=nodes.map(function(node,i){var pos=layout.positions[node.id],owner=((agents.concat(p.members||[]).filter(function(agent){return agent.id===node.ownerId;})[0]||{}).name||'待指定');
      return '<article class="new-plan-node new-plan-node--graph'+(selected&&selected.id===node.id?' is-selected':'')+'" data-new-plan-node="'+esc(node.id)+'" data-new-plan-select="'+esc(node.id)+'" style="left:'+pos.x+'px;top:'+pos.y+'px"><span class="workflow-port workflow-port--in" data-workflow-in="'+esc(node.id)+'" title="终点：接收上游节点的连线"></span><span class="workflow-port workflow-port--out" data-workflow-out="'+esc(node.id)+'" title="起点：从这里拖动连线到下游节点"></span><div class="new-plan-node__top"><span>'+String(i+1).padStart(2,'0')+'</span><b>'+esc(node.title)+'</b><button type="button" data-new-plan-remove="'+esc(node.id)+'" class="workflow-node-delete" aria-label="删除节点" title="删除节点">'+icon('basic-delete-16.svg',16)+'</button></div><p>'+esc(owner)+'</p><small>'+esc(node.output)+'</small></article>';
    }).join('');
    var editor=selected?'<aside class="workflow-draft-editor" aria-label="编辑工作节点"><header><div><small>节点 '+String(nodes.indexOf(selected)+1).padStart(2,'0')+' / '+nodes.length+'</small><h4>'+esc(selected.title)+'</h4></div><button type="button" data-new-plan-remove="'+esc(selected.id)+'" class="workflow-node-delete workflow-node-delete--labeled" aria-label="删除当前节点" title="删除当前节点">'+icon('basic-delete-16.svg',16)+'<span>删除节点</span></button></header><div class="workflow-draft-editor__fields"><label>工作名<input data-new-plan-field="title" data-node-id="'+esc(selected.id)+'" value="'+esc(selected.title)+'"></label><label>负责人<select data-new-plan-field="ownerId" data-node-id="'+esc(selected.id)+'"><option value=""'+(!selected.ownerId?' selected':'')+'>待指定</option><option value="new-owner"'+(selected.ownerId==='new-owner'?' selected':'')+'>我</option>'+agents.map(function(agent){return'<option value="'+esc(agent.id)+'"'+(selected.ownerId===agent.id?' selected':'')+'>'+esc(agent.name)+'</option>';}).join('')+'</select></label><label>交付物<input data-new-plan-field="output" data-node-id="'+esc(selected.id)+'" value="'+esc(selected.output)+'"></label><label>完成标准<textarea data-new-plan-field="acceptance" data-node-id="'+esc(selected.id)+'" rows="3">'+esc(selected.acceptance)+'</textarea></label>'+window.ProjectCreation.reviewerFieldHtml(p,selected)+'<fieldset class="new-plan-node__deps"><legend>前置节点 · 连线依据</legend>'+nodes.filter(function(item){return item.id!==selected.id;}).map(function(item){return'<label><input type="checkbox" data-new-plan-dep="'+esc(item.id)+'" data-node-id="'+esc(selected.id)+'"'+((selected.dependsOn||[]).indexOf(item.id)>=0?' checked':'')+'>'+esc(item.title)+'</label>';}).join('')+'</fieldset></div><p>蓝色圆点为起点，橙色圆点为终点；可在地图上拖动连线。</p></aside>':'<aside class="workflow-draft-editor"><p>添加节点以开始编辑。</p></aside>';
    return '<div class="workflow-draft-workspace"><div class="workflow-viewport workflow-viewport--draft" data-workflow-viewport data-draft-workflow aria-label="待审阅协作地图与依赖关系"><div class="workflow-canvas workflow-canvas--draft" style="width:'+layout.width+'px;height:'+layout.height+'px;transform:translate('+(p.draftPanX||0)+'px,'+(p.draftPanY||0)+'px) scale('+(p.draftGraphScale||.85)+')"><svg width="'+layout.width+'" height="'+layout.height+'" aria-hidden="true"><defs><marker id="workflowArrow-draft" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10 Z"/></marker></defs><g data-workflow-paths>'+paths+'</g></svg>'+cards+'</div><div class="workflow-hint workflow-hint--editing"><i></i>蓝色起点 <i class="is-end"></i>橙色终点 <span>点击节点编辑 · 拖动标题移动 · 拖动空白处移动画布</span></div></div>'+editor+'</div>';
  }
  function newPlanFlowHtml(p) {
    if (!p.projectGoal) return '';
    var brief = p.projectBrief || {};
    var plan = p.generatedPlan;
    var briefHtml = '<details class="project-intake-summary"><summary>01 / 项目说明与生成依据 <span>查看说明</span></summary><div><p>' + esc(p.projectNarrative || p.projectGoal) + '</p><small>识别出的范围：' + esc(brief.scope || '待确认') + ' · 成功标准：' + esc(brief.success || '待确认') + ' · 目标日期：' + esc(brief.due || '待确认') + '</small><small>附件：' + ((p.intakeFiles || []).length ? (p.intakeFiles || []).map(function (file) { return esc(file.name); }).join('、') : '无') + '</small><button type="button" class="btn btn--ghost btn--sm" data-project-intake-edit>修改项目说明并重新生成</button></div></details>';
    if (!plan) return '<section class="new-plan-flow">' + briefHtml + '<div class="new-plan-actions"><span>本地演示将按目标生成可编辑的建议草案，不会启动 Agent。</span><button type="button" class="btn btn--primary btn--sm" data-new-plan-generate>生成协作地图草案</button></div></section>';
    if (plan.status === 'draft') return '<section class="new-plan-flow new-plan-flow--draft">' + briefHtml + '<div class="new-plan-head"><div><small>02 / 待审阅草案</small><h3>协作地图 v' + plan.version + '</h3><p>' + esc(plan.source) + '。节点与依赖连线已呈现，点击节点可在右侧编辑内容。</p></div><div><button type="button" class="btn btn--ghost btn--sm" data-draft-zoom="out" aria-label="缩小草案地图">−</button><button type="button" class="btn btn--ghost btn--sm" data-draft-zoom="fit">适应画布</button><button type="button" class="btn btn--ghost btn--sm" data-draft-zoom="in" aria-label="放大草案地图">＋</button><button type="button" class="btn btn--ghost btn--sm" data-new-plan-add>添加节点</button><button type="button" class="btn btn--primary btn--sm" data-new-plan-publish>审阅并发布 v1</button></div></div>' + draftWorkflowGraphHtml(p) + '<p class="new-plan-note">勾选或取消“前置节点”会更新连线。发布后保留同一依赖结构，并生成可执行待办。</p></section>';
    var nodes = plan.nodes || [];
    var nodeHtml = nodes.map(function (node, i) {
      var planTodos = (p.workPackages || []).reduce(function (out, item) { return out.concat(item.todos || []); }, []);
      var nodeTodo = planTodos.filter(function (todo) { return todo.nodeId === node.id; })[0];
      var ready = node.dependsOn.every(function (id) { var upstream = planTodos.filter(function (todo) { return todo.nodeId === id; })[0]; return upstream && upstream.done; });
      var state = nodeTodo && nodeTodo.done ? '已完成' : ready ? '可开始' : '等待上游';
      var previous = nodes.slice(0, i);
      return '<article class="new-plan-node" data-new-plan-node="' + esc(node.id) + '"><div class="new-plan-node__top"><span>' + String(i + 1).padStart(2, '0') + '</span><b>' + esc(node.title) + '</b>' + (plan.status === 'draft' ? '<button type="button" data-new-plan-remove="' + esc(node.id) + '" class="workflow-node-delete" aria-label="删除节点" title="删除节点">'+icon('basic-delete-16.svg',16)+'</button>' : '<em>' + state + '</em>') + '</div>' +
        (plan.status === 'draft' ? '<div class="new-plan-node__fields"><label>工作名<input data-new-plan-field="title" data-node-id="' + esc(node.id) + '" value="' + esc(node.title) + '"></label><label>负责人<select data-new-plan-field="ownerId" data-node-id="' + esc(node.id) + '"><option value="new-owner"' + (node.ownerId === 'new-owner' ? ' selected' : '') + '>我</option>' + (p.agents || []).concat(p.agentPool || []).map(function (agent) { return '<option value="' + esc(agent.id) + '"' + (node.ownerId === agent.id ? ' selected' : '') + '>' + esc(agent.name) + '</option>'; }).join('') + '</select></label><label>交付物<input data-new-plan-field="output" data-node-id="' + esc(node.id) + '" value="' + esc(node.output) + '"></label><label>完成标准<input data-new-plan-field="acceptance" data-node-id="' + esc(node.id) + '" value="' + esc(node.acceptance) + '"></label><fieldset class="new-plan-node__deps"><legend>前置节点</legend>' + (previous.length ? previous.map(function (item) { return '<label><input type="checkbox" data-new-plan-dep="' + esc(item.id) + '" data-node-id="' + esc(node.id) + '"' + (node.dependsOn.indexOf(item.id) >= 0 ? ' checked' : '') + '>' + esc(item.title) + '</label>'; }).join('') : '<small>无前置</small>') + '</fieldset></div>' : '<p>交付：' + esc(node.output) + ' · 完成标准：' + esc(node.acceptance) + '</p><small>来源：项目简报 · ' + (node.dependsOn.length ? '接续 ' + node.dependsOn.map(function (id) { var upstream = nodes.filter(function (item) { return item.id === id; })[0]; return upstream ? esc(upstream.title) : '已移除节点'; }).join('、') : '发布后可开始') + '</small>') + '</article>';
    }).join('');
    return '<section class="new-plan-flow">' + briefHtml + '<div class="new-plan-head"><div><small>02 / ' + (plan.status === 'draft' ? '待审阅草案' : '已发布版本') + '</small><h3>协作地图 v' + plan.version + '</h3><p>' + esc(plan.source) + '。节点按交付结果拆分，前置节点标明依赖关系。</p></div>' + (plan.status === 'draft' ? '<div><button type="button" class="btn btn--ghost btn--sm" data-new-plan-add>添加节点</button><button type="button" class="btn btn--primary btn--sm" data-new-plan-publish>审阅并发布 v1</button></div>' : '<span class="new-plan-published">你已确认并发布 · 本地演示</span>') + '</div><div class="new-plan-graph">' + nodeHtml + '</div>' + (plan.status === 'draft' ? '<p class="new-plan-note">发布前请检查负责人、交付物、完成标准和依赖。发布后才生成可执行待办。</p>' : '<p class="new-plan-note">已从地图节点生成项目工作包与待办；完成上游后，下游事项才会进入“需要我”。</p>') + '</section>';
  }

  function publishedMapEditorHtml(p) {
    var plan = p.generatedPlan;
    var preview=p.mapRevisionPreview,completed=(p.workPackages||[]).reduce(function(out,item){return out.concat(item.todos||[]);},[]).filter(function(todo){return preview&&preview.affectedIds.indexOf(todo.nodeId)>=0&&todo.done;});
    var previewHtml=preview?'<section class="map-revision-preview" aria-label="地图修订影响"><header><div><small>发布前确认</small><h4>地图 v'+(plan.version+1)+' 的变更与影响</h4></div><button type="button" data-new-map-preview-close aria-label="返回编辑">×</button></header><ul>'+preview.changes.map(function(change){return'<li>'+esc(change)+'</li>';}).join('')+'</ul><p>影响 '+preview.affectedIds.length+' 个当前或下游节点。'+(completed.length?completed.length+' 项原已完成工作将重新打开，等待按新要求验收。':'没有已完成工作需要重新验收。')+'</p><footer><button type="button" class="btn btn--ghost btn--sm" data-new-map-preview-close>继续编辑</button><button type="button" class="btn btn--primary btn--sm" data-new-map-confirm>确认发布 v'+(plan.version+1)+'</button></footer></section>':'';
    return '<section class="project-map-page new-project-page draft-project-page map-edit-page" data-od-id="new-project-page"><div class="new-plan-flow new-plan-flow--draft"><details class="project-intake-summary"><summary>项目说明与生成依据 <span>查看说明</span></summary><div><p>' + esc(p.projectNarrative || p.projectGoal) + '</p></div></details><div class="new-plan-head"><div><small>所有者编辑 · 已发布 v' + plan.version + '</small><h3>编辑协作地图</h3><p>调整节点与依赖后先查看影响，再发布新版本；只移动节点位置不会更改计划版本。</p></div><div><button type="button" class="btn btn--ghost btn--sm" data-draft-zoom="out">−</button><button type="button" class="btn btn--ghost btn--sm" data-draft-zoom="fit">适应画布</button><button type="button" class="btn btn--ghost btn--sm" data-draft-zoom="in">＋</button><button type="button" class="btn btn--ghost btn--sm" data-new-plan-add>添加节点</button><button type="button" class="btn btn--ghost btn--sm" data-new-map-cancel>返回地图</button><button type="button" class="btn btn--primary btn--sm" data-new-map-save>查看变更并保存</button></div></div>' + draftWorkflowGraphHtml(p) + '<p class="new-plan-note">你是项目所有者，可以调整节点和依赖。拖动右侧蓝点到目标节点左侧橙点，或点击连线移除依赖。</p>'+(window.ProjectCreation?window.ProjectCreation.chatHtml(p):'')+previewHtml+'</div></section>';
  }
  function publishedProjectHtml(p) {
    if (p.mapEditMode && canEditProjectMap(p)) return publishedMapEditorHtml(p);
    var plan = p.generatedPlan, planNodes = plan.nodes || [];
    var todos = (p.workPackages || []).reduce(function (out, item) { return out.concat(item.todos || []); }, []);
    var byNode = {}, nodeById = {}, selected = p.selectedGeneratedNodeId || null;
    todos.forEach(function (todo) { if (todo.nodeId) byNode[todo.nodeId] = todo; });
    planNodes.forEach(function (node) { nodeById[node.id] = node; });
    function ready(node) { return !(byNode[node.id]&&byNode[node.id].delivery&&byNode[node.id].delivery.state==='waiting') && (node.dependsOn || []).every(function (id) { return byNode[id] && byNode[id].done; }); }
    var graphNodes = planNodes.map(function (node) {
      var todo = byNode[node.id], done = !!(todo && todo.done), canStart = ready(node), mine = node.ownerId === p.currentUserId;
      var owner = ((p.agents || []).concat(p.members || []).filter(function (person) { return person.id === node.ownerId; })[0] || {}).name || '待指定';
      return { id: node.id, title: node.title, who: owner, cls: done ? 'done' : canStart ? mine ? 'mine' : 'active' : 'waiting', state: window.ProjectExecution && window.ProjectExecution.status(p,todo) || (done ? '已完成' : canStart ? mine ? '需要我' : '可执行' : '等待上游'), progress: done ? '1/1' : '0/1', mapPosition: node.mapPosition, animateNew: !!node.meetingId && Date.now() < (p.meetingMapHighlightUntil || 0) };
    });
    var edges = planNodes.reduce(function (out, node) { return out.concat((node.dependsOn || []).map(function (id) { return { from: id, to: node.id }; })); }, []);
    var current = nodeById[selected], currentTodo = byNode[selected], currentGraph = graphNodes.filter(function (node) { return node.id === selected; })[0];
    var needMine = graphNodes.filter(function (node) { return node.cls === 'mine'; });
    var doneCount = graphNodes.filter(function (node) { return node.cls === 'done'; }).length;
    var next = needMine[0] || graphNodes.filter(function (node) { return node.cls === 'active'; })[0] || graphNodes.filter(function (node) { return node.cls === 'waiting'; })[0];
    return '<section class="project-map-page new-project-page map-focused workflow-project-page' + (p.mapOverviewOpen ? ' is-overview-open' : '') + (p.mapPersonalOpen ? ' is-personal-open' : '') + '" data-od-id="new-project-page">' +
      (window.ProjectCreation?window.ProjectCreation.followUpHtml(p):'') +
      '<details class="demo-plan-record"><summary>协作地图 v' + plan.version + ' · ' + esc(plan.approvedBy || '项目负责人') + ' 已发布 <span>查看生成依据与版本</span></summary><div><p><b>原始说明：</b>' + esc(p.projectNarrative || p.projectGoal) + '</p><p><b>识别结果：</b>范围：' + esc(p.projectBrief.scope || '待确认') + '；成功标准：' + esc(p.projectBrief.success || '待确认') + '；目标日期：' + esc(p.projectBrief.due || '待确认') + '</p><p><b>附件：</b>' + ((p.intakeFiles || []).length ? (p.intakeFiles || []).map(function (file) { return esc(file.name); }).join('、') : '无') + '</p><p><b>生成与确认：</b>' + esc(plan.source) + '；项目负责人审阅后发布。人的节点形成行动，Agent 节点形成执行任务。</p>' + (plan.history || []).map(function (entry) { return '<p><b>v' + entry.version + '：</b>' + esc(entry.summary) + '</p>'; }).join('') + '</div></details>' +
      '<header class="project-map-status"><div class="map-status-goal"><small>共同目标</small><b>' + esc(p.projectGoal) + '</b><span>' + esc(p.projectBrief.success || '成功标准待确认') + '</span></div><div><small>当前阶段</small><b>执行中</b><span>' + planNodes.length + ' 个工作节点</span></div><div><small>项目进展</small><b>' + doneCount + '/' + planNodes.length + ' 已完成</b><span>' + needMine.length + ' 项需要我</span></div><div><small>下一步</small><b>' + esc(next ? next.title : '全部已完成') + '</b><span>' + esc(next ? next.state : '等待最终归档') + '</span></div></header>' +
        '<div class="project-map-layout"><section class="project-map-card"><header><div><small>' + esc(p.name) + ' · 编排流程 v' + plan.version + '</small><h2>协作地图</h2></div><div class="map-card-actions"><button type="button" data-workflow-arrange title="自动排列节点" aria-label="自动排列节点"><img src="./assets/icons/basic-switch-item-16.svg" width="16" height="16" alt=""></button><button type="button" data-workflow-zoom="out" aria-label="缩小协作地图">−</button><button type="button" data-workflow-zoom="fit">适应画布</button><button type="button" data-workflow-zoom="in" aria-label="放大协作地图">＋</button><button type="button" data-workflow-focus>定位当前</button>' + (canEditProjectMap(p) ? '<button type="button" data-new-map-edit>编辑地图</button>' : '') + '<button type="button" data-map-toggle="personal" aria-expanded="' + !!p.mapPersonalOpen + '">与我有关</button></div></header>' +
      '<div class="project-map-canvas workflow-map-canvas">' + workflowGraphBody(graphNodes, edges, selected, 'new', p.mapGraphScale, p.mapPanX, p.mapPanY, p.selectedWorkflowEdge, workflowEdgeInfoHtml(p, 'new', planNodes)) +
      (current ? '<article class="workflow-inspector' + (graphNodes.findIndex(function (node) { return node.id === selected; }) >= Math.ceil(graphNodes.length / 2) ? ' is-left' : '') + '" aria-label="' + esc(current.title) + '节点详情"><header><div><small>' + (current.ownerId === p.currentUserId ? '人的行动' : 'Agent 执行任务') + ' · ' + esc(currentGraph.state) + '</small><h3>' + esc(current.title) + '</h3></div><button type="button" data-new-map-close aria-label="关闭节点详情">×</button></header><div class="workflow-inspector__grid"><div><small>负责人</small><b>' + esc(currentGraph.who) + '</b></div><div><small>前置条件</small><p>' + ((current.dependsOn || []).length ? current.dependsOn.map(function (id) { return esc(nodeById[id] ? nodeById[id].title : '已移除节点') + (byNode[id] && byNode[id].done ? ' ✓' : ' · 待完成'); }).join('；') : '无前置，可直接开始') + '</p></div><div><small>交付物</small><p>' + esc(current.output) + '</p></div><div><small>完成标准</small><p>' + esc(current.acceptance) + '</p></div></div><footer><span>来源：项目说明 → 协作地图 v' + plan.version + ' → ' + (current.ownerId === p.currentUserId ? '人的行动' : 'Agent 任务') + '</span>' + (currentTodo && current.ownerId === p.currentUserId ? '<button type="button" class="btn btn--primary btn--sm" data-new-action-node="' + esc(current.id) + '">查看待办详情</button>' : currentTodo && !currentTodo.done && ready(current) ? '<button type="button" class="btn btn--primary btn--sm" data-new-map-complete="' + esc(currentTodo.id) + '">模拟 Agent 交付</button>' : currentTodo && currentTodo.done ? '<b>✓ 已完成</b>' : '<b>等待上游完成</b>') + '</footer></article>' : '') +
        '</div></section><aside class="personal-project-lens"><header><div><small>与我有关</small><h2>我的项目事项</h2></div><span>' + needMine.length + ' 项当前关注</span></header><section class="lens-group lens-need"><div class="lens-title"><b>需要我</b><span>' + needMine.length + '</span></div>' + (needMine.length ? needMine.map(function (node) { return '<button type="button" data-new-action-node="' + esc(node.id) + '"><i></i><span><b>' + esc(node.title) + '</b><small>上游已就绪 · 可处理</small></span><em>查看 ›</em></button>'; }).join('') : '<p class="lens-empty">当前没有需要你处理的事项</p>') + '</section><section class="lens-group"><div class="lens-title"><b>我在等待</b></div>' + (graphNodes.filter(function (node) { return node.cls === 'waiting' && nodeById[node.id].ownerId === p.currentUserId; }).map(function (node) { return '<button type="button" data-new-map-node="' + esc(node.id) + '"><i class="future-dot"></i><span><b>' + esc(node.title) + '</b><small>等待前置节点</small></span><em>查看 ›</em></button>'; }).join('') || '<p class="lens-empty">暂无等待中的个人事项</p>') + '</section></aside></div></section>';
  }

  function freshProjectHtml(p) {
    if(p.creation&&p.creation.phase==='intake')return window.ProjectCreation.initialHtml(p);
    if(p.creation&&p.creation.phase==='analyzing')return window.ProjectCreation.processHtml(p);
    if(p.creation&&p.creation.phase==='clarify')return window.ProjectCreation.clarifyHtml(p);
    if (p.generatedPlan && p.generatedPlan.status === 'published') return p.creation&&p.creation.historyOpen?window.ProjectCreation.historyPageHtml(p):publishedProjectHtml(p);
    if (p.creation && p.creation.mode==='steps' && p.generatedPlan && p.creation.phase!=='intake') return window.ProjectCreation.stageHtml(p,function(){return draftWorkflowGraphHtml(p);});
    if (p.generatedPlan && p.generatedPlan.status === 'draft') return '<section class="project-map-page new-project-page draft-project-page" data-od-id="new-project-page">' + (p.creation?window.ProjectCreation.reviewHtml(p):'') + '<details class="creation-advanced" data-creation-project="'+esc(p.id)+'"'+(p.creation&&p.creation.mapExpanded?' open':'')+'><summary>查看与调整协作地图 · 高级编辑</summary>' + newPlanFlowHtml(p) + '</details></section>';
    if (!p.generatedPlan) return projectIntakeHtml(p);
    var packages = p.workPackages || [];
    var selected = packages.filter(function (item) { return item.id === p.activePackageId; })[0] || packages[0];
    var allTodos = packages.reduce(function (out, item) { return out.concat(item.todos || []); }, []);
    var openTodos = allTodos.filter(function (item) { return !item.done; });
    var myTodos = openTodos.filter(function (item) {
      if (item.assignee !== 'new-owner') return false;
      return !(item.dependsOn || []).some(function (id) { var upstream = allTodos.filter(function (other) { return other.nodeId === id; })[0]; return !upstream || !upstream.done; });
    });
    var completed = allTodos.length - openTodos.length;
    var goalReady = !!p.projectGoal;
    var nextStep = !goalReady ? '定义共同目标' : !p.generatedPlan ? '生成协作地图草案' : p.generatedPlan.status === 'draft' ? '审阅并发布协作计划' : !allTodos.length ? '为工作包添加待办' : '推进当前待办';
    var packageCards = packages.map(function (item, i) {
      var total = (item.todos || []).length;
      var done = (item.todos || []).filter(function (todo) { return todo.done; }).length;
      return '<button type="button" class="new-package-card' + (selected && selected.id === item.id ? ' is-selected' : '') + '" data-new-package="' + esc(item.id) + '"><small>' + String(i + 1).padStart(2, '0') + ' · 工作包</small><b>' + esc(item.title) + '</b><span>' + (item.generated ? '来源：地图 v1' : '手动创建') + ' <em>' + done + '/' + total + ' 待办</em></span></button>';
    }).join('');
    var selectedTodos = selected ? (selected.todos || []) : [];
    var activeTodo = selectedTodos.filter(function (item) { return item.id === p.activeNewTodoId; })[0];
    var assigneeOptions = [{ id: '', name: '未指定' }].concat(p.members || [], p.agents || []).map(function (member) { return '<option value="' + esc(member.id) + '"' + (activeTodo && activeTodo.assignee === member.id ? ' selected' : '') + '>' + esc(member.name) + '</option>'; }).join('');
return '<section class="project-map-page new-project-page map-focused workflow-project-page' + (p.mapOverviewOpen ? ' is-overview-open' : '') + (p.mapPersonalOpen ? ' is-personal-open' : '') + '" data-od-id="new-project-page">' +
      '<header class="project-map-status">' +
        '<div class="map-status-goal"><small>共同目标</small><b>' + esc(p.projectGoal || '待定义') + '</b><span>' + (goalReady ? '所有协作者以此为共同方向' : '先说清楚要达成什么') + '</span></div>' +
        '<div><small>当前阶段</small><b>' + (p.generatedPlan && p.generatedPlan.status === 'published' ? '执行中' : '规划中') + '</b><span>' + packages.length + ' 个工作包</span></div>' +
        '<div><small>项目健康</small><b>' + (goalReady ? '待组织协作' : '等待目标') + '</b><span>' + completed + '/' + allTodos.length + ' 项待办完成</span></div>' +
        '<div><small>下一步</small><b>' + nextStep + '</b><span>由你开始</span></div>' +
      '</header>' +
      newPlanFlowHtml(p) +
      '<div class="project-map-layout">' +
        '<section class="project-map-card"><header><div><small>' + esc(p.name) + '</small><h2>' + (p.generatedPlan && p.generatedPlan.status === 'published' ? '执行工作包' : '手动搭建工作包') + '</h2></div><div class="map-card-actions"><button type="button" data-map-toggle="personal" aria-expanded="' + !!p.mapPersonalOpen + '">与我有关</button><button type="button" data-org-open>添加协作者</button></div></header>' +
          '<div class="new-map-canvas">' +
            (!goalReady ? '<div class="new-map-empty"><span>01 / 先达成共识</span><h3>这个项目要共同完成什么？</h3><p>用一句话描述结果。明确目标后，再拆解工作包和具体待办。</p><div class="new-map-form"><input id="newProjectGoal" maxlength="100" placeholder="例如：让新客户在 10 秒内理解产品价值" aria-label="项目目标"><button type="button" class="btn btn--primary btn--sm" data-new-goal-save>确定目标</button></div></div>' :
              '<div class="new-map-goal"><span>共同目标</span><b>' + esc(p.projectGoal) + '</b>' + (p.generatedPlan && p.generatedPlan.status === 'published' ? '' : '<button type="button" data-new-goal-edit>编辑</button>') + '</div>' +
              '<div class="new-package-list">' + (packageCards || '<div class="new-package-placeholder">还没有工作包。可生成地图草案，或手动添加工作包。</div>') + '</div>' +
              (p.generatedPlan && p.generatedPlan.status === 'published' ? '' : '<div class="new-map-form"><input id="newPackageTitle" maxlength="60" placeholder="添加工作包，例如：首页内容定稿" aria-label="工作包名称"><button type="button" class="btn btn--ghost btn--sm" data-new-package-add>添加工作包</button></div>') +
              (selected ? '<div class="new-package-detail"><div><small>当前工作包</small><h3>' + esc(selected.title) + '</h3><p>具体待办只在选中工作包后展开。</p></div><div class="new-package-detail__todos"><b>待办 · ' + selectedTodos.length + '</b>' +
                (selectedTodos.length ? '<ul>' + selectedTodos.map(function (todo) { return '<li><button type="button" class="new-todo-toggle' + (todo.done ? ' is-done' : '') + '" data-new-todo-toggle="' + esc(todo.id) + '" aria-label="' + (todo.done ? '标记未完成' : '标记完成') + '">' + (todo.done ? '✓' : '') + '</button><button type="button" class="new-todo-title' + (todo.done ? ' is-done' : '') + '" data-new-todo-open="' + esc(todo.id) + '">' + esc(todo.title) + '<small>查看详情 ›</small></button></li>'; }).join('') + '</ul>' : '<p>还没有待办</p>') +
                (p.generatedPlan && p.generatedPlan.status === 'published' ? '' : '<div class="new-map-form"><input id="newTodoTitle" maxlength="60" placeholder="添加一条具体待办" aria-label="待办名称"><button type="button" class="btn btn--ghost btn--sm" data-new-todo-add>添加</button></div>') +
                (activeTodo ? '<section class="new-todo-detail" aria-label="待办详情"><header><b>待办详情</b><button type="button" data-new-todo-close aria-label="关闭待办详情">×</button></header>' + (activeTodo.nodeId ? '<p class="new-todo-origin">来源：项目简报 → 协作地图 v1 → ' + esc(selected.title) + (activeTodo.dependsOn && activeTodo.dependsOn.length ? ' · 前置节点 ' + activeTodo.dependsOn.map(function (id) { var node = p.generatedPlan.nodes.filter(function (item) { return item.id === id; })[0]; return node ? esc(node.title) : '已移除'; }).join('、') : ' · 无前置') + '</p>' : '') + '<label>标题<input data-new-todo-title maxlength="60" value="' + esc(activeTodo.title) + '"' + (activeTodo.nodeId ? ' disabled' : '') + '></label><label>具体要求<textarea data-new-todo-description rows="3" placeholder="写明完成标准和相关背景"' + (activeTodo.nodeId ? ' disabled' : '') + '>' + esc(activeTodo.description || '') + '</textarea></label><div class="new-todo-detail__fields"><label>负责人<select data-new-todo-assignee' + (activeTodo.nodeId ? ' disabled' : '') + '>' + assigneeOptions + '</select></label><label>截止日期<input type="date" data-new-todo-due value="' + esc(activeTodo.due || '') + '"' + (activeTodo.nodeId ? ' disabled' : '') + '></label></div><div class="new-todo-detail__foot"><span>状态：' + (activeTodo.done ? '已完成' : '待处理') + '</span>' + (activeTodo.nodeId ? '<span>已发布计划中的字段需在新版本修改</span>' : '<button type="button" class="btn btn--primary btn--sm" data-new-todo-save>保存详情</button>') + '</div></section>' : '') + '</div></div>' : '')
            ) +
          '</div>' +
        '</section>' +
        '<aside class="personal-project-lens"><header><div><small>与我有关</small><h2>我的项目事项</h2></div><span>' + myTodos.length + ' 项当前关注</span></header>' +
          '<section class="lens-group lens-need"><div class="lens-title"><b>需要我</b><span>' + myTodos.length + '</span></div>' +
            (myTodos.length ? myTodos.map(function (todo) { return '<button type="button" data-new-todo-focus="' + esc(todo.id) + '"><i></i><span><b>' + esc(todo.title) + '</b><small>由你负责 · 待推进</small></span><em>查看 ›</em></button>'; }).join('') : '<p class="lens-empty">' + nextStep + '</p>') + '</section>' +
          '<section class="lens-group"><div class="lens-title"><b>我在等待</b><span>0</span></div><p class="lens-empty">协作开始后显示交接与依赖</p></section>' +
          '<section class="lens-group"><div class="lens-title"><b>即将轮到我</b><span>0</span></div><p class="lens-empty">工作包形成后显示下一步</p></section>' +
          '<section class="lens-group lens-impact"><div class="lens-title"><b>我阻塞了谁</b><span>0</span></div><p class="lens-empty">暂无受你阻塞的协作者</p></section>' +
        '</aside>' +
      '</div>' +
    '</section>';
  }

  function projectPrimaryTabsHtml(p) {
    var current = p.projectPageTab || 'map';
    var tabs = [
      { id: 'map', label: '协作地图' },
      { id: 'results', label: '项目成果' },
      { id: 'members', label: '项目成员' }
    ];
    return '<nav class="project-primary-tabs" role="tablist" aria-label="项目页面" data-project-page-tabs>' + tabs.map(function (tab) {
      var selected = current === tab.id;
      return '<button type="button" role="tab" data-project-page-tab="' + tab.id + '" aria-selected="' + selected + '" class="' + (selected ? 'is-active' : '') + '">' + tab.label + '</button>';
    }).join('') + '</nav>';
  }

  function projectOverviewPageHtml(p) {
    var brief = p.brief || p.projectBrief || {};
    var todos = (p.todos || []).slice();
    var generatedTodos = !todos.length && !!p.workPackages;
    if (generatedTodos) todos = p.workPackages.reduce(function (out, item) { return out.concat(item.todos || []); }, []);
    var done = todos.filter(function (item) { return item.status === 'done' || item.done; }).length;
    var doing = todos.filter(function (item) { return item.status === 'doing'; }).length;
    var waiting = todos.filter(function (item) { return item.status !== 'done' && !item.done && item.status !== 'doing' && item.status !== 'cancelled'; }).length;
    var total = todos.length;
    var progress = total ? Math.round(done / total * 100) : 0;
    var healthy = p.demoDecision || waiting === 0;
    var goal = brief.goal || p.projectGoal || p.desc || '暂未补充项目目标';
    var success = brief.success || p.projectBrief && p.projectBrief.success || '暂未设置完成标准';
    var due = p.releaseDate || p.projectBrief && p.projectBrief.due || '暂未设置关键交付时间';
    var majorChanges = (p.majorChanges || []).concat((p.events || []).filter(function (event) {
      return event.type === 'major-change' || event.type === 'plan-revised';
    }), (p.generatedPlan && p.generatedPlan.events || []).filter(function (event) {
      return event.type === 'major-change' || event.type === 'plan-revised';
    }));
    var majorChangeHtml = majorChanges.length ? '<ul class="project-major-change-list">' + majorChanges.map(function (change) {
      return '<li>' + esc(change.summary || change.title || '') + '</li>';
    }).join('') + '</ul>' : '';
    return '<section class="project-overview-page" role="tabpanel" aria-label="项目概览">' +
      '<header class="project-page-intro"><div><span>PROJECT OVERVIEW</span><h2>项目概览</h2><p>聚焦目标、完成标准与关键交付信号。</p></div><div class="project-health ' + (healthy ? 'is-healthy' : 'is-attention') + '"><i></i><span><small>总体状态</small><b>' + (healthy ? '正常推进' : '需要关注') + '</b></span></div></header>' +
      '<div class="project-overview-grid"><article class="project-overview-card project-overview-card--wide"><small>目标</small><h3>' + esc(goal) + '</h3><p>' + esc(brief.scope || p.bg || '围绕当前项目范围持续推进。') + '</p></article>' +
      '<article class="project-overview-card project-overview-card--deviation"><small>重大变更</small>' + majorChangeHtml + '</article>' +
      '<article class="project-overview-card project-overview-card--standard"><small>完成标准</small><h3>' + esc(success) + '</h3><p>所有成果以已确认标准作为验收依据。</p></article>' +
      '<article class="project-overview-card project-overview-card--delivery"><small>关键交付时间</small><h3 class="od-nowrap">' + esc(due) + '</h3><p>下一关键里程碑与交付窗口。</p></article>' +
      '<article class="project-overview-card project-overview-card--progress"><div><small>总体状态</small><h3>' + done + ' / ' + total + ' 项已完成</h3></div><div class="project-progress" aria-label="完成 ' + progress + '%"><span><i style="width:' + progress + '%"></i></span><b>' + progress + '%</b></div><p>' + doing + ' 项进行中 · ' + waiting + ' 项等待处理</p></article></div></section>';
  }

  function projectResultsPageHtml(p) {
    var deliveries = window.FileRegistry.deliveries(p), approved = deliveries.filter(function(d){return d.status === '已通过';}).length;
    var complete = p.execution && /^(completed|archived)$/.test(p.execution.phase);
    var mode = p.resultFileMode || 'delivery';
    var people = (p.members || []).concat(p.agents || []);
    function name(id){return (people.find(function(m){return m.id===id;}) || {}).name || '项目负责人';}
    function row(f, subtitle, status, version){var meta=subtitle+' · '+(f.time || '时间未记录');return '<button type="button" class="project-asset-card" data-asset-open="'+esc(f.id)+'"><span class="project-asset-card__icon">'+icon(assetIcon(f),36)+'</span><span class="project-asset-card__main"><span class="results-file-title"><b title="'+esc(f.name)+'">'+esc(f.name)+'</b>'+(version?'<span class="results-file-version">v'+esc(version)+'</span>':'')+'</span><small title="'+esc(meta)+'">'+esc(meta)+'</small></span><span class="project-asset-card__status" data-result-status="'+esc(status)+'">'+esc(status)+'</span></button>';}
    var references = window.FileRegistry.references(p);
    var content = mode==='reference' ? references.map(function(f){return row(f,'项目参考资料','参考资料');}).join('') : deliveries.map(function(d){
      var f=d.file, receiverPeople=d.receivers.map(function(t){return people.find(function(m){return m.id===t.assignee;});}).filter(function(m,i,a){return m&&a.findIndex(function(x){return x&&x.id===m.id;})===i;}), receiver=receiverPeople.map(function(m){return m.name;}).join('、') || '项目负责人';
      var receiverHtml=receiverPeople.length?receiverPeople.map(function(m,i){return (i?'、':'')+'<span class="results-formal-receiver__person">'+workflowOwnerAvatar(m.name)+'<span>'+esc(m.name)+'</span></span>';}).join(''):'<span class="results-formal-receiver__person">'+workflowOwnerAvatar(receiver)+'<span>'+esc(receiver)+'</span></span>';
      var author=f.author || d.source && name(d.source.assignee) || '项目成员';
      var displayName=String(f.name).replace(/\s*·\s*v\d+(?=\.[^.]+$)/i,'');
      var html='<button type="button" class="results-formal-preview" data-asset-open="'+esc(f.id)+'" aria-label="预览 '+esc(f.name)+'"><span class="project-asset-card__icon">'+icon(assetIcon(f),36)+'</span><span class="results-formal-info"><span class="results-file-title"><b title="'+esc(f.name)+'">'+esc(displayName)+'</b><span class="results-file-version">v'+esc(f.deliveryVersion || 1)+'</span></span><span class="results-formal-author">'+workflowOwnerAvatar(author)+'<span>'+esc(author)+'</span><time>'+esc(f.time || '时间未记录')+'</time></span><span class="results-formal-receiver" title="'+esc(receiver)+'">接收方：'+receiverHtml+'</span></span></button><div class="results-formal-side"><span class="project-asset-card__status">'+esc(d.status)+'</span>'+(d.source?'<button class="results-formal-source" type="button" data-pulse-todo="'+esc(d.source.id)+'" title="来源任务：'+esc(d.source.title)+'">'+icon('basic-file-management-16.svg',14)+'<span>来源任务：'+esc(d.source.title)+'</span></button>':'')+'</div>';
      if(d.versions.length>1)html+='<details class="results-formal-history"><summary>历史版本 · '+(d.versions.length-1)+'</summary>'+d.versions.slice(1).map(function(v){return row(v,v.author || '正式交付','历史版本',v.deliveryVersion);}).join('')+'</details>';
      return '<article class="results-delivery results-formal-card" data-result-status="'+esc(d.status)+'">'+html+'</article>';
    }).join('');
    return '<section class="project-results-page" role="tabpanel" aria-label="项目成果"><header class="results-header"><div class="results-header__summary"><div class="results-header__title"><h2>项目成果</h2><span class="results-header__status">'+(complete?'已完成':'交付中')+'</span></div><p>'+deliveries.length+' 项正式成果 · '+approved+' 项已通过 · '+(deliveries.length-approved)+' 项待验收</p></div><div class="project-assets__filters" role="group" aria-label="成果分类"><button type="button" data-result-mode="delivery" aria-pressed="'+(mode==='delivery')+'" class="'+(mode==='delivery'?'is-active':'')+'">正式成果 <span>'+deliveries.length+'</span></button><button type="button" data-result-mode="reference" aria-pressed="'+(mode==='reference')+'" class="'+(mode==='reference'?'is-active':'')+'">参考资料 <span>'+references.length+'</span></button></div></header><div class="results-deliveries">'+(content || '<div class="project-assets__empty">'+(mode==='delivery'?'暂无正式交付成果':'暂无参考资料')+'</div>')+'</div></section>';
  }

  function projectMembersPageHtml(p) {
    var humans = p.members || [];
    var agents = p.agents || [];
    return '<section class="project-members-page" role="tabpanel" aria-label="项目成员">' +
      '<header class="project-page-intro"><div><h2>项目成员</h2><p>成员、协作 Agent 与访问权限</p></div>' +
      '<button class="btn btn--primary btn--sm" type="button" data-invite>' + icon('basic-plus-16.svg', 13) + '邀请成员</button></header>' +
      '<div class="project-members-layout"><section><div class="project-member-hub__section-head"><h3>成员</h3><span>' + humans.length + '</span></div><div class="project-member-hub__list">' + humans.map(projectMemberCompactRow).join('') + '</div></section>' +
      '<section><div class="project-member-hub__section-head"><h3>协作 Agent</h3><span>' + agents.length + '</span></div><div class="project-member-hub__list">' + agents.map(projectMemberCompactRow).join('') + '</div></section></div></section>';
  }

  function projectMapWithOverviewHtml(p) {
    var map = p.demoV2 ? projectMapExperienceHtml(p) : freshProjectHtml(p);
    if(p.newExperience&&(!p.generatedPlan||p.generatedPlan.status!=='published'))return '<div class="project-map-with-overview">'+map+'</div>';
    var overview =
      '<details class="project-overview-disclosure"><summary><span><b>项目概览</b></span><i aria-hidden="true"></i></summary>' +
      '<div class="project-overview-disclosure__body">' + projectOverviewPageHtml(p) + '</div></details>';
    var lensIndex = map.indexOf('<aside class="personal-project-lens"');
    if (lensIndex >= 0) map = map.slice(0, lensIndex) + overview + map.slice(lensIndex);
    else map += overview;
    if(window.ProjectExecution)map=map.replace('<h2>协作地图</h2>','<h2 class="execution-map-title">协作地图'+window.ProjectExecution.progressLabel(p)+'</h2>');
    return '<div class="project-map-with-overview">' + map + '</div>';
  }

  function projectTabbedExperienceHtml(p) {
    if(p.newExperience&&(!p.generatedPlan||p.generatedPlan.status!=='published'))return freshProjectHtml(p);
    var current = p.projectPageTab || 'map';
    var body = current === 'results' ? projectResultsPageHtml(p) : current === 'members' ? projectMembersPageHtml(p) : projectMapWithOverviewHtml(p);
    return '<section class="project-tabbed-experience" data-project-experience>' + projectPrimaryTabsHtml(p) + '<div class="project-tabbed-experience__body">' + body + '</div></section>';
  }

  function clearProjectHeaderTabs() {
    var topbar = document.querySelector('.topbar');
    var mounted = topbar && topbar.querySelector('[data-project-page-tabs]');
    if (mounted) mounted.remove();
    if (topbar) topbar.classList.remove('has-project-tabs');
  }

  function mountProjectHeaderTabs() {
    var topbar = document.querySelector('.topbar');
    var actions = topbar && topbar.querySelector('.topbar__actions');
    var tabs = view && (view.querySelector('[data-project-page-tabs]') || view.querySelector('.project-task-index > .project-task-types'));
    if (!topbar || !actions || !tabs) return;
    if(tabs.classList.contains('project-task-types')){
      tabs.classList.remove('project-task-types');tabs.classList.add('project-primary-tabs');tabs.setAttribute('data-project-page-tabs','');tabs.setAttribute('role','tablist');
      tabs.querySelectorAll('[data-task-type]').forEach(function(button){
        var selected=button.classList.contains('is-active');button.setAttribute('role','tab');button.setAttribute('aria-selected',String(selected));button.tabIndex=selected?0:-1;
        button.addEventListener('click',function(){if(!activeProject)return;var type=button.getAttribute('data-task-type');activeProject.taskListType=type;activeProject.taskListFilter='all';render();var selectedTab=document.querySelector('.topbar [data-task-type="'+type+'"]');if(selectedTab)selectedTab.focus({preventScroll:true});});
      });
      tabs.addEventListener('keydown',function(e){var button=e.target.closest('[data-task-type]');if(!button||['ArrowLeft','ArrowRight','Home','End'].indexOf(e.key)<0)return;e.preventDefault();var buttons=Array.from(tabs.querySelectorAll('[data-task-type]')),index=buttons.indexOf(button);index=e.key==='Home'?0:e.key==='End'?buttons.length-1:(index+(e.key==='ArrowRight'?1:buttons.length-1))%buttons.length;buttons[index].click();});
    }
    tabs.classList.add('is-in-topbar');
    tabs.querySelectorAll('[data-project-page-tab]').forEach(function (button) {
      button.addEventListener('click', function () {
        if (!activeProject) return;
        activeProject.projectPageTab = button.getAttribute('data-project-page-tab') || 'map';
        activeProject.assetPageOpen = false;
        activeProject.taskIndexOpen = false;
        render();
      });
    });
    topbar.insertBefore(tabs, actions);
    topbar.classList.add('has-project-tabs');
  }

  function projectUtilityPanelHtml(p) {
    if (!p || !p.basicProjectPanel) return '';
    if (p.basicProjectPanel === 'assets') {
      return '<div class="home-evidence-mask basic-project-overlay" data-basic-project-panel-backdrop><aside class="home-evidence-panel basic-project-drawer basic-project-drawer--assets' + (p.assetSearchOpen ? ' is-searching' : '') + '" role="dialog" aria-modal="true" aria-label="项目资产"><header><div><h2>项目资产</h2></div><div class="basic-project-drawer__actions"><button type="button" data-project-assets-search-toggle aria-label="搜索项目资产" aria-expanded="' + !!p.assetSearchOpen + '">' + icon('basic-search-16.svg', 16) + '</button><button type="button" data-basic-project-panel-close aria-label="关闭">×</button></div></header><div class="basic-project-drawer__body">' + projectAssetsPageHtml(p) + '</div></aside></div>';
    }
    if (p.basicProjectPanel === 'members') {
      var humans = p.members || [];
      var agents = p.agents || [];
      return '<div class="home-evidence-mask basic-project-overlay project-member-overlay" data-basic-project-panel-backdrop><aside class="basic-project-drawer basic-project-drawer--members project-member-hub" role="dialog" aria-modal="true" aria-label="项目成员">' +
        '<header class="project-member-hub__head"><div><h2>项目成员</h2><p>' + humans.length + ' 位成员 · ' + agents.length + ' 个 Agent</p></div><div class="basic-project-drawer__actions"><button class="basic-project-drawer__invite" type="button" data-invite>' + icon('basic-plus-16.svg', 13) + '邀请成员</button><button type="button" data-basic-project-panel-close aria-label="关闭">×</button></div></header>' +
        '<div class="project-member-hub__body"><section><div class="project-member-hub__section-head"><h3>成员</h3><span>' + humans.length + '</span></div><div class="project-member-hub__list">' + humans.map(projectMemberCompactRow).join('') + '</div></section>' +
        '<section><div class="project-member-hub__section-head"><h3>协作 Agent</h3><span>' + agents.length + '</span></div><div class="project-member-hub__list">' + agents.map(projectMemberCompactRow).join('') + '</div></section></div></aside></div>';
    }
    if (p.basicProjectPanel === 'details') {
      return '<div class="home-evidence-mask basic-project-overlay" data-basic-project-panel-backdrop><aside class="home-evidence-panel basic-project-drawer basic-project-drawer--details" role="dialog" aria-modal="true" aria-label="项目详情"><header><div><h2>项目详情</h2></div><button type="button" data-basic-project-panel-close aria-label="关闭">×</button></header><div class="basic-project-drawer__body" data-project-drawer-slot="details"></div></aside></div>';
    }
    var todos = p.demoV2
      ? (p.todos || []).slice()
      : (p.workPackages || []).reduce(function (out, item) { return out.concat(item.todos || []); }, []);
    var done = todos.filter(function (todo) { return todo.status === 'done' || todo.done; });
    var doing = todos.filter(function (todo) { return todo.status === 'doing' && !todo.done; });
    var waiting = todos.filter(function (todo) { return todo.status !== 'done' && !todo.done && todo.status !== 'doing'; });
    var events = (p.events || []).slice().reverse();
    var activityTab = p.basicProjectActivityTab || 'progress';
    function progressCard(title, count, description, state) {
      return '<article class="basic-stage basic-stage--' + state + '"><span class="basic-stage__index">' + count + '</span><div class="basic-stage__body"><header><h3>' + title + '</h3><span>' + (state === 'done' ? '已完成' : state === 'current' ? '进行中' : '待处理') + '</span></header><p>' + description + '</p><small>项目状态实时同步</small></div></article>';
    }
    var progressHtml = progressCard('已完成事项', String(done.length).padStart(2, '0'), '已形成结果并进入项目记录', 'done') +
      progressCard('正在推进', String(doing.length).padStart(2, '0'), '当前由成员或 Agent 持续处理', 'current') +
      progressCard('后续事项', String(waiting.length).padStart(2, '0'), '等待条件满足或负责人继续推进', 'upcoming');
    var activityHtml = events.length ? events.slice(0, 16).map(function (event) {
      return '<li><span></span><div><b>' + esc(event.actor || '项目成员') + '</b><p>' + esc(event.summary || event.type || '更新了项目') + '</p></div><time>' + esc(event.time || '') + '</time></li>';
    }).join('') : '<li><span></span><div><b>项目已创建</b><p>后续任务、协作和交付变化会记录在这里。</p></div></li>';
    var tabs = '<div class="basic-drawer-tabs" role="tablist" aria-label="项目动态分类"><button type="button" role="tab" data-basic-project-activity-tab="progress" aria-selected="' + (activityTab === 'progress') + '" class="' + (activityTab === 'progress' ? 'is-active' : '') + '">项目进度<span>' + done.length + '/' + todos.length + '</span></button><button type="button" role="tab" data-basic-project-activity-tab="activity" aria-selected="' + (activityTab === 'activity') + '" class="' + (activityTab === 'activity' ? 'is-active' : '') + '">动态记录<span>' + events.length + '</span></button></div>';
    var content = activityTab === 'activity'
      ? '<section class="basic-drawer-section basic-activity" role="tabpanel"><header><div><h3>动态记录</h3><p>任务、协作和交付变化按时间展示。</p></div></header><ol>' + activityHtml + '</ol></section>'
      : '<section class="basic-drawer-section" role="tabpanel"><header><div><h3>项目进度</h3><p>共 ' + todos.length + ' 项任务，' + doing.length + ' 项正在推进。</p></div></header><div class="basic-stage-list">' + progressHtml + '</div></section>';
    return '<div class="home-evidence-mask basic-project-overlay" data-basic-project-panel-backdrop><aside class="home-evidence-panel basic-project-drawer" role="dialog" aria-modal="true" aria-label="项目动态"><header><div><h2>项目动态</h2></div><button type="button" data-basic-project-panel-close aria-label="关闭">×</button></header><div class="basic-project-drawer__body">' + tabs + content + '</div></aside></div>';
  }

  function panelHtml(p) {
    if (!p) return '';
    if (p.demoV2) {
      if (activeTab === 'work') return workGraphHtml(p);
      if (activeTab === 'memory') return memoryHtml(p);
      return pulseHtml(p);
    }
    if (activeTab === 'tasks') return tasksHtml(p);
    if (activeTab === 'assets') return assetsHtml(p);
    if (activeTab === 'members') return membersHtml(p);
    if (activeTab === 'config') return configHtml(p);
    return todosHtml(p);
  }

  /* ---------- D. 渲染入口 ---------- */
  function appShell() { return document.querySelector('.app'); }
  function releaseProjectAppDock(node) {
    var app = appShell();
    if (node) node.classList.remove('app-dock-panel');
    if (app && !app.querySelector(':scope > .app-dock-panel:not([hidden])')) app.classList.remove('app-dock-open');
  }
  function clearProjectAppDock() {
    var app = appShell();
    if (!app) return;
    Array.prototype.slice.call(app.querySelectorAll(':scope > .project-member-overlay, :scope > #pdAside')).forEach(function (node) { node.remove(); });
    if (!app.querySelector(':scope > .app-dock-panel:not([hidden])')) app.classList.remove('app-dock-open');
  }
  function mountProjectAppDock(node, kind) {
    var app = appShell();
    if (!app || !node) return;
    Array.prototype.slice.call(app.querySelectorAll(':scope > .app-dock-panel')).forEach(function (other) { if (other !== node) other.remove(); });
    node.classList.add('app-dock-panel');
    node.setAttribute('data-app-dock', kind || 'project');
    app.appendChild(node);
    app.classList.add('app-dock-open');
  }
  function mountProjectMemberDock() {
    var overlay = view && view.querySelector('.project-member-overlay');
    if (!overlay) return;
    mountProjectAppDock(overlay, 'project-members');
    overlay.addEventListener('click', function (e) {
      if (e.target.closest('[data-basic-project-panel-close]') || e.target === overlay) {
        activeProject.basicProjectPanel = null;
        render();
        return;
      }
      if (e.target.closest('[data-invite]')) { openInvite(); return; }
      var more = e.target.closest('[data-member-more]');
      if (more) openMemberMenu(more, more.getAttribute('data-member-more'));
    });
  }

  function render() {
    if (!activeProject || !view) return;
    var oldCreationClarificationDock=document.getElementById('creationClarificationDock');if(oldCreationClarificationDock)oldCreationClarificationDock.remove();
    var oldCreationMap=view.querySelector('.creation-advanced'),oldCreationScroll=null;
    if(activeProject.creation&&view.querySelector('.creation-conversation')){var previousConversationMain=view.querySelector('#pdMain');if(previousConversationMain)oldCreationScroll=previousConversationMain.scrollTop;}
    if(oldCreationMap&&activeProject.creation&&oldCreationMap.getAttribute('data-creation-project')===activeProject.id){
      activeProject.creation.mapExpanded=oldCreationMap.open;
      var oldMain=view.querySelector('#pdMain');if(oldMain)oldCreationScroll=oldMain.scrollTop;
    }
    if(activeProject.newExperience&&window.ProjectCreation)window.ProjectCreation.syncAccount(activeProject);
    clearProjectAppDock();
    clearProjectHeaderTabs();
    view.innerHTML = '<div class="pd__layout">' +
      '<div class="pd__main" id="pdMain" data-od-id="pd-main">' +
        '<div class="pd__inner">' +
          (activeProject.newExperience && previewGeneratedTodoId ? '<div class="todo-focus" id="pdGeneratedActionPage" aria-label="待办详情"></div>' : activeProject.demoV2 && previewTodoId ? '<div class="todo-focus" id="pdTodoPage" aria-label="待办详情"></div>' :
          (activeProject.demoV2 || activeProject.newExperience
            ? (activeProject.taskIndexOpen ? allTasksPageHtml(activeProject) : projectTabbedExperienceHtml(activeProject))
            : consensusHtml(activeProject) + guideHtml(activeProject) + statsHtml(activeProject) + tabsHtml() +
              '<div class="pd-panel" id="pdPanel" data-od-id="pd-panel">' + panelHtml(activeProject) + '</div>')) +
          projectUtilityPanelHtml(activeProject) +
        '</div>' +
      '</div>' +
      '<div class="pd__resizer" id="pdResizer" data-resize-target="pdAside" data-min="300" data-max="900" hidden></div>' +
      '<aside class="pd__aside" id="pdAside" data-od-id="pd-aside" hidden></aside>' +
    '</div>';
    var projectDetails = view.querySelector('.pd-project-details');
    if(activeProject.newExperience){
      if(activeProject.generatedPlan&&activeProject.generatedPlan.status==='published'&&!activeProject.mapEditMode&&activeProject.creation&&activeProject.creation.transcript&&activeProject.creation.transcript.length){var creationHistoryToolbar=view.querySelector('.project-map-card .map-card-actions');if(creationHistoryToolbar)creationHistoryToolbar.insertAdjacentHTML('afterbegin','<button type="button" data-creation-action="open-history">创建记录</button>');}
      var creationOption=activeProject.creation&&activeProject.creation.planOptions&&activeProject.creation.planOptions[activeProject.creation.selectedPlan];
      var creationPublish=view.querySelector('.creation-decision [data-new-plan-publish]');
      if(creationPublish&&creationOption&&creationOption.decision&&(!activeProject.creation.approverId||activeProject.creation.approverId===(window.ProjectChange?window.ProjectChange.userId():'demo-lin')))creationPublish.textContent=creationOption.decision;
      var creationReply=view.querySelector('.creation-review>header');
      if(creationReply&&activeProject.creation&&activeProject.creation.mode!=='steps'&&activeProject.creation.analysis){
        var creationAnalysis=activeProject.creation.analysis,priorityText=activeProject.creation.deadlinePolicy==='hard'?(creationAnalysis.onTime?'已按你确认的固定截止日期校验方案。':'你要求必须按期完成，建议优先调整范围或成员分工；当前方案暂不能发布。'):(creationAnalysis.onTime?'已按你确认的范围优先原则编排方案。':'你选择优先保留范围，建议将完成日期协商至 '+creationAnalysis.finishAt+'；需你明确确认后才会采用。');
        creationReply.insertAdjacentHTML('afterend','<p class="creation-priority">'+esc(priorityText)+'</p>');
        creationReply.nextElementSibling.insertAdjacentHTML('afterend',window.ProjectCreation.clarificationRecordHtml(activeProject));
      }
      var creatorMember=(activeProject.members||[]).filter(function(m){return m.id==='new-owner';})[0];
      view.querySelectorAll('[data-new-plan-field="ownerId"] option[value="new-owner"]').forEach(function(option){option.textContent=creatorMember&&creatorMember.name||'项目发起人';});
      var selectedPlanNode=activeProject.generatedPlan&&(activeProject.generatedPlan.nodes||[]).filter(function(n){return n.id===activeProject.selectedGeneratedNodeId;})[0];
      if(selectedPlanNode&&!(activeProject.members||[]).some(function(m){return m.id===selectedPlanNode.ownerId;})){
        var agentProcessButton=view.querySelector('[data-new-map-complete]');if(agentProcessButton)agentProcessButton.textContent='查看执行过程';
      }
      if(selectedPlanNode&&(activeProject.members||[]).some(function(m){return m.id===selectedPlanNode.ownerId;})&&selectedPlanNode.ownerId!==activeProject.currentUserId){
        var memberInspector=view.querySelector('.workflow-inspector');
        if(memberInspector){var memberRole=memberInspector.querySelector('header small'),memberComplete=memberInspector.querySelector('[data-new-map-complete]'),memberSource=memberInspector.querySelector('footer>span');if(memberRole)memberRole.textContent='成员行动 · 等待成员交付';if(memberComplete)memberComplete.textContent='模拟成员交付';if(memberSource)memberSource.textContent='来源：项目说明 → 协作地图 v'+activeProject.generatedPlan.version+' → 成员行动';}
      }
    }
    if (projectDetails) projectDetails.insertAdjacentHTML('beforebegin', projectMembersMenuHtml(activeProject));
    var projectDrawerSlot = view.querySelector('[data-project-drawer-slot]');
    if (projectDrawerSlot) {
      var drawerType = projectDrawerSlot.getAttribute('data-project-drawer-slot');
      var drawerPanel = drawerType === 'members' ? view.querySelector('.pd-project-members__panel') : view.querySelector('.pd-project-details__panel');
      if (drawerPanel) projectDrawerSlot.appendChild(drawerPanel);
    }
    enhanceTaskMenus();
    mountProjectHeaderTabs();
    mountProjectMemberDock();
    var focusTodo=activeProject.demoV2&&previewTodoId?todoById(previewTodoId):activeProject.newExperience&&previewGeneratedTodoId?(activeProject.workPackages||[]).reduce(function(out,item){return out.concat(item.todos||[]);},[]).filter(function(item){return item.id===previewGeneratedTodoId;})[0]:null;
    var topTitle=document.getElementById('topbarTitle'),topBack=document.getElementById('projectBack');
    if(topTitle)topTitle.textContent=focusTodo?focusTodo.title:(activeProject.taskIndexOpen?'全部任务':activeProject.name);
    if(topBack){var backLabel=focusTodo?(activeProject._homeListReturnKey?'返回'+homeListLabel(activeProject._homeListReturnKey):'返回项目 '+activeProject.name):'返回我的工作';topBack.setAttribute('aria-label',backLabel);topBack.title=backLabel;}
    closePop();
    if(oldCreationScroll!==null){var newMain=view.querySelector('#pdMain');if(newMain)newMain.scrollTop=oldCreationScroll;}
    if (activeProject.newExperience && previewGeneratedTodoId) renderGeneratedActionFocus(activeProject);
    restorePreview();
    mountWorkflowNodePopover();
    placeWorkflowEdgePopover();
    if(activeProject.feedbackMapFocusPending){var focusProject=activeProject;requestAnimationFrame(function(){if(activeProject===focusProject&&!view.hidden){centerWorkflowNode('feedback-review');focusProject.feedbackMapFocusPending=false;}});}
    if(window.leBuddySyncFixedHeader)window.leBuddySyncFixedHeader();
    if(activeProject.changeMapNeedsFit){
      var fitProject=activeProject;
      requestAnimationFrame(function(){
        var viewport=view.querySelector('[data-workflow-viewport]');
        if(activeProject===fitProject&&!view.hidden&&viewport&&viewport.clientWidth){fitGraph(viewport,fitProject);fitProject.changeMapNeedsFit=false;}
      });
    }
    var creationMapPreview=view.querySelector('.creation-map-review.is-map-preview [data-draft-workflow]');
    if(creationMapPreview){var creationPreviewProject=activeProject;requestAnimationFrame(function(){if(activeProject===creationPreviewProject&&creationMapPreview.isConnected)fitGraph(creationMapPreview,creationPreviewProject);});}
    var creationFocus=activeProject.creation;
    if(creationFocus){
      var mapFocus=creationFocus.scrollToMap||(creationFocus.scrollToCurrent&&['review','pending'].indexOf(creationFocus.phase)>=0);
      var mapFocusViewport=mapFocus&&view.querySelector('.creation-map-review [data-draft-workflow],.project-map-card [data-workflow-viewport]:not([data-draft-workflow])');
      if(mapFocusViewport){
        creationFocus.scrollToMap=false;creationFocus.scrollToCurrent=false;
        var centeredProject=activeProject;
        // Wait for the composer and fitted canvas to finish changing the available space.
        requestAnimationFrame(function(){requestAnimationFrame(function(){
          if(activeProject!==centeredProject||view.hidden||!mapFocusViewport.isConnected)return;
          fitGraph(mapFocusViewport,centeredProject);
          var scroller=view.querySelector('#pdMain');if(!scroller)return;
          var frame=scroller.getBoundingClientRect(),target=mapFocusViewport.getBoundingClientRect();
          scroller.scrollTop+=target.top+target.height/2-frame.top-scroller.clientHeight/2;
        });});
      }else if(creationFocus.scrollToCurrent){var latestCreationTurn=view.querySelector('.creation-current');if(latestCreationTurn){creationFocus.scrollToCurrent=false;requestAnimationFrame(function(){if(latestCreationTurn.isConnected){latestCreationTurn.scrollIntoView({block:'start',behavior:'auto'});var creationScroller=view.querySelector('#pdMain');if(creationScroller)creationScroller.scrollTop=Math.max(0,creationScroller.scrollTop-88);}});}}
    }
    var creationClarify=view.querySelector('.creation-clarify'),composer=document.getElementById('composer'),composerInner=composer&&composer.closest('.composer-dock__inner');
    if(creationClarify&&composerInner){
      var clarificationDock=document.createElement('section');clarificationDock.id='creationClarificationDock';clarificationDock.className='scenario-approval-dock query-queue clarification-dock';clarificationDock.setAttribute('aria-label','项目创建信息澄清');
      clarificationDock.innerHTML='<div class="clarification-dock__head"><strong>需要补充信息</strong><span>回答后继续创建项目</span></div><div class="clarification-dock__content"></div>';
      clarificationDock.querySelector('.clarification-dock__content').appendChild(creationClarify);composerInner.insertBefore(clarificationDock,composer);
      creationClarify.classList.add('clarification-dock__creation');
      creationClarify.addEventListener('submit',function(e){e.preventDefault();e.stopPropagation();if(activeProject&&window.ProjectCreation)window.ProjectCreation.clarify(activeProject,e.target,creationHooks(activeProject));});
      creationClarify.addEventListener('click',function(e){var edit=e.target.closest('[data-creation-action="edit"]');if(edit&&activeProject&&window.ProjectCreation){e.preventDefault();e.stopPropagation();window.ProjectCreation.action(activeProject,'edit',view,creationHooks(activeProject));}});
    }
  }
  function graphKeys(viewport) { return viewport.hasAttribute('data-draft-workflow') ? { scale: 'draftGraphScale', x: 'draftPanX', y: 'draftPanY', initial: .85 } : { scale: 'mapGraphScale', x: 'mapPanX', y: 'mapPanY', initial: 1 }; }
  function focusRenderedWorkflowNode(id) {
    requestAnimationFrame(function () {
      if (!view || !activeProject || !id) return;
      var viewport = view.querySelector('[data-workflow-viewport]:not([data-draft-workflow])');
      var node = viewport && viewport.querySelector('[data-map-node="' + id + '"],[data-new-map-node="' + id + '"]');
      if (!viewport || !node) return;
      var detail = viewport.querySelector('.workflow-node-popover');
      if (detail) detail.scrollTop = 0;
      activeProject.workflowNodePopover=null;
      mountWorkflowNodePopover();
      node.classList.add('is-focused');
      node.focus({ preventScroll: true });
      requestAnimationFrame(function () {
        var mapCanvas = viewport.closest('.workflow-map-canvas');
        if (detail) detail.scrollTop = 0;
        (mapCanvas || viewport).scrollIntoView({ block: 'center', behavior: 'auto' });
      });
    });
  }
  function centerWorkflowNode(id){
    var viewport=view.querySelector('[data-workflow-viewport]:not([data-draft-workflow])'),node=viewport&&viewport.querySelector('[data-map-node="'+id+'"],[data-new-map-node="'+id+'"]');
    if(!node)return;
    activeProject.mapGraphScale=Math.max(.75,Math.min(1,activeProject.mapGraphScale||1));
    activeProject.mapPanX=viewport.clientWidth/2-(parseFloat(node.style.left)+node.offsetWidth/2)*activeProject.mapGraphScale;
    activeProject.mapPanY=viewport.clientHeight/2-(parseFloat(node.style.top)+node.offsetHeight/2)*activeProject.mapGraphScale;
    applyGraphView(viewport,activeProject);
  }
  function graphScale(p, keys) { return p[keys.scale] || keys.initial; }
  function applyGraphView(viewport, p) {
    var canvas = viewport && viewport.querySelector('.workflow-canvas'); if (!canvas) return;
    var keys = graphKeys(viewport);
    canvas.style.transform = 'translate(' + (p[keys.x] || 0) + 'px,' + (p[keys.y] || 0) + 'px) scale(' + graphScale(p, keys) + ')';
    var label = viewport.querySelector('[data-workflow-scale]'); if (label) label.textContent = Math.round(graphScale(p, keys) * 100) + '%';
  }
  function zoomGraph(viewport, p, next, centerX, centerY) {
    if (!viewport) return;
    var keys = graphKeys(viewport), old = graphScale(p, keys);
    next = Math.max(.45, Math.min(1.45, next));
    centerX = centerX === undefined ? viewport.clientWidth / 2 : centerX;
    centerY = centerY === undefined ? viewport.clientHeight / 2 : centerY;
    p[keys.x] = centerX - (centerX - (p[keys.x] || 0)) * next / old;
    p[keys.y] = centerY - (centerY - (p[keys.y] || 0)) * next / old;
    p[keys.scale] = next;
    applyGraphView(viewport, p);
  }
  function fitGraph(viewport, p) {
    var canvas = viewport && viewport.querySelector('.workflow-canvas'); if (!canvas) return;
    var keys = graphKeys(viewport), w = parseFloat(canvas.style.width), h = parseFloat(canvas.style.height);
    var next = Math.max(.45, Math.min(1, (viewport.clientWidth - 32) / w, (viewport.clientHeight - 32) / h));
    p[keys.scale] = next;
    p[keys.x] = (viewport.clientWidth - w * next) / 2;
    p[keys.y] = (viewport.clientHeight - h * next) / 2;
    applyGraphView(viewport, p);
  }
  function focusDraftNode(id) {
    var card = view && view.querySelector('[data-new-plan-node="' + id + '"]');
    if (!card) return;
    var viewport = card.closest('[data-draft-workflow]'), scale = graphScale(activeProject, graphKeys(viewport));
    activeProject.draftPanX = viewport.clientWidth / 2 - (parseFloat(card.style.left) + card.offsetWidth / 2) * scale;
    activeProject.draftPanY = viewport.clientHeight / 2 - (parseFloat(card.style.top) + card.offsetHeight / 2) * scale;
    applyGraphView(viewport, activeProject);
    viewport.scrollIntoView({ block: 'center', behavior: 'auto' });
    var titleInput = view.querySelector('.workflow-draft-editor [data-new-plan-field="title"]');
    if (titleInput) titleInput.focus({ preventScroll: true });
  }
  function renderPanel() {
    if (!activeProject) return;
    var el = document.getElementById('pdPanel');
    if (el) el.innerHTML = panelHtml(activeProject);
    closePop();
  }

  /* ---------- E. 成员分配浮层 ---------- */
  var pop = null;
  var popAnchor = null;
  function closePop() {
    if (!pop) return;
    if (popAnchor) popAnchor.setAttribute('aria-expanded', 'false');
    pop.remove();
    pop = null;
    popAnchor = null;
    document.removeEventListener('mousedown', onDocDown, true);
  }
  function onDocDown(e) {
    if (pop && !pop.contains(e.target) && !e.target.closest('[data-assign]') && !e.target.closest('[data-status-menu]')) closePop();
  }
  function openAssignPop(anchor, todoId) {
    var t = activeProject.todos.filter(function (x) { return x.id === todoId; })[0];
    if (!t) return;
    closePop();
    popAnchor = anchor;
    anchor.setAttribute('aria-expanded', 'true');
    pop = document.createElement('div');
    pop.className = 'pd-pop';
    var todo = t;
    function pickItem(m, i) {
      var on = todo.assignee === m.id;
      return '<button class="pd-pop__item' + (on ? ' is-selected' : '') + '" type="button" data-pick="' + m.id + '">' +
        memberAvatar(m, i) + '<span class="name">' + esc(m.name) + '</span>' +
        (isAgent(m) ? '<span class="pd-tag pd-tag--info">Agent</span>' : '') +
        (on ? icon('basic-selected-16.svg', 16) : '') + '</button>';
    }
    var humans = activeProject.members || [];
    var agents = activeProject.agents || [];
    pop.innerHTML = '<div class="pd-pop__label">分配给成员</div>' + humans.map(pickItem).join('') +
      (agents.length ? '<div class="pd-pop__label">Agent 成员</div>' + agents.map(pickItem).join('') : '') +
      '<div class="pd-pop__divider"></div>' +
      '<button class="pd-pop__item" type="button" data-pick=""><span class="name">不指定</span></button>';
    document.body.appendChild(pop);
    var r = anchor.getBoundingClientRect();
    var top = r.bottom + 6;
    var left = Math.min(r.left, window.innerWidth - pop.offsetWidth - 12);
    if (top + pop.offsetHeight > window.innerHeight - 12) top = r.top - pop.offsetHeight - 6;
    pop.style.top = Math.max(12, top) + 'px';
    pop.style.left = Math.max(12, left) + 'px';
    pop.addEventListener('click', function (e) {
      var b = e.target.closest('[data-pick]');
      if (!b) return;
      var nextId = b.getAttribute('data-pick') || null;
      if (nextId !== (t.assignee || null)) {
        recordTodoChange(t, [{ key: '处理人', from: todoFieldText('assignee', t.assignee), to: todoFieldText('assignee', nextId) }]);
      }
      t.assignee = nextId;
      if (activeProject.demoV2) t.nextActorId = nextId;
      closePop();
      renderPanel();
      if (previewTodoId === t.id) renderTodoDetail(t);
    });
    setTimeout(function () { document.addEventListener('mousedown', onDocDown, true); }, 0);
  }
  function applyTodoStatus(t, nextStatus) {
    if (!t || !nextStatus) return false;
    if(window.ProjectExecution&&window.ProjectExecution.supported(activeProject)){
      window.ProjectExecution.init(activeProject);
      if(t.delivery){window.ProjectDetail.openTodoById(t.id);toast('请提交成果并通过交付检查，状态会自动更新');return false;}
    }
    if(activeProject.demoV2 && t.assignee !== activeProject.currentUserId){toast('该事项需要由负责人操作');return false;}
    if (activeProject.demoV2 && t.id === 'demo-title' && nextStatus === 'done' && !activeProject.demoDecision) {
      var me = currentMember();
      var conclusions = commentsOf(t).filter(function (comment) {
        return comment.kind === 'comment' && me && comment.author === me.name;
      });
      var conclusion = conclusions[conclusions.length - 1];
      if (!conclusion) {
        toast('请先在评论中写下最终文案与结论，再标记完成');
        return false;
      }
      var decision = {
        id: 'decision-title', type: '主标题决定', title: 'D-02 · 首页主标题', owner: me.name,
        status: '已确认', note: me.name + '在评论中确认：' + conclusion.text
      };
      if (!(activeProject.sources || []).some(function (item) { return item.id === decision.id; })) activeProject.sources.push(decision);
      if (!(activeProject.deliverables || []).some(function (item) { return item.id === 'deliverable-title'; })) {
        activeProject.deliverables.push({ id: 'deliverable-title', nodeId: 'copy', sourceId: decision.id, title: '首页最终主标题与评论结论', status: 'ready' });
      }
      demoEvent(activeProject, 'decision-confirmed', t.id, me.name, decision.note);
      demoEvent(activeProject, 'handoff-delivered', 'demo-design', me.name, 'D-02 首页主标题结论已交给页面设计 Agent');
      activeProject.demoDecision = { source: 'comment', conclusion: conclusion.text, author: me.name };
      activeProject.selectedMapNode = 'design';
      t.focus = false;
      var designTodo = demoTodo(activeProject, 'demo-design');
      if (designTodo && designTodo.status !== 'done') designTodo.status = 'doing';
      (activeProject.convTasks || []).forEach(function (task) {
        if (task.id === 'demo-design-handoff') {
          task.status = 'doing';
          task.latest = '已收到评论中的最终主标题结论，正在完成桌面端最终稿。';
          task.currentStep = '根据最终文案完成桌面稿';
        }
      });
    }
    if (activeProject.demoV2 && nextStatus === 'done' && (!demoReady(activeProject, t) || t.assignee !== activeProject.currentUserId || t.assignee !== 'demo-lin') && t.status !== 'done') {
      toast(t.assignee !== 'demo-lin' ? 'Agent 与负责人事项需要对应的交付或审批事件' : '上游交付尚未完成，暂不能确认');
      return false;
    }
    if (t.status !== nextStatus) {
      recordTodoChange(t, [{ key: '状态', from: statusLabel(t.status), to: statusLabel(nextStatus) }]);
      if (activeProject.demoV2) demoEvent(activeProject, nextStatus === 'done' ? 'action-completed' : 'action-updated', t.id, todoChangedBy(), t.title + '：' + statusLabel(nextStatus) + (nextStatus === 'done' ? '；已按依赖重算下游事项' : ''));
    }
    t.status = nextStatus;
    if (activeProject.demoV2 && t.id === 'demo-title' && nextStatus === 'done') startContentDesign(activeProject);
    if (window.leBuddyRefreshProjectNav) window.leBuddyRefreshProjectNav();
    if (activeProject.demoV2 || activeProject.newExperience) render();
    else { renderPanel(); renderTodoDetail(t); }
    toast('待办状态已更新为「' + statusLabel(nextStatus) + '」· 本地演示');
    if (nextStatus === 'done' && window.leBuddyPromptNextTodo) window.leBuddyPromptNextTodo(activeProject, t);
    return true;
  }
  function openStatusPop(anchor, todoId) {
    var t = todoById(todoId);
    if (!t) return;
    closePop();
    popAnchor = anchor;
    anchor.setAttribute('aria-expanded', 'true');
    pop = document.createElement('div');
    pop.className = 'pd-pop pd-status-pop';
    pop.setAttribute('role', 'menu');
    pop.innerHTML = TODO_COLS.map(function (item) {
      var on = item.id === t.status;
      return '<button class="pd-pop__item pd-status-pop__item' + (on ? ' is-selected' : '') + '" type="button" role="menuitemradio" aria-checked="' + String(on) + '" data-status-pick="' + item.id + '">' +
        '<span class="pd-status-mark is-' + item.id + '" aria-hidden="true"></span><span class="name">' + esc(item.name) + '</span>' +
        (on ? icon('basic-selected-16.svg', 14) : '') + '</button>';
    }).join('');
    document.body.appendChild(pop);
    var r = anchor.getBoundingClientRect();
    var top = r.bottom + 6;
    var left = Math.min(r.left, window.innerWidth - pop.offsetWidth - 12);
    if (top + pop.offsetHeight > window.innerHeight - 12) top = r.top - pop.offsetHeight - 6;
    pop.style.top = Math.max(12, top) + 'px';
    pop.style.left = Math.max(12, left) + 'px';
    pop.addEventListener('click', function (e) {
      var choice = e.target.closest('[data-status-pick]');
      if (!choice) return;
      var next = choice.getAttribute('data-status-pick');
      closePop();
      applyTodoStatus(t, next);
    });
    setTimeout(function () { document.addEventListener('mousedown', onDocDown, true); }, 0);
  }

  /* ---------- F. 邀请成员弹窗（接入 Teams 组织信息 · 本地演示） ---------- */
  var selectedInvites = {};
  function closeInvite() {
    var m = document.getElementById('pdInviteMask');
    if (m) m.remove();
    selectedInvites = {};
  }
  function inviteRowHtml(o, kind, i) {
    var on = !!selectedInvites[o.id];
    var isA = kind === 'agent';
    var av = isA ? memberAvatar(o, i) : avatar(o.name, i);
    var name = esc(o.name) + (isA ? '<span class="pd-tag pd-tag--info pd-invite-row__kind">Agent</span>' : '');
    var sub = isA ? esc(o.desc) : (esc(o.dept) + ' · ' + esc(o.email));
    return '<div class="pd-invite-row" data-od-id="pd-invite-row-' + o.id + '">' +
      '<label class="pd-check"><input type="checkbox" data-invite-pick="' + o.id + '"' + (on ? ' checked' : '') + '><span></span></label>' +
      av +
      '<div class="pd-invite-row__main"><div class="pd-invite-row__name">' + name + '</div>' +
      '<div class="pd-invite-row__sub">' + sub + '</div></div>' +
    '</div>';
  }
  function inviteRowsHtml(kw) {
    var k = (kw || '').toLowerCase();
    function match(o, extra) { return !k || (o.name + (extra || '')).toLowerCase().indexOf(k) >= 0; }
    var humans = (activeProject.invitePool || []).filter(function (o) { return match(o, o.dept + o.email); });
    var agents = (activeProject.agentPool || []).filter(function (o) { return match(o, o.desc); });
    if (!humans.length && !agents.length) return '<div class="pd-invite-empty">未找到匹配的成员或 Agent</div>';
    var html = '';
    if (humans.length) {
      html += '<div class="pd-invite-group">来自 Teams 组织</div>' +
        humans.map(function (o, i) { return inviteRowHtml(o, 'human', i); }).join('');
    }
    if (agents.length) {
      html += '<div class="pd-invite-group">可邀请的 Agent 成员</div>' +
        agents.map(function (o, i) { return inviteRowHtml(o, 'agent', i); }).join('');
    }
    return html;
  }
  function refreshInvite() {
    var list = document.getElementById('pdInviteList');
    var count = document.getElementById('pdInviteCount');
    var confirm = document.getElementById('pdInviteConfirm');
    if (!list) return;
    var search = document.getElementById('pdInviteSearch');
    list.innerHTML = inviteRowsHtml(search ? search.value.trim() : '');
    var ids = Object.keys(selectedInvites);
    var h = ids.filter(function (id) { return selectedInvites[id] === 'human'; }).length;
    var a = ids.length - h;
    if (count) count.textContent = '已选 ' + h + ' 位成员' + (a ? ' · ' + a + ' 个 Agent' : '');
    if (confirm) confirm.disabled = ids.length === 0;
  }
  function openInvite() {
    closeInvite();
    var mask = document.createElement('div');
    mask.className = 'pd-mask';
    mask.id = 'pdInviteMask';
    mask.innerHTML = '<div class="pd-dialog" role="dialog" aria-modal="true" aria-label="邀请成员">' +
      '<div class="pd-dialog__head"><h3>邀请成员</h3>' +
        '<button class="icon-btn" type="button" data-invite-close aria-label="关闭" data-od-id="pd-invite-close">' + icon('basic-hide-input-16.svg', 16) + '</button></div>' +
      '<div class="pd-dialog__body">' +
        '<div class="pd-search">' + icon('basic-search-16.svg', 16) + '<input type="text" id="pdInviteSearch" placeholder="搜索姓名、部门或 Agent" data-od-id="pd-invite-search"></div>' +
        '<div class="pd-invite-list" id="pdInviteList"></div>' +
      '</div>' +
      '<div class="pd-dialog__foot"><span id="pdInviteCount">已选 0 人</span><span class="spacer"></span>' +
        '<button class="btn btn--ghost btn--sm" type="button" data-invite-close>取消</button>' +
        '<button class="btn btn--primary btn--sm" type="button" id="pdInviteConfirm" disabled data-od-id="pd-invite-confirm">邀请</button></div>' +
    '</div>';
    document.body.appendChild(mask);
    refreshInvite();
  }
  function confirmInvite() {
    var ids = Object.keys(selectedInvites);
    if (!ids.length) return;
    var addedH = 0, addedA = 0;
    ids.forEach(function (id) {
      var h = (activeProject.invitePool || []).filter(function (x) { return x.id === id; })[0];
      if (h) {
        activeProject.members.push({ id: 'm' + (++seq), name: h.name, email: h.email, role: activeProject.invitedRole || '成员', type: 'human' });
        activeProject.invitePool = activeProject.invitePool.filter(function (x) { return x.id !== id; });
        addedH++;
        return;
      }
      var a = (activeProject.agentPool || []).filter(function (x) { return x.id === id; })[0];
      if (a) {
        activeProject.agents.push({ id: 'a' + (++seq), name: a.name, desc: a.desc, type: 'agent' });
        activeProject.agentPool = activeProject.agentPool.filter(function (x) { return x.id !== id; });
        addedA++;
      }
    });
    closeInvite();
    render();
    var parts = [];
    if (addedH) parts.push(addedH + ' 位成员');
    if (addedA) parts.push(addedA + ' 个 Agent');
    toast('已邀请 ' + parts.join('、') + ' · 本地演示');
  }

  /* ---------- G. 事件委托（一次性绑定在 view 上） ---------- */
  function onViewClick(e) {
    var creationAction=e.target.closest('[data-creation-action]');
    if(creationAction&&activeProject&&activeProject.newExperience){window.ProjectCreation.action(activeProject,creationAction.getAttribute('data-creation-action'),view,creationHooks(activeProject));return;}
    var openProjectMembers = view.querySelector('.pd-project-members[open]');
    if (openProjectMembers && !e.target.closest('.pd-project-members')) openProjectMembers.open = false;
    var projectMemberRoleOption = e.target.closest('[data-project-member-role-option]');
    if (projectMemberRoleOption) {
      e.preventDefault();
      e.stopPropagation();
      var roleMember = memberById(projectMemberRoleOption.getAttribute('data-project-member-role-option'));
      var roleValue = projectMemberRoleOption.getAttribute('data-role-value');
      if (roleMember && roleValue) {
        if (isAgent(roleMember)) roleMember.projectRole = roleValue;
        else roleMember.role = roleValue;
        var roleMenu = projectMemberRoleOption.closest('.pd-project-members__role-menu');
        if (roleMenu) {
          var roleLabel = roleMenu.querySelector('[data-project-member-role-label]');
          if (roleLabel) roleLabel.textContent = roleValue;
          roleMenu.querySelectorAll('[data-project-member-role-option]').forEach(function (item) {
            var selected = item === projectMemberRoleOption;
            item.classList.toggle('is-selected', selected);
            item.setAttribute('aria-checked', selected ? 'true' : 'false');
          });
          roleMenu.open = false;
        }
        toast(roleMember.name + '的权限已更新为“' + roleValue + '”');
      }
      return;
    }
    var projectMemberRoleSummary = e.target.closest('.pd-project-members__role-menu > summary');
    if (projectMemberRoleSummary) {
      var currentRoleMenu = projectMemberRoleSummary.parentElement;
      view.querySelectorAll('.pd-project-members__role-menu[open]').forEach(function (menu) {
        if (menu !== currentRoleMenu) menu.open = false;
      });
    }
    var todoMapNode = e.target.closest('[data-todo-map-node]');
    if (todoMapNode && activeProject) {
      e.stopPropagation();
      var todoNodeId = todoMapNode.getAttribute('data-todo-map-node');
      previewTodoId = null;
      activeProject.taskIndexOpen = false;
      activeProject.selectedMapNode = todoNodeId;
      activeTab = 'work';
      if (window.leBuddyTodoContextClear) window.leBuddyTodoContextClear();
      render();
      focusRenderedWorkflowNode(todoNodeId);
      return;
    }
    var generatedMapNode = e.target.closest('[data-generated-map-node]');
    if (generatedMapNode && activeProject) {
      e.stopPropagation();
      var generatedNodeId = generatedMapNode.getAttribute('data-generated-map-node');
      previewGeneratedTodoId = null;
      activeProject.taskIndexOpen = false;
      activeProject.selectedGeneratedNodeId = generatedNodeId;
      activeTab = 'work';
      render();
      focusRenderedWorkflowNode(generatedNodeId);
      return;
    }
    if(e.target.closest('[data-generated-focus-close]')){var closed=previewGeneratedTodoId;previewGeneratedTodoId=null;if(window.leBuddyClearProjectTodoSelection)window.leBuddyClearProjectTodoSelection(closed);render();return;}
    if(e.target.closest('[data-generated-focus-done]')&&activeProject&&previewGeneratedTodoId){
      var actionTodo=(activeProject.workPackages||[]).reduce(function(out,item){return out.concat(item.todos||[]);},[]).filter(function(item){return item.id===previewGeneratedTodoId;})[0];
      if(window.ProjectExecution&&actionTodo){window.ProjectExecution.init(activeProject);window.ProjectDetail.openTodoById(actionTodo.id);return;}
      var allGenerated=(activeProject.workPackages||[]).reduce(function(out,item){return out.concat(item.todos||[]);},[]);
      if(actionTodo&&!actionTodo.done&&(actionTodo.dependsOn||[]).every(function(id){return allGenerated.some(function(item){return item.nodeId===id&&item.done;});})){
        actionTodo.done=true;activeProject.generatedPlan.events.push({type:'action-completed',targetId:actionTodo.nodeId,planVersionId:actionTodo.planVersionId,actor:'我',summary:actionTodo.title+'已完成，下游已解锁'});
        if(window.leBuddyRefreshProjectNav)window.leBuddyRefreshProjectNav();
        if(window.leBuddyRefreshWorkbench)window.leBuddyRefreshWorkbench();
        render();toast('已完成，下游事项已更新 · 本地演示');
      }
      return;
    }
    var actionNode=e.target.closest('[data-new-action-node]');
    if(actionNode){openGeneratedAction(actionNode.getAttribute('data-new-action-node'));return;}
    var basicProjectPanel=e.target.closest('[data-basic-project-panel]');if(basicProjectPanel&&activeProject){activeProject.assetPageOpen=false;activeProject.taskIndexOpen=false;activeProject.basicProjectPanel=basicProjectPanel.getAttribute('data-basic-project-panel')||null;if(activeProject.basicProjectPanel==='assets'){activeProject.assetFilter=['docs','meetings','context'].indexOf(activeProject.assetFilter)>=0?activeProject.assetFilter:'docs';activeProject.assetSearchOpen=false;}render();return;}
    var basicProjectActivityTab=e.target.closest('[data-basic-project-activity-tab]');if(basicProjectActivityTab&&activeProject){activeProject.basicProjectActivityTab=basicProjectActivityTab.getAttribute('data-basic-project-activity-tab')||'progress';render();return;}
    if(e.target.closest('[data-basic-project-panel-close]')&&activeProject){activeProject.basicProjectPanel=null;render();return;}
    if(e.target.hasAttribute&&e.target.hasAttribute('data-basic-project-panel-backdrop')&&activeProject){activeProject.basicProjectPanel=null;render();return;}
    if(e.target.closest('[data-project-assets-search-toggle]')&&activeProject){activeProject.assetSearchOpen=!activeProject.assetSearchOpen;render();if(activeProject.assetSearchOpen)requestAnimationFrame(function(){var field=view.querySelector('[data-project-assets-search]');if(field)field.focus({preventScroll:true});});return;}
    if(e.target.closest('[data-all-tasks-open]')){activeProject.taskIndexOpen=true;activeProject.taskListFilter='all';activeProject.taskListShowOtherTodos=false;render();return;}
    if(e.target.closest('[data-all-tasks-back]')){activeProject.taskIndexOpen=false;render();return;}
    var taskFilter=e.target.closest('[data-task-filter]');if(taskFilter){activeProject.taskListFilter=taskFilter.getAttribute('data-task-filter');render();return;}
    var taskType=e.target.closest('[data-task-type]');if(taskType){activeProject.taskListType=taskType.getAttribute('data-task-type');activeProject.taskListFilter='all';render();return;}
    if(e.target.closest('[data-toggle-other-todos]')){activeProject.taskListShowOtherTodos=!activeProject.taskListShowOtherTodos;render();return;}

    var allTask=e.target.closest('[data-all-task]');if(allTask){var taskId=allTask.getAttribute('data-all-task'),entry=projectTasks(activeProject).filter(function(t){return t.id===taskId;})[0];if(entry&&entry.automation&&window.ScheduledTasks){window.ScheduledTasks.openLatestExecution(entry.id);}else if(entry&&entry.kind==='todo'){window.ProjectDetail.openTodoById(entry.id);}else if(entry&&entry.nodeId){activeProject.taskIndexOpen=false;activeProject.selectedGeneratedNodeId=entry.nodeId;render();}else if(entry&&window.leBuddyOpenTask)window.leBuddyOpenTask(activeProject,entry.raw);return;}
    if (e.target.closest('[data-org-open]')) {
      if (window.OrgExperience) window.OrgExperience.openPicker(activeProject);
      return;
    }
    var workflowZoom = e.target.closest('[data-workflow-zoom]');
    if(e.target.closest('[data-workflow-arrange]')){var focusId=activeProject.feedbackRevisionCreated?'feedback-review':activeProject.selectedMapNode||activeProject.selectedGeneratedNodeId||(activeProject.demoV2?'copy':null);activeProject.mapNodePositions={};(activeProject.generatedPlan&&activeProject.generatedPlan.nodes||[]).forEach(function(n){delete n.mapPosition;});activeProject.workflowNodePopover=null;activeProject.selectedMapNode=null;activeProject.selectedGeneratedNodeId=null;render();if(focusId)centerWorkflowNode(focusId);else fitGraph(view.querySelector('[data-workflow-viewport]:not([data-draft-workflow])'),activeProject);return;}
    if (workflowZoom && activeProject) {
      var graphViewport = view.querySelector('[data-workflow-viewport]:not([data-draft-workflow])'), zoomAction = workflowZoom.getAttribute('data-workflow-zoom');
      if (zoomAction === 'fit') fitGraph(graphViewport, activeProject);
      else zoomGraph(graphViewport, activeProject, (activeProject.mapGraphScale || 1) + (zoomAction === 'in' ? .12 : -.12));
      return;
    }
    var draftZoom = e.target.closest('[data-draft-zoom]');
    if (draftZoom && mapNodesEditable(activeProject)) {
      var draftViewport = view.querySelector('[data-draft-workflow]'), draftAction = draftZoom.getAttribute('data-draft-zoom');
      if (draftAction === 'fit') fitGraph(draftViewport, activeProject);
      else zoomGraph(draftViewport, activeProject, (activeProject.draftGraphScale || .85) + (draftAction === 'in' ? .12 : -.12));
      return;
    }
    if (e.target.closest('[data-workflow-focus]')) {
      var focusViewport=view.querySelector('[data-workflow-viewport]:not([data-draft-workflow])'), personalTask=activeProject.demoV2&&demoActions(activeProject)[0], focusId=activeProject.demoV2?(activeProject.selectedMapNode||(personalTask&&personalTask.nodeId)|| (activeProject.currentUserId==='demo-yue'?'release':activeProject.currentUserId==='demo-lin'?'copy':null)):activeProject.selectedGeneratedNodeId;
      if (!focusId && activeProject.newExperience) { var focusState=newProjectWorkState(activeProject); focusId=(focusState.actions[0]||focusState.agentTasks[0]||focusState.waiting[0]||{}).nodeId; }
      var focusNode=focusViewport&&focusViewport.querySelector('[data-map-node="'+focusId+'"],[data-new-map-node="'+focusId+'"]');
      if (focusNode) { var focusScale=graphScale(activeProject,graphKeys(focusViewport)); activeProject.mapPanX=focusViewport.clientWidth/2-(parseFloat(focusNode.style.left)+focusNode.offsetWidth/2)*focusScale; activeProject.mapPanY=focusViewport.clientHeight/2-(parseFloat(focusNode.style.top)+focusNode.offsetHeight/2)*focusScale; applyGraphView(focusViewport,activeProject); }
      else fitGraph(focusViewport,activeProject);
      return;
    }
    var inspectEdge=e.target.closest('[data-workflow-edge-open]');
    if (inspectEdge) { var edgeKey=inspectEdge.getAttribute('data-workflow-edge-open');if(activeProject.selectedWorkflowEdge!==edgeKey)activeProject.workflowEdgePopover=null;activeProject.selectedWorkflowEdge=edgeKey; activeProject.selectedMapNode=null; activeProject.selectedGeneratedNodeId=null; activeProject.workflowNodePopover=null; render(); return; }
    if (e.target.closest('[data-workflow-edge-close]')) { activeProject.selectedWorkflowEdge=null;activeProject.workflowEdgePopover=null; render(); return; }
    if (activeProject && activeProject.newExperience) {
      if (e.target.closest('[data-project-sample]')) {
        activeProject.projectNarrative = sampleProjectNarrative();
        var sampleBox = view.querySelector('[data-project-narrative]'); if (sampleBox) sampleBox.value = activeProject.projectNarrative;
        return;
      }
      var fileRemove = e.target.closest('[data-project-file-remove]');
      if (fileRemove) { activeProject.intakeFiles.splice(Number(fileRemove.getAttribute('data-project-file-remove')), 1); render(); return; }
      if (e.target.closest('[data-project-intake-submit]')) {
        var narrativeBox = view.querySelector('[data-project-narrative]');
        activeProject.projectNarrative = narrativeBox ? narrativeBox.value.trim() : activeProject.projectNarrative.trim();
        if (!activeProject.projectNarrative) { toast('请先写一段项目说明，或填入演示内容'); if (narrativeBox) narrativeBox.focus(); return; }
        deriveProjectBrief(activeProject);
        if (activeProject.name === '未命名项目') { activeProject.name = suggestedProjectName(activeProject); if (window.leBuddyRefreshProjectNav) window.leBuddyRefreshProjectNav(); }
        window.ProjectCreation.begin(activeProject,creationHooks(activeProject)); return;
      }
      if (e.target.closest('[data-project-intake-edit]') && canEditProjectMap(activeProject) && activeProject.generatedPlan.status === 'draft') { activeProject.creation.phase='intake'; render(); return; }
      if (e.target.closest('[data-new-map-edit]') && canEditProjectMap(activeProject) && activeProject.generatedPlan && activeProject.generatedPlan.status === 'published') {
        activeProject.mapEditSnapshot = JSON.stringify(activeProject.generatedPlan.nodes);
        activeProject.draftGraphScale = Math.max(.85, activeProject.draftGraphScale || .85);
        activeProject.draftScrollLeft = 0; activeProject.draftScrollTop = 0;
        activeProject.mapEditMode = true; render(); return;
      }
      if (e.target.closest('[data-new-map-cancel]') && activeProject.mapEditMode && canEditProjectMap(activeProject)) {
        if (activeProject.mapEditSnapshot) activeProject.generatedPlan.nodes = JSON.parse(activeProject.mapEditSnapshot);
        activeProject.mapEditSnapshot = null; activeProject.mapRevisionPreview = null; activeProject.mapEditMode = false; render(); return;
      }
      if (e.target.closest('[data-new-map-preview-close]')) { activeProject.mapRevisionPreview = null; render(); return; }
      if (e.target.closest('[data-new-map-save]') && activeProject.mapEditMode && canEditProjectMap(activeProject)) {
        var revisedPlan = activeProject.generatedPlan;
        if (!revisedPlan.nodes.length || revisedPlan.nodes.some(function (node) { return !node.title.trim() || !node.ownerId || !node.output.trim() || !node.acceptance.trim(); })) { toast('请先补全每个节点的名称、负责人、交付物与完成标准'); return; }
        var graphError=window.ProjectCreation.dependencyError(revisedPlan.nodes)||(activeProject.creation&&window.ProjectCreation.recalculate(activeProject).error);if(graphError){toast(graphError);return;}
        var revision = mapRevisionDiff(JSON.parse(activeProject.mapEditSnapshot || '[]'), revisedPlan.nodes);
        if (revision.layoutOnly) { activeProject.mapEditSnapshot = null; activeProject.mapEditMode = false; render(); toast('视图布局已保存，计划版本未变化'); return; }
        activeProject.mapRevisionPreview = revision; render();
        var preview = view.querySelector('.map-revision-preview'); if (preview) preview.scrollIntoView({ block: 'center', behavior: 'auto' });
        return;
      }
      if (e.target.closest('[data-new-map-confirm]') && activeProject.mapEditMode && canEditProjectMap(activeProject)) {
        var revisedPlan = activeProject.generatedPlan, revision = mapRevisionDiff(JSON.parse(activeProject.mapEditSnapshot || '[]'), revisedPlan.nodes);
        if (revision.layoutOnly) { activeProject.mapRevisionPreview = null; render(); return; }
        activeProject.mapRevisionResetIds = revision.affectedIds;
        revisedPlan.version += 1; revisedPlan.events.push({ type: 'plan-revised', actor: '我', summary: revision.changes.join('；') });
        revisedPlan.history = revisedPlan.history || [];
        revisedPlan.history.push({ version: revisedPlan.version, id: revisedPlan.id + '-v' + revisedPlan.version, summary: revision.changes.join('；'), nodes: JSON.parse(JSON.stringify(revisedPlan.nodes)) });
        syncPublishedPlan(activeProject);
        activeProject.mapEditSnapshot = null; activeProject.mapRevisionPreview = null; activeProject.mapEditMode = false; activeProject.selectedGeneratedNodeId = null;
        if (window.leBuddyRefreshProjectNav) window.leBuddyRefreshProjectNav();
        if (window.leBuddyRefreshWorkbench) window.leBuddyRefreshWorkbench();
        render(); toast('地图已保存为 v' + revisedPlan.version + '，相关待办已同步 · 本地演示'); return;
      }
      var removeLink = e.target.closest('[data-workflow-link-remove]');
      if (removeLink && mapNodesEditable(activeProject)) {
        var pair = removeLink.getAttribute('data-workflow-link-remove').split('|');
        var targetNode = activeProject.generatedPlan.nodes.filter(function (node) { return node.id === pair[1]; })[0];
        if (targetNode) { targetNode.dependsOn = targetNode.dependsOn.filter(function (id) { return id !== pair[0]; }); if(activeProject.creation)window.ProjectCreation.changed(activeProject,'dependencies'); render(); toast('已移除依赖连线'); }
        return;
      }
      if (e.target.closest('[data-workflow-out],[data-workflow-in]')) return;
      var generatedNode = e.target.closest('[data-new-map-node]');
      if (generatedNode) { var generatedId = generatedNode.getAttribute('data-new-map-node'); if(activeProject.selectedGeneratedNodeId!==generatedId)activeProject.workflowNodePopover=null; activeProject.selectedGeneratedNodeId = activeProject.selectedGeneratedNodeId === generatedId ? null : generatedId; activeProject.selectedWorkflowEdge=null; activeProject.workflowEdgePopover=null; render(); if(activeProject.selectedGeneratedNodeId)focusRenderedWorkflowNode(activeProject.selectedGeneratedNodeId); return; }
      if (e.target.closest('[data-new-map-close]')) { activeProject.selectedGeneratedNodeId = null; activeProject.workflowNodePopover=null; render(); return; }
      var generatedComplete = e.target.closest('[data-new-map-complete]');
      if (generatedComplete) {
        var generatedTodos = (activeProject.workPackages || []).reduce(function (out, item) { return out.concat(item.todos || []); }, []);
        var completedTodo = generatedTodos.filter(function (todo) { return todo.id === generatedComplete.getAttribute('data-new-map-complete'); })[0];
        if(window.ProjectExecution&&completedTodo){window.ProjectExecution.init(activeProject);if(completedTodo.assignee===activeProject.currentUserId)openGeneratedAction(completedTodo.nodeId);else if((activeProject.agents||[]).some(function(a){return a.id===completedTodo.assignee;}))window.ProjectDetail.openTodoById(completedTodo.id);else window.ProjectExecution.simulate(activeProject,completedTodo);return;}
        if (completedTodo && (completedTodo.dependsOn || []).every(function (id) { var upstream = generatedTodos.filter(function (todo) { return todo.nodeId === id; })[0]; return upstream && upstream.done; })) {
          completedTodo.done = true;
          var assignedAgent = (activeProject.agents || []).filter(function (agent) { return agent.id === completedTodo.assignee; })[0];
          activeProject.generatedPlan.events.push({ type: assignedAgent ? 'agent-delivered' : 'action-completed', targetId: completedTodo.nodeId, planVersionId: completedTodo.planVersionId, actor: assignedAgent ? assignedAgent.name : '我', summary: completedTodo.title + '已完成，下游已解锁', output: assignedAgent ? completedTodo.description : '人工确认完成' });
          if (window.leBuddyRefreshProjectNav) window.leBuddyRefreshProjectNav();
          if (window.leBuddyRefreshWorkbench) window.leBuddyRefreshWorkbench();
          render(); toast((assignedAgent ? '已模拟 ' + assignedAgent.name + ' 交付' : '节点已完成') + '，下游事项已更新 · 本地演示');
        }
        return;
      }
      if (e.target.closest('[data-new-plan-generate]') && canEditProjectMap(activeProject)) {
        deriveProjectBrief(activeProject);
        generateNewProjectPlan(activeProject);
        render(); toast('已生成待审阅地图草案 · 本地模板演示'); return;
      }
      if (e.target.closest('[data-new-plan-add]') && mapNodesEditable(activeProject)) {
        var draftNodes = activeProject.generatedPlan.nodes;
        var addedNode = { id: 'node-' + (++seq), title: '新增工作结果', ownerId: '', reviewerId:'new-owner', output: '', acceptance: '', dependsOn: [] };
        draftNodes.push(addedNode);
        if(activeProject.creation)window.ProjectCreation.changed(activeProject,'tasks');
        activeProject.selectedDraftNodeId = addedNode.id;
        render(); focusDraftNode(addedNode.id); return;
      }
      var removeDraftNode = e.target.closest('[data-new-plan-remove]');
      if (removeDraftNode && mapNodesEditable(activeProject)) {
        var removedId = removeDraftNode.getAttribute('data-new-plan-remove');
        var removedNode = activeProject.generatedPlan.nodes.find(function (node) { return node.id === removedId; });
        if (!removedNode) return;
        var deleteProject = activeProject;
        var deleteMask = pdDialog('pdNodeDeleteMask', '删除节点？',
          '<p class="workflow-delete-description">确定删除“<strong>' + esc(removedNode.title) + '</strong>”？该节点及其关联连线将被移除，其他节点会保留。</p>',
          'pdNodeDeleteConfirm', '删除节点', '删除后无法恢复');
        var deleteConfirm = deleteMask.querySelector('#pdNodeDeleteConfirm');
        deleteConfirm.className = 'btn btn--sm workflow-delete-confirm';
        deleteMask.querySelector('[data-pd-dialog-close]').innerHTML = icon('basic-close-16.svg', 16);
        var cancelDelete = deleteMask.querySelector('.pd-dialog__foot [data-pd-dialog-close]');
        cancelDelete.focus();
        function cancelNodeDelete() { closePdDialogs(); if (removeDraftNode.isConnected) removeDraftNode.focus(); }
        deleteMask.addEventListener('click', function (event) {
          if (event.target === deleteMask || event.target.closest('[data-pd-dialog-close]')) { cancelNodeDelete(); return; }
          if (!event.target.closest('#pdNodeDeleteConfirm')) return;
          if (deleteProject !== activeProject || !mapNodesEditable(deleteProject)) { cancelNodeDelete(); return; }
          deleteProject.generatedPlan.nodes = deleteProject.generatedPlan.nodes.filter(function (node) { return node.id !== removedId; });
          deleteProject.generatedPlan.nodes.forEach(function (node) { node.dependsOn = node.dependsOn.filter(function (id) { return id !== removedId; }); });
          if (deleteProject.selectedDraftNodeId === removedId) deleteProject.selectedDraftNodeId = deleteProject.generatedPlan.nodes[0] && deleteProject.generatedPlan.nodes[0].id;
          if(deleteProject.creation)window.ProjectCreation.changed(deleteProject,'tasks');
          closePdDialogs(); render();
          var nextField = document.querySelector('#projectView [data-new-plan-field="title"], #projectView [data-new-plan-add]');
          if (nextField) nextField.focus({ preventScroll: true });
        });
        deleteMask.addEventListener('keydown', function (event) {
          if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancelNodeDelete(); }
          if (event.key === 'Tab') {
            var buttons = deleteMask.querySelectorAll('button');
            var first = buttons[0], last = buttons[buttons.length - 1];
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
          }
        });
        return;
      }
      var selectDraftNode=e.target.closest('[data-new-plan-select]');
      if(selectDraftNode&&mapNodesEditable(activeProject)){activeProject.selectedDraftNodeId=selectDraftNode.getAttribute('data-new-plan-select');render();return;}
      if (e.target.closest('[data-new-plan-publish]') && activeProject.generatedPlan && activeProject.generatedPlan.status === 'draft') {
        var publishPlan = activeProject.generatedPlan;
        if (!publishPlan.nodes.length || publishPlan.nodes.some(function (node) { return !node.title.trim() || !node.ownerId || !node.output.trim() || !node.acceptance.trim(); })) {
          toast('请先补全每个节点的名称、负责人、交付物与完成标准'); return;
        }
        if(activeProject.creation&&!window.ProjectCreation.approve(activeProject)){render();return;}
        if(!activeProject.creation&&!canEditProjectMap(activeProject))return;
        publishPlan.status = 'published'; publishPlan.approvedBy = publishPlan.approvedBy || '我';
        publishPlan.events.push({ type: 'plan-published', summary: '项目负责人审阅并发布地图 v1' });
        publishPlan.history = [{ version: 1, id: publishPlan.id + '-v1', summary: '根据项目说明生成并经所有者确认', nodes: JSON.parse(JSON.stringify(publishPlan.nodes)) }];
        syncPublishedPlan(activeProject);
        if(activeProject.creation)activeProject.creation.scrollToMap=true;
        if (window.leBuddyRefreshProjectNav) window.leBuddyRefreshProjectNav();
        if (window.leBuddyRefreshWorkbench) window.leBuddyRefreshWorkbench();
        render(); toast('地图 v1 已发布，节点待办现可按依赖执行 · 本地演示'); return;
      }
      if (e.target.closest('[data-new-goal-save]')) {
        var goalInput = view.querySelector('#newProjectGoal');
        var goal = goalInput && goalInput.value.trim();
        if (!goal) { if (goalInput) goalInput.focus(); return; }
        activeProject.projectGoal = goal;
        if (activeProject.name === '未命名项目') { activeProject.name = goal.length > 18 ? goal.slice(0, 18) : goal; if (window.leBuddyRefreshProjectNav) window.leBuddyRefreshProjectNav(); }
        render();
        return;
      }
      if (e.target.closest('[data-new-goal-edit]')) { activeProject.projectGoal = ''; activeProject.generatedPlan = null; render(); return; }
      if (e.target.closest('[data-new-package-add]')) {
        if (activeProject.generatedPlan && activeProject.generatedPlan.status === 'published') return;
        var packageInput = view.querySelector('#newPackageTitle');
        var packageTitle = packageInput && packageInput.value.trim();
        if (!packageTitle) { if (packageInput) packageInput.focus(); return; }
        var addedPackage = { id: 'wp' + (++seq), title: packageTitle, todos: [] };
        activeProject.workPackages.push(addedPackage);
        activeProject.activePackageId = addedPackage.id;
        render();
        return;
      }
      var newPackage = e.target.closest('[data-new-package]');
      if (newPackage) { activeProject.activePackageId = newPackage.getAttribute('data-new-package'); render(); return; }
      if (e.target.closest('[data-new-todo-add]')) {
        if (activeProject.generatedPlan && activeProject.generatedPlan.status === 'published') return;
        var todoInput = view.querySelector('#newTodoTitle');
        var todoTitle = todoInput && todoInput.value.trim();
        if (!todoTitle) { if (todoInput) todoInput.focus(); return; }
        var currentPackage = activeProject.workPackages.filter(function (item) { return item.id === activeProject.activePackageId; })[0];
        if (currentPackage) {
          var addedTodo = { id: 'wpt' + (++seq), title: todoTitle, description: '', assignee: 'new-owner', due: '', done: false, createdAt: Date.now() };
          currentPackage.todos.push(addedTodo);
          activeProject.activeNewTodoId = addedTodo.id;
        }
        render();
        return;
      }
      var todoOpenNew = e.target.closest('[data-new-todo-open]');
      if (todoOpenNew) { activeProject.activeNewTodoId = todoOpenNew.getAttribute('data-new-todo-open'); render(); return; }
      if (e.target.closest('[data-new-todo-close]')) { activeProject.activeNewTodoId = null; render(); return; }
      if (e.target.closest('[data-new-todo-save]')) {
        var editedTodo = (activeProject.workPackages || []).reduce(function (found, item) { return found || (item.todos || []).filter(function (todo) { return todo.id === activeProject.activeNewTodoId; })[0]; }, null);
        if (!editedTodo) return;
        if (editedTodo.nodeId) { toast('已发布计划中的字段需在新版本修改'); return; }
        var titleInput = view.querySelector('[data-new-todo-title]');
        if (!titleInput.value.trim()) { titleInput.focus(); return; }
        editedTodo.title = titleInput.value.trim();
        editedTodo.description = view.querySelector('[data-new-todo-description]').value.trim();
        editedTodo.assignee = view.querySelector('[data-new-todo-assignee]').value;
        editedTodo.due = view.querySelector('[data-new-todo-due]').value;
        render();
        toast('待办详情已保存 · 本地演示');
        return;
      }
      var todoToggle = e.target.closest('[data-new-todo-toggle]');
      if (todoToggle) {
        var allPackageTodos = activeProject.workPackages.reduce(function (out, item) { return out.concat(item.todos || []); }, []);
        var toggled = allPackageTodos.filter(function (todo) { return todo.id === todoToggle.getAttribute('data-new-todo-toggle'); })[0];
        if (toggled && !toggled.done && (toggled.dependsOn || []).some(function (id) { var upstream = allPackageTodos.filter(function (todo) { return todo.nodeId === id; })[0]; return !upstream || !upstream.done; })) { toast('前置节点尚未完成，暂不能标记完成'); return; }
        if (toggled) { toggled.done = !toggled.done; if (activeProject.generatedPlan && toggled.nodeId) activeProject.generatedPlan.events.push({ type: toggled.done ? 'action-completed' : 'action-reopened', targetId: toggled.nodeId, summary: toggled.title + (toggled.done ? '已完成，下游已解锁' : '已重新打开') }); }
        render();
        return;
      }
      var todoFocus = e.target.closest('[data-new-todo-focus]');
      if (todoFocus) {
        activeProject.workPackages.forEach(function (item) { if ((item.todos || []).some(function (todo) { return todo.id === todoFocus.getAttribute('data-new-todo-focus'); })) activeProject.activePackageId = item.id; });
        activeProject.activeNewTodoId = todoFocus.getAttribute('data-new-todo-focus');
        render();
        return;
      }
    }
    if (e.target.closest('[data-project-assets-open]') && activeProject) {
      activeProject.assetPageOpen = true;
      activeProject.assetFilter = 'docs';
      activeProject.assetSearchOpen = false;
      activeProject.assetQuery = '';
      render();
      return;
    }
    var resultMode = e.target.closest('[data-result-mode]');
    if (resultMode) { activeProject.resultFileMode = resultMode.getAttribute('data-result-mode'); render(); return; }
    var assetFilter = e.target.closest('[data-project-assets-filter]');
    if (assetFilter && activeProject) {
      activeProject.assetFilter = assetFilter.getAttribute('data-project-assets-filter');
      render();
      return;
    }
    var assetNode = e.target.closest('[data-project-asset-node]');
    if (assetNode && activeProject) {
      activeProject.assetPageOpen = false;
      activeProject.selectedMapNode = assetNode.getAttribute('data-project-asset-node');
      render();
      return;
    }
    var mapToggle = e.target.closest('[data-map-toggle]');
    if (mapToggle && activeProject) {
      var panel = mapToggle.getAttribute('data-map-toggle');
      if (panel === 'overview') activeProject.mapOverviewOpen = !activeProject.mapOverviewOpen;
      if (panel === 'personal') activeProject.mapPersonalOpen = !activeProject.mapPersonalOpen;
      render();
      return;
    }
    if (e.target.closest('[data-map-close]') && activeProject) {
      activeProject.selectedMapNode = null;
      render();
      return;
    }
    var mapNode = e.target.closest('[data-map-node]');
    if (mapNode && activeProject) {
      var nextNode = mapNode.getAttribute('data-map-node');
      if(activeProject.selectedMapNode!==nextNode)activeProject.workflowNodePopover=null;
      activeProject.selectedMapNode = activeProject.selectedMapNode === nextNode ? null : nextNode;
      activeProject.selectedWorkflowEdge = null;
      activeProject.workflowEdgePopover = null;
      render();
      if(activeProject.selectedMapNode)focusRenderedWorkflowNode(activeProject.selectedMapNode);
      return;
    }
    if (e.target.closest('[data-demo-deliver-design]')) {
      if(window.ProjectExecution){window.ProjectExecution.init(activeProject);window.ProjectDetail.openTodoById('demo-design');return;}
      var delivered = demoTodo(activeProject, 'demo-design');
      if (delivered && activeProject.demoDecision && delivered.status !== 'done') {
        delivered.status = 'done';
        activeProject.deliverables.push({ id: 'deliverable-design-v1', nodeId: 'design', sourceId: 'decision-title', title: '桌面端最终页面预览 v1', status: 'ready' });
        demoEvent(activeProject, 'deliverable-submitted', delivered.id, '页面设计 Agent', '交付桌面端最终页面预览 v1；页面标题与描述核对已解锁');
        (activeProject.convTasks || []).forEach(function (task) { if (task.id === 'demo-design-handoff') task.status = 'done'; });
        if (window.leBuddyRefreshProjectNav) window.leBuddyRefreshProjectNav();
        render();
        toast('设计稿已交付，页面标题与描述核对现可处理');
      }
      return;
    }
    if (e.target.closest('[data-demo-deliver-mobile]')) {
      if(window.ProjectExecution){window.ProjectExecution.init(activeProject);window.ProjectDetail.openTodoById('demo-mobile');return;}
      var mobile = demoTodo(activeProject, 'demo-mobile');
      if (mobile && activeProject.demoDecision && mobile.status !== 'done') {
        mobile.status = 'done';
        activeProject.deliverables.push({ id: 'deliverable-mobile-v1', nodeId: 'mobile', sourceId: 'decision-title', title: '390px 首屏最终校验结果', status: 'ready' });
        demoEvent(activeProject, 'deliverable-submitted', mobile.id, '页面设计 Agent', '按 D-02 完成移动端首屏最终校验');
        (activeProject.convTasks || []).forEach(function (task) { if (task.id === 'demo-mobile') task.status = 'done'; });
        if (window.leBuddyRefreshProjectNav) window.leBuddyRefreshProjectNav();
        render(); toast('移动端结果已交付，发布检查将按输入条件解锁');
      }
      return;
    }
    if (e.target.closest('[data-demo-run-check]')) {
      if(window.ProjectExecution){window.ProjectExecution.init(activeProject);window.ProjectDetail.openTodoById('demo-release-check');return;}
      var check = demoTodo(activeProject, 'demo-release-check');
      if (check && demoTestReady(activeProject) && check.status !== 'done') {
        check.status = 'done';
        activeProject.deliverables.push({ id: 'deliverable-check-report', nodeId: 'test', sourceId: 'source-checklist', title: '12 项发布检查报告 · 全部通过', status: 'ready' });
        demoEvent(activeProject, 'check-passed', check.id, '测试 Agent', '12 项检查全部通过；报告已交给岳峰审批');
        (activeProject.convTasks || []).forEach(function (task) { if (task.id === 'demo-release-check') task.status = 'done'; });
        if (window.leBuddyRefreshProjectNav) window.leBuddyRefreshProjectNav();
        render(); toast('发布检查已通过，等待岳峰确认上线');
      }
      return;
    }
    if (e.target.closest('[data-demo-approve-release]')) {
      if(window.ProjectExecution){window.ProjectExecution.init(activeProject);window.ProjectDetail.openTodoById('demo-release');return;}
      var release = demoTodo(activeProject, 'demo-release');
      if (release && release.assignee === activeProject.currentUserId && demoTodo(activeProject, 'demo-release-check').status === 'done' && release.status !== 'done') {
        release.status = 'done';
        demoEvent(activeProject, 'release-approved', release.id, '岳峰', '确认发布当前页面版本；本地演示，无真实上线操作');
        render(); toast('岳峰已确认上线 · 本地演示');
      }
      return;
    }
    var mapEvidence = e.target.closest('[data-map-evidence]');
    if (mapEvidence) {
      var evidenceId = mapEvidence.getAttribute('data-map-evidence');
      var evidenceFiles = { design: 'demo-preview-file', mobile: 'demo-preview-file', test: 'demo-check-file', release: 'demo-check-file', records: 'demo-copy-file' };
      var evidenceFile = (activeProject.assets || []).filter(function (x) { return x.id === (evidenceFiles[evidenceId] || 'demo-copy-file'); })[0];
      if (evidenceFile) openAssetPreview(evidenceFile);
      return;
    }
    if (e.target.closest('[data-consensus-toggle]')) {
      if (activeProject) { activeProject.consensusExpanded = !activeProject.consensusExpanded; render(); }
      return;
    }
    var titleOption = e.target.closest('[data-title-option]');
    if (titleOption && activeProject && !activeProject.demoDecision) {
      activeProject.selectedTitleOption = titleOption.getAttribute('data-title-option');
      renderTodoDetail(todoById('demo-title'));
      return;
    }
    if (e.target.closest('[data-demo-approve]')) {
      if(window.ProjectExecution){window.ProjectExecution.init(activeProject);window.ProjectDetail.openTodoById('demo-title');return;}
      var decisionTodo = todoById('demo-title');
      if (activeProject && decisionTodo && decisionTodo.assignee === activeProject.currentUserId) {
        var selectedText = activeProject.selectedTitleOption === 'long' ? '每个团队，都有自己的智能协作者' : '让复杂工作，协作更简单';
        var decision = { id: 'decision-title', type: '主标题决定', title: 'D-02 · 首页主标题', owner: '林然', status: '已确认', note: '选定「' + selectedText + '」；设计 Agent 按该版本完成桌面稿，并校验移动端首屏。' };
        activeProject.sources.push(decision);
        activeProject.deliverables.push({ id: 'deliverable-title', nodeId: 'copy', sourceId: decision.id, title: selectedText + ' · 最终文案与移动端约束', status: 'ready' });
        demoEvent(activeProject, 'decision-confirmed', decisionTodo.id, '林然', decision.note);
        demoEvent(activeProject, 'handoff-delivered', 'demo-design', '林然', 'D-02 最终文案与移动端约束交给页面设计 Agent');
        activeProject.demoDecision = true;
        activeProject.selectedMapNode = 'design';
        decisionTodo.status = 'done';
        decisionTodo.focus = false;
        var design = demoTodo(activeProject, 'demo-design');
        if (design) design.status = 'doing';
        startContentDesign(activeProject);
        (activeProject.convTasks||[]).forEach(function(task){if(task.id==='demo-design-handoff'){task.status='doing';task.latest='已收到 D-02 最终主标题，正在完成桌面端最终稿。';task.currentStep='根据最终文案完成桌面稿';}});
        if (window.leBuddyRefreshProjectNav) window.leBuddyRefreshProjectNav();
        historyOf(decisionTodo).unshift({ id: 'h' + (++seq), time: nowText(), author: '林然', kind: 'update', changes: [{ key: '状态', from: '进行中', to: '已完成' }] });
        closeTodoDetail();
        activeTab = 'pulse';
        render();
        toast('已确认主标题，并自动交接给页面设计 Agent');
      }
      return;
    }
    var pulseTab = e.target.closest('[data-pulse-tab]');
    if (pulseTab) {
      activeTab = pulseTab.getAttribute('data-pulse-tab') || 'pulse';
      render();
      return;
    }
    var pulseTodo = e.target.closest('[data-pulse-todo]');
    if (pulseTodo) {
      var pt = todoById(pulseTodo.getAttribute('data-pulse-todo'));
      if (pt) { activeTab = 'work'; render(); openTodoDetail(pt); }
      return;
    }
    /* 折叠 / 展开 AI 项目引导 */
    if (e.target.closest('[data-guide-toggle]')) {
      if (activeProject) { activeProject.guideCollapsed = !activeProject.guideCollapsed; render(); }
      return;
    }
    /* 资产预览「⋯」菜单 */
    var assetMore = e.target.closest('[data-asset-more]');
    if (assetMore) {
      var mf = (activeProject.assets || []).filter(function (x) { return x.id === previewAssetId; })[0];
      if (mf) openAssetMenu(assetMore, mf);
      return;
    }
    /* 打开项目资产预览（含历史版本 / 恢复） */
    var assetOpen = e.target.closest('[data-asset-open]');
    if (assetOpen) {
      var fid = assetOpen.getAttribute('data-asset-open');
      var file = (activeProject.assets || []).filter(function (x) { return x.id === fid; })[0];
      if (file) openAssetPreview(file);
      return;
    }
    var projectPageTab = e.target.closest('[data-project-page-tab]');
    if (projectPageTab && activeProject) {
      activeProject.projectPageTab = projectPageTab.getAttribute('data-project-page-tab') || 'map';
      activeProject.assetPageOpen = false;
      activeProject.taskIndexOpen = false;
      render();
      return;
    }
    /* 页签切换 */
    var tab = e.target.closest('[data-tab]');
    if (tab) {
      activeTab = tab.getAttribute('data-tab');
      var tabs = view.querySelectorAll('.pd-tab');
      Array.prototype.forEach.call(tabs, function (b) {
        var on = b === tab;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', String(on));
      });
      renderPanel();
      return;
    }
    /* 添加待办：弹窗填写内容 */
    var add = e.target.closest('[data-add-todo]');
    if (add) { openTodoForm('create', null, add.getAttribute('data-add-todo')); return; }
    /* 修改待办：弹窗编辑并记录变更 */
    if (e.target.closest('[data-todo-edit]')) { openTodoForm('edit', todoById(previewTodoId)); return; }
    /* 分配成员 */
    var asg = e.target.closest('[data-assign]');
    if (asg) { openAssignPop(asg, asg.getAttribute('data-assign')); return; }
    var statusMenu = e.target.closest('[data-status-menu]');
    if (statusMenu) { openStatusPop(statusMenu, statusMenu.getAttribute('data-status-menu')); return; }
    /* 打开待办详情 */
    var todoOpen = e.target.closest('[data-todo-open]');
    if (todoOpen) {
      var todo = todoById(todoOpen.getAttribute('data-todo-open'));
      if (todo) openTodoDetail(todo);
      return;
    }
    /* 关闭待办详情 */
    if (e.target.closest('[data-todo-close]')) { closeTodoDetail(); return; }
    /* 从待办打开来源任务 */
    if (e.target.closest('[data-todo-source]')) { openTodoSource(); return; }
    /* 在对话框继续处理该待办 */
    if (e.target.closest('[data-todo-continue]')) {
      var ct = todoById(previewTodoId);
      if (ct && window.leBuddyTodoContext) window.leBuddyTodoContext(activeProject, ct, { focus: true });
      return;
    }
    /* 添加待办评论 */
    if (e.target.closest('[data-todo-comment-send]')) { submitTodoComment(); return; }
    /* 提醒其他负责人 */
    if (e.target.closest('[data-todo-remind]')) { openRemind(todoById(previewTodoId)); return; }
    /* 打开对话任务：进入任务视图，展示与 Agent 的对话历史 */
    var openBtn = e.target.closest('[data-open-task]');
    if (openBtn || e.target.closest('[data-conv-task]')) {
      var node = openBtn || e.target.closest('[data-conv-task]');
      var tid = node.getAttribute('data-task-id') || node.getAttribute('data-conv-task');
      var task = (activeProject.convTasks || []).filter(function (x) { return x.id === tid; })[0];
      if (task && window.leBuddyOpenTask) {
        window.leBuddyOpenTask(activeProject, {
          id: task.id, title: task.title, status: task.status, agent: task.agent, time: task.time
        });
      }
      return;
    }
    /* 邀请成员 */
    if (e.target.closest('[data-invite]')) {
      var projectMembersMenu = view.querySelector('.pd-project-members');
      if (projectMembersMenu) projectMembersMenu.open = false;
      openInvite();
      return;
    }
    /* 成员「⋯」二级菜单：删除成员 */
    var mm = e.target.closest('[data-member-more]');
    if (mm) { openMemberMenu(mm, mm.getAttribute('data-member-more')); return; }
    /* 保存项目背景 */
    if (e.target.closest('[data-save-bg]')) {
      var ta = document.getElementById('pdBg');
      if (ta) activeProject.bg = ta.value;
      toast('已保存项目背景设定 · 本地演示');
      return;
    }
    /* 连接器连接/断开 */
    var cn = e.target.closest('[data-connector]');
    if (cn) {
      var c = activeProject.connectors.filter(function (x) { return x.id === cn.getAttribute('data-connector'); })[0];
      if (c) { c.on = !c.on; renderPanel(); }
      return;
    }
    /* 技能启用/停用 */
    var sk = e.target.closest('[data-skill]');
    if (sk) {
      var skObj = activeProject.skills.filter(function (x) { return x.id === sk.getAttribute('data-skill'); })[0];
      if (skObj) { skObj.on = !skObj.on; renderPanel(); }
      return;
    }
    /* 头部重命名 */
    if (e.target.closest('#pdRename')) startTitleEdit();
    var title = e.target.closest('#pdTitle');
    if (title) startTitleEdit();
  }

  function onViewChange(e) {
    if (activeProject && activeProject.newExperience) {
      if(window.ProjectCreation.change(activeProject,e,creationHooks(activeProject)))return;
      var creationField=e.target.closest('[data-creation-field]');
      if(creationField){window.ProjectCreation.field(activeProject,creationField.getAttribute('data-creation-field'),creationField.value,creationHooks(activeProject));return;}
      var projectFileInput = e.target.closest('[data-project-file]');
      if (projectFileInput && canEditProjectMap(activeProject)) {
        var fileProject = activeProject;
        Promise.all(Array.prototype.slice.call(projectFileInput.files || []).map(function (file) {
          if (/\.(txt|md)$/i.test(file.name) && file.size <= 1024 * 1024) return file.text().then(function (content) { return { name: file.name, size: file.size, text: content.slice(0, 20000) }; });
          return Promise.resolve({ name: file.name, size: file.size, text: '' });
        })).then(function (items) { fileProject.intakeFiles = (fileProject.intakeFiles || []).concat(items); if (activeProject === fileProject) render(); });
        return;
      }
      var briefField = e.target.closest('[data-new-brief]');
      if (briefField && (!activeProject.generatedPlan || activeProject.generatedPlan.status === 'draft')) { activeProject.projectBrief[briefField.getAttribute('data-new-brief')] = briefField.value.trim(); return; }
      var dependency = e.target.closest('[data-new-plan-dep]');
      if (dependency && mapNodesEditable(activeProject)) {
        var dependentNode = activeProject.generatedPlan.nodes.filter(function (item) { return item.id === dependency.getAttribute('data-node-id'); })[0];
        if (dependentNode) { var upstreamId = dependency.getAttribute('data-new-plan-dep'); if (dependency.checked && createsPlanCycle(activeProject.generatedPlan.nodes, upstreamId, dependentNode.id)) { dependency.checked = false; toast('这条依赖会形成循环'); return; } dependentNode.dependsOn = dependentNode.dependsOn.filter(function (id) { return id !== upstreamId; }); if (dependency.checked) dependentNode.dependsOn.push(upstreamId); if(activeProject.creation)window.ProjectCreation.changed(activeProject,'dependencies'); render(); }
        return;
      }
      var draftField = e.target.closest('[data-new-plan-field]');
      if (draftField && mapNodesEditable(activeProject)) {
        var node = activeProject.generatedPlan.nodes.filter(function (item) { return item.id === draftField.getAttribute('data-node-id'); })[0];
        if (node) { var key = draftField.getAttribute('data-new-plan-field'); node[key] = key === 'dependsOn' ? (draftField.value ? [draftField.value] : []) : draftField.value.trim(); if(activeProject.creation)window.ProjectCreation.changed(activeProject,key==='ownerId'?'people':'tasks'); render(); }
        return;
      }
    }
    if(e.target.matches('[data-task-filter-select]')){activeProject.taskListFilter=e.target.value;render();return;}
    if(e.target.matches('[data-task-sort]')){activeProject.taskListSort=e.target.value;render();return;}
    /* 待办详情内联字段变更：优先级 / 开始日期 / 截止日期 / 标签 */
    var fld = e.target.closest('[data-todo-field]');
    if (fld) {
      var ft = todoById(previewTodoId);
      if (ft) {
        var fkey = fld.getAttribute('data-todo-field');
        var fval = fkey === 'tags' ? fld.value.trim() : fld.value;
        if (applyTodoInlineField(ft, fkey, fval)) {
          renderPanel();
          renderTodoDetail(ft);
          toast('待办已更新 · 本地演示');
        }
      }
      return;
    }
    /* 待办状态变更 */
    var ts = e.target.closest('[data-todo-status]');
    if (ts) {
      var tt = todoById(ts.getAttribute('data-todo-status'));
      if (tt) {
        if (!applyTodoStatus(tt, ts.value)) ts.value = tt.status;
      }
      return;
    }
    /* 成员角色变更 */
    var sel = e.target.closest('[data-role]');
    if (sel) {
      var m = activeProject.members.filter(function (x) { return x.id === sel.getAttribute('data-role'); })[0];
      if (m) { m.role = sel.value; toast('角色已更新为「' + m.role + '」· 本地演示'); }
      return;
    }
    /* 定时任务开关 */
    var projectMemberRole = e.target.closest('[data-project-member-role]');
    if (projectMemberRole) {
      var projectMember = memberById(projectMemberRole.getAttribute('data-project-member-role'));
      if (projectMember) {
        if (isAgent(projectMember)) projectMember.projectRole = projectMemberRole.value;
        else projectMember.role = projectMemberRole.value;
        toast(projectMember.name + '的权限已更新为“' + projectMemberRole.value + '”');
      }
      return;
    }
    var sc = e.target.closest('[data-sched]');
    if (sc) {
      var t = activeProject.scheduled.filter(function (x) { return x.id === sc.getAttribute('data-sched'); })[0];
      if (t) t.on = sc.checked;
    }
  }

  function startTitleEdit(editTarget) {
    if (!canRenameProject(activeProject)) return;
    var h2 = editTarget || document.getElementById('pdTitle');
    if (!h2 || h2.getAttribute('contenteditable') === 'true') return;
    h2.setAttribute('contenteditable', 'true');
    h2.focus();
    var range = document.createRange();
    range.selectNodeContents(h2);
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    var done = false;
    function finish(save) {
      if (done) return;
      done = true;
      h2.removeAttribute('contenteditable');
      var v = (h2.textContent || '').trim();
      if (save && v) {
        activeProject.name = v;
        if (window.leBuddyProjectRenamed) window.leBuddyProjectRenamed(activeProject);
      } else {
        h2.textContent = activeProject.name;
      }
    }
    h2.onkeydown = function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); finish(true); h2.blur(); }
      else if (ev.key === 'Escape') { ev.preventDefault(); finish(false); h2.blur(); }
    };
    h2.onblur = function () { finish(true); h2.onblur = null; h2.onkeydown = null; };
  }

  /* 弹窗内事件（挂在 document，按需处理） */
  document.addEventListener('click', function (e) {
    var dockMore = e.target.closest('#pdAside [data-asset-more]');
    if (dockMore && activeProject && previewAssetId) {
      var dockFile = (activeProject.assets || []).filter(function (f) { return f.id === previewAssetId; })[0];
      if (dockFile) openAssetMenu(dockMore, dockFile);
      return;
    }
    if (e.target.closest('[data-invite-close]')) { closeInvite(); return; }
    if (e.target.closest('#pdInviteConfirm')) { confirmInvite(); return; }
    if (e.target.closest('#pdInviteMask') && !e.target.closest('.pd-dialog')) closeInvite();
    /* 资产预览：返回关闭 */
    if (e.target.closest('[data-asset-close]')) {
      if (window.FilePreviewTabs) window.FilePreviewTabs.closeAll();
      else closeAssetPreview();
      return;
    }
    if (e.target.closest('[data-asset-fullscreen]')) { toggleAssetFullscreen(); return; }
    /* 重命名 / 移动弹窗 */
    if (e.target.closest('[data-pd-dialog-close]')) { closePdDialogs(); return; }
    if (e.target.closest('#pdRenameConfirm')) { submitAssetRename(); return; }
    if (e.target.closest('#pdMoveConfirm')) { submitAssetMove(); return; }
    if (e.target.closest('#pdRemindConfirm')) { submitRemind(); return; }
    if (e.target.closest('#pdTodoConfirm')) { submitTodoForm(); return; }
    var dmask = e.target.closest('.pd-mask');
    if (dmask && !e.target.closest('.pd-dialog') &&
        (dmask.id === 'pdRenameMask' || dmask.id === 'pdMoveMask' || dmask.id === 'pdRemindMask' || dmask.id === 'pdTodoMask')) closePdDialogs();
  });
  document.addEventListener('input', function (e) {
    if (e.target.id === 'pdInviteSearch') refreshInvite();
  });
  document.addEventListener('change', function (e) {
    var pick = e.target.closest('[data-invite-pick]');
    if (pick) {
      var id = pick.getAttribute('data-invite-pick');
      if (pick.checked) {
        var inAgents = (activeProject.agentPool || []).some(function (x) { return x.id === id; });
        selectedInvites[id] = inAgents ? 'agent' : 'human';
      } else delete selectedInvites[id];
      refreshInvite();
    }
  });
  /* 待办详情内联编辑：标题 / 描述（contenteditable）失焦保存并记录变更 */
  document.addEventListener('focusout', function (e) {
    var node = e.target && e.target.closest ? e.target.closest('[data-todo-inline]') : null;
    if (!node || !document.body.contains(node)) return;
    var t = todoById(previewTodoId);
    if (!t) return;
    var key = node.getAttribute('data-todo-inline');
    var text = (node.textContent || '').trim();
    if (key === 'title') text = text.replace(/\s+/g, ' ');
    if (key === 'title' && !text) { node.textContent = t.title; return; }
    if (applyTodoInlineField(t, key, text)) {
      if (key === 'title') node.textContent = text;
      renderPanel();
      toast('待办已更新 · 本地演示');
    } else if (key === 'title' && node.textContent !== t.title) {
      node.textContent = t.title;
    }
  });
  document.addEventListener('keydown', function (e) {
    var inline = e.target && e.target.closest ? e.target.closest('[data-todo-inline]') : null;
    if (inline) {
      if (e.key === 'Escape') {
        e.preventDefault();
        var it = todoById(previewTodoId);
        if (it) inline.textContent = it[inline.getAttribute('data-todo-inline')] || '';
        inline.blur();
        return;
      }
      if (e.key === 'Enter' && inline.getAttribute('data-todo-inline') === 'title') {
        e.preventDefault(); inline.blur(); return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey && e.target && e.target.closest && e.target.closest('[data-todo-comment-input]')) {
      e.preventDefault(); submitTodoComment(); return;
    }
    if (e.key === 'Enter' && document.getElementById('pdRenameInput')) { e.preventDefault(); submitAssetRename(); return; }
    if (e.key === 'Enter' && document.getElementById('pdTodoMask') && !(e.target && e.target.tagName === 'TEXTAREA')) {
      e.preventDefault(); submitTodoForm(); return;
    }
    if (e.key === 'Escape') {
      if (activeProject && activeProject.basicProjectPanel) { activeProject.basicProjectPanel = null; render(); return; }
      if (window.FileVersions) window.FileVersions.closeMenu();
      if (document.getElementById('pdRenameMask') || document.getElementById('pdMoveMask') || document.getElementById('pdRemindMask') || document.getElementById('pdTodoMask')) { closePdDialogs(); return; }
      if (previewTodoId) { closeTodoDetail(); return; }
      if (previewAssetId && assetFullscreen) { e.preventDefault(); toggleAssetFullscreen(false); return; }
      if (previewAssetId) { closeAssetPreview(); return; }
      if (document.getElementById('pdInviteMask')) { closeInvite(); return; }
      if (pop) closePop();
    }
  });

  function mapNodesEditable(p) { return !!(canEditProjectMap(p) && p.generatedPlan && (!p.creation || p.creation.phase!=='pending') && (p.generatedPlan.status === 'draft' || p.mapEditMode)); }
  function createsPlanCycle(nodes, fromId, toId) {
    var byId = {};
    nodes.forEach(function (node) { byId[node.id] = node; });
    function upstream(id, seen) {
      if (id === toId) return true;
      if (seen[id] || !byId[id]) return false;
      seen[id] = true;
      return (byId[id].dependsOn || []).some(function (parentId) { return upstream(parentId, seen); });
    }
    return upstream(fromId, {});
  }
  function refreshCompactWorkflow(canvas) {
    canvas.removeAttribute('data-layout-key');
    canvas.setAttribute('data-layout-engine', 'manual');
    var positions = {}, byId = {}, mode = canvas.getAttribute('data-workflow-mode');
    canvas.querySelectorAll('.workflow-node').forEach(function (item) {
      var id = item.getAttribute(mode === 'demo' ? 'data-map-node' : 'data-new-map-node');
      positions[id] = { x: parseFloat(item.style.left), y: parseFloat(item.style.top) };
      byId[id] = { cls: item.classList.contains('is-done') ? 'done' : '' };
    });
    var width = Math.max(parseFloat(canvas.style.width), Math.max.apply(null, Object.keys(positions).map(function (id) { return positions[id].x + 236; }).concat([0])));
    var height = Math.max(parseFloat(canvas.style.height), Math.max.apply(null, Object.keys(positions).map(function (id) { return positions[id].y + 138; }).concat([0])));
    canvas.style.width = width + 'px'; canvas.style.height = height + 'px';
    var svg = canvas.querySelector('svg'); svg.setAttribute('width', width); svg.setAttribute('height', height);
    var renderEdges=JSON.parse(canvas.getAttribute('data-workflow-edges')),renderNodes=Object.keys(positions).map(function(id){return {id:id,cls:byId[id].cls,mapPosition:positions[id]};});
    var nodeHeight = canvas.querySelector('.workflow-node').offsetHeight;
    canvas.querySelector('[data-workflow-paths]').innerHTML=workflowPaths(workflowLayout(renderNodes,renderEdges,210,nodeHeight,90,34),renderEdges,210,nodeHeight,mode,activeProject&&activeProject.selectedWorkflowEdge);
  }
  var suppressWorkflowNodeClick = false;
  function onWorkflowPointerDown(e) {
    var nodeDetailHandle=e.target.closest('[data-workflow-node-drag]');
    if (nodeDetailHandle) {
      if(!activeProject||e.button!==0)return;
      var nodePopover=nodeDetailHandle.closest('.workflow-node-popover'),nodeBounds=nodePopover.closest('.workflow-viewport'),nodeVr=nodeBounds.getBoundingClientRect(),nodePr=nodePopover.getBoundingClientRect();
      var nodeStartX=e.clientX,nodeStartY=e.clientY,nodeLeft=nodePr.left-nodeVr.left,nodeTop=nodePr.top-nodeVr.top;
      e.preventDefault();e.stopPropagation();nodePopover.classList.add('is-dragging');
      function moveNodePopover(event){var x=Math.max(8,Math.min(Math.max(8,nodeBounds.clientWidth-nodePopover.offsetWidth-8),nodeLeft+event.clientX-nodeStartX)),y=Math.max(8,Math.min(Math.max(8,nodeBounds.clientHeight-nodePopover.offsetHeight-8),nodeTop+event.clientY-nodeStartY));activeProject.workflowNodePopover={x:Math.round(x),y:Math.round(y)};nodePopover.style.setProperty('left',activeProject.workflowNodePopover.x+'px','important');nodePopover.style.setProperty('top',activeProject.workflowNodePopover.y+'px','important');}
      function finishNodePopover(){window.removeEventListener('pointermove',moveNodePopover);window.removeEventListener('pointerup',finishNodePopover);window.removeEventListener('pointercancel',finishNodePopover);nodePopover.classList.remove('is-dragging');}
      window.addEventListener('pointermove',moveNodePopover);window.addEventListener('pointerup',finishNodePopover);window.addEventListener('pointercancel',finishNodePopover);
      return;
    }
    var viewport = e.target.closest('[data-workflow-viewport]');
    if (!viewport || !activeProject || e.button !== 0) return;
    var edgeHandle=e.target.closest('[data-workflow-edge-drag]');
    if (edgeHandle) {
      var popover=edgeHandle.closest('.workflow-edge-popover'),vr=viewport.getBoundingClientRect(),pr=popover.getBoundingClientRect();
      var startX=e.clientX,startY=e.clientY,left=pr.left-vr.left,top=pr.top-vr.top;
      e.preventDefault();e.stopPropagation();popover.classList.add('is-dragging');
      function movePopover(event){var x=Math.max(8,Math.min(Math.max(8,viewport.clientWidth-popover.offsetWidth-8),left+event.clientX-startX)),y=Math.max(8,Math.min(Math.max(8,viewport.clientHeight-popover.offsetHeight-8),top+event.clientY-startY));activeProject.workflowEdgePopover={x:Math.round(x),y:Math.round(y)};popover.style.left=activeProject.workflowEdgePopover.x+'px';popover.style.top=activeProject.workflowEdgePopover.y+'px';}
      function finishPopover(){window.removeEventListener('pointermove',movePopover);window.removeEventListener('pointerup',finishPopover);window.removeEventListener('pointercancel',finishPopover);popover.classList.remove('is-dragging');}
      window.addEventListener('pointermove',movePopover);window.addEventListener('pointerup',finishPopover);window.addEventListener('pointercancel',finishPopover);
      return;
    }
    if(e.target.closest('.workflow-node-popover,.workflow-edge-popover'))return;
    var sourcePort = e.target.closest('[data-workflow-out]');
    var compactNode = e.target.closest('.workflow-node');
    if (compactNode) {
      var compactCanvas = compactNode.closest('.workflow-canvas'), compactMode = compactCanvas.getAttribute('data-workflow-mode');
      var compactId = compactNode.getAttribute(compactMode === 'demo' ? 'data-map-node' : 'data-new-map-node');
      var compactX = e.clientX, compactY = e.clientY, compactLeft = parseFloat(compactNode.style.left), compactTop = parseFloat(compactNode.style.top), compactMoved = false;
      e.preventDefault();
      function moveCompact(event) {
        if (!compactMoved && Math.hypot(event.clientX - compactX, event.clientY - compactY) < 4) return;
        compactMoved = true;
        compactNode.classList.add('is-dragging');
        var scale = graphScale(activeProject, graphKeys(viewport));
        compactNode.style.left = Math.max(16, Math.round(compactLeft + (event.clientX - compactX) / scale)) + 'px';
        compactNode.style.top = Math.max(16, Math.round(compactTop + (event.clientY - compactY) / scale)) + 'px';
        refreshCompactWorkflow(compactCanvas);
      }
      function finishCompact(event) {
        window.removeEventListener('pointermove', moveCompact); window.removeEventListener('pointerup', finishCompact); window.removeEventListener('pointercancel', finishCompact);
        compactNode.classList.remove('is-dragging');
        if (!compactMoved) return;
        if (event.type === 'pointercancel') { compactNode.style.left = compactLeft + 'px'; compactNode.style.top = compactTop + 'px'; refreshCompactWorkflow(compactCanvas); return; }
        var position = { x: parseFloat(compactNode.style.left), y: parseFloat(compactNode.style.top) };
        if (compactMode === 'demo') { activeProject.mapNodePositions = activeProject.mapNodePositions || {}; activeProject.mapNodePositions[compactId] = position; }
        else { var savedNode = (activeProject.generatedPlan.nodes || []).filter(function (node) { return node.id === compactId; })[0]; if (savedNode) savedNode.mapPosition = position; }
        suppressWorkflowNodeClick = true;
        window.setTimeout(function () { suppressWorkflowNodeClick = false; }, 0);
      }
      window.addEventListener('pointermove', moveCompact); window.addEventListener('pointerup', finishCompact); window.addEventListener('pointercancel', finishCompact);
      return;
    }
    var dragHeader = e.target.closest('.new-plan-node--graph .new-plan-node__top');
    if (!sourcePort && dragHeader && mapNodesEditable(activeProject) && !e.target.closest('button,input,select,textarea')) {
      var card = dragHeader.closest('.new-plan-node--graph'), canvasForNode = card.closest('.workflow-canvas'), nodeId = card.getAttribute('data-new-plan-node');
      var startX = e.clientX, startY = e.clientY, originX = parseFloat(card.style.left), originY = parseFloat(card.style.top), moved = false;
      e.preventDefault(); e.stopPropagation(); card.classList.add('is-dragging');
      function moveNode(event) {
        var scale = graphScale(activeProject, graphKeys(viewport));
        var x = Math.max(16, Math.round(originX + (event.clientX - startX) / scale)), y = Math.max(16, Math.round(originY + (event.clientY - startY) / scale));
        if (x === originX && y === originY) return;
        moved = true; card.style.left = x + 'px'; card.style.top = y + 'px';
        var width = Math.max(parseFloat(canvasForNode.style.width), x + card.offsetWidth + 26), height = Math.max(parseFloat(canvasForNode.style.height), y + card.offsetHeight + 26);
        canvasForNode.style.width = width + 'px'; canvasForNode.style.height = height + 'px';
        var svg = canvasForNode.querySelector('svg'); svg.setAttribute('width', width); svg.setAttribute('height', height);
        var positions = {}, nodes = activeProject.generatedPlan.nodes;
        canvasForNode.querySelectorAll('[data-new-plan-node]').forEach(function (item) { positions[item.getAttribute('data-new-plan-node')] = { x: parseFloat(item.style.left), y: parseFloat(item.style.top) }; });
        var edges = nodes.reduce(function (out, node) { return out.concat((node.dependsOn || []).map(function (id) { return { from: id, to: node.id }; })); }, []);
        var byId = {}; nodes.forEach(function (node) { byId[node.id] = node; });
        canvasForNode.querySelector('[data-workflow-paths]').innerHTML = workflowPaths({ positions: positions, byId: byId }, edges, 220, 124, 'draft');
      }
      function finishNode(event) {
        window.removeEventListener('pointermove', moveNode); window.removeEventListener('pointerup', finishNode); window.removeEventListener('pointercancel', finishNode);
        card.classList.remove('is-dragging');
        if (moved && event.type !== 'pointercancel') {
          var node = activeProject.generatedPlan.nodes.filter(function (item) { return item.id === nodeId; })[0];
          if (node) node.mapPosition = { x: parseFloat(card.style.left), y: parseFloat(card.style.top) };
        }
      }
      window.addEventListener('pointermove', moveNode); window.addEventListener('pointerup', finishNode); window.addEventListener('pointercancel', finishNode);
      return;
    }
    if (!sourcePort) {
      if (e.target.closest('.new-plan-node--graph,.workflow-node,.workflow-edge-hit,.workflow-hint,button,input,select,textarea')) return;
      var keys = graphKeys(viewport), panStartX = e.clientX, panStartY = e.clientY, oldX = activeProject[keys.x] || 0, oldY = activeProject[keys.y] || 0, panMoved = false;
      e.preventDefault(); viewport.classList.add('is-panning');
      function moveCanvas(event) { if (Math.hypot(event.clientX - panStartX, event.clientY - panStartY) > 4) panMoved = true; activeProject[keys.x] = oldX + event.clientX - panStartX; activeProject[keys.y] = oldY + event.clientY - panStartY; applyGraphView(viewport, activeProject); }
      function finishCanvas() { window.removeEventListener('pointermove', moveCanvas); window.removeEventListener('pointerup', finishCanvas); window.removeEventListener('pointercancel', finishCanvas); viewport.classList.remove('is-panning'); if (panMoved) { suppressWorkflowNodeClick = true; window.setTimeout(function () { suppressWorkflowNodeClick = false; }, 0); } }
      window.addEventListener('pointermove', moveCanvas); window.addEventListener('pointerup', finishCanvas); window.addEventListener('pointercancel', finishCanvas);
      return;
    }
    if (!mapNodesEditable(activeProject)) return;
    var canvas = sourcePort.closest('.workflow-canvas'), svg = canvas && canvas.querySelector('svg');
    if (!svg) return;
    e.preventDefault(); e.stopPropagation();
    var sourceId = sourcePort.getAttribute('data-workflow-out'), line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    line.setAttribute('class', 'workflow-drag-line'); svg.appendChild(line);
    var scale = canvas.getBoundingClientRect().width / parseFloat(canvas.style.width);
    function point(clientX, clientY) { var rect = canvas.getBoundingClientRect(); return { x: (clientX - rect.left) / scale, y: (clientY - rect.top) / scale }; }
    var sourceRect = sourcePort.getBoundingClientRect(), start = point(sourceRect.left + sourceRect.width / 2, sourceRect.top + sourceRect.height / 2);
    function move(event) { var end = point(event.clientX, event.clientY), mid = (start.x + end.x) / 2; line.setAttribute('d', 'M' + start.x + ' ' + start.y + ' C' + mid + ' ' + start.y + ' ' + mid + ' ' + end.y + ' ' + end.x + ' ' + end.y); }
    function finish(event) {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', finish); window.removeEventListener('pointercancel', finish);
      line.remove();
      if (event.type === 'pointercancel') return;
      var hit = document.elementFromPoint(event.clientX, event.clientY), targetCard = hit && hit.closest('.new-plan-node--graph');
      var targetId = targetCard && targetCard.getAttribute('data-new-plan-node');
      if (!targetId || targetId === sourceId) return;
      var nodes = activeProject.generatedPlan.nodes, targetNode = nodes.filter(function (node) { return node.id === targetId; })[0];
      if (!targetNode || targetNode.dependsOn.indexOf(sourceId) >= 0) return;
      if (createsPlanCycle(nodes, sourceId, targetId)) { toast('这条连线会形成循环依赖'); return; }
      targetNode.dependsOn.push(sourceId);
      if(activeProject.creation)window.ProjectCreation.changed(activeProject,'dependencies');
      render(); toast('已添加依赖连线 · 本地演示');
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', finish); window.addEventListener('pointercancel', finish);
    move(e);
  }
  if (view) {
    view.addEventListener('click', function (e) { if (suppressWorkflowNodeClick) { e.preventDefault(); e.stopImmediatePropagation(); suppressWorkflowNodeClick = false; } }, true);
    view.addEventListener('click', onViewClick);
    view.addEventListener('change', onViewChange);
    view.addEventListener('toggle',function(e){if(e.target.matches('.creation-advanced')&&activeProject&&activeProject.creation&&e.target.getAttribute('data-creation-project')===activeProject.id)activeProject.creation.mapExpanded=e.target.open;},true);
    view.addEventListener('toggle',function(e){if(e.target.matches('.creation-history-card')&&activeProject&&activeProject.creation){var id=e.target.getAttribute('data-creation-record'),c=activeProject.creation;c.openRecords=(c.openRecords||[]).filter(function(key){return key!==id;});if(e.target.open)c.openRecords.push(id);}},true);
    view.addEventListener('submit',function(e){if(!activeProject)return;if(e.target.matches('[data-creation-clarify]')){e.preventDefault();e.stopPropagation();window.ProjectCreation.clarify(activeProject,e.target,creationHooks(activeProject),e.submitter&&e.submitter.name==='manual');}if(e.target.matches('[data-creation-chat]')){e.preventDefault();e.stopPropagation();window.ProjectCreation.propose(activeProject,e.target,creationHooks(activeProject));}});
    view.addEventListener('pointerdown', onWorkflowPointerDown);
    view.addEventListener('wheel', function (e) {
      var viewport = e.target.closest('[data-workflow-viewport]');
      var detailPanel = e.target.closest('.workflow-node-popover,.workflow-edge-popover,.workflow-inspector,.map-selection');
      if (!viewport || !activeProject || detailPanel || e.target.closest('.new-plan-node--graph')) return;
      e.preventDefault();
      var rect = viewport.getBoundingClientRect(), keys = graphKeys(viewport), old = graphScale(activeProject, keys);
      zoomGraph(viewport, activeProject, old * (e.deltaY < 0 ? 1.1 : .9), e.clientX - rect.left, e.clientY - rect.top);
    }, { passive: false });
    view.addEventListener('input', function (e) {
      if (e.target.matches('[data-project-narrative]') && activeProject) { activeProject.projectNarrative = e.target.value; return; }
      if (e.target.matches('[data-project-assets-search]') && activeProject) {
        var pos = e.target.selectionStart, scroll = document.getElementById('pdMain').scrollTop;
        activeProject.assetQuery = e.target.value;
        render();
        document.getElementById('pdMain').scrollTop = scroll;
        var field = view.querySelector('[data-project-assets-search]');
        if (field) { field.focus(); if (pos != null) field.setSelectionRange(pos, pos); }
        return;
      }
    });
  }

  // 地图中的临时信息只在交互区域内保持展开；点击空白处或其他页面区域时收起。
  document.addEventListener('click', function (e) {
    if (!activeProject || !view || view.hidden || !view.querySelector('.map-focused')) return;
    var target = e.target;
    var changed = false;
    if (activeProject.selectedMapNode && !target.closest('.map-selection, .project-map-node, [data-map-node]')) {
      activeProject.selectedMapNode = null;
      changed = true;
    }
    if (activeProject.selectedGeneratedNodeId && target.closest('[data-workflow-viewport]') && !target.closest('.workflow-node,.workflow-node-popover')) {
      activeProject.selectedGeneratedNodeId = null;
      changed = true;
    }
    if (activeProject.selectedWorkflowEdge && target.closest('[data-workflow-viewport]') && !target.closest('[data-workflow-edge-open],.workflow-edge-info')) { activeProject.selectedWorkflowEdge=null; activeProject.workflowEdgePopover=null; changed=true; }
    if (activeProject.mapOverviewOpen && !target.closest('.project-map-status, .map-context-drawer, [data-map-toggle="overview"]')) {
      activeProject.mapOverviewOpen = false;
      activeProject.consensusExpanded = false;
      changed = true;
    }
    if (activeProject.mapPersonalOpen && !target.closest('.personal-project-lens, [data-map-toggle="personal"]')) {
      activeProject.mapPersonalOpen = false;
      changed = true;
    }
    if (changed) render();
  });

  /* ---------- H. 对外接口 ---------- */
  window.ProjectDetail = {
    submitCreation:function(text){
      var p=activeProject;
      if(!p||!p.newExperience||previewGeneratedTodoId||p.taskIndexOpen||p.generatedPlan&&p.generatedPlan.status==='published'&&(!p.mapEditMode||p.projectPageTab&&p.projectPageTab!=='map'))return false;
      if(p.creation.phase==='intake'){
        p.projectNarrative=text;deriveProjectBrief(p);
        if(p.name==='未命名项目'){p.name=suggestedProjectName(p);if(window.leBuddyRefreshProjectNav)window.leBuddyRefreshProjectNav();}
        p.creation.lastMessage=text;window.ProjectCreation.begin(p,creationHooks(p));
      }else window.ProjectCreation.submitConversation(p,text,creationHooks(p));
      return true;
    },
    fitChangeGraph: function () { if (activeProject) fitGraph(view.querySelector('[data-workflow-viewport]'), activeProject); },
    seed: seed,
    demoActions: demoActions,
    startContentDesign: startContentDesign,
    demoTestReady: demoTestReady,
    newProjectWorkState: newProjectWorkState,
    renameFromHeader: function () { if (canRenameProject(activeProject)) startTitleEdit(document.getElementById('topbarTitle')); },
    openBasicPanel: function (type) {
      if (!activeProject) return;
      activeProject.assetPageOpen = false;
      activeProject.taskIndexOpen = false;
      if (type === 'members') {
        activeProject.basicProjectPanel = null;
        activeProject.projectPageTab = 'members';
        render();
        return;
      }
      activeProject.basicProjectPanel = type || null;
      render();
    },
    open: function (p) {
      if (activeProject !== p) previewGeneratedTodoId = null;
      var firstVisit = !p._guideSeen;
      p._guideSeen = true;
      activeProject = seed(p);
      activeProject.assetPageOpen = false;
      activeProject.basicProjectPanel = null;
      activeProject.guideCollapsed = !firstVisit;
      activeTab = 'map';
      activeProject.projectPageTab = activeProject.projectPageTab === 'overview' ? 'map' : (activeProject.projectPageTab || 'map');
      render();
    },
    openAllTasks: function (type, filter) {
      if(!activeProject)return false;
      activeProject.taskIndexOpen=true;
      if(type)activeProject.taskListType=type;
      activeProject.taskListFilter=filter||'all';
      activeProject.taskListShowOtherTodos=false;
      render();
      return true;
    },
    close: function () {
      activeProject = null;
      previewAssetId = null;
      assetFullscreen = false;
      previewGeneratedTodoId = null;
      if (previewTodoId) { previewTodoId = null; }
      if (window.leBuddyTodoContextClear) window.leBuddyTodoContextClear();
      closePop();
      clearProjectHeaderTabs();
      clearProjectAppDock();
      closePdDialogs();
      if (window.FileVersions) { window.FileVersions.closeMenu(); window.FileVersions.closeVersionModal(); }
      if (view) { view.classList.remove('is-preview'); view.innerHTML = ''; }
    },
    refresh: function () { if (activeProject) render(); },
    isOpen: function () { return !!activeProject; },
    isTodoFocusOpen: function () { return !!(activeProject && (activeProject.demoV2 && previewTodoId || activeProject.newExperience && previewGeneratedTodoId)); },
    focusGeneratedNode: function (id) { if (!activeProject || !activeProject.newExperience || !activeProject.generatedPlan || activeProject.generatedPlan.status !== 'published') return false; activeProject.selectedGeneratedNodeId = id; activeProject.taskIndexOpen = false; render(); return true; },
    openGeneratedAction: openGeneratedAction,
    focusDemoNode: function (id) { if (!activeProject || !activeProject.demoV2) return false; activeProject.taskIndexOpen = false; activeProject.selectedMapNode = id; activeProject.projectPageTab = 'map'; activeTab = 'map'; render(); return true; },
    openTodoById: function (id) {
      if (!activeProject) return false;
      if(activeProject.creation&&activeProject.creation.todoId===id){activeProject.taskIndexOpen=false;activeProject.projectPageTab='map';previewTodoId=null;render();return true;}
      if (activeProject.changeRequest && activeProject.changeRequest.todoId === id) {
        window.ProjectChange.openAnalysis(activeProject);
        return true;
      }
      if(activeProject.newExperience){
        var generatedTodo=(activeProject.workPackages||[]).reduce(function(items,group){return items.concat(group.todos||[]);},[]).filter(function(todo){return todo.id===id;})[0];
        if(generatedTodo){
          activeProject.taskIndexOpen=false;
          if(window.leBuddyOpenLinkedTodo)window.leBuddyOpenLinkedTodo(activeProject,generatedTodo);
          else {previewGeneratedTodoId=id;render();}
          return true;
        }
      }
      var t = todoById(id);
      if (!t) return false;
      activeProject.taskIndexOpen = false;
      activeProject.selectedMapNode = null;
      activeProject.projectPageTab = activeProject.demoV2 || activeProject.newExperience ? 'map' : activeProject.projectPageTab;
      activeTab = activeProject.demoV2 || activeProject.newExperience ? 'map' : 'todos';
      render();
      openTodoDetail(t);
      return true;
    },
    openAssetById: function (id) {
      if (!activeProject) return false;
      var f = (activeProject.assets || []).filter(function (x) { return x.id === id; })[0];
      if (!f) return false;
      if (activeProject.demoV2 || activeProject.newExperience) { activeProject.assetPageOpen = false; activeProject.projectPageTab = 'results'; }
      else activeTab = 'assets';
      render();
      openAssetPreview(f);
      return true;
    }
  };
})();
