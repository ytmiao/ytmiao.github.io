/* Current-version todo/conversation confirmations. The project and task stores remain the source of truth. */
(function () {
  'use strict';
  var composer = document.getElementById('composer');
  if (!composer) return;
  var style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = './assets/todo-conversation.css?v=next-todo-2';
  document.head.appendChild(style);
  var dock = document.createElement('section');
  var dismissed = Object.create(null);
  var pending = null;
  dock.className = 'linked-action-dock query-queue';
  dock.setAttribute('aria-label', '待办协作确认');
  dock.hidden = true;
  composer.before(dock);

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }
  function allTodos(project) {
    return window.leBuddyAllProjectTodos ? window.leBuddyAllProjectTodos(project) : [];
  }
  function signature(value) {
    return String(value || '').replace(/[\s，。！？、：:·（）()\-]/g, '');
  }
  function overlap(text, title) {
    var normalized = signature(title);
    if (normalized.length < 4) return 0;
    if (text.indexOf(normalized) >= 0) return 10 + normalized.length;
    var longest = 0;
    for (var length = 4; length <= normalized.length; length++) {
      for (var i = 0; i + length <= normalized.length; i++) {
        if (text.indexOf(normalized.slice(i, i + length)) >= 0) longest = length;
      }
    }
    return longest;
  }
  function matchTodo(ctx) {
    if (!ctx || !ctx.task || ctx.task.todoId) return null;
    var text = signature([ctx.title, ctx.task.prompt].concat((ctx.thread.messages || []).filter(function (message) {
      return message.role === 'user';
    }).map(function (message) { return message.text; })).join(' '));
    var matches = [];
    (ctx.project && ctx.project.id ? [ctx.project] : window.leBuddyProjects ? window.leBuddyProjects() : []).forEach(function (project) {
      allTodos(project).forEach(function (todo) {
        if (!todo || todo.done || todo.status === 'done' || todo.status === 'cancelled') return;
        var score = overlap(text, todo.title);
        if (score >= 4) matches.push({ project: project, todo: todo, score: score });
      });
    });
    matches.sort(function (a, b) { return b.score - a.score; });
    if (!matches.length || matches[1] && matches[1].score === matches[0].score) return null;
    return matches[0];
  }
  function renderPrompt(title, detail, dismissLabel, confirmLabel) {
    dock.innerHTML = '<div class="query-queue__list"><div class="query-queue__item linked-action-dock__item">' +
      '<span class="linked-action-dock__mark" aria-hidden="true">!</span>' +
      '<div class="query-queue__body"><strong>' + esc(title) + '</strong><p>' + esc(detail) + '</p></div>' +
      '<div class="query-queue__actions"><button type="button" data-linked-dismiss>' + esc(dismissLabel) + '</button>' +
      '<button type="button" class="linked-action-dock__confirm" data-linked-confirm>' + esc(confirmLabel) + '</button></div></div></div>';
    dock.hidden = false;
  }
  function show(type, ctx, match) {
    pending = { type: type, ctx: ctx, match: match || null };
    var isComplete = type === 'complete';
    renderPrompt(
      isComplete ? '待办已有处理结果' : '这项对话可能关联待办',
      isComplete
        ? '是否将「' + match.todo.title + '」标记为已完成，并将结论交给协作地图的下一步？'
        : '是否关联到「' + match.project.name + ' / ' + match.todo.title + '」？关联后会显示待办信息。',
      '暂不处理',
      isComplete ? '确认完成' : '关联待办'
    );
  }
  function hide() { pending = null; dock.hidden = true; dock.innerHTML = ''; }
  function summary(ctx) {
    var ai = (ctx.thread.messages || []).filter(function (message) { return message.role === 'ai'; }).slice(-1)[0];
    var blocks = ai && ai.blocks || [];
    var text = blocks.map(function (block) { return block.p || block.h || block.h4 || (block.ul || []).join('；') || ''; }).filter(Boolean).join('；');
    return text.replace(/<[^>]+>/g, '').slice(0, 240) || ctx.task.prompt || ctx.title;
  }
  function dismissKey(ctx, type, todo) {
    var turn = ctx.task.scenario ? (ctx.task.scenario.updates || []).length + ':' + ctx.task.scenario.stage : (ctx.thread.messages || []).length;
    return ctx.key + ':' + type + ':' + todo.id + ':' + turn;
  }
  function sync(ctx) {
    if(ctx&&ctx.project&&ctx.project.execution){hide();return;}
    if (ctx && ctx.task && ctx.task.changeRequestId) { hide(); return; }
    if (pending && pending.type === 'next') return;
    var view = document.getElementById('taskView');
    if (!ctx || !view || view.hidden || !ctx.task) { hide(); return; }
    var match = null;
    var type = '';
    if (ctx.task.todoId && !ctx.task.pendingStart && (ctx.task.status === 'done' || ctx.task.scenario && ctx.task.scenario.stage === 'done')) {
      var todo = window.leBuddyResolveLinkedTodo && window.leBuddyResolveLinkedTodo(ctx.project, ctx.task.todoId);
      if (todo && !todo.done && todo.status !== 'done' && (ctx.thread.messages || []).some(function (message) { return message.role === 'user'; })) {
        type = 'complete'; match = { project: ctx.project, todo: todo };
      }
    } else if (!ctx.task.todoId) {
      match = matchTodo(ctx);
      if (match) type = 'link';
    }
    if (!type || dismissed[dismissKey(ctx, type, match.todo)]) { hide(); return; }
    if (pending && pending.type === type && pending.ctx.key === ctx.key && pending.match.todo.id === match.todo.id) return;
    show(type, ctx, match);
  }
  dock.addEventListener('click', function (event) {
    if (!pending) return;
    var action = pending;
    if (event.target.closest('[data-linked-dismiss]')) {
      if (action.type !== 'next') dismissed[dismissKey(action.ctx, action.type, action.match.todo)] = true;
      hide(); return;
    }
    if (!event.target.closest('[data-linked-confirm]')) return;
    hide();
    if (action.type === 'next') {
      if (window.leBuddyOpenLinkedTodo) window.leBuddyOpenLinkedTodo(action.project, action.next);
    } else if (action.type === 'link') {
      if (window.TaskView && window.TaskView.relinkActive) window.TaskView.relinkActive(action.match.project, action.ctx.task, action.match.todo);
      if (window.leBuddyLinkStandaloneToTodo) window.leBuddyLinkStandaloneToTodo(action.ctx.task, action.match.project, action.match.todo);
    } else if (window.leBuddyCompleteLinkedTodo) {
      window.leBuddyCompleteLinkedTodo(action.match.project, action.match.todo, action.ctx.task, summary(action.ctx), action.ctx.thread.outputs || []);
      if (window.TaskView && window.TaskView.refreshLinkedTodo) window.TaskView.refreshLinkedTodo();
      if (window.leBuddyPromptNextTodo) window.leBuddyPromptNextTodo(action.match.project, action.match.todo);
    }
  });
  function nextTodo(project, completed) {
    var todos = allTodos(project);
    var position = todos.indexOf(completed);
    var ordered = todos.slice(position + 1).concat(todos.slice(0, position));
    var handoff = ordered.filter(function (item) { return item.id === completed.handoffTo; })[0];
    if (handoff) ordered = [handoff].concat(ordered.filter(function (item) { return item !== handoff; }));
    return ordered.filter(function (item) {
      if (!item || item.done || item.status === 'done' || item.status === 'cancelled') return false;
      if (item.assignee !== project.currentUserId && item.ownerId !== project.currentUserId && item.nextActorId !== project.currentUserId) return false;
      if (item.blockedBy && !todos.some(function (upstream) { return upstream.id === item.blockedBy && (upstream.done || upstream.status === 'done'); })) return false;
      return (item.dependsOn || []).every(function (nodeId) {
        return todos.some(function (upstream) { return upstream.nodeId === nodeId && (upstream.done || upstream.status === 'done'); });
      });
    })[0] || null;
  }
  window.leBuddyPromptNextTodo = function (project, completed) {
    var next = project && completed && nextTodo(project, completed);
    if (!next) return;
    pending = { type: 'next', project: project, next: next };
    renderPrompt('继续处理下一个待办？', '下一项：' + next.title, '稍后处理', '继续处理');
  };
  window.leBuddySyncTodoPrompt = sync;
})();
