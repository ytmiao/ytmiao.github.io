(function () {
  'use strict';

  var people = [
    { id: 'demo-lin', name: '林然', role: '内容负责人', kind: 'human', team: '品牌与产品', skills: ['产品表达', '内容决策'], source: '本人确认 · 官网发布项目', evidence: '负责首页主标题决策与内容边界', availability: '需协调', load: '2 个工作包进行中', partners: '岳峰 · 页面设计 Agent' },
    { id: 'demo-yue', name: '岳峰', role: '项目负责人', kind: 'human', team: '产品运营', skills: ['项目统筹', '发布决策'], source: '本人确认 · 官网发布项目', evidence: '确认发布范围与上线门槛', availability: '可协作', load: '1 个工作包进行中', partners: '林然 · 测试 Agent' },
    { id: 'org-su', name: '苏岚', role: '品牌内容', kind: 'human', team: '品牌与产品', skills: ['品牌表达', '文案评审'], source: '本人确认 · 共享项目成果', evidence: '参与过 2 次首页表达评审', availability: '可协作', load: '本周有部分余量', partners: '林然 · 陈默' },
    { id: 'org-chen', name: '陈默', role: '体验设计', kind: 'human', team: '设计', skills: ['移动端体验', '交互验收'], source: '本人确认 · 共享项目成果', evidence: '负责过移动端首屏适配', availability: '需协调', load: '2 个工作包进行中', partners: '苏岚 · 页面设计 Agent' },
    { id: 'demo-design-agent', name: '页面设计 Agent', role: '设计执行', kind: 'agent', team: '项目能力', skills: ['页面生成', '移动端适配'], source: '能力说明 · 项目执行记录', evidence: '根据已确认内容生成视觉稿', availability: '可调用', load: '当前执行官网页面', partners: '林然 · 陈默' },
    { id: 'demo-test-agent', name: '测试 Agent', role: '质量检查', kind: 'agent', team: '项目能力', skills: ['发布检查', '问题回传'], source: '能力说明 · 项目执行记录', evidence: '执行发布前 12 项检查', availability: '等待前置', load: '等待最终页面', partners: '岳峰 · 页面设计 Agent' }
  ];
  var groups = [
    { name: '产品表达', desc: '目标、文案与共同决策', ids: ['demo-lin', 'org-su', 'demo-yue'] },
    { name: '体验设计', desc: '页面生成与移动端验收', ids: ['org-chen', 'demo-design-agent', 'demo-lin'] },
    { name: '发布保障', desc: '门槛确认与质量检查', ids: ['demo-yue', 'demo-test-agent'] }
  ];
  var role = 'member';
  var selectedId = 'org-su';
  var pickerProject = null;
  var picker = null;
  var overview = document.getElementById('organizationView');
  var nav = document.getElementById('navOrganization');
  var roleSelect = document.getElementById('orgRoleSelect');
  var profileOpen = document.getElementById('openOrganizationFromProfile');

  function esc(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function profile(id) { return people.filter(function (item) { return item.id === id; })[0]; }
  function avatar(person) { return '<span class="org-avatar' + (person.kind === 'agent' ? ' org-avatar--agent' : '') + '">' + esc(person.kind === 'agent' ? 'AI' : person.name.slice(0, 1)) + '</span>'; }
  function isInProject(person, project) { return !!project && (project.members || []).concat(project.agents || []).some(function (item) { return item.id === person.id; }); }
  function recommendation(person, project) {
    if (!project || !project.demoV2) return '可根据项目目标参与规划与交付';
    if (person.id === 'org-su') return '首页表达需要品牌文案评审；有相关项目成果';
    if (person.id === 'org-chen') return '移动端首屏需要体验验收；有适配经验';
    if (person.id === 'demo-design-agent') return '可接续已确认文案，生成最终页面';
    if (person.id === 'demo-test-agent') return '可在页面完成后执行发布检查';
    return '与当前项目的目标和协作阶段相关';
  }
  function profileHtml(person, project) {
    if (!person) return '';
    var member = role === 'manager';
    return '<div class="org-profile"><div class="org-profile__identity">' + avatar(person) + '<div><h3>' + esc(person.name) + '</h3><p>' + esc(person.role) + ' · ' + esc(person.team) + '</p></div><span class="org-kind">' + (person.kind === 'agent' ? 'Agent' : '人员') + '</span></div>' +
      '<div class="org-profile__section"><small>可协作能力</small><div class="org-tags">' + person.skills.map(function (skill) { return '<span>' + esc(skill) + '</span>'; }).join('') + '</div><p>来源：' + esc(person.source) + '</p></div>' +
      '<div class="org-profile__section"><small>可查看的依据</small><b>' + esc(person.evidence) + '</b><p>仅展示公开或共享项目中的成果摘要。</p></div>' +
      '<div class="org-profile__section"><small>当前协作状态</small><b>' + esc(person.availability) + '</b>' + (member ? '<p>管理视角：' + esc(person.load) + '</p>' : '<p>具体跨项目负载仅管理角色可见。</p>') + '</div>' +
      '<div class="org-profile__section"><small>常见协作关系</small><b>' + esc(person.partners) + '</b></div>' +
      (project ? '<button type="button" class="org-primary" data-org-invite="' + esc(person.id) + '"' + (isInProject(person, project) ? ' disabled' : '') + '>' + (isInProject(person, project) ? '已在项目' : '邀请参与项目') + '</button>' : '') +
    '</div>';
  }
  function cardHtml(person, project) {
    return '<button type="button" class="org-person-card' + (selectedId === person.id ? ' is-selected' : '') + '" data-org-person="' + esc(person.id) + '">' +
      avatar(person) + '<span><b>' + esc(person.name) + '</b><small>' + esc(person.role) + ' · ' + esc(person.skills.join(' / ')) + '</small><em>' + esc(recommendation(person, project)) + '</em></span><i>' + esc(person.availability) + '</i></button>';
  }
  function renderPicker(query) {
    if (!picker) return;
    var q = (query || '').trim().toLowerCase();
    var matches = people.filter(function (person) { return !q || (person.name + person.role + person.skills.join('') + person.team).toLowerCase().indexOf(q) >= 0; });
    picker.querySelector('#orgPickerList').innerHTML = matches.length ? matches.map(function (person) { return cardHtml(person, pickerProject); }).join('') : '<p class="org-empty">没有找到匹配的协作者</p>';
    picker.querySelector('#orgPickerProfile').innerHTML = profileHtml(profile(selectedId), pickerProject);
  }
  function closePicker() {
    if (picker) { picker.remove(); picker = null; }
    pickerProject = null;
  }
  function openPicker(project) {
    closePicker();
    pickerProject = project;
    selectedId = project && project.demoV2 ? 'org-su' : 'org-chen';
    picker = document.createElement('div');
    picker.className = 'org-picker-mask';
    picker.innerHTML = '<section class="org-picker" role="dialog" aria-modal="true" aria-label="为项目添加协作者"><header><div><small>ORGANIZATION COLLABORATION</small><h2>为「' + esc(project.name) + '」找到协作者</h2><p>根据项目目标推荐人和 Agent；推荐只是建议，由项目负责人决定。</p></div><button type="button" class="org-close" data-org-close aria-label="关闭">×</button></header>' +
      '<div class="org-access-note"><b>当前可见范围 · ' + (role === 'manager' ? '组织管理员' : '项目成员') + '</b><span>' + (role === 'manager' ? '可查看组织能力与负载区间；私密对话和绩效评价仍不可见。' : '可查看公开能力、共享成果和粗粒度可协作状态；不能查看跨项目负载或私人记录。') + '</span></div>' +
      '<div class="org-picker__body"><div class="org-picker__list"><label>查找人员或能力<input id="orgPickerSearch" placeholder="例如：移动端、文案、发布" aria-label="搜索组织协作者"></label><div id="orgPickerList"></div></div><aside id="orgPickerProfile"></aside></div>' +
      '<footer><span>能力来源与状态为虚构演示资料，非真实人事评价</span>' + (role === 'manager' ? '<button type="button" data-org-overview>查看组织总览 ›</button>' : '') + '</footer></section>';
    document.body.appendChild(picker);
    renderPicker();
    picker.addEventListener('click', function (event) {
      if (event.target === picker || event.target.closest('[data-org-close]')) { closePicker(); return; }
      var personButton = event.target.closest('[data-org-person]');
      if (personButton) { selectedId = personButton.getAttribute('data-org-person'); renderPicker(picker.querySelector('#orgPickerSearch').value); return; }
      var invite = event.target.closest('[data-org-invite]');
      if (invite) { invitePerson(invite.getAttribute('data-org-invite')); return; }
      if (event.target.closest('[data-org-overview]')) { closePicker(); if (window.leBuddyOpenOrganization) window.leBuddyOpenOrganization(); }
    });
    picker.querySelector('#orgPickerSearch').addEventListener('input', function (event) { renderPicker(event.target.value); });
  }
  function invitePerson(id) {
    var person = profile(id);
    if (!person || !pickerProject || isInProject(person, pickerProject)) return;
    if (person.kind === 'agent') {
      pickerProject.agents = pickerProject.agents || [];
      pickerProject.agents.push({ id: person.id, name: person.name, desc: person.role, type: 'agent' });
    } else {
      pickerProject.members = pickerProject.members || [];
      pickerProject.members.push({ id: person.id, name: person.name, email: '', role: '成员', type: 'human' });
    }
    if (window.ProjectDetail && window.ProjectDetail.isOpen()) window.ProjectDetail.refresh();
    renderPicker(picker.querySelector('#orgPickerSearch').value);
    if (window.leBuddyToast) window.leBuddyToast('已邀请 ' + person.name + ' 参与项目 · 本地演示');
  }
  function renderOverview() {
    if (!overview || role !== 'manager') return;
    overview.innerHTML = '<div class="org-overview"><header><div><small>ORGANIZATION COLLABORATION</small><h1>组织协作能力</h1><p>跨项目找人、检查能力覆盖或识别关键依赖时查看；日常执行仍回到项目。</p></div><span>仅组织管理员可见 · 演示</span></header>' +
      '<div class="org-overview__stats"><div><small>组织成员</small><b>4 人</b><span>公开能力由本人确认</span></div><div><small>可协作 Agent</small><b>2 个</b><span>执行范围有明确负责人</span></div><div><small>关注点</small><b>1 处依赖</b><span>发布检查依赖最终页面</span></div></div>' +
      '<div class="org-overview__layout"><section class="org-map"><div class="org-map__head"><div><small>CAPABILITY COVERAGE</small><h2>组织能力图谱</h2></div><p>按工作能力聚合，点击成员查看证据与协作关系</p></div><div class="org-groups">' + groups.map(function (group) { return '<article><div><b>' + esc(group.name) + '</b><small>' + esc(group.desc) + '</small></div><div>' + group.ids.map(function (id) { var person = profile(id); return '<button type="button" data-org-person="' + esc(id) + '" class="org-graph-person' + (selectedId === id ? ' is-selected' : '') + '">' + avatar(person) + '<span>' + esc(person.name) + '</span></button>'; }).join('') + '</div></article>'; }).join('') + '</div><div class="org-map__note"><b>当前协作缺口</b><span>发布检查由测试 Agent 执行，但仍需岳峰确认上线门槛。建议明确备份审核人。</span></div></section>' +
      '<aside class="org-overview__profile">' + profileHtml(profile(selectedId)) + '</aside></div>' +
      '<div class="org-governance"><b>可见性原则</b><span>项目成员：公开能力、共享项目依据、可协作状态。组织管理员：组织范围能力覆盖与负载区间。任何角色都不默认查看私密对话或自动能力评分。</span></div></div>';
  }
  if (overview) overview.addEventListener('click', function (event) { var button = event.target.closest('[data-org-person]'); if (button) { selectedId = button.getAttribute('data-org-person'); renderOverview(); } });
  if (roleSelect) roleSelect.addEventListener('change', function () {
    role = roleSelect.value === 'manager' ? 'manager' : 'member';
    nav.hidden = role !== 'manager';
    profileOpen.hidden = role !== 'manager';
    if (role !== 'manager' && !overview.hidden && window.leBuddyCloseOrganization) window.leBuddyCloseOrganization();
    if (picker) renderPicker(picker.querySelector('#orgPickerSearch').value);
  });
  if (profileOpen) profileOpen.addEventListener('click', function () {
    document.getElementById('capabilityManage').hidden = true;
    document.getElementById('profileMenuToggle').setAttribute('aria-expanded', 'false');
    if (window.leBuddyOpenOrganization) window.leBuddyOpenOrganization();
  });
  document.addEventListener('keydown', function (event) { if (event.key === 'Escape' && picker) closePicker(); });

  window.OrgExperience = { openPicker: openPicker, renderOverview: renderOverview, isManager: function () { return role === 'manager'; } };
})();
