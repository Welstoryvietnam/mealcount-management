const express = require('express');
const multer = require('multer');
const ExcelJS = require('exceljs');
const { db } = require('../db');
const { requireAuth, requireRole, getScopedLocations, canAccessLocation } = require('../auth');
const { readWorkbookSheets } = require('../utils/importer');
const { importStandardsRecords } = require('../services/dataImport');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

router.use(requireAuth);
router.use(requireRole('admin'));

router.get('/', (req, res) => {
  const { block = '' } = req.query;
  const locations = getScopedLocations(req.user, block);
  const allBlocks = [...new Set(getScopedLocations(req.user).map((l) => l.operating_block))];
  res.json({ locations, blocks: allBlocks });
});

router.post('/', requireRole('admin', 'block_manager'), (req, res) => {
  const {
    code_number,
    location_name,
    operating_block,
    unit_price,
    profit_margin_pct,
    planned_daily_meals,
    planned_monthly_meals,
    planned_monthly_revenue,
    planned_monthly_profit,
  } = req.body || {};

  if (!code_number || !location_name || !operating_block) {
    return res.status(400).json({ error: 'Thiếu code_number, location_name hoặc operating_block.' });
  }

  const candidate = { code_number: String(code_number).trim(), operating_block: String(operating_block).trim() };
  if (!canAccessLocation(req.user, candidate)) {
    return res.status(403).json({ error: 'Bạn không có quyền chỉnh sửa địa điểm thuộc khối này.' });
  }

  const price = Number(unit_price) || 0;
  const margin = Number(profit_margin_pct) || 0;
  const daily = Number(planned_daily_meals) || 0;
  const monthlyMeals = Number(planned_monthly_meals) || daily * 26;
  const monthlyRev = Number(planned_monthly_revenue) || monthlyMeals * price;
  const monthlyProfit = Number(planned_monthly_profit) || Math.round(monthlyRev * (margin / 100));

  db.prepare(`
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
  `).run(
    candidate.code_number,
    String(location_name).trim(),
    candidate.operating_block,
    price,
    margin,
    daily,
    monthlyMeals,
    monthlyRev,
    monthlyProfit
  );

  const saved = db.prepare('SELECT * FROM locations WHERE code_number = ?').get(candidate.code_number);
  res.json({ location: saved });
});

router.delete('/:code', requireRole('admin'), (req, res) => {
  db.prepare('UPDATE locations SET is_active = 0 WHERE code_number = ?').run(req.params.code);
  res.json({ message: 'Đã ngưng kích hoạt địa điểm.' });
});

router.get('/template', async (req, res) => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('TieuChuan_KeHoach');

  sheet.columns = [
    { header: 'code_number', key: 'code_number', width: 16 },
    { header: 'location_name', key: 'location_name', width: 34 },
    { header: 'operating_block', key: 'operating_block', width: 20 },
    { header: 'unit_price', key: 'unit_price', width: 16 },
    { header: 'profit_margin_pct', key: 'profit_margin_pct', width: 18 },
    { header: 'planned_daily_meals', key: 'planned_daily_meals', width: 20 },
    { header: 'planned_monthly_meals', key: 'planned_monthly_meals', width: 22 },
    { header: 'planned_monthly_revenue', key: 'planned_monthly_revenue', width: 24 },
    { header: 'planned_monthly_profit', key: 'planned_monthly_profit', width: 24 },
  ];

  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E40AF' } };

  const current = getScopedLocations(req.user);
  for (const loc of current) {
    sheet.addRow(loc);
  }

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="Mau_Upload_Tieu_Chuan_Ke_Hoach.xlsx"');
  await workbook.xlsx.write(res);
  res.end();
});

router.post('/upload', requireRole('admin', 'block_manager'), upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Vui lòng chọn file Excel (.xlsx) hoặc CSV.' });
  }

  try {
    const sheets = await readWorkbookSheets(req.file.buffer, req.file.originalname);
    res.json(importStandardsRecords(sheets, req.user));
  } catch (err) {
    res.status(400).json({ error: `Lỗi đọc file Excel: ${err.message}` });
  }
});

module.exports = router;
