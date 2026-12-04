import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Cloud,
  CloudOff,
  HardDrive,
  RefreshCw,
  UploadCloud,
  DownloadCloud,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  X,
  Loader2,
  Check,
  Monitor,
  Lock,
  Database,
} from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import { TABLE_LABELS } from '../../lib/localDb.ts';

type ConfirmForceAction = null | 'force_push' | 'force_pull';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return 'Not yet synced';
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const CloudSyncModal: React.FC = () => {
  const {
    isSyncModalOpen,
    setIsSyncModalOpen,
    isOnline,
    isMobileCloudOnly,
    localDbReady,
    deviceId,
    deviceLabel,
    setDeviceLabel,
    cloudConfigured,
    cloudConnected,
    cloudRecordCount,
    cloudSyncStatus,
    cloudSyncError,
    cloudAuthRequired,
    lastSyncedAt,
    lastPulledAt,
    pendingChanges,
    conflictHistory,
    localStorageStats,
    syncNow,
    forcePushAllLocalToCloud,
    forcePullFullFromCloud,
    residents,
    uploadedDocuments,
    currentTenant,
    canEditSettings,
  } = useBPMS();

  const [isBusy, setIsBusy] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmForceAction>(null);
  const [localLabel, setLocalLabel] = useState(deviceLabel);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (isSyncModalOpen) {
      setLocalLabel(deviceLabel);
      setConfirmAction(null);
    }
  }, [deviceLabel, isSyncModalOpen]);

  const pendingByTable = useMemo(() => {
    const map = new Map<string, { upserts: number; deletes: number }>();
    for (const item of pendingChanges) {
      const current = map.get(item.table) || { upserts: 0, deletes: 0 };
      if (item.action === 'delete') {
        current.deletes += 1;
      } else {
        current.upserts += 1;
      }
      map.set(item.table, current);
    }
    return Array.from(map.entries()).map(([table, counts]) => ({
      table,
      label: TABLE_LABELS[table] || table,
      ...counts,
    }));
  }, [pendingChanges]);

  const compressedMediaStats = useMemo(() => {
    let photos = residents.filter(
      (r) => r.photoUrl && r.photoUrl.startsWith('data:image/') && !r.photoUrl.startsWith('data:image/svg')
    ).length;
    if (
      currentTenant.logoUrl &&
      currentTenant.logoUrl.startsWith('data:image/') &&
      !currentTenant.logoUrl.startsWith('data:image/svg')
    ) {
      photos += 1;
    }
    return {
      photos,
      documents: uploadedDocuments.length,
    };
  }, [residents, uploadedDocuments.length, currentTenant.logoUrl]);

  if (!isSyncModalOpen || typeof document === 'undefined') return null;

  const isActivelySyncing = isBusy || cloudSyncStatus === 'syncing';

  const handleSyncNow = async () => {
    setFeedback(null);
    setIsBusy(true);
    try {
      const res = await syncNow(true);
      if (res.error) {
        setFeedback({ type: 'error', text: res.error });
      } else if (!res.configured) {
        setFeedback({
          type: 'error',
          text: 'Cloud sync is not configured on this server yet.',
        });
      } else {
        const parts: string[] = [];
        if (res.pushed > 0) parts.push(`pushed ${res.pushed} local change(s)`);
        if (res.pulled > 0) parts.push(`merged ${res.pulled} cloud update(s)`);
        if (res.conflictsResolved > 0) parts.push(`auto-merged ${res.conflictsResolved} conflict(s)`);
        setFeedback({
          type: 'success',
          text:
            parts.length > 0
              ? `Two-way sync complete: ${parts.join(', ')}.`
              : isMobileCloudOnly
                ? 'Mobile view is synced with the cloud database (0 KB saved on device).'
                : 'Local storage and cloud database are fully in sync.',
        });
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleExecuteForceAction = async () => {
    if (!confirmAction) return;
    setFeedback(null);
    setIsBusy(true);
    try {
      if (confirmAction === 'force_push') {
        const res = await forcePushAllLocalToCloud();
        if (res.error) {
          setFeedback({ type: 'error', text: res.error });
        } else {
          setFeedback({
            type: 'success',
            text: `Pushed ${res.pushed} local record(s) to the cloud database.`,
          });
        }
      } else if (confirmAction === 'force_pull') {
        const res = await forcePullFullFromCloud();
        if (res.error) {
          setFeedback({ type: 'error', text: res.error });
        } else {
          setFeedback({
            type: 'success',
            text:
              res.pulled > 0
                ? `Loaded ${res.pulled} live record(s) from the cloud database.`
                : isMobileCloudOnly
                  ? 'Mobile view is completely up to date with the cloud database (0 KB saved locally).'
                  : 'Full cloud check finished — local storage already has the latest records.',
          });
        }
      }
    } finally {
      setIsBusy(false);
      setConfirmAction(null);
    }
  };

  const handleSaveLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSettings) return;
    const cleaned = localLabel.trim() || 'Barangay Workstation';
    await setDeviceLabel(cleaned);
    setLocalLabel(cleaned);
    setFeedback({
      type: 'success',
      text: `Workstation labeled as "${cleaned}".`,
    });
  };

  const cloudStatusText = !isOnline
    ? isMobileCloudOnly
      ? 'Offline (Cloud Unavailable)'
      : 'Offline (Queued Locally)'
    : !cloudConfigured
      ? isMobileCloudOnly
        ? 'Cloud Not Configured'
        : 'Local-Only Mode'
      : cloudSyncStatus === 'syncing'
        ? 'Syncing...'
        : cloudSyncStatus === 'error'
          ? 'Sync Attention Needed'
          : pendingChanges.length > 0
            ? `Queued (${pendingChanges.length})`
            : cloudConnected
              ? isMobileCloudOnly
                ? 'Live Cloud Active'
                : 'Live Mirror Active'
              : 'Ready';

  return createPortal(
    <div
      onClick={() => {
        if (!isBusy) {
          setConfirmAction(null);
          setIsSyncModalOpen(false);
        }
      }}
      className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 md:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-[#F4F7FB] border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#233B63] flex items-center gap-2">
              <Database className="w-4 h-4 text-[#233B63] shrink-0" />
              <span>
                {isMobileCloudOnly
                  ? 'Mobile Cloud-Only Mode (Zero Local Storage)'
                  : 'Local-First Storage & Cloud Sync'}
              </span>
            </h3>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 mt-1">
              <span>
                {isMobileCloudOnly
                  ? 'No Local Storage Saved'
                  : localDbReady
                    ? 'IndexedDB Primary Active'
                    : 'Initializing Local DB'}
              </span>
              <span aria-hidden="true">·</span>
              <span className={isOnline ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                {isOnline ? 'Online' : isMobileCloudOnly ? 'Offline · Cloud Needed' : 'Offline · Local Only'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {isMobileCloudOnly
                  ? `${cloudRecordCount.toLocaleString()} synced cloud row(s) · 0 KB local`
                  : `${localStorageStats.totalRecords.toLocaleString()} local rows (${formatBytes(localStorageStats.usageBytes)})`}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              setConfirmAction(null);
              setIsSyncModalOpen(false);
            }}
            aria-label="Close storage and cloud sync dialog"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 md:p-1.5 bg-white md:bg-transparent border border-slate-200 md:border-transparent text-slate-700 md:text-slate-500 hover:text-slate-900 rounded-xl md:rounded-lg text-xs font-semibold shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span className="md:hidden">Close</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 text-xs text-slate-700 flex-1">
          {/* Feedback or Error Banner */}
          {(feedback || cloudSyncError) && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-2 ${
                feedback?.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              <div className="flex items-start gap-2">
                {feedback?.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                )}
                <span>{feedback?.text || cloudSyncError}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-[11px] font-semibold underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Auth Required Notice when Official Passwords Lock Cloud Writes */}
          {cloudAuthRequired && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-bold text-xs">Official Sign In Required to Mirror Changes</div>
                <p className="text-[11px] text-amber-900 leading-relaxed">
                  Local edits are safely queued on this device. Because official passwords are active for this barangay, sign in with your official account to resume automatic cloud sync.
                </p>
              </div>
            </div>
          )}

          {/* Force Push / Pull Confirmation Prompt */}
          {confirmAction ? (
            <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="text-xs font-bold text-slate-900">
                    {confirmAction === 'force_push'
                      ? 'Confirm Full Local Push to Cloud'
                      : 'Confirm Full Snapshot Pull from Cloud'}
                  </h4>
                  <p className="text-[11px] text-slate-700 leading-relaxed">
                    {confirmAction === 'force_push'
                      ? `This uploads all ${localStorageStats.totalRecords.toLocaleString()} local records (including compressed photos and documents) to the cloud database. Newer timestamps in the cloud are preserved by the latest-timestamp merge rule.`
                      : 'This pulls the complete cloud dataset and merges every record into local storage using the latest record timestamp. Newer local edits remain intact.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setConfirmAction(null)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleExecuteForceAction()}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#233B63] hover:bg-[#1a2d4c] disabled:opacity-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isBusy ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Running...
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      {confirmAction === 'force_push' ? 'Push All Local Records' : 'Pull Full Cloud Snapshot'}
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* 3-Column Storage & Sync Overview */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl border border-slate-200 bg-[#F8FAFC]">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                    <HardDrive className="w-3.5 h-3.5 text-[#233B63]" />
                    <span>{isMobileCloudOnly ? 'Device Local Storage' : 'Primary Local DB'}</span>
                  </div>
                  <div className="mt-1.5 text-base font-bold font-mono tabular-nums text-[#233B63]">
                    {isMobileCloudOnly ? '0 KB' : localStorageStats.totalRecords.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                    {isMobileCloudOnly
                      ? 'Never saved on mobile'
                      : `${formatBytes(localStorageStats.usageBytes)} · IndexedDB`}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 bg-[#F8FAFC]">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                    {cloudConfigured && isOnline ? (
                      <Cloud className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <CloudOff className="w-3.5 h-3.5 text-amber-700" />
                    )}
                    <span>{isMobileCloudOnly ? 'Cloud Source' : 'Cloud Database'}</span>
                  </div>
                  <div className="mt-1.5 text-xs font-bold text-[#233B63] leading-6">
                    {cloudStatusText}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                    {cloudConfigured
                      ? `${cloudRecordCount.toLocaleString()} cloud row(s)`
                      : 'Not configured'}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 bg-[#F8FAFC]">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                    <UploadCloud className="w-3.5 h-3.5 text-amber-600" />
                    <span>{isMobileCloudOnly ? 'Pending Session Edits' : 'Queued Local Edits'}</span>
                  </div>
                  <div className="mt-1.5 text-base font-bold font-mono tabular-nums text-slate-900">
                    {pendingChanges.length}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                    {compressedMediaStats.photos} photo(s) · {compressedMediaStats.documents} doc(s)
                  </div>
                </div>
              </div>

              {/* Sync Controls & Timestamps */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-[#233B63]">
                      {isMobileCloudOnly
                        ? 'Live Cloud-Only Data Feed'
                        : 'Automatic Two-Way Real-Time Mirror'}
                    </h4>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                      <span>Last sync: {formatTimestamp(lastSyncedAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Last pull: {formatTimestamp(lastPulledAt)}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isActivelySyncing || !isOnline}
                    onClick={() => void handleSyncNow()}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-[#233B63] hover:bg-[#1a2d4c] disabled:opacity-50 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isActivelySyncing ? 'animate-spin' : ''}`} />
                    <span>{isActivelySyncing ? 'Syncing...' : isMobileCloudOnly ? 'Refresh Cloud' : 'Sync Now'}</span>
                  </button>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span>
                      {isMobileCloudOnly ? (
                        <>
                          Mobile Policy: <strong className="text-[#233B63]">Synced Cloud Data Only (Zero Local Storage)</strong>
                        </>
                      ) : (
                        <>
                          Conflict Rule: <strong className="text-[#233B63]">Latest Record Timestamp (Automatic Merge)</strong>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isMobileCloudOnly && (
                      <button
                        type="button"
                        disabled={isActivelySyncing || !isOnline || !cloudConfigured}
                        onClick={() => setConfirmAction('force_push')}
                        className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <UploadCloud className="w-3.5 h-3.5" />
                        Push All Local
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isActivelySyncing || !isOnline || !cloudConfigured}
                      onClick={() => setConfirmAction('force_pull')}
                      className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <DownloadCloud className="w-3.5 h-3.5" />
                      Pull Full Cloud
                    </button>
                  </div>
                </div>
              </div>

              {/* Pending Changes Queue Breakdown (only when items are waiting) */}
              {pendingByTable.length > 0 && (
                <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-[#233B63]">
                      Queued Changes Waiting for Cloud Mirror
                    </h4>
                    <span className="font-mono tabular-nums text-[11px] text-amber-700 font-semibold">
                      {pendingChanges.length} item(s)
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
                    {pendingByTable.map((entry) => (
                      <div
                        key={entry.table}
                        className="flex items-center justify-between text-xs py-1 border-b border-slate-100 last:border-0"
                      >
                        <span className="text-slate-700 font-medium">{entry.label}</span>
                        <span className="font-mono tabular-nums text-[11px] text-slate-600">
                          {entry.upserts > 0 ? `+${entry.upserts} upd` : ''}
                          {entry.upserts > 0 && entry.deletes > 0 ? ' · ' : ''}
                          {entry.deletes > 0 ? `-${entry.deletes} del` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Workstation Identity */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-[#233B63] flex items-center gap-1.5">
                    <Monitor className="w-3.5 h-3.5" />
                    <span>This Workstation</span>
                  </h4>
                  <span className="font-mono text-[10px] text-slate-400 truncate max-w-[180px]" title={deviceId}>
                    ID: {deviceId}
                  </span>
                </div>
                {canEditSettings ? (
                  <form onSubmit={(e) => void handleSaveLabel(e)} className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={localLabel}
                      onChange={(e) => setLocalLabel(e.target.value)}
                      placeholder="e.g., Secretary Desk PC or Captain Laptop"
                      className="flex-1 px-3 py-2 text-xs bg-[#F4F7FB] border border-slate-200 rounded-lg focus:bg-white focus:outline-blue-500"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Save Label
                    </button>
                  </form>
                ) : (
                  <div className="px-3 py-2 text-xs bg-[#F4F7FB] border border-slate-200 rounded-lg text-slate-700 flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#233B63]">{deviceLabel}</span>
                    <span className="text-[11px] text-slate-500">View-only on mobile</span>
                  </div>
                )}
              </div>

              {/* Recent Automatic Conflict Merges */}
              {conflictHistory.length > 0 && (
                <div className="border border-slate-200 rounded-xl p-4 space-y-2">
                  <h4 className="text-xs font-bold text-[#233B63]">
                    Recent Automatic Timestamp Merges ({conflictHistory.length})
                  </h4>
                  <div className="max-h-32 overflow-y-auto divide-y divide-slate-100 text-[11px]">
                    {conflictHistory.slice(0, 8).map((c) => (
                      <div key={c.id} className="py-1.5 flex items-center justify-between gap-2">
                        <span className="text-slate-700">{c.summary}</span>
                        <span className="font-mono tabular-nums text-slate-400 shrink-0">
                          {formatTimestamp(c.resolvedAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-[#F8FAFC] border-t border-slate-200 flex items-center justify-between gap-3 text-[11px] text-slate-500 shrink-0">
          <span className="flex items-center gap-1.5">
            {isOnline && cloudConfigured ? (
              <Cloud className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            ) : (
              <HardDrive className="w-3.5 h-3.5 text-[#233B63] shrink-0" />
            )}
            <span>
              {isMobileCloudOnly
                ? 'Mobile Cloud-Only Mode: Only live synced cloud records are loaded in memory.'
                : 'All edits save locally first and sync automatically to the cloud when changes are made.'}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setIsSyncModalOpen(false)}
            className="px-3 py-1.5 font-semibold text-slate-700 hover:text-slate-900 cursor-pointer shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
