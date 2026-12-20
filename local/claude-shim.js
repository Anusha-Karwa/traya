/* Stand-in for the claude.ai artifact runtime, used only when the dashboard runs
   on your computer through server.py.
   - sample:    asks the model set in server.py (OpenRouter) instead of Claude
   - db:        saves calls, rules and reports as JSON files in data/ next to server.py
   - downloads: saves a file through the browser
   - mcp:       not available locally, so the Google Sheets parts stay hidden */
(function () {
  const fail = (code, message, extra) => Object.assign(new Error(message), { code }, extra || {});

  async function readError(r) {
    let msg = `Local server returned ${r.status}`, code = 'server_error';
    try { const j = await r.json(); if (j.error) msg = j.error; if (j.code) code = j.code; } catch (_) {}
    if (r.status === 429) code = 'rate_limited';
    return fail(code, msg);
  }

  /* ---------- sample: ask the model through the local server ---------- */
  async function sample(input, opts = {}) {
    const messages = typeof input === 'string' ? [{ role: 'user', content: input }] : input;
    let r;
    try {
      r = await fetch('/api/sample', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages }), signal: opts.signal,
      });
    } catch (e) {
      if (e && e.name === 'AbortError') throw fail('aborted', 'Stopped.');
      throw fail('network', 'Could not reach the local server. Is server.py still running?');
    }
    if (!r.ok) throw await readError(r);
    const reader = r.body.getReader(), dec = new TextDecoder();
    let buf = '', text = '', finish = null, model = null;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
          if (!line.startsWith('data:')) continue;
          const data = line.slice(5).trim();
          if (data === '[DONE]') continue;
          let ev; try { ev = JSON.parse(data); } catch (_) { continue; }
          if (ev.error) throw fail(ev.error.code === 429 ? 'rate_limited' : 'model_error', ev.error.message || 'The model returned an error', { text });
          if (ev.model) model = ev.model;
          const ch = ev.choices && ev.choices[0];
          if (!ch) continue;
          const delta = ch.delta && ch.delta.content;
          if (delta) { text += delta; if (opts.onText) try { opts.onText({ text, delta }); } catch (_) {} }
          if (ch.finish_reason) finish = ch.finish_reason;
        }
      }
    } catch (e) {
      if (e && e.name === 'AbortError') throw fail('aborted', 'Stopped.', { text });
      throw e;
    }
    if (!text) throw fail('empty', 'The model returned no text. Try again.');
    return { text, truncated: finish === 'length', modelApplied: model };
  }
  sample.json = async (input, opts) => {
    const r = await sample(input, opts);
    let t = r.text.trim().replace(/^```(?:json)?\s*/, '').replace(/```\s*$/, '');
    return JSON.parse(t);
  };
  sample.limits = async () => ({ images: false, webSearch: false });

  /* ---------- db: JSON files on the local server ---------- */
  const api = (path, init) => fetch('/api/db/' + path.split('/').map(encodeURIComponent).join('/'), init)
    .then(async r => { if (!r.ok) throw await readError(r); return r.json(); });
  const snap = (id, data) => ({ id, exists: data !== null && data !== undefined, data: () => data });

  function doc(path) {
    return {
      id: path.split('/').pop(),
      get: async () => { const j = await api(path); return snap(path.split('/').pop(), j.data); },
      set: (data, options) => api(path, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data, merge: !!(options && options.merge) }),
      }).then(() => undefined),
      delete: () => api(path, { method: 'DELETE' }).then(() => undefined),
    };
  }
  function collection(name, q = {}) {
    return {
      orderBy: (field, dir = 'asc') => collection(name, { ...q, field, dir }),
      limit: n => collection(name, { ...q, limit: n }),
      doc: id => doc(name + '/' + id),
      get: async () => {
        const j = await api(name);
        let docs = j.docs.map(d => snap(d.id, d.data));
        if (q.field) {
          const k = d => { const v = d.data()[q.field]; return v === undefined ? null : v; };
          docs.sort((a, b) => { const x = k(a), y = k(b); const c = x === y ? 0 : x === null ? 1 : y === null ? -1 : x < y ? -1 : 1; return q.dir === 'desc' ? -c : c; });
        }
        if (q.limit) docs = docs.slice(0, q.limit);
        return { docs, size: docs.length, empty: !docs.length };
      },
    };
  }
  const db = { doc, collection };

  /* ---------- downloads ---------- */
  const downloads = {
    save: async ({ filename, data, mimeType, type }) => {
      const blob = data instanceof Blob ? data : new Blob([data], { type: mimeType || type || 'application/octet-stream' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = filename || 'download';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    },
  };

  const caps = { sample, db, downloads };
  window.claude = Object.freeze({ use: name => Promise.resolve(caps[name] || null) });
})();
