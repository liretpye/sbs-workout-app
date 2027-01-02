// Offline backend for the prototype: answers the app's Supabase calls from
// sample data kept in sessionStorage, signs the app in as a demo member, and
// adds a small switch to change which member is signed in.
(function () {
  var KEY = 'demo-db-v2', UKEY = 'demo-user';
  var db;
  try { db = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) {}
  if (!db) db = JSON.parse(JSON.stringify(window.__DEMO_DATA__));
  function persist() { try { sessionStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }
  var uid = 'u-jordan';
  try { uid = sessionStorage.getItem(UKEY) || uid; } catch (e) {}
  var nextId = 100000 + Math.floor(Math.random() * 1000);
  var me = db.profiles.find(function (p) { return p.user_id === uid; }) || db.profiles[0];
  try {
    localStorage.setItem('sb-nyztolzbtfsphbhyjpnv-auth-token', JSON.stringify({
      access_token: 'demo.eyJzdWIiOiJkZW1vIn0.demo', refresh_token: 'demo', token_type: 'bearer', expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 86400 * 365,
      user: { id: me.user_id, email: me.name.toLowerCase() + '@example.com', aud: 'authenticated', role: 'authenticated', user_metadata: { user_name: me.name }, app_metadata: {} },
    }));
  } catch (e) {}

  var realFetch = window.fetch.bind(window);
  function json(body, status) {
    return Promise.resolve(new Response(body === undefined ? '' : JSON.stringify(body), { status: status || 200, headers: { 'Content-Type': 'application/json' } }));
  }
  function filterRows(rows, params) {
    var out = rows;
    params.forEach(function (v, k) {
      if (k === 'select' || k === 'order' || k === 'on_conflict' || k === 'columns') return;
      var m = /^(eq|lt)\.(.*)$/.exec(v);
      if (!m) return;
      out = out.filter(function (r) {
        var x = r[k];
        if (m[1] === 'eq') return String(x) === m[2];
        return Number(x) < Number(m[2]);
      });
    });
    return out;
  }
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : input.url;
    if (url.indexOf('/rest/v1/') === -1) {
      if (url.indexOf('/auth/v1/') !== -1) return json({});
      return realFetch(input, init);
    }
    init = init || {};
    var u = new URL(url);
    var table = u.pathname.split('/').pop();
    var method = (init.method || 'GET').toUpperCase();
    var headers = new Headers(init.headers || (typeof input !== 'string' ? input.headers : undefined));
    var single = (headers.get('accept') || '').indexOf('vnd.pgrst.object') !== -1;
    var rows = db[table];
    if (!rows) return json({ message: 'relation does not exist', code: '42P01' }, 404);
    var body = init.body ? JSON.parse(init.body) : null;
    var res = [];
    if (method === 'GET') res = filterRows(rows, u.searchParams);
    else if (method === 'PATCH') {
      res = filterRows(rows, u.searchParams).filter(function (r) { return r.user_id === undefined || r.user_id === me.user_id; })
        .map(function (r) { return Object.assign(r, body); });
    } else if (method === 'DELETE') {
      var gone = filterRows(rows, u.searchParams).filter(function (r) { return r.user_id === me.user_id; });
      db[table] = rows.filter(function (r) { return gone.indexOf(r) === -1; });
    } else if (method === 'POST') {
      var conflict = u.searchParams.get('on_conflict');
      var items = Array.isArray(body) ? body : [body];
      res = items.map(function (item) {
        item = Object.assign({ user_id: me.user_id }, item);
        var hit = conflict ? rows.find(function (r) { return conflict.split(',').every(function (k) { return r[k] === item[k]; }); }) : null;
        if (hit) return Object.assign(hit, item);
        var row = Object.assign({ id: nextId++ }, item);
        rows.push(row);
        return row;
      });
    }
    if (method !== 'GET') persist();
    if (single && !res.length) return json({ message: 'no rows', code: 'PGRST116' }, 406);
    return json(single ? res[0] : res);
  };

  // prototype-only switch
  document.addEventListener('DOMContentLoaded', function () {
    var b = document.createElement('button');
    b.textContent = 'Prototype · signed in as ' + me.name + ' ⇄';
    b.setAttribute('style', 'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:9999;padding:6px 12px;border-radius:999px;border:1px solid #e3b04b;background:#2a2312;color:#e3b04b;font:600 12px system-ui;');
    b.onclick = function () {
      var other = db.profiles.find(function (p) { return p.user_id !== me.user_id; });
      persist();
      try { sessionStorage.setItem(UKEY, other.user_id); } catch (e) {}
      location.reload();
    };
    document.body.appendChild(b);
  });
})();
