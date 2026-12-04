import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Loader2, Building2, ArrowLeft, Search, CheckCircle2, X } from 'lucide-react';
import { BPMSProvider, useBPMS } from './context/BPMSContext.tsx';
import { TopBar } from './components/layout/TopBar.tsx';
import { Sidebar } from './components/layout/Sidebar.tsx';
import { GlobalSearchModal } from './components/layout/GlobalSearchModal.tsx';
import { SmartAssistantModal } from './components/layout/SmartAssistantModal.tsx';
import { DocumentVerificationModal } from './components/layout/DocumentVerificationModal.tsx';
import { CloudSyncModal } from './components/layout/CloudSyncModal.tsx';
import { OfficialSignInGate } from './components/layout/OfficialSignInGate.tsx';
import { ScreensaverOverlay } from './components/layout/ScreensaverOverlay.tsx';
import { ReportPrintPreviewModal } from './components/common/ReportPrintPreviewModal.tsx';

// Modules
import { CaptainDashboard } from './components/dashboard/CaptainDashboard.tsx';
import { ResidentProfiling } from './components/modules/ResidentProfiling.tsx';
import { HouseholdCensus } from './components/modules/HouseholdCensus.tsx';
import { FrontlineServices } from './components/modules/FrontlineServices.tsx';
import { BusinessPermits } from './components/modules/BusinessPermits.tsx';
import { BlotterIncidents } from './components/modules/BlotterIncidents.tsx';
import { LuponKP } from './components/modules/LuponKP.tsx';
import { SanggunianLegislative } from './components/modules/SanggunianLegislative.tsx';
import { PlansAndBudget } from './components/modules/PlansAndBudget.tsx';
import { ProcurementBAC } from './components/modules/ProcurementBAC.tsx';
import { TreasuryAccounting } from './components/modules/TreasuryAccounting.tsx';
import { ProjectsInfrastructure } from './components/modules/ProjectsInfrastructure.tsx';
import { PeaceOrderTanod } from './components/modules/PeaceOrderTanod.tsx';
import { DisasterDRRM } from './components/modules/DisasterDRRM.tsx';
import { HealthServices } from './components/modules/HealthServices.tsx';
import { AyudaAssistance } from './components/modules/AyudaAssistance.tsx';
import { CentralCalendar } from './components/modules/CentralCalendar.tsx';
import { DocumentRepository } from './components/modules/DocumentRepository.tsx';
import { ReportsAnalytics } from './components/modules/ReportsAnalytics.tsx';
import { UserManagement } from './components/modules/UserManagement.tsx';
import { BarangaySettings } from './components/modules/BarangaySettings.tsx';
import { AuditTrail } from './components/modules/AuditTrail.tsx';

const MODULE_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  residents: 'Resident Profiling (RBI)',
  households: 'Household & Census',
  frontline: 'Frontline Services',
  businesses: 'Business Permits',
  business: 'Business Permits',
  blotter: 'Blotter & Incidents',
  lupon: 'Lupon / KP Cases',
  legislation: 'Sanggunian & Legislative',
  budget: 'Plans & Budget (AIP)',
  procurement: 'Procurement & BAC',
  treasury: 'Treasury & Accounting',
  projects: 'Projects & Infra',
  tanod: 'Peace & Order / Tanod',
  drrm: 'Disaster DRRM',
  health: 'Health & Community',
  ayuda: 'Ayuda & Social Assistance',
  calendar: 'Calendar & Scheduling',
  documents: 'Records & Documents',
  reports: 'Reports & Analytics',
  users: 'User Roles & Access',
  settings: 'Barangay Settings',
  audit: 'Audit Trail & Compliance',
};

