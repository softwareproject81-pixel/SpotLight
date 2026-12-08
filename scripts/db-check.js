'use strict';
/**
 * npm run db:check: read-only check that the app account can reach the database
 * the way the app needs it. Uses the same pool as the app (src/db/pool.js).
 */
const { pool, ping } = require('../src/db/pool');

const TABLES = ['users', 'categories', 'destinations', 'reviews', 'bookmarks', 'location_submissions', 'sessions'];

async function main() {
  let failed = 0;
  const check = async (label, fn) => {
    try {
      const detail = await fn();
      console.log(`PASS  ${label}${detail !== undefined ? `: ${detail}` : ''}`);
    } catch (err) {
      failed += 1;
      console.log(`FAIL  ${label}: ${err.code || ''} ${err.message}`);
    }
  };

  await check('connect (SELECT 1)', async () => { await ping(); });
  await check('server version, session time zone, charset', async () => {
    const [[r]] = await pool.query('SELECT VERSION() AS v, @@session.time_zone AS tz, @@character_set_connection AS cs');
    return `${r.v}, ${r.tz}, ${r.cs}`;
  });
  for (const t of TABLES) {
    await check(`table ${t}`, async () => {
      const [[r]] = await pool.query(`SELECT COUNT(*) AS n FROM \`${t}\``);
      return `${r.n} rows`;
    });
  }
  await check('view v_destination_summary', async () => {
    const [rows] = await pool.query('SELECT destination_id, average_rating, review_count FROM v_destination_summary');
    return `${rows.length} rows`;
  });
  await check('categories seeded with ids 1-4', async () => {
    const [rows] = await pool.query('SELECT category_id FROM categories ORDER BY category_id');
    const ids = rows.map((r) => r.category_id).join(',');
    if (ids !== '1,2,3,4') throw new Error(`found ids [${ids}]`);
    return ids;
  });
  await check('keyword search pattern (MATCH on destinations, join view; G-1)', async () => {
    const [rows] = await pool.execute(
      `SELECT v.destination_id FROM destinations d
         JOIN v_destination_summary v ON v.destination_id = d.destination_id
        WHERE MATCH(d.destination_name, d.description) AGAINST (? IN BOOLEAN MODE)`,
      ['cafe*']
    );
    return `${rows.length} row(s) for "cafe*"`;
  });
  await check('app account has no CREATE right (expected)', async () => {
    const [grants] = await pool.query('SHOW GRANTS FOR CURRENT_USER()');
    const text = grants.map((g) => Object.values(g)[0]).join(' | ');
    if (/ALL PRIVILEGES|\bCREATE\b/.test(text)) throw new Error(`account is over-privileged: ${text}`);
    return text.replace(/IDENTIFIED BY .*/, '');
  });

  await pool.end();
  console.log(failed === 0 ? '\nAll database checks passed.' : `\n${failed} database check(s) failed.`);
  process.exit(failed === 0 ? 0 : 1);
}

main();
