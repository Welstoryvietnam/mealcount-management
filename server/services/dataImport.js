const ExcelJS = require('exceljs');
const { db } = require('../db');
const { canAccessLocation } = require('../auth');
const { pick, hasAnyColumn, toISODate, toNumber, fetchGoogleSheetRecords, readWorkbookSheets, extractSheetsFromWorkbook } = require('../utils/importer');
const { getTodayISO, shiftDateISO } = require('../utils/calculations');

const COLS = {
  code: ['code_number', 'mã bếp', 'ma_bep', 'ma bep', 'code', 'mã địa điểm', 'ma_dia_diem'],
  date: ['date', 'ngày', 'ngay'],
  metric: ['metric', 'chỉ tiêu', 'chi_tieu', 'chi tieu', 'loại chỉ tiêu', 'loai_chi_tieu', 'loại', 'loai', 'type'],
  planMeals: ['plan_meals', 'kh suất ăn', 'kh_suat_an', 'kế hoạch suất ăn', 'ke_hoach_suat_an'],
  planRevenue: ['plan_revenue', 'kh doanh thu', 'kh_doanh_thu', 'kế hoạch doanh thu', 'ke_hoach_doanh_thu'],
  lyMeals: ['ly_meals', 'suất ăn năm trước', 'suat_an_nam_truoc', 'tt suất ăn năm trước', 'thực tế suất ăn năm trước'],
  lyRevenue: ['ly_revenue', 'doanh thu năm trước', 'doanh_thu_nam_truoc', 'tt doanh thu năm trước', 'thực tế doanh thu năm trước'],
  actualMeals: ['actual_meals', 'suất ăn thực tế', 'suat_an_thuc_te', 'thực tế suất ăn', 'tt suất ăn'],
  actualRevenue: ['actual_revenue', 'doanh thu thực tế', 'doanh_thu_thuc_te', 'thực tế doanh thu', 'tt doanh thu'],
  note: ['note', 'ghi chú', 'ghi_chu'],
  locationName: ['location_name', 'tên bếp', 'ten_bep', 'ten bep', 'tên địa điểm', 'ten_dia_diem', 'site'],
  operatingBlock: ['operating_block', 'ban', 'khối', 'khoi', 'block', 'khối / ban', 'khoi / ban'],
  unitPrice: ['unit_price', 'đơn giá', 'don_gia', 'don gia'],
  profitMarginPct: ['profit_margin_pct', 'tỷ suất ln', 'ty_suat_ln', 'tỷ suất lợi nhuận', 'ty_suat_loi_nhuan', 'margin'],
  plannedDailyMeals: ['planned_daily_meals', 'suất/ngày', 'suat/ngay', 'kh suất/ngày', 'ke_hoach_ngay'],
  plannedMonthlyMeals: ['planned_monthly_meals', 'suất/tháng', 'suat/thang', 'kh suất/tháng', 'ke_hoach_thang'],
  plannedMonthlyRevenue: ['planned_monthly_revenue', 'dt/tháng', 'doanh thu/tháng', 'kh doanh thu/tháng'],
  plannedMonthlyProfit: ['planned_monthly_profit', 'ln/tháng', 'lợi nhuận/tháng', 'kh lợi nhuận/tháng'],
};

const SYSTEM_USER = { username: 'gsheet_sync', role: 'admin', allowed_blocks: ['*'], allowed_locations: ['*'] };

function getLocationLookup() {
  return new Map(db.prepare('SELECT * FROM locations WHERE is_active = 1').all().map((l) => [l.code_number, l]));
}

function resolvePlanMetric(rawMetric, sheetName = '') {
  const s = `${rawMetric || ''} ${sheetName || ''}`.toLowerCase();
  const isLy = /nt_|namtruoc|năm trước|nam_truoc|\bly\b|last_year/.test(s);
  const isRev = /doanhthu|doanh thu|doanh_thu|revenue|\brev\b|\bdt\b/.test(s);
  if (isLy && isRev) return 'lyRevenue';
  if (isLy) return 'lyMeals';
  if (isRev) return 'planRevenue';
  return 'planMeals';
}

function resolveActualMetric(rawMetric, sheetName = '') {
  const s = `${rawMetric || ''} ${sheetName || ''}`.toLowerCase();
  if (/doanhthu|doanh thu|doanh_thu|revenue|\brev\b|\bdt\b/.test(s)) return 'actualRevenue';
  return 'actualMeals';
}