const AppContent: React.FC = () => {
  const {
    isLoading,
    isAuthenticated,
    isMobileCloudOnly,
    hasTenantProfile,
    isOnline,
    cloudConfigured,
    cloudAuthRequired,
    setIsSyncModalOpen,
    activeModule,
    setActiveModule,
    canGoBack,
    previousModule,
    goBack,
    setIsSearchOpen,
    currentUser,
    allUsers,
    currentTenant,
    canAccessModule,
    printPreviewConfig,
    closePrintPreview,
    syncToast,
    dismissSyncToast,
    signOut,
    screensaverPreviewOpen,
    setScreensaverPreviewOpen,
  } = useBPMS();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [screensaverLocked, setScreensaverLocked] = useState(false);
  const [lockedByInactivity, setLockedByInactivity] = useState(false);

  const isAuthenticatedRef = useRef(isAuthenticated);
  const signOutRef = useRef(signOut);
  const lastActivityRef = useRef<number>(Date.now());

  useEffect(() => {
    isAuthenticatedRef.current = isAuthenticated;
    if (isAuthenticated) {
      setLockedByInactivity(false);
      lastActivityRef.current = Date.now();
    } else {
      setMobileMenuOpen(false);
      setScreensaverPreviewOpen(false);
    }
  }, [isAuthenticated, setScreensaverPreviewOpen]);

  useEffect(() => {
    signOutRef.current = signOut;
  }, [signOut]);

  const screensaverMinutes = currentTenant.screensaverTimeoutMinutes || 0;

  // Monitor inactivity and switch to background-logo screensaver + lock session after 5/10/30 minutes
  useEffect(() => {
    if (isLoading || screensaverMinutes <= 0 || screensaverLocked || screensaverPreviewOpen) {
      return;
    }

    const timeoutMs = screensaverMinutes * 60 * 1000;
    lastActivityRef.current = Date.now();
    let timerId: number | null = null;

    const activateScreensaver = () => {
      setScreensaverLocked(true);
      if (isAuthenticatedRef.current) {
        setLockedByInactivity(true);
        void signOutRef.current('screensaver');
      }
    };

    const scheduleCheck = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
      const remaining = Math.max(0, timeoutMs - (Date.now() - lastActivityRef.current));
      timerId = window.setTimeout(() => {
        if (Date.now() - lastActivityRef.current >= timeoutMs) {
          activateScreensaver();
        } else {
          scheduleCheck();
        }
      }, remaining);
    };

    const recordActivity = () => {
      lastActivityRef.current = Date.now();
      scheduleCheck();
    };

    const handleVisibilityChange = () => {
      if (!document.hidden && Date.now() - lastActivityRef.current >= timeoutMs) {
        activateScreensaver();
      }
    };

    // Periodic fallback check handles sleep/background timer throttling reliably
    const intervalId = window.setInterval(() => {
      if (Date.now() - lastActivityRef.current >= timeoutMs) {
        activateScreensaver();
      }
    }, 10000);

    scheduleCheck();

    window.addEventListener('mousemove', recordActivity, { passive: true });
    window.addEventListener('mousedown', recordActivity, { passive: true });
    window.addEventListener('pointerdown', recordActivity, { passive: true });
    window.addEventListener('keydown', recordActivity);
    window.addEventListener('touchstart', recordActivity, { passive: true });
    window.addEventListener('touchmove', recordActivity, { passive: true });
    window.addEventListener('wheel', recordActivity, { passive: true });
    window.addEventListener('scroll', recordActivity, { passive: true, capture: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      window.clearInterval(intervalId);
      window.removeEventListener('mousemove', recordActivity);
      window.removeEventListener('mousedown', recordActivity);
      window.removeEventListener('pointerdown', recordActivity);
      window.removeEventListener('keydown', recordActivity);
      window.removeEventListener('touchstart', recordActivity);
      window.removeEventListener('touchmove', recordActivity);
      window.removeEventListener('wheel', recordActivity);
      window.removeEventListener('scroll', recordActivity, true);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isLoading, screensaverMinutes, screensaverLocked, screensaverPreviewOpen]);

  const handleWakeFromScreensaver = useCallback(() => {
    lastActivityRef.current = Date.now();
    setScreensaverLocked(false);
  }, []);

  const handleDismissPreview = useCallback(() => {
    lastActivityRef.current = Date.now();
    setScreensaverPreviewOpen(false);
  }, [setScreensaverPreviewOpen]);

  // Automatically redirect to dashboard if current module is not accessible to the user's position
  useEffect(() => {
    const normalizedModule = activeModule === 'business' ? 'businesses' : activeModule;
    if (!canAccessModule(normalizedModule)) {
      setActiveModule('dashboard');
    }
  }, [activeModule, currentUser.role, canAccessModule, setActiveModule]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center p-6">
        <div className="bg-white border border-[#C7DCF8] rounded-2xl shadow-lg px-8 py-7 max-w-sm w-full text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#E5EFFB] border border-[#C7DCF8] flex items-center justify-center text-[#233B63] overflow-hidden p-1.5">
            {currentTenant.logoUrl ? (
              <img
                src={currentTenant.logoUrl}
                alt={currentTenant.name || 'Barangay Official Seal'}
                className="w-full h-full object-contain"
              />
            ) : (
              <Building2 className="w-6 h-6" />
            )}
          </div>
          <h2 className="text-sm font-extrabold text-[#233B63]">
            {hasTenantProfile && currentTenant.name
              ? `Loading ${currentTenant.name} Portal`
              : 'Loading Barangay Portal'}
          </h2>
          <p className="text-xs text-slate-500">
            {isMobileCloudOnly
              ? 'Loading live synced cloud records (no data saved locally on mobile)...'
              : 'Loading barangay registries...'}
          </p>
          <div className="flex items-center justify-center gap-2 pt-1 text-xs font-semibold text-blue-700">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{isMobileCloudOnly ? 'Connecting to Cloud Server' : 'Opening Barangay Database'}</span>
          </div>
        </div>
      </div>
    );
  }

  if (screensaverLocked) {
    return (
      <ScreensaverOverlay
        logoUrl={currentTenant.logoUrl}
        barangayName={currentTenant.name}
        onWake={handleWakeFromScreensaver}
      />
    );
  }

  if (!isAuthenticated) {
    return <OfficialSignInGate lockedByInactivity={lockedByInactivity} />;
  }

  const renderModule = () => {
    const normalizedModule = activeModule === 'business' ? 'businesses' : activeModule;
    if (!canAccessModule(normalizedModule)) {
      return <CaptainDashboard />;
    }

    switch (activeModule) {
      case 'dashboard':
        return <CaptainDashboard />;
      case 'residents':
        return <ResidentProfiling />;
      case 'households':
        return <HouseholdCensus />;
      case 'frontline':
        return <FrontlineServices />;
      case 'businesses':
      case 'business':
        return <BusinessPermits />;
      case 'blotter':
        return <BlotterIncidents />;
      case 'lupon':
        return <LuponKP />;
      case 'legislation':
        return <SanggunianLegislative />;
      case 'budget':
        return <PlansAndBudget />;
      case 'procurement':
        return <ProcurementBAC />;
      case 'treasury':
        return <TreasuryAccounting />;
      case 'projects':
        return <ProjectsInfrastructure />;
      case 'tanod':
        return <PeaceOrderTanod />;
      case 'drrm':
        return <DisasterDRRM />;
      case 'health':
        return <HealthServices />;
      case 'ayuda':
        return <AyudaAssistance />;
      case 'calendar':
        return <CentralCalendar />;
      case 'documents':
        return <DocumentRepository />;
      case 'reports':
        return <ReportsAnalytics />;
      case 'users':
        return <UserManagement />;
      case 'settings':
        return <BarangaySettings />;
      case 'audit':
        return <AuditTrail />;
      default:
        return <CaptainDashboard />;
    }
  };

  const currentModuleTitle = MODULE_LABELS[activeModule] || 'Dashboard';
  const previousModuleTitle = previousModule ? MODULE_LABELS[previousModule] || 'Dashboard' : null;

  return (
    <div className="relative isolate min-h-screen bg-[#F4F7FB] flex flex-col antialiased overflow-x-clip selection:bg-blue-100 selection:text-blue-900">
      {/* Big Static Centered Barangay Seal Background Watermark */}
      {currentTenant.logoUrl && (
        <div
          aria-hidden="true"
          className={`fixed top-20 lg:top-24 right-0 bottom-0 left-0 ${
            collapsed ? 'lg:left-16' : 'lg:left-64'
          } -z-10 pointer-events-none select-none flex items-center justify-center overflow-hidden transition-[left] duration-200 no-print`}
        >
          <img
            src={currentTenant.logoUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="w-[320px] h-[320px] sm:w-[460px] sm:h-[460px] lg:w-[560px] lg:h-[560px] object-contain opacity-[0.07]"
          />
        </div>
      )}

      {/* Unified Sticky Top Shell: guarantees Mobile Back Bar sits cleanly beneath TopBar without overlap */}
      <div className="sticky top-0 z-30 no-print">
        <TopBar onOpenMobileMenu={() => setMobileMenuOpen(true)} />

        {/* Mobile-only Persistent Back Navigation Bar (hidden on tablet/desktop md+) */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden bg-[#F8FAFD]/95 backdrop-blur-md border-b border-slate-200/90 px-3 py-2 flex items-center justify-between gap-2 shadow-2xs"
        >
          <button
            type="button"
            disabled={!canGoBack}
            onClick={() => {
              if (!canGoBack) return;
              goBack();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            aria-label={previousModuleTitle ? `Go back to ${previousModuleTitle}` : 'Back'}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all shrink-0 ${
              canGoBack
                ? 'bg-[#E5EFFB] hover:bg-[#d7e7fa] active:scale-95 text-[#233B63] border-[#C7DCF8] shadow-2xs cursor-pointer'
                : 'bg-slate-100/90 text-slate-400 border-slate-200/80 cursor-default'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Back</span>
          </button>

          <div className="min-w-0 flex-1 text-center px-1">
            <span className="text-xs font-bold text-[#233B63] truncate block">
              {currentModuleTitle}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsSearchOpen(true)}
            aria-label="Open global search"
            className="inline-flex items-center justify-center p-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-[#233B63] hover:bg-slate-50 shadow-2xs shrink-0 cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
        </nav>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Mobile & Tablet Drawer Menu (z-[70] clears TopBar z-30 and AI pill z-40) */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-[70] lg:hidden flex no-print">
            <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
            <div className="relative bg-white w-72 max-w-[85vw] h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-left duration-200">
              <Sidebar collapsed={false} setCollapsed={() => {}} isMobile={true} onCloseMobile={() => setMobileMenuOpen(false)} />
            </div>
          </div>
        )}

        {/* Desktop Sidebar */}
        <div className="hidden lg:flex no-print">
          <Sidebar collapsed={collapsed} setCollapsed={setCollapsed} />
        </div>

        <main className="bpms-workspace-canvas flex-1 overflow-y-auto overflow-x-hidden p-3 md:p-4 lg:p-6 pb-24">
          <div className="max-w-7xl mx-auto min-w-0 space-y-3">
            {isMobileCloudOnly && (!isOnline || !cloudConfigured || cloudAuthRequired) && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 flex items-center justify-between gap-3 no-print">
                <span className="leading-snug">
                  {!isOnline
                    ? 'Mobile Cloud-Only Mode: Device is offline. Reconnect to load synced barangay records (0 KB stored locally).'
                    : cloudAuthRequired
                      ? 'Mobile Cloud-Only Mode: Sign in with your official account to load live synced cloud records (0 KB stored locally).'
                      : 'Mobile Cloud-Only Mode: Cloud database is not connected yet. Only records synced from the main system appear on mobile.'}
                </span>
                <button
                  type="button"
                  onClick={() => setIsSyncModalOpen(true)}
                  className="px-2.5 py-1 rounded-lg bg-amber-900/10 hover:bg-amber-900/20 text-amber-950 font-semibold text-[11px] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cloud Status
                </button>
              </div>
            )}
            {renderModule()}
          </div>
        </main>
      </div>

      {/* Global Modals */}
      <GlobalSearchModal />
      <SmartAssistantModal />
      <DocumentVerificationModal />
      <CloudSyncModal />

      {/* Live Cloud Sync Merge Toast */}
      {syncToast && (
        <div className="fixed bottom-4 right-4 z-[90] max-w-md bg-[#233B63] text-white px-4 py-3 rounded-xl shadow-xl border border-slate-700 flex items-start gap-2.5 text-xs no-print">
          <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
          <span className="leading-snug flex-1">{syncToast}</span>
          <button
            type="button"
            onClick={dismissSyncToast}
            aria-label="Dismiss sync notification"
            className="text-slate-300 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Universal Print Preview Modal */}
      {printPreviewConfig && (
        <ReportPrintPreviewModal
          isOpen={true}
          onClose={closePrintPreview}
          title={printPreviewConfig.title}
          subtitle={printPreviewConfig.subtitle}
          reportCode={printPreviewConfig.reportCode}
          period={printPreviewConfig.period}
          tenant={currentTenant}
          allUsers={allUsers}
          currentUser={currentUser}
          initialOrientation={printPreviewConfig.orientation || 'portrait'}
          preparedBy={printPreviewConfig.preparedBy}
          certifiedBy={printPreviewConfig.certifiedBy}
          approvedBy={printPreviewConfig.approvedBy}
          verificationToken={printPreviewConfig.verificationToken}
        >
          {printPreviewConfig.content}
        </ReportPrintPreviewModal>
      )}
      {/* Preview-Only Logo Screensaver Overlay (triggered from Settings) */}
      {screensaverPreviewOpen && (
        <ScreensaverOverlay
          logoUrl={currentTenant.logoUrl}
          barangayName={currentTenant.name}
          onWake={handleDismissPreview}
        />
      )}
    </div>
  );
};

export default function App() {
  return (
    <BPMSProvider>
      <AppContent />
    </BPMSProvider>
  );
}
