import React, { useEffect, useRef, useState } from 'react';
import {
  FileText,
  Scale,
  Users,
  ShieldCheck,
  Plus,
  FileCheck2,
  Store,
  HeartPulse,
  HandHeart,
  CloudLightning,
  ShieldAlert,
  Radio,
  Calendar,
  FolderOpen,
  UserCog,
  Activity,
  Home,
  Power,
  CloudUpload,
  HardDriveDownload,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';

interface SummaryCardConfig {
  id: string;
  moduleId: string;
  label: string;
  value: string;
  subtext: string;
  bgClass: string;
  labelClass: string;
  valueClass: string;
  subtextClass: string;
  iconBoxClass: string;
  icon: React.ReactNode;
}

export const CaptainDashboard: React.FC = () => {
  const {
    currentTenant,
    currentUser,
    allUsers,
    residents,
    households,
    serviceRequests,
    businesses,
    blotter,
    luponCases,
    dispatches,
    evacuationCenters,
    reliefDistributions,
    healthPrograms,
    healthConsultations,
    socialPrograms,
    ayudaBeneficiaries,
    calendarEvents,
    auditLogs,
    purchaseRequests,
    vouchers,
    setActiveModule,
    canAccessModule,
    canAddRecords,
    syncNow,
    exportDatabaseBackup,
    signOut,
  } = useBPMS();

  // Management tile accordion states - all start closed
  const [openTile, setOpenTile] = useState<string>('');

  // Keep latest backup serializer reference so post-sync hydrated state is captured
  const exportBackupRef = useRef(exportDatabaseBackup);
  useEffect(() => {
    exportBackupRef.current = exportDatabaseBackup;
  }, [exportDatabaseBackup]);

  // Punong Barangay one-click End-of-Day sequence state
  type EodStepStatus = 'pending' | 'active' | 'done' | 'warning';
  const [eodRunning, setEodRunning] = useState(false);
  const [eodAwaitingIosConfirm, setEodAwaitingIosConfirm] = useState(false);
  const [eodSigningOut, setEodSigningOut] = useState(false);
  const eodBackupPayloadRef = useRef<{ jsonStr: string; filename: string } | null>(null);
  const [eodState, setEodState] = useState<{
    syncStatus: EodStepStatus;
    syncMessage: string;
    backupStatus: EodStepStatus;
    backupMessage: string;
    exitStatus: EodStepStatus;
    exitMessage: string;
  }>({
    syncStatus: 'pending',
    syncMessage: 'Waiting to start...',
    backupStatus: 'pending',
    backupMessage: 'Waiting for cloud sync...',
    exitStatus: 'pending',
    exitMessage: 'Waiting for backup...',
  });

  const isPunongBarangay = currentUser.role === 'punong_barangay';

  const isIosBrowserDevice = (): boolean => {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    return (
      /iPhone|iPad|iPod/i.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    );
  };

  const triggerJsonBackupDownload = (jsonStr: string, filename: string) => {
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const handleCompleteIosEodSignOut = async () => {
    if (eodSigningOut) return;
    setEodSigningOut(true);
    setEodState((prev) => ({
      ...prev,
      exitStatus: 'active',
      exitMessage: 'Securing session and returning to main log-in screen...',
    }));
    eodBackupPayloadRef.current = null;
    try {
      await signOut('manual');
    } finally {
      setEodSigningOut(false);
      setEodAwaitingIosConfirm(false);
      setEodRunning(false);
    }
  };

  const handleEndOfDaySequence = async () => {
    if (eodRunning) return;
    setEodRunning(true);
    setEodAwaitingIosConfirm(false);
    eodBackupPayloadRef.current = null;
    setEodState({
      syncStatus: 'active',
      syncMessage: 'Syncing barangay records with cloud database...',
      backupStatus: 'pending',
      backupMessage: 'Queued after cloud sync',
      exitStatus: 'pending',
      exitMessage: 'Queued after backup download',
    });

    // Step 1: Sync to Cloud
    let syncStepStatus: EodStepStatus = 'done';
    let syncStepMessage = 'Local and cloud records are fully in sync.';
    try {
      const syncResult = await syncNow(true);
      if (syncResult.ok) {
        if (syncResult.pushed > 0 || syncResult.pulled > 0) {
          syncStepMessage = `Cloud sync complete (${syncResult.pushed} pushed, ${syncResult.pulled} pulled).`;
        } else {
          syncStepMessage = 'Cloud database is completely up to date.';
        }
      } else {
        syncStepStatus = 'warning';
        syncStepMessage = syncResult.error
          ? `Cloud sync paused (${syncResult.error}) — continuing with local backup.`
          : 'Cloud sync unavailable right now — continuing with local backup.';
      }
    } catch {
      syncStepStatus = 'warning';
      syncStepMessage = 'Cloud sync could not be reached — continuing with local backup.';
    }

    setEodState((prev) => ({
      ...prev,
      syncStatus: syncStepStatus,
      syncMessage: syncStepMessage,
      backupStatus: 'active',
      backupMessage: 'Preparing complete BPMS database backup...',
    }));

    // Wait briefly so any remote updates pulled during sync commit to React state before serializing backup
    await new Promise((resolve) => window.setTimeout(resolve, 400));

    // Step 2: Save Complete Database Backup
    let backupStepStatus: EodStepStatus = 'done';
    let backupStepMessage = 'Complete database backup downloaded.';
    try {
      const jsonStr = exportBackupRef.current();
      const now = new Date();
      const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`;
      const localTime = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
      const safeName = (currentTenant.name || 'Barangay')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '');
      const filename = `${safeName || 'Barangay'}_EOD_Database_Backup_${localDate}_${localTime}.json`;

      eodBackupPayloadRef.current = { jsonStr, filename };
      triggerJsonBackupDownload(jsonStr, filename);

      backupStepMessage = `Saved backup file: ${filename}`;
    } catch {
      backupStepStatus = 'warning';
      backupStepMessage = 'Could not trigger browser download automatically.';
    }

    // On iPhone / iPad browsers, iOS shows a native "Download?" confirmation sheet.
    // Pause before sign-out so the Punong Barangay can tap Download first, then tap Complete Sign-Out.
    if (isIosBrowserDevice()) {
      setEodState((prev) => ({
        ...prev,
        backupStatus: backupStepStatus,
        backupMessage: backupStepMessage,
        exitStatus: 'pending',
        exitMessage: 'Tap "Download" in the iOS prompt to save your backup, then tap Complete Sign-Out below.',
      }));
      setEodAwaitingIosConfirm(true);
      return;
    }

    setEodState((prev) => ({
      ...prev,
      backupStatus: backupStepStatus,
      backupMessage: backupStepMessage,
      exitStatus: 'active',
      exitMessage: 'Securing session and returning to main log-in screen...',
    }));

    // Allow desktop/Android browser time to finalize the file download before signing out
    await new Promise((resolve) => window.setTimeout(resolve, 1100));

    // Step 3: Exit to Main Log-in Screen
    setEodState((prev) => ({
      ...prev,
      exitStatus: 'done',
      exitMessage: 'Signed out cleanly.',
    }));
    eodBackupPayloadRef.current = null;

    try {
      await signOut('manual');
    } finally {
      setEodRunning(false);
    }
  };

  // Live module access permissions for the currently signed-in user
  const canViewResidents = canAccessModule('residents');
  const canViewHouseholds = canAccessModule('households');
  const canViewFrontline = canAccessModule('frontline');
  const canViewBusinesses = canAccessModule('businesses');
  const canViewBlotter = canAccessModule('blotter');
  const canViewLupon = canAccessModule('lupon');
  const canViewTanod = canAccessModule('tanod');
  const canViewDrrm = canAccessModule('drrm');
  const canViewHealth = canAccessModule('health');
  const canViewAyuda = canAccessModule('ayuda');
  const canViewCalendar = canAccessModule('calendar');
  const canViewDocuments = canAccessModule('documents');
  const canViewUsers = canAccessModule('users');
  const canViewAudit = canAccessModule('audit');
  const canViewProcurement = canAccessModule('procurement');
  const canViewTreasury = canAccessModule('treasury');

  // Executive Action Center is strictly restricted to executive signatories with approval module access
  const isExecutiveSignatory =
    currentUser.role === 'punong_barangay' || currentUser.role === 'barangay_secretary';
  const showExecutiveActionCenter =
    isExecutiveSignatory && (canViewFrontline || canViewProcurement || canViewTreasury);

  // Live computations from persisted records
  const pendingClearances = canViewFrontline
    ? serviceRequests.filter((r) => r.status === 'pending_approval')
    : [];
  const pendingPrs = canViewProcurement
    ? purchaseRequests.filter((p) => p.status === 'funds_certified' && !p.captainApproved)
    : [];
  const pendingDvs = canViewTreasury ? vouchers.filter((v) => !v.captainApproved) : [];

  const activeBusinessesCount = businesses.filter((b) => b.permitStatus === 'Active').length;
  const activeMediationCases = luponCases.filter((l) => l.stage === 'mediation');
  const openBlotters = blotter.filter(
    (b) => b.status === 'intake' || b.status === 'in_investigation'
  );
  const activeDispatches = dispatches.filter((d) => d.status === 'Ongoing');
  const pendingAyuda = ayudaBeneficiaries.filter(
    (b) => b.status === 'Pending Verification' || b.status === 'Approved'
  );
  const openEvacCenters = evacuationCenters.filter(
    (c) => c.status === 'Active' || c.status === 'Standby'
  );
  const issuedDocumentsCount = serviceRequests.filter((r) => r.status === 'issued').length;
  const tenantUsersCount = allUsers.filter((u) => u.tenantId === currentTenant.id).length;

  // Primary Header CTA tailored strictly to what this user can access
  const primaryAction: { label: string; moduleId: string } | null = canViewFrontline
    ? { label: 'New Service Request', moduleId: 'frontline' }
    : canViewHealth
    ? { label: 'Log Patient Consultation', moduleId: 'health' }
    : canViewLupon
    ? { label: 'Record Lupon Case', moduleId: 'lupon' }
    : canViewBlotter
    ? { label: 'Record New Incident', moduleId: 'blotter' }
    : canViewTanod
    ? { label: 'Log Tanod Dispatch', moduleId: 'tanod' }
    : canViewAyuda
    ? { label: 'Enroll Beneficiary', moduleId: 'ayuda' }
    : canViewDrrm
    ? { label: 'Issue Relief Package', moduleId: 'drrm' }
    : canViewUsers
    ? { label: 'Manage Users & Roles', moduleId: 'users' }
    : canViewCalendar
    ? { label: 'Schedule Event', moduleId: 'calendar' }
    : null;

  // Build role-relevant Overview Summary cards (ONLY for modules this user can access)
  const cardByModule: Record<string, SummaryCardConfig> = {
    frontline: {
      id: 'frontline',
      moduleId: 'frontline',
      label: 'Frontline Services',
      value: `${serviceRequests.length} Issuances`,
      subtext: `${pendingClearances.length} Pending Approval · Clearance & Certificate Issuance`,
      bgClass: 'bg-[#E5EFFB] border-[#C7DCF8]',
      labelClass: 'text-slate-600',
      valueClass: 'text-[#233B63]',
      subtextClass: 'text-blue-700',
      iconBoxClass: 'border-blue-200 text-[#233B63]',
      icon: <FileCheck2 className="w-5 h-5" />,
    },
    businesses: {
      id: 'businesses',
      moduleId: 'businesses',
      label: 'Business Permits',
      value: `${businesses.length} Establishments`,
      subtext: `${activeBusinessesCount} Active · Business Profile & Permit Management`,
      bgClass: 'bg-[#FFF2CE] border-[#FEE398]',
      labelClass: 'text-amber-900',
      valueClass: 'text-amber-950',
      subtextClass: 'text-amber-800',
      iconBoxClass: 'border-amber-200 text-amber-800',
      icon: <Store className="w-5 h-5" />,
    },
    lupon: {
      id: 'lupon',
      moduleId: 'lupon',
      label: 'Lupon / KP Cases',
      value: `${luponCases.length} Dockets`,
      subtext: `${activeMediationCases.length} Active Mediation · Katarungang Pambarangay`,
      bgClass: 'bg-[#DDF3EC] border-[#BBE7D7]',
      labelClass: 'text-teal-900',
      valueClass: 'text-teal-950',
      subtextClass: 'text-teal-800',
      iconBoxClass: 'border-teal-200 text-teal-800',
      icon: <Scale className="w-5 h-5" />,
    },
    residents: {
      id: 'residents',
      moduleId: 'residents',
      label: 'Registry of Inhabitants (RBI)',
      value: `${residents.length} Residents`,
      subtext: `Across ${households.length} Households`,
      bgClass: 'bg-[#EEE8FA] border-[#DCD1F5]',
      labelClass: 'text-purple-900',
      valueClass: 'text-purple-950',
      subtextClass: 'text-purple-800',
      iconBoxClass: 'border-purple-200 text-purple-800',
      icon: <Users className="w-5 h-5" />,
    },
    households: {
      id: 'households',
      moduleId: 'households',
      label: 'Household & Census',
      value: `${households.length} Households`,
      subtext: 'Verified Barangay Housing Units',
      bgClass: 'bg-[#EEE8FA] border-[#DCD1F5]',
      labelClass: 'text-purple-900',
      valueClass: 'text-purple-950',
      subtextClass: 'text-purple-800',
      iconBoxClass: 'border-purple-200 text-purple-800',
      icon: <Home className="w-5 h-5" />,
    },
    health: {
      id: 'health',
      moduleId: 'health',
      label: 'Health & Community',
      value: `${healthConsultations.length} Consultations`,
      subtext: `${healthPrograms.length} Active Health & Outreach Programs`,
      bgClass: 'bg-[#FDECEF] border-[#F8CDD6]',
      labelClass: 'text-rose-900',
      valueClass: 'text-rose-950',
      subtextClass: 'text-rose-700',
      iconBoxClass: 'border-rose-200 text-rose-700',
      icon: <HeartPulse className="w-5 h-5" />,
    },
    ayuda: {
      id: 'ayuda',
      moduleId: 'ayuda',
      label: 'Ayuda & Social Assistance',
      value: `${ayudaBeneficiaries.length} Beneficiaries`,
      subtext: `${pendingAyuda.length} Pending Action · ${socialPrograms.length} Programs`,
      bgClass: 'bg-[#FFF2CE] border-[#FEE398]',
      labelClass: 'text-amber-900',
      valueClass: 'text-amber-950',
      subtextClass: 'text-amber-800',
      iconBoxClass: 'border-amber-200 text-amber-800',
      icon: <HandHeart className="w-5 h-5" />,
    },
    drrm: {
      id: 'drrm',
      moduleId: 'drrm',
      label: 'Disaster DRRM',
      value: `${reliefDistributions.length} Relief Packs`,
      subtext: `${evacuationCenters.length} Evacuation Centers (${openEvacCenters.length} Ready/Active)`,
      bgClass: 'bg-[#E5EFFB] border-[#C7DCF8]',
      labelClass: 'text-blue-900',
      valueClass: 'text-[#233B63]',
      subtextClass: 'text-blue-700',
      iconBoxClass: 'border-blue-200 text-blue-700',
      icon: <CloudLightning className="w-5 h-5" />,
    },
    blotter: {
      id: 'blotter',
      moduleId: 'blotter',
      label: 'Blotter & Incidents',
      value: `${blotter.length} Entries`,
      subtext: `${openBlotters.length} Active Intake / Investigation`,
      bgClass: 'bg-[#FDECEF] border-[#F8CDD6]',
      labelClass: 'text-rose-900',
      valueClass: 'text-rose-950',
      subtextClass: 'text-rose-700',
      iconBoxClass: 'border-rose-200 text-rose-700',
      icon: <ShieldAlert className="w-5 h-5" />,
    },
    tanod: {
      id: 'tanod',
      moduleId: 'tanod',
      label: 'Peace & Order / Tanod',
      value: `${dispatches.length} Dispatches`,
      subtext: `${activeDispatches.length} Active Patrols / Responding`,
      bgClass: 'bg-[#DDF3EC] border-[#BBE7D7]',
      labelClass: 'text-teal-900',
      valueClass: 'text-teal-950',
      subtextClass: 'text-teal-800',
      iconBoxClass: 'border-teal-200 text-teal-800',
      icon: <Radio className="w-5 h-5" />,
    },
    calendar: {
      id: 'calendar',
      moduleId: 'calendar',
      label: 'Calendar & Scheduling',
      value: `${calendarEvents.length} Events`,
      subtext: 'Hearings, Sessions & Community Programs',
      bgClass: 'bg-[#DDF3EC] border-[#BBE7D7]',
      labelClass: 'text-teal-900',
      valueClass: 'text-teal-950',
      subtextClass: 'text-teal-800',
      iconBoxClass: 'border-teal-200 text-teal-800',
      icon: <Calendar className="w-5 h-5" />,
    },
    documents: {
      id: 'documents',
      moduleId: 'documents',
      label: 'Records & Documents',
      value: `${issuedDocumentsCount} Archived`,
      subtext: 'Official Barangay Clearances & Repository',
      bgClass: 'bg-[#EEE8FA] border-[#DCD1F5]',
      labelClass: 'text-purple-900',
      valueClass: 'text-purple-950',
      subtextClass: 'text-purple-800',
      iconBoxClass: 'border-purple-200 text-purple-800',
      icon: <FolderOpen className="w-5 h-5" />,
    },
    users: {
      id: 'users',
      moduleId: 'users',
      label: 'User Roles & Access',
      value: `${tenantUsersCount} Accounts`,
      subtext: 'Active Barangay Officials & Staff',
      bgClass: 'bg-[#E5EFFB] border-[#C7DCF8]',
      labelClass: 'text-blue-900',
      valueClass: 'text-[#233B63]',
      subtextClass: 'text-blue-700',
      iconBoxClass: 'border-blue-200 text-[#233B63]',
      icon: <UserCog className="w-5 h-5" />,
    },
    audit: {
      id: 'audit',
      moduleId: 'audit',
      label: 'Audit Trail & Compliance',
      value: `${auditLogs.length} Events`,
      subtext: 'System State-Change Accountability Ledger',
      bgClass: 'bg-[#FFF2CE] border-[#FEE398]',
      labelClass: 'text-amber-900',
      valueClass: 'text-amber-950',
      subtextClass: 'text-amber-800',
      iconBoxClass: 'border-amber-200 text-amber-800',
      icon: <Activity className="w-5 h-5" />,
    },
  };

  // Prioritize overview cards by role focus while strictly checking canAccessModule()
  const preferredOrder: string[] =
    currentUser.role === 'punong_barangay' || currentUser.role === 'barangay_secretary'
      ? ['frontline', 'businesses', 'lupon', 'residents', 'health', 'ayuda', 'blotter', 'drrm', 'tanod', 'calendar', 'documents', 'audit']
      : currentUser.role === 'health_worker'
      ? ['health', 'ayuda', 'drrm', 'residents', 'households', 'calendar']
      : currentUser.role === 'tanod_patrol'
      ? ['tanod', 'blotter', 'drrm', 'residents', 'calendar']
      : currentUser.role === 'lupon_member'
      ? ['lupon', 'blotter', 'residents', 'calendar', 'documents']
      : currentUser.role === 'system_admin'
      ? ['users', 'audit', 'documents']
      : [
          'frontline',
          'businesses',
          'health',
          'ayuda',
          'drrm',
          'lupon',
          'blotter',
          'tanod',
          'residents',
          'households',
          'calendar',
          'documents',
          'users',
          'audit',
        ];

  const visibleSummaryCards: SummaryCardConfig[] = [];
  for (const modId of preferredOrder) {
    if (visibleSummaryCards.length >= 4) break;
    if (modId === 'households' && canViewResidents) continue;
    if (canAccessModule(modId) && cardByModule[modId]) {
      visibleSummaryCards.push(cardByModule[modId]);
    }
  }

  const summaryGridClass =
    visibleSummaryCards.length === 1
      ? 'grid-cols-1'
      : visibleSummaryCards.length === 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : visibleSummaryCards.length === 3
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';

  // Determine which Management Tiles are relevant & permitted for this user (max 4 focused tiles)
  const tileOrder: string[] =
    currentUser.role === 'health_worker'
      ? ['health', 'ayuda', 'drrm', 'calendar']
      : currentUser.role === 'tanod_patrol'
      ? ['tanod', 'blotter', 'drrm', 'calendar']
      : currentUser.role === 'lupon_member'
      ? ['blotter', 'lupon', 'calendar']
      : currentUser.role === 'barangay_kagawad'
      ? ['ayuda', 'drrm', 'calendar']
      : currentUser.role === 'system_admin'
      ? ['governance']
      : ['blotter', 'lupon', 'health', 'ayuda', 'tanod', 'drrm', 'calendar', 'governance'];

  const visibleTileIds: string[] = [];
  for (const tileId of tileOrder) {
    if (visibleTileIds.length >= 4) break;
    if (tileId === 'lupon' && canViewLupon) visibleTileIds.push(tileId);
    else if (tileId === 'health' && canViewHealth) visibleTileIds.push(tileId);
    else if (tileId === 'ayuda' && canViewAyuda) visibleTileIds.push(tileId);
    else if (tileId === 'blotter' && canViewBlotter) visibleTileIds.push(tileId);
    else if (tileId === 'tanod' && canViewTanod) visibleTileIds.push(tileId);
    else if (tileId === 'drrm' && canViewDrrm) visibleTileIds.push(tileId);
    else if (tileId === 'calendar' && canViewCalendar) visibleTileIds.push(tileId);
    else if (
      tileId === 'governance' &&
      (canViewUsers || canViewAudit) &&
      (currentUser.role === 'system_admin' || visibleTileIds.length === 0)
    ) {
      visibleTileIds.push(tileId);
    }
  }

  const toggleTile = (id: string) => setOpenTile((prev) => (prev === id ? '' : id));

  return (
    <div className="space-y-6">
      {/* Top Banner & Official Designation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 lg:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-blue-700 uppercase tracking-wider">MAIN DASHBOARD</span>
          </div>
          <h1 className="text-xl lg:text-2xl font-extrabold text-[#233B63] mt-0.5">
            Welcome back, {currentUser.name}
          </h1>
          <p className="text-xs text-[#697586] mt-0.5">
            Role: <strong className="text-slate-700">{currentUser.designation}</strong>
          </p>
        </div>

        {isPunongBarangay ? (
          <div className="flex items-center shrink-0">
            <button
              type="button"
              disabled={eodRunning}
              onClick={() => void handleEndOfDaySequence()}
              className="w-full sm:w-auto flex items-center justify-center gap-3 px-5 py-3.5 bg-[#233B63] hover:bg-[#1a2d4c] disabled:opacity-70 text-white rounded-2xl shadow-md hover:shadow-lg transition-all cursor-pointer border border-[#1a2d4c]"
            >
              <span className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                {eodRunning ? (
                  <Loader2 className="w-5 h-5 animate-spin text-amber-300" />
                ) : (
                  <Power className="w-5 h-5 text-amber-300" />
                )}
              </span>
              <span className="text-left leading-tight">
                <span className="block text-sm lg:text-base font-extrabold tracking-tight">
                  END OF DAY: Sync &gt; Back-up &gt; Exit
                </span>
                <span className="block text-[11px] font-medium text-blue-100/90 mt-0.5">
                  One-click cloud sync, full database backup &amp; secure sign-out
                </span>
              </span>
            </button>
          </div>
        ) : (
          canAddRecords &&
          primaryAction && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveModule(primaryAction.moduleId)}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{primaryAction.label}</span>
              </button>
            </div>
          )
        )}
      </div>

      {/* END OF DAY AUTOMATED PROGRESS MODAL (PUNONG BARANGAY) */}
      {eodRunning && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="p-4 bg-[#233B63] text-white flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <Power className="w-5 h-5 text-amber-300" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold tracking-tight">
                  End of Day Routine in Progress
                </h3>
                <p className="text-[11px] text-blue-100 mt-0.5">
                  Please wait while your barangay data is synced, backed up, and locked.
                </p>
              </div>
            </div>

            <div className="p-4 space-y-3 text-xs">
              {/* Step 1: Cloud Sync */}
              <div className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                <div className="mt-0.5 shrink-0">
                  {eodState.syncStatus === 'active' ? (
                    <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                  ) : eodState.syncStatus === 'done' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : eodState.syncStatus === 'warning' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                  ) : (
                    <CloudUpload className="w-4 h-4 text-slate-400" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-[#233B63]">1. Sync to Cloud</div>
                  <div className="text-[11px] text-slate-600 mt-0.5 break-words">
                    {eodState.syncMessage}
                  </div>
                </div>
              </div>

              {/* Step 2: Database Back-up */}
              <div className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                <div className="mt-0.5 shrink-0">
                  {eodState.backupStatus === 'active' ? (
                    <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                  ) : eodState.backupStatus === 'done' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : eodState.backupStatus === 'warning' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                  ) : (
                    <HardDriveDownload className="w-4 h-4 text-slate-400" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-[#233B63]">2. Save Complete Database Back-up</div>
                  <div className="text-[11px] text-slate-600 mt-0.5 break-all">
                    {eodState.backupMessage}
                  </div>
                </div>
              </div>

              {/* Step 3: Exit to Log-in */}
              <div className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                <div className="mt-0.5 shrink-0">
                  {eodState.exitStatus === 'active' ? (
                    <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                  ) : eodState.exitStatus === 'done' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <LogOut className="w-4 h-4 text-slate-400" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-[#233B63]">3. Exit to Main Log-in Screen</div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    {eodState.exitMessage}
                  </div>
                </div>
              </div>

              {/* iPhone / iPad confirmation controls so iOS Safari Download sheet is not cut short */}
              {eodAwaitingIosConfirm && (
                <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2">
                  {eodBackupPayloadRef.current && (
                    <button
                      type="button"
                      disabled={eodSigningOut}
                      onClick={() => {
                        if (eodBackupPayloadRef.current) {
                          triggerJsonBackupDownload(
                            eodBackupPayloadRef.current.jsonStr,
                            eodBackupPayloadRef.current.filename
                          );
                        }
                      }}
                      className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <HardDriveDownload className="w-3.5 h-3.5" />
                      Download Again
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={eodSigningOut}
                    onClick={() => void handleCompleteIosEodSignOut()}
                    className="px-4 py-2 bg-[#233B63] hover:bg-[#1a2d4c] disabled:opacity-70 text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                  >
                    {eodSigningOut ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <LogOut className="w-3.5 h-3.5" />
                    )}
                    Complete Sign-Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* OVERVIEW SUMMARY - Strictly scoped to modules the current user can access */}
      {visibleSummaryCards.length > 0 && (
        <div>
          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-slate-400" /> OVERVIEW SUMMARY
          </div>

          <div className={`grid ${summaryGridClass} gap-3 lg:gap-4`}>
            {visibleSummaryCards.map((card) => (
              <div
                key={card.id}
                onClick={() => setActiveModule(card.moduleId)}
                className={`p-4 rounded-2xl border shadow-xs cursor-pointer hover:shadow-md transition-all group ${card.bgClass}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className={`text-xs font-medium ${card.labelClass}`}>{card.label}</span>
                    <div className={`text-xl lg:text-2xl font-extrabold tabular-nums mt-1 tracking-tight ${card.valueClass}`}>
                      {card.value}
                    </div>
                    <div className={`text-[11px] font-medium mt-1 leading-snug ${card.subtextClass}`}>
                      {card.subtext}
                    </div>
                  </div>
                  <div
                    className={`w-9 h-9 rounded-xl bg-white/70 border flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform ${card.iconBoxClass}`}
                  >
                    {card.icon}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* EXECUTIVE ACTION CENTER — Strictly restricted to authorized executive signatories */}
      {showExecutiveActionCenter && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 lg:p-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-md bg-amber-100 text-amber-800 flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-bold text-[#233B63]">
                Executive Action Center: Immediate Approvals Required
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              Pending user decisions:{' '}
              <strong>{pendingClearances.length + pendingPrs.length + pendingDvs.length}</strong>
            </span>
          </div>

          <div className="divide-y divide-slate-100 mt-3">
            {pendingClearances.length === 0 && pendingPrs.length === 0 && pendingDvs.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                {canViewProcurement || canViewTreasury
                  ? '✓ All frontline clearances, purchase requests, and disbursement vouchers are up to date!'
                  : '✓ All frontline clearances are up to date!'}
              </div>
            ) : (
              <>
                {/* Clearances awaiting approval */}
                {pendingClearances.map((req) => (
                  <div
                    key={req.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 uppercase">
                          Clearance
                        </span>
                        <span className="font-mono text-xs font-bold text-slate-800">
                          {req.referenceNumber}
                        </span>
                        <span className="text-xs font-semibold text-slate-700">{req.applicantName}</span>
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        {req.certificateType.replace(/_/g, ' ').toUpperCase()} · Purpose: {req.purpose}
                      </div>
                      {req.isExempted ? (
                        <div className="text-[11px] text-emerald-700 font-medium mt-0.5">
                          Free Fee Exemption Basis: {req.exemptionLegalBasis}
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          Paid ₱{req.feeAmount}.00 · Official Receipt: <strong>{req.receiptNumber}</strong>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveModule('frontline')}
                        className="px-3 py-1 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 font-medium hover:bg-blue-50 transition-colors shrink-0 cursor-pointer"
                      >
                        Open Case
                      </button>
                    </div>
                  </div>
                ))}

                {/* Purchase Requests awaiting approval */}
                {pendingPrs.map((pr) => (
                  <div
                    key={pr.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 uppercase">
                          Procurement
                        </span>
                        <span className="font-mono text-xs font-bold text-slate-800">{pr.prNumber}</span>
                        <span className="text-xs font-semibold text-slate-700">{pr.requestingOffice}</span>
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        {pr.itemDescription} · Est. Cost:{' '}
                        <strong>₱{pr.estimatedCost.toLocaleString()}</strong>
                      </div>
                      <div className="text-[11px] text-teal-700 font-medium mt-0.5">
                        ✓ Funds Certified Available by Treasurer
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveModule('procurement')}
                        className="px-3 py-1 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 font-medium hover:bg-blue-50 transition-colors shrink-0 cursor-pointer"
                      >
                        Open Case
                      </button>
                    </div>
                  </div>
                ))}

                {/* Disbursement Vouchers awaiting approval */}
                {pendingDvs.map((dv) => (
                  <div
                    key={dv.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800 uppercase">
                          Disbursement
                        </span>
                        <span className="font-mono text-xs font-bold text-slate-800">{dv.dvNumber}</span>
                        <span className="text-xs font-semibold text-slate-700">Payee: {dv.payee}</span>
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        {dv.particulars} · Amount:{' '}
                        <strong>₱{dv.amount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}</strong>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveModule('treasury')}
                        className="px-3 py-1 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 font-medium hover:bg-blue-50 transition-colors shrink-0 cursor-pointer"
                      >
                        Open Case
                      </button>
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      )}

      {/* ROLE-RELEVANT MANAGEMENT TILES */}
      {visibleTileIds.length > 0 && (
        <div className="space-y-3">
          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-slate-400" /> MANAGEMENT TILES
          </div>

          {visibleTileIds.map((tileId) => {
            if (tileId === 'lupon') {
              return (
                <div
                  key="lupon"
                  className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs"
                >
                  <div
                    onClick={() => toggleTile('lupon')}
                    className="p-4 flex items-center justify-between cursor-pointer hover:bg-slate-50/70 transition-colors gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-[#EEE8FA] border border-[#DCD1F5] flex items-center justify-center text-purple-900 font-bold shrink-0">
                        <Scale className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#233B63]">
                          Lupon Tagapamayapa Mediation Dockets
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          • {activeMediationCases.length} Active 15-day statutory mediation case(s) ·{' '}
                          {luponCases.length} total docket(s)
                        </div>
                      </div>
                    </div>
                    <span className="text-slate-400 text-xs font-mono shrink-0">
                      {openTile === 'lupon' ? '[ ^ ]' : '[ v ]'}
                    </span>
                  </div>

                  {openTile === 'lupon' && (
                    <div className="px-4 pb-4 pt-1 border-t border-slate-100 bg-white">
                      {luponCases.length === 0 ? (
                        <p className="text-xs text-slate-400 py-3 text-center">
                          No Lupon cases recorded yet.
                        </p>
                      ) : (
                        <div className="space-y-2 mt-2">
                          {luponCases.slice(0, 5).map((lc) => (
                            <div
                              key={lc.id}
                              className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-bold text-purple-900">
                                    {lc.docketNumber}
                                  </span>
                                  <span className="font-semibold text-slate-800">
                                    {lc.complainantName} vs {lc.respondentName}
                                  </span>
                                </div>
                                <div className="text-slate-500 mt-0.5">{lc.disputeSubject}</div>
                                <div className="text-[11px] text-amber-700 font-medium mt-1">
                                  15-Day Mediation Deadline: <strong>{lc.mediationDeadline}</strong>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setActiveModule('lupon')}
                                className="px-3 py-1 bg-white border border-slate-200 rounded-lg text-slate-700 font-medium hover:bg-purple-50 transition-colors shrink-0 cursor-pointer"
                              >
                                Open Case
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            }

            if (tileId === 'health') {
              return (
                <div
                  key="health"
                  className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs"
                >
                  <div
                    onClick={() => toggleTile('health')}
                    className="p-4 flex items-center justify-between cursor-pointer hover:bg-slate-50/70 transition-colors gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-[#FDECEF] border border-[#F8CDD6] flex items-center justify-center text-rose-700 font-bold shrink-0">
                        <HeartPulse className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#233B63]">
                          Health Station &amp; Outreach Summary
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          • {healthConsultations.length} Patient consultation(s) logged •{' '}
                          {healthPrograms.length} active health &amp; outreach program(s)
                        </div>
                      </div>
                    </div>
                    <span className="text-slate-400 text-xs font-mono shrink-0">
                      {openTile === 'health' ? '[ ^ ]' : '[ v ]'}
                    </span>
                  </div>

                  {openTile === 'health' && (
                    <div className="px-4 pb-4 pt-1 border-t border-slate-100 bg-white space-y-2.5">
                      {healthConsultations.length === 0 ? (
                        <p className="text-xs text-slate-400 py-3 text-center">
                          No patient consultations logged yet.
                        </p>
                      ) : (
                        <div className="space-y-2 mt-2">
                          {healthConsultations.slice(0, 4).map((c) => (
                            <div
                              key={c.id}
                              className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-bold text-rose-800">
                                    {c.consultationDate}
                                  </span>
                                  <span className="font-semibold text-slate-800">{c.residentName}</span>
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                                    {c.serviceType}
                                  </span>
                                </div>
                                <div className="text-slate-500 mt-0.5">
                                  {c.symptomsOrVitals} · Staff: {c.attendingHealthWorker}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setActiveModule('health')}
                                className="px-3 py-1 bg-white border border-slate-200 rounded-lg text-slate-700 font-medium hover:bg-rose-50 transition-colors shrink-0 cursor-pointer"
                              >
                                Open Health Desk
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            }

            if (tileId === 'ayuda') {
              return (
                <div
                  key="ayuda"
                  className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs"
                >
                  <div
                    onClick={() => toggleTile('ayuda')}
                    className="p-4 flex items-center justify-between cursor-pointer hover:bg-slate-50/70 transition-colors gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-[#FFF2CE] border border-[#FEE398] flex items-center justify-center text-amber-800 font-bold shrink-0">
                        <HandHeart className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#233B63]">
                          Ayuda &amp; Social Assistance Registry
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          • {pendingAyuda.length} Beneficiary record(s) pending verification/release •{' '}
                          {socialPrograms.length} active assistance program(s)
                        </div>
                      </div>
                    </div>
                    <span className="text-slate-400 text-xs font-mono shrink-0">
                      {openTile === 'ayuda' ? '[ ^ ]' : '[ v ]'}
                    </span>
                  </div>

                  {openTile === 'ayuda' && (
                    <div className="px-4 pb-4 pt-1 border-t border-slate-100 bg-white">
                      {ayudaBeneficiaries.length === 0 ? (
                        <p className="text-xs text-slate-400 py-3 text-center">
                          No Ayuda beneficiaries enrolled yet.
                        </p>
                      ) : (
                        <div className="space-y-2 mt-2">
                          {ayudaBeneficiaries.slice(0, 4).map((b) => (
                            <div
                              key={b.id}
                              className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-bold text-amber-900">
                                    {b.referenceNumber}
                                  </span>
                                  <span className="font-semibold text-slate-800">{b.residentName}</span>
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                    {b.status}
                                  </span>
                                </div>
                                <div className="text-slate-500 mt-0.5">
                                  {b.programTitle} · ₱{b.amountOrValue.toLocaleString()} ({b.sectorCategory})
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setActiveModule('ayuda')}
                                className="px-3 py-1 bg-white border border-slate-200 rounded-lg text-slate-700 font-medium hover:bg-amber-50 transition-colors shrink-0 cursor-pointer"
                              >
                                Open Ayuda
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            }

            if (tileId === 'blotter') {
              return (
                <div
                  key="blotter"
                  className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs"
                >
                  <div
                    onClick={() => toggleTile('blotter')}
                    className="p-4 flex items-center justify-between cursor-pointer hover:bg-slate-50/70 transition-colors gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-[#FDECEF] border border-[#F8CDD6] flex items-center justify-center text-rose-700 font-bold shrink-0">
                        <ShieldAlert className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#233B63]">
                          Blotter &amp; Incident Desk
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          • {openBlotters.length} Active intake / investigation record(s) •{' '}
                          {blotter.length} total blotter entries
                        </div>
                      </div>
                    </div>
                    <span className="text-slate-400 text-xs font-mono shrink-0">
                      {openTile === 'blotter' ? '[ ^ ]' : '[ v ]'}
                    </span>
                  </div>

                  {openTile === 'blotter' && (
                    <div className="px-4 pb-4 pt-1 border-t border-slate-100 bg-white">
                      {blotter.length === 0 ? (
                        <p className="text-xs text-slate-400 py-3 text-center">
                          No blotter incidents recorded yet.
                        </p>
                      ) : (
                        <div className="space-y-2 mt-2">
                          {blotter.slice(0, 4).map((b) => (
                            <div
                              key={b.id}
                              className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-bold text-rose-800">
                                    {b.entryNumber}
                                  </span>
                                  <span className="font-semibold text-slate-800">
                                    {b.complainantName}
                                  </span>
                                  <span className="text-slate-500">· {b.incidentType}</span>
                                </div>
                                <div className="text-slate-500 mt-0.5">
                                  {b.incidentDateTime} · {b.incidentLocation}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setActiveModule('blotter')}
                                className="px-3 py-1 bg-white border border-slate-200 rounded-lg text-slate-700 font-medium hover:bg-rose-50 transition-colors shrink-0 cursor-pointer"
                              >
                                Open Blotter
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            }

            if (tileId === 'tanod') {
              return (
                <div
                  key="tanod"
                  className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs"
                >
                  <div
                    onClick={() => toggleTile('tanod')}
                    className="p-4 flex items-center justify-between cursor-pointer hover:bg-slate-50/70 transition-colors gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-[#DDF3EC] border border-[#BBE7D7] flex items-center justify-center text-teal-800 font-bold shrink-0">
                        <Radio className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#233B63]">
                          Peace &amp; Order / Tanod Patrol Dispatches
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          • {activeDispatches.length} Active patrol / responding unit(s) •{' '}
                          {dispatches.length} total dispatch logs
                        </div>
                      </div>
                    </div>
                    <span className="text-slate-400 text-xs font-mono shrink-0">
                      {openTile === 'tanod' ? '[ ^ ]' : '[ v ]'}
                    </span>
                  </div>

                  {openTile === 'tanod' && (
                    <div className="px-4 pb-4 pt-1 border-t border-slate-100 bg-white">
                      {dispatches.length === 0 ? (
                        <p className="text-xs text-slate-400 py-3 text-center">
                          No Tanod dispatches logged yet.
                        </p>
                      ) : (
                        <div className="space-y-2 mt-2">
                          {dispatches.slice(0, 4).map((d) => (
                            <div
                              key={d.id}
                              className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-bold text-slate-800">
                                    {d.dispatchNumber}
                                  </span>
                                  <span className="font-semibold text-[#233B63]">{d.purok}</span>
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-teal-50 text-teal-800 border border-teal-200">
                                    {d.status}
                                  </span>
                                </div>
                                <div className="text-slate-500 mt-0.5">
                                  {d.teamLeader} · {d.dateTime}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setActiveModule('tanod')}
                                className="px-3 py-1 bg-white border border-slate-200 rounded-lg text-slate-700 font-medium hover:bg-teal-50 transition-colors shrink-0 cursor-pointer"
                              >
                                Open Tanod Desk
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            }

            if (tileId === 'drrm') {
              return (
                <div
                  key="drrm"
                  className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs"
                >
                  <div
                    onClick={() => toggleTile('drrm')}
                    className="p-4 flex items-center justify-between cursor-pointer hover:bg-slate-50/70 transition-colors gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-[#E5EFFB] border border-[#C7DCF8] flex items-center justify-center text-blue-700 font-bold shrink-0">
                        <CloudLightning className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#233B63]">
                          Disaster DRRM &amp; Evacuation Readiness
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          • {evacuationCenters.length} Evacuation center(s) monitored •{' '}
                          {reliefDistributions.length} relief distribution record(s)
                        </div>
                      </div>
                    </div>
                    <span className="text-slate-400 text-xs font-mono shrink-0">
                      {openTile === 'drrm' ? '[ ^ ]' : '[ v ]'}
                    </span>
                  </div>

                  {openTile === 'drrm' && (
                    <div className="px-4 pb-4 pt-1 border-t border-slate-100 bg-white">
                      <div className="space-y-2 mt-2">
                        {evacuationCenters.map((center) => (
                          <div
                            key={center.id}
                            className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <div className="font-semibold text-[#233B63]">{center.name}</div>
                              <div className="text-slate-500 mt-0.5">
                                {center.location} · Occupancy: {center.currentOccupancy}/{center.capacityPersons} (
                                {center.status})
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveModule('drrm')}
                              className="px-3 py-1 bg-white border border-slate-200 rounded-lg text-slate-700 font-medium hover:bg-blue-50 transition-colors shrink-0 cursor-pointer"
                            >
                              Open DRRM
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            if (tileId === 'calendar') {
              return (
                <div
                  key="calendar"
                  className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs"
                >
                  <div
                    onClick={() => toggleTile('calendar')}
                    className="p-4 flex items-center justify-between cursor-pointer hover:bg-slate-50/70 transition-colors gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-[#DDF3EC] border border-[#BBE7D7] flex items-center justify-center text-teal-800 font-bold shrink-0">
                        <Calendar className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#233B63]">
                          Upcoming Barangay Schedule &amp; Events
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          • {calendarEvents.length} Scheduled hearing(s), session(s) &amp; outreach activities
                        </div>
                      </div>
                    </div>
                    <span className="text-slate-400 text-xs font-mono shrink-0">
                      {openTile === 'calendar' ? '[ ^ ]' : '[ v ]'}
                    </span>
                  </div>

                  {openTile === 'calendar' && (
                    <div className="px-4 pb-4 pt-1 border-t border-slate-100 bg-white">
                      {calendarEvents.length === 0 ? (
                        <p className="text-xs text-slate-400 py-3 text-center">
                          No scheduled events yet.
                        </p>
                      ) : (
                        <div className="space-y-2 mt-2">
                          {calendarEvents.slice(0, 4).map((evt) => (
                            <div
                              key={evt.id}
                              className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-bold text-teal-800">{evt.dateTime}</span>
                                  <span className="font-semibold text-slate-800">{evt.title}</span>
                                </div>
                                <div className="text-slate-500 mt-0.5">
                                  {evt.venue} · {evt.responsiblePerson} ({evt.category})
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setActiveModule('calendar')}
                                className="px-3 py-1 bg-white border border-slate-200 rounded-lg text-slate-700 font-medium hover:bg-teal-50 transition-colors shrink-0 cursor-pointer"
                              >
                                Open Calendar
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            }

            if (tileId === 'governance') {
              return (
                <div
                  key="governance"
                  className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs"
                >
                  <div
                    onClick={() => toggleTile('governance')}
                    className="p-4 flex items-center justify-between cursor-pointer hover:bg-slate-50/70 transition-colors gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-[#233B63] font-bold shrink-0">
                        <UserCog className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#233B63]">
                          System Governance &amp; Recent Activity
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          • {tenantUsersCount} Active personnel accounts • {auditLogs.length} audit events logged
                        </div>
                      </div>
                    </div>
                    <span className="text-slate-400 text-xs font-mono shrink-0">
                      {openTile === 'governance' ? '[ ^ ]' : '[ v ]'}
                    </span>
                  </div>

                  {openTile === 'governance' && (
                    <div className="px-4 pb-4 pt-2 border-t border-slate-100 bg-white flex flex-wrap gap-2">
                      {canViewUsers && (
                        <button
                          type="button"
                          onClick={() => setActiveModule('users')}
                          className="px-3 py-1.5 bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] rounded-lg text-xs font-semibold cursor-pointer"
                        >
                          Open User Roles &amp; Access
                        </button>
                      )}
                      {canViewAudit && (
                        <button
                          type="button"
                          onClick={() => setActiveModule('audit')}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                        >
                          Open Audit Trail
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            }

            return null;
          })}
        </div>
      )}

    </div>
  );
};
