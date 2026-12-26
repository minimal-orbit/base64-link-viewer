(() => {
  const blocked = '[hidden],[aria-hidden="true"],head,a,button,input,textarea,select,option,script,style,noscript,template,[contenteditable],[role="textbox"],[role="button"],[role="link"],[role="searchbox"],svg,math';
  const replacements = new Map();
  const originals = new WeakMap();
  const observers = new Map();
  const pending = new Set();
  const priority = new Set();
  let cursor = null;
  let urgent = null;
  let prioritized = new WeakSet();
  let probe = true;
  let writing = false;
  let slice = 0;
  const visibleHits = new Map();
  const removed = new Set();
  const hits = new Map();

  const generated = new WeakMap();
  const topOrigin = location.ancestorOrigins?.[location.ancestorOrigins.length - 1];
  const site = siteKey(topOrigin) || siteKey(location.href);
  let active = false;
  let ready = false;
  let enabled = true;
  let siteDisabled = false;
  let display = 'full';
  let job = null;
  let lookup = createLinkCache();

  function parent(node) { return node.parentNode || node.host || null; }
  function eligible(node) {
    if (!node.isConnected || document.designMode === 'on') return false;
    let element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement || node.parentNode?.host || node.host;
    while (element) {
      if (element.namespaceURI !== 'http://www.w3.org/1999/xhtml' || element.closest(blocked)) return false;
      element = element.getRootNode().host;
    }
    return true;
  }

  function renderLink(link, original) {
    const { full, href, warnings } = original;
    if (original.display === display) return;
    original.display = display;
    if (!warnings.length && display !== 'compact') {
      link.textContent = display === 'origin' ? new URL(href).origin : full;
      if (display === 'full') link.removeAttribute('aria-label');
      else link.setAttribute('aria-label', href);
      original.text = link.textContent;
      return;
    }
    link.replaceChildren();
    if (warnings.length) {
      const icon = document.createElement('span');
      icon.textContent = '⚠ ';
      icon.setAttribute('aria-hidden', 'true');
      link.append(icon);
    }
    if (display === 'compact') {
      const [origin, tail] = compactParts(href);
      const strong = document.createElement('strong');
      strong.textContent = origin;
      link.append(strong, tail);
    } else link.append(display === 'origin' ? new URL(href).origin : full);
    link.setAttribute('aria-label', `${href}${warnings.length ? ' — ' + message('warning', 'Caution') + ': ' + warnings.join(', ') : ''}`);
    original.text = link.textContent;
  }

  // Only check layout for possible URL tokens. Track skipped ancestors weakly
  // so a menu opening can retry its own subtree without a document scan.
  const candidate = new RegExp(prefixPattern);
  const deferred = new WeakSet();
  function shown(node) {
    let element = node.parentElement || node.parentNode?.host;
    while (element && getComputedStyle(element).display === 'contents') {
      element = element.parentElement || element.getRootNode().host;
    }
    if (!element) return false;
    const visible = element.checkVisibility
      ? element.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true })
      : element.getClientRects().length && getComputedStyle(element).visibility === 'visible';
    if (visible) return true;
    for (let current = element; current; current = parent(current)) deferred.add(current);
    return false;
  }

  function detectText(node, foundHits) {
    const text = node.data;
    if (generated.get(node) === text || text.length < 8 || !candidate.test(text) || !shown(node)) return;
    let found;
    for (const hit of findEncodedLinks(text, lookup)) (found ||= []).push(hit);
    if (found) foundHits.set(node, { text, hits: found });
  }

  function replaceText(node, { text, hits }) {
    if (!eligible(node) || !shown(node)) return;
    if (node.data !== text) { enqueue(node); return; }
    const fragment = document.createDocumentFragment();
    const shadow = node.getRootNode() instanceof ShadowRoot;
    let end = 0;
    for (const { index, token, link: decoded } of hits) {
      if (index > end) {
        const part = document.createTextNode(text.slice(end, index));
        generated.set(part, part.data);
        fragment.append(part);
      }
      const link = document.createElement('a');
      link.className = 'base64-link-viewer-decoded';
      link.href = decoded.href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      if (shadow) {
        link.style.textDecoration = 'underline';
        link.style.overflowWrap = 'anywhere';
      }
      const warnings = decoded.warnings;
      const original = { token, href: link.href, full: decoded.href, warnings };
      link.title = `Base64: ${token}\nURL: ${decoded.href}${warnings.length ? '\n' + message('warning', 'Caution') + ': ' + warnings.join(', ') : ''}`;
      renderLink(link, original);
      replacements.set(link, original);
      originals.set(link, original);
      fragment.append(link);
      end = index + token.length;
    }
    if (end < text.length) {
      const part = document.createTextNode(text.slice(end));
      generated.set(part, part.data);
      fragment.append(part);
    }
    node.replaceWith(fragment);
  }

  function enqueue(node) {
    if (!node.isConnected || (node.nodeType === Node.TEXT_NODE && generated.get(node) === node.data) || replacements.has(node)) return;
    prioritized.delete(node);
    if (node instanceof ShadowRoot) { pending.add(node); return; }
    for (let current = parent(node); current; current = parent(current)) {
      if (originals.has(current)) return;
      prioritized.delete(current);
      if (pending.has(current)) return;
      if (current instanceof ShadowRoot) break;
    }
    pending.add(node);
  }

  function observe(root) {
    if (observers.has(root)) return;
    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (originals.has(record.target)) continue;
        if (record.type === 'attributes') {
          const target = record.target;
          if (record.attributeName === 'hidden' || record.attributeName === 'aria-hidden' ||
              record.attributeName === 'open' || deferred.has(target)) {
            deferred.delete(target);
            enqueue(target);
          }
        } else if (record.type === 'characterData') enqueue(record.target);
        else {
          for (const node of record.addedNodes) enqueue(node);
          for (const node of record.removedNodes) if (!node.isConnected && (node.nodeType === Node.ELEMENT_NODE || node.nodeType === Node.DOCUMENT_FRAGMENT_NODE)) removed.add(node);
        }
      }
      schedule();
    });
    observer.observe(root, {
      childList: true, characterData: true, subtree: true,
      attributeFilter: ['hidden', 'aria-hidden', 'open', 'class', 'style']
    });
    observers.set(root, observer);
  }

  function trackOriginal(node) {
    const original = originals.get(node);
    if (intact(node, original)) { replacements.set(node, original); renderLink(node, original); }
  }

  function start(root, fast) {
    if (!root.isConnected) return null;
    if (originals.has(root)) { trackOriginal(root); return null; }
    if (!eligible(root)) return null;
    const walker = root.firstChild ? document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (originals.has(node)) { trackOriginal(node); return NodeFilter.FILTER_REJECT; }
        if ((!fast && root === document.documentElement && prioritized.has(node)) || (node.nodeType === Node.ELEMENT_NODE &&
            (node.namespaceURI !== 'http://www.w3.org/1999/xhtml' || node.matches(blocked)))) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    }) : null;
    return { root, walker, next: root, count: 0, slice };
  }

  function step(task, hits) {
    const node = task.next;
    if (task.slice !== slice) {
      task.slice = slice;
      if (!task.root.isConnected) return false;
      if (!node.isConnected || !task.root.contains(node)) {
        // Page code can remove the next node between idle slices. Restart rather than miss siblings.
        task.walker.currentNode = task.root;
        task.next = task.root;
        return true;
      }
    }
    task.next = task.walker?.nextNode() || null;
    if (node.nodeType === Node.TEXT_NODE) detectText(node, hits);
    else if (node.shadowRoot) { observe(node.shadowRoot); enqueue(node.shadowRoot); }
    return !!task.next;
  }

  function clean() {
    if (removed.size > 8) {
      for (const [link] of replacements) if (!link.isConnected) replacements.delete(link);
    } else {
      for (const root of removed) {
        if (!root.isConnected) replacements.delete(root);
        for (const link of root.querySelectorAll('a')) {
          if (!link.isConnected) replacements.delete(link);
        }
      }
    }
    for (const [root, observer] of observers) if (!root.isConnected) {
      for (const link of root.querySelectorAll('a')) {
        if (!link.isConnected) replacements.delete(link);
      }
      observer.disconnect(); observers.delete(root);
    }
    removed.clear();
  }

  function scroll() {
    if (cursor || pending.size || urgent || priority.size || hits.size) { probe = true; schedule(); }
  }

  function prioritizeViewport() {
    probe = false;
    // shortcut: sample visible elements, not every element's geometry; overlays and narrow items can be missed.
    const w = window.innerWidth, h = window.innerHeight;
    if (!w || !h) return;
    for (const y of [.08, .3, .5, .7, .9]) for (const x of [.1, .5, .9]) {
      const node = document.elementFromPoint(Math.floor(w * x), Math.floor(h * y));
      if (node && node !== document.body && node !== document.documentElement && !prioritized.has(node) && node.childElementCount <= 8 && eligible(node)) {
        if ([...priority].some(root => root.contains(node))) continue;
        for (const root of priority) if (node.contains(root)) priority.delete(root);
        priority.add(node);
      }
    }
  }

  function schedule() {
    if (!active || job !== null || (!pending.size && !removed.size && !priority.size && !cursor && !urgent && !hits.size && !visibleHits.size)) return;
    job = requestIdleCallback(flush, { timeout: 80 });
  }

  function take(queue, fast) {
    while (queue.size) {
      const root = queue.values().next().value;
      queue.delete(root);
      if (fast && prioritized.has(root)) continue;
      const task = start(root, fast);
      if (task) return task;
    }
    return null;
  }

  function write(found, until) {
    for (const [node, hit] of found) {
      found.delete(node);
      replaceText(node, hit);
      if (performance.now() >= until) break;
    }
  }

  function flush(deadline) {
    job = null;
    if (!active) return;
    slice++;
    const until = performance.now() + (deadline.didTimeout ? 6 : Math.min(24, Math.max(2, deadline.timeRemaining() - 3)));
    if (removed.size) clean();
    if (probe) prioritizeViewport();
    for (let i = 0; visibleHits.size < 64 && (urgent || priority.size); i++) {
      urgent ||= take(priority, true);
      if (!urgent) break;
      if (!step(urgent, visibleHits)) { prioritized.add(urgent.root); urgent = null; }
      else if (++urgent.count >= 128) { enqueue(urgent.root); urgent = null; }
      if (visibleHits.size >= 64 || (i % 32 === 31 && performance.now() >= until)) break;
    }
    // Small visible batches are written first; background reads and writes stay grouped.
    if (visibleHits.size) {
      write(visibleHits, until);
      schedule();
      return;
    }
    if (urgent || priority.size) { schedule(); return; }
    if (!writing) {
      for (let i = 0; cursor || pending.size; i++) {
        cursor ||= take(pending, false);
        if (!cursor) break;
        if (!step(cursor, hits)) cursor = null;
        if (hits.size >= 384 || (i % 32 === 31 && performance.now() >= until)) break;
      }
    }
    if (hits.size >= 384 || (!cursor && !pending.size)) writing = true;
    if (writing && performance.now() < until - 1) { write(hits, until); writing = hits.size > 0; }
    schedule();
  }

  function intact(link, original) { return link.isConnected && link.textContent === original.text && link.href === original.href; }

  function setEnabled(value) {
    if (active === value) return;
    active = value;
    if (active) {
      observe(document.documentElement);
      window.addEventListener('scroll', scroll, { passive: true, capture: true });
      probe = true;
      enqueue(document.documentElement);
      schedule();
    } else {
      for (const observer of observers.values()) observer.disconnect();
      observers.clear();
      if (job !== null) cancelIdleCallback(job);
      job = null;
      pending.clear();
      removed.clear();
      hits.clear();
      visibleHits.clear();
      writing = false;
      priority.clear();
      cursor = urgent = null;
      prioritized = new WeakSet();
      window.removeEventListener('scroll', scroll, true);
      for (const [link, original] of replacements) {
        // Preserve content edited by the website since conversion.
        if (intact(link, original)) link.replaceWith(document.createTextNode(original.token));
      }
      replacements.clear();
      lookup = createLinkCache();
    }
  }

  function setDisplay(value) {
    const next = ['origin', 'compact'].includes(value) ? value : 'full';
    if (next === display) return;
    display = next;
    for (const [link, original] of replacements) if (intact(link, original)) renderLink(link, original);
  }

  function reportState() {
    if (window !== window.top || !chrome.runtime?.id) return;
    chrome.runtime.sendMessage({ type: 'decoding-state', enabled: active }).catch(() => {});
  }
  window.addEventListener('pageshow', event => {
    if (event.persisted && ready) reportState();
  });

  function apply(values) {
    if ('display' in values) setDisplay(values.display);
    if ('enabled' in values) enabled = values.enabled !== false;
    if (site && site in values) siteDisabled = values[site] === true;
    if (ready) {
      const previous = active;
      setEnabled(enabled && !siteDisabled);
      if (active !== previous) reportState();
    }
  }

  const keys = ['enabled', 'display', ...(site ? [site] : [])];
  const changed = new Set();
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    const values = {};
    for (const key of keys) if (key in changes) { changed.add(key); values[key] = changes[key].newValue; }
    if (Object.keys(values).length) apply(values);
  });
  chrome.storage.local.get(keys).then(values => {
    for (const key of changed) delete values[key];
    ready = true;
    apply(values);
    if (!active) reportState();
  }).catch(console.error);
})();
