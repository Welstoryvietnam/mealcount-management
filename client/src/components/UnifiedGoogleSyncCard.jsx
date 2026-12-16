import React, { useState, useEffect, useCallback } from 'react';
import { Sheet, RefreshCw } from 'lucide-react';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';

export default function UnifiedGoogleSyncCard({ onSyncSuccess, onFeedback, showRecentDays = false }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [cfg, setCfg] = useState({
    sheet_url: '',
    auto_sync_enabled: false,
    sync_interval_minutes: 60,
    recent_days: 7,
    last_sync_at: '',
    last_sync_status: '',
    last_sync_message: '',
  });
  const [syncing, setSyncing] = useState(false);

  const loadConfig = useCallback(async () => {
    try {
      const res = await apiFetch('/api/plans/sync-configs');
      const uCfg = (res.configs || []).find((c) => c.id === 'unified');
      if (uCfg) setCfg(uCfg);
    } catch {}
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/plans/sync-configs/unified', {
        method: 'PUT',
        body: JSON.stringify(cfg),
      });
      if (onFeedback) onFeedback({ type: 'success', text: res.message });
      await loadConfig();
    } catch (err) {
      if (onFeedback) onFeedback({ type: 'error', text: err.message });
    }
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      if (isAdmin) {
        await apiFetch('/api/plans/sync-configs/unified', {
          method: 'PUT',
          body: JSON.stringify(cfg),
        });
      }
      const res = await apiFetch('/api/plans/sync-now/unified', { method: 'POST' });
      if (onFeedback) onFeedback({ type: 'success', text: res.message });
      await loadConfig();
      if (onSyncSuccess) await onSyncSuccess();
    } catch (err) {
      if (onFeedback) onFeedback({ type: 'error', text: err.message });
      await loadConfig();
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
        <div className="flex items-center gap-2">
          <Sheet className="w-5 h-5 text-emerald-700" />
          <h2 className="text-sm font-bold text-slate-900">
            Đồng bộ Tổng hợp từ 1 File Google Sheet (nhiều sheet)
          </h2>
        </div>
        <span className="text-xs text-slate-500">
          Dùng chung 1 link cho toàn hệ thống (Master, Daily, OT_Plan, Kế hoạch, Thực tế, Danh mục Bếp...)
        </span>
      </div>
      <form onSubmit={handleSave} className="p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <div className={showRecentDays ? 'md:col-span-3' : 'md:col-span-4'}>
            <input
              type="text"
              disabled={!isAdmin}
              value={cfg.sheet_url}
              onChange={(e) => setCfg({ ...cfg, sheet_url: e.target.value })}
              placeholder="Dán 1 link Google Sheet duy nhất chứa các tab (Master, Daily, OT_Plan, Kế hoạch, Thực tế, Danh mục...)..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm disabled:bg-slate-100"
            />
          </div>
          {showRecentDays && (
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-600 shrink-0">Lọc ngày:</label>
              <select
                disabled={!isAdmin}
                value={cfg.recent_days}
                onChange={(e) => setCfg({ ...cfg, recent_days: Number(e.target.value) })}
                className="px-2.5 py-2 border border-slate-300 rounded-lg text-xs"
              >
                <option value={3}>3 ngày (D-1..D-3)</option>
                <option value={7}>7 ngày gần nhất</option>
                <option value={31}>31 ngày gần nhất</option>
                <option value={0}>Tất cả ngày</option>
              </select>
            </div>
          )}
          <div className="flex items-center justify-end gap-2">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer shrink-0">
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={cfg.auto_sync_enabled}
                onChange={(e) => setCfg({ ...cfg, auto_sync_enabled: e.target.checked })}
              />
              <span>Tự động</span>
            </label>
            {isAdmin && (
              <>
                <button
                  type="submit"
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Lưu
                </button>
                <button
                  type="button"
                  onClick={handleSyncNow}
                  disabled={syncing || !cfg.sheet_url}
                  className="flex items-center gap-1 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  <span>Đồng bộ</span>
                </button>
              </>
            )}
          </div>
        </div>
        {cfg.last_sync_at && (
          <div className="text-xs text-slate-600">
            Đồng bộ gần nhất: <strong>{cfg.last_sync_at}</strong> ({cfg.last_sync_status}) — {cfg.last_sync_message}
          </div>
        )}
      </form>
    </div>
  );
}
