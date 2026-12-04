import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Building2,
  Bell,
  Search,
  ShieldCheck,
  AlertTriangle,
  Menu,
  LogOut,
  X,
  Loader2,
  Cloud,
  CloudOff,
  CheckCircle2,
  HardDrive,
} from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';

interface TopBarProps {
  onOpenMobileMenu?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onOpenMobileMenu }) => {
  const {
    hasTenantProfile,
    currentTenant,
    currentUser,
    notifications,
    setIsSearchOpen,
    setActiveModule,
    isAuthenticated,
    authenticatedEmail,
    signOut,
    canAccessModule,
    isOnline,
    isMobileCloudOnly,
    cloudConfigured,
    cloudConnected,
    cloudSyncStatus,
    pendingChanges,
    setIsSyncModalOpen,
  } = useBPMS();

  const [showNotifDropdown, setShowNotifDropdown] = useState(false);

  return (
    <>
    <header className="relative z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-2.5 md:px-4 lg:px-6 py-2 flex items-center justify-between gap-2 md:gap-4">
      {/* Zone 1: Official Barangay Identity & Seal */}
      <div className="flex items-center gap-2 lg:gap-3 min-w-0 flex-1 md:flex-initial md:shrink-0">
        <button
          onClick={() => {
            setShowNotifDropdown(false);
            onOpenMobileMenu?.();
          }}
          className="p-2 text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors shadow-2xs lg:hidden focus:outline-hidden shrink-0 cursor-pointer"
          title="Open menu"
        >
          <Menu className="w-5 h-5 text-slate-700" />
        </button>

        <button
          onClick={() => setActiveModule('dashboard')}
          className="flex items-center gap-3 md:gap-4 text-left group focus:outline-hidden min-w-0 cursor-pointer"
          title={`${currentTenant.name} Profiling & Management System`}
        >
          <div className="w-16 h-16 sm:w-[72px] sm:h-[72px] md:w-20 md:h-20 rounded-full bg-white border-2 border-[#C7DCF8] ring-2 ring-[#E8F1FC] flex items-center justify-center p-0.5 shadow-sm group-hover:border-blue-400 transition-all shrink-0 overflow-hidden">
            {currentTenant.logoUrl ? (
              <img
                src={currentTenant.logoUrl}
                alt={`${currentTenant.name} Official Seal`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain rounded-full"
              />
            ) : (
              <Building2 className="w-8 h-8 md:w-9 md:h-9 text-[#233B63]" />
            )}
          </div>
          <div className="min-w-0 space-y-0.5">
            <span className="font-extrabold text-base sm:text-lg lg:text-xl text-[#1B3156] leading-tight tracking-tight group-hover:text-blue-700 transition-colors truncate block">
              {hasTenantProfile && currentTenant.name
                ? currentTenant.name.replace(/^(barangay)\s+(.+)$/i, (_, prefix: string, rest: string) => `${prefix.charAt(0).toUpperCase()}${prefix.slice(1).toLowerCase()} ${rest.toUpperCase()}`)
                : 'Barangay Portal'}
            </span>
            <p className="text-[11px] sm:text-xs lg:text-[13px] font-semibold text-[#334E73] leading-snug truncate">
              Profiling &amp; Management System
            </p>
            <p className="text-[10px] sm:text-[11px] lg:text-xs font-medium text-[#697586] leading-snug truncate">
              {[currentTenant.municipalityOrCity, currentTenant.province].filter(Boolean).join(', ') ||
                'Official Barangay Management Portal'}
            </p>
          </div>
        </button>
      </div>

      {/* Zone 2: Global Search Trigger */}
      <div className="flex-1 max-w-md hidden md:block">
        <button
          onClick={() => setIsSearchOpen(true)}
          className="w-full flex items-center justify-between px-3.5 py-1.5 bg-[#F4F7FB] border border-slate-200 rounded-lg text-xs text-[#697586] hover:border-slate-300 hover:bg-white transition-all shadow-xs cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <span>
              {canAccessModule('procurement')
                ? 'Search resident, clearance, docket, PR, OR...'
                : 'Search resident, clearance, docket, business...'}
            </span>
          </span>
          <kbd className="hidden lg:inline-block px-1.5 py-0.5 text-[10px] font-mono bg-white border border-slate-200 rounded text-slate-500 shadow-2xs">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Zone 3: Cloud Sync, Notifications, Official Sign In/Out & Role Switcher */}
      <div className="flex items-center gap-2 lg:gap-2.5 shrink-0">
        {/* Local-First IndexedDB (Desktop) / Mobile Cloud-Only Status */}
        {(() => {
          const pendingTotal = pendingChanges.length;
          const isOffline = !isOnline;
          const isBusySync = cloudSyncStatus === 'syncing';
          const isSyncError = cloudSyncStatus === 'error';
          const statusLabel = isMobileCloudOnly
            ? isOffline
              ? 'Cloud Offline'
              : isBusySync
                ? 'Syncing'
                : !cloudConfigured
                  ? 'Cloud Setup'
                  : isSyncError
                    ? 'Cloud Error'
                    : pendingTotal > 0
                      ? `Queued (${pendingTotal})`
                      : cloudConnected
                        ? 'Cloud Live'
                        : 'Cloud Only'
            : isOffline
              ? pendingTotal > 0
                ? `Offline (${pendingTotal})`
                : 'Offline'
              : isBusySync
                ? 'Syncing'
                : !cloudConfigured
                  ? 'Local Only'
                  : isSyncError
                    ? 'Sync Error'
                    : pendingTotal > 0
                      ? `Queued (${pendingTotal})`
                      : cloudConnected
                        ? 'Synced'
                        : 'Cloud Mirror';

          return (
            <button
              type="button"
              onClick={() => {
                setShowNotifDropdown(false);
                setIsSyncModalOpen(true);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold border transition-colors shadow-2xs whitespace-nowrap shrink-0 cursor-pointer ${
                isOffline
                  ? 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200/70'
                  : isSyncError
                    ? 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100/70'
                    : cloudConfigured && cloudConnected && pendingTotal === 0 && !isBusySync
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100/70'
                      : pendingTotal > 0
                        ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100/70'
                        : 'bg-white text-[#233B63] border-slate-200 hover:bg-slate-50'
              }`}
              title={
                isMobileCloudOnly
                  ? 'Mobile Cloud-Only Mode · Synced cloud data only (0 KB saved on device)'
                  : 'Local storage & automatic cloud sync'
              }
            >
              {isOffline ? (
                <CloudOff className="w-3.5 h-3.5 shrink-0" />
              ) : isBusySync ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : isSyncError ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-700" />
              ) : !cloudConfigured ? (
                isMobileCloudOnly ? (
                  <CloudOff className="w-3.5 h-3.5 shrink-0 text-[#233B63]" />
                ) : (
                  <HardDrive className="w-3.5 h-3.5 shrink-0 text-[#233B63]" />
                )
              ) : cloudConnected && pendingTotal === 0 ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-700" />
              ) : (
                <Cloud className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="hidden sm:inline font-mono tabular-nums">{statusLabel}</span>
            </button>
          );
        })()}

        {/* Notifications */}
        <div className="relative">
          <button
            onClick={() => {
              setShowNotifDropdown(!showNotifDropdown);
            }}
            className="relative p-2 text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors shadow-2xs focus:outline-hidden cursor-pointer"
            title="Notifications"
          >
            <Bell className="w-4 h-4 text-slate-600" />
            {notifications.length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center animate-pulse">
                {notifications.length}
              </span>
            )}
          </button>

          {showNotifDropdown && (
            <>
              {typeof document !== 'undefined' &&
                createPortal(
                  <div
                    className="md:hidden fixed inset-0 z-[25] bg-slate-900/20"
                    onClick={() => setShowNotifDropdown(false)}
                  />,
                  document.body
                )}
              <div className="absolute right-0 mt-2 w-[min(20rem,calc(100vw-1.5rem))] bg-white rounded-xl shadow-xl border border-slate-200 py-2 z-50">
                <div className="px-4 py-1.5 border-b border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-bold text-[#233B63] truncate">Action Items &amp; Notices</span>
                    <span className="text-[11px] text-slate-500 shrink-0">{notifications.length} pending</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowNotifDropdown(false)}
                    aria-label="Close notifications"
                    className="md:hidden inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Close</span>
                  </button>
                </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-50">
                {notifications.length === 0 ? (
                  <div className="px-4 py-6 text-center text-xs text-slate-400">
                    No urgent pending notifications
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => {
                        setActiveModule(n.targetModule);
                        setShowNotifDropdown(false);
                      }}
                      className="px-4 py-2.5 hover:bg-blue-50/50 cursor-pointer transition-colors"
                    >
                      <div className="flex items-start gap-2">
                        {n.type === 'approval' ? (
                          <ShieldCheck className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <div className="text-xs font-semibold text-[#253247]">{n.title}</div>
                          <div className="text-[11px] text-[#697586] mt-0.5 leading-snug">{n.message}</div>
                          <div className="text-[10px] text-blue-600 font-medium mt-1">Review in module →</div>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
              </div>
            </>
          )}
        </div>

        {/* Official Sign Out */}
        {isAuthenticated && (
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold transition-colors shadow-2xs whitespace-nowrap shrink-0 cursor-pointer"
            title={`Signed in as ${currentUser.name}${authenticatedEmail ? ` (${authenticatedEmail})` : ''}`}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        )}
      </div>
    </header>
    </>
  );
};
