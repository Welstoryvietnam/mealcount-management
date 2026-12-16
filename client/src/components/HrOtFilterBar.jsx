import React, { useState } from 'react';
import {
  Upload,
  Download,
  RefreshCw,
  X,
  CheckCircle2,
  FileSpreadsheet,
  Link2,
} from 'lucide-react';
import { apiFetch, downloadFile } from '../api';
import { useAuth } from '../context/AuthContext';
import { useI18n, HeaderLangSwitch } from '../context/I18nContext';

function formatDDMM(iso) {
  if (!iso || iso.length < 10) return '';
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

export default function HrOtFilterBar({
  activeTab = 'meals', // 'meals' | 'hrot'
  onTabChange,
  period = 'day',
  onPeriodChange,
  refDate,
  onRefDateChange,
  groupAb,
  onGroupAbChange,
  block,
  onBlockChange,
  industry,
  onIndustryChange,
  threshold,
  onThresholdChange,
  filterOptions = { groups: [], blocks: [], industries: [] },
  isDemoData = false,
  loading = false,
  onRefresh,
  onImportSuccess,
}) {
  const { user } = useAuth();
  const { t, tIndustry, lang } = useI18n();
  const isAdmin = user?.role === 'admin';

  const [showUpload, setShowUpload] = useState(false);
  const [importMode, setImportMode] = useState('google'); // 'google' | 'file'
  const [selectedFile, setSelectedFile] = useState(null);
  const [planMonth, setPlanMonth] = useState((refDate || '').slice(0, 7));
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState(null);
  const [uploadErr, setUploadErr] = useState('');
  const [exporting, setExporting] = useState(false);

  // Google Sheet sync state
  const [sheetUrl, setSheetUrl] = useState('');
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(false);
  const [syncInterval, setSyncInterval] = useState(60);
  const [lastSyncInfo, setLastSyncInfo] = useState(null);

  async function openDataModal() {
    setPlanMonth((refDate || '').slice(0, 7));
    setUploadMsg(null);
    setUploadErr('');
    setShowUpload(true);
    try {
      const res = await apiFetch('/api/dashboard/hr-ot-google-sync');
      if (res?.config) {
        setSheetUrl(res.config.sheet_url || '');
        setAutoSyncEnabled(Boolean(res.config.auto_sync_enabled));
        setSyncInterval(Number(res.config.sync_interval_minutes) || 60);
        setLastSyncInfo({
          at: res.config.last_sync_at,
          status: res.config.last_sync_status,
          message: res.config.last_sync_message,
        });
      }
    } catch {}
  }

  async function handleGoogleSync(saveOnly = false) {
    setUploading(true);
    setUploadErr('');
    setUploadMsg(null);
    try {
      const res = await apiFetch('/api/dashboard/hr-ot-google-sync', {
        method: 'POST',
        body: JSON.stringify({
          sheet_url: sheetUrl,
          month: planMonth,
          auto_sync_enabled: autoSyncEnabled,
          sync_interval_minutes: syncInterval,
          saveOnly,
        }),
      });
      setUploadMsg(res.message || 'Đồng bộ thành công');
      if (res.config) {
        setLastSyncInfo({
          at: res.config.last_sync_at,
          status: res.config.last_sync_status,
          message: res.config.last_sync_message,
        });
      }
      if (!saveOnly && onImportSuccess) onImportSuccess();
    } catch (err) {
      setUploadErr(err.message || 'Lỗi đồng bộ Google Sheet');
    } finally {
      setUploading(false);
    }
  }

  const scopeTitle = [
    groupAb && groupAb !== 'ALL' ? `${t('mcGroupLabel')} ${groupAb}` : t('mcAllCompany'),
    block && block !== 'ALL' ? block : null,
    industry && industry !== 'ALL' ? tIndustry(industry) : null,
    activeTab === 'hrot'
      ? t('mcPeriodMonth')
      : period === 'week'
        ? t('mcPeriodWeek')
        : period === 'month'
          ? t('mcPeriodMonth')
          : t('mcPeriodDay'),
    formatDDMM(refDate),
  ]
    .filter(Boolean)
    .join(' · ');

  async function handleDownloadReport() {
    setExporting(true);
    try {
      const params = new URLSearchParams();
      params.set('period', period);
      if (refDate) params.set('refDate', refDate);
      if (groupAb && groupAb !== 'ALL') params.set('group_ab', groupAb);
      if (block && block !== 'ALL') params.set('block', block);
      if (industry && industry !== 'ALL') params.set('industry', industry);
      params.set('threshold', String(threshold || 3));
      params.set('lang', lang === 'ko' ? 'ko' : 'vi');
      const dStr = refDate || 'latest';
      await downloadFile(
        `/api/dashboard/mealcount-report?${params.toString()}`,
        `Mealcount_Report_${dStr}_${lang === 'ko' ? 'KR' : 'VN'}.xlsx`
      );
    } catch (err) {
      alert(err.message || 'Không thể tải báo cáo Excel');
    } finally {
      setExporting(false);
    }
  }

  async function handleDownloadTemplate() {
    try {
      const qs = refDate ? `?refDate=${encodeURIComponent(refDate)}` : '';
      await downloadFile(`/api/dashboard/hr-ot-template${qs}`, 'Mealcount_HR_OT_Plan_Template.xlsx');
    } catch (err) {
      setUploadErr(err.message || 'Không thể tải file mẫu');
    }
  }

  async function handleUploadSubmit(e) {
    e.preventDefault();
    if (!selectedFile) return;
    setUploading(true);
    setUploadErr('');
    setUploadMsg(null);
    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      if (planMonth) fd.append('month', planMonth);
      const res = await apiFetch('/api/dashboard/import-hr-ot-excel', {
        method: 'POST',
        body: fd,
      });
      setUploadMsg(res.message || 'Nạp dữ liệu thành công');
      setSelectedFile(null);
      if (onImportSuccess) onImportSuccess();
    } catch (err) {
      setUploadErr(err.message || 'Lỗi nạp file Excel');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="bg-white border-b border-slate-200 px-2.5 py-1.5 rounded-t-xl shadow-xs">
      {/* SINGLE HORIZONTAL ROW (1 hàng duy nhất, cuộn ngang mượt chỉ khi màn hình quá hẹp) */}
      <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto no-scrollbar">
        {/* 1. Brand [M] Mealcount */}
        <div className="flex items-center gap-1.5 shrink-0" title={scopeTitle}>
          <span className="w-6 h-6 rounded-[5px] bg-[#3b5bdb] text-white font-black flex items-center justify-center text-xs shadow-xs">
            M
          </span>
          <span className="text-[15px] font-extrabold text-[#0b1f6b] tracking-tight">
            {t('appTitle')}
          </span>
        </div>

        {/* 2. Segmented Tab Switcher: [ Suất ăn | Nhân sự & OT ] */}
        <div className="inline-flex rounded-[4px] border border-[#3b5bdb] overflow-hidden shrink-0">
          <button
            type="button"
            onClick={() => onTabChange && onTabChange('meals')}
            className={`px-2.5 py-0.5 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
              activeTab === 'meals'
                ? 'bg-[#3b5bdb] text-white'
                : 'bg-white text-[#3b5bdb] hover:bg-blue-50'
            }`}
          >
            {t('mcTabMeals')}
          </button>
          <button
            type="button"
            onClick={() => onTabChange && onTabChange('hrot')}
            className={`px-2.5 py-0.5 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
              activeTab === 'hrot'
                ? 'bg-[#3b5bdb] text-white'
                : 'bg-white text-[#3b5bdb] hover:bg-blue-50'
            }`}
          >
            {t('mcTabHrOt')}
          </button>
        </div>

        <span className="h-4 w-px bg-slate-200 mx-0.5 shrink-0" />

        {/* 3. Nhóm */}
        <label className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0b1f6b] shrink-0">
          <span>{t('mcGroupLabel')}</span>
          <select
            value={groupAb}
            onChange={(e) => onGroupAbChange(e.target.value)}
            className="w-[68px] px-1.5 py-0.5 text-[11px] font-normal border border-slate-200 rounded bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#3b5bdb]"
          >
            <option value="ALL">{t('mcAll')}</option>
            {(filterOptions.groups || []).map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>

        {/* 4. Điều hành */}
        <label className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0b1f6b] shrink-0">
          <span>{t('mcBlockLabel')}</span>
          <select
            value={block}
            onChange={(e) => onBlockChange(e.target.value)}
            className="w-[74px] px-1.5 py-0.5 text-[11px] font-normal border border-slate-200 rounded bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#3b5bdb]"
          >
            <option value="ALL">{t('mcAll')}</option>
            {(filterOptions.blocks || []).map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </label>

        {/* 5. Ngành */}
        <label className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0b1f6b] shrink-0">
          <span>{t('mcIndustryLabel')}</span>
          <select
            value={industry}
            onChange={(e) => onIndustryChange(e.target.value)}
            className="w-[108px] px-1.5 py-0.5 text-[11px] font-normal border border-slate-200 rounded bg-white text-slate-800 truncate focus:outline-none focus:ring-1 focus:ring-[#3b5bdb]"
          >
            <option value="ALL">{t('mcAll')}</option>
            {(filterOptions.industries || []).map((ind) => (
              <option key={ind} value={ind}>
                {tIndustry(ind)}
              </option>
            ))}
          </select>
        </label>

        {/* 6. Period switcher (Tab 1 only) */}
        {activeTab === 'meals' && onPeriodChange && (
          <div className="inline-flex rounded-[4px] border border-[#3b5bdb] overflow-hidden shrink-0">
            {[
              { id: 'day', label: t('day') },
              { id: 'week', label: t('week') },
              { id: 'month', label: t('month') },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onPeriodChange(p.id)}
                className={`px-2 py-0.5 text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
                  period === p.id
                    ? 'bg-[#3b5bdb] text-white'
                    : 'bg-white text-[#3b5bdb] hover:bg-blue-50'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}

        {/* 7. Date picker (earliest 01/03/2026) */}
        <input
          type="date"
          min="2026-03-01"
          value={refDate || ''}
          onChange={(e) => onRefDateChange && onRefDateChange(e.target.value)}
          className="w-[116px] px-1.5 py-0.5 text-[11px] border border-slate-200 rounded bg-white text-slate-800 shrink-0 focus:outline-none focus:ring-1 focus:ring-[#3b5bdb]"
        />

        {/* 8. Ngưỡng % */}
        <label className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0b1f6b] shrink-0">
          <span className="whitespace-nowrap">{t('mcThresholdLabel')}</span>
          <input
            type="number"
            min="0.5"
            max="50"
            step="0.5"
            value={threshold}
            onChange={(e) => onThresholdChange && onThresholdChange(Number(e.target.value) || 3)}
            className="w-[42px] px-1 py-0.5 text-[11px] font-normal border border-slate-200 rounded bg-white text-slate-800 text-right"
          />
        </label>

        {/* 9. Refresh */}
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          title={t('refresh')}
          className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer disabled:opacity-50 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>

        {/* Spacer pushes right-side controls cleanly */}
        <div className="flex-1 min-w-[4px]" />

        {/* Demo indicator dot (hover shows full banner message) */}
        {isDemoData && (
          <span
            title={t('mcDemoBanner')}
            className="w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-amber-200 shrink-0 cursor-help"
          />
        )}

        {/* 10. Language Switcher (VN | KR) moved from Sidebar up to Row 1 */}
        <HeaderLangSwitch langs={['vi', 'ko']} />

        {/* 11. Download 6-sheet Excel report (All users) */}
        <button
          type="button"
          onClick={handleDownloadReport}
          disabled={exporting}
          className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-[4px] border border-emerald-600 text-emerald-700 bg-white hover:bg-emerald-600 hover:text-white transition cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-50"
        >
          <Download className="w-3 h-3" />
          <span>{t('mcDownloadReport')}</span>
        </button>

        {/* 12. Admin-only Nạp dữ liệu (Google Sheet / Excel) button */}
        {isAdmin && (
          <button
            type="button"
            onClick={openDataModal}
            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-[4px] border border-[#3b5bdb] text-[#3b5bdb] bg-white hover:bg-[#3b5bdb] hover:text-white transition cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Upload className="w-3 h-3" />
            <span>{t('mcUploadExcel')}</span>
          </button>
        )}
      </div>

      {/* Active filter summary line (Rule 4) */}
      <div className="mt-1 pt-1 border-t border-slate-100 flex items-center justify-between text-[11px] text-[#526082]">
        <span className="font-semibold text-[#0b1f6b] truncate">{scopeTitle}</span>
        {isDemoData && (
          <span className="text-[10.5px] text-amber-700 font-medium truncate ml-2">
            {t('mcDemoBanner')}
          </span>
        )}
      </div>

      {/* Admin Excel Upload Modal */}
      {showUpload && isAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                <FileSpreadsheet className="w-4 h-4 text-[#3b5bdb]" />
                <span>{t('mcUploadTitle')}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowUpload(false)}
                className="p-1 rounded-md hover:bg-slate-200 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode Tabs: Google Sheet Sync | Upload Excel */}
            <div className="px-5 pt-3 flex gap-2 border-b border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => {
                  setImportMode('google');
                  setUploadErr('');
                  setUploadMsg(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition cursor-pointer -mb-px ${
                  importMode === 'google'
                    ? 'border-[#3b5bdb] text-[#3b5bdb]'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>{t('mcTabGoogleSync')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportMode('file');
                  setUploadErr('');
                  setUploadMsg(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition cursor-pointer -mb-px ${
                  importMode === 'file'
                    ? 'border-[#3b5bdb] text-[#3b5bdb]'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{t('mcTabUploadFile')}</span>
              </button>
            </div>

            {importMode === 'google' ? (
              <div className="p-5 space-y-4">
                <p className="text-xs text-slate-600 leading-relaxed">{t('mcGoogleSheetDesc')}</p>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t('mcGoogleSheetUrl')}
                  </label>
                  <input
                    type="url"
                    value={sheetUrl}
                    onChange={(e) => setSheetUrl(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3b5bdb]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {t('mcUploadMonth')}
                    </label>
                    <input
                      type="month"
                      value={planMonth}
                      onChange={(e) => setPlanMonth(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3b5bdb]"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200">
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoSyncEnabled}
                        onChange={(e) => setAutoSyncEnabled(e.target.checked)}
                        className="rounded border-slate-300 text-[#3b5bdb]"
                      />
                      <span>{t('mcGoogleAutoSync')}</span>
                    </label>
                    <div className="inline-flex items-center gap-1 text-xs text-slate-600">
                      <input
                        type="number"
                        min="5"
                        max="1440"
                        value={syncInterval}
                        onChange={(e) => setSyncInterval(Number(e.target.value) || 60)}
                        className="w-12 px-1.5 py-0.5 text-xs border border-slate-300 rounded bg-white text-right"
                      />
                      <span>{t('mcGoogleInterval')}</span>
                    </div>
                  </div>
                </div>

                {lastSyncInfo?.at && (
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
                    <span className="font-semibold">{t('mcGoogleLastSync')}:</span> {lastSyncInfo.at} —{' '}
                    <span className={lastSyncInfo.status === 'error' ? 'text-red-600 font-semibold' : 'text-emerald-700'}>
                      {lastSyncInfo.message}
                    </span>
                  </div>
                )}

                {uploadErr && (
                  <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                    {uploadErr}
                  </div>
                )}
                {uploadMsg && (
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{uploadMsg}</span>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowUpload(false)}
                    className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {t('close')}
                  </button>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => handleGoogleSync(true)}
                    className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-[#3b5bdb] text-[#3b5bdb] hover:bg-blue-50 disabled:opacity-50 cursor-pointer"
                  >
                    {t('mcGoogleSaveCfg')}
                  </button>
                  <button
                    type="button"
                    disabled={!sheetUrl.trim() || uploading}
                    onClick={() => handleGoogleSync(false)}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-lg bg-[#3b5bdb] hover:bg-[#2f4bc4] text-white disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${uploading ? 'animate-spin' : ''}`} />
                    <span>{uploading ? t('mcGoogleSyncing') : t('mcGoogleSyncNow')}</span>
                  </button>
                </div>
              </div>
            ) : (
            <form onSubmit={handleUploadSubmit} className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">{t('mcUploadDesc')}</p>

              <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-xs font-medium text-slate-700">
                  Mealcount_HR_OT_Plan_Template.xlsx
                </span>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t('mcDownloadTemplate')}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t('mcUploadMonth')}
                  </label>
                  <input
                    type="month"
                    value={planMonth}
                    onChange={(e) => setPlanMonth(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3b5bdb]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t('mcUploadSelectFile')}
                  </label>
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-slate-700 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-md file:border-0 file:text-xs font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer"
                  />
                </div>
              </div>

              {uploadErr && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                  {uploadErr}
                </div>
              )}
              {uploadMsg && (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{uploadMsg}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowUpload(false)}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {t('close')}
                </button>
                <button
                  type="submit"
                  disabled={!selectedFile || uploading}
                  className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-[#3b5bdb] hover:bg-[#2f4bc4] text-white disabled:opacity-50 cursor-pointer"
                >
                  {uploading ? t('mcUploading') : t('mcUploadSubmit')}
                </button>
              </div>
            </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
