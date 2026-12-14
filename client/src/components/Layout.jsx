import React, { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Network,
  LogOut,
  Shield,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';

export default function Layout({ activeTab, setActiveTab, children }) {
  const { user, logout } = useAuth();
  const { t, tRole } = useI18n();
  const [collapsed, setCollapsed] = useState(false);

  const navItems = [
    { id: 'dashboard1', label: t('navDashboard1'), icon: LayoutDashboard, roles: ['admin', 'block_manager', 'site_staff', 'viewer'] },
    { id: 'org', label: t('navOrg'), icon: Network, roles: ['admin'] },
    { id: 'users', label: t('navUsers'), icon: Users, roles: ['admin'] },
  ].filter((item) => item.roles.includes(user.role));

  const scopeText = user.allowed_blocks.includes('*')
    ? t('allBlocksScope')
    : user.allowed_blocks.join(', ');

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Sidebar */}
      <aside
        className={`${
          collapsed ? 'w-14' : 'w-52'
        } bg-slate-900 text-slate-100 flex flex-col shrink-0 transition-all duration-200 sticky top-0 h-screen`}
      >
        <div className="px-3 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 bg-blue-600 rounded-lg shrink-0 flex items-center justify-center font-black text-white text-sm tracking-tight">
              M
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="font-bold text-sm tracking-tight truncate">{t('appTitle')}</div>
                <div className="text-[10.5px] text-slate-400 truncate">{t('appSubtitle')}</div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? t('expandSidebar') : t('collapseSidebar')}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 px-2 py-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center ${
                  collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
                } py-2 rounded-lg text-sm font-medium transition cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate text-left">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800 bg-slate-900/60">
          {!collapsed && (
            <div className="flex items-start gap-2 mb-2.5">
              <div className="p-1.5 bg-slate-800 rounded-lg mt-0.5 shrink-0">
                <Shield className="w-3.5 h-3.5 text-blue-400" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">{user.full_name}</div>
                <div className="text-[10px] text-blue-400 font-medium">{tRole(user.role)}</div>
                <div className="text-[10px] text-slate-400 truncate mt-0.5" title={scopeText}>
                  {scopeText}
                </div>
              </div>
            </div>
          )}
          <button
            onClick={logout}
            title={t('logout')}
            className="w-full flex items-center justify-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-red-600/90 text-slate-200 hover:text-white text-xs font-medium transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span>{t('logout')}</span>}
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 min-w-0 overflow-y-auto">
        <div className="w-full p-2.5 sm:p-3">
          {children}
        </div>
      </main>
    </div>
  );
}
