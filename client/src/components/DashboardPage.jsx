import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Search, ArrowDownRight, AlertCircle, X } from 'lucide-react';
import { apiFetch } from '../api';
import { useI18n } from '../context/I18nContext';
import HrOtFilterBar from './HrOtFilterBar';

function fmtInt(v) {
  return new Intl.NumberFormat('vi-VN').format(Math.round(Number(v) || 0));
}

function fmtSignedInt(v) {
  const n = Math.round(Number(v) || 0);
  return n > 0 ? `+${fmtInt(n)}` : fmtInt(n);
}

function fmtDec(v, digits = 1) {
  return Number(v || 0).toFixed(digits);
}

function fmtPct(v) {
  const n = Number(v) || 0;
  return `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;
}

function MonthlySparkline({ points = [], color = '#2563eb' }) {
  if (!points || points.length < 2) return <span className="text-slate-300">-</span>;
  const vals = points.map((p) => Number(p.value) || 0);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const range = max - min || 1;
  const w = 78;
  const h = 24;
  const pad = 3;
  const coords = vals.map((v, i) => {
    const x = pad + (i / (vals.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - min) / range) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const lastCoord = coords[coords.length - 1].split(',');
  return (
    <svg width={w} height={h} className="inline-block overflow-visible">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(' ')}
      />
      <circle cx={lastCoord[0]} cy={lastCoord[1]} r="2.5" fill={color} />
    </svg>
  );
}

function MonthlyTrendTooltip({ active, payload, t }) {
  if (!active || !payload || !payload.length) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;
  return (
    <div className="bg-white/95 backdrop-blur-xs border border-slate-200 rounded-lg shadow-lg p-2.5 text-xs min-w-[175px]">
      <div className="font-bold text-slate-900 mb-1.5 border-b border-slate-100 pb-1">
        {pt.label} {pt.isForecast ? `(${t('mcColForecast')})` : ''}
      </div>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            {t('mcOtHours')}:
          </span>
          <span className="font-bold text-slate-900 tabular-nums">
            {fmtInt(pt.otHours)} {t('mcHoursUnit')}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className="w-2 h-2 rounded-full bg-emerald-600" />
            {t('mcStaff')}:
          </span>
          <span className="font-bold text-slate-900 tabular-nums">{fmtInt(pt.headcount)}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className="w-2 h-2 rounded-full bg-violet-600" />
            {t('mcEfficiencyPerPerson')}:
          </span>
          <span className="font-bold text-slate-900 tabular-nums">{fmtDec(pt.efficiency, 1)}</span>
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { t } = useI18n();

  const [refDate, setRefDate] = useState('');
  const [groupAb, setGroupAb] = useState('ALL');
  const [block, setBlock] = useState('ALL');
  const [industry, setIndustry] = useState('ALL');
  const [table8BlockFilter, setTable8BlockFilter] = useState('ALL');
  const [siteSearch, setSiteSearch] = useState('');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const table8Ref = useRef(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (refDate) params.set('refDate', refDate);
      if (groupAb !== 'ALL') params.set('group_ab', groupAb);
      if (block !== 'ALL') params.set('block', block);
      if (industry !== 'ALL') params.set('industry', industry);

      const res = await apiFetch(`/api/dashboard/ot-forecast?${params.toString()}`);
      setData(res);
      if (!refDate && res?.meta?.refDate) {
        setRefDate(res.meta.refDate);
      }
    } catch (err) {
      setError(err.message || 'Không thể tải dữ liệu dự tính OT');
    } finally {
      setLoading(false);
    }
  }, [refDate, groupAb, block, industry]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Reset local Table 8 quick filter when top-level block filter changes
  useEffect(() => {
    setTable8BlockFilter('ALL');
  }, [block]);

  function handleQuickConfirm(scopeKey) {
    setTable8BlockFilter(scopeKey === 'ALL' ? 'ALL' : scopeKey);
    if (table8Ref.current) {
      table8Ref.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  const filteredSites = useMemo(() => {
    if (!data?.sites) return [];
    let list = data.sites;
    if (table8BlockFilter !== 'ALL') {
      list = list.filter((s) => s.blockLabel === table8BlockFilter);
    }
    const q = siteSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.location_name.toLowerCase().includes(q) ||
        s.code_number.toLowerCase().includes(q) ||
        s.sm_name.toLowerCase().includes(q) ||
        s.am_name.toLowerCase().includes(q) ||
        s.blockLabel.toLowerCase().includes(q)
    );
  }, [data, table8BlockFilter, siteSearch]);

  function otStatusBadge(status) {
    if (status === 'critical_over') {
      return (
        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-700 border border-red-200 whitespace-nowrap">
          {t('mcOtCriticalOver')}
        </span>
      );
    }
    if (status === 'over_plan') {
      return (
        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200 whitespace-nowrap">
          {t('mcOtOverPlan')}
        </span>
      );
    }
    return (
      <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
        {t('mcOtWithinPlan')}
      </span>
    );
  }

  const kpis = data?.kpis;
  const prevM = kpis?.prevMonthLabel || 'T-1';
  const currM = kpis?.currMonthLabel || 'T';

  return (
    <div className="space-y-4 pb-8">
      {/* Shared Top Bar & Filters */}
      <HrOtFilterBar
        mode="screen2"
        refDate={refDate || data?.meta?.refDate || ''}
        onRefDateChange={setRefDate}
        groupAb={groupAb}
        onGroupAbChange={setGroupAb}
        block={block}
        onBlockChange={setBlock}
        industry={industry}
        onIndustryChange={setIndustry}
        filterOptions={data?.meta?.filterOptions}
        isDemoData={Boolean(data?.meta?.isDemoData)}
        loading={loading}
        onRefresh={fetchData}
        onImportSuccess={fetchData}
      />

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 7 KPI Cards */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
        {/* 1. OT thực tế T(m-1) */}
        <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
          <div className="text-[11px] font-semibold text-slate-500">
            {t('mcOtActualPrev')} {prevM}
          </div>
          <div className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums">
            {fmtInt(kpis?.prevActualOt)}
          </div>
          <div className="text-[11px] text-slate-400">{t('mcHoursUnit')}</div>
        </div>

        {/* 2. OT kế hoạch T(m) */}
        <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
          <div className="text-[11px] font-semibold text-slate-500">
            {t('mcOtPlanCurr')} {currM}
          </div>
          <div className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums">
            {fmtInt(kpis?.planOt)}
          </div>
          <div className="text-[11px] text-slate-400">{t('mcHoursUnit')}</div>
        </div>

        {/* 3. OT dự tính T(m) */}
        <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 shadow-xs">
          <div className="text-[11px] font-semibold text-blue-700">
            {t('mcOtForecastCurr')} {currM}
          </div>
          <div className="mt-1 text-lg font-extrabold text-blue-900 tabular-nums">
            {fmtInt(kpis?.forecastOt)}
          </div>
          <div className="text-[10px] text-blue-700 leading-tight">
            {t('mcAccumulatedPrefix')} {fmtInt(kpis?.ytdOt)} {t('mcHoursUnit')}, {kpis?.elapsedDays || 0}/{kpis?.totalDays || 30} {t('mcDaysUnit')}
          </div>
        </div>

        {/* 4. CL so với kế hoạch */}
        <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
          <div className="text-[11px] font-semibold text-slate-500">{t('mcDiffVsPlan')}</div>
          <div
            className={`mt-1 text-lg font-extrabold tabular-nums ${
              (kpis?.diffVsPlan || 0) > 0 ? 'text-red-600' : 'text-emerald-700'
            }`}
          >
            {fmtSignedInt(kpis?.diffVsPlan)}
          </div>
          <div
            className={`text-xs font-bold tabular-nums ${
              (kpis?.diffVsPlanPct || 0) > 0 ? 'text-red-600' : 'text-emerald-700'
            }`}
          >
            {fmtPct(kpis?.diffVsPlanPct)}
          </div>
        </div>

        {/* 5. CL so với thực tế T(m-1) */}
        <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
          <div className="text-[11px] font-semibold text-slate-500">
            {t('mcDiffVsPrev')} {prevM}
          </div>
          <div
            className={`mt-1 text-lg font-extrabold tabular-nums ${
              (kpis?.diffVsPrev || 0) > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {fmtSignedInt(kpis?.diffVsPrev)}
          </div>
          <div
            className={`text-xs font-bold tabular-nums ${
              (kpis?.diffVsPrevPct || 0) > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {fmtPct(kpis?.diffVsPrevPct)}
          </div>
        </div>

        {/* 6. Hiệu suất/người T(m-1) */}
        <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
          <div className="text-[11px] font-semibold text-slate-500">
            {t('mcEfficiencyPerPerson')} {prevM}
          </div>
          <div className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums">
            {fmtDec(kpis?.prevEfficiency, 1)}
          </div>
          <div className="text-[10px] text-slate-400">{t('mcEffUnit')}</div>
        </div>

        {/* 7. Hiệu suất/người T(m) */}
        <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
          <div className="text-[11px] font-semibold text-slate-500">
            {t('mcEfficiencyPerPerson')} {currM}
          </div>
          <div className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums">
            {fmtDec(kpis?.currEfficiency, 1)}
          </div>
          <div
            className={`text-[11px] font-bold tabular-nums ${
              (kpis?.effDiffPct || 0) < 0 ? 'text-red-600' : 'text-emerald-700'
            }`}
          >
            {fmtPct(kpis?.effDiffPct)} {t('mcVsPrevPrefix')} {prevM}
          </div>
        </div>
      </section>

      {/* Mục 6: Xu hướng nhân sự, OT, hiệu suất theo tháng */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
        <h2 className="text-sm font-bold text-slate-800 mb-3">{t('mcS2M6Title')}</h2>
        <div className="h-[250px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data?.monthlyTrend || []} margin={{ top: 8, right: 16, left: 4, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis
                yAxisId="left"
                tick={{ fontSize: 11, fill: '#64748b' }}
                width={58}
                tickFormatter={(v) => fmtInt(v)}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                tick={{ fontSize: 11, fill: '#7c3aed' }}
                width={42}
                domain={['auto', 'auto']}
                tickFormatter={(v) => fmtDec(v, 1)}
              />
              <Tooltip content={<MonthlyTrendTooltip t={t} />} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="otHours"
                name={`${t('mcOtHours')} (${t('mcHoursUnit')})`}
                stroke="#f59e0b"
                strokeWidth={2.4}
                dot={{ r: 3.5 }}
              />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="headcount"
                name={t('mcStaff')}
                stroke="#059669"
                strokeWidth={2.2}
                dot={{ r: 3.5 }}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="efficiency"
                name={t('mcEfficiencyPerPerson')}
                stroke="#7c3aed"
                strokeWidth={2.2}
                strokeDasharray="4 2"
                dot={{ r: 3.5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Mục 7: Tổng hợp OT và hiệu suất theo toàn công ty và điều hành */}
      <section className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-800">{t('mcS2M7Title')}</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[980px]">
            <thead className="bg-slate-100 text-slate-700">
              <tr className="border-b border-slate-200">
                <th rowSpan={2} className="py-2 px-3 text-left font-bold border-r border-slate-200">
                  {t('mcScope')}
                </th>
                <th colSpan={5} className="py-1.5 px-2 text-center font-bold border-r border-slate-200 bg-amber-50/70 text-amber-900">
                  {t('mcOtHours')}
                </th>
                <th colSpan={3} className="py-1.5 px-2 text-center font-bold border-r border-slate-200 bg-violet-50/70 text-violet-900">
                  {t('mcEfficiencyPerPerson')}
                </th>
                <th rowSpan={2} className="py-2 px-2 text-center font-bold border-r border-slate-200 w-32">
                  {t('d1ColStatus')}
                </th>
                <th rowSpan={2} className="py-2 px-3 text-center font-bold w-36">
                  {t('mcQuickConfirm')}
                </th>
              </tr>
              <tr className="border-b border-slate-300 text-[11px] bg-slate-50">
                <th className="py-1 px-2 text-right font-semibold">{t('mcColActual')} {prevM}</th>
                <th className="py-1 px-2 text-right font-semibold">{t('mcColPlan')} {currM}</th>
                <th className="py-1 px-2 text-right font-semibold">{t('mcColForecast')} {currM}</th>
                <th className="py-1 px-2 text-right font-semibold">{t('mcDiffVsPlanShort')}</th>
                <th className="py-1 px-2 text-right font-semibold border-r border-slate-200">{t('mcDiffVsPrevShort')} {prevM}</th>
                <th className="py-1 px-2 text-right font-semibold">{prevM}</th>
                <th className="py-1 px-2 text-right font-semibold">{currM}</th>
                <th className="py-1 px-2 text-right font-semibold border-r border-slate-200">{t('d1ColDiff')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.blockSummary || []).map((row) => {
                const isAll = row.scopeKey === 'ALL';
                const isSelected = table8BlockFilter === row.scopeKey;
                return (
                  <tr
                    key={row.scopeKey}
                    className={`hover:bg-blue-50/40 transition ${isAll ? 'bg-slate-50/80 font-bold' : ''} ${
                      isSelected ? 'bg-blue-50/70' : ''
                    }`}
                  >
                    <td className="py-2 px-3 font-bold text-slate-900 border-r border-slate-100">
                      {isAll ? t('mcAllCompany') : row.scopeLabel}
                    </td>
                    <td className="py-2 px-2 text-right tabular-nums text-slate-700">{fmtInt(row.prevActualOt)}</td>
                    <td className="py-2 px-2 text-right tabular-nums text-slate-700">{fmtInt(row.planOt)}</td>
                    <td className="py-2 px-2 text-right tabular-nums font-bold text-slate-900">{fmtInt(row.forecastOt)}</td>
                    <td className="py-2 px-2 text-right tabular-nums">
                      <span className={`font-bold ${row.diffVsPlan > 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                        {fmtSignedInt(row.diffVsPlan)}
                      </span>{' '}
                      <span className="text-[11px] text-slate-500">{fmtPct(row.diffVsPlanPct)}</span>
                    </td>
                    <td className="py-2 px-2 text-right tabular-nums border-r border-slate-100">
                      <span className={`font-semibold ${row.diffVsPrev > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                        {fmtSignedInt(row.diffVsPrev)}
                      </span>{' '}
                      <span className="text-[11px] text-slate-500">{fmtPct(row.diffVsPrevPct)}</span>
                    </td>
                    <td className="py-2 px-2 text-right tabular-nums text-slate-700">{fmtDec(row.prevEfficiency, 1)}</td>
                    <td className="py-2 px-2 text-right tabular-nums font-semibold text-slate-900">{fmtDec(row.currEfficiency, 1)}</td>
                    <td className={`py-2 px-2 text-right tabular-nums font-semibold border-r border-slate-100 ${row.effDiffPct < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                      {fmtPct(row.effDiffPct)}
                    </td>
                    <td className="py-2 px-2 text-center border-r border-slate-100">
                      {otStatusBadge(row.status)}
                    </td>
                    <td className="py-2 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleQuickConfirm(row.scopeKey)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                          row.overPlanCount > 0
                            ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                        }`}
                      >
                        <span>
                          {row.overPlanCount > 0
                            ? `${t('mcViewOverSites')} (${row.overPlanCount})`
                            : t('mcViewSites')}
                        </span>
                        <ArrowDownRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Mục 8: Chi tiết OT và hiệu suất theo địa điểm */}
      <section ref={table8Ref} className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden scroll-mt-4">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-slate-800">
              {t('mcS2M8Title')} <span className="text-slate-400 font-normal">({filteredSites.length})</span>
            </h2>
            {table8BlockFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-xs font-semibold">
                {t('mcFilterByBlockActive')} {table8BlockFilter}
                <button
                  type="button"
                  onClick={() => setTable8BlockFilter('ALL')}
                  className="hover:text-blue-950 cursor-pointer"
                  title={t('mcClearBlockFilter')}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            )}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={siteSearch}
              onChange={(e) => setSiteSearch(e.target.value)}
              placeholder={t('d1SearchPlaceholder')}
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
          <table className="w-full text-xs border-collapse min-w-[1260px]">
            <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700 shadow-xs">
              <tr className="border-b border-slate-200">
                <th rowSpan={2} className="py-2 px-3 text-left font-bold border-r border-slate-200 min-w-[210px]">
                  {t('d1ColSite')}
                </th>
                <th rowSpan={2} className="py-2 px-2 text-center font-bold border-r border-slate-200 w-16">
                  {t('mcBlockLabel')}
                </th>
                <th colSpan={5} className="py-1.5 px-2 text-center font-bold border-r border-slate-200 bg-amber-50/70 text-amber-900">
                  {t('mcOtHours')}
                </th>
                <th colSpan={3} className="py-1.5 px-2 text-center font-bold border-r border-slate-200 bg-violet-50/70 text-violet-900">
                  {t('mcEfficiencyPerPerson')}
                </th>
                <th rowSpan={2} className="py-2 px-2 text-center font-bold border-r border-slate-200 w-24">
                  {t('mcOtTrendMonthly')}
                </th>
                <th rowSpan={2} className="py-2 px-2 text-center font-bold border-r border-slate-200 w-24">
                  {t('mcStaffTrendMonthly')}
                </th>
                <th rowSpan={2} className="py-2 px-2 text-center font-bold w-32">
                  {t('d1ColStatus')}
                </th>
              </tr>
              <tr className="border-b border-slate-300 text-[11px] bg-slate-50">
                <th className="py-1 px-2 text-right font-semibold">{t('mcColActual')} {prevM}</th>
                <th className="py-1 px-2 text-right font-semibold">{t('mcColPlan')} {currM}</th>
                <th className="py-1 px-2 text-right font-semibold">{t('mcColForecast')} {currM}</th>
                <th className="py-1 px-2 text-right font-semibold">{t('mcDiffVsPlanShort')}</th>
                <th className="py-1 px-2 text-right font-semibold border-r border-slate-200">{t('mcDiffVsPrevShort')} {prevM}</th>
                <th className="py-1 px-2 text-right font-semibold">{prevM}</th>
                <th className="py-1 px-2 text-right font-semibold">{currM}</th>
                <th className="py-1 px-2 text-right font-semibold border-r border-slate-200">{t('d1ColDiff')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSites.map((s) => (
                <tr
                  key={s.code_number}
                  className={`hover:bg-slate-50/90 transition ${
                    s.status === 'critical_over'
                      ? 'bg-red-50/30'
                      : s.status === 'over_plan'
                        ? 'bg-amber-50/20'
                        : ''
                  }`}
                >
                  <td className="py-2 px-3 border-r border-slate-100">
                    <div className="font-bold text-slate-900">{s.location_name}</div>
                    <div className="text-[10px] text-slate-500">
                      SM: {s.sm_name} · AM: {s.am_name}
                    </div>
                  </td>
                  <td className="py-2 px-2 text-center font-semibold text-slate-700 border-r border-slate-100 whitespace-nowrap">
                    {s.blockLabel}
                  </td>
                  <td className="py-2 px-2 text-right tabular-nums text-slate-600">{fmtInt(s.prevActualOt)}</td>
                  <td className="py-2 px-2 text-right tabular-nums text-slate-600">{fmtInt(s.planOt)}</td>
                  <td className="py-2 px-2 text-right tabular-nums font-bold text-slate-900">{fmtInt(s.forecastOt)}</td>
                  <td className="py-2 px-2 text-right tabular-nums">
                    <div className={`font-bold ${s.diffVsPlan > 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                      {fmtSignedInt(s.diffVsPlan)}
                    </div>
                    <div className="text-[10px] text-slate-500">{fmtPct(s.diffVsPlanPct)}</div>
                  </td>
                  <td className="py-2 px-2 text-right tabular-nums border-r border-slate-100">
                    <div className={`font-semibold ${s.diffVsPrev > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                      {fmtSignedInt(s.diffVsPrev)}
                    </div>
                    <div className="text-[10px] text-slate-500">{fmtPct(s.diffVsPrevPct)}</div>
                  </td>
                  <td className="py-2 px-2 text-right tabular-nums text-slate-600">{fmtDec(s.prevEfficiency, 1)}</td>
                  <td className="py-2 px-2 text-right tabular-nums font-semibold text-slate-900">{fmtDec(s.currEfficiency, 1)}</td>
                  <td className={`py-2 px-2 text-right tabular-nums font-semibold border-r border-slate-100 ${s.effDiffPct < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                    {fmtPct(s.effDiffPct)}
                  </td>
                  <td className="py-2 px-2 text-center border-r border-slate-100">
                    <MonthlySparkline
                      points={s.otTrend}
                      color={s.status === 'critical_over' ? '#dc2626' : s.status === 'over_plan' ? '#d97706' : '#f59e0b'}
                    />
                  </td>
                  <td className="py-2 px-2 text-center border-r border-slate-100">
                    <MonthlySparkline points={s.headcountTrend} color="#059669" />
                  </td>
                  <td className="py-2 px-2 text-center">
                    {otStatusBadge(s.status)}
                  </td>
                </tr>
              ))}
              {!loading && filteredSites.length === 0 && (
                <tr>
                  <td colSpan={13} className="py-8 text-center text-slate-400">
                    {t('d1NoKitchensFilter')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Formula & Status Footnote */}
        <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-600 leading-relaxed">
          {t('mcFormulaFootnote')}
        </div>
      </section>
    </div>
  );
}
