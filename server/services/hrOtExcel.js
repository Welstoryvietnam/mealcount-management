const ExcelJS = require('exceljs');
const { db } = require('../db');
const { shiftDateISO } = require('../utils/calculations');
const { computeHrOtAlerts, computeOtForecast } = require('./hrOtAnalytics');

function normalizeKey(s) {
  return String(s || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
}

function parseExcelDateToISO(val, swapMonthDay = false) {
  if (!val) return null;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getFullYear();
    const rawM = val.getMonth() + 1;
    const rawD = val.getDate();
    const m = String(swapMonthDay && rawD <= 12 ? rawD : rawM).padStart(2, '0');
    const d = String(swapMonthDay && rawD <= 12 ? rawM : rawD).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmY = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmY) {
    return `${dmY[3]}-${dmY[2].padStart(2, '0')}-${dmY[1].padStart(2, '0')}`;
  }
  const ymD = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (ymD) {
    return `${ymD[1]}-${ymD[2].padStart(2, '0')}-${ymD[3].padStart(2, '0')}`;
  }
  return null;
}

function parseMonthStr(val, fallbackMonth) {
  if (!val) return fallbackMonth;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return `${val.getFullYear()}-${String(val.getMonth() + 1).padStart(2, '0')}`;
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}$/.test(s)) return s;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s.slice(0, 7);
  const mY = s.match(/^(\d{1,2})[\/\-](\d{4})$/);
  if (mY) return `${mY[2]}-${mY[1].padStart(2, '0')}`;
  return fallbackMonth;
}

function cellVal(cell) {
  const v = cell ? cell.value : null;
  if (v && typeof v === 'object') {
    if (v.result !== undefined) return v.result;
    if (v.text !== undefined) return v.text;
    if (Array.isArray(v.richText)) return v.richText.map((r) => r.text).join('');
  }
  return v;
}

function isExampleRow(vals) {
  for (const v of vals) {
    if (v !== null && v !== undefined && String(v).trim() !== '') {
      return /^\(VD\)/i.test(String(v).trim());
    }
  }
  return false;
}

async function buildHrOtTemplateWorkbook(refDate) {
  const wb = new ExcelJS.Workbook();
  const locs = db
    .prepare('SELECT code_number, location_name, group_ab, operating_block, industry, sm_name, am_name FROM locations WHERE is_active = 1 ORDER BY operating_block, location_name')
    .all();

  const latestRow = db.prepare('SELECT MAX(date) AS d FROM daily_meals WHERE actual_meals > 0').get();
  const endDate = /^\d{4}-\d{2}-\d{2}$/.test(refDate || '') ? refDate : (latestRow && latestRow.d) || new Date().toISOString().slice(0, 10);

  // Sheet 1: Daily (Date, code_number, location_name, Meals, Staff, OT)
  const wsDaily = wb.addWorksheet('Daily');
  wsDaily.addRow(['Date', 'code_number', 'location_name', 'Meals', 'Staff', 'OT']);
  wsDaily.getRow(1).font = { bold: true };
  wsDaily.addRow([`(VD) ${endDate}`, 'A0000000', '(VD) Bếp mẫu', 1200, 18, 12.5]);
  for (const loc of locs.slice(0, 20)) {
    wsDaily.addRow([endDate, loc.code_number, loc.location_name, '', '', '']);
  }
  wsDaily.columns = [
    { width: 16 }, { width: 16 }, { width: 28 }, { width: 12 }, { width: 12 }, { width: 12 },
  ];

  // Sheet 2: OT_Plan (Date, Code, Site, Plan_OT)
  const wsPlan = wb.addWorksheet('OT_Plan');
  wsPlan.addRow(['Date', 'Code', 'Site', 'Plan_OT']);
  wsPlan.getRow(1).font = { bold: true };
  wsPlan.addRow([`(VD) ${endDate}`, 'A0000000', '(VD) Bếp mẫu', 38.5]);
  for (const loc of locs) {
    wsPlan.addRow([endDate, loc.code_number, loc.location_name, '']);
  }
  wsPlan.columns = [{ width: 16 }, { width: 16 }, { width: 28 }, { width: 14 }];

  return wb.xlsx.writeBuffer();
}

