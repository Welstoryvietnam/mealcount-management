const { db } = require('../db');
const { shiftDateISO } = require('../utils/calculations');

const CANONICAL_BLOCKS = ['FS 1', 'FS 2', 'FS 3', 'FS 4', 'FS 5', 'HCM'];
const MIN_REF_DATE = '2026-03-01';

function clampRefDate(refDate, latestDate) {
  const raw = /^\d{4}-\d{2}-\d{2}$/.test(refDate || '') ? refDate : latestDate;
  return raw < MIN_REF_DATE ? MIN_REF_DATE : raw;
}

function formatBlockLabel(raw) {
  const s = String(raw || '').trim();
  if (!s) return 'Khác';
  const u = s.toUpperCase().replace(/\s+/g, '');
  if (u === 'FS1' || u === 'ĐH1' || u === 'DH1' || u === 'GROUP1') return 'FS 1';
  if (u === 'FS2' || u === 'ĐH2' || u === 'DH2' || u === 'GROUP2') return 'FS 2';
  if (u === 'FS3' || u === 'ĐH3' || u === 'DH3' || u === 'GROUP3') return 'FS 3';
  if (u === 'FS4' || u === 'ĐH4' || u === 'DH4' || u === 'GROUP4') return 'FS 4';
  if (u === 'FS5' || u === 'ĐH5' || u === 'DH5' || u === 'GROUP5') return 'FS 5';
  if (u.includes('HCM')) return 'HCM';
  return s;
}

function getDow(iso) {
  return new Date(`${iso}T00:00:00Z`).getUTCDay(); // 0=Sun, 6=Sat
}

function isWeekday(iso) {
  const d = getDow(iso);
  return d >= 1 && d <= 5;
}

function prevMonthISO(ym) {
  const [y, m] = ym.split('-').map(Number);
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
}

function monthDaysCount(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

function listDates(start, end) {
  const out = [];
  let d = start;
  while (d <= end) {
    out.push(d);
    d = shiftDateISO(d, 1);
  }
  return out;
}

function round1(v) {
  return Math.round((Number(v) || 0) * 10) / 10;
}

function pctChange(curr, prev) {
  if (!prev || prev === 0) return curr > 0 ? 100 : 0;
  return round1(((curr - prev) / prev) * 100);
}

function getLatestMealDate() {
  const row = db.prepare('SELECT MAX(date) AS d FROM daily_meals WHERE actual_meals > 0').get();
  return (row && row.d) || new Date().toISOString().slice(0, 10);
}

function getDiagnosis(deltaMeal, deltaStaff, deltaOt) {
  if (deltaMeal >= 0) {
    return {
      key: 'no_meal_drop',
      text: 'Suất ăn không giảm',
    };
  }
  if (deltaStaff >= 0 && deltaOt >= 0) {
    return {
      key: 'check_productivity',
      text: 'Suất giảm nhưng nhân sự và OT không giảm: kiểm tra năng suất',
    };
  }
  if (deltaOt < 0 && deltaStaff >= 0) {
    return {
      key: 'ot_down_staff_flat',
      text: 'OT giảm, nhân sự không giảm',
    };
  }
  if (deltaStaff < 0 && deltaOt >= 0) {
    return {
      key: 'staff_down_ot_flat',
      text: 'Nhân sự giảm, OT không giảm',
    };
  }
  return {
    key: 'sync_drop',
    text: 'Giảm đồng bộ nhân sự và OT',
  };
}

function getAlertLevel(mealDeltaPct, thresholdPct) {
  if (mealDeltaPct <= -10) return 'critical';
  if (mealDeltaPct <= -thresholdPct) return 'warning';
  return 'stable';
}

function getOtStatus(forecastOt, planOt) {
  if (!planOt || planOt <= 0) return 'within_plan';
  const overPct = ((forecastOt - planOt) / planOt) * 100;
  if (overPct > 10) return 'critical_over';
  if (overPct > 0) return 'over_plan';
  return 'within_plan';
}

function filterLocations(userLocations, { groupAb, block, industry }) {
  return userLocations.filter((loc) => {
    if (groupAb && groupAb !== 'ALL') {
      if (String(loc.group_ab || '').trim().toUpperCase() !== groupAb.toUpperCase()) return false;
    }
    if (block && block !== 'ALL') {
      if (formatBlockLabel(loc.operating_block) !== formatBlockLabel(block)) return false;
    }
    if (industry && industry !== 'ALL') {
      if (String(loc.industry || '').trim() !== industry) return false;
    }
    return true;
  });
}

function extractFilterOptions(userLocations) {
  const groups = [...new Set(userLocations.map((l) => String(l.group_ab || '').trim()).filter(Boolean))].sort();
  const blocksSet = new Set(userLocations.map((l) => formatBlockLabel(l.operating_block)));
  const blocks = CANONICAL_BLOCKS.filter((b) => blocksSet.has(b));
  for (const b of blocksSet) {
    if (!blocks.includes(b)) blocks.push(b);
  }
  const industries = [...new Set(userLocations.map((l) => String(l.industry || '').trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'vi')
  );
  return { groups, blocks, industries };
}

function checkDemoStatus(month) {
  const hrDemo = db
    .prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN is_demo = 1 THEN 1 ELSE 0 END) AS demo FROM daily_hr_ot WHERE substr(date, 1, 7) = ?")
    .get(month);
  const planDemo = db
    .prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN is_demo = 1 THEN 1 ELSE 0 END) AS demo FROM monthly_ot_plans WHERE month = ?")
    .get(month);
  const isHrDemo = !hrDemo || hrDemo.total === 0 || hrDemo.demo > 0;
  const isPlanDemo = !planDemo || planDemo.total === 0 || planDemo.demo > 0;
  return {
    isDemoData: isHrDemo || isPlanDemo,
    isHrDemo,
    isPlanDemo,
  };
}

