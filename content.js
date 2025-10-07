(() => {
  // Tiny demo dictionary; swap with a real lookup later
  const DICT = new Map([
    ["日本", [{ gloss: "Japan" }]],
    ["日本語", [{ gloss: "Japanese language" }]],
    ["猫", [{ gloss: "cat" }]],
    ["hello", [{ gloss: "greeting" }]]
  ]);

  let popup, shadowRoot, contentEl;
  function ensurePopup() {
    if (popup) return;
    popup = document.createElement("div");
    popup.style.position = "fixed";
    popup.style.top = "0";
    popup.style.left = "0";
    popup.style.zIndex = "2147483647";
    popup.style.pointerEvents = "none";
    popup.style.visibility = "hidden";
    shadowRoot = popup.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `
      :host { all: initial; }
      .card {
        font: 14px/1.4 system-ui, sans-serif;
        max-width: 360px;
        background: #111;
        color: #fff;
        border: 1px solid #333;
        border-radius: 8px;
        padding: 10px 12px;
        box-shadow: 0 6px 24px rgba(0,0,0,.35);
      }
      .term { font-weight: 600; margin-bottom: 6px; }
      .entry { margin: 2px 0; opacity: .95; }
    `;
    contentEl = document.createElement("div");
    contentEl.className = "card";
    shadowRoot.appendChild(style);
    shadowRoot.appendChild(contentEl);
    document.documentElement.appendChild(popup);
  }

  function showPopup(x, y, term, entries) {
    ensurePopup();
    contentEl.innerHTML = `
      <div class="term">${escapeHtml(term)}</div>
      ${entries.map(e => `<div class="entry">• ${escapeHtml(e.gloss)}</div>`).join("")}
    `;
    // Position with viewport clamping
    const rect = { width: 360, height: contentEl.getBoundingClientRect().height || 1 };
    let left = x + 12, top = y + 12;
    const vw = window.innerWidth, vh = window.innerHeight;
    if (left + rect.width > vw - 8) left = vw - rect.width - 8;
    if (top + rect.height > vh - 8) top = vh - rect.height - 8;
    popup.style.transform = `translate(${left}px, ${top}px)`;
    popup.style.visibility = "visible";
  }
  function hidePopup() {
    if (popup) popup.style.visibility = "hidden";
  }

  function getRangeAtPoint(x, y) {
    if (document.caretRangeFromPoint) return document.caretRangeFromPoint(x, y);
    const pos = document.caretPositionFromPoint?.(x, y);
    if (pos && pos.offsetNode) {
      const r = document.createRange();
      r.setStart(pos.offsetNode, pos.offset);
      r.setEnd(pos.offsetNode, pos.offset);
      return r;
    }
    return null;
  }

  function extractTokenAt(range) {
    const node = range.startContainer;
    if (!node || node.nodeType !== Node.TEXT_NODE) return null;
    const text = node.textContent || "";
    let i = range.startOffset;
    if (i < 0 || i > text.length) return null;

    // If CJK, grab contiguous CJK run and prefer longest dictionary match
    if (i < text.length && isCjk(text[i])) {
      let left = i, right = i;
      while (left > 0 && isCjk(text[left - 1])) left--;
      while (right < text.length && isCjk(text[right])) right++;
      const run = text.slice(left, right).slice(0, 16); // cap length
      for (let len = Math.min(16, run.length); len >= 1; len--) {
        const cand = run.slice(0, len);
        if (DICT.has(cand)) return cand;
      }
      return run.slice(0, 1); // fallback single char
    }

    // Latin/others: expand to word boundaries
    const isWord = c => /[A-Za-z0-9_’'-]/.test(c);
    let l = i, r = i;
    while (l > 0 && isWord(text[l - 1])) l--;
    while (r < text.length && isWord(text[r])) r++;
    const token = text.slice(l, r).trim().toLowerCase();
    return token || null;
  }

  function lookup(term) {
    // In production: call worker/background or IndexedDB. Here: in-memory map.
    if (!term) return [];
    return DICT.get(term) || [];
  }

  function shouldIgnore(target) {
    // Skip inputs, editable content, the popup itself
    const el = target.nodeType === 1 ? target : target.parentElement;
    if (!el) return false;
    if (el.closest("input, textarea, [contenteditable='true'], [role='textbox']")) return true;
    if (el.shadowRoot === shadowRoot || el.closest?.(":defined")) { /* noop */ }
    return false;
  }

  let lastShown = "";
  let active = false; // hold Alt to activate (prevents perf issues)
  window.addEventListener("keydown", e => { if (e.altKey) active = true; });
  window.addEventListener("keyup", () => { active = false; hidePopup(); });

  window.addEventListener("mousemove", (e) => {
    if (!active) return hidePopup();
    if (shouldIgnore(e.target)) return hidePopup();
    const range = getRangeAtPoint(e.clientX, e.clientY);
    if (!range) return hidePopup();
    const term = extractTokenAt(range);
    if (!term || term === lastShown) return;
    lastShown = term;
    const entries = lookup(term);
    if (entries.length) showPopup(e.clientX, e.clientY, term, entries);
    else hidePopup();
  }, { passive: true });

  function isCjk(ch) {
    const code = ch.codePointAt(0);
    return (
      (code >= 0x3040 && code <= 0x30FF) || // Hiragana/Katakana
      (code >= 0x4E00 && code <= 0x9FFF) || // CJK Unified
      (code >= 0x3400 && code <= 0x4DBF) || // CJK Ext A
      (code >= 0xF900 && code <= 0xFAFF)    // CJK Compatibility Ideographs
    );
  }
  function escapeHtml(s) {
    return s.replace(/[&<>"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[c]));
  }
})();