async function importHrOtWorkbook(bufferOrWb, username, defaultMonth) {
  let wb;
  if (bufferOrWb instanceof ExcelJS.Workbook) {
    wb = bufferOrWb;
  } else {
    if (!bufferOrWb || bufferOrWb.length < 4) {
      throw new Error('File Excel trống hoặc không đọc được dữ liệu.');
    }

    const magic4 = bufferOrWb.slice(0, 4).toString('hex').toLowerCase();
    const magic8 = bufferOrWb.slice(0, 8).toString('hex').toLowerCase();

    // OLE2 Compound File (D0 CF 11 E0 A1 B1 1A E1): encrypted/DRM-protected .xlsx or legacy .xls
    if (magic8 === 'd0cf11e0a1b11ae1') {
      throw new Error(
        'File đang bị mã hóa/đặt mật khẩu (hoặc nhãn bảo mật DRM của công ty) hoặc là file .xls cũ. Vui lòng mở bằng Excel → bỏ mật khẩu / chuyển nhãn không mã hóa → Save As thành "Excel Workbook (*.xlsx)" rồi nạp lại.'
      );
    }

    // Valid .xlsx is a ZIP archive starting with PK\x03\x04 (504b0304)
    if (magic4 !== '504b0304') {
      throw new Error(
        `File không đúng định dạng Excel Workbook (.xlsx) chuẩn (header: ${magic4}). Vui lòng mở bằng Excel và Save As thành "Excel Workbook (*.xlsx)".`
      );
    }

    wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(bufferOrWb);
    } catch (err) {
      if (String(err?.message || '').includes('end of central directory')) {
        throw new Error(
          'File .xlsx bị hỏng cấu trúc ZIP hoặc chưa lưu hoàn tất (có thể đang mở/đồng bộ OneDrive hoặc lưu từ công cụ khác). Vui lòng mở lại bằng Microsoft Excel, chọn Save As → "Excel Workbook (*.xlsx)" và thử nạp lại.'
        );
      }
      throw err;
    }
  }

  const locs = db.prepare('SELECT code_number, location_name FROM locations WHERE is_active = 1').all();
  const byCode = new Map();
  const byName = new Map();
  for (const l of locs) {
    byCode.set(normalizeKey(l.code_number), l.code_number);
    byName.set(normalizeKey(l.location_name), l.code_number);
  }

  function resolveCode(codeVal, siteVal) {
    const c = normalizeKey(codeVal);
    if (c && byCode.has(c)) return byCode.get(c);
    if (c && byName.has(c)) return byName.get(c);
    const s = normalizeKey(siteVal);
    if (s && byName.has(s)) return byName.get(s);
    if (s && byCode.has(s)) return byCode.get(s);
    return null;
  }

  const upsertStaff = db.prepare(`
    INSERT INTO daily_hr_ot (code_number, date, headcount, ot_hours, is_demo, updated_by, updated_at)
    VALUES (?, ?, ?, 0, 0, ?, datetime('now', 'localtime'))
    ON CONFLICT(code_number, date) DO UPDATE SET
      headcount = excluded.headcount,
      is_demo = 0,
      updated_by = excluded.updated_by,
      updated_at = datetime('now', 'localtime')
  `);

  const upsertOt = db.prepare(`
    INSERT INTO daily_hr_ot (code_number, date, headcount, ot_hours, is_demo, updated_by, updated_at)
    VALUES (?, ?, 0, ?, 0, ?, datetime('now', 'localtime'))
    ON CONFLICT(code_number, date) DO UPDATE SET
      ot_hours = excluded.ot_hours,
      is_demo = 0,
      updated_by = excluded.updated_by,
      updated_at = datetime('now', 'localtime')
  `);

  const upsertPlan = db.prepare(`
    INSERT INTO monthly_ot_plans (code_number, month, plan_ot_hours, is_demo, updated_by, updated_at)
    VALUES (?, ?, ?, 0, ?, datetime('now', 'localtime'))
    ON CONFLICT(code_number, month) DO UPDATE SET
      plan_ot_hours = excluded.plan_ot_hours,
      is_demo = 0,
      updated_by = excluded.updated_by,
      updated_at = datetime('now', 'localtime')
  `);

  const upsertMeals = db.prepare(`
    INSERT INTO daily_meals (code_number, date, actual_meals, actual_revenue, weeknum, updated_by, updated_at)
    VALUES (?, ?, ?, 0, ?, ?, datetime('now', 'localtime'))
    ON CONFLICT(code_number, date) DO UPDATE SET
      actual_meals = excluded.actual_meals,
      weeknum = COALESCE(excluded.weeknum, daily_meals.weeknum),
      updated_by = excluded.updated_by,
      updated_at = datetime('now', 'localtime')
  `);

  const upsertHrOtBoth = db.prepare(`
    INSERT INTO daily_hr_ot (code_number, date, headcount, ot_hours, is_demo, updated_by, updated_at)
    VALUES (?, ?, ?, ?, 0, ?, datetime('now', 'localtime'))
    ON CONFLICT(code_number, date) DO UPDATE SET
      headcount = excluded.headcount,
      ot_hours = excluded.ot_hours,
      is_demo = 0,
      updated_by = excluded.updated_by,
      updated_at = datetime('now', 'localtime')
  `);

  const updateLocMaster = db.prepare(`
    UPDATE locations
    SET group_ab = COALESCE(NULLIF(?, ''), group_ab),
        operating_block = COALESCE(NULLIF(?, ''), operating_block),
        industry = COALESCE(NULLIF(?, ''), industry),
        sm_name = COALESCE(NULLIF(?, ''), sm_name),
        am_name = COALESCE(NULLIF(?, ''), am_name)
    WHERE code_number = ?
  `);

  const insertLocMaster = db.prepare(`
    INSERT INTO locations (code_number, location_name, group_ab, operating_block, industry, sm_name, am_name, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `);

  const stats = {
    masterRows: 0,
    mealRows: 0,
    staffRows: 0,
    otRows: 0,
    planRows: 0,
    unmatchedSites: [],
    sheetsProcessed: [],
  };
  const unmatchedSet = new Set();

  function classifySheet(sheetName, headers) {
    const n = normalizeKey(sheetName);
    if (/HUONGDAN|HUONG_DAN|HUONG DAN|GUIDE/.test(n)) return null;
    if (n === 'MASTER' || n.includes('MASTER')) return null; // Master is managed via Cơ cấu tổ chức
    if (n === 'DAILY' || n.includes('DAILY')) return 'daily';
    if (n === 'OT_PLAN' || n.includes('OT_PLAN') || n.includes('OT PLAN')) return 'plan';
    if (n.includes('NHANSU') || n.includes('NHAN SU') || n.includes('NHÂN SỰ') || n.includes('HEADCOUNT') || n.includes('STAFF')) return 'staff';
    if (n === 'OT' || n.includes('OVERTIME') || /\bOT\b/.test(n)) return 'ot';
    const hJoin = headers.map((h) => normalizeKey(h)).join('|');
    if (hJoin.includes('MEALS') && hJoin.includes('STAFF')) return 'daily';
    if (hJoin.includes('PLAN_OT')) return 'plan';
    return null;
  }

  function detectSwapMonthDay(ws, dateCol, headerRowIdx) {
    if (dateCol <= 0) return false;
    let hasDmyGt12 = false;
    let hasDateObjGt12 = false;
    const maxCheck = Math.min(ws.rowCount, headerRowIdx + 3000);
    for (let r = headerRowIdx + 1; r <= maxCheck; r++) {
      const v = cellVal(ws.getRow(r).getCell(dateCol));
      if (!v) continue;
      if (v instanceof Date && !Number.isNaN(v.getTime())) {
        if (v.getDate() > 12) {
          hasDateObjGt12 = true;
          break;
        }
      } else {
        const dmY = String(v).trim().match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
        if (dmY && Number(dmY[1]) > 12) {
          hasDmyGt12 = true;
        }
      }
    }
    return hasDmyGt12 && !hasDateObjGt12;
  }

  db.exec('BEGIN');
  try {
    for (const ws of wb.worksheets) {
      if (ws.rowCount < 2) continue;
      let headerRowIdx = 1;
      let headers = [];
      const scanMax = Math.min(ws.rowCount, 10);
      for (let r = 1; r <= scanMax; r++) {
        const candidateRow = ws.getRow(r);
        const cap = Math.min(candidateRow.cellCount || 0, 500);
        const cand = [];
        for (let c = 1; c <= cap; c++) {
          cand.push(cellVal(candidateRow.getCell(c)));
        }
        while (cand.length > 0 && (cand[cand.length - 1] === null || cand[cand.length - 1] === undefined || cand[cand.length - 1] === '')) {
          cand.pop();
        }
        const nonEmpty = cand.filter((x) => x !== null && x !== undefined && String(x).trim() !== '').length;
        if (nonEmpty >= 2) {
          headerRowIdx = r;
          headers = cand;
          break;
        }
      }
      if (headers.length === 0) continue;
      const kind = classifySheet(ws.name, headers);
      if (!kind) continue;
      stats.sheetsProcessed.push(`${ws.name} (${kind})`);

      let codeCol = -1;
      let siteCol = -1;
      let dateCol = -1;
      let monthCol = -1;
      let valueCol = -1;
      let groupCol = -1;
      let fsCol = -1;
      let industryCol = -1;
      let smCol = -1;
      let amCol = -1;
      let mealsCol = -1;
      let staffCol = -1;
      let otCol = -1;
      let weeknumCol = -1;
      const dateColumns = [];

      headers.forEach((h, i) => {
        const colIdx = i + 1;
        const hn = normalizeKey(h);
        const parsedDate = parseExcelDateToISO(h);
        if (parsedDate) {
          dateColumns.push({ colIdx, date: parsedDate });
        } else if (hn === 'CODE' || hn === 'CODE_NUMBER' || hn === 'MA BEP' || hn === 'MÃ BẾP') {
          codeCol = colIdx;
        } else if (hn === 'SITE' || hn === 'LOCATION' || hn === 'LOCATION_NAME' || hn === 'DIA DIEM' || hn === 'ĐỊA ĐIỂM' || hn === 'TEN BEP' || hn === 'TÊN BẾP') {
          siteCol = colIdx;
        } else if (hn === 'DATE' || hn === 'NGAY' || hn === 'NGÀY') {
          dateCol = colIdx;
        } else if (hn === 'MONTH' || hn === 'THANG' || hn === 'THÁNG') {
          monthCol = colIdx;
        } else if (hn === 'GROUP' || hn === 'NHOM' || hn === 'NHÓM') {
          groupCol = colIdx;
        } else if (hn === 'FS' || hn === 'BLOCK' || hn === 'DIEU HANH' || hn === 'ĐIỀU HÀNH') {
          fsCol = colIdx;
        } else if (hn === 'INDUSTRY' || hn === 'NGANH' || hn === 'NGÀNH') {
          industryCol = colIdx;
        } else if (hn === 'SM') {
          smCol = colIdx;
        } else if (hn === 'AM') {
          amCol = colIdx;
        } else if (hn === 'MEALS' || hn === 'SUAT AN' || hn === 'SUẤT ĂN') {
          mealsCol = colIdx;
        } else if (hn === 'STAFF' || hn === 'NHAN SU' || hn === 'NHÂN SỰ') {
          staffCol = colIdx;
        } else if (hn === 'OT') {
          otCol = colIdx;
        } else if (hn === 'WEEKNUM' || hn === 'WEEK_NUM' || hn === 'WEEK' || hn === 'TUAN' || hn === 'TUẦN') {
          weeknumCol = colIdx;
        } else if (hn === 'VALUE' || hn === 'PLAN' || hn === 'PLAN_OT' || hn === 'HEADCOUNT' || hn === 'GIA TRI' || hn === 'GIÁ TRỊ') {
          valueCol = colIdx;
        }
      });

      if (codeCol === -1 && siteCol === -1 && kind !== 'daily') {
        siteCol = 1;
      }

      const swapMonthDay = detectSwapMonthDay(ws, dateCol, headerRowIdx);
      const planTotals = kind === 'plan' ? new Map() : null;

      ws.eachRow({ includeEmpty: false }, (row, r) => {
        if (r <= headerRowIdx) return;
        const rowVals = [];
        for (let c = 1; c <= headers.length; c++) rowVals.push(cellVal(row.getCell(c)));
        if (isExampleRow(rowVals)) return; // Skip (VD) example rows

        const cVal = codeCol > 0 ? cellVal(row.getCell(codeCol)) : null;
        const sVal = siteCol > 0 ? cellVal(row.getCell(siteCol)) : null;
        if (!cVal && !sVal) return;

        if (kind === 'master') {
          const siteName = String(sVal || cVal).trim();
          const groupVal = groupCol > 0 ? String(cellVal(row.getCell(groupCol)) || '').trim() : '';
          const fsVal = fsCol > 0 ? String(cellVal(row.getCell(fsCol)) || '').trim() : '';
          const indVal = industryCol > 0 ? String(cellVal(row.getCell(industryCol)) || '').trim() : '';
          const smVal = smCol > 0 ? String(cellVal(row.getCell(smCol)) || '').trim() : '';
          const amVal = amCol > 0 ? String(cellVal(row.getCell(amCol)) || '').trim() : '';

          let code = resolveCode(cVal, siteName);
          if (code) {
            updateLocMaster.run(groupVal, fsVal, indVal, smVal, amVal, code);
          } else {
            code = String(cVal || siteName).trim();
            insertLocMaster.run(code, siteName, groupVal, fsVal, indVal, smVal, amVal);
            byCode.set(normalizeKey(code), code);
            byName.set(normalizeKey(siteName), code);
          }
          stats.masterRows++;
          return;
        }

        const code = resolveCode(cVal, sVal);
        if (!code) {
          unmatchedSet.add(String(sVal || cVal).trim());
          return;
        }

        if (kind === 'daily') {
          const dIso = dateCol > 0 ? parseExcelDateToISO(cellVal(row.getCell(dateCol)), swapMonthDay) : null;
          if (!dIso) return;
          const mRaw = mealsCol > 0 ? cellVal(row.getCell(mealsCol)) : null;
          const sRaw = staffCol > 0 ? cellVal(row.getCell(staffCol)) : null;
          const oRaw = otCol > 0 ? cellVal(row.getCell(otCol)) : null;
          const wRaw = weeknumCol > 0 ? cellVal(row.getCell(weeknumCol)) : null;
          const wParsed = wRaw !== null && wRaw !== undefined && wRaw !== '' ? Number(String(wRaw).replace(/,/g, '')) : null;
          const wNum = Number.isFinite(wParsed) && wParsed > 0 ? Math.round(wParsed) : null;

          if (mRaw !== null && mRaw !== undefined && mRaw !== '') {
            const mNum = Number(String(mRaw).replace(/,/g, ''));
            if (Number.isFinite(mNum)) {
              upsertMeals.run(code, dIso, Math.max(0, Math.round(mNum)), wNum, username);
              stats.mealRows++;
            }
          }
          const sNum = sRaw !== null && sRaw !== undefined && sRaw !== '' ? Number(String(sRaw).replace(/,/g, '')) : null;
          const oNum = oRaw !== null && oRaw !== undefined && oRaw !== '' ? Number(String(oRaw).replace(/,/g, '')) : null;
          if (Number.isFinite(sNum) || Number.isFinite(oNum)) {
            upsertHrOtBoth.run(
              code,
              dIso,
              Number.isFinite(sNum) ? Math.max(0, sNum) : 0,
              Number.isFinite(oNum) ? Math.max(0, oNum) : 0,
              username
            );
            if (Number.isFinite(sNum)) stats.staffRows++;
            if (Number.isFinite(oNum)) stats.otRows++;
          }
        } else if (kind === 'plan') {
          const valIdx = valueCol > 0 ? valueCol : headers.length;
          const rawNum = cellVal(row.getCell(valIdx));
          if (rawNum === null || rawNum === undefined || rawNum === '') return;
          const num = Number(String(rawNum).replace(/,/g, ''));
          if (!Number.isFinite(num)) return;
          let mVal = defaultMonth;
          if (monthCol > 0) {
            mVal = parseMonthStr(cellVal(row.getCell(monthCol)), defaultMonth);
          } else if (dateCol > 0) {
            const dIso = parseExcelDateToISO(cellVal(row.getCell(dateCol)), swapMonthDay);
            if (dIso) mVal = dIso.slice(0, 7);
          }
          const key = `${code}::${mVal}`;
          const prev = planTotals.get(key) || { code, month: mVal, total: 0 };
          prev.total += Math.max(0, num);
          planTotals.set(key, prev);
        } else if (dateColumns.length > 0) {
          for (const dc of dateColumns) {
            const rawNum = cellVal(row.getCell(dc.colIdx));
            if (rawNum === null || rawNum === undefined || rawNum === '') continue;
            const num = Number(String(rawNum).replace(/,/g, ''));
            if (!Number.isFinite(num)) continue;
            if (kind === 'staff') {
              upsertStaff.run(code, dc.date, Math.max(0, num), username);
              stats.staffRows++;
            } else {
              upsertOt.run(code, dc.date, Math.max(0, num), username);
              stats.otRows++;
            }
          }
        } else if (dateCol > 0 && valueCol > 0) {
          const dIso = parseExcelDateToISO(cellVal(row.getCell(dateCol)), swapMonthDay);
          const rawNum = cellVal(row.getCell(valueCol));
          if (!dIso || rawNum === null || rawNum === undefined || rawNum === '') return;
          const num = Number(String(rawNum).replace(/,/g, ''));
          if (!Number.isFinite(num)) return;
          if (kind === 'staff') {
            upsertStaff.run(code, dIso, Math.max(0, num), username);
            stats.staffRows++;
          } else {
            upsertOt.run(code, dIso, Math.max(0, num), username);
            stats.otRows++;
          }
        }
      });

      if (planTotals && planTotals.size > 0) {
        for (const item of planTotals.values()) {
          upsertPlan.run(item.code, item.month, Math.round(item.total * 100) / 100, username);
          stats.planRows++;
        }
      }
    }

    // Purge demo/seed data once real data has been imported so demo never mixes with real records
    if (stats.mealRows > 0) {
      db.prepare("DELETE FROM daily_meals WHERE updated_by = 'system_seed'").run();
    }
    if (stats.staffRows > 0 || stats.otRows > 0) {
      db.prepare("DELETE FROM daily_hr_ot WHERE is_demo = 1 OR updated_by = 'system_seed'").run();
    }
    if (stats.planRows > 0) {
      db.prepare("DELETE FROM monthly_ot_plans WHERE is_demo = 1 OR updated_by = 'system_seed'").run();
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  stats.unmatchedSites = [...unmatchedSet].slice(0, 20);
  return stats;
}

/**
 * 6-sheet Mealcount Excel Report (Rule 10 & Rule 9.1):
 * Sheets:
 *   1. Tổng quan / 개요
 *   2. Địa điểm / 사업장
 *   3. Điều hành / 운영그룹
 *   4. OT - Điều hành / OT - 운영그룹
 *   5. OT - Địa điểm / OT - 사업장
 *   6. Xu hướng tháng / 월별 추이
 */
async function buildMealcountReportWorkbook({
  userLocations,
  period = 'day',
  refDate,
  groupAb = 'ALL',
  block = 'ALL',
  industry = 'ALL',
  thresholdPct = 3,
  lang = 'vi',
}) {
  const isKo = lang === 'ko';
  const s1 = computeHrOtAlerts({ userLocations, period, refDate, groupAb, block, industry, thresholdPct });
  const s2 = computeOtForecast({ userLocations, refDate, groupAb, block, industry });

  const wb = new ExcelJS.Workbook();
  wb.created = new Date();

  const headerStyle = (row) => {
    row.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    row.eachCell((c) => {
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B1F6B' } };
      c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      c.border = {
        top: { style: 'thin', color: { argb: 'FFD5DBEE' } },
        left: { style: 'thin', color: { argb: 'FFD5DBEE' } },
        bottom: { style: 'thin', color: { argb: 'FFD5DBEE' } },
        right: { style: 'thin', color: { argb: 'FFD5DBEE' } },
      };
    });
  };

  const tStatus = (lvl) => {
    if (lvl === 'critical') return isKo ? '심각' : 'Nghiêm trọng';
    if (lvl === 'warning') return isKo ? '경고' : 'Cảnh báo';
    return isKo ? '안정' : 'Ổn định';
  };
  const tOtStatus = (st) => {
    if (st === 'critical_over') return isKo ? '심각 초과' : 'Vượt nghiêm trọng';
    if (st === 'over_plan') return isKo ? '계획 초과' : 'Vượt kế hoạch';
    return isKo ? '계획 내' : 'Trong kế hoạch';
  };
  const tDiag = (key, fallback) => {
    if (!isKo) return fallback;
    switch (key) {
      case 'no_meal_drop': return '식수 감소 없음';
      case 'check_productivity': return '식수 감소에도 인원·OT 미감소: 생산성 점검 필요';
      case 'ot_down_staff_flat': return 'OT 감소, 근무 인력 변동 없음';
      case 'staff_down_ot_flat': return '근무 인력 감소, OT 변동 없음';
      case 'sync_drop': return '근무 인력 및 OT 동반 감소';
      default: return fallback;
    }
  };
  const tScope = (key, label) => (key === 'ALL' ? (isKo ? '법인 전체' : 'Toàn công ty') : label);
  const tMonthLabel = (lbl) => {
    if (!isKo || !lbl) return lbl;
    return lbl.replace(/^T(\d+)(\*?)$/, '$1월$2');
  };

  // 1. Tổng quan / 개요
  const ws1 = wb.addWorksheet(isKo ? '개요' : 'Tổng quan');
  ws1.addRow([
    isKo ? 'Mealcount 보고서 개요' : 'BÁO CÁO TỔNG QUAN MEALCOUNT',
  ]).font = { bold: true, size: 13, color: { argb: 'FF0B1F6B' } };
  ws1.addRow([
    isKo ? '기준일' : 'Ngày tham chiếu',
    s1.meta.refDate,
    isKo ? '기간' : 'Kỳ',
    period === 'week' ? (isKo ? '주간' : 'Tuần') : period === 'month' ? (isKo ? '월간' : 'Tháng') : (isKo ? '일간' : 'Ngày'),
    isKo ? '기준 %' : 'Ngưỡng %',
    `${s1.meta.thresholdPct}%`,
  ]);
  ws1.addRow([
    isKo ? '그룹' : 'Nhóm',
    groupAb === 'ALL' ? (isKo ? '전체' : 'Tất cả') : groupAb,
    isKo ? '운영그룹' : 'Điều hành',
    block === 'ALL' ? (isKo ? '전체' : 'Tất cả') : block,
    isKo ? '업종' : 'Ngành',
    industry === 'ALL' ? (isKo ? '전체' : 'Tất cả') : industry,
  ]);
  ws1.addRow([]);
  const h1 = ws1.addRow([
    isKo ? '지표' : 'Chỉ tiêu',
    isKo ? '당기' : 'Kỳ này',
    isKo ? '전기' : 'Kỳ trước',
    isKo ? '차이' : 'Chênh lệch',
    isKo ? '증감률 (%)' : '% Thay đổi',
  ]);
  headerStyle(h1);
  const sc = s1.summaryCards;
  ws1.addRow([isKo ? '식수' : 'Suất ăn', sc.meals.curr, sc.meals.prev, sc.meals.delta, sc.meals.deltaPct / 100]);
  ws1.addRow([isKo ? '평일평균 근무 인력' : 'Nhân sự TB ngày thường', sc.headcount.curr, sc.headcount.prev, sc.headcount.delta, sc.headcount.deltaPct / 100]);
  ws1.addRow([isKo ? '총 OT 시간' : 'Tổng giờ OT', sc.otHours.curr, sc.otHours.prev, sc.otHours.delta, sc.otHours.deltaPct / 100]);
  ws1.columns = [{ width: 26 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 14 }];

  // 2. Địa điểm / 사업장
  const ws2 = wb.addWorksheet(isKo ? '사업장' : 'Địa điểm');
  const h2 = ws2.addRow([
    isKo ? '사업장' : 'Địa điểm',
    'SM',
    'AM',
    isKo ? '운영그룹' : 'Điều hành',
    isKo ? '당기 식수' : 'Suất ăn kỳ này',
    isKo ? '전기 식수' : 'Suất ăn kỳ trước',
    isKo ? '식수 차이 (%)' : 'CL suất ăn (%)',
    isKo ? '당기 근무 인력' : 'Nhân sự kỳ này',
    isKo ? '전기 근무 인력' : 'Nhân sự kỳ trước',
    isKo ? '당기 OT' : 'OT kỳ này',
    isKo ? '전기 OT' : 'OT kỳ trước',
    isKo ? '당기 인당커버 식수' : 'Hiệu suất kỳ này',
    isKo ? '전기 인당커버 식수' : 'Hiệu suất kỳ trước',
    isKo ? '상태' : 'Cảnh báo',
    isKo ? '판단' : 'Nhận định',
  ]);
  headerStyle(h2);
  for (const s of s1.sites) {
    ws2.addRow([
      s.location_name,
      s.sm_name,
      s.am_name,
      s.blockLabel,
      s.meals.curr,
      s.meals.prev,
      s.meals.deltaPct / 100,
      s.headcount.curr,
      s.headcount.prev,
      s.otHours.curr,
      s.otHours.prev,
      s.efficiency.curr,
      s.efficiency.prev,
      tStatus(s.alertLevel),
      tDiag(s.diagnosisKey, s.diagnosisText),
    ]);
  }
  ws2.columns = [
    { width: 26 }, { width: 16 }, { width: 16 }, { width: 12 },
    { width: 14 }, { width: 14 }, { width: 14 },
    { width: 14 }, { width: 14 },
    { width: 12 }, { width: 12 },
    { width: 14 }, { width: 14 },
    { width: 14 }, { width: 34 },
  ];

  // 3. Điều hành / 운영그룹
  const ws3 = wb.addWorksheet(isKo ? '운영그룹' : 'Điều hành');
  const h3 = ws3.addRow([
    isKo ? '구분' : 'Phạm vi',
    isKo ? '안정' : 'Ổn định',
    isKo ? '경고' : 'Cảnh báo',
    isKo ? '심각' : 'Nghiêm trọng',
    isKo ? '식수 증감 (%)' : 'Δ Suất ăn (%)',
  ]);
  headerStyle(h3);
  for (const r of s1.alertSummary.rows) {
    ws3.addRow([tScope(r.scopeKey, r.scopeLabel), r.stable, r.warning, r.critical, r.mealDeltaPct / 100]);
  }
  ws3.columns = [{ width: 20 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 16 }];

  // 4. OT - Điều hành / OT - 운영그룹
  const ws4 = wb.addWorksheet(isKo ? 'OT - 운영그룹' : 'OT - Điều hành');
  const prevM = isKo ? `${Number(s2.meta.prevMonth.slice(5, 7))}월` : s2.meta.prevMonthLabel;
  const currM = isKo ? `${Number(s2.meta.currMonth.slice(5, 7))}월` : s2.meta.currMonthLabel;
  const h4 = ws4.addRow([
    isKo ? '구분' : 'Phạm vi',
    isKo ? `${prevM} OT 실적` : `OT thực tế ${prevM}`,
    isKo ? `${currM} OT계획` : `OT kế hoạch ${currM}`,
    isKo ? `${currM} OT 예상` : `OT dự tính ${currM}`,
    isKo ? '계획 대비' : 'CL so kế hoạch',
    isKo ? `${prevM} 실적 대비` : `CL so ${prevM}`,
    isKo ? `${prevM} 인당커버 식수` : `Hiệu suất ${prevM}`,
    isKo ? `${currM} 인당커버 식수` : `Hiệu suất ${currM}`,
    isKo ? '상태' : 'Trạng thái',
  ]);
  headerStyle(h4);
  for (const r of s2.blockSummary) {
    ws4.addRow([
      tScope(r.scopeKey, r.scopeLabel),
      r.prevActualOt,
      r.planOt,
      r.forecastOt,
      r.diffVsPlan,
      r.diffVsPrev,
      r.prevEfficiency,
      r.currEfficiency,
      tOtStatus(r.status),
    ]);
  }
  ws4.columns = [
    { width: 18 }, { width: 14 }, { width: 14 }, { width: 14 },
    { width: 14 }, { width: 14 }, { width: 16 }, { width: 16 }, { width: 16 },
  ];

  // 5. OT - Địa điểm / OT - 사업장
  const ws5 = wb.addWorksheet(isKo ? 'OT - 사업장' : 'OT - Địa điểm');
  const h5 = ws5.addRow([
    isKo ? '사업장' : 'Địa điểm',
    'SM',
    'AM',
    isKo ? '운영그룹' : 'Điều hành',
    isKo ? `${prevM} OT 실적` : `OT thực tế ${prevM}`,
    isKo ? `${currM} OT계획` : `OT kế hoạch ${currM}`,
    isKo ? `${currM} OT 예상` : `OT dự tính ${currM}`,
    isKo ? '계획 대비' : 'CL so kế hoạch',
    isKo ? `${prevM} 실적 대비` : `CL so ${prevM}`,
    isKo ? `${prevM} 인당커버 식수` : `Hiệu suất ${prevM}`,
    isKo ? `${currM} 인당커버 식수` : `Hiệu suất ${currM}`,
    isKo ? '상태' : 'Trạng thái',
  ]);
  headerStyle(h5);
  for (const s of s2.sites) {
    ws5.addRow([
      s.location_name,
      s.sm_name,
      s.am_name,
      s.blockLabel,
      s.prevActualOt,
      s.planOt,
      s.forecastOt,
      s.diffVsPlan,
      s.diffVsPrev,
      s.prevEfficiency,
      s.currEfficiency,
      tOtStatus(s.status),
    ]);
  }
  ws5.columns = [
    { width: 26 }, { width: 16 }, { width: 16 }, { width: 12 },
    { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 },
    { width: 14 }, { width: 16 }, { width: 16 }, { width: 16 },
  ];

  // 6. Xu hướng tháng / 월별 추이
  const ws6 = wb.addWorksheet(isKo ? '월별 추이' : 'Xu hướng tháng');
  const h6 = ws6.addRow([
    isKo ? '월' : 'Tháng',
    isKo ? '평일평균 근무 인력' : 'Nhân sự TB ngày thường',
    isKo ? '총 OT 시간' : 'Tổng giờ OT',
    isKo ? '인당커버 식수' : 'Hiệu suất / người',
  ]);
  headerStyle(h6);
  for (const pt of s2.monthlyTrend) {
    ws6.addRow([tMonthLabel(pt.label), pt.headcount, pt.otHours, pt.efficiency]);
  }
  ws6.columns = [{ width: 14 }, { width: 22 }, { width: 16 }, { width: 18 }];

  return wb.xlsx.writeBuffer();
}

function formatImportSummary(stats) {
  const parts = [];
  if (stats.masterRows) parts.push(`${stats.masterRows} địa điểm`);
  if (stats.mealRows) parts.push(`${stats.mealRows} dòng suất ăn`);
  parts.push(`${stats.staffRows} dòng nhân sự`, `${stats.otRows} dòng OT`, `${stats.planRows} kế hoạch OT`);
  return `Đã nạp thành công: ${parts.join(', ')}.`;
}

function getHrOtSyncConfig() {
  db.prepare(`
    INSERT OR IGNORE INTO data_sync_configs (id, name, sheet_url, auto_sync_enabled, sync_interval_minutes)
    VALUES ('hr_ot', 'Mealcount Suất ăn, Nhân sự & OT (2 sheets: Daily, OT_Plan)', '', 0, 60)
  `).run();
  return db.prepare('SELECT * FROM data_sync_configs WHERE id = ?').get('hr_ot');
}

function saveHrOtSyncConfig({ sheet_url, auto_sync_enabled, sync_interval_minutes }) {
  getHrOtSyncConfig();
  db.prepare(`
    UPDATE data_sync_configs
    SET sheet_url = COALESCE(?, sheet_url),
        auto_sync_enabled = COALESCE(?, auto_sync_enabled),
        sync_interval_minutes = COALESCE(?, sync_interval_minutes)
    WHERE id = 'hr_ot'
  `).run(
    sheet_url !== undefined ? String(sheet_url).trim() : null,
    auto_sync_enabled !== undefined ? (auto_sync_enabled ? 1 : 0) : null,
    sync_interval_minutes !== undefined ? Math.max(5, Number(sync_interval_minutes) || 60) : null
  );
  return getHrOtSyncConfig();
}

async function syncHrOtFromGoogleSheet(sheetUrl, username, defaultMonth) {
  const raw = String(sheetUrl || '').trim();
  if (!raw) throw new Error('Vui lòng nhập đường link Google Sheet.');

  let fetchUrl = raw;
  const match = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match) {
    fetchUrl = `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=xlsx`;
  }

  const resp = await fetch(fetchUrl, { redirect: 'follow', signal: AbortSignal.timeout(45000) });
  if (!resp.ok) {
    throw new Error(
      `Không tải được Google Sheet (HTTP ${resp.status}). Hãy bật Chia sẻ (Share) → "Bất kỳ ai có đường liên kết đều có thể xem".`
    );
  }
  const contentType = resp.headers.get('content-type') || '';
  if (contentType.includes('text/html')) {
    throw new Error(
      'Google Sheet đang ở chế độ riêng tư (trả về trang đăng nhập). Vui lòng bật quyền "Anyone with the link can view".'
    );
  }

  const buf = Buffer.from(await resp.arrayBuffer());
  const stats = await importHrOtWorkbook(buf, username || 'gsheet_sync', defaultMonth);
  const message = formatImportSummary(stats);
  return { stats, message };
}

module.exports = {
  buildHrOtTemplateWorkbook,
  importHrOtWorkbook,
  buildMealcountReportWorkbook,
  formatImportSummary,
  getHrOtSyncConfig,
  saveHrOtSyncConfig,
  syncHrOtFromGoogleSheet,
};
