import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { Search, AlertCircle, X } from 'lucide-react';
import { apiFetch } from '../api';
import { useI18n } from '../context/I18nContext';
import HrOtFilterBar from './HrOtFilterBar';
import {
  MC_COLORS,
  FourLaneChart,
  ThreeLaneMonthlyChart,
  TinySparkline,
} from './MultiLaneSvgChart';

function fmtInt(v) {
  return Math.round(Number(v) || 0).toLocaleString('vi-VN');
}

function fmtDec(v, digits = 1) {
  return Number(v || 0).toFixed(digits);
}

function fmtSignedInt(v) {
  const n = Math.round(Number(v) || 0);
  return n > 0 ? `+${fmtInt(n)}` : fmtInt(n);
}

function fmtSignedDec(v, digits = 1) {
  const n = Number(v) || 0;
  return `${n > 0 ? '+' : ''}${n.toFixed(digits)}`;
}

function fmtPct(v) {
  const n = Number(v) || 0;
  return `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;
}

function SectionHeading({ children, right }) {
  return (
    <div className="flex items-center gap-1.5 mb-1.5 min-w-0">
      <span className="w-1 h-3.5 bg-[#0b1f6b] rounded-[1px] shrink-0" />
      <h3 className="text-[13px] font-bold text-[#0b1f6b] truncate">{children}</h3>
      <div className="flex-1" />
      {right}
    </div>
  );
}

/** Horizontal comparison bar meter (.bm in HTML) */
function BarMeter({ title, curr, prev, deltaPct, color, t }) {
  const maxVal = Math.max(Number(curr) || 0, Number(prev) || 0, 1);
  const wCurr = ((Number(curr) || 0) / maxVal) * 62;
  const wPrev = ((Number(prev) || 0) / maxVal) * 62;
  const pctCls = deltaPct < 0 ? 'text-[#d62839]' : 'text-[#1d9a55]';

  return (
    <div className="mb-2.5">
      <div className="flex items-center justify-between text-[11px] text-[#7a85a3]">
        <span className="truncate">{title}</span>
        <b className={`text-xs tabular-nums ${pctCls}`}>{fmtPct(deltaPct)}</b>
      </div>
      <div className="flex items-center gap-1.5 mt-1 text-[11px]">
        <span className="w-12 text-[#7a85a3] shrink-0">{t('d1ThisPeriod')}</span>
        <span
          className="block h-3.5 rounded-[2px] shrink-0 transition-all"
          style={{ width: `${Math.max(2, wCurr)}%`, backgroundColor: color }}
        />
        <span className="font-semibold text-[#2a3350] tabular-nums">{fmtInt(curr)}</span>
      </div>
      <div className="flex items-center gap-1.5 mt-1 text-[11px]">
        <span className="w-12 text-[#7a85a3] shrink-0">{t('d1PrevPeriod')}</span>
        <span
          className="block h-3.5 rounded-[2px] shrink-0 transition-all"
          style={{ width: `${Math.max(2, wPrev)}%`, backgroundColor: color, opacity: 0.4 }}
        />
        <span className="text-[#7a85a3] tabular-nums">{fmtInt(prev)}</span>
      </div>
    </div>
  );
}

export default function Dashboard1Page() {
  const { t, tIndustry, lang, formatMonthLabel, formatTrendLabel } = useI18n();

  // Shared top-level state across BOTH tabs
  const [activeTab, setActiveTab] = useState('meals'); // 'meals' | 'hrot'
  const [period, setPeriod] = useState('day');
  const [refDate, setRefDate] = useState('');
  const [groupAb, setGroupAb] = useState('ALL');
  const [block, setBlock] = useState('ALL');
  const [industry, setIndustry] = useState('ALL');
  const [threshold, setThreshold] = useState(3);

  // Tab 1 state
  const [s1Data, setS1Data] = useState(null);
  const [s1Search, setS1Search] = useState('');

  // Tab 2 state
  const [s2Data, setS2Data] = useState(null);
  const [s2TrendBlock, setS2TrendBlock] = useState('ALL');
  const [s2Table8Block, setS2Table8Block] = useState('ALL');
  const [s2Search, setS2Search] = useState('');
  const table8Ref = useRef(null);

  // Shared loading / error / Quick-Confirm modal
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [quickModal, setQuickModal] = useState(null);
  // quickModal = { type: 'meals_block' | 'meals_industry' | 'ot_block', key, title }

  const fetchTab1 = useCallback(async () => {
    const params = new URLSearchParams();
    params.set('period', period);
    if (refDate) params.set('refDate', refDate);
    if (groupAb !== 'ALL') params.set('group_ab', groupAb);
    if (block !== 'ALL') params.set('block', block);
    if (industry !== 'ALL') params.set('industry', industry);
    params.set('threshold', String(threshold));
    const res = await apiFetch(`/api/dashboard/hr-ot-alerts?${params.toString()}`);
    setS1Data(res);
    if (!refDate && res?.meta?.refDate) setRefDate(res.meta.refDate);
  }, [period, refDate, groupAb, block, industry, threshold]);

  const fetchTab2 = useCallback(async () => {
    const params = new URLSearchParams();
    if (refDate) params.set('refDate', refDate);
    if (groupAb !== 'ALL') params.set('group_ab', groupAb);
    if (block !== 'ALL') params.set('block', block);
    if (industry !== 'ALL') params.set('industry', industry);
    const res = await apiFetch(`/api/dashboard/ot-forecast?${params.toString()}`);
    setS2Data(res);
    if (!refDate && res?.meta?.refDate) setRefDate(res.meta.refDate);
  }, [refDate, groupAb, block, industry]);

  const fetchCurrent = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (activeTab === 'meals') {
        await fetchTab1();
      } else {
        await fetchTab2();
      }
    } catch (err) {
      setError(err.message || 'Không thể tải dữ liệu Dashboard');
    } finally {
      setLoading(false);
    }
  }, [activeTab, fetchTab1, fetchTab2]);

  useEffect(() => {
    fetchCurrent();
  }, [fetchCurrent]);

  useEffect(() => {
    setS2Table8Block('ALL');
  }, [block]);

  // Helpers
  function translateDiagnosis(key, fallback) {
    switch (key) {
      case 'no_meal_drop':
        return t('mcDiagNoMealDrop');
      case 'check_productivity':
        return t('mcDiagCheckProd');
      case 'ot_down_staff_flat':
        return t('mcDiagOtDownStaffFlat');
      case 'staff_down_ot_flat':
        return t('mcDiagStaffDownOtFlat');
      case 'sync_drop':
        return t('mcDiagSyncDrop');
      default:
        return fallback;
    }
  }

  function alertBadge(level, textOverride) {
    if (level === 'critical') {
      return (
        <span className="inline-block rounded-full px-2 py-0.5 font-bold text-[10.5px] bg-[#fde3e6] text-[#d62839] whitespace-nowrap">
          {textOverride || t('d1StatusSevere')}
        </span>
      );
    }
    if (level === 'warning') {
      return (
        <span className="inline-block rounded-full px-2 py-0.5 font-bold text-[10.5px] bg-[#fff1d1] text-[#c77700] whitespace-nowrap">
          {textOverride || t('d1StatusWarn')}
        </span>
      );
    }
    return (
      <span className="inline-block rounded-full px-2 py-0.5 font-bold text-[10.5px] bg-[#e8f7ee] text-[#1d9a55] whitespace-nowrap">
        {textOverride || t('d1StatusStable')}
      </span>
    );
  }

  function otStatusBadge(status) {
    if (status === 'critical_over') {
      return (
        <span className="inline-block rounded-full px-2 py-0.5 font-bold text-[10px] bg-[#fde3e6] text-[#d62839] whitespace-nowrap">
          {t('mcOtCriticalOver')}
        </span>
      );
    }
    if (status === 'over_plan') {
      return (
        <span className="inline-block rounded-full px-2 py-0.5 font-bold text-[10px] bg-[#fff1d1] text-[#c77700] whitespace-nowrap">
          {t('mcOtOverPlan')}
        </span>
      );
    }
    return (
      <span className="inline-block rounded-full px-2 py-0.5 font-bold text-[10px] bg-[#e8f7ee] text-[#1d9a55] whitespace-nowrap">
        {t('mcOtWithinPlan')}
      </span>
    );
  }

  function pctBadgeLevel(pctVal) {
    if (pctVal <= -10) return 'critical';
    if (pctVal <= -threshold) return 'warning';
    return 'stable';
  }

  // Tab 1 derived lists
  const s1Sites = useMemo(() => {
    const list = s1Data?.sites || [];
    const q = s1Search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.location_name.toLowerCase().includes(q) ||
        s.code_number.toLowerCase().includes(q) ||
        s.sm_name.toLowerCase().includes(q) ||
        s.am_name.toLowerCase().includes(q) ||
        s.blockLabel.toLowerCase().includes(q)
    );
  }, [s1Data, s1Search]);

  // Tab 2 derived lists
  const s2Sites = useMemo(() => {
    let list = s2Data?.sites || [];
    if (s2Table8Block !== 'ALL') {
      list = list.filter((s) => s.blockLabel === s2Table8Block);
    }
    const q = s2Search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.location_name.toLowerCase().includes(q) ||
        s.code_number.toLowerCase().includes(q) ||
        s.sm_name.toLowerCase().includes(q) ||
        s.am_name.toLowerCase().includes(q) ||
        s.blockLabel.toLowerCase().includes(q)
    );
  }, [s2Data, s2Table8Block, s2Search]);

  // Quick-Confirm Modal computed rows
  const quickModalRows = useMemo(() => {
    if (!quickModal) return [];
    if (quickModal.type === 'meals_block') {
      const bt = (s1Data?.blockTrends || []).find((b) => b.blockLabel === quickModal.key);
      if (bt?.dropSites) return bt.dropSites;
      const all = s1Data?.sites || [];
      return all.filter((s) => s.blockLabel === quickModal.key && s.meals.deltaPct < 0);
    }
    if (quickModal.type === 'meals_industry') {
      const it = (s1Data?.industryTrends || []).find((i) => i.industry === quickModal.key);
      if (it?.dropSites) return it.dropSites;
      const all = s1Data?.sites || [];
      return all.filter((s) => s.industry === quickModal.key && s.meals.deltaPct < 0);
    }
    if (quickModal.type === 'ot_block') {
      const all = s2Data?.sites || [];
      return all
        .filter((s) => (quickModal.key === 'ALL' || s.blockLabel === quickModal.key) && (!quickModal.onlyOver || s.status !== 'within_plan'))
        .sort((a, b) => b.diffVsPlan - a.diffVsPlan);
    }
    return [];
  }, [quickModal, s1Data, s2Data]);

  const activeMeta = activeTab === 'meals' ? s1Data?.meta : s2Data?.meta;
  const fourLabels = [t('mcMeals'), t('mcStaff'), t('mcOtHours'), t('mcEfficiency')];
  const threeLabels = [t('mcStaffAvgWeekday'), t('mcTotalOtHours'), t('mcEfficiencyPerPerson')];

  const sc = s1Data?.summaryCards;
  const totals = s1Data?.alertSummary?.totals || { stable: 0, warning: 0, critical: 0 };

  const kpis = s2Data?.kpis;
  const prevM = formatMonthLabel(kpis?.prevMonthLabel || 'T-1');
  const currM = formatMonthLabel(kpis?.currMonthLabel || 'T');
  const s2TrendTitle = period === 'week' ? t('mcS2TitleWeek') : period === 'month' ? t('mcS2TitleMonth') : t('mcS2Title');
  const trendLabelFmt = useCallback((lbl) => formatTrendLabel(lbl, period), [formatTrendLabel, period]);
  const trendPrefixStr = period === 'day' ? t('day') : '';
  const s2MonthlyPoints =
    (s2Data?.monthlyTrendByBlock && s2Data.monthlyTrendByBlock[s2TrendBlock]) ||
    s2Data?.monthlyTrend ||
    [];

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Unified Header with [M] Mealcount | [Suất ăn | Nhân sự & OT] + Filters */}
      <HrOtFilterBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        period={period}
        onPeriodChange={setPeriod}
        refDate={refDate || activeMeta?.refDate || ''}
        onRefDateChange={setRefDate}
        groupAb={groupAb}
        onGroupAbChange={setGroupAb}
        block={block}
        onBlockChange={setBlock}
        industry={industry}
        onIndustryChange={setIndustry}
        threshold={threshold}
        onThresholdChange={setThreshold}
        filterOptions={activeMeta?.filterOptions}
        isDemoData={Boolean(activeMeta?.isDemoData)}
        loading={loading}
        onRefresh={fetchCurrent}
        onImportSuccess={() => {
          fetchTab1();
          fetchTab2();
        }}
      />

      {error && (
        <div className="m-3 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* ==================== TAB 1: SUẤT ĂN ==================== */}
      {activeTab === 'meals' && (
        <div className="p-3 space-y-3">
          {/* Row 1 (.r1): 0.8fr | 2.3fr | 0.95fr */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
            {/* Section 1: Bar meters */}
            <div className="xl:col-span-3 flex flex-col">
              <SectionHeading>{t('mcS1Title')}</SectionHeading>
              <div className="flex-1 border border-[#e6e9f2] rounded-md p-2.5 bg-white">
                <BarMeter
                  title={period === 'day' ? t('mcMealsInDay') : t('mcMealsAvgWeekday')}
                  curr={sc?.meals?.curr}
                  prev={sc?.meals?.prev}
                  deltaPct={sc?.meals?.deltaPct ?? 0}
                  color={MC_COLORS[0]}
                  t={t}
                />
                <BarMeter
                  title={period === 'day' ? t('mcStaff') : t('mcStaffAvgWeekday')}
                  curr={sc?.headcount?.curr}
                  prev={sc?.headcount?.prev}
                  deltaPct={sc?.headcount?.deltaPct ?? 0}
                  color={MC_COLORS[1]}
                  t={t}
                />
                <BarMeter
                  title={t('mcOtHours')}
                  curr={sc?.otHours?.curr}
                  prev={sc?.otHours?.prev}
                  deltaPct={sc?.otHours?.deltaPct ?? 0}
                  color={MC_COLORS[2]}
                  t={t}
                />
              </div>
            </div>

            {/* Section 2: 30-day 4-lane SVG chart */}
            <div className="xl:col-span-6 flex flex-col">
              <SectionHeading
                right={
                  <div className="flex items-center gap-2.5 text-[10.5px] text-[#7a85a3] shrink-0">
                    {fourLabels.map((lbl, idx) => (
                      <span key={lbl} className="inline-flex items-center gap-1">
                        <span
                          className="inline-block w-2.5 h-[3px] rounded-xs"
                          style={{ backgroundColor: MC_COLORS[idx] }}
                        />
                        {lbl}
                      </span>
                    ))}
                  </div>
                }
              >
                {s2TrendTitle}
              </SectionHeading>
              <div className="flex-1 border border-[#e6e9f2] rounded-md p-1.5 bg-white min-h-[245px]">
                <FourLaneChart
                  points={s1Data?.trendSeries || s1Data?.trend30Days || []}
                  labels={fourLabels}
                  height={235}
                  periodPrefix={trendPrefixStr}
                  formatLabel={trendLabelFmt}
                  partialNote={t('mcPartialPeriodNote')}
                />
              </div>
            </div>

            {/* Section 3: Alert summary */}
            <div className="xl:col-span-3 flex flex-col">
              <SectionHeading>{t('mcS3Title')}</SectionHeading>
              <div className="grid grid-cols-3 gap-1.5 mb-1.5">
                <div className="rounded-md bg-[#e8f7ee] text-[#1d9a55] py-1 px-2 text-center">
                  <b className="block text-2xl leading-tight tabular-nums">{totals.stable}</b>
                  <span className="text-[11px] font-medium">{t('d1StatusStable')}</span>
                </div>
                <div className="rounded-md bg-[#fff1d1] text-[#c77700] py-1 px-2 text-center">
                  <b className="block text-2xl leading-tight tabular-nums">{totals.warning}</b>
                  <span className="text-[11px] font-medium">{t('d1StatusWarn')}</span>
                </div>
                <div className="rounded-md bg-[#fde3e6] text-[#d62839] py-1 px-2 text-center">
                  <b className="block text-2xl leading-tight tabular-nums">{totals.critical}</b>
                  <span className="text-[11px] font-medium">{t('d1StatusSevere')}</span>
                </div>
              </div>
              <div className="flex-1 overflow-auto border border-[#e6e9f2] rounded-md">
                <table className="w-full text-[11px] border-collapse">
                  <thead className="sticky top-0 bg-[#f4f6fb] text-[#0b1f6b]">
                    <tr>
                      <th className="py-1 px-1.5 text-left font-semibold">{t('mcScope')}</th>
                      <th className="py-1 px-1.5 text-right font-semibold">{t('d1StatusStable')}</th>
                      <th className="py-1 px-1.5 text-right font-semibold">{t('d1StatusWarn')}</th>
                      <th className="py-1 px-1.5 text-right font-semibold">{t('d1StatusSevere')}</th>
                      <th className="py-1 px-1.5 text-right font-semibold">{t('mcMealDelta')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e6e9f2]">
                    {(s1Data?.alertSummary?.rows || []).map((row) => {
                      const isAll = row.scopeKey === 'ALL';
                      return (
                        <tr
                          key={row.scopeKey}
                          onClick={() => setBlock(isAll ? 'ALL' : row.scopeKey)}
                          className={`hover:bg-blue-50/50 cursor-pointer ${isAll ? 'font-bold bg-slate-50/70' : ''}`}
                        >
                          <td className="py-1 px-1.5 text-left text-[#2a3350]">
                            {isAll ? t('mcAllCompany') : row.scopeLabel}
                          </td>
                          <td className="py-1 px-1.5 text-right tabular-nums">{row.stable}</td>
                          <td className="py-1 px-1.5 text-right tabular-nums">{row.warning}</td>
                          <td className="py-1 px-1.5 text-right tabular-nums">{row.critical}</td>
                          <td
                            className={`py-1 px-1.5 text-right tabular-nums font-semibold ${
                              row.mealDeltaPct < 0 ? 'text-[#d62839]' : 'text-[#1d9a55]'
                            }`}
                          >
                            {fmtPct(row.mealDeltaPct)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Row 2 top: Section 4 (Operating blocks) & Section 5 (Industries) side by side */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {/* Section 4: Operating blocks (2x3 grid) */}
            <div className="flex flex-col">
              <SectionHeading>{t('mcS4Title')}</SectionHeading>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(s1Data?.blockTrends || []).map((bt) => {
                  const warnCnt = bt.warnCount ?? (s1Data?.sites || []).filter(
                    (s) => s.blockLabel === bt.blockLabel && s.alertLevel !== 'stable'
                  ).length;
                  return (
                    <div
                      key={bt.blockLabel}
                      className="border border-[#e6e9f2] rounded-md p-1.5 flex flex-col bg-white"
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <div className="flex items-center gap-1 min-w-0">
                          <b className="text-[11.5px] text-[#0b1f6b] truncate">{bt.blockLabel}</b>
                          {alertBadge(pctBadgeLevel(bt.mealDeltaPct), fmtPct(bt.mealDeltaPct))}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setQuickModal({
                              type: 'meals_block',
                              key: bt.blockLabel,
                              title: bt.blockLabel,
                            })
                          }
                          className={`rounded-full text-[10px] px-2 py-0.5 border transition cursor-pointer shrink-0 ${
                            warnCnt > 0
                              ? 'bg-[#d62839] border-[#d62839] text-white font-semibold hover:brightness-95'
                              : 'bg-white border-[#e6e9f2] text-[#7a85a3] hover:border-[#3b5bdb] hover:text-[#3b5bdb]'
                          }`}
                        >
                          {t('mcQuickConfirm')}
                          {warnCnt > 0 ? ` (${warnCnt})` : ''}
                        </button>
                      </div>
                      <div className="h-[140px]">
                        <FourLaneChart
                          points={bt.points}
                          labels={fourLabels}
                          small
                          height={138}
                          periodPrefix={trendPrefixStr}
                          formatLabel={trendLabelFmt}
                          partialNote={t('mcPartialPeriodNote')}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Section 5: 2 Industry groups ('Điện thoại' top, 'Khác' bottom), full width & height of Section 5 */}
            <div className="flex flex-col h-full">
              <SectionHeading>{t('mcS5Title')}</SectionHeading>
              <div className="flex flex-col gap-2 flex-1">
                {(s1Data?.industryTrends || []).map((it) => {
                  const warnCnt = it.warnCount ?? (s1Data?.sites || []).filter(
                    (s) => s.industry === it.industry && s.alertLevel !== 'stable'
                  ).length;
                  return (
                    <div
                      key={it.industry}
                      className="border border-[#e6e9f2] rounded-md p-2 flex flex-col bg-white flex-1"
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <div className="flex items-center gap-1 min-w-0">
                          <b className="text-[11px] text-[#0b1f6b] truncate" title={tIndustry(it.industry)}>
                            {tIndustry(it.industry)}
                          </b>
                          {alertBadge(pctBadgeLevel(it.mealDeltaPct), fmtPct(it.mealDeltaPct))}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setQuickModal({
                              type: 'meals_industry',
                              key: it.industry,
                              title: `${t('d1IndustryPrefix')} ${tIndustry(it.industry)}`,
                            })
                          }
                          className={`rounded-full text-[10px] px-2 py-0.5 border transition cursor-pointer shrink-0 ${
                            warnCnt > 0
                              ? 'bg-[#d62839] border-[#d62839] text-white font-semibold hover:brightness-95'
                              : 'bg-white border-[#e6e9f2] text-[#7a85a3] hover:border-[#3b5bdb] hover:text-[#3b5bdb]'
                          }`}
                        >
                          {t('mcQuickConfirm')}
                          {warnCnt > 0 ? ` (${warnCnt})` : ''}
                        </button>
                      </div>
                      <div className="flex-1 min-h-[195px]">
                        <FourLaneChart
                          points={it.points}
                          labels={fourLabels}
                          small
                          height={210}
                          periodPrefix={trendPrefixStr}
                          formatLabel={trendLabelFmt}
                          partialNote={t('mcPartialPeriodNote')}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Section 6: Full-width Site Detail & Alert Table with row tinting */}
          <div>
            <SectionHeading
              right={
                <div className="relative w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={s1Search}
                    onChange={(e) => setS1Search(e.target.value)}
                    placeholder={t('d1SearchPlaceholder')}
                    className="w-full pl-7 pr-2 py-1 text-xs border border-[#e6e9f2] rounded bg-white"
                  />
                </div>
              }
            >
              {t('mcS6Title')} ({s1Sites.length})
            </SectionHeading>

            <div className="overflow-auto max-h-[540px] border border-[#e6e9f2] rounded-md">
              <table className="w-full text-[11.5px] border-collapse min-w-[1280px]">
                <thead className="sticky top-0 z-10 bg-[#f4f6fb] text-[#0b1f6b]">
                  <tr className="border-b border-[#e6e9f2]">
                    <th rowSpan={2} className="py-1.5 px-2 text-left font-semibold min-w-[200px]">
                      {t('d1ColSite')}
                    </th>
                    <th rowSpan={2} className="py-1.5 px-2 text-left font-semibold">
                      {t('mcBlockLabel')}
                    </th>
                    <th rowSpan={2} className="py-1.5 px-2 text-center font-semibold">
                      {t('d1ColTrend')}
                    </th>
                    <th colSpan={3} className="py-1 px-2 text-center font-semibold">
                      {period === 'day' ? t('mcMealsInDay') : t('mcMealsAvgWeekday')}
                    </th>
                    <th colSpan={3} className="py-1 px-2 text-center font-semibold">
                      {period === 'day' ? t('mcStaff') : t('mcStaffAvgWeekday')}
                    </th>
                    <th colSpan={3} className="py-1 px-2 text-center font-semibold">
                      {t('mcTotalOtHours')}
                    </th>
                    <th colSpan={3} className="py-1 px-2 text-center font-semibold">
                      {t('mcEfficiencyPerPerson')}
                    </th>
                    <th rowSpan={2} className="py-1.5 px-2 text-center font-semibold">
                      {t('mcAlertCol')}
                    </th>
                    <th rowSpan={2} className="py-1.5 px-2 text-left font-semibold min-w-[210px]">
                      {t('mcDiagnosisCol')}
                    </th>
                  </tr>
                  <tr className="border-b border-[#d5dbee] text-[10.5px] bg-[#f4f6fb]">
                    {[0, 1, 2, 3].map((g) => (
                      <React.Fragment key={g}>
                        <th className="py-1 px-1.5 text-right font-semibold">{t('d1ThisPeriod')}</th>
                        <th className="py-1 px-1.5 text-right font-semibold">{t('d1PrevPeriod')}</th>
                        <th className="py-1 px-1.5 text-right font-semibold">{t('d1ColDiff')}</th>
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e6e9f2]">
                  {s1Sites.map((s) => {
                    const rowTint =
                      s.alertLevel === 'critical'
                        ? 'bg-[#fde3e6]/55'
                        : s.alertLevel === 'warning'
                          ? 'bg-[#fff1d1]/55'
                          : 'bg-white';
                    return (
                      <tr key={s.code_number} className={`${rowTint} hover:brightness-98`}>
                        <td className="py-1 px-2 text-left">
                          <b className="text-[#2a3350]">{s.location_name}</b>
                          <div className="text-[10px] text-[#7a85a3]">
                            SM: {s.sm_name} · AM: {s.am_name}
                          </div>
                        </td>
                        <td className="py-1 px-2 text-left text-[#2a3350] whitespace-nowrap">
                          {s.blockLabel}
                        </td>
                        <td className="py-1 px-2 text-center">
                          <TinySparkline
                            values={(s.sparkline || []).map((p) => p.meals)}
                            color={MC_COLORS[0]}
                          />
                        </td>

                        {/* Meals */}
                        <td className="py-1 px-1.5 text-right tabular-nums">{fmtInt(s.meals.curr)}</td>
                        <td className="py-1 px-1.5 text-right tabular-nums text-[#7a85a3]">{fmtInt(s.meals.prev)}</td>
                        <td className={`py-1 px-1.5 text-right tabular-nums ${s.meals.deltaPct < 0 ? 'text-[#d62839]' : 'text-[#1d9a55]'}`}>
                          <b>{fmtPct(s.meals.deltaPct)}</b>
                          <div className="text-[10px]">{fmtSignedInt(s.meals.delta)}</div>
                        </td>

                        {/* Headcount */}
                        <td className="py-1 px-1.5 text-right tabular-nums">{fmtInt(s.headcount.curr)}</td>
                        <td className="py-1 px-1.5 text-right tabular-nums text-[#7a85a3]">{fmtInt(s.headcount.prev)}</td>
                        <td className={`py-1 px-1.5 text-right tabular-nums ${s.headcount.deltaPct < 0 ? 'text-[#d62839]' : 'text-[#1d9a55]'}`}>
                          <b>{fmtPct(s.headcount.deltaPct)}</b>
                          <div className="text-[10px]">{fmtSignedInt(s.headcount.delta)}</div>
                        </td>

                        {/* OT */}
                        <td className="py-1 px-1.5 text-right tabular-nums">{fmtInt(s.otHours.curr)}</td>
                        <td className="py-1 px-1.5 text-right tabular-nums text-[#7a85a3]">{fmtInt(s.otHours.prev)}</td>
                        <td className={`py-1 px-1.5 text-right tabular-nums ${s.otHours.deltaPct < 0 ? 'text-[#d62839]' : 'text-[#1d9a55]'}`}>
                          <b>{fmtPct(s.otHours.deltaPct)}</b>
                          <div className="text-[10px]">{fmtSignedInt(s.otHours.delta)}</div>
                        </td>

                        {/* Efficiency */}
                        <td className="py-1 px-1.5 text-right tabular-nums">{fmtDec(s.efficiency.curr, 1)}</td>
                        <td className="py-1 px-1.5 text-right tabular-nums text-[#7a85a3]">{fmtDec(s.efficiency.prev, 1)}</td>
                        <td className={`py-1 px-1.5 text-right tabular-nums ${s.efficiency.deltaPct < 0 ? 'text-[#d62839]' : 'text-[#1d9a55]'}`}>
                          <b>{fmtPct(s.efficiency.deltaPct)}</b>
                          <div className="text-[10px]">{fmtSignedDec(s.efficiency.delta, 1)}</div>
                        </td>

                        {/* Alert */}
                        <td className="py-1 px-2 text-center">
                          {alertBadge(s.alertLevel)}
                        </td>

                        {/* Diagnosis */}
                        <td
                          className={`py-1 px-2 text-left whitespace-normal text-[11px] ${
                            s.alertLevel === 'critical' ? 'text-[#d62839] font-bold' : 'text-[#2a3350]'
                          }`}
                        >
                          {translateDiagnosis(s.diagnosisKey, s.diagnosisText)}
                        </td>
                      </tr>
                    );
                  })}
                  {!loading && s1Sites.length === 0 && (
                    <tr>
                      <td colSpan={17} className="py-8 text-center text-slate-400">
                        {t('d1NoKitchensFilter')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: NHÂN SỰ & OT (Single-screen compact fit) ==================== */}
      {activeTab === 'hrot' && (
        <div className="p-2.5 space-y-2.5">
          {/* Top 7 KPI Cards (.kp) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5">
            <div className="border border-[#e6e9f2] rounded-lg px-2.5 py-1.5 bg-white">
              <div className="text-[10.5px] text-[#7a85a3] truncate">
                {lang === 'ko' ? `${prevM} ${t('mcOtActualPrev')}` : `${t('mcOtActualPrev')} ${prevM}`}
              </div>
              <b className="block text-[17px] text-[#2a3350] tabular-nums">{fmtInt(kpis?.prevActualOt)}</b>
              <div className="text-[10.5px] text-[#7a85a3]">{t('mcHoursUnit')}</div>
            </div>

            <div className="border border-[#e6e9f2] rounded-lg px-2.5 py-1.5 bg-white">
              <div className="text-[10.5px] text-[#7a85a3] truncate">
                {lang === 'ko' ? `${currM} ${t('mcOtPlanCurr')}` : `${t('mcOtPlanCurr')} ${currM}`}
              </div>
              <b className="block text-[17px] text-[#2a3350] tabular-nums">{fmtInt(kpis?.planOt)}</b>
              <div className="text-[10.5px] text-[#7a85a3]">{t('mcHoursUnit')}</div>
            </div>

            <div className="border border-[#e6e9f2] rounded-lg px-2.5 py-1.5 bg-white">
              <div className="text-[10.5px] text-[#7a85a3] truncate">
                {lang === 'ko' ? `${currM} ${t('mcOtForecastCurr')}` : `${t('mcOtForecastCurr')} ${currM}`}
              </div>
              <b className="block text-[17px] text-[#0b1f6b] tabular-nums">{fmtInt(kpis?.forecastOt)}</b>
              <div className="text-[10px] text-[#7a85a3] truncate">
                {t('mcAccumulatedPrefix')} {fmtInt(kpis?.ytdOt)} {t('mcHoursUnit')}, {kpis?.elapsedDays || 0}/{kpis?.totalDays || 30} {t('mcDaysUnit')}
              </div>
            </div>

            <div className="border border-[#e6e9f2] rounded-lg px-2.5 py-1.5 bg-white">
              <div className="text-[10.5px] text-[#7a85a3] truncate">{t('mcDiffVsPlan')}</div>
              <b className={`block text-[17px] tabular-nums ${(kpis?.diffVsPlan || 0) > 0 ? 'text-[#d62839]' : 'text-[#1d9a55]'}`}>
                {fmtSignedInt(kpis?.diffVsPlan)}
              </b>
              <div className="text-[10.5px] text-[#7a85a3] tabular-nums">{fmtPct(kpis?.diffVsPlanPct)}</div>
            </div>

            <div className="border border-[#e6e9f2] rounded-lg px-2.5 py-1.5 bg-white">
              <div className="text-[10.5px] text-[#7a85a3] truncate">
                {lang === 'ko' ? `${prevM} ${t('mcDiffVsPrev')}` : `${t('mcDiffVsPrev')} ${prevM}`}
              </div>
              <b className={`block text-[17px] tabular-nums ${(kpis?.diffVsPrev || 0) > 0 ? 'text-[#d62839]' : 'text-[#1d9a55]'}`}>
                {fmtSignedInt(kpis?.diffVsPrev)}
              </b>
              <div className="text-[10.5px] text-[#7a85a3] tabular-nums">{fmtPct(kpis?.diffVsPrevPct)}</div>
            </div>

            <div className="border border-[#e6e9f2] rounded-lg px-2.5 py-1.5 bg-white">
              <div className="text-[10.5px] text-[#7a85a3] truncate">
                {lang === 'ko' ? `${prevM} ${t('mcEfficiencyPerPerson')}` : `${t('mcEfficiencyPerPerson')} ${prevM}`}
              </div>
              <b className="block text-[17px] text-[#2a3350] tabular-nums">{fmtDec(kpis?.prevEfficiency, 1)}</b>
              <div className="text-[10.5px] text-[#7a85a3]">{t('mcEffUnit')}</div>
            </div>

            <div className="border border-[#e6e9f2] rounded-lg px-2.5 py-1.5 bg-white">
              <div className="text-[10.5px] text-[#7a85a3] truncate">
                {lang === 'ko' ? `${currM} ${t('mcEfficiencyPerPerson')}` : `${t('mcEfficiencyPerPerson')} ${currM}`}
              </div>
              <b className={`block text-[17px] tabular-nums ${(kpis?.effDiffPct || 0) < 0 ? 'text-[#d62839]' : 'text-[#1d9a55]'}`}>
                {fmtDec(kpis?.currEfficiency, 1)}
              </b>
              <div className="text-[10.5px] text-[#7a85a3] tabular-nums">
                {fmtPct(kpis?.effDiffPct)} {t('mcVsPrevPrefix')} {prevM}
              </div>
            </div>
          </div>

          {/* Exact 2-column grid (.a3g): Left (Section 6 + Section 7) | Right (Section 8) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-start">
            {/* Left column (5 cols): Section 6 + Section 7 */}
            <div className="xl:col-span-5 flex flex-col gap-2 min-w-0">
              {/* Section 6: 3-lane monthly chart with inline block dropdown */}
              <div>
                <SectionHeading
                  right={
                    <select
                      value={s2TrendBlock}
                      onChange={(e) => setS2TrendBlock(e.target.value)}
                      className="px-2 py-0.5 text-[11px] border border-[#e6e9f2] rounded bg-white text-[#2a3350]"
                    >
                      <option value="ALL">{t('mcAllCompany')}</option>
                      {(activeMeta?.filterOptions?.blocks || []).map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  }
                >
                  {t('mcS2M6Title')}
                </SectionHeading>
                <div className="border border-[#e6e9f2] rounded-md p-1.5 bg-white h-[215px]">
                  <ThreeLaneMonthlyChart
                    points={s2MonthlyPoints}
                    labels={threeLabels}
                    height={202}
                    formatLabel={formatMonthLabel}
                    partialNote={t('mcPartialPeriodNote')}
                  />
                </div>
              </div>

              {/* Section 7: Block summary table (compact so no horizontal scroll) */}
              <div>
                <SectionHeading>{t('mcS2M7Title')}</SectionHeading>
                <div className="overflow-hidden border border-[#e6e9f2] rounded-md">
                  <table className="w-full text-[9.5px] border-collapse table-fixed">
                    <thead className="bg-[#f4f6fb] text-[#0b1f6b]">
                      <tr className="border-b border-[#e6e9f2]">
                        <th rowSpan={2} className="py-1 px-1 text-left font-semibold w-[62px]">
                          {t('mcScope')}
                        </th>
                        <th colSpan={5} className="py-0.5 px-0.5 text-center font-semibold">
                          {t('mcOtHours')}
                        </th>
                        <th colSpan={3} className="py-0.5 px-0.5 text-center font-semibold">
                          {t('mcEfficiencyPerPerson')}
                        </th>
                        <th rowSpan={2} className="py-1 px-0.5 text-center font-semibold w-[74px]">
                          {t('d1ColStatus')}
                        </th>
                        <th rowSpan={2} className="py-1 px-0.5 text-center font-semibold w-[64px]">
                          {t('mcQuickConfirm')}
                        </th>
                      </tr>
                      <tr className="border-b border-[#d5dbee] text-[9px]">
                        <th className="py-0.5 px-0.5 text-right font-semibold">{t('mcColActual')} {prevM}</th>
                        <th className="py-0.5 px-0.5 text-right font-semibold">{t('mcColPlan')} {currM}</th>
                        <th className="py-0.5 px-0.5 text-right font-semibold">{t('mcColForecast')} {currM}</th>
                        <th className="py-0.5 px-0.5 text-right font-semibold">{t('mcDiffVsPlanShort')}</th>
                        <th className="py-0.5 px-0.5 text-right font-semibold">{t('mcDiffVsPrevShort')} {prevM}</th>
                        <th className="py-0.5 px-0.5 text-right font-semibold">{prevM}</th>
                        <th className="py-0.5 px-0.5 text-right font-semibold">{currM}</th>
                        <th className="py-0.5 px-0.5 text-right font-semibold">{t('d1ColDiff')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e6e9f2]">
                      {(s2Data?.blockSummary || []).map((row) => {
                        const isAll = row.scopeKey === 'ALL';
                        const rowTint =
                          row.status === 'critical_over'
                            ? 'bg-[#fde3e6]/55'
                            : row.status === 'over_plan'
                              ? 'bg-[#fff1d1]/55'
                              : 'bg-white';
                        return (
                          <tr key={row.scopeKey} className={`${rowTint} hover:brightness-98`}>
                            <td className="py-0.5 px-1 text-left font-bold text-[#2a3350] truncate">
                              {isAll ? t('mcAllCompany') : row.scopeLabel}
                            </td>
                            <td className="py-0.5 px-0.5 text-right tabular-nums">{fmtInt(row.prevActualOt)}</td>
                            <td className="py-0.5 px-0.5 text-right tabular-nums">{fmtInt(row.planOt)}</td>
                            <td className="py-0.5 px-0.5 text-right tabular-nums font-bold">{fmtInt(row.forecastOt)}</td>
                            <td className={`py-0.5 px-0.5 text-right tabular-nums ${row.diffVsPlan > 0 ? 'text-[#d62839]' : 'text-[#1d9a55]'}`}>
                              <b>{fmtSignedInt(row.diffVsPlan)}</b>
                              <div className="text-[8.5px]">{fmtPct(row.diffVsPlanPct)}</div>
                            </td>
                            <td className={`py-0.5 px-0.5 text-right tabular-nums ${row.diffVsPrev > 0 ? 'text-[#d62839]' : 'text-[#1d9a55]'}`}>
                              <b>{fmtSignedInt(row.diffVsPrev)}</b>
                              <div className="text-[8.5px]">{fmtPct(row.diffVsPrevPct)}</div>
                            </td>
                            <td className="py-0.5 px-0.5 text-right tabular-nums">{fmtDec(row.prevEfficiency, 1)}</td>
                            <td className="py-0.5 px-0.5 text-right tabular-nums">{fmtDec(row.currEfficiency, 1)}</td>
                            <td className={`py-0.5 px-0.5 text-right tabular-nums ${row.effDiffPct < 0 ? 'text-[#d62839]' : 'text-[#1d9a55]'}`}>
                              {fmtPct(row.effDiffPct)}
                            </td>
                            <td className="py-0.5 px-0.5 text-center">
                              {row.status !== 'within_plan' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setS2Table8Block(row.scopeKey);
                                    setQuickModal({
                                      type: 'ot_block',
                                      key: row.scopeKey,
                                      onlyOver: true,
                                      title: isAll ? t('mcAllCompany') : row.scopeLabel,
                                    });
                                  }}
                                  className="cursor-pointer hover:underline"
                                  title={t('mcViewOverSites')}
                                >
                                  {otStatusBadge(row.status)}
                                </button>
                              ) : (
                                otStatusBadge(row.status)
                              )}
                            </td>
                            <td className="py-0.5 px-0.5 text-center">
                              <button
                                type="button"
                                onClick={() => {
                                  setS2Table8Block(row.scopeKey);
                                  setQuickModal({
                                    type: 'ot_block',
                                    key: row.scopeKey,
                                    onlyOver: false,
                                    title: isAll ? t('mcAllCompany') : row.scopeLabel,
                                  });
                                }}
                                className={`rounded-full text-[9px] px-1.5 py-0.5 border transition cursor-pointer whitespace-nowrap ${
                                  row.overPlanCount > 0
                                    ? 'bg-[#d62839] border-[#d62839] text-white font-semibold hover:brightness-95'
                                    : 'bg-white border-[#e6e9f2] text-[#7a85a3] hover:border-[#3b5bdb] hover:text-[#3b5bdb]'
                                }`}
                              >
                                {t('mcQuickConfirm')}
                                {row.overPlanCount > 0 ? ` (${row.overPlanCount})` : ''}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Right column (7 cols): Section 8 Site OT & Efficiency Table */}
            <div ref={table8Ref} className="xl:col-span-7 flex flex-col min-w-0">
              <SectionHeading
                right={
                  <div className="flex items-center gap-2">
                    {s2Table8Block !== 'ALL' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-100 text-[#0b1f6b] text-[10.5px] font-semibold">
                        {s2Table8Block}
                        <button
                          type="button"
                          onClick={() => setS2Table8Block('ALL')}
                          className="cursor-pointer"
                          title={t('mcClearBlockFilter')}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )}
                    <div className="relative w-44">
                      <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={s2Search}
                        onChange={(e) => setS2Search(e.target.value)}
                        placeholder={t('d1SearchPlaceholder')}
                        className="w-full pl-6 pr-2 py-0.5 text-[11px] border border-[#e6e9f2] rounded bg-white"
                      />
                    </div>
                  </div>
                }
              >
                {t('mcS2M8Title')}
              </SectionHeading>

              <div className="overflow-auto max-h-[calc(100vh-235px)] min-h-[380px] border border-[#e6e9f2] rounded-md">
                <table className="w-full text-[11px] border-collapse min-w-[960px]">
                  <thead className="sticky top-0 z-10 bg-[#f4f6fb] text-[#0b1f6b]">
                    <tr className="border-b border-[#e6e9f2]">
                      <th rowSpan={2} className="py-1.5 px-2 text-left font-semibold min-w-[180px]">
                        {t('d1ColSite')}
                      </th>
                      <th rowSpan={2} className="py-1.5 px-1.5 text-left font-semibold">
                        {t('mcBlockLabel')}
                      </th>
                      <th colSpan={5} className="py-1 px-1.5 text-center font-semibold">
                        {t('mcOtHours')}
                      </th>
                      <th colSpan={3} className="py-1 px-1.5 text-center font-semibold">
                        {t('mcEfficiencyPerPerson')}
                      </th>
                      <th rowSpan={2} className="py-1 px-1.5 text-center font-semibold">
                        {t('mcOtTrendMonthly')}
                      </th>
                      <th rowSpan={2} className="py-1 px-1.5 text-center font-semibold">
                        {t('mcStaffTrendMonthly')}
                      </th>
                      <th rowSpan={2} className="py-1 px-1.5 text-center font-semibold">
                        {t('d1ColStatus')}
                      </th>
                    </tr>
                    <tr className="border-b border-[#d5dbee] text-[10px]">
                      <th className="py-1 px-1.5 text-right font-semibold">{t('mcColActual')} {prevM}</th>
                      <th className="py-1 px-1.5 text-right font-semibold">{t('mcColPlan')} {currM}</th>
                      <th className="py-1 px-1.5 text-right font-semibold">{t('mcColForecast')} {currM}</th>
                      <th className="py-1 px-1.5 text-right font-semibold">{t('mcDiffVsPlanShort')}</th>
                      <th className="py-1 px-1.5 text-right font-semibold">{t('mcDiffVsPrevShort')} {prevM}</th>
                      <th className="py-1 px-1.5 text-right font-semibold">{prevM}</th>
                      <th className="py-1 px-1.5 text-right font-semibold">{currM}</th>
                      <th className="py-1 px-1.5 text-right font-semibold">{t('d1ColDiff')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e6e9f2]">
                    {s2Sites.map((s) => {
                      const rowTint =
                        s.status === 'critical_over'
                          ? 'bg-[#fde3e6]/55'
                          : s.status === 'over_plan'
                            ? 'bg-[#fff1d1]/55'
                            : 'bg-white';
                      return (
                        <tr key={s.code_number} className={`${rowTint} hover:brightness-98`}>
                          <td className="py-1 px-2 text-left">
                            <b className="text-[#2a3350]">{s.location_name}</b>
                            <div className="text-[10px] text-[#7a85a3]">
                              SM: {s.sm_name} · AM: {s.am_name}
                            </div>
                          </td>
                          <td className="py-1 px-1.5 text-left text-[#2a3350] whitespace-nowrap">
                            {s.blockLabel}
                          </td>
                          <td className="py-1 px-1.5 text-right tabular-nums">{fmtInt(s.prevActualOt)}</td>
                          <td className="py-1 px-1.5 text-right tabular-nums">{fmtInt(s.planOt)}</td>
                          <td className="py-1 px-1.5 text-right tabular-nums font-bold">{fmtInt(s.forecastOt)}</td>
                          <td className={`py-1 px-1.5 text-right tabular-nums ${s.diffVsPlan > 0 ? 'text-[#d62839]' : 'text-[#1d9a55]'}`}>
                            <b>{fmtSignedInt(s.diffVsPlan)}</b>
                            <div className="text-[9.5px]">{fmtPct(s.diffVsPlanPct)}</div>
                          </td>
                          <td className={`py-1 px-1.5 text-right tabular-nums ${s.diffVsPrev > 0 ? 'text-[#d62839]' : 'text-[#1d9a55]'}`}>
                            <b>{fmtSignedInt(s.diffVsPrev)}</b>
                            <div className="text-[9.5px]">{fmtPct(s.diffVsPrevPct)}</div>
                          </td>
                          <td className="py-1 px-1.5 text-right tabular-nums">{fmtDec(s.prevEfficiency, 1)}</td>
                          <td className="py-1 px-1.5 text-right tabular-nums">{fmtDec(s.currEfficiency, 1)}</td>
                          <td className={`py-1 px-1.5 text-right tabular-nums ${s.effDiffPct < 0 ? 'text-[#d62839]' : 'text-[#1d9a55]'}`}>
                            {fmtPct(s.effDiffPct)}
                          </td>
                          <td className="py-1 px-1.5 text-center">
                            <TinySparkline values={(s.otTrend || []).map((p) => p.value)} color={MC_COLORS[2]} />
                          </td>
                          <td className="py-1 px-1.5 text-center">
                            <TinySparkline values={(s.headcountTrend || []).map((p) => p.value)} color={MC_COLORS[1]} />
                          </td>
                          <td className="py-1 px-1.5 text-center">{otStatusBadge(s.status)}</td>
                        </tr>
                      );
                    })}
                    {!loading && s2Sites.length === 0 && (
                      <tr>
                        <td colSpan={13} className="py-8 text-center text-slate-400">
                          {t('d1NoKitchensFilter')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <p className="mt-2 text-[11px] text-[#7a85a3] leading-relaxed">
                {t('mcFormulaFootnote')}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ==================== QUICK-CONFIRM MODAL (#md in HTML) ==================== */}
      {quickModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuickModal(null);
          }}
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-lg shadow-2xl w-full max-w-[920px] max-h-[82vh] flex flex-col p-3.5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-1 h-4 bg-[#0b1f6b] rounded-[1px]" />
                <h3 className="text-sm font-bold text-[#0b1f6b] truncate">
                  {quickModal.type === 'ot_block'
                    ? `${quickModal.title}: ${quickModalRows.length} ${t('d1ColSite').toLowerCase()}, ${quickModalRows.filter((r) => r.status !== 'within_plan').length} ${t('mcQuickOverOtSuffix')}`
                    : `${quickModal.title}: ${quickModalRows.filter((r) => r.alertLevel !== 'stable').length} ${t('mcQuickAlertCountSuffix')} (${quickModalRows.length})`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setQuickModal(null)}
                className="px-2.5 py-0.5 rounded-full border border-[#3b5bdb] text-[#3b5bdb] text-xs font-semibold hover:bg-[#3b5bdb] hover:text-white cursor-pointer"
              >
                {t('close')}
              </button>
            </div>

            {quickModal.type !== 'ot_block' && (
              <div className="text-[11px] text-[#7a85a3] mb-1.5">{t('mcQuickRedNote')}</div>
            )}

            <div className="overflow-auto flex-1 border border-[#e6e9f2] rounded-md">
              {quickModal.type !== 'ot_block' ? (
                <table className="w-full text-[11.5px] border-collapse">
                  <thead className="sticky top-0 bg-[#f4f6fb] text-[#0b1f6b]">
                    <tr className="border-b border-[#e6e9f2]">
                      <th className="py-1.5 px-2 text-left">{t('d1ColSite')}</th>
                      <th className="py-1.5 px-2 text-right">{t('mcMeals')}</th>
                      <th className="py-1.5 px-2 text-right">{t('mcMealDelta')}</th>
                      <th className="py-1.5 px-2 text-right">{t('mcStaff')}</th>
                      <th className="py-1.5 px-2 text-right">Δ {t('mcStaff')}</th>
                      <th className="py-1.5 px-2 text-right">{t('mcOtHours')}</th>
                      <th className="py-1.5 px-2 text-right">Δ OT</th>
                      <th className="py-1.5 px-2 text-center">{t('d1ColSeverity')}</th>
                      <th className="py-1.5 px-2 text-left">{t('mcDiagnosisCol')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e6e9f2]">
                    {quickModalRows.map((r) => {
                      const isRed = r.diagnosisKey === 'check_productivity';
                      return (
                        <tr key={r.code_number} className={isRed ? 'bg-[#fde3e6]/60' : 'bg-white'}>
                          <td className="py-1.5 px-2 text-left">
                            <b>{r.location_name}</b>
                            <div className="text-[10px] text-[#7a85a3]">
                              SM: {r.sm_name} · AM: {r.am_name}
                            </div>
                          </td>
                          <td className="py-1.5 px-2 text-right tabular-nums">{fmtInt(r.meals.curr)}</td>
                          <td className="py-1.5 px-2 text-right tabular-nums text-[#d62839] font-semibold">{fmtPct(r.meals.deltaPct)}</td>
                          <td className="py-1.5 px-2 text-right tabular-nums">{fmtInt(r.headcount.curr)}</td>
                          <td className={`py-1.5 px-2 text-right tabular-nums ${r.headcount.deltaPct < 0 ? 'text-[#d62839]' : 'text-[#1d9a55]'}`}>
                            {fmtPct(r.headcount.deltaPct)}
                          </td>
                          <td className="py-1.5 px-2 text-right tabular-nums">{fmtInt(r.otHours.curr)}</td>
                          <td className={`py-1.5 px-2 text-right tabular-nums ${r.otHours.deltaPct < 0 ? 'text-[#d62839]' : 'text-[#1d9a55]'}`}>
                            {fmtPct(r.otHours.deltaPct)}
                          </td>
                          <td className="py-1.5 px-2 text-center">{alertBadge(r.alertLevel)}</td>
                          <td className={`py-1.5 px-2 text-left ${isRed ? 'text-[#d62839] font-bold' : ''}`}>
                            {translateDiagnosis(r.diagnosisKey, r.diagnosisText)}
                          </td>
                        </tr>
                      );
                    })}
                    {quickModalRows.length === 0 && (
                      <tr>
                        <td colSpan={9} className="py-6 text-center text-slate-400">
                          {t('mcQuickNoDrop')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-[11.5px] border-collapse">
                  <thead className="sticky top-0 bg-[#f4f6fb] text-[#0b1f6b]">
                    <tr className="border-b border-[#e6e9f2]">
                      <th className="py-1.5 px-2 text-left">{t('d1ColSite')}</th>
                      <th className="py-1.5 px-2 text-right">{t('mcColActual')} {prevM}</th>
                      <th className="py-1.5 px-2 text-right">{t('mcColPlan')} {currM}</th>
                      <th className="py-1.5 px-2 text-right">{t('mcColForecast')} {currM}</th>
                      <th className="py-1.5 px-2 text-right">{t('mcDiffVsPlanShort')}</th>
                      <th className="py-1.5 px-2 text-right">{t('mcDiffVsPrevShort')} {prevM}</th>
                      <th className="py-1.5 px-2 text-right">{prevM}</th>
                      <th className="py-1.5 px-2 text-right">{currM}</th>
                      <th className="py-1.5 px-2 text-center">{t('d1ColStatus')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e6e9f2]">
                    {quickModalRows.map((r) => {
                      const tint =
                        r.status === 'critical_over'
                          ? 'bg-[#fde3e6]/55'
                          : r.status === 'over_plan'
                            ? 'bg-[#fff1d1]/55'
                            : 'bg-white';
                      return (
                        <tr key={r.code_number} className={tint}>
                          <td className="py-1.5 px-2 text-left">
                            <b>{r.location_name}</b>
                            <div className="text-[10px] text-[#7a85a3]">
                              SM: {r.sm_name} · AM: {r.am_name}
                            </div>
                          </td>
                          <td className="py-1.5 px-2 text-right tabular-nums">{fmtInt(r.prevActualOt)}</td>
                          <td className="py-1.5 px-2 text-right tabular-nums">{fmtInt(r.planOt)}</td>
                          <td className="py-1.5 px-2 text-right tabular-nums font-bold">{fmtInt(r.forecastOt)}</td>
                          <td className={`py-1.5 px-2 text-right tabular-nums ${r.diffVsPlan > 0 ? 'text-[#d62839]' : 'text-[#1d9a55]'}`}>
                            <b>{fmtSignedInt(r.diffVsPlan)}</b>
                            <div className="text-[10px]">{fmtPct(r.diffVsPlanPct)}</div>
                          </td>
                          <td className={`py-1.5 px-2 text-right tabular-nums ${r.diffVsPrev > 0 ? 'text-[#d62839]' : 'text-[#1d9a55]'}`}>
                            <b>{fmtSignedInt(r.diffVsPrev)}</b>
                            <div className="text-[10px]">{fmtPct(r.diffVsPrevPct)}</div>
                          </td>
                          <td className="py-1.5 px-2 text-right tabular-nums">{fmtDec(r.prevEfficiency, 1)}</td>
                          <td className="py-1.5 px-2 text-right tabular-nums">{fmtDec(r.currEfficiency, 1)}</td>
                          <td className="py-1.5 px-2 text-center">{otStatusBadge(r.status)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
