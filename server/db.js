const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const { getTodayISO, shiftDateISO } = require('./utils/calculations');
const { MASTER_ORG_UNITS, MASTER_LOCATIONS } = require('./seed_master');

const bundledDbPath = path.join(__dirname, '..', 'data', 'meal_alerts.db');
let dbPath;
if (process.env.VERCEL) {
  dbPath = '/tmp/meal_alerts.db';
  try {
    if (!fs.existsSync(dbPath) && fs.existsSync(bundledDbPath)) {
      fs.copyFileSync(bundledDbPath, dbPath);
    }
  } catch {}
} else {
  dbPath = path.resolve(process.env.DB_PATH || bundledDbPath);
  try {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  } catch {}
}

const db = new DatabaseSync(dbPath);
try {
  db.exec(process.env.VERCEL ? 'PRAGMA journal_mode = DELETE;' : 'PRAGMA journal_mode = WAL;');
} catch {}
db.exec('PRAGMA foreign_keys = ON;');

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT DEFAULT '',
      role TEXT NOT NULL CHECK(role IN ('admin', 'block_manager', 'site_staff', 'viewer')),
      allowed_blocks TEXT NOT NULL DEFAULT '["*"]',
      allowed_locations TEXT NOT NULL DEFAULT '["*"]',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS locations (
      code_number TEXT PRIMARY KEY,
      location_name TEXT NOT NULL,
      operating_block TEXT NOT NULL,
      unit_price REAL NOT NULL DEFAULT 35000,
      profit_margin_pct REAL NOT NULL DEFAULT 15,
      planned_daily_meals INTEGER NOT NULL DEFAULT 0,
      planned_monthly_meals INTEGER NOT NULL DEFAULT 0,
      planned_monthly_revenue REAL NOT NULL DEFAULT 0,
      planned_monthly_profit REAL NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS daily_meals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code_number TEXT NOT NULL REFERENCES locations(code_number) ON DELETE CASCADE,
      date TEXT NOT NULL,
      actual_meals INTEGER NOT NULL DEFAULT 0,
      note TEXT DEFAULT '',
      updated_by TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE(code_number, date)
    );

    CREATE TABLE IF NOT EXISTS webhook_configs (
      id TEXT PRIMARY KEY,
      channel TEXT NOT NULL CHECK(channel IN ('zalo', 'kakaotalk', 'email')),
      name TEXT NOT NULL,
      webhook_url TEXT DEFAULT '',
      bot_token TEXT DEFAULT '',
      chat_id TEXT DEFAULT '',
      extra_json TEXT DEFAULT '{}',
      is_enabled INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS alert_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      channel TEXT NOT NULL,
      operating_block TEXT DEFAULT 'Tất cả',
      alert_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      message_text TEXT NOT NULL,
      response_detail TEXT DEFAULT '',
      triggered_by TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS org_units (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL UNIQUE,
      unit_type TEXT NOT NULL DEFAULT 'Ban' CHECK(unit_type IN ('Khối', 'Ban', 'Phòng')),
      sm_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      leader_name TEXT DEFAULT '',
      description TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS org_sync_config (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      sheet_url TEXT DEFAULT '',
      sheet_gid TEXT DEFAULT '0',
      auto_sync_enabled INTEGER NOT NULL DEFAULT 0,
      sync_interval_minutes INTEGER NOT NULL DEFAULT 30,
      last_sync_at TEXT DEFAULT '',
      last_sync_status TEXT DEFAULT '',
      last_sync_message TEXT DEFAULT ''
    );

    -- Kế hoạch theo ngày + Thực tế cùng ngày năm trước (nhập 1 lần / năm)
    CREATE TABLE IF NOT EXISTS daily_plans (
      code_number TEXT NOT NULL,
      date TEXT NOT NULL,
      plan_meals REAL,
      plan_revenue REAL,
      ly_meals REAL,
      ly_revenue REAL,
      updated_by TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      PRIMARY KEY (code_number, date)
    );
    CREATE INDEX IF NOT EXISTS idx_daily_plans_date ON daily_plans(date);
    CREATE INDEX IF NOT EXISTS idx_daily_meals_date ON daily_meals(date);

    -- Cấu hình đồng bộ Google Sheet cho Kế hoạch / Thực tế D-1
    CREATE TABLE IF NOT EXISTS data_sync_configs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      sheet_url TEXT DEFAULT '',
      auto_sync_enabled INTEGER NOT NULL DEFAULT 0,
      sync_interval_minutes INTEGER NOT NULL DEFAULT 60,
      recent_days INTEGER NOT NULL DEFAULT 0,
      last_sync_at TEXT DEFAULT '',
      last_sync_status TEXT DEFAULT '',
      last_sync_message TEXT DEFAULT ''
    );

    -- Dữ liệu Nhân sự & Giờ OT theo ngày (hỗ trợ giả lập + nạp Excel thật)
    CREATE TABLE IF NOT EXISTS daily_hr_ot (
      code_number TEXT NOT NULL REFERENCES locations(code_number) ON DELETE CASCADE,
      date TEXT NOT NULL,
      headcount REAL NOT NULL DEFAULT 0,
      ot_hours REAL NOT NULL DEFAULT 0,
      is_demo INTEGER NOT NULL DEFAULT 1,
      updated_by TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      PRIMARY KEY (code_number, date)
    );
    CREATE INDEX IF NOT EXISTS idx_daily_hr_ot_date ON daily_hr_ot(date);

    -- Kế hoạch giờ OT theo tháng cho từng bếp
    CREATE TABLE IF NOT EXISTS monthly_ot_plans (
      code_number TEXT NOT NULL REFERENCES locations(code_number) ON DELETE CASCADE,
      month TEXT NOT NULL,
      plan_ot_hours REAL NOT NULL DEFAULT 0,
      is_demo INTEGER NOT NULL DEFAULT 1,
      updated_by TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      PRIMARY KEY (code_number, month)
    );
    CREATE INDEX IF NOT EXISTS idx_monthly_ot_plans_month ON monthly_ot_plans(month);
  `);

  // Safe migration: actual revenue per day
  const mealCols = db.prepare('PRAGMA table_info(daily_meals)').all().map((c) => c.name);
  if (!mealCols.includes('actual_revenue')) {
    db.exec('ALTER TABLE daily_meals ADD COLUMN actual_revenue REAL;');
    db.exec(`
      UPDATE daily_meals
      SET actual_revenue = actual_meals * (SELECT unit_price FROM locations l WHERE l.code_number = daily_meals.code_number)
      WHERE actual_revenue IS NULL
    `);
  }
  if (!mealCols.includes('weeknum')) {
    db.exec('ALTER TABLE daily_meals ADD COLUMN weeknum INTEGER;');
  }

  // Safe migration for locations AM & Org columns
  const locCols = db.prepare('PRAGMA table_info(locations)').all().map((c) => c.name);
  if (!locCols.includes('am_user_id')) {
    db.exec('ALTER TABLE locations ADD COLUMN am_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;');
  }
  if (!locCols.includes('am_name')) {
    db.exec("ALTER TABLE locations ADD COLUMN am_name TEXT DEFAULT '';");
  }
  if (!locCols.includes('industry')) {
    db.exec("ALTER TABLE locations ADD COLUMN industry TEXT DEFAULT '';");
  }
  if (!locCols.includes('group_ab')) {
    db.exec("ALTER TABLE locations ADD COLUMN group_ab TEXT DEFAULT '';");
  }
  if (!locCols.includes('phone')) {
    db.exec("ALTER TABLE locations ADD COLUMN phone TEXT DEFAULT '';");
  }
  if (!locCols.includes('sm_name')) {
    db.exec("ALTER TABLE locations ADD COLUMN sm_name TEXT DEFAULT '';");
  }

  // Safe migration for 2-way Google Sheet sync (push webhook)
  const orgSyncCols = db.prepare('PRAGMA table_info(org_sync_config)').all().map((c) => c.name);
  if (!orgSyncCols.includes('push_webhook_url')) {
    db.exec("ALTER TABLE org_sync_config ADD COLUMN push_webhook_url TEXT DEFAULT '';");
  }
  if (!orgSyncCols.includes('auto_push_enabled')) {
    db.exec('ALTER TABLE org_sync_config ADD COLUMN auto_push_enabled INTEGER NOT NULL DEFAULT 1;');
  }
  if (!orgSyncCols.includes('last_push_at')) {
    db.exec("ALTER TABLE org_sync_config ADD COLUMN last_push_at TEXT DEFAULT '';");
  }
  if (!orgSyncCols.includes('last_push_status')) {
    db.exec("ALTER TABLE org_sync_config ADD COLUMN last_push_status TEXT DEFAULT '';");
  }
  if (!orgSyncCols.includes('last_push_message')) {
    db.exec("ALTER TABLE org_sync_config ADD COLUMN last_push_message TEXT DEFAULT '';");
  }
}

function seedData() {
  const userCount = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
  if (userCount === 0) {
    const insertUser = db.prepare(`
      INSERT INTO users (username, password_hash, full_name, email, role, allowed_blocks, allowed_locations)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    insertUser.run('admin', bcrypt.hashSync('Admin@123', 10), 'Quản trị viên Hệ thống', 'admin@company.vn', 'admin', '["*"]', '["*"]');
    insertUser.run('sm.hcm', bcrypt.hashSync('Manager@123', 10), 'Park kkochseul (SM HCM)', 'park@company.vn', 'block_manager', '["Chi nhánh HCM"]', '["*"]');
    insertUser.run('sm.fs1', bcrypt.hashSync('Manager@123', 10), 'Kim Eun Joo (SM FS1)', 'kimej@company.vn', 'block_manager', '["FS1"]', '["*"]');
    insertUser.run('sm.fs2', bcrypt.hashSync('Manager@123', 10), 'Lee Sung Jin (SM FS2)', 'leesj@company.vn', 'block_manager', '["FS2"]', '["*"]');
    insertUser.run('sm.fs3', bcrypt.hashSync('Manager@123', 10), 'Kim Jae Kyoung (SM FS3)', 'kimjk@company.vn', 'block_manager', '["FS3"]', '["*"]');
    insertUser.run('sm.fs4', bcrypt.hashSync('Manager@123', 10), 'Rhee Woo Jin (SM FS4)', 'rheewj@company.vn', 'block_manager', '["FS4"]', '["*"]');
    insertUser.run('sm.fs5', bcrypt.hashSync('Manager@123', 10), 'Nguyễn Thành Dũng (SM FS5)', 'dung.nt@company.vn', 'block_manager', '["FS5"]', '["*"]');
    insertUser.run('sm.pp', bcrypt.hashSync('Manager@123', 10), 'Kim Jung Taek (SM PP)', 'kimjt@company.vn', 'block_manager', '["PRODUCT PLANNING"]', '["*"]');
    insertUser.run('am.duc', bcrypt.hashSync('Staff@123', 10), 'Phạm Hồng Đức (AM HCM)', 'duc.ph@company.vn', 'site_staff', '["Chi nhánh HCM"]', '["A0248619","A0266654","A0231594","A0163601","A0303142"]');
    insertUser.run('viewer', bcrypt.hashSync('Viewer@123', 10), 'Ban Giám Đốc (Chỉ xem)', 'bgd@company.vn', 'viewer', '["*"]', '["*"]');
  }

  const locCount = db.prepare('SELECT COUNT(*) AS cnt FROM locations').get().cnt;
  if (locCount === 0) {
    const amDuc = db.prepare("SELECT id FROM users WHERE username = 'am.duc'").get();
    const insertLoc = db.prepare(`
      INSERT INTO locations (
        code_number, location_name, operating_block, unit_price, profit_margin_pct,
        planned_daily_meals, planned_monthly_meals, planned_monthly_revenue, planned_monthly_profit, am_user_id, am_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seededLocs = MASTER_LOCATIONS.map(([code, ban, name, amName], idx) => {
      const plannedDaily = 400 + ((idx * 137) % 1200);
      const unitPrice = 30000 + ((idx % 5) * 3000);
      const margin = 14 + (idx % 5);
      const monthlyMeals = plannedDaily * 26;
      const monthlyRev = monthlyMeals * unitPrice;
      const monthlyProfit = Math.round(monthlyRev * (margin / 100));
      const amUserId = amName === 'Phạm Hồng Đức' && amDuc ? amDuc.id : null;
      insertLoc.run(code, name, ban, unitPrice, margin, plannedDaily, monthlyMeals, monthlyRev, monthlyProfit, amUserId, amName);
      return { code_number: code, planned_daily_meals: plannedDaily, unit_price: unitPrice };
    });

    // Seed 14 days of daily actual meals ending YESTERDAY (D-1 logic)
    const today = getTodayISO();
    const insertMeal = db.prepare(`
      INSERT INTO daily_meals (code_number, date, actual_meals, actual_revenue, note, updated_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    for (let offset = -14; offset <= -1; offset++) {
      const dateStr = shiftDateISO(today, offset);
      seededLocs.forEach((loc, idx) => {
        let factor;
        if (offset === -1) {
          // Make ~15% of kitchens drop >= 3% on D-1 to trigger realistic alerts
          factor = idx % 7 === 0 ? 0.94 : idx % 11 === 0 ? 0.955 : 0.985 + ((idx % 5) * 0.01);
        } else {
          const wave = Math.sin((offset + 15) * (idx + 1) * 0.7);
          factor = 0.985 + wave * 0.032;
        }
        const actual = Math.round(loc.planned_daily_meals * factor);
        const note = offset === -1 && factor <= 0.97 ? 'Giảm ca sản xuất / nghỉ phép nhiều' : '';
        insertMeal.run(loc.code_number, dateStr, actual, actual * loc.unit_price, note, 'system_seed');
      });
    }
  }

  const webhookCount = db.prepare('SELECT COUNT(*) AS cnt FROM webhook_configs').get().cnt;
  if (webhookCount === 0) {
    const insertWh = db.prepare(`
      INSERT INTO webhook_configs (id, channel, name, webhook_url, bot_token, chat_id, extra_json, is_enabled)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertWh.run('zalo-default', 'zalo', 'Zalo Bot Cảnh báo Suất ăn', '', '', '', JSON.stringify({ mode: 'webhook' }), 1);
    insertWh.run('kakao-default', 'kakaotalk', 'KakaoTalk Work / OpenBuilder Bot', '', '', '', JSON.stringify({ mode: 'webhook' }), 0);
    insertWh.run('email-default', 'email', 'Email Báo cáo Tự động (SMTP)', '', '', '', JSON.stringify({ smtp_host: 'smtp.gmail.com', smtp_port: 587, recipients: 'ban-dieu-hanh@company.vn' }), 0);
  }

  const orgCount = db.prepare('SELECT COUNT(*) AS cnt FROM org_units').get().cnt;
  if (orgCount === 0) {
    const insertOrg = db.prepare(`
      INSERT INTO org_units (code, name, unit_type, sm_user_id, leader_name, description)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    for (const unit of MASTER_ORG_UNITS) {
      const sm = db.prepare('SELECT id FROM users WHERE username = ?').get(unit.sm_username);
      insertOrg.run(unit.code, unit.name, unit.unit_type, sm ? sm.id : null, unit.leader_name, unit.description);
    }
  }

  const defaultOrgSheetUrl = 'https://docs.google.com/spreadsheets/d/1fyWdPUONKfs5yzETBwuop6LmBpgHh2CGWh0Ns9q2bJ4/edit?usp=sharing';
  const syncRow = db.prepare('SELECT COUNT(*) AS cnt FROM org_sync_config').get().cnt;
  if (syncRow === 0) {
    db.prepare(`INSERT INTO org_sync_config (id, sheet_url, sheet_gid, auto_sync_enabled, sync_interval_minutes) VALUES (1, ?, '0', 1, 30)`).run(defaultOrgSheetUrl);
  } else {
    db.prepare("UPDATE org_sync_config SET sheet_url = ? WHERE id = 1 AND (sheet_url IS NULL OR sheet_url = '')").run(defaultOrgSheetUrl);
  }

  const dataSyncInsert = db.prepare(`
    INSERT OR IGNORE INTO data_sync_configs (id, name, sync_interval_minutes, recent_days)
    VALUES (?, ?, ?, ?)
  `);
  dataSyncInsert.run('unified', 'Đồng bộ Tổng hợp (1 File Google Sheet nhiều sheet)', 60, 7);
  dataSyncInsert.run('plan', 'Kế hoạch & Thực tế năm trước (theo ngày)', 1440, 0);
  dataSyncInsert.run('actual', 'Thực tế suất ăn & doanh thu D-1', 60, 7);
  dataSyncInsert.run('standards', 'Danh mục Bếp (Đơn giá & Tỷ suất LN)', 1440, 0);

  // Migrate first existing non-empty sheet_url to 'unified' if 'unified' is still empty
  const unifiedCfg = db.prepare("SELECT sheet_url FROM data_sync_configs WHERE id = 'unified'").get();
  if (unifiedCfg && !unifiedCfg.sheet_url) {
    const existing = db
      .prepare("SELECT sheet_url, auto_sync_enabled, sync_interval_minutes FROM data_sync_configs WHERE id IN ('hr_ot', 'actual', 'plan', 'standards') AND sheet_url != '' LIMIT 1")
      .get();
    if (existing) {
      db.prepare("UPDATE data_sync_configs SET sheet_url = ?, auto_sync_enabled = ?, sync_interval_minutes = ? WHERE id = 'unified'")
        .run(existing.sheet_url, existing.auto_sync_enabled, existing.sync_interval_minutes);
    }
  }

  // Demo plan data: previous month + current month, plan = default daily plan, LY = ±7%
  const planCount = db.prepare('SELECT COUNT(*) AS cnt FROM daily_plans').get().cnt;
  if (planCount === 0) {
    const locs = db.prepare('SELECT code_number, planned_daily_meals, unit_price FROM locations WHERE is_active = 1').all();
    const today = getTodayISO();
    const [y, m] = today.split('-').map(Number);
    const prevFirst = m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, '0')}-01`;
    const lastDay = new Date(y, m, 0).getDate();
    const curLast = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

    const insertPlan = db.prepare(`
      INSERT INTO daily_plans (code_number, date, plan_meals, plan_revenue, ly_meals, ly_revenue, updated_by)
      VALUES (?, ?, ?, ?, ?, ?, 'system_seed')
    `);
    db.exec('BEGIN');
    try {
      locs.forEach((loc, idx) => {
        let d = prevFirst;
        let dayIdx = 0;
        while (d <= curLast) {
          const planMeals = loc.planned_daily_meals;
          const lyFactor = 0.93 + (((idx * 7 + dayIdx * 3) % 15) / 100);
          const lyMeals = Math.round(planMeals * lyFactor);
          insertPlan.run(
            loc.code_number,
            d,
            planMeals,
            planMeals * loc.unit_price,
            lyMeals,
            Math.round(lyMeals * loc.unit_price * 0.95)
          );
          d = shiftDateISO(d, 1);
          dayIdx++;
        }
      });
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  // Migrate any 2025-MM-DD rows in daily_plans into 2026-MM-DD ly_meals / ly_revenue
  const old2025 = db.prepare("SELECT * FROM daily_plans WHERE date LIKE '2025-%'").all();
  if (old2025.length > 0) {
    const migrateStmt = db.prepare(`
      INSERT INTO daily_plans (code_number, date, ly_meals, ly_revenue, updated_by, updated_at)
      VALUES (?, ?, ?, ?, ?, datetime('now', 'localtime'))
      ON CONFLICT(code_number, date) DO UPDATE SET
        ly_meals = COALESCE(excluded.ly_meals, daily_plans.ly_meals),
        ly_revenue = COALESCE(excluded.ly_revenue, daily_plans.ly_revenue),
        updated_by = excluded.updated_by,
        updated_at = datetime('now', 'localtime')
    `);
    db.exec('BEGIN');
    try {
      for (const r of old2025) {
        const date2026 = `2026${r.date.slice(4)}`;
        const lyM = r.ly_meals !== null ? r.ly_meals : r.plan_meals;
        const lyR = r.ly_revenue !== null ? r.ly_revenue : r.plan_revenue;
        migrateStmt.run(r.code_number, date2026, lyM, lyR, r.updated_by || 'migrated_2025');
      }
      db.exec("DELETE FROM daily_plans WHERE date LIKE '2025-%'");
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
    }
  }

  seedHrOtDemoData();
}

function stableHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seedHrOtDemoData() {
  const hrCount = db.prepare('SELECT COUNT(*) AS cnt FROM daily_hr_ot').get().cnt;
  if (hrCount === 0) {
    const mealRows = db
      .prepare(`
        SELECT m.code_number, m.date, m.actual_meals
        FROM daily_meals m
        JOIN locations l ON l.code_number = m.code_number
        WHERE l.is_active = 1
        ORDER BY m.code_number, m.date
      `)
      .all();

    if (mealRows.length > 0) {
      // Compute baseline weekday average meals per site to make headcount sticky & realistic
      const siteAvgMap = new Map();
      for (const r of mealRows) {
        if (r.actual_meals <= 0) continue;
        const dow = new Date(`${r.date}T00:00:00Z`).getUTCDay();
        if (dow >= 1 && dow <= 5) {
          const cur = siteAvgMap.get(r.code_number) || { sum: 0, cnt: 0 };
          cur.sum += r.actual_meals;
          cur.cnt += 1;
          siteAvgMap.set(r.code_number, cur);
        }
      }

      const insertHr = db.prepare(`
        INSERT OR IGNORE INTO daily_hr_ot (code_number, date, headcount, ot_hours, is_demo, updated_by)
        VALUES (?, ?, ?, ?, 1, 'system_seed')
      `);

      db.exec('BEGIN');
      try {
        for (const r of mealRows) {
          const meals = Number(r.actual_meals) || 0;
          if (meals <= 0) {
            insertHr.run(r.code_number, r.date, 0, 0);
            continue;
          }
          const siteH = stableHash(r.code_number);
          const dayH = stableHash(`${r.code_number}:${r.date}`);
          const dow = new Date(`${r.date}T00:00:00Z`).getUTCDay(); // 0=Sun, 6=Sat

          // Base site efficiency around 9.0 - 9.7 meals/person/day
          const baseEff = 9.0 + ((siteH % 8) * 0.1);
          const avgObj = siteAvgMap.get(r.code_number);
          const siteBaseMeals = avgObj && avgObj.cnt > 0 ? avgObj.sum / avgObj.cnt : meals;

          // Make headcount partially sticky (65% site baseline + 35% daily meals) so drops in meals realistically affect efficiency
          const blendedMeals = dow >= 1 && dow <= 5 ? (siteBaseMeals * 0.55 + meals * 0.45) : meals;
          const staffJitter = 0.96 + ((dayH % 9) * 0.01); // 0.96 .. 1.04
          const headcount = Math.max(1, Math.round((blendedMeals / baseEff) * staffJitter));

          // OT hours per staff depends on weekday vs Sat vs Sun
          let otPerStaff;
          if (dow === 6) {
            otPerStaff = 0.72 + (((dayH >>> 4) % 35) * 0.01); // Sat: 0.72 - 1.06 hrs/staff
          } else if (dow === 0) {
            otPerStaff = 0.42 + (((dayH >>> 4) % 26) * 0.01); // Sun: 0.42 - 0.67 hrs/staff
          } else {
            otPerStaff = 0.48 + (((dayH >>> 4) % 28) * 0.01); // Weekday: 0.48 - 0.75 hrs/staff
          }
          const otHours = Math.round(headcount * otPerStaff * 10) / 10;

          insertHr.run(r.code_number, r.date, headcount, otHours);
        }
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    }
  }

  const planCount = db.prepare('SELECT COUNT(*) AS cnt FROM monthly_ot_plans').get().cnt;
  if (planCount === 0) {
    const monthlyRows = db
      .prepare(`
        SELECT code_number, substr(date, 1, 7) AS month,
               SUM(ot_hours) AS total_ot,
               COUNT(*) AS days_with_data
        FROM daily_hr_ot
        GROUP BY code_number, substr(date, 1, 7)
        ORDER BY code_number, month
      `)
      .all();

    if (monthlyRows.length > 0) {
      const insertPlan = db.prepare(`
        INSERT OR IGNORE INTO monthly_ot_plans (code_number, month, plan_ot_hours, is_demo, updated_by)
        VALUES (?, ?, ?, 1, 'system_seed')
      `);

      // Also track previous month full total per site to estimate partial latest month plan realistically
      const siteMonthTotals = new Map();
      for (const r of monthlyRows) {
        siteMonthTotals.set(`${r.code_number}:${r.month}`, Number(r.total_ot) || 0);
      }

      db.exec('BEGIN');
      try {
        for (const r of monthlyRows) {
          const [y, m] = r.month.split('-').map(Number);
          const daysInMonth = new Date(y, m, 0).getDate();
          const daysWithData = Math.max(1, Number(r.days_with_data) || 1);
          const projectedFull = daysWithData < daysInMonth - 2
            ? (Number(r.total_ot) / daysWithData) * daysInMonth
            : Number(r.total_ot);

          const h = stableHash(`${r.code_number}:plan`);
          const bucket = h % 20;
          let factor;
          if (bucket === 0) {
            // ~5% sites: plan 11-13% lower -> Vượt nghiêm trọng (>10%)
            factor = 0.87 + ((h % 3) * 0.01);
          } else if (bucket <= 5) {
            // ~25% sites: plan 2-8% lower -> Vượt kế hoạch (0-10%)
            factor = 0.92 + ((h % 6) * 0.01);
          } else {
            // ~70% sites: plan 1-14% higher -> Trong kế hoạch
            factor = 1.01 + ((h % 14) * 0.01);
          }
          const planOt = Math.round(projectedFull * factor);
          insertPlan.run(r.code_number, r.month, planOt);
        }
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    }
  }
}

initSchema();
seedData();

module.exports = { db, seedHrOtDemoData };
