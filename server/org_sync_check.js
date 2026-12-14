// Chạy thử đồng bộ cơ cấu tổ chức qua API thật (cổng 3098) rồi in kết quả kiểm tra.
const { spawn } = require('node:child_process');
const path = require('node:path');

const srv = spawn(process.execPath, [path.join(__dirname, 'index.js')], {
  env: { ...process.env, PORT: '3098' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
srv.stderr.on('data', (d) => process.stderr.write(d));

async function run() {
  const base = 'http://127.0.0.1:3098';
  const j = (r) => r.json();
  const login = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'Admin@123' }),
  }).then(j);
  const H = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json' };

  const sync = await fetch(`${base}/api/org/sync-now`, { method: 'POST', headers: H }).then(j);
  console.log('SYNC:', JSON.stringify(sync));

  const org = await fetch(`${base}/api/org`, { headers: H }).then(j);
  console.log('UNITS:', org.units.map((u) => `${u.code}:${u.name}(${u.leader_name})`).join(' | '));
  console.log('LOCATIONS:', org.locations.length);
  const withIndustry = org.locations.filter((l) => l.industry).length;
  const groups = org.locations.reduce((a, l) => ((a[l.group_ab || '-'] = (a[l.group_ab || '-'] || 0) + 1), a), {});
  console.log('WITH_INDUSTRY:', withIndustry, 'GROUPS:', JSON.stringify(groups));
  console.log('SAMPLE:', JSON.stringify(org.locations.find((l) => l.code_number === 'A0248619')));
  console.log('DUP:', JSON.stringify(org.locations.filter((l) => l.code_number.startsWith('A0307695')).map((l) => [l.code_number, l.location_name])));
  const notInSheet = org.locations.filter((l) => !l.industry).map((l) => `${l.code_number}:${l.location_name}`);
  console.log('NO_INDUSTRY(' + notInSheet.length + '):', notInSheet.join(', '));

  const dash = await fetch(`${base}/api/dashboard/exec-report`, { headers: H }).then(j);
  console.log('EXEC_KITCHENS:', dash.kitchenRows.length, 'BLOCKS:', dash.blocks.join(', '));
}

let started = false;
srv.stdout.on('data', async (chunk) => {
  process.stdout.write(chunk.toString());
  if (!started && chunk.toString().includes('listening')) {
    started = true;
    try {
      await run();
    } catch (e) {
      console.error('FAILED:', e);
      process.exitCode = 1;
    } finally {
      srv.kill();
    }
  }
});
setTimeout(() => {
  if (!started) {
    console.error('Server did not start');
    srv.kill();
    process.exit(1);
  }
}, 60000);