function detectDateColumns(headers, fallbackMonth = '') {
  const dateCols = [];
  for (const h of headers) {
    if (COLS.code.includes(h) || COLS.metric.includes(h) || COLS.date.includes(h)) continue;
    if (/tổng|tong|total|sum|location|tên|ten|ban|block|note|ghi chú/.test(h)) continue;
    const iso = toISODate(h, fallbackMonth);
    if (iso) dateCols.push({ header: h, date: iso });
  }
  return dateCols;
}

/**
 * If importing Last-Year (lyMeals / lyRevenue) with last year's date header (e.g. 2025-11-01),
 * map it to the comparison date in the current/plan year (e.g. 2026-11-01).
 */
function alignLyDate(dateStr, targetPlanYear) {
  const y = Number(dateStr.slice(0, 4));
  if (y === targetPlanYear - 1) {
    const rest = dateStr.slice(4); // -MM-DD
    if (rest === '-02-29') return `${targetPlanYear}-02-28`;
    return `${targetPlanYear}${rest}`;
  }
  return dateStr;
}

/**
 * Normalize one or multiple sheets (Wide matrix OR Long rows) into a Map<"code|date", {planMeals, planRevenue, lyMeals, lyRevenue}>
 */
function importPlanRecords(input, user, { fallbackMonth = '', maxErrors = 20 } = {}) {
  const sheets = Array.isArray(input) ? input : [input];
  const locs = getLocationLookup();
  const targetPlanYear = /^\d{4}/.test(fallbackMonth)
    ? Number(fallbackMonth.slice(0, 4))
    : Number(getTodayISO().slice(0, 4));

  const merged = new Map(); // key: `${code}|${date}` -> { code, date, planMeals, planRevenue, lyMeals, lyRevenue }
  const errors = [];
  const unauthorized = new Set();
  const unknown = new Set();
  const months = new Set();

  const touch = (code, date) => {
    const key = `${code}|${date}`;
    if (!merged.has(key)) {
      merged.set(key, { code, date, planMeals: null, planRevenue: null, lyMeals: null, lyRevenue: null });
    }
    return merged.get(key);
  };

  for (const sheet of sheets) {
    const { sheetName = '', headers = [], records = [] } = sheet || {};
    if (!headers.length || !records.length) continue;
    if (!hasAnyColumn(headers, COLS.code)) continue;

    const dateCols = detectDateColumns(headers, fallbackMonth);

    if (dateCols.length > 0) {
      // Wide matrix format (each day is 1 column)
      for (const r of records) {
        const code = String(pick(r, COLS.code) ?? '').trim();
        if (!code) continue;
        const loc = locs.get(code);
        if (!loc) {
          unknown.add(code);
          continue;
        }
        if (!canAccessLocation(user, loc)) {
          unauthorized.add(code);
          continue;
        }
        const rowMetric = pick(r, COLS.metric);
        const baseField = resolvePlanMetric(rowMetric, sheetName);

        for (const dc of dateCols) {
          const num = toNumber(r[dc.header]);
          if (num === null) continue;
          const isPrevYearCol = Number(dc.date.slice(0, 4)) === targetPlanYear - 1;
          const targetField = isPrevYearCol
            ? baseField === 'planRevenue' || baseField === 'lyRevenue'
              ? 'lyRevenue'
              : 'lyMeals'
            : baseField;
          const isLyField = targetField === 'lyMeals' || targetField === 'lyRevenue';
          const mappedDate = isLyField ? alignLyDate(dc.date, targetPlanYear) : dc.date;
          const entry = touch(code, mappedDate);
          entry[targetField] = num;
          months.add(mappedDate.slice(0, 7));
        }
      }
    } else if (hasAnyColumn(headers, COLS.date)) {
      // Long format (each day is 1 row)
      const valueCols = ['planMeals', 'planRevenue', 'lyMeals', 'lyRevenue'];
      records.forEach((r, i) => {
        const code = String(pick(r, COLS.code) ?? '').trim();
        if (!code) return;
        const date = toISODate(pick(r, COLS.date), fallbackMonth);
        if (!date) {
          if (errors.length < maxErrors) errors.push(`${sheetName} dòng ${i + 2}: ngày không hợp lệ`);
          return;
        }
        const loc = locs.get(code);
        if (!loc) return unknown.add(code);
        if (!canAccessLocation(user, loc)) return unauthorized.add(code);

        const entry = touch(code, date);
        let anyVal = false;
        for (const k of valueCols) {
          const v = toNumber(pick(r, COLS[k]));
          if (v !== null) {
            entry[k] = v;
            anyVal = true;
          }
        }
        if (anyVal) months.add(date.slice(0, 7));
      });
    }
  }

  if (merged.size === 0 && unknown.size === 0 && unauthorized.size === 0) {
    throw new Error(
      'Không tìm thấy dữ liệu hợp lệ. File cần cột Mã bếp (code_number) và các cột Ngày (VD: 2026-11-01, 2026-11-02... hoặc cột date).'
    );
  }

  const upsert = db.prepare(`
    INSERT INTO daily_plans (code_number, date, plan_meals, plan_revenue, ly_meals, ly_revenue, updated_by, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))
    ON CONFLICT(code_number, date) DO UPDATE SET
      plan_meals = COALESCE(excluded.plan_meals, daily_plans.plan_meals),
      plan_revenue = COALESCE(excluded.plan_revenue, daily_plans.plan_revenue),
      ly_meals = COALESCE(excluded.ly_meals, daily_plans.ly_meals),
      ly_revenue = COALESCE(excluded.ly_revenue, daily_plans.ly_revenue),
      updated_by = excluded.updated_by,
      updated_at = datetime('now', 'localtime')
  `);

  let count = 0;
  db.exec('BEGIN');
  try {
    for (const item of merged.values()) {
      if (item.planMeals === null && item.planRevenue === null && item.lyMeals === null && item.lyRevenue === null) {
        continue;
      }
      upsert.run(
        item.code,
        item.date,
        item.planMeals,
        item.planRevenue,
        item.lyMeals,
        item.lyRevenue,
        user.username
      );
      count++;
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }

  return {
    count,
    months: [...months].sort(),
    unknownCodes: [...unknown],
    unauthorizedCodes: [...unauthorized],
    errors,
    message: `Đã cập nhật ${count.toLocaleString('vi-VN')} ô dữ liệu kế hoạch/năm trước (theo ngày)${
      months.size ? ` — tháng: ${[...months].sort().join(', ')}` : ''
    }.`,
  };
}

/**
 * Import actual D-1 records from Wide Matrix (columns = dates) OR Long rows.
 */
function importActualRecords(input, user, { fallbackDate, fallbackMonth = '', recentDays = 0, maxErrors = 20 } = {}) {
  const sheets = Array.isArray(input) ? input : [input];
  const locs = getLocationLookup();
  const targetPlanYear = /^\d{4}/.test(fallbackMonth)
    ? Number(fallbackMonth.slice(0, 4))
    : Number(getTodayISO().slice(0, 4));
  const today = getTodayISO();
  const minDate = recentDays > 0 ? shiftDateISO(today, -recentDays) : '0000-00-00';

  const merged = new Map(); // key `${code}|${date}` -> { code, date, actualMeals, actualRevenue, note }
  let skippedOld = 0;
  let skippedFuture = 0;
  const errors = [];
  const unauthorized = new Set();
  const unknown = new Set();

  const touch = (code, date) => {
    const key = `${code}|${date}`;
    if (!merged.has(key)) {
      merged.set(key, { code, date, actualMeals: null, actualRevenue: null, note: '' });
    }
    return merged.get(key);
  };

  for (const sheet of sheets) {
    const { sheetName = '', headers = [], records = [] } = sheet || {};
    if (!headers.length || !records.length) continue;
    if (!hasAnyColumn(headers, COLS.code)) continue;

    const dateCols = detectDateColumns(headers, fallbackMonth || (fallbackDate ? fallbackDate.slice(0, 7) : ''));

    if (dateCols.length > 0) {
      // Wide matrix format (each day is 1 column)
      for (const r of records) {
        const code = String(pick(r, COLS.code) ?? '').trim();
        if (!code) continue;
        const loc = locs.get(code);
        if (!loc) {
          unknown.add(code);
          continue;
        }
        if (!canAccessLocation(user, loc)) {
          unauthorized.add(code);
          continue;
        }
        const targetField = resolveActualMetric(pick(r, COLS.metric), sheetName);

        for (const dc of dateCols) {
          const num = toNumber(r[dc.header]);
          if (num === null) continue;
          if (dc.date >= today) {
            skippedFuture++;
            continue;
          }
          if (dc.date < minDate) {
            skippedOld++;
            continue;
          }
          const entry = touch(code, dc.date);
          entry[targetField] = num;
        }
      }
    } else if (hasAnyColumn(headers, COLS.actualMeals)) {
      // Long format
      records.forEach((r, i) => {
        const code = String(pick(r, COLS.code) ?? '').trim();
        if (!code) return;
        const rawDate = pick(r, COLS.date);
        const date = rawDate !== undefined ? toISODate(rawDate, fallbackMonth) : fallbackDate;
        if (!date) {
          if (errors.length < maxErrors) errors.push(`Dòng ${i + 2}: ngày không hợp lệ`);
          return;
        }
        if (date >= today) return skippedFuture++;
        if (date < minDate) return skippedOld++;

        const meals = toNumber(pick(r, COLS.actualMeals));
        if (meals === null) return;
        const loc = locs.get(code);
        if (!loc) return unknown.add(code);
        if (!canAccessLocation(user, loc)) return unauthorized.add(code);

        const entry = touch(code, date);
        entry.actualMeals = Math.max(0, Math.round(meals));
        const rev = toNumber(pick(r, COLS.actualRevenue));
        if (rev !== null) entry.actualRevenue = rev;
        const note = String(pick(r, COLS.note) ?? '').trim();
        if (note) entry.note = note;
      });
    }
  }

  if (merged.size === 0 && skippedFuture === 0 && skippedOld === 0 && unknown.size === 0) {
    throw new Error('Không tìm thấy dữ liệu thực tế hợp lệ (cần cột code_number và các cột ngày hoặc cột actual_meals).');
  }

  const upsertMeals = db.prepare(`
    INSERT INTO daily_meals (code_number, date, actual_meals, actual_revenue, note, updated_by, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))
    ON CONFLICT(code_number, date) DO UPDATE SET
      actual_meals = COALESCE(excluded.actual_meals, daily_meals.actual_meals),
      actual_revenue = COALESCE(excluded.actual_revenue, daily_meals.actual_revenue),
      note = CASE WHEN excluded.note != '' THEN excluded.note ELSE daily_meals.note END,
      updated_by = excluded.updated_by,
      updated_at = datetime('now', 'localtime')
  `);

  const updateRevOnly = db.prepare(`
    UPDATE daily_meals SET actual_revenue = ?, updated_by = ?, updated_at = datetime('now', 'localtime')
    WHERE code_number = ? AND date = ?
  `);

  let count = 0;
  db.exec('BEGIN');
  try {
    for (const item of merged.values()) {
      if (item.actualMeals !== null) {
        upsertMeals.run(
          item.code,
          item.date,
          Math.max(0, Math.round(item.actualMeals)),
          item.actualRevenue,
          item.note,
          user.username
        );
        count++;
      } else if (item.actualRevenue !== null) {
        updateRevOnly.run(item.actualRevenue, user.username, item.code, item.date);
        count++;
      }
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }

  const extra = [];
  if (skippedFuture) extra.push(`bỏ qua ${skippedFuture} ô ngày hôm nay/tương lai (D-1)`);
  if (skippedOld) extra.push(`bỏ qua ${skippedOld} ô cũ hơn ${recentDays} ngày`);
  return {
    count,
    unknownCodes: [...unknown],
    unauthorizedCodes: [...unauthorized],
    errors,
    message: `Đã cập nhật ${count.toLocaleString('vi-VN')} bếp×ngày thực tế${extra.length ? ` (${extra.join('; ')})` : ''}.`,
  };
}

function importStandardsRecords(input, user = SYSTEM_USER) {
  const sheets = Array.isArray(input) ? input : [input];
  const sheet = sheets.find((s) => s && s.headers && s.headers.length > 0);
  if (!sheet) {
    throw new Error('File Excel hoặc Google Sheet không có sheet dữ liệu.');
  }

  const { headers, records } = sheet;
  if (
    !hasAnyColumn(headers, COLS.code) ||
    !hasAnyColumn(headers, COLS.locationName) ||
    !hasAnyColumn(headers, COLS.operatingBlock)
  ) {
    throw new Error('Dữ liệu thiếu cột bắt buộc: code_number, location_name, operating_block.');
  }

  const upsert = db.prepare(`
    INSERT INTO locations (
      code_number, location_name, operating_block, unit_price, profit_margin_pct,
      planned_daily_meals, planned_monthly_meals, planned_monthly_revenue, planned_monthly_profit, is_active, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now', 'localtime'))
    ON CONFLICT(code_number) DO UPDATE SET
      location_name = excluded.location_name,
      operating_block = excluded.operating_block,
      unit_price = excluded.unit_price,
      profit_margin_pct = excluded.profit_margin_pct,
      planned_daily_meals = excluded.planned_daily_meals,
      planned_monthly_meals = excluded.planned_monthly_meals,
      planned_monthly_revenue = excluded.planned_monthly_revenue,
      planned_monthly_profit = excluded.planned_monthly_profit,
      is_active = 1,
      updated_at = datetime('now', 'localtime')
  `);

  let count = 0;
  const skipped = [];

  db.exec('BEGIN');
  try {
    for (const rec of records) {
      const code = String(pick(rec, COLS.code) ?? '').trim();
      const name = String(pick(rec, COLS.locationName) ?? '').trim();
      const block = String(pick(rec, COLS.operatingBlock) ?? '').trim();
      if (!code || !name || !block) continue;

      if (!canAccessLocation(user, { code_number: code, operating_block: block })) {
        skipped.push(code);
        continue;
      }

      const rawPrice = pick(rec, COLS.unitPrice);
      const rawMargin = pick(rec, COLS.profitMarginPct);
      const price = (rawPrice !== undefined ? toNumber(rawPrice) : 35000) || 0;
      const margin = (rawMargin !== undefined ? toNumber(rawMargin) : 15) || 0;
      const daily = toNumber(pick(rec, COLS.plannedDailyMeals)) || 0;
      const monthlyMeals = toNumber(pick(rec, COLS.plannedMonthlyMeals)) || daily * 26;
      const monthlyRev = toNumber(pick(rec, COLS.plannedMonthlyRevenue)) || monthlyMeals * price;
      const monthlyProfit = toNumber(pick(rec, COLS.plannedMonthlyProfit)) || Math.round(monthlyRev * (margin / 100));

      upsert.run(code, name, block, price, margin, daily, monthlyMeals, monthlyRev, monthlyProfit);
      count++;
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }

  return {
    message: `Đã cập nhật ${count} địa điểm tiêu chuẩn.`,
    updatedCount: count,
    skippedUnauthorized: skipped,
  };
}

function setSyncStatus(id, status, message) {
  db.prepare(`
    UPDATE data_sync_configs
    SET last_sync_at = datetime('now', 'localtime'), last_sync_status = ?, last_sync_message = ?
    WHERE id = ?
  `).run(status, message, id);
}

async function fetchGoogleSheetXlsxBuffer(sheetUrl) {
  const raw = String(sheetUrl || '').trim();
  if (!raw) throw new Error('Chưa cấu hình URL Google Sheet.');
  const match = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!match) {
    throw new Error('Link Google Sheet không hợp lệ. Vui lòng dán link dạng https://docs.google.com/spreadsheets/d/...');
  }
  const xlsxUrl = `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=xlsx`;
  const resp = await fetch(xlsxUrl, { redirect: 'follow', signal: AbortSignal.timeout(45000) });
  if (!resp.ok) {
    throw new Error(`Không tải được Google Sheet (HTTP ${resp.status}). Hãy bật chia sẻ "Bất kỳ ai có đường liên kết đều có thể xem".`);
  }
  const contentType = resp.headers.get('content-type') || '';
  if (contentType.includes('text/html')) {
    throw new Error('Google Sheet đang ở chế độ riêng tư (trả về trang đăng nhập). Vui lòng bật quyền "Anyone with the link can view".');
  }
  return Buffer.from(await resp.arrayBuffer());
}

async function syncUnifiedGoogleSheet(sheetUrl, user = SYSTEM_USER, { defaultMonth = '', recentDays = 0 } = {}) {
  const buf = await fetchGoogleSheetXlsxBuffer(sheetUrl);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);

  const targetMonth = defaultMonth || getTodayISO().slice(0, 7);
  const summaryParts = [];
  let hrOtStats = null;

  // 1. Process Master / Daily / OT_Plan / NhanSu / GioOT via hrOtExcel
  const { importHrOtWorkbook, formatImportSummary } = require('./hrOtExcel');
  try {
    hrOtStats = await importHrOtWorkbook(wb, user.username || 'gsheet_sync', targetMonth);
    if (hrOtStats && hrOtStats.sheetsProcessed && hrOtStats.sheetsProcessed.length > 0) {
      summaryParts.push(formatImportSummary(hrOtStats));
    }
  } catch (err) {
    if (!/Không nhận diện được sheet/i.test(err.message)) throw err;
  }

  // 2. Process additional sheets (Standards / Plan / Actual) from the same parsed workbook
  const sheets = extractSheetsFromWorkbook(wb);

  const standardsSheets = sheets.filter((s) => {
    const name = s.sheetName.toLowerCase();
    if (/standard|danh_muc|danh muc|danh mục|tieu_chuan|tiêu chuẩn/.test(name)) return true;
    // Also enrich unit_price / profit_margin_pct if Master sheet includes them
    if (/master/.test(name) && hasAnyColumn(s.headers, COLS.unitPrice)) return true;
    return false;
  });
  if (standardsSheets.length > 0) {
    const stdRes = importStandardsRecords(standardsSheets, user);
    if (stdRes.updatedCount > 0) summaryParts.push(stdRes.message);
  }

  const planSheets = sheets.filter((s) => {
    const name = s.sheetName.toLowerCase();
    if (/ot_plan|ot plan/.test(name)) return false;
    if (/plan|ke_hoach|ke hoach|kế hoạch|nam_truoc|nam truoc|năm trước|^kh[_ ]|^nt[_ ]/.test(name)) return true;
    return (
      hasAnyColumn(s.headers, COLS.planMeals) ||
      hasAnyColumn(s.headers, COLS.planRevenue) ||
      hasAnyColumn(s.headers, COLS.lyMeals) ||
      hasAnyColumn(s.headers, COLS.lyRevenue)
    );
  });
  if (planSheets.length > 0) {
    const planRes = importPlanRecords(planSheets, user, { fallbackMonth: targetMonth });
    if (planRes.count > 0) summaryParts.push(planRes.message);
  }

  const actualSheets = sheets.filter((s) => {
    const name = s.sheetName.toLowerCase();
    if (/actual|thuc_te|thuc te|thực tế|^tt[_ ]/.test(name)) return true;
    return hasAnyColumn(s.headers, COLS.actualMeals) || hasAnyColumn(s.headers, COLS.actualRevenue);
  });
  if (actualSheets.length > 0) {
    const actRes = importActualRecords(actualSheets, user, {
      fallbackMonth: targetMonth,
      recentDays,
    });
    if (actRes.count > 0) summaryParts.push(actRes.message);
  }

  // Fallback: handle wide date-matrix sheets even if tab is named Sheet1 / Trang tính1
  if (summaryParts.length === 0) {
    const matrixSheets = sheets.filter((s) => {
      if (/^(master|daily|ot_plan|nhan.?su|staff|ot|overtime)$/i.test(s.sheetName.trim())) return false;
      const hasId = hasAnyColumn(s.headers, COLS.code) || hasAnyColumn(s.headers, COLS.locationName);
      return hasId && detectDateColumns(s.headers, targetMonth).length > 0;
    });
    if (matrixSheets.length > 0) {
      const actRes = importActualRecords(matrixSheets, user, {
        fallbackMonth: targetMonth,
        recentDays,
      });
      if (actRes.count > 0) summaryParts.push(actRes.message);
    }
  }

  if (summaryParts.length === 0) {
    const foundNames = wb.worksheets.map((w) => w.name).join(', ') || '(trống)';
    throw new Error(`Không tìm thấy sheet dữ liệu hợp lệ (Daily, OT_Plan, Kế hoạch, Thực tế hoặc Danh mục Bếp). Các sheet hiện có: ${foundNames}.`);
  }

  return {
    stats: hrOtStats,
    message: summaryParts.join(' | '),
  };
}

async function runDataSync(id, user = SYSTEM_USER) {
  const cfg = db.prepare('SELECT * FROM data_sync_configs WHERE id = ?').get(id);
  if (!cfg) throw new Error('Không tìm thấy cấu hình đồng bộ.');
  try {
    if (id === 'unified') {
      const result = await syncUnifiedGoogleSheet(cfg.sheet_url, user, {
        recentDays: Number(cfg.recent_days) || 0,
      });
      setSyncStatus(id, 'success', result.message);
      return result;
    }
    if (id === 'hr_ot') {
      const { syncHrOtFromGoogleSheet } = require('./hrOtExcel');
      const { stats, message } = await syncHrOtFromGoogleSheet(
        cfg.sheet_url,
        user.username || 'gsheet_sync',
        getTodayISO().slice(0, 7)
      );
      setSyncStatus(id, 'success', message);
      return { stats, message };
    }
    if (id === 'actual') {
      // Support the 2-sheet standard (Daily + OT_Plan) for actual meals, staff & OT sync,
      // falling back to legacy single-sheet actual_meals format if needed.
      const buf = await fetchGoogleSheetXlsxBuffer(cfg.sheet_url);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buf);
      const hasTwoSheetStd = wb.worksheets.some((w) => /^(daily|ot_plan|ot plan)$/i.test(String(w.name || '').trim()));
      if (hasTwoSheetStd) {
        const { importHrOtWorkbook, formatImportSummary } = require('./hrOtExcel');
        const stats = await importHrOtWorkbook(wb, user.username || 'gsheet_sync', getTodayISO().slice(0, 7));
        const message = formatImportSummary(stats);
        setSyncStatus(id, 'success', message);
        return { stats, message };
      }
      const sheets = extractSheetsFromWorkbook(wb);
      const table = sheets[0] || { headers: [], rows: [] };
      const result = importActualRecords(table, user, { recentDays: Number(cfg.recent_days) || 0 });
      let msg = result.message;
      if (result.unknownCodes.length) msg += ` Mã bếp không tồn tại: ${result.unknownCodes.slice(0, 10).join(', ')}.`;
      setSyncStatus(id, 'success', msg);
      return { ...result, message: msg };
    }
    const table = await fetchGoogleSheetRecords(cfg.sheet_url);
    if (id === 'standards') {
      const result = importStandardsRecords(table, user);
      setSyncStatus(id, 'success', result.message);
      return result;
    }
    const result =
      id === 'plan'
        ? importPlanRecords(table, user)
        : importActualRecords(table, user, { recentDays: Number(cfg.recent_days) || 0 });
    let msg = result.message;
    if (result.unknownCodes.length) msg += ` Mã bếp không tồn tại: ${result.unknownCodes.slice(0, 10).join(', ')}.`;
    setSyncStatus(id, 'success', msg);
    return { ...result, message: msg };
  } catch (err) {
    setSyncStatus(id, 'error', err.message);
    throw err;
  }
}

const activeAutoSyncs = new Set();

function startDataAutoSync() {
  setInterval(async () => {
    const cfgs = db.prepare('SELECT * FROM data_sync_configs WHERE auto_sync_enabled = 1 AND sheet_url != ?').all('');
    for (const cfg of cfgs) {
      if (activeAutoSyncs.has(cfg.id)) continue;
      const intervalMs = Math.max(5, Number(cfg.sync_interval_minutes) || 60) * 60 * 1000;
      const last = cfg.last_sync_at ? new Date(cfg.last_sync_at.replace(' ', 'T')).getTime() : 0;
      if (Date.now() - last < intervalMs) continue;
      activeAutoSyncs.add(cfg.id);
      try {
        await runDataSync(cfg.id);
        console.log(`[DataAutoSync] ${cfg.id}: OK`);
      } catch (err) {
        console.error(`[DataAutoSync] ${cfg.id}:`, err.message);
      } finally {
        activeAutoSyncs.delete(cfg.id);
      }
    }
  }, 60 * 1000);
}

module.exports = {
  COLS,
  importPlanRecords,
  importActualRecords,
  importStandardsRecords,
  syncUnifiedGoogleSheet,
  runDataSync,
  startDataAutoSync,
};
