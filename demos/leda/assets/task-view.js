/* ============================================================
   任务视图（与 Agent 的对话历史） · assets/task-view.js
   点击左侧任务，或项目详情「对话任务」中的任务后，
   在右侧工作台展示该任务与 Agent 的具体对话历史。
   对话内容为本地演示种子，未接入后端；不冒充真实业务成功。
   ============================================================ */
(function () {
  'use strict';

  var view = document.getElementById('taskView');
  var active = null;
  var previewCtx = null;
  var threads = {};
  var fileContexts = {};
  function replyStreamKey(ctx){
    var request=ctx.project&&ctx.project.changeRequest;
    return ctx.task.changeRequestId&&request?ctx.project.id+'::change:'+request.id+'::'+request.createdAt:ctx.key;
  }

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
  function keyOf(project, task) {
    return (project && project.id ? project.id : 'x') + '::' + (task && task.todoId ? 'todo:' + task.todoId : task && (task.id || task.name || task.title) || 't');
  }
  function statusOf(task, project) {
    if(task.todoId&&project){
      var todo=window.leBuddyResolveLinkedTodo(project,task.todoId);
      if(todo){
        var deliveryLabel=window.ProjectExecution&&window.ProjectExecution.status(project,todo);
        if(deliveryLabel)return {id:todo.done?'done':todo.status,label:deliveryLabel,cls:todo.done?'tv-tag--ok':''};
        if(todo.done||todo.status==='done')return {id:'done',label:'已完成',cls:'tv-tag--ok'};
        if(window.leBuddyTodoDependencies(project,todo).some(function(item){return !item.done;}))return {id:'waiting',label:'等待上游',cls:''};
      }
    }
    if (task.status === 'done' || task.meta === '已完成') return { id: 'done', label: '已完成', cls: 'tv-tag--ok' };
    if (task.status === 'doing' || task.meta === '进行中') return { id: 'doing', label: '进行中', cls: 'tv-tag--info' };
    if (task.status === 'cancelled') return { id: 'cancelled', label: '已取消', cls: '' };
    return { id: 'pending', label: task.meta || '待处理', cls: 'tv-tag--warn' };
  }
  function pickAgent(project) {
    var exps = project && (project.agents || project.experts);
    if (exps && exps.length) {
      var on = exps.filter(function (e) { return e.on; })[0];
      return (on || exps[0]).name;
    }
    return '通用助手';
  }
  function pickTemplate(title) {
    if (/风险|分析|数据|报表|月报|对比|洞察/.test(title)) return 'analysis';
    if (/案例|文案|初稿|撰写|邮件|周报|写作/.test(title)) return 'writing';
    if (/话术|知识库|梳理|纪要|FAQ|问答/.test(title)) return 'knowledge';
    return 'default';
  }
  /* 生成物类型 → 设计系统 36px 文件图标（保留源色） */
  var OUT_ICON = {
    pdf: 'files-file-other-36.svg',
    doc: 'files-file-word-36.svg',
    sheet: 'files-file-spreadsheet-36.svg',
    slide: 'files-file-presentation-36.svg',
    image: 'files-file-image-36.svg',
    md: 'files-file-markdown-36.svg',
    txt: 'files-file-txt-36.svg',
    html: 'files-file-html-36.svg',
    zip: 'files-file-archive-36.svg'
  };
  function outIcon(o) { return OUT_ICON[o && o.kind] || OUT_ICON.pdf; }
  function fileExt(name) {
    var m = /\.([a-z0-9]+)$/i.exec(String(name || ''));
    return m ? m[1].toUpperCase() : 'FILE';
  }
  /* 生成物类型 → 文档编辑类型（sheet / markdown / word / ppt / html / pdf） */
  function docKindOf(o) {
    if (!o) return 'doc';
    if (o.kind === 'sheet') return 'sheet';
    if (o.kind === 'slide') return 'ppt';
    if (o.kind === 'html') return 'html';
    if (o.kind === 'pdf') return 'pdf';
    if (o.kind === 'md' || o.kind === 'txt') return 'markdown';
    if (o.kind === 'doc') return window.DocEdit ? window.DocEdit.kindOf(o.name) : 'doc';
    return window.DocEdit ? window.DocEdit.kindOf(o.name) : 'doc';
  }

  /* ---------- B0. 会议 / 群聊任务（自然语言发起 · 本地演示） ----------
     在对话框输入含会议或群聊关键词的指令时，生成一张嵌入对话的确认卡片：
     会议可修改主题/时间（立即或预约）/时长，群聊可修改名称，均支持取消。
     参与人不再手输，点击从 Teams 人员列表选择（与邀请成员一致）。
     属于项目时，确认后自动归档到项目资产「会议讨论记录 / 群聊讨论记录」并生成项目待办；
     属于独立任务时，提示升级为项目或合并到已有项目。 */
  var MEET_RE = /(会议|开会|视讯|视频会|例会|周会|月会|评审会|对齐会|碰头|teams)/i;
  function isGcPrompt(t) {
    if (/群聊|群组|讨论组|群讨论|群内/.test(t)) return true;
    if (/(建|拉|组|创建|新建|加)\s*(一?个|一?场)?\s*(群聊|群组|讨论组|群)/.test(t)) return true;
    if (/[^\s人民众]群(?!体|众)/.test(t)) return true;
    return false;
  }
  /* 返回 '' | 'meeting' | 'groupchat'（群聊优先于会议，避免「teams 群」误判为会议） */
  function promptKind(text) {
    var t = String(text == null ? '' : text);
    if (isGcPrompt(t)) return 'groupchat';
    /* 读取/整理既有会议内容属于信息处理，不应误发起一场新会议。 */
    if (/(读取|同步|拉取|获取|导入|整理|总结|提炼|复盘).*(会议|纪要|录音)|(会议|纪要|录音).*(记录|纪要|待办|总结)/.test(t) &&
        !/(发起|创建|新建|安排|预约|召开|开一场|建一场)/.test(t)) return '';
    if (MEET_RE.test(t)) return 'meeting';
    return '';
  }
  function isMeetingPrompt(text) { return !!promptKind(text); }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }

  function meetingTitleFrom(text) {
    var t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    var q = /[「"“']([^」"”']{2,30})[」"”']/.exec(t);
    if (q) return q[1];
    t = t.replace(/^(请|麻烦|帮我|我想要|我要|我想|想|现在|立刻|马上|即刻)?\s*(安排|发起|预约|组织|创建|召开|开|约|来个)?\s*(一个|一场|个|场|次)?\s*/, '');
    t = t.replace(/^(今天|明天|后天|今早|今晚|本周|下周|这周|周[一二三四五六日天]|星期[一二三四五六日天])?\s*(上午|下午|中午|晚上|早上)?\s*\d{1,2}\s*(?:[:：点]\s*\d{0,2})?\s*(?:分钟|小时)?\s*/, '');
    t = t.replace(/\s*(在|用)?\s*teams\s*/ig, ' ');
    t = t.replace(/\s*(视频|线上|电话|语音|即时)?\s*会议\s*/g, ' ');
    t = t.replace(/\s*(马上|立刻|即刻|现在)\s*/g, ' ');
    t = t.replace(/[，。,.!！?？；;：:\n].*$/, '');
    t = t.trim().replace(/^(跟|和|与|同|关于|讨论|的)\s*/, '').trim();
    if (!t || /^会$/.test(t)) return '项目会议';
    if (/会$/.test(t)) return t;
    if (t.length > 22) t = t.slice(0, 22);
    return t + '会议';
  }
  function gcTitleFrom(text) {
    var t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    var q = /[「"“']([^」"”']{2,30})[」"”']/.exec(t);
    if (q) {
      t = q[1];
    } else {
      t = t.replace(/^(请|麻烦|帮我|我想要|我要|我想|想|现在|立刻|马上|即刻)?\s*/, '');
      t = t.replace(/在\s*teams\s*/ig, '');
      t = t.replace(/\s*(新建|创建|建立|发起|开|拉|组建|组|建|加)\s*(一?个|一?场)?\s*(群聊|群组|讨论组|群)?\s*/g, ' ');
      t = t.replace(/\s*(群聊|群组|讨论组|群)\s*/g, ' ');
      t = t.replace(/[，。,.!！?？；;：:\n].*$/, '');
      t = t.replace(/^(讨论|关于|用于|用来|的)\s*/, '');
      t = t.trim();
    }
    if (!t) return '项目群聊';
    if (t.length > 22) t = t.slice(0, 22);
    if (!/群$/.test(t)) t += '群';
    return t;
  }
  function meetingWhen(text) {
    var now = new Date();
    var d = new Date(now.getTime() + 24 * 3600 * 1000);
    if (/今天|今日|今晚|今早/.test(text)) d = now;
    else if (/后天/.test(text)) d = new Date(now.getTime() + 2 * 24 * 3600 * 1000);
    var h = 10, mi = 0;
    var m = /(\d{1,2})\s*[:：点]\s*(\d{1,2})?/.exec(text);
    if (m) {
      h = parseInt(m[1], 10);
      mi = m[2] ? parseInt(m[2], 10) : 0;
      if (/下午|晚上/.test(text) && h < 12) h += 12;
    } else if (/下午/.test(text)) { h = 15; }
    else if (/晚上/.test(text)) { h = 19; }
    else if (/上午|早上/.test(text)) { h = 10; }
    if (h > 23) h = 23;
    if (mi > 59) mi = 0;
    return { date: ymd(d), time: pad2(h) + ':' + pad2(mi) };
  }
  function meetingDuration(text) {
    var m = /(\d+)\s*分钟/.exec(text);
    if (m) return Math.max(5, Math.min(480, parseInt(m[1], 10)));
    var h = /(\d+(?:\.\d+)?)\s*(?:个)?\s*小时/.exec(text);
    if (h) return Math.round(parseFloat(h[1]) * 60);
    return 30;
  }
  function newMeeting(project, text) {
    var kind = promptKind(text) || 'meeting';
    var when = meetingWhen(text);
    var mode = 'now';
    var pool = (project && project.members || []).concat(project && project.agents || []).map(function (m) { return m.name; }).filter(function (name, i, names) { return name && names.indexOf(name) === i; });
    return {
      id: 'mt-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      kind: kind,
      channel: 'Microsoft Teams',
      title: kind === 'groupchat' ? gcTitleFrom(text) : meetingTitleFrom(text),
      mode: mode,
      date: when.date,
      time: when.time,
      duration: kind === 'groupchat' ? 0 : meetingDuration(text),
      participants: pool,
      context: {
        projectGoal: project && ((project.brief && project.brief.goal) || project.projectGoal || project.desc) || '',
        request: String(text || '').trim(),
        taskTitle: '',
        sourceNodeId: ''
      },
      confirmed: false,
      cancelled: false,
      archived: false,
      todosCreated: false,
      summary: null
    };
  }
  function isDemoCollab(mt, project) { return !!(project && project.id); }
  function demoCollabCard(mt, token) {
    var stage = mt.demoStage || 'running';
    var isGc = mt.kind === 'groupchat';
    var stages = [
      { id: 'running', label: isGc ? '群聊讨论中' : '会议进行中' },
      { id: 'ending', label: '讨论已结束' },
      { id: 'summarizing', label: '正在整理纪要' },
      { id: 'syncing', label: '正在同步项目' },
      { id: 'complete', label: '已完成沉淀' }
    ];
    var index = stages.findIndex(function (item) { return item.id === stage; });
    var current = stages[Math.max(0, index)];
    var people = mt.participants.length ? meetingParticipantHtml(mt.participants, 4) : '<span class="tv-meeting-flow__unassigned">项目成员待确认</span>';
    var steps = stages.map(function (item, i) {
      return '<li class="' + (i < index ? 'is-done' : i === index ? 'is-current' : '') + '"><i aria-hidden="true"></i><span>' + item.label + '</span></li>';
    }).join('');
    var entry = meetingStore[token] || {};
    var members = (entry.project && entry.project.members || []).concat(entry.project && entry.project.agents || []);
    var actionRows = (mt.actions || []).map(function (action) {
      var person = members.filter(function (item) { return item.id === action.assignee; })[0];
      return '<div class="tv-meeting-flow__action"><span>' + esc(action.title) + '</span><strong>' + (person ? collabAvatar(person.name, members.indexOf(person)) : '') + '<span>' + esc(person ? person.name : '待分配') + '</span></strong></div>';
    }).join('');
    var results = stage === 'complete' ?
      '<div class="tv-meeting-flow__results"><b>会议结论</b><p>' + esc((mt.summary && mt.summary.conclusion || []).join('；')) + '</p>' +
      '<div class="tv-meeting-flow__result-row"><span>项目资产</span><strong>会议纪要已归档</strong></div>' +
      '<div class="tv-meeting-flow__result-row"><span>项目待办</span><strong>' + (mt.actions || []).length + ' 项已创建</strong></div>' + actionRows +
      '<div class="tv-meeting-flow__result-row"><span>协作地图</span><strong>' + (mt.actions || []).length + ' 个新节点已同步</strong></div>' +
      '<div class="tv-meeting-flow__actions"><button type="button" data-tv-demo-asset>查看会议纪要</button><button type="button" data-tv-demo-todo>查看待办</button><button type="button" data-tv-demo-map>查看协作地图</button></div></div>' :
      '<div class="tv-meeting-flow__live" role="status"><span class="tv-meeting-flow__pulse" aria-hidden="true"></span><span>' + current.label + ' · 本地加速演示</span></div>';
    return '<section class="tv-meeting-flow is-' + stage + '" data-tv-meeting-token="' + token + '" aria-label="' + (isGc ? '群聊' : '会议') + '演示进度">' +
      '<header class="tv-meeting-flow__head"><div><small>Microsoft Teams · 本地模拟</small><h3>' + esc(mt.title) + '</h3></div><span class="tv-meeting-flow__state">' + current.label + '</span></header>' +
      '<p class="tv-meeting-flow__context">' + esc(mt.context && (mt.context.taskTitle || mt.context.projectGoal) || '项目讨论') + '</p>' +
      '<div class="tv-meeting-flow__people">' + people + '</div><ol class="tv-meeting-flow__steps">' + steps + '</ol>' + results + '</section>';
  }
  function meetingTimeText(mt) {
    if (!mt) return '';
    if (mt.kind === 'groupchat') return '即时创建';
    if (mt.mode === 'now') return '立即发起';
    var d = mt.date || '', t = mt.time || '';
    var today = ymd(new Date());
    var tom = ymd(new Date(Date.now() + 24 * 3600 * 1000));
    var label = d === today ? '今天' : (d === tom ? '明天' : d);
    return (label + ' ' + t).trim();
  }
  function meetingActions(mt, project) {
    var members = (project && project.members || []).filter(function (person) { return person.type === 'human'; });
    var selected = members.filter(function (person) { return mt.participants.indexOf(person.name) >= 0; });
    var people = selected.length ? selected : members;
    var current = people.filter(function (person) { return person.id === project.currentUserId; })[0] || people[0];
    var owner = people.filter(function (person) { return person.id === project.mapOwnerId; })[0] || people[1] || people[0];
    var subject = ((mt.context && mt.context.taskTitle) || (mt.context && mt.context.projectGoal) || mt.title).replace(/会议$|群$/, '').slice(0, 18);
    var demo = !!project.demoV2;
    return [
      { id: 'meeting-action-1-' + mt.id, title: demo ? '整理首页内容风险清单' : '补齐「' + subject + '」的交付说明', assignee: current ? current.id : null,
        desc: demo ? '根据本次讨论梳理上线前的内容风险、影响与处理建议。' : '根据本次讨论补齐任务背景、交付内容与来源。', sourceNodeId: mt.context && mt.context.sourceNodeId || (demo ? 'copy' : '') },
      { id: 'meeting-action-2-' + mt.id, title: demo ? '补充移动端首屏验收说明' : '核对「' + subject + '」的验收条件', assignee: owner ? owner.id : null,
        desc: demo ? '明确移动端首屏的验收口径，并同步给项目成员。' : '把本次讨论涉及的验收口径写清楚并同步给项目成员。', sourceNodeId: demo ? 'mobile' : mt.context && mt.context.sourceNodeId }
    ];
  }
  function buildMeetingSummary(title, project, kind, context, actions) {
    var subject = context && (context.taskTitle || context.projectGoal) || title;
    var names = (project && project.members || []).concat(project && project.agents || []);
    return {
      conclusion: [
        '围绕「' + subject + '」整理了当前项目目标与对话中的待处理事项。',
        project && project.demoV2 ? '上线前需补齐首页内容风险清单和移动端首屏验收说明。' : '后续交付与验收口径已拆分为可跟进的行动项。'
      ],
      chain: (actions || []).map(function (action) {
        var person = names.filter(function (item) { return item.id === action.assignee; })[0];
        return { topic: action.title, result: action.desc, owner: person ? person.name : '待分配' };
      }),
      todos: (actions || []).map(function (action) { return action.title; })
    };
  }
  function meetingSummaryBlocks(mt) {
    var isGc = mt.kind === 'groupchat';
    var s = mt.summary || buildMeetingSummary(mt.title, null, mt.kind);
    var blocks = [
      { h: isGc ? '讨论要点' : '会议结论' },
      { ul: s.conclusion.map(esc) },
      { h: isGc ? '讨论脉络整理' : '决策链整理' }
    ];
    s.chain.forEach(function (c, i) {
      blocks.push({ h4: (isGc ? '要点 ' : '决策 ') + (i + 1) + ' · ' + esc(c.topic) });
      blocks.push({ p: esc(c.result) + '（责任人：' + esc(c.owner) + '）' });
    });
    blocks.push({ h: '讨论待办（已生成项目待办）' });
    blocks.push({ ol: s.todos.map(esc) });
    blocks.push({ cite: (isGc ? '群聊' : '会议') + '记录由本地演示生成，未接入真实会议系统。' });
    return blocks;
  }

  /* 会议消息登记：DOM 通过 token 找回对应 message / project / task */
  var meetSeq = 0;
  var meetingStore = {};
  function meetingToken(m) { if (!m._mt) m._mt = 'mtk' + (++meetSeq); return m._mt; }
  function registerMeeting(m) {
    var token = meetingToken(m);
    meetingStore[token] = {
      message: m,
      task: active && active.task,
      project: active && active.project
    };
    return token;
  }
  function meetingParticipantHtml(names, limit) {
    var list = (names || []).slice(0, limit || 6);
    return list.map(function (n, i) {
      return '<span class="tv-meeting__person">' + collabAvatar(n, i) + '<em>' + esc(n) + '</em></span>';
    }).join('') + (names && names.length > list.length ? '<span class="tv-meeting__more">+' + (names.length - list.length) + '</span>' : '');
  }
  /* 参与人字段：不手输，点击从 Teams 人员列表选择（与邀请成员一致） */
  function meetingPeopleInline(names) {
    names = names || [];
    if (!names.length) return '<span class="tv-people__ph">未选择</span>';
    var list = names.slice(0, 3).map(function (n, i) { return collabAvatar(n, i); }).join('');
    var more = names.length > 3 ? '<span class="tv-people__more">+' + (names.length - 3) + '</span>' : '';
    var namesText = names.slice(0, 3).join('、') + (names.length > 3 ? ' 等 ' + names.length + ' 位参与者' : '');
    return list + more + '<em>' + esc(namesText) + '</em>';
  }
  function meetingPeopleField(mt) {
    var label = mt.kind === 'groupchat' ? '群成员' : '参会人';
    return '<div class="tv-meeting__field tv-meeting__field--people"><span>' + label + '</span>' +
      '<button type="button" class="tv-people" data-tv-meeting-people aria-label="' + label + '：选择成员或 Agent">' +
        '<span class="tv-people__view">' + meetingPeopleInline(mt.participants) + '</span>' +
        '<span class="tv-people__edit">' + icon('basic-user-count-16.svg', 14) + '选择</span>' +
      '</button></div>';
  }
  function meetingCardHtml(m, token) {
    var mt = m.meeting;
    if (!mt) return '';
    var isGc = mt.kind === 'groupchat';
    if (mt.cancelled) {
      return '<div class="tv-meeting is-cancelled" data-tv-meeting-token="' + token + '">' +
        '<div class="tv-meeting__head"><img class="tv-meeting__logo tv-meeting__logo--muted" src="./assets/microsoft-teams.svg" width="36" height="38" alt="Microsoft Teams">' +
          '<div class="tv-meeting__htext"><b>' + (isGc ? '已取消发起群聊' : '已取消发起会议') + '</b><span>' + esc(mt.title) + '</span></div></div>' +
      '</div>';
    }
    if (mt.confirmed) {
      if (mt.demoStage === 'scheduled') return scheduledMeetingHtml(mt, token);
      return isDemoCollab(mt, (meetingStore[token] || {}).project) ? demoCollabCard(mt, token) : confirmedMeetingHtml(mt, token);
    }
    var durOpts = [15, 30, 45, 60, 90].map(function (n) {
      return '<option value="' + n + '"' + (n === mt.duration ? ' selected' : '') + '>' + n + ' 分钟</option>';
    }).join('');
    var timeField = isGc ? '' :
      '<label class="tv-meeting__field"><span>预约时间</span>' +
        '<input type="datetime-local" data-tv-meeting-field="scheduledAt" value="' + esc(mt.date + 'T' + mt.time) + '" aria-label="预约时间"></label>' +
      '<label class="tv-meeting__field"><span>会议时长</span>' +
        '<select data-tv-meeting-field="duration" aria-label="会议时长">' + durOpts + '</select></label>';
    return '<div class="tv-meeting' + (isGc ? ' is-groupchat' : '') + '" data-tv-meeting-token="' + token + '">' +
      '<div class="tv-meeting__head">' +
        '<img class="tv-meeting__logo" src="./assets/microsoft-teams.svg" width="36" height="38" alt="Microsoft Teams">' +
        '<div class="tv-meeting__htext"><b>' + (isGc ? 'Microsoft Teams 群聊' : 'Microsoft Teams 会议') + '</b>' +
          '<span>' + (isGc ? '请确认群聊信息' : '本地演示 · 请确认会议信息') + '</span></div>' +
      '</div>' +
      '<div class="tv-meeting__form">' +
        '<label class="tv-meeting__field"><span>' + (isGc ? '群聊名称' : '会议主题') + '</span>' +
          '<input type="text" maxlength="60" data-tv-meeting-field="title" value="' + esc(mt.title) + '" aria-label="' + (isGc ? '群聊名称' : '会议主题') + '"></label>' +
        meetingPeopleField(mt) +
        timeField +
        '<div class="tv-meeting__context"><b>已带入的上下文</b>' +
          '<span>项目目标：' + esc(mt.context && mt.context.projectGoal || '当前未关联项目') + '</span>' +
          (mt.context && mt.context.taskTitle ? '<span>对话任务：' + esc(mt.context.taskTitle) + '</span>' : '') +
          (mt.context && mt.context.threadExcerpt ? '<span>最近讨论：' + esc(mt.context.threadExcerpt) + '</span>' : '') +
        '</div>' +
      '</div>' +
      '<div class="tv-meeting__foot">' +
        '<span class="spacer"></span>' +
        '<button class="btn btn--ghost btn--sm" type="button" data-tv-meeting-cancel>取消</button>' +
        (isGc ? '<button class="btn btn--primary btn--sm" type="button" data-tv-meeting-confirm="now">创建群聊</button>' :
          '<button class="btn btn--sm tv-meeting__reserve" type="button" data-tv-meeting-confirm="schedule">预约会议</button>' +
          '<button class="btn btn--primary btn--sm" type="button" data-tv-meeting-confirm="now">立即开始</button>') +
      '</div>' +
    '</div>';
  }
  function scheduledMeetingHtml(mt, token) {
    return '<section class="tv-meeting is-booked" data-tv-meeting-token="' + token + '" aria-label="已预约会议">' +
      '<div class="tv-meeting__head"><img class="tv-meeting__logo" src="./assets/microsoft-teams.svg" width="36" height="38" alt="Microsoft Teams">' +
        '<div class="tv-meeting__htext"><b>' + esc(mt.title) + '</b><span>会议已预约 · Microsoft Teams 本地演示</span></div></div>' +
      '<div class="tv-meeting__booking"><span>预约时间</span><strong>' + esc(meetingTimeText(mt)) + '</strong>' +
        '<span>会议时长</span><strong>' + mt.duration + ' 分钟</strong>' +
        '<span>参会成员</span><strong>' + mt.participants.length + ' 位</strong></div>' +
      '<p class="tv-meeting__booking-note">到预约时间后将自动演示会议与项目沉淀。</p></section>';
  }
  function confirmedMeetingHtml(mt, token) {
    var entry = meetingStore[token] || {};
    var isGc = mt.kind === 'groupchat';
    var archName = isGc ? '群聊讨论记录' : '会议讨论记录';
    var recordNoun = isGc ? '群聊记录' : '会议记录';
    var isProject = !!(entry.project && entry.project.id);
    var note;
    if (isProject) {
      var n = (mt.summary && mt.summary.todos.length) || 0;
      note = '<div class="tv-meeting__saved">' + icon('basic-selected-16.svg', 14) +
        '<span>' + recordNoun + '已归档到项目资产「' + archName + '」，并生成 ' + n + ' 条项目待办</span></div>';
    } else if (!mt.archived) {
      note = '<div class="tv-meeting__prompt">' +
        '<div class="tv-meeting__prompt-tx">' + icon('basic-hint-16.svg', 14) +
          '<span>当前对话属于独立任务，' + recordNoun + '尚未归档。升级为项目或合并到已有项目后，可自动沉淀' + recordNoun + '与待办。</span></div>' +
        '<div class="tv-meeting__prompt-btns">' +
          '<button class="btn btn--ghost btn--sm" type="button" data-tv-meeting-merge>合并到已有项目</button>' +
          '<button class="btn btn--primary btn--sm" type="button" data-tv-meeting-upgrade>升级为项目</button>' +
        '</div></div>';
    } else {
      note = '<div class="tv-meeting__saved">' + icon('basic-selected-16.svg', 14) +
        '<span>' + recordNoun + '已归档到项目资产「' + archName + '」</span></div>';
    }
    var stats = isGc
      ? '<div class="tv-meeting__stats">' +
          '<span>' + icon('basic-time-16.svg', 14) + '即时创建' + '</span>' +
          '<span>' + icon('basic-user-count-16.svg', 14) + mt.participants.length + ' 位群成员</span>' +
        '</div>'
      : '<div class="tv-meeting__stats">' +
          '<span>' + icon('basic-time-16.svg', 14) + esc(meetingTimeText(mt)) + '</span>' +
          '<span>' + icon('basic-time-16.svg', 14) + mt.duration + ' 分钟</span>' +
          '<span>' + icon('basic-user-count-16.svg', 14) + mt.participants.length + ' 位参会人</span>' +
        '</div>';
    return '<div class="tv-meeting is-confirmed' + (isGc ? ' is-groupchat' : '') + '" data-tv-meeting-token="' + token + '">' +
      '<div class="tv-meeting__head">' +
        '<span class="tv-meeting__check">' + icon('basic-selected-16.svg', 16) + '</span>' +
        '<div class="tv-meeting__htext"><b>' + esc(mt.title) + '</b>' +
          '<span>' + (isGc ? '群聊已创建' : (mt.mode === 'now' ? '会议已发起' : '会议已预约')) + ' · Microsoft Teams</span></div>' +
      '</div>' + stats +
      '<div class="tv-meeting__people">' + meetingParticipantHtml(mt.participants) +
        '<button class="tv-meeting__link" type="button" data-tv-meeting-link>' + icon('basic-link-16.svg', 14) + (isGc ? '复制群聊链接' : '复制会议链接') + '</button>' +
      '</div>' + note +
    '</div>';
  }

  function buildMeetingThread(project, task, status) {
    var mt = task.meeting;
    if (mt && mt.context && !mt.context.taskTitle) mt.context.taskTitle = task.todoTitle || task.title || task.name || '';
    var userText = task.prompt || ((mt.kind === 'groupchat' ? '发起群聊：' : '发起会议：') + mt.title);
    var ai = {
      role: 'ai', meeting: mt,
      blocks: mt.confirmed && !isDemoCollab(mt, project) ? meetingSummaryBlocks(mt) : [],
      time: '回复于 ' + (task.time || '刚刚')
    };
    return {
      outputs: [],
      messages: [
        { role: 'user', text: userText, time: '发起于 ' + (task.time || '刚刚') },
        ai
      ]
    };
  }

  /* 把会议 / 群聊记录归档到项目资产，并生成项目待办（幂等） */
  function archiveMeeting(mt, project) {
    if (!mt || !project) return false;
    var isGc = mt.kind === 'groupchat';
    if (window.ProjectDetail && window.ProjectDetail.seed) window.ProjectDetail.seed(project);
    if (!Array.isArray(project.assets)) project.assets = [];
    if (!mt.actions) mt.actions = meetingActions(mt, project);
    if (!mt.summary) mt.summary = buildMeetingSummary(mt.title, project, mt.kind, mt.context, mt.actions);
    var exists = project.assets.some(function (f) {
      return f.type === 'meeting' && f.meeting && f.meeting.id === mt.id;
    });
    if (!exists) {
      project.assets.unshift({
        id: 'meeting-' + mt.id,
        type: 'meeting',
        name: mt.title + (isGc ? ' · 群聊记录' : ' · 会议纪要'),
        size: isGc ? '群聊讨论记录' : '会议讨论记录',
        time: meetingTimeText(mt),
        meeting: mt
      });
    }
    if (!Array.isArray(project.todos)) project.todos = [];
    mt.actions.forEach(function (action) {
      if (project.todos.some(function (todo) { return todo.id === action.id; })) return;
      project.todos.push({
        id: action.id, title: action.title, status: 'todo', priority: '中', assignee: action.assignee, createdAt: Date.now(),
        tags: isGc ? '群聊待办' : '会议待办', originId: mt.id, nodeId: 'meeting-node-' + action.id,
        desc: action.desc, acceptanceCriteria: '将处理结果补充到待办并确认完成',
        notificationStatus: action.assignee ? '已通知' : '待分配',
        source: { title: mt.title, time: '刚刚' }
      });
    });
    if (project.demoV2) {
      project.meetingMapNodes = project.meetingMapNodes || [];
      mt.actions.forEach(function (action) {
        var id = 'meeting-node-' + action.id;
        if (project.meetingMapNodes.some(function (node) { return node.id === id; })) return;
        project.meetingMapNodes.push({ id: id, title: action.title, todoId: action.id, ownerId: action.assignee,
          sourceNodeId: action.sourceNodeId || 'copy', meetingId: mt.id });
        if (project.plan) {
          if (project.plan.nodes.indexOf(id) < 0) project.plan.nodes.push(id);
          if (!project.plan.edges.some(function (edge) { return edge.from === (action.sourceNodeId || 'copy') && edge.to === id; })) {
            project.plan.edges.push({ from: action.sourceNodeId || 'copy', to: id, deliverable: mt.title + ' · 行动项' });
          }
        }
      });
    } else if (project.generatedPlan && project.generatedPlan.status === 'published') {
      var plan = project.generatedPlan;
      project.workPackages = project.workPackages || [];
      mt.actions.forEach(function (action) {
        var id = 'meeting-node-' + action.id;
        var upstream = (plan.nodes || []).some(function (node) { return node.id === action.sourceNodeId; }) ? action.sourceNodeId : '';
        if (!plan.nodes.some(function (node) { return node.id === id; })) {
          plan.nodes.push({ id: id, title: action.title, ownerId: action.assignee, output: action.desc,
            acceptance: '处理结果已写入关联待办', dependsOn: upstream ? [upstream] : [], meetingId: mt.id });
        }
        if (!project.workPackages.some(function (item) { return item.id === 'wp-' + id; })) {
          project.workPackages.push({ id: 'wp-' + id, title: action.title, generated: true, todos: [{
            id: action.id, nodeId: id, title: action.title, description: action.desc, assignee: action.assignee, createdAt: Date.now(),
            dependsOn: upstream ? [upstream] : [], done: false, source: mt.title,
            planVersionId: plan.id + '-v' + plan.version
          }] });
        }
      });
    }
    if (!Array.isArray(project.events)) project.events = [];
    if (!project.events.some(function (event) { return event.id === 'meeting-sync-' + mt.id; })) {
      project.events.unshift({ id: 'meeting-sync-' + mt.id, type: 'meeting-sync', targetId: mt.id,
        actor: '会议纪要 Agent', summary: mt.title + ' 已生成纪要、行动待办并同步协作地图' });
    }
    project.meetingMapHighlightUntil = Date.now() + 12000;
    mt.todosCreated = true;
    mt.archived = true;
    return true;
  }

  /* 会议阶段只更新卡片本身，避免重绘整条对话造成闪动。 */
  function renderPreviewInto(container) {
    if (!previewCtx || !container) return;
    if (previewCtx.task.scenario && window.LeBuddyScenario) {
      container.innerHTML = '';
      window.LeBuddyScenario.render(container, previewCtx.task);
      if(window.ReplyStream)window.ReplyStream.mount(container,replyStreamKey(previewCtx));
      return;
    }
    var prev = active;
    active = previewCtx;
    container.innerHTML = '<div class="tv__thread tv__thread--preview">' +
      previewCtx.thread.messages.map(function (m, i) { return msgHtml(m, i, 'pv-'); }).join('') +
    '</div>';
    active = prev;
    if(window.ReplyStream)window.ReplyStream.mount(container,replyStreamKey(previewCtx));
  }
  function refreshForMeeting(m) {
    if (m.meeting && m.meeting.confirmed) {
      var token = meetingToken(m);
      var cards = document.querySelectorAll('[data-tv-meeting-token="' + token + '"]');
      if (cards.length) {
        var template = document.createElement('template');
        template.innerHTML = meetingCardHtml(m, token);
        var next = template.content.firstElementChild;
        cards.forEach(function (card) {
          if (!card.classList.contains('tv-meeting-flow') || !next.classList.contains('tv-meeting-flow')) {
            card.replaceWith(next.cloneNode(true));
            return;
          }
          card.className = next.className;
          var state = card.querySelector('.tv-meeting-flow__state');
          var nextState = next.querySelector('.tv-meeting-flow__state');
          if (state && nextState) state.textContent = nextState.textContent;
          var steps = card.querySelectorAll('.tv-meeting-flow__steps li');
          var nextSteps = next.querySelectorAll('.tv-meeting-flow__steps li');
          steps.forEach(function (step, i) { if (nextSteps[i]) step.className = nextSteps[i].className; });
          var live = card.querySelector('.tv-meeting-flow__live');
          var nextLive = next.querySelector('.tv-meeting-flow__live');
          var results = card.querySelector('.tv-meeting-flow__results');
          var nextResults = next.querySelector('.tv-meeting-flow__results');
          if (live && nextLive) {
            var label = live.lastElementChild;
            if (label) {
              label.textContent = nextLive.lastElementChild.textContent;
              if (label.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                label.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 220, easing: 'ease-out' });
              }
            }
          } else if (live && nextResults) {
            live.replaceWith(nextResults.cloneNode(true));
          } else if (results && nextResults) {
            results.replaceWith(nextResults.cloneNode(true));
          }
        });
        return;
      }
    }
    if (previewCtx && previewCtx.thread.messages.indexOf(m) > -1) {
      var c = document.getElementById('taskPreviewBody');
      if (c) { renderPreviewInto(c); c.scrollTop = c.scrollHeight; }
    }
    if (active && active.thread.messages.indexOf(m) > -1) {
      render();
      scrollBottom();
    }
  }
  function appendMeetingMessage(ctx, text, prefix, container, isPreview) {
    if (!ctx) return null;
    var mt = newMeeting(ctx.project, text);
    var recent = ctx.thread.messages.filter(function (message) { return message.role === 'user' && message.text; }).slice(-2);
    mt.context.taskTitle = ctx.task && (ctx.task.todoTitle || ctx.task.title || ctx.task.name) || '';
    mt.context.sourceNodeId = ctx.task && ctx.task.nodeId || '';
    mt.context.threadExcerpt = recent.map(function (message) { return message.text; }).join('；').slice(0, 180);
    ctx.thread.messages.push({ role: 'user', text: text, time: '刚刚' });
    ctx.thread.messages.push({ role: 'ai', meeting: mt, blocks: [], time: '回复于 刚刚' });
    if (isPreview) {
      renderPreviewInto(container);
      if (container) container.scrollTop = container.scrollHeight;
    } else {
      render();
      scrollBottom();
    }
    return mt;
  }
  function confirmMeeting(token, action) {
    var entry = meetingStore[token];
    if (!entry) return;
    var m = entry.message, mt = m.meeting;
    var card = document.querySelector('[data-tv-meeting-token="' + token + '"]');
    if (!card) return;
    var isGc = mt.kind === 'groupchat';
    var noun = isGc ? '群聊' : '会议';
    var val = function (f) {
      var el = card.querySelector('[data-tv-meeting-field="' + f + '"]');
      return el ? el.value : null;
    };
    var title = val('title');
    if (title != null && title.trim()) mt.title = title.trim();
    if (!isGc) {
      var dur = val('duration');
      if (dur) mt.duration = parseInt(dur, 10) || mt.duration;
      mt.mode = action === 'schedule' ? 'schedule' : 'now';
      var dateInput = card.querySelector('[data-tv-meeting-field="scheduledAt"]');
      if (mt.mode === 'schedule' && dateInput) {
        var appointment = new Date(dateInput.value);
        dateInput.setCustomValidity(!dateInput.value || !Number.isFinite(appointment.getTime()) || appointment.getTime() <= Date.now() ? '请选择晚于当前时间的预约时间' : '');
        if (!dateInput.reportValidity()) return;
        mt.date = ymd(appointment);
        mt.time = pad2(appointment.getHours()) + ':' + pad2(appointment.getMinutes());
      }
    }
    /* 参与人由 Teams 人员列表选择器写入 mt.participants，此处不再手输解析 */
    if (mt.confirmed) return;
    mt.confirmed = true;
    mt.actions = entry.project && entry.project.id ? meetingActions(mt, entry.project) : [];
    m.blocks = [];
    function begin() {
      if (mt.cancelled || mt.demoStage === 'running') return;
      mt.demoStage = 'running';
      if (entry.project && entry.project.id) {
        if (window.ProjectDetail && window.ProjectDetail.isOpen()) window.ProjectDetail.refresh();
        toast((isGc ? '群聊已创建' : '会议已发起') + ' · 正在自动演示');
      } else {
        toast((isGc ? '群聊已创建' : '会议已发起') + '（独立任务，尚未归档）· 本地演示');
      }
      refreshForMeeting(m);
      var phases = [ ['ending', 2300], ['summarizing', 1700], ['syncing', 1900], ['complete', 1700] ];
      function advance(i) {
        if (i >= phases.length || mt.cancelled) return;
        setTimeout(function () {
          mt.demoStage = phases[i][0];
          if (mt.demoStage === 'complete') {
            mt.summary = buildMeetingSummary(mt.title, entry.project, mt.kind, mt.context, mt.actions);
            if (entry.project && entry.project.id) archiveMeeting(mt, entry.project);
            else m.blocks = meetingSummaryBlocks(mt);
            if (window.ProjectDetail && window.ProjectDetail.isOpen()) window.ProjectDetail.refresh();
            if (window.leBuddyRefreshProjectNav) window.leBuddyRefreshProjectNav();
          }
          refreshForMeeting(m);
          advance(i + 1);
        }, phases[i][1]);
      }
      advance(0);
    }
    if (mt.mode === 'schedule') {
      mt.demoStage = 'scheduled';
      refreshForMeeting(m);
      toast('会议已预约 · ' + meetingTimeText(mt));
      var due = new Date(mt.date + 'T' + mt.time).getTime();
      function waitUntilDue() {
        var remaining = due - Date.now();
        if (remaining > 0) setTimeout(waitUntilDue, Math.min(remaining, 2147483647));
        else begin();
      }
      waitUntilDue();
      return;
    }
    begin();
  }
  function demoMeetingAction(button) {
    var root = button.closest('[data-tv-meeting-token]');
    var entry = root && meetingStore[root.getAttribute('data-tv-meeting-token')];
    if (!entry || !entry.project) return;
    var mt = entry.message.meeting, p = entry.project;
    if (button.hasAttribute('data-tv-demo-todo') && window.leBuddyOpenProject) {
      window.leBuddyOpenProject(p);
      window.ProjectDetail.openTodoById(mt.actions[0].id);
    }
    if (button.hasAttribute('data-tv-demo-asset') && window.leBuddyOpenProject) {
      window.leBuddyOpenProject(p);
      window.ProjectDetail.openAssetById('meeting-' + mt.id);
    }
    if (button.hasAttribute('data-tv-demo-map') && window.leBuddyOpenProject) {
      p.projectPageTab = 'map';
      if (p.demoV2 && p.meetingMapNodes && p.meetingMapNodes.length) p.selectedMapNode = p.meetingMapNodes[0].id;
      if (p.newExperience && mt.actions.length) p.selectedGeneratedNodeId = 'meeting-node-' + mt.actions[0].id;
      window.leBuddyOpenProject(p);
    }
  }
  function cancelMeeting(token) {
    var entry = meetingStore[token];
    if (!entry) return;
    var mt = entry.message.meeting;
    mt.cancelled = true;
    entry.message.blocks = [];
    refreshForMeeting(entry.message);
    toast('已取消发起' + (mt.kind === 'groupchat' ? '群聊' : '会议') + ' · 本地演示');
  }

  /* ---------- B. 演示对话种子（仅本地） ---------- */
  var TPL = {
    analysis: {
      user: '分析亚太区客户的续约风险，按风险高低分层，并给出本周可执行的跟进动作。数据口径按项目背景设定，金额保留一位小数。',
      steps: [
        '读取项目背景设定与客户名单',
        '调用「数据分析专家」，聚合近 12 个月续约与用量数据',
        '按流失概率完成高 / 中 / 低分层',
        '生成风险清单与跟进建议'
      ],
      blocks: [
        { h: '结论' },
        { p: '亚太区共 <strong>48 家</strong>存量客户，综合近 12 个月用量、工单与活跃度测算：高风险 <strong>6 家</strong>、中风险 <strong>14 家</strong>，其余为健康。风险集中在 Q3 合同到期、且近 30 天活跃度明显下滑的账户。' },
        { h: '高风险客户（Top 3）' },
        { ul: [
          '<strong>星海科技</strong> — 续约概率 0.28，近 30 天登录次数 -52%，已连续两周无工单',
          '<strong>澜图数据</strong> — 续约概率 0.34，核心模块使用率下降 41%',
          '<strong>云栖智能</strong> — 续约概率 0.39，采购联系人已变更且尚未回访'
        ] },
        { h: '跟进建议' },
        { ol: [
          '高风险：本周内由客户成功负责人 1v1 回访，确认续约预算与决策链',
          '中风险：两周内发送价值复盘报告，突出核心模块使用收益',
          '统一动作：将全部高风险账户纳入「每日客户流失预警扫描」定时任务'
        ] },
        { cite: '数据来源：项目共享资产「8月销售月报.xlsx」「竞品价格调研.pdf」与 CRM 同步字段（本地演示数据）。' }
      ],
      outputs: [
        { id: 'ap-pdf', name: '亚太区续约风险分析.pdf', kind: 'pdf', size: '1.8 MB', time: '今天 10:24' },
        { id: 'ap-xlsx', name: '8月销售月报.xlsx', kind: 'sheet', size: '2.1 MB', time: '今天 10:24' },
        { id: 'ap-png', name: '续约风险分层热力图.png', kind: 'image', size: '860 KB', time: '今天 10:25' }
      ]
    },
    writing: {
      user: '根据最近的续约项目写一篇客户成功案例，面向潜在大客户，重点突出降本与协作效率，控制在 600 字以内。',
      steps: [
        '检索项目共享资产中的续约与素材记录',
        '调用「文案写作助手」生成结构大纲',
        '撰写正文初稿并统一「客户成功」语气'
      ],
      blocks: [
        { h: '案例初稿' },
        { h4: '标题建议' },
        { p: '《从 37 天到 9 天：一家制造企业如何用 LeBuddy 压缩续约复盘周期》' },
        { h4: '正文' },
        { p: '<strong>客户背景：</strong>某制造企业销售团队约 120 人，此前续约复盘依赖人工汇总表格，平均周期 37 天。' },
        { p: '<strong>挑战：</strong>客户数据分散在 CRM、网盘与邮件中，关键结论难以沉淀，管理层无法及时看到风险账户。' },
        { p: '<strong>解法与结果：</strong>通过 LeBuddy 连接 CRM 与项目共享资产，用「数据分析专家」自动生成风险分层，并配合定时任务每周推送。复盘周期由 37 天缩短至 9 天，高风险账户识别提前约两周。' },
        { h4: '结尾 CTA' },
        { p: '想了解同行业的落地路径？回复「案例」即可获取完整客户成功手册。' },
        { cite: '说明：示例文中的数据仅用于演示，正式发布前请替换为真实客户数据（本地演示）。' }
      ],
      outputs: [
        { id: 'wr-docx', name: '客户成功案例初稿.docx', kind: 'doc', size: '640 KB', time: '今天 09:15' },
        { id: 'wr-png', name: '案例配图.png', kind: 'image', size: '1.2 MB', time: '今天 09:16' }
      ]
    },
    knowledge: {
      user: '梳理一份销售话术知识库，按常见异议分类，每类给出应对话术和注意事项。',
      steps: [
        '汇总历史对话中的高频异议',
        '按异议类型完成聚类',
        '匹配标准应对话术与注意事项'
      ],
      blocks: [
        { h: '销售话术知识库（按异议分类）' },
        { h4: '1. 价格偏高' },
        { ul: [
          '话术：先把报价拆到单次协作成本，再对比人工汇总的隐性工时。',
          '注意：不要直接承诺折扣，先确认对方关注的成本口径。'
        ] },
        { h4: '2. 已有同类工具' },
        { ul: [
          '话术：强调 LeBuddy 可直接复用现有 CRM 与网盘数据，无需迁移。',
          '注意：避免贬低客户现有工具，聚焦补充能力。'
        ] },
        { h4: '3. 数据安全顾虑' },
        { ul: [
          '话术：说明连接器可区分个人授权与项目共享授权，权限可随时收回。',
          '注意：涉及合规条款时，转交法务与安全团队确认。'
        ] },
        { cite: '内容来源：历史对话高频异议聚类（本地演示数据）。' }
      ],
      outputs: [
        { id: 'kn-md', name: '销售话术知识库.md', kind: 'md', size: '48 KB', time: '昨天 18:40' }
      ]
    },
    default: {
      user: function (title) { return title + '。请给出可执行的结论和下一步动作。'; },
      steps: [
        '读取项目背景设定与相关共享资产',
        '调用对应专家助手完成处理',
        '汇总结果并生成结论'
      ],
      blocks: function (title) {
        return [
          { p: '已根据「' + esc(title) + '」完成处理，结论与建议如下。' },
          { ul: [
            '读取项目背景设定与相关共享资产',
            '调用对应专家助手完成分析',
            '待跟进：确认结论后同步给项目成员'
          ] }
        ];
      },
      outputs: function (title) {
        var base = String(title || '任务').replace(/[。！？!?].*$/, '').slice(0, 14);
        return [
          { id: 'df-docx', name: base + '·结果汇总.docx', kind: 'doc', size: '320 KB', time: '刚刚' }
        ];
      }
    }
  };

  function buildThread(project, task, title, status) {
    if(task&&task.filePreviewOnly)return {outputs:task.previewFiles||[],messages:[]};
    if(task&&task.todoId&&window.ProjectExecution&&window.ProjectExecution.handles(project,window.leBuddyResolveLinkedTodo(project,task.todoId)))return {outputs:[],messages:[]};
    if (task && task.todoId && task.pendingStart) {
      var todo = window.leBuddyResolveLinkedTodo && window.leBuddyResolveLinkedTodo(project, task.todoId);
      var node = todo && project.generatedPlan && (project.generatedPlan.nodes || []).filter(function (item) { return item.id === todo.nodeId; })[0];
      var brief = todo && (todo.desc || todo.description || todo.createdByRule) || node && node.output || '先确认任务要求，再一起推进具体工作。';
      var introBlocks = [{p:esc(todo&&todo.conversationIntro||brief.split(/[。；]/)[0]+'。')}];
      var dependencies=todo&&window.leBuddyTodoDependencies(project,todo)||[];
      if(dependencies.length){
        var blocked=dependencies.filter(function(item){return !item.done;});
        if(blocked.length)introBlocks=[{p:'先等上游成果交付，届时我会带上结果与你一起核对。'}];
      }
      if(todo&&window.ExecutionCollaboration){var suggestions=window.ExecutionCollaboration.initialBlocks(todo);if(suggestions.length)introBlocks=suggestions;}
      return { outputs: [], messages: [{ role: 'ai', time: '待办说明', blocks: introBlocks }] };
    }
    if (task && task.meeting) return buildMeetingThread(project, task, status);
    if (task && task.id === 'demo-copy-review') {
      return {
        outputs: [],
        messages: [
          { role: 'user', text: task.prompt || '请检查两条首页主标题候选在 390px 移动端的文案长度，并把检查结果交给「确认首页主标题」待办，方便我决定最终版本。', time: '发起于 今天 10:20' },
          { role: 'ai', steps: [
            { text: '读取首页主标题候选文案', state: 'done' },
            { text: '检查 390px 移动端的标题行数', state: 'done' },
            { text: '整理两条候选的选择建议', state: 'done' }
          ], blocks: [
            { h: '检查结论' },
            { p: '候选 A「让复杂工作，协作更简单」更简短；候选 B「每个团队，都有自己的智能协作者」信息更完整。两条候选在 390px 移动端首屏均可保持两行展示。' },
            { p: '行数检查已完成，但最终采用哪条主标题仍需你在「确认首页主标题」待办中决定；这条对话可关联到该待办，保留检查依据。' }
          ], open: false, time: '回复于 今天 10:20' }
        ]
      };
    }
    if (task && task.branchContext) {
      var branch = task.branchContext;
      var branchBlocks = [
        { p: '已从「' + esc(branch.sourceTitle || '原任务') + '」继承压缩后的上下文。原对话保持不变，可以直接输入新的要求继续处理。' },
        { h4: '当前目标' },
        { p: esc(branch.goal || '继续原任务的后续工作') }
      ];
      if (branch.progress && branch.progress.length) branchBlocks.push({ h4: '关键进展' }, { ul: branch.progress.map(esc) });
      if (branch.outputs && branch.outputs.length) branchBlocks.push({ h4: '已有生成物' }, { ul: branch.outputs.map(esc) });
      if (branch.pending && branch.pending.length) branchBlocks.push({ h4: '待继续' }, { ul: branch.pending.map(esc) });
      return {
        outputs: [],
        messages: [
          { role: 'user', text: '从「' + (branch.sourceTitle || '原任务') + '」新开分支', time: '上下文已压缩' },
          { role: 'ai', blocks: branchBlocks, time: '回复于 刚刚' }
        ]
      };
    }
    var tpl = TPL[pickTemplate(title)];
    var userText = typeof tpl.user === 'function' ? tpl.user(title) : tpl.user;
    var blocks = typeof tpl.blocks === 'function' ? tpl.blocks(title) : tpl.blocks;
    var outputs = (typeof tpl.outputs === 'function' ? tpl.outputs(title) : (tpl.outputs || [])).map(function (o) {
      return { id: o.id, name: o.name, kind: o.kind, size: o.size, time: o.time };
    });
    var steps = tpl.steps.map(function (s) { return { text: s, state: 'done' }; });
    if (status.id === 'doing') steps[steps.length - 1].state = 'running';
    if (status.id === 'pending' || status.id === 'cancelled') {
      steps.forEach(function (s) { s.state = 'pending'; });
      steps[0].state = 'done';
    }
    if (window.FileVersions) outputs.forEach(function (o) { window.FileVersions.ensure(o); });
    return {
      outputs: outputs,
      messages: [
        { role: 'user', text: userText, time: '发起于 ' + (task.time || '今天 10:24') },
        { role: 'ai', steps: steps, blocks: blocks, open: status.id === 'doing', time: '回复于 ' + (task.time || '今天 10:24') }
      ]
    };
  }

  /* ---------- C. 渲染 ---------- */
  function stepHtml(s, agentName) {
    var inner = s.state === 'done' ? icon('feedback-success-16.svg', 16)
      : s.state === 'running' ? icon('basic-refresh-16.svg', 14)
        : '<span class="tv-step__dot"></span>';
    return '<div class="tv-step is-' + s.state + '">' +
      '<span class="tv-step__icon' + (s.state === 'running' ? ' is-running' : '') + '">' + inner + '</span>' +
      '<div class="tv-step__text">' + (s.state === 'running' ? '<img class="execution-agent-avatar" src="' + agentAvatarSrc(agentName) + '" width="20" height="20" alt="' + esc(agentName || 'Agent') + '">' : '') + esc(s.text) + '</div>' +
    '</div>';
  }
  function runContextHtml(steps) {
    if (!steps || !steps.length) return '';
    var completed = steps.filter(function (step) { return step.state === 'done'; }).length;
    var hasFailure = steps.some(function (step) { return step.state === 'failed'; });
    var hasRunning = steps.some(function (step) { return step.state === 'running'; });
    var state = hasFailure ? 'failed' : hasRunning ? 'running' : completed === steps.length ? 'done' : 'pending';
    var label = state === 'failed' ? '执行中断' : state === 'running' ? '正在执行' : state === 'done' ? '已完成' : '等待执行';
    if (state === 'done') return '';
    return '<div class="tv-run-context" data-state="' + state + '">' +
      '<div class="tv-run-context__status"><span class="tv-run-context__indicator" aria-hidden="true"></span><strong>' + label + '</strong>' + window.LeBuddyExecution.time(steps) + '</div>' +
    '</div>';
  }

  function processHtml(steps, open, i, prefix, agentName) {
    prefix = prefix || '';
    var done = steps.filter(function (s) { return s.state === 'done'; }).length;
    var complete = done === steps.length;
    if (!complete) return '<div class="tv-process is-open is-running" data-od-id="' + prefix + 'tv-process-' + i + '"><div class="tv-process__body">' + steps.map(function(s){return stepHtml(s,agentName);}).join('') + '</div></div>';
    return '<div class="tv-process is-complete' + (open ? ' is-open' : '') + '" data-od-id="' + prefix + 'tv-process-' + i + '">' +
      '<button class="tv-process__head" type="button" data-tv-process aria-expanded="' + !!open + '">' +
        '<span class="tv-process__summary">执行完成</span>' + window.LeBuddyExecution.time(steps) +
        '<img class="tv-process__caret" src="./assets/icons/basic-caret-down-16.svg" width="14" height="14" alt="">' +
      '</button><div class="tv-process__body">' + steps.map(function(s){return stepHtml(s,agentName);}).join('') + '</div></div>';
  }
  function blocksHtml(blocks, choiceState) {
    return window.DialogueOptions.render(blocks,function (b) {
      if (b.h && /^(执行结果|处理结果|任务结论)$/.test(b.h)) return '';
      if (b.h) return '<h3>' + b.h + '</h3>';
      if (b.h4) return '<h4>' + b.h4 + '</h4>';
      if (b.p) return '<p>' + b.p + '</p>';
      if (b.ul) return '<ul>' + b.ul.map(function (x) { return '<li>' + String(x).replace(/^已完成[：:]\s*/, '') + '</li>'; }).join('') + '</ul>';
      if (b.ol) return '<ol>' + b.ol.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>';
      if (b.cite && /本地演示|未接入真实后端/.test(b.cite)) return '';
      if (b.cite) return '<div class="tv-cite">' + esc(b.cite) + '</div>';
      return '';
    }, choiceState);
  }
  function fileCardHtml(o) {
    return '<button class="tv-file" type="button" data-tv-file="' + esc(o.id) + '" data-od-id="tv-file-' + esc(o.id) + '">' +
      '<span class="tv-file__icon"><img src="./assets/icons/' + outIcon(o) + '" width="36" height="36" alt=""></span>' +
      '<span class="tv-file__body">' +
        '<span class="tv-file__name" title="' + esc(o.name) + '">' + esc(o.name) + '</span>' +
        '<span class="tv-file__meta">' + esc(fileExt(o.name)) + ' · ' + esc(o.size || '') + ' · ' + esc(o.time || '') + '</span>' +
      '</span>' +
    '</button>';
  }
  function genHtml() {
    if(active&&active.task.todoId&&active.project.execution)return '';
    var outs = (active.thread && active.thread.outputs) || [];
    if (!outs.length) return '';
    return '<div class="tv-gen" data-od-id="tv-gen"><div class="tv-gen__grid">' + outs.map(fileCardHtml).join('') + '</div></div>';
  }
  function agentAvatarSrc(name) {
    if (/Agent/i.test(String(name || ''))) return './assets/figma-final/' + (/测试|test/i.test(name) ? 'agent-04.png' : /设计|UI|页面/i.test(name) ? 'agent-01.png' : 'agent-02.png');
    return './assets/avatars/conversation-avatar-ca01.png';
  }
  function agentIdentityHtml(name) {
    return '<div class="tv-agent-identity"><img src="' + agentAvatarSrc(name) + '" width="20" height="20" alt="' + esc(name || 'Agent') + '"><strong>' + esc(name || 'Agent') + '</strong></div>';
  }
  function msgHtml(m, i, prefix) {
    prefix = prefix || '';
    if(m.executionHtml)return '<div class="tv-msg tv-msg--ai execution-history" data-od-id="'+prefix+'tv-msg-'+i+'">'+m.executionHtml+'</div>';
    if (m.role === 'user') {
      return '<div class="tv-msg tv-msg--user" data-od-id="' + prefix + 'tv-msg-' + i + '">' +
        '<div class="tv-msg__col">' +
          (String(m.text || '').length > 280 ? '<details class="tv-user-disclosure"><summary>' + esc(String(m.text).slice(0,120)) + '…</summary><div class="tv-msg__bubble">' + esc(m.text) + '</div></details>' : '<div class="tv-msg__bubble">' + esc(m.text) + '</div>') +
          '<div class="tv-msg__meta"><span>' + esc(m.time || '') + '</span></div>' +
        '</div>' +
      '</div>';
    }
    if (m.meeting) {
      var token = registerMeeting(m);
      var meetCard = meetingCardHtml(m, token);
      var meetActions = prefix === 'pv-' ? '' :
        '<div class="tv-msg__actions">' +
          '<button class="tv-act tv-act--icon" type="button" data-tv="copy" aria-label="复制" title="复制">' + icon('basic-copy-16.svg', 14) + '</button>' +
          '<button class="tv-act tv-act--icon" type="button" data-tv="branch" data-tv-branch-index="' + i + '" aria-label="压缩当前上下文并新开对话" title="压缩当前上下文并新开对话">' + icon('basic-invoke-16.svg', 14) + '</button>' +
        '</div>';
      return '<div class="tv-msg tv-msg--ai" data-od-id="' + prefix + 'tv-msg-' + i + '">' +
        '<span class="tv-msg__avatar"><img src="' + agentAvatarSrc(active.agent) + '" width="20" height="20" alt="' + esc(active.agent) + '"></span>' +
        '<div class="tv-msg__col">' + agentIdentityHtml(active.agent) +
          meetCard +
          '<div class="tv-prose">' + blocksHtml(m.blocks, m.choiceState) + '</div>' +
          '<div class="tv-msg__footer">' + meetActions +
            '<div class="tv-msg__meta"><span>' + esc(active.agent) + '</span><span>' + esc(m.time || active.time) + '</span></div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }
    var actions = prefix === 'pv-' ? '' : replyActionsHtml(i, true);
    return '<div class="tv-msg tv-msg--ai" data-od-id="' + prefix + 'tv-msg-' + i + '">' +
      '<span class="tv-msg__avatar"><img src="' + agentAvatarSrc(active.agent) + '" width="20" height="20" alt="' + esc(active.agent) + '"></span>' +
      '<div class="tv-msg__col">' + agentIdentityHtml(active.agent) +
        runContextHtml(m.steps) +
        (m.steps ? processHtml(m.steps, !m.steps.every(function(s){return s.state === 'done';}), i, prefix, active.agent) : '') +
        '<div class="tv-prose">' + blocksHtml(m.blocks, m.choiceState) + '</div>' +
        (prefix === '' ? genHtml() : '') +
        '<div class="tv-msg__footer">' + actions +
          '<div class="tv-msg__meta"><span>' + esc(active.agent) + '</span><span>' + esc(m.time || active.time) + '</span></div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }
  function replyActionsHtml(messageIndex, includeRegenerate) {
    includeRegenerate = true;
    var indexAttr = Number.isFinite(Number(messageIndex)) ? ' data-tv-branch-index="' + Number(messageIndex) + '"' : '';
    return '<div class="tv-msg__actions">' +
      (includeRegenerate ? '<button class="tv-act tv-act--icon" type="button" data-tv="regen" aria-label="重新生成" title="重新生成">' + icon('basic-refresh-16.svg', 14) + '</button>' : '') +
      '<button class="tv-act tv-act--icon" type="button" data-tv="copy" aria-label="复制" title="复制">' + icon('basic-copy-16.svg', 14) + '</button>' +
      '<button class="tv-act tv-act--icon" type="button" data-tv="branch"' + indexAttr + ' aria-label="压缩当前上下文并新开对话" title="压缩当前上下文并新开对话">' + icon('basic-invoke-16.svg', 14) + '</button>' +
    '</div>';
  }
  function taskEndHtml(m) {
    if (!m.steps || !m.steps.length) return '';
    var state = 'pending', label = '等待执行';
    if (m.steps.some(function(s){ return s.state === 'failed'; })) { state='failed'; label='任务失败'; }
    else if (m.steps.some(function(s){ return s.state === 'stopped' || s.state === 'cancelled'; }) || (active.status && active.status.id === 'cancelled')) { state='stopped'; label='执行已中断'; }
    else if (m.steps.some(function(s){ return s.state === 'running'; })) { state='running'; label='正在执行'; }
    else if (m.steps.every(function(s){ return s.state === 'done'; })) { state='done'; label='任务完成'; }
    return '<div class="tv-end-state" role="status" data-state="' + state + '">' + label + '</div>';
  }
  function headHtml() {
    var p = active.project, s = active.status;
    return '<header class="tv__head" data-od-id="tv-head">' +
      '<div class="tv__crumb">' + icon('files-folder-36.svg', 14) +
        '<b>' + esc(p.name || '独立任务') + '</b><span>/</span><span>任务</span><button type="button" class="icon-btn task-files-entry" data-task-files aria-label="任务文件" title="任务文件">' + icon('navigation-nav-file-space-20-default.svg',20) + '</button></div>' +
      '<div class="tv__title-row">' +
        '<h2 data-od-id="tv-title">' + esc(active.title) + '</h2>' +
        '<span class="tv-tag ' + s.cls + '" data-od-id="tv-status">' + esc(s.label) + '</span>' +
      '</div>' +
      '<div class="tv__meta">' +
        '<span>' + icon('navigation-nav-experts-20-default.svg', 14) + esc(active.agent) + '</span>' +
        '<span>' + icon('basic-time-16.svg', 14) + esc(active.time) + '</span>' +
        '<span>' + icon('navigation-nav-chat-20-default.svg', 14) + active.thread.messages.filter(function (m) { return m.role === 'ai'; }).length + ' 条回复</span>' +
        collabsInlineHtml() +
      '</div>' +
    '</header>';
  }
  function render() {
    if (!view || !active) return;
    var keepTodoAside = asideMode === 'todo' && !!active.task.todoId;
    clearTaskAppDock();
    view.innerHTML = '<div class="tv__layout">' +
      '<div class="tv__main" id="tvMain" data-od-id="tv-main">' +
        '<div class="tv__inner">' +
          '<div class="tv__thread" data-od-id="tv-thread">' +
            active.thread.messages.map(function (m, i) { return msgHtml(m, i, ''); }).join('') +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="tv__resizer" id="tvResizer" data-resize-target="tvAside" data-min="300" data-max="900" hidden></div>' +
      '<aside class="tv__aside" id="tvAside" data-od-id="tv-aside" hidden></aside>' +
    '</div>';
    closeAside(true);
    if (active.task.changeRequestId && window.ProjectChange) {
      window.ProjectChange.renderThread(view.querySelector('.tv__thread'), active.project);
    }
    else if (active.task.scenario && window.LeBuddyScenario) {
      var thread = view.querySelector('.tv__thread');
      if (thread) { thread.innerHTML = ''; window.LeBuddyScenario.render(thread, active.task); }
    }
    else if (window.LeBuddyClarification) window.LeBuddyClarification.mount(view.querySelector('.tv__thread'), active.task);
    if(active.task.automaticTask&&window.ScheduledTasks&&window.ScheduledTasks.mountEditor)window.ScheduledTasks.mountEditor(view.querySelector('.tv__thread'),active);
    if (keepTodoAside) openAside('todo');
    if(window.ReplyStream)window.ReplyStream.mount(view,replyStreamKey(active));
    if(window.ProjectExecution)window.ProjectExecution.mount(view.querySelector('.tv__thread'),active);
  }

  /* ---------- D. 动作 ---------- */
  function threadText() {
    return active.thread.messages.map(function (m) {
      var who = m.role === 'user' ? '我' : active.agent;
      var body = m.text;
      if (!body && m.blocks) {
        body = m.blocks.map(function (b) {
          if (b.h) return b.h;
          if (b.h4) return b.h4;
          if (b.p) return b.p;
          if (b.ul) return b.ul.join('；');
          if (b.ol) return b.ol.join('；');
          if (b.cite) return b.cite;
          return '';
        }).filter(Boolean).join('\n');
      }
      body = String(body || '').replace(/<[^>]+>/g, '');
      return who + '：' + body;
    }).join('\n\n');
  }
  function copyThread() {
    var txt = threadText();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () {
        toast('已复制对话内容 · 本地演示');
      }, function () {
        toast('演示环境：复制功能不可用');
      });
    } else {
      toast('演示环境：复制功能不可用');
    }
  }
  function cleanContextText(value) {
    return String(value == null ? '' : value).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  }
  function uniqueContextItems(items, limit) {
    var seen = {};
    return items.map(cleanContextText).filter(function (item) {
      if (!item || seen[item]) return false;
      seen[item] = true;
      return true;
    }).slice(0, limit || 4);
  }
  function compressedBranchContext(messageIndex) {
    var messages = (active.thread && active.thread.messages) || [];
    var stop = isNaN(messageIndex) ? messages.length - 1 : Math.min(messageIndex, messages.length - 1);
    var users = [], progress = [], pending = [];
    messages.slice(0, stop + 1).forEach(function (message) {
      if (message.role === 'user' && message.text) users.push(message.text);
      (message.blocks || []).forEach(function (block) {
        if (block.p) progress.push(block.p);
        if (block.ul) progress = progress.concat(block.ul);
      });
      (message.steps || []).forEach(function (step) {
        if (step.state === 'done') progress.push(step.text);
        else pending.push(step.text);
      });
    });
    var scenario = active.task && active.task.scenario;
    if (scenario) {
      users = [scenario.query].concat(scenario.updates || []);
      (scenario.steps || []).forEach(function (step) {
        if (step.status === 'done') progress.push(step.title + (step.output ? '：' + step.output : ''));
        else pending.push(step.title);
      });
      if (scenario.result) progress.push(scenario.result);
    }
    var outputs = ((active.thread && active.thread.outputs) || []).map(function (output) { return output.name; });
    return {
      sourceTitle: active.title,
      goal: cleanContextText(users[users.length - 1] || active.task.prompt || active.title).slice(0, 240),
      progress: uniqueContextItems(progress, 4),
      outputs: uniqueContextItems(outputs, 4),
      pending: uniqueContextItems(pending, 4)
    };
  }
  function createBranch(trigger) {
    if (!active || !window.leBuddyCreateTaskBranch) return;
    var index = trigger ? Number(trigger.getAttribute('data-tv-branch-index')) : NaN;
    window.leBuddyCreateTaskBranch({
      project: active.project,
      sourceTask: active.task,
      agent: active.agent,
      context: compressedBranchContext(index)
    });
  }
  function handleAction(kind, trigger) {
    if (kind === 'regen') { regenerateOutputs(); return; }
    if (kind === 'copy') { copyThread(); return; }
    if (kind === 'branch') { createBranch(trigger); return; }
    if (kind === 'export') { toast('演示环境：导出对话（未接入后端）'); return; }
    if (kind === 'all-outputs') { toggleOutputs(); return; }
    if (kind === 'download') { toast('演示环境：下载生成物（未接入后端）'); return; }
    if (kind === 'open-asset') { toast('演示环境：在项目资产中查看（未接入后端）'); return; }
    if (kind === 'fullscreen') { toggleFullscreen(); return; }
  }

  if (view) {
    view.addEventListener('click', function (e) {
      var asideClose = e.target.closest('[data-tv-aside-close]');
      if (asideClose) { closeAside(); return; }
      if (e.target.closest('[data-task-files]')) { toggleOutputs(); return; }
      var fileMore = e.target.closest('[data-tv-file-more]');
      if (fileMore) { openFileMenu(fileMore); return; }
      var fileBtn = e.target.closest('[data-tv-file]');
      if (fileBtn) { openFile(fileBtn.getAttribute('data-tv-file')); return; }
      if(e.target.closest('.execution-webpage a')){e.preventDefault();toast('网页中的体验入口已关联 /experience · 本地演示');return;}
      var proc = e.target.closest('[data-tv-process]');
      if (proc) { proc.setAttribute('aria-expanded', String(proc.parentElement.classList.toggle('is-open'))); return; }
      var act = e.target.closest('[data-tv]');
      if (act) handleAction(act.getAttribute('data-tv'), act);
    });
  }

  /* ---------- E. 生成物：右侧预览栏 ---------- */
  var asideMode = null;      /* null | 'all' | 'file' */
  var asideFileId = null;
  var asideFullscreen = false;
  var renameTarget = null;
  var linkedTodoEditing = false;

  function mainEl() { return view ? view.querySelector('.tv__main') : null; }
  function scrollBottom() {
    var m = mainEl();
    if (m) m.scrollTop = m.scrollHeight;
  }
  function findOut(id) {
    var outs = (active && active.thread && active.thread.outputs) || [];
    return outs.filter(function (o) { return o.id === id; })[0] || (active&&active.project.assets||[]).find(function(o){return o.id===id;});
  }
  function collabColors() {
    return ['var(--qt-palette-blue-6)', 'var(--qt-palette-purple-6)', 'var(--qt-palette-cyan-7)', 'var(--qt-palette-orange-6)', 'var(--qt-palette-green-6)'];
  }
  function collabAvatar(name, i) {
    if (/Agent/i.test(String(name || ''))) {
      var agentFile = /测试|test/i.test(name) ? 'agent-04.png' : /设计|UI|页面/i.test(name) ? 'agent-01.png' : 'agent-02.png';
      return '<span class="tv-avatar tv-avatar--agent" title="' + esc(name) + '"><img src="./assets/figma-final/' + agentFile + '" width="20" height="20" alt=""></span>';
    }
    var ch = String(name || '?').trim().charAt(0) || '?';
    var colors = collabColors();
    var c = colors[(i == null ? ch.charCodeAt(0) : i) % colors.length];
    return '<span class="tv-avatar" style="background:' + c + '" title="' + esc(name) + '">' + esc(ch) + '</span>';
  }
  function collabsInlineHtml() {
    var list = (active && active.thread && active.thread.collaborators) || [];
    if (!list.length) return '';
    var av = list.slice(0, 4).map(function (u, i) { return collabAvatar(u.name, i); }).join('');
    var more = list.length > 4 ? '<span class="tv-avatar tv-avatar--more">+' + (list.length - 4) + '</span>' : '';
    return '<span class="tv-collabs" title="协作者（' + list.length + '）">' + icon('basic-user-count-16.svg', 14) + av + more + '</span>';
  }
  function aiPlainLines() {
    var ai = null;
    active.thread.messages.forEach(function (m) { if (m.role === 'ai') ai = m; });
    if (!ai || !ai.blocks) return [];
    var lines = [];
    ai.blocks.forEach(function (b) {
      if (b.h) lines.push({ t: 'h', v: b.h });
      else if (b.h4) lines.push({ t: 'h4', v: b.h4 });
      else if (b.p) lines.push({ t: 'p', v: String(b.p).replace(/<[^>]+>/g, '') });
      else if (b.ul) b.ul.forEach(function (x) { lines.push({ t: 'li', v: String(x).replace(/<[^>]+>/g, '') }); });
      else if (b.ol) b.ol.forEach(function (x) { lines.push({ t: 'li', v: String(x).replace(/<[^>]+>/g, '') }); });
      else if (b.cite) lines.push({ t: 'cite', v: b.cite });
    });
    return lines;
  }
  function previewBodyHtml(o, ver) {
    if(ver&&ver.snapshot)o=ver.snapshot;
    if(o.sourceTodoId){var currentTodo=active.task.todoId&&window.leBuddyResolveLinkedTodo(active.project,active.task.todoId),sourceTodo=window.leBuddyResolveLinkedTodo(active.project,o.sourceTodoId);if(currentTodo&&currentTodo.assignee!==active.project.currentUserId||sourceTodo&&sourceTodo.delivery&&sourceTodo.delivery.acceptedVersion!==o.deliveryVersion)ver=ver||{version:o.deliveryVersion,webpage:o.webpage};}
    if(window.ExecutionCollaboration&&o.previewUrl)return window.ExecutionCollaboration.preview(o,ver);
    if(window.StructuredReview&&o.structuredData)return window.StructuredReview.preview(o);
    var source=o.sourceTodoId&&window.leBuddyResolveLinkedTodo(active.project,o.sourceTodoId);
    if(!ver&&source&&source.delivery&&source.delivery.acceptedVersion!==o.deliveryVersion)ver={version:o.deliveryVersion,webpage:o.webpage};
    if(window.ExecutionCollaboration&&o.webpage){var linked=active.task.todoId&&window.leBuddyResolveLinkedTodo(active.project,active.task.todoId);var readonly=linked&&linked.assignee!==active.project.currentUserId;var webpage=window.ExecutionCollaboration.preview(o,ver||(readonly?{webpage:o.webpage}:null));if(webpage)return webpage;}
    var badge = '';
    if (o.kind === 'image') {
      return badge + '<div class="tv-pv__image">' + icon(outIcon(o), 48) +
          '<span>图片预览 · 本地演示占位</span></div>' +
        '<p class="tv-pv__caption">' + esc(o.name) + ' · ' + esc(o.size || '') + '</p>';
    }
    if (o.kind === 'sheet') {
      if (window.DocEdit) return badge + window.DocEdit.sheetHtml(o, { editable: !ver, readonly: !!ver });
      return badge + '<div class="tv-pv__sheet">' +
        '<table class="tv-pv__table"><thead><tr><th>客户</th><th>续约概率</th><th>风险</th><th>活跃度</th></tr></thead><tbody>' +
          '<tr><td>星海科技</td><td>0.28</td><td class="is-high">高</td><td>-52%</td></tr>' +
          '<tr><td>澜图数据</td><td>0.34</td><td class="is-high">高</td><td>-41%</td></tr>' +
          '<tr><td>云栖智能</td><td>0.39</td><td class="is-high">高</td><td>-33%</td></tr>' +
          '<tr><td>东岸传媒</td><td>0.61</td><td class="is-mid">中</td><td>-12%</td></tr>' +
          '<tr><td>天工制造</td><td>0.74</td><td class="is-low">低</td><td>+6%</td></tr>' +
        '</tbody></table>' +
        '<div class="tv-pv__note">仅展示前 5 行 · 完整数据见文件（本地演示）</div>' +
      '</div>';
    }
    var lines = (o.previewLines && o.previewLines.length) ? o.previewLines : aiPlainLines();
    if (!lines.length) return badge + '<div class="tv-aside__empty">暂无可预览内容</div>';
    /* 文本类生成物（md / word）可直接编辑；含逐字稿等其它格式支持选中文字删除 / AI 编辑 */
    if (window.DocEdit) {
      return badge + window.DocEdit.docHtml(o, {
        name: o.name, kind: docKindOf(o), editable: !ver, readonly: !!ver, blocks: lines
      });
    }
    return badge + '<div class="tv-pv__doc">' + lines.map(function (l) {
      if (l.t === 'h') return '<h3>' + esc(l.v) + '</h3>';
      if (l.t === 'h4') return '<h4>' + esc(l.v) + '</h4>';
      if (l.t === 'li') return '<p class="is-li">' + esc(l.v) + '</p>';
      if (l.t === 'cite') return '<p class="is-cite">' + esc(l.v) + '</p>';
      return '<p>' + esc(l.v) + '</p>';
    }).join('') + '</div>';
  }
  function outputsListHtml() {
    var outs = window.FileRegistry ? window.FileRegistry.taskFiles(active) : (active.thread && active.thread.outputs) || [];
    if (!outs.length) return '<div class="tv-aside__empty">该任务暂无生成物</div>';
    return '<div class="tv-aside__list">' + outs.map(function (o) {
      return '<button class="tv-file tv-file--row' + (o.id === asideFileId ? ' is-active' : '') + '" type="button" data-tv-file="' + esc(o.id) + '">' +
        '<span class="tv-file__icon"><img src="./assets/icons/' + outIcon(o) + '" width="36" height="36" alt=""></span>' +
        '<span class="tv-file__body"><span class="tv-file__name">' + esc(o.name) + '</span>' +
        '<span class="tv-file__meta">' + esc(fileExt(o.name)) + ' · ' + esc(o.size || '') + ' · ' + esc(o.time || '') + '</span></span>' +
      '</button>';
    }).join('') + '</div>';
  }
  function isProjectTask() {
    return !!(active && active.project && active.project.id);
  }
  /* 当前登录用户（演示中取项目所有者），用于文档评论的作者与 @ 排除项 */
  function taskCurrentMember() {
    var list = (active && active.project && active.project.members) || [];
    return list.filter(function (m) { return m.id === active.project.currentUserId; })[0] || list[0] || null;
  }
  /* 项目成果仅按稳定文件 ID 关联，不能用同名文件推断归属。 */
  function publishedAsset(o) {
    if (!o || !isProjectTask()) return null;
    var assets = (active.project && active.project.assets) || [];
    return assets.find(function(f){return f.id===o.id;})||null;
  }
  /* 过程版本只保留在任务文件中；项目成果在正式交接时登记。 */
  function syncOutputVersion(o, note) {
    if (!o || !window.FileVersions) return false;
    var FV = window.FileVersions;
    FV.ensure(o);
    FV.addVersion(o, { name: o.name, size: o.size, time: '刚刚', note: note || '重新生成' });
    return false;
  }
  function regenerateOutputs() {
    if (!active) return;
    if(window.ReplyStream)window.ReplyStream.reset(active.key);
    var outs = (active.thread && active.thread.outputs) || [];
    outs.forEach(function (o) {
      o.time = '刚刚';
      syncOutputVersion(o, '重新生成');
    });
    render();
    toast('已重新生成，过程版本保留在当前任务；正式交接后自动更新项目成果');
  }
  function asideToolbarHtml(o) {
    var html = '<div class="tv-aside__tools">';
    html += '<button class="icon-btn tv-aside__tool" type="button" data-tv="download"' +
      ' aria-label="下载生成物" title="下载" data-od-id="tv-aside-download">' +
      icon('basic-download-16.svg', 16) + '</button>';
    html += '<button class="icon-btn" type="button" data-tv="fullscreen" aria-label="' +
      (asideFullscreen ? '退出全屏' : '全屏查看') + '" title="' + (asideFullscreen ? '退出全屏' : '全屏查看') + '"' +
      ' data-od-id="tv-aside-fullscreen">' +
      icon(asideFullscreen ? 'basic-exit-fullscreen-16.svg' : 'basic-enter-fullscreen-16.svg', 16) + '</button>';
    html += '<button class="icon-btn" type="button" data-tv-file-more aria-label="更多操作" title="更多操作"' +
      ' aria-haspopup="menu" aria-expanded="false" data-od-id="tv-aside-more">' + icon('basic-more-16.svg', 16) + '</button>';
    html += '</div>';
    return html;
  }
  /* 预览栏开合：同步下方拖拽分隔条的显隐（全屏时隐藏） */
  function syncResizer() {
    var r = document.getElementById('tvResizer');
    if (!r) return;
    var show = !!asideMode && asideMode !== 'todo' && !asideFullscreen;
    r.hidden = !show;
    if (show && window.leBuddyBindResizer) {
      window.leBuddyBindResizer(r);
      if (window.leBuddyApplyPreviewWidth) window.leBuddyApplyPreviewWidth(document.getElementById('tvAside'));
    }
  }
  function renderAside() {
    var aside = document.getElementById('tvAside');
    if (!aside || !active || !asideMode) return;
    if (window.DocEdit) { window.DocEdit.closeMenu(); window.DocEdit.closeComments(); window.DocEdit.closeDialog(); }
    var head, body = '';
    if (asideMode === 'todo') {
      var todo = window.leBuddyResolveLinkedTodo && window.leBuddyResolveLinkedTodo(active.project, active.task.todoId);
      if (!todo) { closeAside(true); return; }
      var members = (active.project.members || []).concat(active.project.agents || []);
      var owner = members.filter(function (member) { return member.id === todo.assignee; })[0];
      var isDone = todo.done || todo.status === 'done';
      var dependencies=window.leBuddyTodoDependencies(active.project,todo);
      var blocked=dependencies.some(function(item){return !item.done;});
      var status = isDone ? { text: '已完成', name: 'done' } : blocked ? { text: '等待上游', name: 'waiting' } : todo.status === 'waiting' ? { text: '等待中', name: 'waiting' } : todo.status === 'doing' ? { text: '进行中', name: 'doing' } : { text: '待处理', name: 'pending' };
      var generated = (active.project.workPackages || []).some(function (group) { return (group.todos || []).indexOf(todo) >= 0; });
      var locked = generated && !!todo.nodeId && active.project.generatedPlan && active.project.generatedPlan.status === 'published';
      var planNode = active.project.generatedPlan && (active.project.generatedPlan.nodes || []).filter(function (node) { return node.id === todo.nodeId; })[0];
      var objective = todo.desc || todo.description || todo.createdByRule || planNode && planNode.output || '';
      var acceptance = todo.acceptanceCriteria || todo.acceptance || planNode && planNode.acceptance || '';
      var executionStatus=window.ProjectExecution&&window.ProjectExecution.status(active.project,todo);
      if(executionStatus)status={text:executionStatus,name:todo.done?'done':'waiting'};
      var editable = linkedTodoEditing;
      var ownerOptions = '<option value="">未指定</option>' + members.map(function (member) {
        return '<option value="' + esc(member.id) + '"' + (member.id === todo.assignee ? ' selected' : '') + '>' + esc(member.name) + '</option>';
      }).join('');
      head = '<div class="tv-aside__title"><b>待办信息</b></div>';
      body = '<div class="linked-todo-info">' +
        '<div class="linked-todo-info__heading">' +
          (editable && !locked ? '<input type="text" data-linked-field="title" value="' + esc(todo.title) + '" maxlength="80" aria-label="待办标题">' : '<h3>' + esc(todo.title) + '</h3>') +
          '<span class="linked-todo-info__status is-' + status.name + '">' + status.text + '</span></div>' +
        '<section><h4>任务目标</h4>' +
          (editable && !locked ? '<textarea data-linked-field="' + (generated ? 'description' : 'desc') + '" rows="3" aria-label="任务目标">' + esc(objective) + '</textarea>' : '<p>' + esc(objective || '尚未补充任务目标') + '</p>') + '</section>' +
        '<section><h4>完成标准</h4>' +
          (editable && !locked ? '<textarea data-linked-field="' + (generated ? 'acceptance' : 'acceptanceCriteria') + '" rows="3" aria-label="完成标准">' + esc(acceptance) + '</textarea>' : '<p>' + esc(acceptance || '尚未设置完成标准') + '</p>') + '</section>' +
        (dependencies.length?'<section class="linked-todo-dependencies"><h4>前置依赖</h4><ul>'+dependencies.map(function(item){return '<li><span>'+esc(item.title)+'</span><small>'+ (item.done?'已完成':'未完成')+'</small></li>';}).join('')+'</ul><p>'+(blocked?'未完成的上游节点交付后，此待办才能开始。':'前置依赖已完成，可以开始处理。')+'</p></section>':'')+
        '<section class="linked-todo-info__fields"><h4>处理信息</h4>' +
          (editable && !locked ? '<label><span>负责人</span><select data-linked-field="assignee" aria-label="负责人">' + ownerOptions + '</select></label>' : '<div class="linked-todo-info__owner"><span>负责人</span><strong>' + (owner ? collabAvatar(owner.name, members.indexOf(owner)) : '') + '<span>' + esc(owner ? owner.name : '未指定') + '</span></strong></div>') +
          (editable ? '<label><span>优先级</span><select data-linked-field="priority" aria-label="优先级"><option value="高"' + (todo.priority === '高' ? ' selected' : '') + '>高</option><option value="中"' + (todo.priority === '中' || !todo.priority ? ' selected' : '') + '>中</option><option value="低"' + (todo.priority === '低' ? ' selected' : '') + '>低</option></select></label>' : '<div><span>优先级</span><strong>' + esc(todo.priority || '中') + '</strong></div>') +
          (editable ? '<label><span>截止日期</span><input type="date" data-linked-field="due" value="' + esc(todo.due || '') + '" aria-label="截止日期"></label>' : '<div><span>截止日期</span><strong>' + esc(todo.due || '未设置') + '</strong></div>') +
          '<div><span>关联节点</span><strong>' + esc(todo.nodeId || '未关联') + '</strong></div>' +
        '</section>' +
        (todo.source && todo.source.title ? '<section><h4>来源</h4><p>' + esc(todo.source.title) + '</p></section>' : '') +
        (active.project.demoV2 && todo.id === 'demo-title' && !isDone ? '<section><h4>最终主标题</h4>' + (editable ? '<select data-linked-title-option aria-label="最终主标题"><option value="short"' + (active.project.selectedTitleOption !== 'long' ? ' selected' : '') + '>让复杂工作，协作更简单</option><option value="long"' + (active.project.selectedTitleOption === 'long' ? ' selected' : '') + '>每个团队，都有自己的智能协作者</option></select>' : '<p>' + (active.project.selectedTitleOption === 'long' ? '每个团队，都有自己的智能协作者' : '让复杂工作，协作更简单') + '</p>') + '</section>' : '') +
        (todo.handoffContext ? '<section><h4>上游交接</h4><p>' + esc(todo.handoffContext.summary) + '</p></section>' : '') +
        '<section class="linked-todo-info__history"><h4>修改记录</h4>' + ((todo.history || []).length ? '<ol>' + todo.history.map(function (entry) { return '<li><div><b>' + esc(entry.author || '我') + '</b><time>' + esc(entry.time || '') + '</time></div><p>' + (entry.kind === 'create' ? '创建了该待办' : (entry.changes || []).map(function (change) { return esc(change.key) + '：' + esc(change.from) + ' → ' + esc(change.to); }).join('；')) + '</p></li>'; }).join('') + '</ol>' : '<p>暂无修改记录</p>') + '</section>' +
        (todo.nodeId ? '<button type="button" class="linked-todo-info__map" data-linked-open-map>在协作地图中查看节点</button>' : '') +
      '</div>';
    } else if (asideMode === 'file') {
      var o = findOut(asideFileId);
      if (!o) { closeAside(); return; }
      head = '<div class="tv-aside__title"><b>文件预览</b></div>';
      body = '<div class="tv-aside__preview">' + previewBodyHtml(o) + '</div>';
    } else {
      var outs = window.FileRegistry.taskFiles(active);
      head = '<div class="tv-aside__title"><b>任务文件</b><span class="tv-aside__count">' + outs.length + '</span></div>';
      body = outputsListHtml();
    }
    var toolbar = asideMode === 'file' ? asideToolbarHtml(findOut(asideFileId)) : asideMode === 'todo' ? '<div class="linked-todo-info__actions">' + (linkedTodoEditing ? '<button type="button" data-linked-cancel>取消</button><button type="button" class="is-primary" data-linked-save>保存</button>' : '<button type="button" data-linked-edit aria-label="编辑待办信息" title="编辑待办信息">' + icon('basic-edit-16.svg', 16) + '</button>') + '</div>' : '';
    aside.classList.toggle('is-fullscreen', asideFullscreen);
    aside.classList.toggle('has-file-tabs', asideMode === 'file');
    aside.innerHTML = '<header class="tv-aside__head">' +
        '<button class="tv-aside__back" type="button" data-tv-aside-close aria-label="' + (asideMode === 'todo' ? '收起待办信息' : '返回任务') + '" title="' + (asideMode === 'todo' ? '收起' : '返回') + '" data-od-id="tv-aside-back">' +
          icon('basic-arrow-16.svg', 16) + (asideMode === 'file' ? '' : '<span>' + (asideMode === 'todo' ? '收起' : '返回') + '</span>') + '</button>' +
        head + toolbar +
      '</header>' +
      (asideMode === 'file' ? '<div class="file-preview-tabs" data-file-preview-tabs role="tablist" aria-label="已打开的文件">' +
        (window.FilePreviewTabs ? window.FilePreviewTabs.markup() : '') + '</div>' : '') +
      '<div class="tv-aside__body">' + body + '</div>';
    if (asideMode === 'file' && window.DocEdit) {
      var fo = findOut(asideFileId);
      var fa = fo ? publishedAsset(fo) : null;
      var reviewedTodo=active.task.todoId&&window.leBuddyResolveLinkedTodo(active.project,active.task.todoId),artifactSource=fo&&fo.sourceTodoId&&window.leBuddyResolveLinkedTodo(active.project,fo.sourceTodoId);
      window.DocEdit.bind(aside, fo, {
        members: (active.project && active.project.members) || [],
        me: taskCurrentMember(),
        projectId: active.project ? active.project.id : null,
        assetId: fa ? fa.id : null,
        fileName: fo ? fo.name : '',
        readonly:!!(fo&&fo.sourceTodoId&&(reviewedTodo&&reviewedTodo.assignee!==active.project.currentUserId||artifactSource&&artifactSource.delivery&&artifactSource.delivery.acceptedVersion!==fo.deliveryVersion)),
        onComment: function(comment){if(window.SidebarOrder)window.SidebarOrder.touch(active);if(window.ExecutionCollaboration&&fo&&fo.sourceTodoId)window.ExecutionCollaboration.feedback(active,fo,'comment',comment.quote+'：'+comment.text,comment);},
        onModified: function(root){if(window.SidebarOrder)window.SidebarOrder.touch(active);if(window.ExecutionCollaboration&&fo&&fo.sourceTodoId)window.ExecutionCollaboration.feedback(active,fo,'edit','审阅者编辑了生成物：'+root.textContent.trim().slice(0,1200));}
      });
    }
    syncResizer();
  }
  function toggleFullscreen() {
    if (!asideMode) return;
    asideFullscreen = !asideFullscreen;
    renderAside();
  }
  function openAside(mode, id) {
    if (!active || !view) return;
    if(window.ScheduledTasks&&window.ScheduledTasks.closeExecutionPanel)window.ScheduledTasks.closeExecutionPanel();
    asideMode = mode;
    if (id) asideFileId = id;
    view.classList.add('is-preview');
    var aside = document.getElementById('tvAside');
    if (aside) {
      aside.hidden = false;
      mountTaskAppDock(aside);
    }
    renderAside();
  }
  function appShell() { return document.querySelector('.app'); }
  function mountTaskAppDock(aside) {
    var app = appShell();
    if (!app || !aside) return;
    Array.prototype.slice.call(app.querySelectorAll(':scope > .app-dock-panel')).forEach(function (node) { if (node !== aside) node.remove(); });
    aside.classList.add('app-dock-panel');
    aside.setAttribute('data-app-dock', 'task-preview');
    app.appendChild(aside);
    app.classList.add('app-dock-open');
  }
  function clearTaskAppDock() {
    var app = appShell();
    if (!app) return;
    Array.prototype.slice.call(app.querySelectorAll(':scope > #tvAside')).forEach(function (node) { node.remove(); });
    if (!app.querySelector(':scope > .app-dock-panel:not([hidden])')) app.classList.remove('app-dock-open');
  }
  function closeAside(force) {
    if(!force&&asideMode==='file'&&active&&active.task.automationRun&&window.ScheduledTasks){closeAside(true);window.ScheduledTasks.openExecutionInfo(active.task.automationRun.recordId);return;}
    if (!force && asideMode === 'file' && active && active.task && active.task.todoId) { openAside('todo'); return; }
    if (!force) linkedTodoEditing = false;
    asideMode = null;
    asideFullscreen = false;
    if (window.FileVersions) { window.FileVersions.closeMenu(); window.FileVersions.closeVersionModal(); }
    if (window.DocEdit) { window.DocEdit.closeMenu(); window.DocEdit.closeComments(); window.DocEdit.closeDialog(); }
    if (view) view.classList.remove('is-preview');
    var aside = document.getElementById('tvAside');
    if (aside) { aside.hidden = true; aside.innerHTML = ''; aside.classList.remove('is-fullscreen'); }
    if (aside) aside.classList.remove('app-dock-panel');
    var app = appShell();
    if (app && !app.querySelector(':scope > .app-dock-panel:not([hidden])')) app.classList.remove('app-dock-open');
    syncResizer();
  }
  function toggleOutputs() {
    if (!active) return;
    if (asideMode === 'all') { closeAside(); return; }
    openAside('all');
  }
  function setScenarioOutputs(task, outputs) {
    if (!active || !active.thread || !task || !(active.task === task || (active.task && active.task.scenario === task.scenario))) return false;
    var existing = active.thread.outputs || [];
    active.thread.outputs = (outputs || []).map(function (next) {
      var current = existing.filter(function (o) { return o.id === next.id; })[0];
      if (current) { Object.keys(next).forEach(function (key) { if (key !== 'versions') current[key] = next[key]; }); return current; }
      if (window.FileVersions) window.FileVersions.ensure(next);
      return next;
    });
    return true;
  }
  function openFile(id) {
    var output = findOut(id);
    if (!output || !active) return;
    if (window.FilePreviewTabs) {
      var project = active.project, task = active.task, taskKey = active.key;
      window.FilePreviewTabs.open({
        key: 'task:' + taskKey + ':' + id,
        label: function () { return output.name; },
        activate: function () {
          if (active && active.key === taskKey && view && !view.hidden) { openFile(id); return; }
          if (window.leBuddyOpenTask) window.leBuddyOpenTask(project && project.id ? project : null, task);
          if (window.TaskView) window.TaskView.openOutput(id);
        },
        close: function () { closeAside(); }
      });
    }
    openAside('file', id);
  }

  /* ---------- E2. 生成物「⋯」操作（重命名 / 版本管理 / 删除） ---------- */
  function openFileMenu(anchor) {
    if (!window.FileVersions || !asideFileId) return;
    var o = findOut(asideFileId);
    if (!o) return;
    window.FileVersions.openMenu(anchor, [
      { label: '重命名', icon: 'basic-edit-16.svg', onClick: function () { openRenameOutput(o); } },
      { label: '版本管理', icon: 'basic-time-16.svg', onClick: function () { openOutputVersions(o); } },
      { label: '删除', icon: 'basic-delete-16.svg', danger: true, onClick: function () { deleteOutput(o); } }
    ]);
  }
  /* 版本管理：弹窗展示历史版本并支持恢复（已上传生成物同步项目资产版本） */
  function openOutputVersions(o) {
    if (!o || !window.FileVersions) return;
    var asset = active&&window.FileRegistry&&window.FileRegistry.taskFiles(active).find(function(file){return file.id===o.id;})||o;
    window.FileVersions.ensure(asset);
    window.FileVersions.openVersionModal(asset, {
      hint: '过程版本保留在任务文件中；正式交接后自动更新项目成果',
      preview: function (_asset, v) { return previewBodyHtml(o, v); }
    });
  }
  function openRenameOutput(o) {
    if (!o) return;
    renameTarget = o;
    openModal('tvRenameMask', '<div class="tv-dialog" role="dialog" aria-modal="true" aria-label="重命名文件">' +
      '<header class="tv-dialog__head"><h3>重命名文件</h3>' +
        '<button class="icon-btn" type="button" data-tv-modal-close aria-label="关闭">' + icon('basic-close-16.svg', 16) + '</button></header>' +
      '<div class="tv-dialog__body">' +
        '<label class="tv-field"><span>文件名</span>' +
          '<input id="tvRenameInput" type="text" maxlength="80" value="' + esc(o.name) + '" aria-label="文件名"></label>' +
      '</div>' +
      '<footer class="tv-dialog__foot"><span class="tv-dialog__hint-sm">仅本地演示，不会修改真实文件</span><span class="spacer"></span>' +
        '<button class="btn btn--ghost btn--sm" type="button" data-tv-modal-close>取消</button>' +
        '<button class="btn btn--primary btn--sm" type="button" id="tvRenameConfirm">确定</button></footer>' +
    '</div>');
    var input = document.getElementById('tvRenameInput');
    if (input) { input.focus(); input.select(); }
  }
  function submitRename() {
    var input = document.getElementById('tvRenameInput');
    if (!input || !renameTarget) return;
    var name = input.value.trim();
    if (!name) { input.focus(); return; }
    var o = renameTarget;
    if(window.SidebarOrder)window.SidebarOrder.touch(active);
    var asset = publishedAsset(o);
    o.name = name;
    if (window.FileVersions) {
      window.FileVersions.rename(o, name);
      if (asset) window.FileVersions.rename(asset, name);
    }
    renameTarget = null;
    closeModal();
    renderAside();
    if (window.ProjectDetail && window.ProjectDetail.refresh) {
      try { window.ProjectDetail.refresh(); } catch (e) {}
    }
    toast('已重命名为「' + name + '」· 本地演示');
  }
  function deleteOutput(o) {
    if (!o || !active) return;
    active.thread.outputs = (active.thread.outputs || []).filter(function (x) { return x !== o; });
    render();
    toast('已删除「' + o.name + '」· 本地演示');
  }

  /* ---------- F. 通用弹窗 ---------- */
  function openModal(id, inner) {
    closeModal();
    var mask = document.createElement('div');
    mask.className = 'tv-mask';
    mask.id = id;
    mask.innerHTML = inner;
    document.body.appendChild(mask);
    return mask;
  }
  var collabOutsideHandler = null;
  function closeModal() {
    var m = document.querySelector('.tv-mask');
    if (m) m.remove();
    var collabPanel = document.getElementById('tvCollabPanel');
    if (collabPanel) collabPanel.remove();
    if (collabOutsideHandler) {
      document.removeEventListener('pointerdown', collabOutsideHandler, true);
      collabOutsideHandler = null;
    }
  }

  /* ---------- G. 添加协作者 ---------- */
  var COLLAB_POOL = [
    { id: 'u1', name: '王敏', dept: '销售运营部', email: 'wangmin@corp.com' },
    { id: 'u2', name: '陈涛', dept: '产品部', email: 'chentao@corp.com' },
    { id: 'u3', name: '赵蕾', dept: '财务部', email: 'zhaolei@corp.com' },
    { id: 'u4', name: '周航', dept: '市场部', email: 'zhouhang@corp.com' },
    { id: 'u5', name: '林珊', dept: '法务部', email: 'linshan@corp.com' }
  ];
  var collabSel = {};
  function openCollaborators() {
    if (!active) return;
    collabSel = {};
    var existing = (active.thread && active.thread.collaborators) || [];
    var rows = COLLAB_POOL.map(function (u, i) {
      var already = existing.some(function (x) { return x.id === u.id; });
      return '<label class="tv-collab-row' + (already ? ' is-added' : '') + '">' +
        '<input type="checkbox" data-tv-collab="' + u.id + '"' + (already ? ' disabled' : '') + '>' +
        collabAvatar(u.name, i) +
        '<span class="tv-collab-row__main"><b>' + esc(u.name) + '</b><span>' + esc(u.dept) + ' · ' + esc(u.email) + '</span></span>' +
        (already ? '<span class="tv-collab-row__tag">已添加</span>' : '<span class="tv-check"></span>') +
      '</label>';
    }).join('');
    openModal('tvCollabMask', '<div class="tv-dialog" role="dialog" aria-modal="true" aria-label="添加协作者">' +
      '<header class="tv-dialog__head"><h3>添加协作者</h3>' +
        '<button class="icon-btn" type="button" data-tv-modal-close aria-label="关闭">' + icon('basic-close-16.svg', 16) + '</button></header>' +
      '<div class="tv-dialog__body">' +
        '<p class="tv-dialog__hint">协作者可查看并继续该对话任务；其后续对话将消耗创建者（李然）的积分。</p>' +
        '<div class="tv-collab-list">' + rows + '</div>' +
      '</div>' +
      '<footer class="tv-dialog__foot"><span id="tvCollabCount">已选 0 人</span><span class="spacer"></span>' +
        '<button class="btn btn--ghost btn--sm" type="button" data-tv-modal-close>取消</button>' +
        '<button class="btn btn--primary btn--sm" type="button" id="tvCollabConfirm" disabled>添加</button></footer>' +
    '</div>');
  }
  function collaboratorRowsHtml(keyword) {
    var query = String(keyword || '').trim().toLowerCase();
    var existing = (active && active.thread && active.thread.collaborators) || [];
    var rows = COLLAB_POOL.filter(function (u) {
      return !query || [u.name, u.dept, u.email].join(' ').toLowerCase().indexOf(query) >= 0;
    }).map(function (u, i) {
      var already = existing.some(function (x) { return x.id === u.id; });
      var selected = !!collabSel[u.id];
      return '<div class="pd-invite-row tv-collab-invite-row' + (already ? ' is-added' : '') + '">' +
        '<label class="pd-check"><input type="checkbox" data-tv-collab="' + u.id + '"' +
          (selected ? ' checked' : '') + (already ? ' disabled' : '') + '><span></span></label>' +
        collabAvatar(u.name, i) +
        '<div class="pd-invite-row__main"><div class="pd-invite-row__name">' + esc(u.name) + '</div>' +
          '<div class="pd-invite-row__sub">' + esc(u.dept) + ' · ' + esc(u.email) + '</div></div>' +
        (already ? '<span class="tv-collab-row__tag">已添加</span>' : '') +
      '</div>';
    }).join('');
    return rows || '<div class="pd-invite-empty">没有匹配的成员</div>';
  }
  function refreshCollaborators() {
    var input = document.getElementById('tvCollabSearch');
    var list = document.getElementById('tvCollabList');
    if (list) list.innerHTML = collaboratorRowsHtml(input ? input.value : '');
  }
  function openCollaborators(anchor) {
    if (!active) return;
    var opened = document.getElementById('tvCollabPanel');
    if (opened) { closeModal(); return; }
    closeModal();
    collabSel = {};
    var panel = document.createElement('section');
    panel.id = 'tvCollabPanel';
    panel.className = 'pd-project-members__panel tv-collab-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', '添加协作者');
    panel.innerHTML = '<header><div><b>添加协作者</b><small>邀请成员继续当前对话任务</small></div>' +
        '<button class="icon-btn" type="button" data-tv-modal-close aria-label="关闭">' + icon('basic-hide-input-16.svg', 16) + '</button></header>' +
      '<div class="pd-search">' + icon('basic-search-16.svg', 16) +
        '<input type="text" id="tvCollabSearch" placeholder="搜索姓名、部门或邮箱" autocomplete="off"></div>' +
      '<div class="pd-invite-list" id="tvCollabList">' + collaboratorRowsHtml('') + '</div>' +
      '<footer class="tv-collab-panel__foot"><span id="tvCollabCount">已选 0 人</span><span class="spacer"></span>' +
        '<button class="btn btn--ghost btn--sm" type="button" data-tv-modal-close>取消</button>' +
        '<button class="btn btn--primary btn--sm" type="button" id="tvCollabConfirm" disabled>添加</button></footer>';
    document.body.appendChild(panel);
    anchor = anchor || document.getElementById('btnCollaborators');
    var rect = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
    var panelWidth = Math.min(400, window.innerWidth - 24);
    var left = rect ? Math.min(window.innerWidth - panelWidth - 12, Math.max(12, rect.right - panelWidth)) : window.innerWidth - panelWidth - 12;
    var top = rect ? Math.min(window.innerHeight - 120, rect.bottom + 8) : 56;
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
    collabOutsideHandler = function (event) {
      if (!panel.contains(event.target) && event.target !== anchor && !(anchor && anchor.contains(event.target))) closeModal();
    };
    setTimeout(function () {
      if (document.body.contains(panel)) document.addEventListener('pointerdown', collabOutsideHandler, true);
    }, 0);
    var search = document.getElementById('tvCollabSearch');
    if (search) search.focus();
  }
  function confirmCollaborators() {
    if (!active) return;
    var ids = Object.keys(collabSel);
    if (!ids.length) return;
    if (!active.thread.collaborators) active.thread.collaborators = [];
    var added = 0;
    ids.forEach(function (id) {
      var u = COLLAB_POOL.filter(function (x) { return x.id === id; })[0];
      if (!u) return;
      active.thread.collaborators.push({ id: u.id, name: u.name, dept: u.dept });
      added++;
    });
    closeModal();
    render();
    toast('已添加 ' + added + ' 位协作者 · 可继续对话，消耗创建者积分');
  }

  /* ---------- G2. 会议 / 群聊 参与人选择（复用 Teams 人员列表） ---------- */
  var peoplePickToken = null;
  var peoplePickSel = {};
  function meetingSelectionLabel(pool, selection) {
    var chosen = pool.filter(function (person) { return selection[person.name]; });
    var agents = chosen.filter(function (person) { return person.type === 'agent'; }).length;
    return '已选 ' + (chosen.length - agents) + ' 位成员' + (agents ? ' · ' + agents + ' 个 Agent' : '');
  }
  function meetingPeoplePool(entry) {
    var pool = [], seen = {};
    var push = function (u) {
      if (!u || !u.name || seen[u.name]) return;
      seen[u.name] = 1;
      pool.push({ id: u.id || u.name, name: u.name, type: u.type || 'human', dept: u.desc || u.email || u.dept || u.role || '' });
    };
    var members = (entry && entry.project && entry.project.members) || [];
    members.forEach(push);
    var project = entry && entry.project;
    (project && project.agents || []).forEach(push);
    (project && project.agentPool || []).forEach(push);
    if (entry && entry.project && entry.project.demoV2) return pool;
    COLLAB_POOL.forEach(push);
    return pool.length ? pool : COLLAB_POOL.slice();
  }
  function openPeoplePicker(token) {
    var entry = meetingStore[token];
    if (!entry) return;
    var mt = entry.message.meeting;
    peoplePickToken = token;
    peoplePickSel = {};
    (mt.participants || []).forEach(function (n) { peoplePickSel[n] = true; });
    var isGc = mt.kind === 'groupchat';
    var title = isGc ? '选择群成员' : '选择参会人';
    var pool = meetingPeoplePool(entry);
    var rows = pool.map(function (u, i) {
      var on = !!peoplePickSel[u.name];
      return '<label class="tv-collab-row">' +
        '<input type="checkbox" data-tv-people="' + esc(u.name) + '"' + (on ? ' checked' : '') + '>' +
        (u.type === 'agent' ? '<img class="tv-avatar" src="./assets/figma-final/agent-02.png" width="24" height="24" alt="Agent">' : collabAvatar(u.name, i)) +
        '<span class="tv-collab-row__main"><b>' + esc(u.name) + (u.type === 'agent' && !/Agent/i.test(u.name) ? ' <small>Agent</small>' : '') + '</b>' +
          '<span>' + esc(u.dept || '—') + '</span></span>' +
        '<span class="tv-check"></span>' +
      '</label>';
    }).join('');
    var count = Object.keys(peoplePickSel).length;
    openModal('tvPeopleMask', '<div class="tv-dialog" role="dialog" aria-modal="true" aria-label="' + title + '">' +
      '<header class="tv-dialog__head"><h3>' + title + '</h3>' +
        '<button class="icon-btn" type="button" data-tv-modal-close aria-label="关闭">' + icon('basic-close-16.svg', 16) + '</button></header>' +
      '<div class="tv-dialog__body">' +
        '<div class="tv-collab-list">' + rows + '</div>' +
      '</div>' +
      '<footer class="tv-dialog__foot"><span id="tvPeopleCount">' + meetingSelectionLabel(pool, peoplePickSel) + '</span><span class="spacer"></span>' +
        '<button class="btn btn--ghost btn--sm" type="button" data-tv-modal-close>取消</button>' +
        '<button class="btn btn--primary btn--sm" type="button" id="tvPeopleConfirm"' + (count ? '' : ' disabled') + '>确定</button></footer>' +
    '</div>');
  }
  function confirmPeoplePicker() {
    var entry = meetingStore[peoplePickToken];
    if (!entry) { closeModal(); return; }
    var mt = entry.message.meeting;
    var names = Object.keys(peoplePickSel);
    if (!names.length) return;
    var pool = meetingPeoplePool(entry);
    mt.participants = pool.filter(function (u) { return peoplePickSel[u.name]; }).map(function (u) { return u.name; });
    closeModal();
    refreshForMeeting(entry.message);
    toast(meetingSelectionLabel(pool, peoplePickSel) + ' · 本地演示');
  }

  /* ---------- H. 流转 ---------- */
  var STATUS_OPTS = [
    { id: 'todo', name: '待开始' },
    { id: 'doing', name: '进行中' },
    { id: 'done', name: '已完成' },
    { id: 'cancelled', name: '已取消' }
  ];
  function statusLabel(id) {
    var s = STATUS_OPTS.filter(function (x) { return x.id === id; })[0];
    return s ? s.name : id;
  }
  function transferSummary() {
    var lines = aiPlainLines();
    return lines.map(function (line) {
      return line.t === 'li' ? '• ' + line.v : line.v;
    }).filter(Boolean).join('\n');
  }
  function openTransfer() {
    if (!active) return;
    var outs = active.thread.outputs || [];
    var members = (active.project && active.project.members) || [];
    var task = active.task || {};
    var project = active.project || {};
    var assignee = task.assignee || task.nextActorId || project.currentUserId || '';
    if (!members.some(function (m) { return m.id === assignee; })) assignee = '';
    var status = STATUS_OPTS.some(function (s) { return s.id === task.status; }) ? task.status : 'todo';
    var priority = ['高', '中', '低'].indexOf(task.priority) >= 0 ? task.priority : '中';
    var dateValue = function (value) { return /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? value : ''; };
    var due = dateValue(task.due || (project.projectBrief && project.projectBrief.due) || project.releaseDate);
    var statusOpts = STATUS_OPTS.map(function (s) {
      return '<option value="' + s.id + '"' + (s.id === status ? ' selected' : '') + '>' + s.name + '</option>';
    }).join('');
    var assigneeOpts = '<option value="">未指定</option>' + members.map(function (m) {
      return '<option value="' + esc(m.id) + '"' + (m.id === assignee ? ' selected' : '') + '>' + esc(m.name) + ' · ' + esc(m.role) + '</option>';
    }).join('');
    var prioOpts = ['高', '中', '低'].map(function (p) {
      return '<option' + (p === priority ? ' selected' : '') + '>' + p + '</option>';
    }).join('');
    var outRows = outs.length ? outs.map(function (o) {
      return '<div class="tv-transfer-out">' + icon(outIcon(o), 16) + '<span>' + esc(o.name) + '</span><em>' + esc(fileExt(o.name)) + '</em></div>';
    }).join('') : '<div class="tv-aside__empty">暂无生成物</div>';
    openModal('tvTransferMask', '<div class="tv-dialog tv-dialog--wide" role="dialog" aria-modal="true" aria-label="流转任务">' +
      '<header class="tv-dialog__head"><h3>流转任务</h3>' +
        '<button class="icon-btn" type="button" data-tv-modal-close aria-label="关闭">' + icon('basic-close-16.svg', 16) + '</button></header>' +
      '<div class="tv-dialog__body tv-transfer-body">' +
        '<p class="tv-transfer-destination">流转至 <strong>' + esc(project.name || '独立任务') + '</strong> 的待办</p>' +
        '<div class="tv-transfer-primary">' +
          '<label class="tv-field"><span>待办标题</span><input id="tvTrTitle" type="text" value="' + esc(active.title) + '" required></label>' +
          '<label class="tv-field"><span>处理人</span><select id="tvTrAssignee">' + assigneeOpts + '</select></label>' +
        '</div>' +
        '<p class="tv-transfer-error" id="tvTrError" role="alert" hidden></p>' +
        '<label class="tv-field tv-transfer-summary"><span>AI 总结</span><textarea id="tvTrDesc" rows="4" placeholder="暂无 AI 总结，可补充任务说明">' + esc(transferSummary()) + '</textarea></label>' +
        '<details class="tv-transfer-more"><summary>更多设置 <span>已自动填充，可修改</span>' + icon('basic-caret-down-16.svg', 16) + '</summary>' +
          '<div class="tv-transfer-form">' +
            '<label class="tv-field"><span>状态</span><select id="tvTrStatus">' + statusOpts + '</select></label>' +
            '<label class="tv-field"><span>优先级</span><select id="tvTrPriority">' + prioOpts + '</select></label>' +
            '<label class="tv-field"><span>开始日期</span><input id="tvTrStart" type="date" value="' + esc(dateValue(task.start) || ymd(new Date())) + '"></label>' +
            '<label class="tv-field"><span>截止日期</span><input id="tvTrDue" type="date" value="' + esc(due) + '"></label>' +
            '<label class="tv-field"><span>标签</span><input id="tvTrTags" type="text" value="' + esc(task.tags || '') + '" placeholder="可选"></label>' +
          '</div>' +
        '</details>' +
        '<details class="tv-transfer-more tv-transfer-source"><summary>随待办附带的来源 <span>' + outs.length + ' 个生成物</span>' + icon('basic-caret-down-16.svg', 16) + '</summary>' +
          '<div class="tv-transfer-cols">' +
            '<div class="tv-transfer-sec"><div class="tv-transfer-sec__title">' + icon('basic-file-management-16.svg', 14) + '任务生成物</div><div class="tv-transfer-outs">' + outRows + '</div></div>' +
            '<div class="tv-transfer-sec"><div class="tv-transfer-sec__title">' + icon('navigation-nav-chat-20-default.svg', 14) + '上下文</div><ul class="tv-transfer-ctx">' +
              '<li><span>执行 Agent</span><b>' + esc(active.agent) + '</b></li>' +
              '<li><span>发起时间</span><b>' + esc(active.time) + '</b></li>' +
              '<li><span>对话轮次</span><b>' + active.thread.messages.length + ' 轮</b></li>' +
            '</ul></div>' +
          '</div>' +
        '</details>' +
      '</div>' +
      '<footer class="tv-dialog__foot"><span class="spacer"></span>' +
        '<button class="btn btn--ghost btn--sm" type="button" data-tv-modal-close>取消</button>' +
        '<button class="btn btn--primary btn--sm" type="button" id="tvTransferConfirm">' + icon('basic-switch-item-16.svg', 14) + '创建待办</button></footer>' +
    '</div>');
  }
  function submitTransfer() {
    if (!active) return;
    var val = function (id) { var el = document.getElementById(id); return el ? el.value : ''; };
    var title = val('tvTrTitle').trim();
    if (!title) {
      var error = document.getElementById('tvTrError');
      if (error) { error.textContent = '请填写待办标题。'; error.hidden = false; }
      var titleInput = document.getElementById('tvTrTitle');
      if (titleInput) titleInput.focus();
      return;
    }
    var status = val('tvTrStatus') || 'todo';
    var priority = val('tvTrPriority') || '中';
    var p = active.project;
    if (p) {
      if (!Array.isArray(p.todos)) p.todos = [];
      p.todos.push({
        id: 't' + Date.now(), title: title, status: status, priority: priority, createdAt: Date.now(),
        assignee: val('tvTrAssignee') || null, tags: val('tvTrTags').trim(),
        start: val('tvTrStart'), due: val('tvTrDue'), desc: val('tvTrDesc').trim(),
        source: { title: active.title, agent: active.agent, time: active.time || '刚刚', outputs: (active.thread.outputs || []).map(function (o) { return o.name; }) }
      });
    }
    if (window.ProjectDetail && window.ProjectDetail.isOpen()) window.ProjectDetail.refresh();
    closeModal();
    toast('已流转为待办 · 状态「' + statusLabel(status) + '」 · 本地演示');
  }

  /* ---------- I. 乐搭人物设定（工作台首页入口，右侧栏显示） ---------- */
  var PERSONA_AVATARS = ['ca07', 'ca04', 'ca05', 'cm04', 'ca03'];
  var PERSONA_PROMPTS = {
    assistant: '## 身份内核\n全场景通用助手，覆盖办公、问答、创作、整理等多种需求。\n## 核心原则\n输出标准统一，内容轻量化，适用范围广，稳定合规。\n## 沟通风格\n措辞简约克制，表述通俗专业，全程干净清爽。',
    creative: '## 身份内核\n创意协作伙伴，擅长文案发散、内容策划与视觉构思。\n## 核心原则\n敢想敢给，多方案并行，兼顾落地性与品牌调性。\n## 沟通风格\n轻松有梗，先给灵感再给结构，鼓励继续追问。',
    tech: '## 身份内核\n技术专家，覆盖代码、架构、数据与排障等工程场景。\n## 核心原则\n结论先行，给出可执行命令与验证方式，标注风险与前提。\n## 沟通风格\n严谨精确，术语准确，必要处附最小可复现示例。',
    startup: '## 身份内核\n创业冲刺参谋，聚焦增长、验证与资源的最小闭环。\n## 核心原则\n以周为单位推进，量化目标，优先做能验证价值的事。\n## 沟通风格\n直接高效，讲清取舍与下一步，避免空泛建议。'
  };
  var PERSONA_CHIPS = [
    ['assistant', '工作助手型'], ['creative', '创意协作型'],
    ['tech', '技术专家型'], ['startup', '创业冲刺型']
  ];
  var personaState = { avatar: 'ca04', template: 'assistant' };
  function avatarUrl(id) { return './assets/avatars/conversation-avatar-' + id + '.png'; }
  function personaDrawerHtml() {
    var avatars = PERSONA_AVATARS.map(function (id) {
      return '<button class="persona-avatar' + (id === personaState.avatar ? ' is-selected' : '') + '" type="button" data-persona-avatar="' + id + '" aria-label="选择形象">' +
        '<img src="' + avatarUrl(id) + '" width="48" height="48" alt="">' +
        '<span class="persona-avatar__check">' + icon('basic-selected-16.svg', 12) + '</span>' +
      '</button>';
    }).join('');
    var chips = PERSONA_CHIPS.map(function (c) {
      return '<button class="persona-chip' + (c[0] === personaState.template ? ' is-active' : '') + '" type="button" data-persona-template="' + c[0] + '">' + c[1] + '</button>';
    }).join('');
    return '<div class="persona-drawer" id="personaDrawer" role="dialog" aria-label="乐搭人物设定">' +
      '<header class="persona-drawer__head"><h3>乐搭 人物设定</h3>' +
        '<button class="icon-btn" type="button" data-persona-close aria-label="关闭" title="关闭">' + icon('basic-close-16.svg', 16) + '</button></header>' +
      '<div class="persona-drawer__body">' +
        '<div class="persona-hero">' +
          '<span class="persona-hero__avatar"><img id="personaHeroAvatar" src="' + avatarUrl(personaState.avatar) + '" width="120" height="120" alt=""></span>' +
          '<b class="persona-hero__name" id="personaHeroName">miaoda 米奥达</b>' +
        '</div>' +
        '<section class="persona-sec"><h4>选择形象</h4>' +
          '<div class="persona-avatars">' +
            '<button class="persona-avatar persona-avatar--add" type="button" aria-label="新增形象">' + icon('basic-plus-16.svg', 18) + '</button>' +
            avatars +
          '</div></section>' +
        '<section class="persona-sec"><h4>Claw 名字</h4>' +
          '<div class="persona-input"><input id="personaName" type="text" maxlength="12" value="miaoda" aria-label="Claw 名字">' +
            '<span class="persona-input__count" id="personaNameCount">6/12</span></div></section>' +
        '<section class="persona-sec"><h4>配置人设</h4>' +
          '<textarea class="persona-textarea" id="personaPrompt" rows="8" aria-label="配置人设">' + esc(PERSONA_PROMPTS.assistant) + '</textarea></section>' +
        '<div class="persona-chips">' + chips + '</div>' +
      '</div>' +
      '<footer class="persona-drawer__foot">' +
        '<button class="btn btn--ghost" type="button" data-persona-close>取消</button>' +
        '<button class="btn btn--primary" type="button" id="personaSave">保存</button>' +
      '</footer>' +
    '</div>';
  }
  function syncPersonaHero() {
    var input = document.getElementById('personaName');
    var hero = document.getElementById('personaHeroName');
    var avatar = document.getElementById('personaHeroAvatar');
    if (hero && input) hero.textContent = (input.value.trim() || 'Claw') + ' 米奥达';
    if (avatar) avatar.src = avatarUrl(personaState.avatar);
  }
  function openPersona() {
    var old = document.getElementById('personaDrawer');
    if (old) old.remove();
    document.body.insertAdjacentHTML('beforeend', personaDrawerHtml());
    var drawer = document.getElementById('personaDrawer');
    requestAnimationFrame(function () { if (drawer) drawer.classList.add('is-open'); });
  }
  function closePersona() {
    var drawer = document.getElementById('personaDrawer');
    if (!drawer) return;
    drawer.classList.remove('is-open');
    setTimeout(function () {
      var d = document.getElementById('personaDrawer');
      if (d && !d.classList.contains('is-open')) d.remove();
    }, 240);
  }
  window.leBuddyPersona = openPersona;

  /* 弹窗内交互（挂在 document，仅处理本模块弹窗） */
  document.addEventListener('click', function (e) {
    var dockFile = e.target.closest('#tvAside [data-tv-file]');
    if (dockFile) { openFile(dockFile.getAttribute('data-tv-file')); return; }
    if (e.target.closest('#tvAside [data-tv-aside-close]')) {
      if (asideMode === 'file' && window.FilePreviewTabs) window.FilePreviewTabs.closeAll();
      else closeAside();
      return;
    }
    var dockMore = e.target.closest('#tvAside [data-tv-file-more]');
    if (dockMore && asideMode === 'file') { openFileMenu(dockMore); return; }
    var dockAction = e.target.closest('#tvAside [data-tv]');
    if (dockAction && asideMode === 'file') {
      handleAction(dockAction.getAttribute('data-tv'), dockAction);
      return;
    }
    if (active && active.task && active.task.todoId && e.target.closest('#tvAside [data-linked-edit]')) {
      linkedTodoEditing = true;
      renderAside();
      return;
    }
    if (e.target.closest('#tvAside [data-linked-cancel]')) {
      linkedTodoEditing = false;
      renderAside();
      return;
    }
    if (active && active.task && active.task.todoId && e.target.closest('#tvAside [data-linked-save]')) {
      var changedTodo = window.leBuddyResolveLinkedTodo && window.leBuddyResolveLinkedTodo(active.project, active.task.todoId);
      var changedAside = document.getElementById('tvAside');
      if (!changedTodo || !changedAside) return;
      var edits = Array.prototype.slice.call(changedAside.querySelectorAll('[data-linked-field]'));
      var titleEdit = changedAside.querySelector('[data-linked-field="title"]');
      if (titleEdit && !titleEdit.value.trim()) { titleEdit.focus(); toast('请填写待办标题'); return; }
      var labels = { title: '标题', desc: '任务目标', description: '任务目标', acceptance: '完成标准', acceptanceCriteria: '完成标准', assignee: '负责人', priority: '优先级', due: '截止日期' };
      var people = (active.project.members || []).concat(active.project.agents || []);
      function shown(field, value) {
        if (field === 'assignee') { var person = people.filter(function (item) { return item.id === value; })[0]; return person ? person.name : '未指定'; }
        if (field === 'due') return value || '未设置';
        return value || '空';
      }
      var changes = [];
      edits.forEach(function (control) {
        var field = control.getAttribute('data-linked-field');
        var before = String(changedTodo[field] || '');
        var after = field === 'title' ? control.value.trim() : control.value;
        if (before === after) return;
        changes.push({ key: labels[field] || field, from: shown(field, before), to: shown(field, after) });
        changedTodo[field] = after;
      });
      var option = changedAside.querySelector('[data-linked-title-option]');
      if (option && option.value !== (active.project.selectedTitleOption || 'short')) {
        changes.push({ key: '最终主标题', from: active.project.selectedTitleOption === 'long' ? '长版' : '短版', to: option.value === 'long' ? '长版' : '短版' });
        active.project.selectedTitleOption = option.value;
      }
      if (changes.length) {
        var current = people.filter(function (item) { return item.id === active.project.currentUserId; })[0];
        var now = new Date();
        if (!changedTodo.history) changedTodo.history = [];
        changedTodo.history.unshift({ id: 'linked-' + now.getTime(), time: now.toLocaleString('zh-CN', { hour12: false }), author: current ? current.name : '我', kind: 'update', changes: changes });
        active.title = changedTodo.title;
        active.task.title = changedTodo.title;
        active.task.name = changedTodo.title;
        var linkedTopTitle = document.getElementById('topbarTitle');
        if (linkedTopTitle) linkedTopTitle.textContent = changedTodo.title;
        if (window.leBuddyRefreshProjectNav) window.leBuddyRefreshProjectNav();
        if (window.leBuddyRefreshWorkbench) window.leBuddyRefreshWorkbench();
        toast('待办信息已保存');
      }
      linkedTodoEditing = false;
      renderAside();
      return;
    }
    var linkedAsideClose = e.target.closest('#tvAside [data-tv-aside-close]');
    if (linkedAsideClose && active && active.task && active.task.todoId) { closeAside(); return; }
    if (e.target.closest('#tvAside [data-linked-open-map]') && active && window.leBuddyOpenLinkedMap) {
      window.leBuddyOpenLinkedMap(active.project, active.task.todoId); return;
    }
    /* 会议确认卡片：预约 / 立即开始 / 取消 / 升级 / 合并 / 复制链接 */
    var meetConfirm = e.target.closest('[data-tv-meeting-confirm]');
    var demoMeet = e.target.closest('[data-tv-demo-asset], [data-tv-demo-todo], [data-tv-demo-map]');
    if (demoMeet) { demoMeetingAction(demoMeet); return; }
    if (meetConfirm) { confirmMeeting(meetConfirm.closest('[data-tv-meeting-token]').getAttribute('data-tv-meeting-token'), meetConfirm.getAttribute('data-tv-meeting-confirm')); return; }
    var meetPeople = e.target.closest('[data-tv-meeting-people]');
    if (meetPeople) {
      var pr = meetPeople.closest('[data-tv-meeting-token]');
      if (pr) openPeoplePicker(pr.getAttribute('data-tv-meeting-token'));
      return;
    }
    var meetCancel = e.target.closest('[data-tv-meeting-cancel]');
    if (meetCancel) { cancelMeeting(meetCancel.closest('[data-tv-meeting-token]').getAttribute('data-tv-meeting-token')); return; }
    if (e.target.closest('[data-tv-meeting-link]')) { toast('演示环境：复制会议链接（未接入后端）'); return; }
    var meetUp = e.target.closest('[data-tv-meeting-upgrade]');
    var meetMerge = e.target.closest('[data-tv-meeting-merge]');
    if (meetUp || meetMerge) {
      var root = (meetUp || meetMerge).closest('[data-tv-meeting-token]');
      var entry = root ? meetingStore[root.getAttribute('data-tv-meeting-token')] : null;
      if (entry && entry.task) {
        if (meetUp && window.leBuddyUpgradeStandaloneTask) window.leBuddyUpgradeStandaloneTask(entry.task);
        if (meetMerge && window.leBuddyMergeStandaloneTask) window.leBuddyMergeStandaloneTask(entry.task);
      }
      return;
    }
    /* 人物设定右侧栏：关闭 / 选择形象 / 切换人设模板 / 保存 */
    if (e.target.closest('[data-persona-close]')) { closePersona(); return; }
    var av = e.target.closest('[data-persona-avatar]');
    if (av) {
      personaState.avatar = av.getAttribute('data-persona-avatar');
      var drawer = document.getElementById('personaDrawer');
      if (drawer) {
        var list = drawer.querySelectorAll('[data-persona-avatar]');
        for (var i = 0; i < list.length; i++) list[i].classList.toggle('is-selected', list[i] === av);
      }
      syncPersonaHero();
      return;
    }
    var chip = e.target.closest('[data-persona-template]');
    if (chip) {
      personaState.template = chip.getAttribute('data-persona-template');
      var d2 = document.getElementById('personaDrawer');
      if (d2) {
        var chips = d2.querySelectorAll('[data-persona-template]');
        for (var j = 0; j < chips.length; j++) chips[j].classList.toggle('is-active', chips[j] === chip);
      }
      var ta = document.getElementById('personaPrompt');
      if (ta) ta.value = PERSONA_PROMPTS[personaState.template] || '';
      return;
    }
    if (e.target.closest('#personaSave')) { closePersona(); toast('已保存乐搭人物设定 · 本地演示'); return; }
    /* 通用弹窗 */
    if (e.target.closest('[data-tv-modal-close]')) { closeModal(); return; }
    var mask = e.target.closest('.tv-mask');
    if (mask && !e.target.closest('.tv-dialog, .pd-dialog')) { closeModal(); return; }
    if (e.target.closest('#tvCollabConfirm')) { confirmCollaborators(); return; }
    if (e.target.closest('#tvPeopleConfirm')) { confirmPeoplePicker(); return; }
    if (e.target.closest('#tvTransferConfirm')) { submitTransfer(); return; }
    if (e.target.closest('#tvRenameConfirm')) { submitRename(); return; }
  });
  document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'tvCollabSearch') { refreshCollaborators(); return; }
    var name = e.target.closest('#personaName');
    if (!name) return;
    var cnt = document.getElementById('personaNameCount');
    if (cnt) cnt.textContent = name.value.length + '/12';
    syncPersonaHero();
  });
  document.addEventListener('change', function (e) {
    if (e.target.matches('#tvAside [data-linked-field], #tvAside [data-linked-title-option]')) return;
    var pc = e.target.closest('[data-tv-people]');
    if (pc) {
      var pname = pc.getAttribute('data-tv-people');
      if (pc.checked) peoplePickSel[pname] = true; else delete peoplePickSel[pname];
      var pn = Object.keys(peoplePickSel).length;
      var pcnt = document.getElementById('tvPeopleCount');
      var pbtn = document.getElementById('tvPeopleConfirm');
      if (pcnt) pcnt.textContent = meetingSelectionLabel(meetingPeoplePool(meetingStore[peoplePickToken]), peoplePickSel);
      if (pbtn) pbtn.disabled = pn === 0;
      return;
    }
    var cb = e.target.closest('[data-tv-collab]');
    if (!cb) return;
    var id = cb.getAttribute('data-tv-collab');
    if (cb.checked) collabSel[id] = true; else delete collabSel[id];
    var n = Object.keys(collabSel).length;
    var cnt = document.getElementById('tvCollabCount');
    var btn = document.getElementById('tvCollabConfirm');
    if (cnt) cnt.textContent = '已选 ' + n + ' 人';
    if (btn) btn.disabled = n === 0;
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && document.getElementById('tvRenameInput')) { e.preventDefault(); submitRename(); return; }
    if (e.key !== 'Escape') return;
    if (window.FileVersions) window.FileVersions.closeMenu();
    if (document.getElementById('personaDrawer')) { closePersona(); return; }
    closeModal();
  });

  /* ---------- E. 对外接口 ---------- */
  function contextOf(project, task) {
    project = project || { name: '独立任务' };
    task = task || {};
    if(task.automaticTask&&task.projectId&&window.leBuddyProjects){var owner=window.leBuddyProjects().find(function(p){return p.id===task.projectId;});if(owner)project=owner;}
    var title = task.title || task.name || '未命名任务';
    var status = statusOf(task, project);
    var time = task.time || '今天 10:24';
    var key = keyOf(project, task);
    var todo = task.todoId && window.leBuddyResolveLinkedTodo && window.leBuddyResolveLinkedTodo(project, task.todoId);
    var agent = todo && window.ProjectExecution && window.ProjectExecution.handles(project, todo) ? '项目 Agent' : task.agent || pickAgent(project);
    if (todo && todo.conversationThread) threads[key] = todo.conversationThread;
    if (todo && task.pendingStart && !todo.conversationThread) threads[key] = buildThread(project, task, title, status);
    if(task.automationRun&&task.automationRun.conversationThread)threads[key]=task.automationRun.conversationThread;
    if(task.automaticTask&&task.automaticTask.conversationThread)threads[key]=task.automaticTask.conversationThread;
    if (!threads[key]) threads[key] = task.automaticTask&&task.automaticTask.completed ? {outputs:[],messages:[{role:'ai',blocks:[{p:'这里是自动任务的当前配置。你可以直接修改卡片，或在下方描述需要调整的内容。'}],time:'刚刚'}]} : task.automaticTask ? { outputs: [], messages: [
      { role: 'user', text: task.prompt || title, time: '发起于 刚刚' },
      { role: 'ai', steps: [
        { text: '识别自动任务意图和任务内容', state: 'done' },
        { text: '检查触发条件和所需数据源', state: 'running' },
        { text: '创建自动任务并同步到任务列表', state: 'pending' }
      ], blocks: [{ p: '我正在检查触发条件、执行内容和所需的数据配置。' }], open: true, time: '正在检查' }
    ] } : task.changeRequestId ? { messages: [], outputs: [] } : buildThread(project, task, title, status);
    if (todo) todo.conversationThread = threads[key];
    if(task.automaticTask)task.automaticTask.conversationThread=threads[key];
    fileContexts[key] = { project: project, task: task };
    return {
      project: project, task: task, title: title, status: status,
      agent: agent, time: time, thread: threads[key], key: key
    };
  }

  window.TaskView = {
    replyActionsHtml: replyActionsHtml,
    queryContext: function () { return active; },
    refreshQueryContext: function (ctx) {
      if(ctx.task.automaticTask&&window.ScheduledTasks)window.ScheduledTasks.saveCreationConversation(ctx);
      if(ctx.task.automationRun&&window.ScheduledTasks)window.ScheduledTasks.saveExecutionConversation(ctx);
      if (active && active.key === ctx.key) { active.status = statusOf(ctx.task, ctx.project); render(); if (active.task.todoId) openAside('todo'); }
      if (window.leBuddySyncTodoPrompt) window.leBuddySyncTodoPrompt(ctx);
    },
    submitQuery: function (text) {
      if(active&&active.task&&active.task.automaticTask&&window.ScheduledTasks&&window.ScheduledTasks.handleConversationFollowup)return window.ScheduledTasks.handleConversationFollowup(active,text);
      if(active&&active.task.todoId&&!active.task.changeRequestId&&window.ProjectExecution&&window.ProjectExecution.handles(active.project,window.leBuddyResolveLinkedTodo(active.project,active.task.todoId))){
        var todo=window.leBuddyResolveLinkedTodo(active.project,active.task.todoId);
        var reminded=window.ProjectExecution.remind(active,text);if(reminded!==null)return reminded;
        if(window.ExecutionCollaboration){var handled=window.ExecutionCollaboration.handle(active,text);if(handled!==null)return handled;}
        if(window.StructuredReview){var dataHandled=window.StructuredReview.handle(active,text);if(dataHandled!==null)return dataHandled;}
        if(!window.ProjectExecution.resolveCompletion(active.project,todo,text,active)){window.__executionPreserveReply(active);return window.LeBuddyQueryQueue?window.LeBuddyQueryQueue.submit(text):false;}
        if(!window.ProjectExecution.ready(active.project,todo)||['checking','executing','handoff','delivered','review'].indexOf(todo.delivery.state)>=0)return false;
        if(window.StructuredReview&&!window.StructuredReview.guard(active.project,todo))return false;
        window.__executionPreserveReply(active);
        var msg={role:'user',text:text,time:'刚刚'};
        if(window.SidebarOrder)window.SidebarOrder.touch(active);
        active.thread.messages.push(msg);
        var threadEl=view.querySelector('.tv__thread');
        if(threadEl){
          threadEl.insertAdjacentHTML('beforeend',msgHtml(msg,active.thread.messages.length-1));
        }
        if(!window.ProjectExecution.submit(active.project,todo,text))return false;
        if(threadEl)window.ProjectExecution.mount(threadEl,active);
        scrollBottom();
        return true;
      }
      return window.LeBuddyQueryQueue ? window.LeBuddyQueryQueue.submit(text) : false;
    },
    open: function (project, task) {
      linkedTodoEditing = false;
      if(task&&task.todoId&&window.ProjectExecution&&window.ProjectExecution.handles(project,window.leBuddyResolveLinkedTodo(project,task.todoId)))window.ProjectExecution.init(project);
      active = contextOf(project, task);
      if (!(task && task.changeRequestId) && !(task && task.automaticTask) && !(task && task.automationRun) && window.LeBuddyClarification) window.LeBuddyClarification.init(active);
      render();
      if(task&&task.automaticTask&&window.ScheduledTasks&&window.ScheduledTasks.startConversation)window.ScheduledTasks.startConversation(active);
      if (task && task.todoId) openAside('todo');
      if (!(task && task.changeRequestId) && !(task && task.automaticTask) && !(task && task.automationRun) && window.LeBuddyQueryQueue) window.LeBuddyQueryQueue.open(active);
      if (window.leBuddySyncTodoPrompt) window.leBuddySyncTodoPrompt(active);
      var m = mainEl();
      if (m) m.scrollTop = 0;
      if(task&&task.automationRun&&window.ScheduledTasks){if(task.automationRun.waiting&&window.ScheduledTasks.openWaitingInfo)window.ScheduledTasks.openWaitingInfo(task.automationRun.taskId);else if(window.ScheduledTasks.openExecutionInfo)window.ScheduledTasks.openExecutionInfo(task.automationRun.recordId);}
      if(task&&task.automaticTask&&task.automaticTask.editMode){var editorCard=view.querySelector('[data-auto-editor]');if(editorCard)editorCard.scrollIntoView({block:'start'});}
      if(window.leBuddySyncFixedHeader)window.leBuddySyncFixedHeader();
    },
    appendExecutionReply: function(blocks,steps){
      if(!active||!view)return null;
      var msg={role:'ai',blocks:blocks,steps:steps,time:'刚刚'};
      active.thread.messages.push(msg);
      var threadEl=view.querySelector('.tv__thread');
      if(threadEl)threadEl.insertAdjacentHTML('beforeend',msgHtml(msg,active.thread.messages.length-1));
      if(window.ReplyStream)window.ReplyStream.mount(view,replyStreamKey(active));
      scrollBottom();return msg;
    },
    syncExecutionReply: function(ctx,msg){
      if(!active||active.key!==ctx.key||!view)return;
      var i=active.thread.messages.indexOf(msg),node=view.querySelector('[data-od-id="tv-msg-'+i+'"]');
      if(node)node.outerHTML=msgHtml(msg,i);
      if(window.ReplyStream)window.ReplyStream.mount(view,replyStreamKey(active));
    },
    appendUser: function (text) {
      if (!active || !view) return;
      if(window.SidebarOrder)window.SidebarOrder.touch(active);
      if(window.__executionPreserveReply)window.__executionPreserveReply(active);
      if(window.LeBuddyClarification && window.LeBuddyClarification.pending(active.task)){window.LeBuddyQueryQueue.submit(text);return;}
      if (active.task.scenario && window.LeBuddyScenario) {
        window.LeBuddyScenario.followUp(active.task, text);
        render();
        return;
      }
      if (isMeetingPrompt(text)) { appendMeetingMessage(active, text, '', null, false); return; }
      var msg = { role: 'user', text: text, time: '刚刚' };
      active.thread.messages.push(msg);
      var threadEl = view.querySelector('.tv__thread');
      if (threadEl) threadEl.insertAdjacentHTML('beforeend', msgHtml(msg, active.thread.messages.length - 1));
      scrollBottom();
    },
    close: function () { if(active&&active.task.automaticTask&&window.ScheduledTasks)window.ScheduledTasks.saveCreationConversation(active); if(active&&active.task.automationRun&&window.ScheduledTasks)window.ScheduledTasks.saveExecutionConversation(active); if(window.ReplyStream)window.ReplyStream.stop(view); active = null; closeAside(true); closeModal(); if (window.leBuddySyncTodoPrompt) window.leBuddySyncTodoPrompt(null); if (view) view.innerHTML = ''; },
    refresh: function () {
      if (!active) return;
      if(active.task.automaticTask||active.task.automationRun){active.status=statusOf(active.task,active.project);active.title=active.task.title||active.task.name;active.time=active.task.time||active.time;}
      render();
      if (active.task.todoId) openAside('todo');
      if (window.leBuddySyncTodoPrompt) window.leBuddySyncTodoPrompt(active);
    },
    syncChangeReplies: function (project) {
      if(!active||active.project!==project||!active.task.changeRequestId||!window.ProjectChange)return;
      active.status=statusOf(active.task,active.project);
      window.ProjectChange.syncThread(view.querySelector('.tv__thread'),project,true);
      if(active.task.todoId&&asideMode==='todo')renderAside();
      if(window.ReplyStream)window.ReplyStream.mount(view,replyStreamKey(active));
      if(window.leBuddySyncTodoPrompt)window.leBuddySyncTodoPrompt(active);
    },
    isOpen: function () { return !!active; },
    isScenarioOpen: function () { return !!(active && active.task && active.task.scenario); },
    currentKey: function () { return active ? active.key : null; },
    reassignProject: function (ctx,project) {
      if(!ctx||!ctx.task||!project||!project.id)return false;
      var task=ctx.task,oldKey=ctx.key||keyOf(ctx.project,task),nextKey=keyOf(project,task),thread=ctx.thread||threads[oldKey];
      if(!thread)return false;
      threads[nextKey]=thread;fileContexts[nextKey]={project:project,task:task};
      if(task.automaticTask)task.automaticTask.conversationThread=thread;
      if(oldKey!==nextKey){delete threads[oldKey];delete fileContexts[oldKey];}
      function update(context){if(!context||context.task!==task)return;context.project=project;context.key=nextKey;context.thread=thread;context.status=statusOf(task,project);}
      update(ctx);update(active);update(previewCtx);
      (task.clarifications||[]).forEach(function(record){update(record.ctx);});
      return true;
    },
    relinkActive: function (project, task, todo) {
      if (!active || active.task !== task) return;
      var nextKey = project.id + '::todo:' + todo.id;
      threads[nextKey] = active.thread;
      todo.conversationThread = active.thread;
      fileContexts[nextKey] = { project: project, task: task };
      delete threads[active.key]; delete fileContexts[active.key];
      active.key = nextKey;
    },
    refreshLinkedTodo: function () { if (active && active.task.todoId && asideMode === 'todo') renderAside(); },
    toggleOutputs: toggleOutputs,
    getWorkspaceFiles: function () {
      var files = [];
      Object.keys(threads).forEach(function (key) {
        var ctx = fileContexts[key];
        if (!ctx) return;
        if (ctx.task.filePreviewOnly) return;
        (threads[key].outputs || []).forEach(function (file) {
          files.push({ file: file, project:ctx.project, ownerId:ctx.task.creatorId || ctx.project.currentUserId, scope: ctx.project.id || 'standalone', open: function () {
            if (window.leBuddyOpenTask) window.leBuddyOpenTask(ctx.project.id ? ctx.project : null, ctx.task);
            openFile(file.id);
          } });
        });
      });
      return files;
    },
    setScenarioOutputs: setScenarioOutputs,
    openOutput: openFile,
    openExecutionAsset: function(asset){if(!active)return;openFile(asset.id);},
    openCollaborators: openCollaborators,
    openTransfer: openTransfer,

    /* 会议任务：检测关键词 / 生成草稿 / 归档到项目 */
    isMeetingPrompt: isMeetingPrompt,
    newMeeting: newMeeting,
    archiveMeeting: function (task, project) {
      if (!task || !task.meeting || !project) return false;
      if (!task.meeting.summary) task.meeting.summary = buildMeetingSummary(task.meeting.title, project);
      return archiveMeeting(task.meeting, project);
    },

    /* 新任务对话预览：渲染到对话框上方的浮层容器中（与任务页共用同一套对话种子） */
    preview: function (container, project, task) {
      if (!container) return;
      previewCtx = contextOf(project, task);
      renderPreviewInto(container);
      if (!container.getAttribute('data-pv-bound')) {
        container.setAttribute('data-pv-bound', '1');
        container.addEventListener('click', function (e) {
          var head = e.target.closest('.tv-process__head');
          if (!head) return;
          var proc = head.closest('.tv-process');
          if (proc) head.setAttribute('aria-expanded', String(proc.classList.toggle('is-open')));
        });
      }
    },
    appendPreview: function (text) {
      var container = document.getElementById('taskPreviewBody');
      if (!previewCtx || !container) return;
      if (isMeetingPrompt(text)) { appendMeetingMessage(previewCtx, text, 'pv-', container, true); return; }
      var msg = { role: 'user', text: text, time: '刚刚' };
      previewCtx.thread.messages.push(msg);
      var threadEl = container.querySelector('.tv__thread');
      if (threadEl) {
        var prev = active;
        active = previewCtx;
        threadEl.insertAdjacentHTML('beforeend', msgHtml(msg, previewCtx.thread.messages.length - 1, 'pv-'));
        active = prev;
        container.scrollTop = container.scrollHeight;
      }
    },
    previewKey: function () { return previewCtx ? previewCtx.key : null; },
    closeFilePanel: function () { closeAside(true); },
    closePreview: function () { if(window.ReplyStream)window.ReplyStream.stop(document.getElementById('taskPreviewBody')); previewCtx = null; }
  };
})();
