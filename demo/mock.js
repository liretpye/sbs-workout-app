// Offline backend for the prototype: answers the app's Supabase calls from
// in-memory sample data, and signs the app in with a placeholder session.
(function () {
  var db = JSON.parse(JSON.stringify(window.__DEMO_DATA__));
  var nextId = 100000;
  try {
    localStorage.setItem('sb-nyztolzbtfsphbhyjpnv-auth-token', JSON.stringify({
      access_token: 'demo.eyJzdWIiOiJkZW1vIn0.demo', refresh_token: 'demo', token_type: 'bearer', expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 86400 * 365,
      user: { id: 'demo', aud: 'authenticated', role: 'authenticated', user_metadata: { user_name: 'prototype' }, app_metadata: {} },
    }));
  } catch (e) {}
  var realFetch = window.fetch.bind(window);
  function json(body, status) {
    return Promise.resolve(new Response(JSON.stringify(body), { status: status || 200, headers: { 'Content-Type': 'application/json' } }));
  }
  function matchesConflict(a, b, keys) { return keys.every(function (k) { return a[k] === b[k]; }); }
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
    var idq = u.searchParams.get('id');
    var id = idq ? Number(idq.replace('eq.', '')) : null;
    var body = init.body ? JSON.parse(init.body) : null;
    var res = [];
    if (method === 'GET') res = id ? rows.filter(function (r) { return r.id === id; }) : rows;
    else if (method === 'PATCH') res = rows.filter(function (r) { return r.id === id; }).map(function (r) { return Object.assign(r, body); });
    else if (method === 'DELETE') { db[table] = rows.filter(function (r) { return r.id !== id; }); res = []; }
    else if (method === 'POST') {
      var conflict = u.searchParams.get('on_conflict');
      var items = Array.isArray(body) ? body : [body];
      res = items.map(function (item) {
        var hit = conflict ? rows.find(function (r) { return matchesConflict(r, item, conflict.split(',')); }) : null;
        if (hit) return Object.assign(hit, item);
        var row = Object.assign({ id: nextId++ }, item);
        rows.push(row);
        return row;
      });
    }
    return json(single ? res[0] : res);
  };
})();
