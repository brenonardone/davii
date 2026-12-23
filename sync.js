/* =========================================================
   Davii · Sincronização com um arquivo JSON num repositório do GitHub.
   Usado pelo Davii (dados.json) e pelo Davii Voice (voice/dados.json).
   - O token fica só neste aparelho, numa chave própria do localStorage
     ("<prefixo>:token"). Nunca entra no backup, nas cópias nem no arquivo.
   - Nunca grava na branch padrão do repositório (a que publica o site).
   - Antes de substituir qualquer versão, guarda a perdedora numa cópia local
     (últimas 8, com "Restaurar").
   ========================================================= */
(function () {
  'use strict';
  const API = 'https://api.github.com';
  const DEBOUNCE = 4000, RETRY = 30000, MAX_COPIES = 8;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64encode = str => { const b = enc.encode(str); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
  const b64decode = b64 => { const bin = atob(String(b64).replace(/\s/g, '')); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return dec.decode(u); };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nowIso = () => new Date().toISOString();
  const hhmm = iso => { try { return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
  const when = iso => { try { const d = new Date(iso); return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + hhmm(iso); } catch (e) { return ''; } };
  /* JSON com chaves ordenadas, para comparar conteúdos (ignora campos de data do arquivo) */
  const IGNORE = new Set(['created', 'exportedAt', 'atualizadoEm']);
  const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).filter(k => !IGNORE.has(k)).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v);
  class SyncError extends Error { constructor(msg, code) { super(msg); this.code = code; } }
  /* repositório a partir da URL: usuario.github.io/repositorio */
  function guessRepo() {
    const h = location.hostname, m = h.match(/^([\w-]+)\.github\.io$/i), seg = location.pathname.split('/').filter(Boolean)[0];
    return m && seg ? `${m[1]}/${seg}` : '';
  }
  let cssDone = false;
  function css() {
    if (cssDone) return; cssDone = true;
    const st = document.createElement('style');
    st.textContent = `
.sync-f{display:grid;gap:12px;margin:12px 0}
.sync-f label{display:grid;gap:4px;font-weight:600;font-size:14px}
.sync-f input{font:inherit;font-size:16px;height:44px;padding:0 12px;border-radius:10px;border:1px solid var(--line,#ccc);background:transparent;color:inherit;width:100%;min-width:0}
.sync-f input:focus-visible{outline:2px solid var(--ink,currentColor);outline-offset:1px}
.sync-help{font-size:14px;color:var(--ink-2,inherit);margin:4px 0 0}
.sync-help summary{cursor:pointer;font-weight:600;color:var(--ink,inherit)}
.sync-help ol{margin:8px 0 0;padding-left:20px}.sync-help li{margin:2px 0}
.sync-st{display:flex;gap:8px;align-items:center;font-weight:600;margin:4px 0}
.sync-dot{width:9px;height:9px;border-radius:50%;flex:none;background:var(--ink-3,currentColor)}
.sync-st[data-k=ok] .sync-dot{background:var(--accent-strong,#3a8)}
.sync-st[data-k=busy] .sync-dot,.sync-st[data-k=pending] .sync-dot{background:var(--gold,var(--accent,#ca5))}
.sync-st[data-k=error] .sync-dot{background:var(--hazel,var(--ink-2,#a75))}
.sync-meta{font-size:14px;color:var(--ink-2,inherit);margin:0 0 8px;word-break:break-word}
.sync-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.sync-copies{list-style:none;margin:8px 0 0;padding:0;border-top:1px solid var(--line-soft,var(--line,#ddd))}
.sync-copies li{display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid var(--line-soft,var(--line,#ddd));font-size:14px}
.sync-copies li span{flex:1;min-width:0}.sync-copies small{display:block;color:var(--ink-2,inherit)}
.sync-banner{display:flex;gap:8px;align-items:center;padding:10px 12px;margin:0 0 16px;border-radius:10px;font-size:14px;font-weight:600;text-decoration:none;color:var(--ink,inherit);background:var(--line-soft,rgba(0,0,0,.05));border-left:3px solid var(--line,#bbb)}
.sync-banner svg{width:16px;height:16px;flex:none}
.sync-banner u{margin-left:auto;white-space:nowrap}
.sync-choice{margin-top:12px;padding:16px;border-radius:12px;background:var(--line-soft,rgba(0,0,0,.05))}
.sync-choice p{margin:0 0 8px}`;
    document.head.appendChild(st);
  }

  function create(app) {
    /* app: { name, prefix, path, icon, getState(), toFile(state), fromFile(obj) -> state (lança se inválido),
              apply(state) (troca o estado sem marcar alteração), hasData(state) } */
    css();
    const K = { cfg: app.prefix + ':sync', token: app.prefix + ':token', copies: app.prefix + ':copias' };
    const rd = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
    const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
    const icon = n => (app.icon ? app.icon(n, '') : '');
    let cfg = Object.assign({ repo: '', branch: 'dados', connected: false, sha: null, pending: false, localAt: null, lastSync: null, isPrivate: null, rev: 0, choice: false, error: null }, rd(K.cfg, {}));
    const token = () => { try { return localStorage.getItem(K.token) || ''; } catch (e) { return ''; } };
    const saveCfg = () => wr(K.cfg, cfg);
    let busy = false, again = false, timer = null, armed = false, retryT = null, pendingRemote = null, connecting = false, notice = null;
    /* agenda o envio (debounce): várias alterações seguidas viram um só commit */
    function schedulePush(ms = DEBOUNCE) { clearTimeout(timer); armed = true; timer = setTimeout(() => { armed = false; run('push'); }, ms); }

    /* ---------- API do GitHub ---------- */
    async function api(method, path, opt = {}) {
      const headers = { Authorization: 'Bearer ' + (opt.token || token()), Accept: opt.raw ? 'application/vnd.github.raw' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
      if (opt.body) headers['Content-Type'] = 'application/json';
      let r;
      try { r = await fetch(API + path, { method, cache: 'no-store', keepalive: !!opt.keepalive, headers, body: opt.body ? JSON.stringify(opt.body) : undefined }); }
      catch (e) { throw new SyncError('Sem conexão. Tento de novo depois.', 'net'); }
      if (r.ok) return opt.raw ? r.text() : r.status === 204 ? null : r.json();
      if (opt.allow404 && r.status === 404) return null;
      if (r.status === 401) throw new SyncError('Token inválido ou expirado.', 401);
      if (r.status === 403 || r.status === 429) {
        if (r.headers.get('x-ratelimit-remaining') === '0' || r.status === 429) throw new SyncError('Limite de uso da API do GitHub atingido. Tento de novo mais tarde.', 'rate');
        throw new SyncError('O token não tem permissão de escrita neste repositório.', 403);
      }
      if (r.status === 404) throw new SyncError('Repositório não encontrado ou sem acesso.', 404);
      if (r.status === 409 || r.status === 422) throw new SyncError('O arquivo no GitHub mudou enquanto eu enviava.', 'stale');
      throw new SyncError(`O GitHub respondeu com erro ${r.status}. Tento de novo depois.`, 'server');
    }
    const contentsPath = () => `/repos/${cfg.repo}/contents/${app.path}`;
    async function getRemote() {
      const q = `${contentsPath()}?ref=${encodeURIComponent(cfg.branch)}`;
      const meta = await api('GET', q, { allow404: true });
      if (!meta) return null;
      let text;
      if (meta.encoding === 'base64' && meta.content && !(meta.size > 1000000)) text = b64decode(meta.content);
      else text = await api('GET', q, { raw: true }); // arquivos acima de 1 MB
      let obj, state;
      try { obj = JSON.parse(text); state = app.fromFile(obj); }
      catch (e) { throw new SyncError(`O ${app.path} no GitHub está inválido. Nada foi substituído.`, 'invalid'); }
      return { sha: meta.sha, obj, state, at: typeof obj.atualizadoEm === 'string' ? obj.atualizadoEm : null };
    }
    async function putRemote(sha, keepalive) {
      const file = Object.assign({}, app.toFile(app.getState()), { atualizadoEm: cfg.localAt || nowIso() });
      const body = { message: `${app.name}: sincroniza dados`, content: b64encode(JSON.stringify(file, null, 2)), branch: cfg.branch };
      if (sha) body.sha = sha;
      const r = await api('PUT', contentsPath(), { body, keepalive });
      return r && r.content ? r.content.sha : null;
    }
    async function ensureBranch(def) {
      if (!def) { const info = await api('GET', `/repos/${cfg.repo}`); def = info.default_branch; }
      if (cfg.branch === def) throw new SyncError(`A branch "${cfg.branch}" é a principal do repositório e publica o site. Use outra, como "dados".`, 'default');
      const ref = await api('GET', `/repos/${cfg.repo}/git/ref/heads/${encodeURIComponent(cfg.branch)}`, { allow404: true });
      if (ref) return;
      const base = await api('GET', `/repos/${cfg.repo}/git/ref/heads/${encodeURIComponent(def)}`);
      await api('POST', `/repos/${cfg.repo}/git/refs`, { body: { ref: 'refs/heads/' + cfg.branch, sha: base.object.sha } });
    }

    /* ---------- cópias locais recuperáveis ---------- */
    const copies = () => { const l = rd(K.copies, []); return Array.isArray(l) ? l : []; };
    function keepCopy(state, origem, motivo) {
      let list = copies(); list.unshift({ at: nowIso(), origem, motivo, file: app.toFile(state) });
      list = list.slice(0, MAX_COPIES);
      while (!wr(K.copies, list) && list.length > 1) list.pop();
    }

    /* ---------- estado e regras ---------- */
    function markSynced() { cfg.lastSync = nowIso(); cfg.error = null; saveCfg(); }
    function applyRemote(rem, motivo) {
      const local = app.getState();
      if (app.hasData(local) && canon(local) !== canon(rem.state)) keepCopy(local, 'aparelho', motivo);
      app.apply(rem.state);
      cfg.sha = rem.sha; cfg.localAt = rem.at || cfg.localAt; cfg.pending = false;
      markSynced();
    }
    const remoteIsNewer = rem => {
      if (!cfg.localAt) return true;
      if (!rem.at) return false;
      return Date.parse(rem.at) > Date.parse(cfg.localAt);
    };
    /* os dois lados mudaram: vence o atualizadoEm mais recente; a perdedora vira cópia */
    async function resolveBoth(rem, retried) {
      if (remoteIsNewer(rem)) { applyRemote(rem, 'Conflito: a versão do GitHub era mais recente'); return; }
      keepCopy(rem.state, 'github', 'Conflito: a versão deste aparelho era mais recente');
      await pushNow(rem.sha, retried);
    }
    async function pushNow(sha = cfg.sha, retried = false) {
      const rev = cfg.rev;
      let newSha;
      try { newSha = await putRemote(sha); }
      catch (e) {
        if (e.code === 'stale' && !retried) { // sha desatualizado: busca de novo e repete uma vez
          const rem = await getRemote();
          if (!rem) return pushNow(null, true);
          return resolveBoth(rem, true);
        }
        if (e.code === 404 && !retried) { await ensureBranch(); return pushNow(sha, true); }
        throw e;
      }
      cfg.sha = newSha;
      if (cfg.rev === rev) cfg.pending = false; // alteração feita durante o envio continua pendente
      markSynced();
    }
    async function reconcile() {
      const rem = await getRemote();
      if (cfg.choice) { pendingRemote = rem; if (!rem) cfg.choice = false; else return; }
      if (!rem) { if (cfg.pending || app.hasData(app.getState())) { cfg.pending = true; await pushNow(null); } else markSynced(); return; }
      // GitHub sem mudança: o envio pendente espera o debounce, se houver um agendado
      if (rem.sha === cfg.sha) { if (cfg.pending && !armed) await pushNow(rem.sha); else if (!cfg.pending) markSynced(); return; }
      if (!cfg.pending) { applyRemote(rem, 'Substituída pela versão do GitHub'); return; }
      await resolveBoth(rem, false);
    }
    async function run(mode) {
      if (!cfg.connected || !token() || connecting) return;
      if (busy) { again = true; return; }
      busy = true; clearTimeout(retryT); ui();
      try {
        if (mode === 'push' && cfg.sha && !cfg.choice) await pushNow(cfg.sha);
        else await reconcile();
        cfg.error = null; saveCfg();
      } catch (e) {
        cfg.error = e.message || 'Falha na sincronização.'; saveCfg();
        if (['net', 'rate', 'server'].includes(e.code)) retryT = setTimeout(() => run('pull'), RETRY);
      } finally {
        busy = false;
        if (again) { again = false; setTimeout(() => run('push'), 0); }
        else if (cfg.pending && !cfg.error && cfg.connected && !armed) schedulePush();
        ui();
      }
    }
    /* chamado pelo app a cada alteração salva */
    function touch() {
      cfg.rev = (cfg.rev || 0) + 1; cfg.pending = true; cfg.localAt = nowIso(); saveCfg();
      if (cfg.connected && !cfg.choice) schedulePush();
      ui();
    }
    /* envio do pendente ao sair (keepalive deixa a requisição terminar com a página fechando) */
    function flush() {
      if (!cfg.connected || !cfg.pending || busy || cfg.choice || !cfg.sha || !token()) return;
      clearTimeout(timer); armed = false;
      const rev = cfg.rev;
      busy = true;
      putRemote(cfg.sha, true).then(sha => { cfg.sha = sha; if (cfg.rev === rev) cfg.pending = false; markSynced(); })
        .catch(e => { if (e.code === 'stale') again = true; cfg.error = e.code === 'stale' ? null : e.message; saveCfg(); })
        .finally(() => { busy = false; if (again) { again = false; run('pull'); } ui(); });
    }

    /* ---------- conectar / escolher / desconectar ---------- */
    async function connect(repo, branch, tok) {
      repo = String(repo || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '');
      branch = String(branch || '').trim() || 'dados';
      tok = String(tok || '').trim();
      if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new SyncError('Use o formato usuario/repositorio.', 'form');
      if (!/^[\w.\/-]+$/.test(branch) || branch.startsWith('/') || branch.includes('..')) throw new SyncError('Nome de branch inválido.', 'form');
      if (!tok) throw new SyncError('Cole o token de acesso.', 'form');
      connecting = true;
      const prev = { ...cfg };
      try {
        const info = await api('GET', `/repos/${repo}`, { token: tok });
        if (branch === info.default_branch) throw new SyncError(`A branch "${branch}" é a principal do repositório e publica o site. Use outra, como "dados".`, 'default');
        if (info.permissions && info.permissions.push === false) throw new SyncError('O token não tem permissão de escrita neste repositório.', 403);
        try { localStorage.setItem(K.token, tok); } catch (e) { throw new SyncError('Não foi possível guardar o token neste aparelho.', 'store'); }
        cfg.repo = repo; cfg.branch = branch; cfg.isPrivate = !!info.private; cfg.sha = null; cfg.choice = false; cfg.error = null;
        await ensureBranch(info.default_branch);
        const rem = await getRemote();
        const local = app.getState();
        cfg.connected = true;
        if (!rem) { cfg.pending = true; cfg.rev = (cfg.rev || 0) + 1; if (!cfg.localAt) cfg.localAt = nowIso(); await pushNow(null); return 'sent'; }
        if (!app.hasData(local)) { applyRemote(rem, 'Aparelho vazio'); return 'recovered'; }
        if (canon(local) === canon(rem.state)) { cfg.sha = rem.sha; cfg.pending = false; markSynced(); return 'same'; }
        cfg.choice = true; pendingRemote = rem; saveCfg(); return 'choice';
      } catch (e) {
        try { localStorage.removeItem(K.token); } catch (x) { }
        cfg = Object.assign(prev, { connected: false, error: null }); saveCfg();
        throw e;
      } finally { connecting = false; saveCfg(); ui(); }
    }
    async function choose(which) {
      if (!cfg.choice) return;
      busy = true; ui();
      try {
        const rem = pendingRemote || await getRemote();
        cfg.choice = false; pendingRemote = null;
        if (!rem) { cfg.pending = true; await pushNow(null); }
        else if (which === 'github') applyRemote(rem, 'Substituída pelos dados do GitHub ao conectar');
        else { keepCopy(rem.state, 'github', 'Substituída pelos dados deste aparelho ao conectar'); cfg.pending = true; cfg.localAt = nowIso(); await pushNow(rem.sha); }
        cfg.error = null;
      } catch (e) { cfg.error = e.message; cfg.choice = !!pendingRemote || cfg.choice; }
      finally { busy = false; saveCfg(); ui(); }
    }
    function disconnect() {
      try { localStorage.removeItem(K.token); } catch (e) { }
      clearTimeout(timer); armed = false; clearTimeout(retryT);
      cfg.connected = false; cfg.sha = null; cfg.choice = false; cfg.error = null; pendingRemote = null; saveCfg(); ui();
    }
    function restore(i) {
      const c = copies()[i]; if (!c) return false;
      let st; try { st = app.fromFile(c.file); } catch (e) { return false; }
      keepCopy(app.getState(), 'aparelho', 'Antes de restaurar uma cópia');
      app.apply(st); touch(); return true;
    }

    /* ---------- status e interface ---------- */
    function status() {
      if (!cfg.connected) return { k: 'off', t: 'Desconectado' };
      if (cfg.choice) return { k: 'pending', t: 'Escolha qual versão manter' };
      if (busy) return { k: 'busy', t: 'Sincronizando…' };
      if (cfg.error) return { k: 'error', t: cfg.error };
      if (cfg.pending) return { k: 'pending', t: 'Aguardando envio' };
      return { k: 'ok', t: cfg.lastSync ? `Em dia, última sincronização às ${hhmm(cfg.lastSync)}` : 'Em dia' };
    }
    function ui() {
      const s = status();
      document.querySelectorAll('[data-sync-status]').forEach(e => { e.dataset.k = s.k; e.innerHTML = `<i class="sync-dot"></i><span>${esc(s.t)}</span>`; });
      document.querySelectorAll('[data-sync-banner]').forEach(e => {
        e.innerHTML = cfg.connected && (s.k === 'error') ? `<a class="sync-banner" href="#/ajustes">${icon('alert')}<span>Sincronização falhou: ${esc(cfg.error)}</span><u>Ajustes</u></a>`
          : cfg.connected && cfg.choice ? `<a class="sync-banner" href="#/ajustes">${icon('alert')}<span>Sincronização: escolha qual versão manter.</span><u>Ajustes</u></a>` : '';
      });
      document.querySelectorAll('[data-sync-box]').forEach(e => { if (e.dataset.mode !== modeKey()) render(e); });
    }
    const modeKey = () => cfg.connected ? (cfg.choice ? 'choice' : 'on') : 'off';
    /* mensagem de retorno que sobrevive ao redesenho da tela (o app pode redesenhar ao aplicar dados) */
    function noticeHtml() { if (!notice) return ''; const n = notice; notice = null; return `<div class="fb ${n.ok ? 'ok' : 'bad'}">${icon(n.ok ? 'check' : 'alert')}<span>${esc(n.t)}</span></div>`; }
    const renderCurrent = el => render(el.isConnected ? el : (document.querySelector('[data-sync-box]') || el));
    function render(el) {
      css();
      el.dataset.syncBox = ''; el.dataset.mode = modeKey();
      const repoGuess = cfg.repo || guessRepo();
      const help = `<details class="sync-help"><summary>Como criar o token</summary><ol>
        <li>No github.com, abra <b>Settings › Developer settings › Fine-grained tokens</b> e toque em <b>Generate new token</b>.</li>
        <li>Em <b>Repository access</b>, escolha <b>Only select repositories</b> e marque só este repositório.</li>
        <li>Em <b>Permissions › Repository permissions</b>, ponha <b>Contents</b> em <b>Read and write</b>.</li>
        <li>Gere o token, copie e cole aqui. Ele fica só neste aparelho.</li></ol></details>`;
      const list = copies();
      const copiesHtml = list.length ? `<p class="sync-meta" style="margin-top:16px"><b>Cópias de segurança</b> · versões guardadas antes de serem substituídas</p><ul class="sync-copies">${list.map((c, i) => `<li><span>${esc(when(c.at))} · ${c.origem === 'github' ? 'do GitHub' : 'deste aparelho'}<small>${esc(c.motivo || '')}</small></span><button class="btn sm" data-sync-restore="${i}">Restaurar</button></li>`).join('')}</ul><div data-sync-rfb></div>` : '';
      if (!cfg.connected) {
        el.innerHTML = `<p class="sync-meta">Guarde o progresso num arquivo do GitHub para não perder nada ao limpar o navegador ou trocar de aparelho.</p>
          <form class="sync-f" data-sync-form autocomplete="off">
            <label>Repositório<input name="repo" placeholder="usuario/repositorio" value="${esc(repoGuess)}" autocapitalize="off" spellcheck="false" required></label>
            <label>Branch<input name="branch" value="${esc(cfg.branch || 'dados')}" autocapitalize="off" spellcheck="false" required></label>
            <label>Token de acesso<input name="token" type="password" autocomplete="new-password" placeholder="github_pat_…" spellcheck="false" required></label>
            ${help}
            <div class="sync-btns"><button class="btn primary" type="submit">${icon('check')}Conectar</button></div>
          </form><div data-sync-fb>${noticeHtml()}</div>${copiesHtml}`;
        const f = el.querySelector('[data-sync-form]'), fb = el.querySelector('[data-sync-fb]');
        f.onsubmit = async ev => {
          ev.preventDefault();
          const btn = f.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = 'Conectando…';
          fb.innerHTML = '';
          try {
            const r = await connect(f.repo.value, f.branch.value, f.token.value);
            f.token.value = '';
            const msg = { sent: 'Conectado. Seus dados foram enviados ao GitHub.', recovered: 'Conectado. Seus dados foram recuperados do GitHub.', same: 'Conectado. Os dados já estavam iguais.', choice: '' }[r];
            if (msg) notice = { ok: true, t: msg };
            renderCurrent(el);
          } catch (e) {
            btn.disabled = false; btn.innerHTML = `${icon('check')}Conectar`;
            fb.innerHTML = `<div class="fb bad">${icon('alert')}<span>${esc(e.message)}</span></div>`;
          }
        };
      } else {
        const pub = cfg.isPrivate === false ? `<div class="fb bad">${icon('alert')}<span><b>Repositório público:</b> qualquer pessoa pode ver estes dados (progresso, histórico e ajustes) em github.com/${esc(cfg.repo)}. O token nunca vai para o arquivo.</span></div>` : '';
        const choice = cfg.choice ? `<div class="sync-choice"><p><b>Este aparelho e o GitHub têm dados diferentes.</b></p><p class="sync-meta">Qual versão manter? A outra fica guardada nas cópias de segurança.</p>
            <div class="sync-btns"><button class="btn primary" data-sync-choose="github">Usar os do GitHub</button><button class="btn" data-sync-choose="local">Enviar os deste aparelho</button></div></div>` : '';
        el.innerHTML = `<p class="sync-st" data-sync-status></p>
          <p class="sync-meta">${esc(cfg.repo)} · branch ${esc(cfg.branch)} · ${esc(app.path)}</p>
          ${pub}${choice}
          <div class="sync-btns"><button class="btn" data-sync-now ${cfg.choice ? 'disabled' : ''}>Sincronizar agora</button><button class="btn ghost" data-sync-off>Desconectar</button></div>
          <div data-sync-fb>${noticeHtml()}</div>${copiesHtml}`;
        el.querySelector('[data-sync-now]').onclick = () => run('pull');
        el.querySelector('[data-sync-off]').onclick = () => disconnect();
        el.querySelectorAll('[data-sync-choose]').forEach(b => b.onclick = () => choose(b.dataset.syncChoose));
      }
      el.querySelectorAll('[data-sync-restore]').forEach(b => b.onclick = () => {
        const ok = restore(Number(b.dataset.syncRestore));
        notice = ok ? { ok: true, t: 'Cópia restaurada. A versão anterior também foi guardada.' } : { ok: false, t: 'Não foi possível restaurar esta cópia.' };
        renderCurrent(el);
      });
      ui();
    }

    /* ---------- quando sincronizar ---------- */
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') run('pull'); else flush(); });
    window.addEventListener('pagehide', flush);
    window.addEventListener('online', () => run('pull'));
    setTimeout(() => run('pull'), 300); // ao abrir

    return { touch, render, refreshUI: ui, run, connect, choose, disconnect, restore, get config() { return { ...cfg }; }, status };
  }
  window.DaviiSync = { create, _b64: { encode: b64encode, decode: b64decode } };
})();