function loadDailyDataMap(codes, startDate, endDate) {
  if (!codes.length) return new Map();
  const placeholders = codes.map(() => '?').join(',');
  const mealRows = db
    .prepare(
      `SELECT code_number, date, actual_meals FROM daily_meals
       WHERE code_number IN (${placeholders}) AND date BETWEEN ? AND ?`
    )
    .all(...codes, startDate, endDate);

  const hrRows = db
    .prepare(
      `SELECT code_number, date, headcount, ot_hours FROM daily_hr_ot
       WHERE code_number IN (${placeholders}) AND date BETWEEN ? AND ?`
    )
    .all(...codes, startDate, endDate);

  const map = new Map(); // key: `${code}:${date}` -> { meals, headcount, ot, hasHrOt }
  for (const r of mealRows) {
    map.set(`${r.code_number}:${r.date}`, {
      meals: Number(r.actual_meals) || 0,
      headcount: 0,
      ot: 0,
      hasHrOt: false,
    });
  }
  for (const r of hrRows) {
    const k = `${r.code_number}:${r.date}`;
    const cur = map.get(k) || { meals: 0, headcount: 0, ot: 0, hasHrOt: false };
    cur.headcount = Number(r.headcount) || 0;
    cur.ot = Number(r.ot_hours) || 0;
    cur.hasHrOt = true;
    map.set(k, cur);
  }
  return map;
}

function getMondayOfWeek(iso) {
  const dow = getDow(iso); // 0=Sun, 1=Mon
  const diff = dow === 0 ? -6 : 1 - dow;
  return shiftDateISO(iso, diff);
}

function loadDateWeeknumMap(startDate, endDate) {
  const rows = db
    .prepare(
      `SELECT date, MAX(weeknum) AS weeknum
       FROM daily_meals
       WHERE date BETWEEN ? AND ? AND weeknum IS NOT NULL
       GROUP BY date
       ORDER BY date`
    )
    .all(startDate, endDate);
  const map = new Map();
  for (const r of rows) {
    if (r.weeknum != null) map.set(r.date, Number(r.weeknum));
  }
  return map;
}

/**
 * SCREEN 1: Meals, Headcount, OT & Alerts (Sections 1 -> 6)
 */
