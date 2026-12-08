'use strict';
// Child process for the production-cookie test: NODE_ENV=production is set by the parent.
const { startTestServer } = require('./testServer');

(async () => {
  const srv = await startTestServer();
  try {
    const res = await fetch(`${srv.base}/api/__test/session/login`, {
      method: 'POST', headers: { 'x-forwarded-proto': 'https' },
    });
    const sessionId = (await res.json()).sessionId;
    await srv.pool.execute('DELETE FROM sessions WHERE session_id = ?', [sessionId]);
    console.log(JSON.stringify({ setCookie: res.headers.get('set-cookie') }));
  } finally {
    await srv.stop();
  }
})().catch((err) => { console.error(err); process.exit(1); });
