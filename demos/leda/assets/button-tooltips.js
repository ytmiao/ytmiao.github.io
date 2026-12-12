(function () {
  'use strict';

  var selector = 'button, [role="button"], a[aria-label], .token-usage';
  var iconLike = '.icon-btn, .tool-btn--icon, .send-btn, .avatar, .red-book-btn, .notify-btn, .project__toggle, .project__more, .task__more, .token-usage';
  var tooltip = document.createElement('div');
  var activeTarget = null;
  var showTimer = 0;
  var hideTimer = 0;
  var previousDescribedBy = '';

  tooltip.id = 'odButtonTooltip';
  tooltip.className = 'od-button-tooltip';
  tooltip.setAttribute('role', 'tooltip');
  tooltip.hidden = true;
  document.body.appendChild(tooltip);

  function captureTitle(element) {
    if (!element || element.nodeType !== 1) return;
    if (element.matches && element.matches(selector) && element.hasAttribute('title')) {
      element.dataset.odTooltip = element.getAttribute('title');
      element.removeAttribute('title');
    }
    if (element.querySelectorAll) {
      element.querySelectorAll('button[title], [role="button"][title], a[aria-label][title], .token-usage[title]').forEach(function (item) {
        item.dataset.odTooltip = item.getAttribute('title');
        item.removeAttribute('title');
      });
    }
  }

  function labelFor(element) {
    if (!element) return '';
    var explicit = (element.dataset.odTooltip || element.dataset.tooltip || '').trim();
    if (explicit) return explicit;

    var aria = (element.getAttribute('aria-label') || '').trim();
    if (!aria) return '';

    var text = (element.textContent || '').replace(/\s+/g, ' ').trim();
    if (element.matches(iconLike) || text.length <= 2 || !text) return aria;
    return '';
  }

  function positionTooltip(target) {
    var targetRect = target.getBoundingClientRect();
    var tipRect = tooltip.getBoundingClientRect();
    var gap = 8;
    var placement = 'top';
    var top = targetRect.top - tipRect.height - gap;

    if (top < 8) {
      placement = 'bottom';
      top = targetRect.bottom + gap;
    }

    var left = targetRect.left + (targetRect.width - tipRect.width) / 2;
    left = Math.max(8, Math.min(left, window.innerWidth - tipRect.width - 8));

    tooltip.dataset.placement = placement;
    tooltip.style.left = Math.round(left) + 'px';
    tooltip.style.top = Math.round(top) + 'px';
  }

  function show(target) {
    var label = labelFor(target);
    if (!label || target.disabled || target.getAttribute('aria-disabled') === 'true') return;

    window.clearTimeout(hideTimer);
    if (activeTarget && activeTarget !== target) hide(true);
    activeTarget = target;
    tooltip.textContent = label;
    tooltip.hidden = false;
    previousDescribedBy = target.getAttribute('aria-describedby') || '';
    target.setAttribute('aria-describedby', tooltip.id);

    requestAnimationFrame(function () {
      if (activeTarget !== target) return;
      positionTooltip(target);
      tooltip.classList.add('is-visible');
    });
  }

  function hide(immediate) {
    window.clearTimeout(showTimer);
    window.clearTimeout(hideTimer);
    if (!activeTarget) return;

    var target = activeTarget;
    activeTarget = null;
    tooltip.classList.remove('is-visible');
    if (previousDescribedBy) target.setAttribute('aria-describedby', previousDescribedBy);
    else target.removeAttribute('aria-describedby');
    previousDescribedBy = '';

    if (immediate) tooltip.hidden = true;
    else hideTimer = window.setTimeout(function () { tooltip.hidden = true; }, 140);
  }

  function targetFrom(event) {
    return event.target && event.target.closest ? event.target.closest(selector) : null;
  }

  document.addEventListener('pointerover', function (event) {
    if (event.pointerType === 'touch') return;
    var target = targetFrom(event);
    if (!target || (event.relatedTarget && target.contains(event.relatedTarget))) return;
    window.clearTimeout(showTimer);
    showTimer = window.setTimeout(function () { show(target); }, 280);
  });

  document.addEventListener('pointerout', function (event) {
    var target = targetFrom(event);
    if (!target || (event.relatedTarget && target.contains(event.relatedTarget))) return;
    hide(false);
  });

  document.addEventListener('focusin', function (event) {
    var target = targetFrom(event);
    if (target) show(target);
  });

  document.addEventListener('focusout', function (event) {
    var target = targetFrom(event);
    if (target) hide(false);
  });

  window.addEventListener('scroll', function () { hide(true); }, true);
  window.addEventListener('resize', function () { hide(true); });

  captureTitle(document.body);
  new MutationObserver(function (records) {
    records.forEach(function (record) {
      record.addedNodes.forEach(captureTitle);
    });
  }).observe(document.body, { childList: true, subtree: true });
})();