function computeHrOtAlerts({ userLocations, period = 'day', refDate, groupAb = 'ALL', block = 'ALL', industry = 'ALL', thresholdPct = 3 }) {
  const latestDate = getLatestMealDate();
  const targetDate = clampRefDate(refDate, latestDate);
  const thr = Math.max(0.5, Number(thresholdPct) || 3);

  const filterOptions = extractFilterOptions(userLocations);
  const scopedLocs = filterLocations(userLocations, { groupAb, block, industry });
  const codes = scopedLocs.map((l) => l.code_number);

  const yearStart = `${targetDate.slice(0, 4)}-01-01`;
  const dateWeekMap = period === 'week' ? loadDateWeeknumMap(yearStart, targetDate) : new Map();
  const weekDatesMap = new Map();
  let currWeeknum = null;
  if (period === 'week' && dateWeekMap.size > 0) {
    for (const [d, wn] of dateWeekMap.entries()) {
      if (!weekDatesMap.has(wn)) weekDatesMap.set(wn, []);
      weekDatesMap.get(wn).push(d);
    }
    currWeeknum = dateWeekMap.get(targetDate) || null;
    if (currWeeknum === null) {
      const sortedDates = [...dateWeekMap.keys()].sort();
      if (sortedDates.length > 0) currWeeknum = dateWeekMap.get(sortedDates[sortedDates.length - 1]);
    }
  }

  let currStart = targetDate;
  let currEnd = targetDate;
  let prevStart = shiftDateISO(targetDate, -1);
  let prevEnd = prevStart;
  let currDatesOverride = null;
  let prevDatesOverride = null;

  if (period === 'week') {
    if (currWeeknum !== null && weekDatesMap.has(currWeeknum)) {
      currDatesOverride = weekDatesMap.get(currWeeknum);
      prevDatesOverride = weekDatesMap.get(currWeeknum - 1) || [];
      currStart = currDatesOverride[0];
      currEnd = currDatesOverride[currDatesOverride.length - 1];
      prevStart = prevDatesOverride.length > 0 ? prevDatesOverride[0] : currStart;
      prevEnd = prevDatesOverride.length > 0 ? prevDatesOverride[prevDatesOverride.length - 1] : currStart;
    } else {
      currStart = shiftDateISO(targetDate, -6);
      currEnd = targetDate;
      prevStart = shiftDateISO(targetDate, -13);
      prevEnd = shiftDateISO(targetDate, -7);
    }
  } else if (period === 'month') {
    const currMonth = targetDate.slice(0, 7);
    const prevMonth = prevMonthISO(currMonth);
    currStart = `${currMonth}-01`;
    currEnd = targetDate;
    prevStart = `${prevMonth}-01`;
    prevEnd = `${prevMonth}-${String(monthDaysCount(prevMonth)).padStart(2, '0')}`;
  }

  const trend30Start = shiftDateISO(targetDate, -29);
  let queryStart = prevStart < trend30Start ? prevStart : trend30Start;
  if (period !== 'day' && yearStart < queryStart) queryStart = yearStart;

  // Load for all userLocations codes so Section 4 (all blocks) and Section 5 (all industries) can compute accurately
  const allUserCodes = userLocations.map((l) => l.code_number);
  const dailyMap = loadDailyDataMap(allUserCodes, queryStart, targetDate);

  const currDates = currDatesOverride || listDates(currStart, currEnd);
  const prevDates = prevDatesOverride || listDates(prevStart, prevEnd);

  // Helper to compute site metrics in a date range
  function siteMetricsInRange(code, dates) {
    let totalMeals = 0;
    let totalOt = 0;
    let wdMeals = 0;
    let wdStaff = 0;
    let wdMealDays = 0;
    let wdStaffDays = 0;
    let anyMealDays = 0;
    let anyStaff = 0;
    let anyStaffDays = 0;

    for (const d of dates) {
      const rec = dailyMap.get(`${code}:${d}`);
      if (!rec) continue;
      totalMeals += rec.meals;
      totalOt += rec.ot;
      if (rec.meals > 0) anyMealDays++;
      if (rec.headcount > 0) {
        anyStaff += rec.headcount;
        anyStaffDays++;
      }
      if (isWeekday(d)) {
        if (rec.meals > 0) {
          wdMeals += rec.meals;
          wdMealDays++;
        }
        if (rec.headcount > 0) {
          wdStaff += rec.headcount;
          wdStaffDays++;
        }
      }
    }

    const avgMeals = period === 'day'
      ? totalMeals
      : wdMealDays > 0
        ? Math.round(wdMeals / wdMealDays)
        : anyMealDays > 0
          ? Math.round(totalMeals / anyMealDays)
          : 0;

    const avgStaff = period === 'day'
      ? (anyStaffDays > 0 ? Math.round(anyStaff / anyStaffDays) : 0)
      : wdStaffDays > 0
        ? Math.round(wdStaff / wdStaffDays)
        : anyStaffDays > 0
          ? Math.round(anyStaff / anyStaffDays)
          : 0;

    const eff = avgStaff > 0 ? round1(avgMeals / avgStaff) : 0;
    return {
      avgMeals,
      totalMeals: Math.round(totalMeals),
      avgStaff,
      totalOt: round1(totalOt),
      eff,
    };
  }

  // Section 6: Site details
  const sparkDates = listDates(shiftDateISO(targetDate, -13), targetDate);
  const sites = scopedLocs.map((loc) => {
    const curr = siteMetricsInRange(loc.code_number, currDates);
    const prev = siteMetricsInRange(loc.code_number, prevDates);

    const mealDelta = curr.avgMeals - prev.avgMeals;
    const mealDeltaPct = pctChange(curr.avgMeals, prev.avgMeals);
    const staffDelta = curr.avgStaff - prev.avgStaff;
    const staffDeltaPct = pctChange(curr.avgStaff, prev.avgStaff);
    const otDelta = round1(curr.totalOt - prev.totalOt);
    const otDeltaPct = pctChange(curr.totalOt, prev.totalOt);
    const effDelta = round1(curr.eff - prev.eff);
    const effDeltaPct = pctChange(curr.eff, prev.eff);

    const alertLevel = getAlertLevel(mealDeltaPct, thr);
    const diag = getDiagnosis(mealDelta, staffDelta, otDelta);

    const sparkline = sparkDates.map((d) => {
      const rec = dailyMap.get(`${loc.code_number}:${d}`);
      return {
        date: d,
        label: `${d.slice(8, 10)}/${d.slice(5, 7)}`,
        meals: rec ? rec.meals : 0,
      };
    });

    return {
      code_number: loc.code_number,
      location_name: loc.location_name,
      sm_name: loc.sm_name || '-',
      am_name: loc.am_name || '-',
      blockLabel: formatBlockLabel(loc.operating_block),
      industry: loc.industry || 'Khác',
      group_ab: loc.group_ab || '-',
      sparkline,
      meals: { curr: curr.avgMeals, prev: prev.avgMeals, delta: mealDelta, deltaPct: mealDeltaPct },
      headcount: { curr: curr.avgStaff, prev: prev.avgStaff, delta: staffDelta, deltaPct: staffDeltaPct },
      otHours: { curr: curr.totalOt, prev: prev.totalOt, delta: otDelta, deltaPct: otDeltaPct },
      efficiency: { curr: curr.eff, prev: prev.eff, delta: effDelta, deltaPct: effDeltaPct },
      alertLevel,
      diagnosisKey: diag.key,
      diagnosisText: diag.text,
    };
  });

  // Sort by severity: critical -> warning -> stable, then mealDeltaPct ascending
  const sevRank = { critical: 0, warning: 1, stable: 2 };
  sites.sort((a, b) => {
    if (sevRank[a.alertLevel] !== sevRank[b.alertLevel]) return sevRank[a.alertLevel] - sevRank[b.alertLevel];
    return a.meals.deltaPct - b.meals.deltaPct;
  });

  // Helper to compute aggregated weekday-average meals & headcount and total OT across a set of codes in a date range
  function aggregateRangeForCodes(locCodes, dates) {
    let totalMeals = 0;
    let totalOt = 0;
    let wdMeals = 0;
    let wdMealDays = 0;
    let wdStaff = 0;
    let wdStaffDays = 0;
    let anyMeals = 0;
    let anyMealDays = 0;
    let anyStaff = 0;
    let anyStaffDays = 0;

    for (const d of dates) {
      let dayM = 0;
      let dayS = 0;
      let dayO = 0;
      for (const c of locCodes) {
        const rec = dailyMap.get(`${c}:${d}`);
        if (rec) {
          dayM += rec.meals;
          dayS += rec.headcount;
          dayO += rec.ot;
        }
      }
      totalMeals += dayM;
      totalOt += dayO;
      if (dayM > 0) {
        anyMeals += dayM;
        anyMealDays++;
      }
      if (dayS > 0) {
        anyStaff += dayS;
        anyStaffDays++;
      }
      if (isWeekday(d)) {
        if (dayM > 0) {
          wdMeals += dayM;
          wdMealDays++;
        }
        if (dayS > 0) {
          wdStaff += dayS;
          wdStaffDays++;
        }
      }
    }

    const avgMeals = period === 'day'
      ? Math.round(totalMeals)
      : wdMealDays > 0
        ? Math.round(wdMeals / wdMealDays)
        : anyMealDays > 0
          ? Math.round(anyMeals / anyMealDays)
          : 0;

    const avgStaff = period === 'day'
      ? (anyStaffDays > 0 ? Math.round(anyStaff / anyStaffDays) : 0)
      : wdStaffDays > 0
        ? Math.round(wdStaff / wdStaffDays)
        : anyStaffDays > 0
          ? Math.round(anyStaff / anyStaffDays)
          : 0;

    return {
      avgMeals,
      avgStaff,
      totalOt: round1(totalOt),
    };
  }

  // Section 1: Summary KPI cards (weekday average for meals & headcount in week/month, total OT in period)
  const currAgg = aggregateRangeForCodes(codes, currDates);
  const prevAgg = aggregateRangeForCodes(codes, prevDates);

  const summaryCards = {
    meals: {
      curr: currAgg.avgMeals,
      prev: prevAgg.avgMeals,
      delta: currAgg.avgMeals - prevAgg.avgMeals,
      deltaPct: pctChange(currAgg.avgMeals, prevAgg.avgMeals),
    },
    headcount: {
      curr: currAgg.avgStaff,
      prev: prevAgg.avgStaff,
      delta: currAgg.avgStaff - prevAgg.avgStaff,
      deltaPct: pctChange(currAgg.avgStaff, prevAgg.avgStaff),
    },
    otHours: {
      curr: currAgg.totalOt,
      prev: prevAgg.totalOt,
      delta: round1(currAgg.totalOt - prevAgg.totalOt),
      deltaPct: pctChange(currAgg.totalOt, prevAgg.totalOt),
    },
  };

  // Shared helper to build trend points according to period (day: 30 nearest days, week: 7-day blocks from Jan 1, month: Jan..currMonth)
  function buildTrendSeriesForCodes(locCodes) {
    if (period === 'day') {
      const dates = listDates(trend30Start, targetDate);
      return dates.map((d) => {
        let meals = 0;
        let headcount = 0;
        let otHours = 0;
        for (const c of locCodes) {
          const rec = dailyMap.get(`${c}:${d}`);
          if (rec) {
            meals += rec.meals;
            headcount += rec.headcount;
            otHours += rec.ot;
          }
        }
        return {
          date: d,
          label: `${d.slice(8, 10)}/${d.slice(5, 7)}`,
          meals: Math.round(meals),
          headcount: Math.round(headcount),
          otHours: round1(otHours),
          efficiency: headcount > 0 ? round1(meals / headcount) : 0,
          isPartial: false,
        };
      });
    }

    if (period === 'week') {
      if (weekDatesMap.size > 0 && currWeeknum !== null) {
        const out = [];
        for (let w = 1; w <= currWeeknum; w++) {
          const dates = weekDatesMap.get(w) || [];
          if (dates.length === 0) continue;
          const isPartial = w === currWeeknum && dates.length < 7;
          let wdMeals = 0;
          let wdMealDays = 0;
          let wdStaff = 0;
          let wdStaffDays = 0;
          let anyMeals = 0;
          let anyMealDays = 0;
          let anyStaff = 0;
          let anyStaffDays = 0;
          let totalOt = 0;

          for (const d of dates) {
            let dayM = 0;
            let dayS = 0;
            let dayO = 0;
            for (const c of locCodes) {
              const rec = dailyMap.get(`${c}:${d}`);
              if (rec) {
                dayM += rec.meals;
                dayS += rec.headcount;
                dayO += rec.ot;
              }
            }
            totalOt += dayO;
            if (dayM > 0) {
              anyMeals += dayM;
              anyMealDays++;
            }
            if (dayS > 0) {
              anyStaff += dayS;
              anyStaffDays++;
            }
            if (isWeekday(d)) {
              if (dayM > 0) {
                wdMeals += dayM;
                wdMealDays++;
              }
              if (dayS > 0) {
                wdStaff += dayS;
                wdStaffDays++;
              }
            }
          }

          const avgMeals = wdMealDays > 0
            ? Math.round(wdMeals / wdMealDays)
            : anyMealDays > 0
              ? Math.round(anyMeals / anyMealDays)
              : 0;
          const avgStaff = wdStaffDays > 0
            ? Math.round(wdStaff / wdStaffDays)
            : anyStaffDays > 0
              ? Math.round(anyStaff / anyStaffDays)
              : 0;

          out.push({
            date: dates[dates.length - 1],
            label: `T${w}${isPartial ? '*' : ''}`,
            meals: avgMeals,
            headcount: avgStaff,
            otHours: round1(totalOt),
            efficiency: avgStaff > 0 ? round1(avgMeals / avgStaff) : 0,
            isPartial,
          });
        }
        return out;
      }

      const out = [];
      let w = 1;
      let wStart = yearStart;
      let wEnd = shiftDateISO(wStart, 6);
      while (wStart <= targetDate) {
        const effEnd = wEnd < targetDate ? wEnd : targetDate;
        const isPartial = targetDate < wEnd;
        const dates = listDates(wStart, effEnd);
        let wdMeals = 0;
        let wdMealDays = 0;
        let wdStaff = 0;
        let wdStaffDays = 0;
        let anyMeals = 0;
        let anyMealDays = 0;
        let anyStaff = 0;
        let anyStaffDays = 0;
        let totalOt = 0;

        for (const d of dates) {
          let dayM = 0;
          let dayS = 0;
          let dayO = 0;
          for (const c of locCodes) {
            const rec = dailyMap.get(`${c}:${d}`);
            if (rec) {
              dayM += rec.meals;
              dayS += rec.headcount;
              dayO += rec.ot;
            }
          }
          totalOt += dayO;
          if (dayM > 0) {
            anyMeals += dayM;
            anyMealDays++;
          }
          if (dayS > 0) {
            anyStaff += dayS;
            anyStaffDays++;
          }
          if (isWeekday(d)) {
            if (dayM > 0) {
              wdMeals += dayM;
              wdMealDays++;
            }
            if (dayS > 0) {
              wdStaff += dayS;
              wdStaffDays++;
            }
          }
        }

        const avgMeals = wdMealDays > 0
          ? Math.round(wdMeals / wdMealDays)
          : anyMealDays > 0
            ? Math.round(anyMeals / anyMealDays)
            : 0;
        const avgStaff = wdStaffDays > 0
          ? Math.round(wdStaff / wdStaffDays)
          : anyStaffDays > 0
            ? Math.round(anyStaff / anyStaffDays)
            : 0;

        out.push({
          date: effEnd,
          label: `T${w}${isPartial ? '*' : ''}`,
          meals: avgMeals,
          headcount: avgStaff,
          otHours: round1(totalOt),
          efficiency: avgStaff > 0 ? round1(avgMeals / avgStaff) : 0,
          isPartial,
        });

        w++;
        wStart = shiftDateISO(wEnd, 1);
        wEnd = shiftDateISO(wStart, 6);
      }
      return out;
    }

    // period === 'month': calendar months from Jan to month of targetDate
    const targetYear = Number(targetDate.slice(0, 4));
    const targetMonth = Number(targetDate.slice(5, 7));
    const out = [];
    for (let m = 1; m <= targetMonth; m++) {
      const ym = `${targetYear}-${String(m).padStart(2, '0')}`;
      const mStart = `${ym}-01`;
      const mFullEnd = `${ym}-${String(monthDaysCount(ym)).padStart(2, '0')}`;
      const effEnd = mFullEnd < targetDate ? mFullEnd : targetDate;
      const isPartial = targetDate < mFullEnd;
      const dates = listDates(mStart, effEnd);

      let wdMeals = 0;
      let wdMealDays = 0;
      let wdStaff = 0;
      let wdStaffDays = 0;
      let anyMeals = 0;
      let anyMealDays = 0;
      let anyStaff = 0;
      let anyStaffDays = 0;
      let totalOt = 0;

      for (const d of dates) {
        let dayM = 0;
        let dayS = 0;
        let dayO = 0;
        for (const c of locCodes) {
          const rec = dailyMap.get(`${c}:${d}`);
          if (rec) {
            dayM += rec.meals;
            dayS += rec.headcount;
            dayO += rec.ot;
          }
        }
        totalOt += dayO;
        if (dayM > 0) {
          anyMeals += dayM;
          anyMealDays++;
        }
        if (dayS > 0) {
          anyStaff += dayS;
          anyStaffDays++;
        }
        if (isWeekday(d)) {
          if (dayM > 0) {
            wdMeals += dayM;
            wdMealDays++;
          }
          if (dayS > 0) {
            wdStaff += dayS;
            wdStaffDays++;
          }
        }
      }

      const avgMeals = wdMealDays > 0
        ? Math.round(wdMeals / wdMealDays)
        : anyMealDays > 0
          ? Math.round(anyMeals / anyMealDays)
          : 0;
      const avgStaff = wdStaffDays > 0
        ? Math.round(wdStaff / wdStaffDays)
        : anyStaffDays > 0
          ? Math.round(anyStaff / anyStaffDays)
          : 0;

      out.push({
        date: effEnd,
        label: `Th${m}${isPartial ? '*' : ''}`,
        meals: avgMeals,
        headcount: avgStaff,
        otHours: round1(totalOt),
        efficiency: avgStaff > 0 ? round1(avgMeals / avgStaff) : 0,
        isPartial,
      });
    }
    return out;
  }

  function computeSiteSummary(loc) {
    const curr = siteMetricsInRange(loc.code_number, currDates);
    const prev = siteMetricsInRange(loc.code_number, prevDates);
    const mealDelta = curr.avgMeals - prev.avgMeals;
    const mealDeltaPct = pctChange(curr.avgMeals, prev.avgMeals);
    const staffDelta = curr.avgStaff - prev.avgStaff;
    const staffDeltaPct = pctChange(curr.avgStaff, prev.avgStaff);
    const otDelta = round1(curr.totalOt - prev.totalOt);
    const otDeltaPct = pctChange(curr.totalOt, prev.totalOt);
    const effDelta = round1(curr.eff - prev.eff);
    const effDeltaPct = pctChange(curr.eff, prev.eff);
    const alertLevel = getAlertLevel(mealDeltaPct, thr);
    const diag = getDiagnosis(mealDelta, staffDelta, otDelta);
    return {
      code_number: loc.code_number,
      location_name: loc.location_name,
      sm_name: loc.sm_name || '-',
      am_name: loc.am_name || '-',
      blockLabel: formatBlockLabel(loc.operating_block),
      industry: loc.industry || 'Khác',
      group_ab: loc.group_ab || '-',
      meals: { curr: curr.avgMeals, prev: prev.avgMeals, delta: mealDelta, deltaPct: mealDeltaPct },
      headcount: { curr: curr.avgStaff, prev: prev.avgStaff, delta: staffDelta, deltaPct: staffDeltaPct },
      otHours: { curr: curr.totalOt, prev: prev.totalOt, delta: otDelta, deltaPct: otDeltaPct },
      efficiency: { curr: curr.eff, prev: prev.eff, delta: effDelta, deltaPct: effDeltaPct },
      alertLevel,
      diagnosisKey: diag.key,
      diagnosisText: diag.text,
    };
  }

  function sortDropSites(list) {
    const rk = { critical: 0, warning: 1, stable: 2 };
    return list
      .filter((s) => s.meals.deltaPct < 0)
      .sort((a, b) => {
        if (rk[a.alertLevel] !== rk[b.alertLevel]) return rk[a.alertLevel] - rk[b.alertLevel];
        const aRed = a.diagnosisKey === 'check_productivity' ? 1 : 0;
        const bRed = b.diagnosisKey === 'check_productivity' ? 1 : 0;
        if (aRed !== bRed) return bRed - aRed;
        return a.meals.deltaPct - b.meals.deltaPct;
      });
  }

  // Section 2: Filtered trend (day: 30 days, week: all weeks in year, month: all months in year)
  const trendSeries = buildTrendSeriesForCodes(codes);

  // Section 3: Alert summary by operating block (Toàn công ty + FS 1..5 + HCM)
  const totals = {
    stable: sites.filter((s) => s.alertLevel === 'stable').length,
    warning: sites.filter((s) => s.alertLevel === 'warning').length,
    critical: sites.filter((s) => s.alertLevel === 'critical').length,
    mealDeltaPct: summaryCards.meals.deltaPct,
  };

  const blockSummaryRows = [
    {
      scopeKey: 'ALL',
      scopeLabel: 'Toàn công ty',
      stable: totals.stable,
      warning: totals.warning,
      critical: totals.critical,
      mealDeltaPct: totals.mealDeltaPct,
    },
  ];

  const blocksToList = CANONICAL_BLOCKS.filter((b) =>
    block && block !== 'ALL' ? formatBlockLabel(block) === b : true
  );

  for (const b of blocksToList) {
    const bSites = sites.filter((s) => s.blockLabel === b);
    const bCurr = bSites.reduce((s, r) => s + r.meals.curr, 0);
    const bPrev = bSites.reduce((s, r) => s + r.meals.prev, 0);
    blockSummaryRows.push({
      scopeKey: b,
      scopeLabel: b,
      stable: bSites.filter((s) => s.alertLevel === 'stable').length,
      warning: bSites.filter((s) => s.alertLevel === 'warning').length,
      critical: bSites.filter((s) => s.alertLevel === 'critical').length,
      mealDeltaPct: pctChange(bCurr, bPrev),
    });
  }

  // Section 4: Trends by each operating block (Rule 6.3: IGNORE block filter to always show all 6 blocks)
  const sec4Locs = filterLocations(userLocations, { groupAb, block: 'ALL', industry });
  const sec4Sites = sec4Locs.map(computeSiteSummary);
  const blockTrends = CANONICAL_BLOCKS.map((b) => {
    const bLocs = sec4Locs.filter((l) => formatBlockLabel(l.operating_block) === b);
    const bCodes = bLocs.map((l) => l.code_number);
    const bSites = sec4Sites.filter((s) => s.blockLabel === b);
    const bCurr = bSites.reduce((s, r) => s + r.meals.curr, 0);
    const bPrev = bSites.reduce((s, r) => s + r.meals.prev, 0);

    return {
      blockLabel: b,
      mealDeltaPct: pctChange(bCurr, bPrev),
      siteCount: bLocs.length,
      warnCount: bSites.filter((s) => s.alertLevel !== 'stable').length,
      dropSites: sortDropSites(bSites),
      points: buildTrendSeriesForCodes(bCodes),
    };
  });

  // Section 5: Trends by industry group (2 canonical groups: 'Điện thoại' on top, 'Khác' below)
  const sec5Locs = filterLocations(userLocations, { groupAb, block, industry: 'ALL' });
  const sec5Sites = sec5Locs.map(computeSiteSummary);
  const normIndustry = (raw) => (String(raw || '').trim() === 'Điện thoại' ? 'Điện thoại' : 'Khác');
  const industryTrends = ['Điện thoại', 'Khác'].map((ind) => {
    const iLocs = sec5Locs.filter((l) => normIndustry(l.industry) === ind);
    const iCodes = iLocs.map((l) => l.code_number);
    const iSites = sec5Sites.filter((s) => normIndustry(s.industry) === ind);
    const iCurr = iSites.reduce((s, r) => s + r.meals.curr, 0);
    const iPrev = iSites.reduce((s, r) => s + r.meals.prev, 0);

    return {
      industry: ind,
      mealDeltaPct: pctChange(iCurr, iPrev),
      siteCount: iLocs.length,
      warnCount: iSites.filter((s) => s.alertLevel !== 'stable').length,
      dropSites: sortDropSites(iSites),
      points: buildTrendSeriesForCodes(iCodes),
    };
  });

  const demoStatus = checkDemoStatus(targetDate.slice(0, 7));

  return {
    meta: {
      latestDate,
      refDate: targetDate,
      period,
      currRange: { start: currStart, end: currEnd },
      prevRange: { start: prevStart, end: prevEnd },
      thresholdPct: thr,
      ...demoStatus,
      filterOptions,
    },
    summaryCards,
    trendSeries,
    trend30Days: trendSeries,
    alertSummary: {
      totals,
      rows: blockSummaryRows,
    },
    blockTrends,
    industryTrends,
    sites: sites.filter((s) => s.meals.curr > 0),
  };
}

/**
 * SCREEN 2: Monthly OT Forecast & Efficiency (7 KPI + Sections 6 -> 8)
 */
function computeOtForecast({ userLocations, refDate, groupAb = 'ALL', block = 'ALL', industry = 'ALL' }) {
  const latestDate = getLatestMealDate();
  const targetDate = clampRefDate(refDate, latestDate);

  const currMonth = targetDate.slice(0, 7);
  const prevMonth = prevMonthISO(currMonth);
  const elapsedDays = Number(targetDate.slice(8, 10));
  const totalDays = monthDaysCount(currMonth);

  // Rule 6.3: All months from T1 of targetDate's year up to currMonth
  const targetYear = Number(targetDate.slice(0, 4));
  const targetMonthNum = Number(targetDate.slice(5, 7));
  const trendMonths = [];
  for (let m = 1; m <= targetMonthNum; m++) {
    trendMonths.push(`${targetYear}-${String(m).padStart(2, '0')}`);
  }
  const earliestMonth = trendMonths[0];
  const queryStart = `${earliestMonth}-01`;

  const filterOptions = extractFilterOptions(userLocations);
  const scopedLocs = filterLocations(userLocations, { groupAb, block, industry });
  const codes = scopedLocs.map((l) => l.code_number);

  const dailyMap = loadDailyDataMap(codes, queryStart, targetDate);

  // Load monthly OT plans for currMonth
  const planMap = new Map();
  if (codes.length > 0) {
    const placeholders = codes.map(() => '?').join(',');
    const planRows = db
      .prepare(`SELECT code_number, plan_ot_hours FROM monthly_ot_plans WHERE month = ? AND code_number IN (${placeholders})`)
      .all(currMonth, ...codes);
    for (const r of planRows) {
      planMap.set(r.code_number, Number(r.plan_ot_hours) || 0);
    }
  }

  // Remaining days in currMonth strictly after targetDate
  let remWeekdays = 0;
  let remSaturdays = 0;
  let remSundays = 0;
  for (let day = elapsedDays + 1; day <= totalDays; day++) {
    const iso = `${currMonth}-${String(day).padStart(2, '0')}`;
    const dow = getDow(iso);
    if (dow === 6) remSaturdays++;
    else if (dow === 0) remSundays++;
    else remWeekdays++;
  }

  // Precompute date lists per month
  const monthDatesMap = new Map();
  for (const ym of trendMonths) {
    const lastDay = ym === currMonth ? targetDate : `${ym}-${String(monthDaysCount(ym)).padStart(2, '0')}`;
    monthDatesMap.set(ym, listDates(`${ym}-01`, lastDay));
  }

  function siteMonthStats(code, ym) {
    const dates = monthDatesMap.get(ym) || [];
    let totalOt = 0;
    let wdOt = 0;
    let wdOtDays = 0;
    let satOt = 0;
    let satOtDays = 0;
    let sunOt = 0;
    let sunOtDays = 0;

    let wdMeals = 0;
    let wdMealDays = 0;
    let wdStaff = 0;
    let wdStaffDays = 0;

    for (const d of dates) {
      const rec = dailyMap.get(`${code}:${d}`);
      if (!rec) continue;
      const dow = getDow(d);
      totalOt += rec.ot;
      if (dow === 6) {
        if (rec.hasHrOt) {
          satOt += rec.ot;
          satOtDays++;
        }
      } else if (dow === 0) {
        if (rec.hasHrOt) {
          sunOt += rec.ot;
          sunOtDays++;
        }
      } else {
        if (rec.hasHrOt) {
          wdOt += rec.ot;
          wdOtDays++;
        }
        if (rec.meals > 0) {
          wdMeals += rec.meals;
          wdMealDays++;
        }
        if (rec.headcount > 0) {
          wdStaff += rec.headcount;
          wdStaffDays++;
        }
      }
    }

    const avgWdMeals = wdMealDays > 0 ? wdMeals / wdMealDays : 0;
    const avgWdStaff = wdStaffDays > 0 ? wdStaff / wdStaffDays : 0;
    const eff = avgWdStaff > 0 ? round1(avgWdMeals / avgWdStaff) : 0;

    return {
      rawTotalOt: totalOt,
      totalOt: round1(totalOt),
      avgWdOt: wdOtDays > 0 ? wdOt / wdOtDays : 0,
      avgSatOt: satOtDays > 0 ? satOt / satOtDays : null,
      avgSunOt: sunOtDays > 0 ? sunOt / sunOtDays : null,
      avgWdMeals,
      avgWdStaff,
      eff,
    };
  }

  // Per-site calculations (Section 8)
  const sites = scopedLocs.map((loc) => {
    const prevS = siteMonthStats(loc.code_number, prevMonth);
    const currS = siteMonthStats(loc.code_number, currMonth);

    const avgWdOt = currS.avgWdOt;
    const avgSatOt = currS.avgSatOt !== null ? currS.avgSatOt : (prevS.avgSatOt || 0);
    const avgSunOt = currS.avgSunOt !== null ? currS.avgSunOt : (prevS.avgSunOt || 0);

    // Exact spec formula:
    // OT dự tính = OT lũy kế + (TB OT ngày thường * số ngày thường còn lại) + (TB OT thứ 7 * số thứ 7 còn lại) + (TB OT CN * số CN còn lại)
    const rawForecastOt =
      currS.rawTotalOt + avgWdOt * remWeekdays + avgSatOt * remSaturdays + avgSunOt * remSundays;
    const forecastOt = Math.round(rawForecastOt);
    const rawPrevActualOt = prevS.rawTotalOt;
    const prevActualOt = Math.round(rawPrevActualOt);
    const rawPlanOt = planMap.get(loc.code_number) || 0;
    const planOt = Math.round(rawPlanOt);

    const diffVsPlan = forecastOt - planOt;
    const diffVsPlanPct = pctChange(rawForecastOt, rawPlanOt);
    const diffVsPrev = forecastOt - prevActualOt;
    const diffVsPrevPct = pctChange(rawForecastOt, rawPrevActualOt);

    const effDiffPct = pctChange(currS.eff, prevS.eff);
    const status = getOtStatus(rawForecastOt, rawPlanOt);

    // Monthly sparklines (OT & Headcount)
    const otTrend = [];
    const headcountTrend = [];
    for (const ym of trendMonths) {
      const ms = ym === currMonth ? currS : ym === prevMonth ? prevS : siteMonthStats(loc.code_number, ym);
      const mLabel = `T${Number(ym.slice(5, 7))}`;
      otTrend.push({
        month: ym,
        label: mLabel,
        value: ym === currMonth ? forecastOt : Math.round(ms.totalOt),
      });
      headcountTrend.push({
        month: ym,
        label: mLabel,
        value: Math.round(ms.avgWdStaff),
      });
    }

    return {
      code_number: loc.code_number,
      location_name: loc.location_name,
      sm_name: loc.sm_name || '-',
      am_name: loc.am_name || '-',
      blockLabel: formatBlockLabel(loc.operating_block),
      industry: loc.industry || 'Khác',
      group_ab: loc.group_ab || '-',
      prevActualOt,
      planOt,
      ytdOt: Math.round(currS.rawTotalOt),
      forecastOt,
      rawPrevActualOt,
      rawPlanOt,
      rawYtdOt: currS.rawTotalOt,
      rawForecastOt,
      diffVsPlan,
      diffVsPlanPct,
      diffVsPrev,
      diffVsPrevPct,
      prevEfficiency: prevS.eff,
      currEfficiency: currS.eff,
      effDiffPct,
      prevAvgWdMeals: prevS.avgWdMeals,
      prevAvgWdStaff: prevS.avgWdStaff,
      currAvgWdMeals: currS.avgWdMeals,
      currAvgWdStaff: currS.avgWdStaff,
      otTrend,
      headcountTrend,
      status,
    };
  });

  // Sort Section 8: over-plan sites on top, descending by diffVsPlan
  sites.sort((a, b) => b.diffVsPlan - a.diffVsPlan);

  function aggregateGroup(siteList) {
    const prevActualOt = siteList.reduce((s, r) => s + r.rawPrevActualOt, 0);
    const planOt = siteList.reduce((s, r) => s + r.rawPlanOt, 0);
    const ytdOt = siteList.reduce((s, r) => s + r.rawYtdOt, 0);
    const forecastOt = siteList.reduce((s, r) => s + r.rawForecastOt, 0);

    const prevMeals = siteList.reduce((s, r) => s + r.prevAvgWdMeals, 0);
    const prevStaff = siteList.reduce((s, r) => s + r.prevAvgWdStaff, 0);
    const currMeals = siteList.reduce((s, r) => s + r.currAvgWdMeals, 0);
    const currStaff = siteList.reduce((s, r) => s + r.currAvgWdStaff, 0);

    const prevEfficiency = prevStaff > 0 ? round1(prevMeals / prevStaff) : 0;
    const currEfficiency = currStaff > 0 ? round1(currMeals / currStaff) : 0;

    return {
      prevActualOt: Math.round(prevActualOt),
      planOt: Math.round(planOt),
      ytdOt: Math.round(ytdOt),
      forecastOt: Math.round(forecastOt),
      diffVsPlan: Math.round(forecastOt - planOt),
      diffVsPlanPct: pctChange(forecastOt, planOt),
      diffVsPrev: Math.round(forecastOt - prevActualOt),
      diffVsPrevPct: pctChange(forecastOt, prevActualOt),
      prevEfficiency,
      currEfficiency,
      effDiffPct: pctChange(currEfficiency, prevEfficiency),
      status: getOtStatus(forecastOt, planOt),
      overPlanCount: siteList.filter((r) => r.status !== 'within_plan').length,
      criticalOverCount: siteList.filter((r) => r.status === 'critical_over').length,
    };
  }

  const companyAgg = aggregateGroup(sites);

  // 7 KPI cards
  const kpis = {
    ...companyAgg,
    elapsedDays,
    totalDays,
    prevMonthLabel: `T${Number(prevMonth.slice(5, 7))}`,
    currMonthLabel: `T${Number(currMonth.slice(5, 7))}`,
  };

  // Section 7 (formerly 6): Monthly trend (Headcount, OT, Efficiency from T1 to current month)
  function buildMonthlySeries(locSubset) {
    return trendMonths.map((ym) => {
      const dates = monthDatesMap.get(ym) || [];
      let wdTotalMeals = 0;
      let wdMealDays = 0;
      let wdTotalStaff = 0;
      let wdStaffDays = 0;
      let totalOt = 0;

      for (const d of dates) {
        let dayMeals = 0;
        let dayStaff = 0;
        let dayOt = 0;
        for (const loc of locSubset) {
          const rec = dailyMap.get(`${loc.code_number}:${d}`);
          if (!rec) continue;
          dayMeals += rec.meals;
          dayStaff += rec.headcount;
          dayOt += rec.ot;
        }
        totalOt += dayOt;
        if (isWeekday(d)) {
          if (dayMeals > 0) {
            wdTotalMeals += dayMeals;
            wdMealDays++;
          }
          if (dayStaff > 0) {
            wdTotalStaff += dayStaff;
            wdStaffDays++;
          }
        }
      }

      const avgWdMeals = wdMealDays > 0 ? wdTotalMeals / wdMealDays : 0;
      const avgWdStaff = wdStaffDays > 0 ? wdTotalStaff / wdStaffDays : 0;
      const isPartial = ym === currMonth && elapsedDays < totalDays;
      return {
        month: ym,
        label: `T${Number(ym.slice(5, 7))}${isPartial ? '*' : ''}`,
        shortLabel: `T${Number(ym.slice(5, 7))}${isPartial ? '*' : ''}`,
        headcount: Math.round(avgWdStaff),
        otHours: Math.round(totalOt),
        efficiency: avgWdStaff > 0 ? round1(avgWdMeals / avgWdStaff) : 0,
        isForecast: isPartial,
      };
    });
  }

  const monthlyTrend = buildMonthlySeries(scopedLocs);
  const monthlyTrendByBlock = { ALL: monthlyTrend };
  const blocksToList = CANONICAL_BLOCKS.filter((b) =>
    block && block !== 'ALL' ? formatBlockLabel(block) === b : true
  );
  for (const b of blocksToList) {
    monthlyTrendByBlock[b] = buildMonthlySeries(
      scopedLocs.filter((l) => formatBlockLabel(l.operating_block) === b)
    );
  }

  // Section 7: Block summary (Toàn công ty + FS 1..5 + HCM)
  const blockSummary = [
    {
      scopeKey: 'ALL',
      scopeLabel: 'Toàn công ty',
      ...companyAgg,
    },
  ];
  for (const b of blocksToList) {
    const bSites = sites.filter((s) => s.blockLabel === b);
    blockSummary.push({
      scopeKey: b,
      scopeLabel: b,
      ...aggregateGroup(bSites),
    });
  }

  const demoStatus = checkDemoStatus(currMonth);

  return {
    meta: {
      latestDate,
      refDate: targetDate,
      currMonth,
      prevMonth,
      currMonthLabel: `T${Number(currMonth.slice(5, 7))}`,
      prevMonthLabel: `T${Number(prevMonth.slice(5, 7))}`,
      elapsedDays,
      totalDays,
      remainingDays: { weekdays: remWeekdays, saturdays: remSaturdays, sundays: remSundays },
      ...demoStatus,
      filterOptions,
    },
    kpis,
    monthlyTrend,
    monthlyTrendByBlock,
    blockSummary,
    sites: sites.map(({ prevAvgWdMeals, prevAvgWdStaff, currAvgWdMeals, currAvgWdStaff, ...rest }) => rest),
  };
}

module.exports = {
  CANONICAL_BLOCKS,
  formatBlockLabel,
  computeHrOtAlerts,
  computeOtForecast,
};
