import React, { useState, useRef, useEffect } from 'react';
import {
  Settings,
  Building2,
  MapPin,
  Phone,
  Mail,
  Shield,
  Check,
  Upload,
  Image as ImageIcon,
  RotateCcw,
  Sparkles,
  ExternalLink,
  Globe,
  Database,
  Download,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Layers,
  Trash2,
  Plus,
  Eye,
  Coins,
  TrendingUp,
  AlertTriangle,
  Lock,
  X,
  Cloud,
  HardDrive,
  RefreshCw,
  UploadCloud,
  ShieldCheck,
  Monitor,
  Clock,
} from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import { formatBarangayHeaderLines } from '../../lib/printHelpers.ts';
import type { ScreensaverTimeoutMinutes } from '../../types/bpms.ts';

// Preset Philippine official seals (generic neutral crests — no demo barangay names)
const PRESET_GOLD_SUN_SEAL = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="%23233B63" stroke="%23D4AF37" stroke-width="4"/><circle cx="50" cy="50" r="39" fill="none" stroke="%23D4AF37" stroke-width="1.5" stroke-dasharray="3,2"/><circle cx="50" cy="46" r="14" fill="%23F59E0B"/><path d="M50 22 L53 31 L47 31 Z M50 70 L53 61 L47 61 Z M26 46 L35 49 L35 43 Z M74 46 L65 49 L65 43 Z" fill="%23FBBF24"/><text x="50" y="84" font-size="7.5" font-weight="bold" fill="%23F8FAFC" text-anchor="middle" font-family="sans-serif">BARANGAY</text></svg>`;

const PRESET_GREEN_SHIELD_SEAL = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="%23065F46" stroke="%23F59E0B" stroke-width="4"/><path d="M50 20 L74 30 V52 C74 68 62 78 50 84 C38 78 26 68 26 52 V30 Z" fill="%23FFFFFF" stroke="%23F59E0B" stroke-width="2.5"/><path d="M50 31 L55 44 L68 44 L58 52 L62 65 L50 57 L38 65 L42 52 L32 44 L45 44 Z" fill="%23065F46"/><text x="50" y="92" font-size="6.5" font-weight="bold" fill="%23F8FAFC" text-anchor="middle" font-family="sans-serif">OFFICIAL SEAL</text></svg>`;

const PRESET_EAGLE_SEAL = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="%231E3A8A" stroke="%23F59E0B" stroke-width="4"/><circle cx="50" cy="50" r="40" fill="%23FFFFFF" stroke="%23F59E0B" stroke-width="2"/><circle cx="50" cy="50" r="32" fill="%23DC2626"/><path d="M50 20 L58 35 L75 38 L62 50 L65 67 L50 58 L35 67 L38 50 L25 38 L42 35 Z" fill="%23FBBF24"/><circle cx="50" cy="50" r="10" fill="%23FFFFFF"/><text x="50" y="86" font-size="7" font-weight="bold" fill="%23FFFFFF" text-anchor="middle" font-family="sans-serif">REPUBLIKA</text></svg>`;

const PRESET_BAGONG_PILIPINAS = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="%230F172A" stroke="%23E2E8F0" stroke-width="3"/><path d="M50 15 C30 15 15 30 15 50 C15 70 30 85 50 85 C70 85 85 70 85 50" fill="none" stroke="%232563EB" stroke-width="5"/><circle cx="50" cy="50" r="26" fill="%23DC2626"/><circle cx="50" cy="50" r="18" fill="%23F59E0B"/><polygon points="50,36 53,45 62,45 55,51 58,60 50,54 42,60 45,51 38,45 47,45" fill="%23FFFFFF"/><text x="50" y="93" font-size="6.5" font-weight="bold" fill="%23F8FAFC" text-anchor="middle" font-family="sans-serif">BAGONG PILIPINAS</text></svg>`;

// Client-side canvas image compression to ensure uploads never exceed storage quotas
const compressImage = (file: File, maxWidth = 300, maxHeight = 300): Promise<string> => {
  return new Promise((resolve, reject) => {
    // If SVG, read as raw text or data URL directly
    if (file.type === 'image/svg+xml') {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target?.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(e.target?.result as string);
          return;
        }

        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        // Clean PNG data URL
        const dataUrl = canvas.toDataURL('image/png', 0.92);
        resolve(dataUrl);
      };
      img.onerror = reject;
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

export const BarangaySettings: React.FC = () => {
  const {
    currentTenant,
    updateTenant,
    exportDatabaseBackup,
    importDatabaseBackup,
    resetOperationalData,
    currentUser,
    allUsers,
    residents,
    households,
    serviceRequests,
    businesses,
    blotter,
    luponCases,
    legislation,
    ppas,
    purchaseRequests,
    rfqs,
    vouchers,
    projects,
    dispatches,
    isOnline,
    isMobileCloudOnly,
    localDbReady,
    deviceLabel,
    cloudConfigured,
    cloudConnected,
    cloudRecordCount,
    cloudSyncStatus,
    lastSyncedAt,
    pendingChanges,
    localStorageStats,
    syncNow,
    setIsSyncModalOpen,
    canEditSettings,
    setScreensaverPreviewOpen,
  } = useBPMS();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const secondaryFileInputRef = useRef<HTMLInputElement>(null);
  const restoreFileRef = useRef<HTMLInputElement>(null);

  // Disabled for now — managed in separate BCBS application
  const ENABLE_BUDGET_SETTINGS_TAB = false;

  const [activeTab, setActiveTab] = useState<'profile' | 'budget' | 'puroks' | 'domain' | 'database'>('profile');
  const [savedNotice, setSavedNotice] = useState(false);
  const [uploadNotice, setUploadNotice] = useState(false);
  const [secondaryUploadNotice, setSecondaryUploadNotice] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isDraggingSecondary, setIsDraggingSecondary] = useState(false);
  const [showResetConfirmModal, setShowResetConfirmModal] = useState(false);
  const [statusAlert, setStatusAlert] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Form Fields for Single-Tenant Barangay Configuration
  const [name, setName] = useState(currentTenant.name);
  const [city, setCity] = useState(currentTenant.municipalityOrCity);
  const [province, setProvince] = useState(currentTenant.province);
  const [region, setRegion] = useState(currentTenant.region || '');
  const [district, setDistrict] = useState(currentTenant.district || '');
  const [postalCode, setPostalCode] = useState(currentTenant.postalCode || '');
  const [captain, setCaptain] = useState(currentTenant.captainName);
  const [secretary, setSecretary] = useState(currentTenant.secretaryName || '');
  const [treasurer, setTreasurer] = useState(currentTenant.treasurerName || '');
  const [contact, setContact] = useState(currentTenant.contactNumber);
  const [email, setEmail] = useState(currentTenant.email);
  const [address, setAddress] = useState(currentTenant.hallAddress);
  const [logoUrl, setLogoUrl] = useState<string>(currentTenant.logoUrl || '');
  const [secondaryLogoUrl, setSecondaryLogoUrl] = useState<string>(currentTenant.secondaryLogoUrl || '');

  // Annual & Supplemental Budget Settings (RA 7160 Statutory Allocations)
  const [annualBudget, setAnnualBudget] = useState<number>(currentTenant.annualBudget ?? 0);
  const [supplementalBudget, setSupplementalBudget] = useState<number>(currentTenant.supplementalBudget ?? 0);
  const [budgetYear, setBudgetYear] = useState<number>(currentTenant.budgetYear ?? new Date().getFullYear());
  const [budgetOrdinanceRef, setBudgetOrdinanceRef] = useState<string>(
    currentTenant.budgetOrdinanceRef || ''
  );

  // Single-Tenant Deployment & Domain Settings
  const [customDomain, setCustomDomain] = useState<string>(currentTenant.customDomain || '');
  const [deploymentEnv, setDeploymentEnv] = useState<string>(currentTenant.deploymentEnv || 'Production Standalone Instance');
  const [databaseType, setDatabaseType] = useState<string>(currentTenant.databaseType || 'Local-First + Cloud Sync');
  const [databaseName, setDatabaseName] = useState<string>(currentTenant.databaseName || '');
  const [databaseHost, setDatabaseHost] = useState<string>(currentTenant.databaseHost || 'cloud-database');

  // Puroks
  const [puroksList, setPuroksList] = useState<string[]>(currentTenant.puroks || []);
  const [newPurokName, setNewPurokName] = useState('');

  // Idle Screensaver & Auto-Lock
  const [screensaverTimeoutMinutes, setScreensaverTimeoutMinutes] =
    useState<ScreensaverTimeoutMinutes>(currentTenant.screensaverTimeoutMinutes ?? 0);

  // Sync state whenever synced currentTenant changes (desktop or mobile cloud refresh)
  useEffect(() => {
    setName(currentTenant.name);
    setCity(currentTenant.municipalityOrCity);
    setProvince(currentTenant.province);
    setRegion(currentTenant.region || '');
    setDistrict(currentTenant.district || '');
    setPostalCode(currentTenant.postalCode || '');
    setCaptain(currentTenant.captainName);
    setSecretary(currentTenant.secretaryName || '');
    setTreasurer(currentTenant.treasurerName || '');
    setContact(currentTenant.contactNumber);
    setEmail(currentTenant.email);
    setAddress(currentTenant.hallAddress);
    setLogoUrl(currentTenant.logoUrl || '');
    setSecondaryLogoUrl(currentTenant.secondaryLogoUrl || '');
    setAnnualBudget(currentTenant.annualBudget ?? 0);
    setSupplementalBudget(currentTenant.supplementalBudget ?? 0);
    setBudgetYear(currentTenant.budgetYear ?? new Date().getFullYear());
    setBudgetOrdinanceRef(currentTenant.budgetOrdinanceRef || '');
    setCustomDomain(currentTenant.customDomain || '');
    setDeploymentEnv(currentTenant.deploymentEnv || 'Production Standalone Instance');
    setDatabaseType(currentTenant.databaseType || 'Local-First + Cloud Sync');
    setDatabaseName(currentTenant.databaseName || '');
    setDatabaseHost(currentTenant.databaseHost || 'cloud-database');
    setPuroksList(currentTenant.puroks || []);
    setScreensaverTimeoutMinutes(currentTenant.screensaverTimeoutMinutes ?? 0);
  }, [currentTenant]);

  // Logo File Upload with Automatic Compression
  const processImageFile = async (file: File) => {
    if (!canEditSettings || !file) return;
    try {
      const compressedDataUrl = await compressImage(file, 280, 280);
      setLogoUrl(compressedDataUrl);

      // Immediately propagate to context so the TopBar, Sidebar, and Dashboard update in real time!
      updateTenant(currentTenant.id, { logoUrl: compressedDataUrl });

      setUploadNotice(true);
      setTimeout(() => setUploadNotice(false), 3500);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3500);
    } catch (err) {
      console.error('Failed to process logo image:', err);
      setStatusAlert({ type: 'error', message: 'Error processing image. Please try another PNG or JPG image.' });
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canEditSettings) return;
    const file = e.target.files?.[0];
    if (file) {
      processImageFile(file);
    }
  };

  const handleDropLogo = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (!canEditSettings) return;
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      processImageFile(file);
    }
  };

  // Right Report Header Logo (Province / City Seal) Upload with Automatic Compression
  const processSecondaryLogoFile = async (file: File) => {
    if (!canEditSettings || !file) return;
    try {
      const compressedDataUrl = await compressImage(file, 280, 280);
      setSecondaryLogoUrl(compressedDataUrl);
      updateTenant(currentTenant.id, { secondaryLogoUrl: compressedDataUrl });
      setSecondaryUploadNotice(true);
      setTimeout(() => setSecondaryUploadNotice(false), 3500);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3500);
    } catch (err) {
      console.error('Failed to process right header logo image:', err);
      setStatusAlert({ type: 'error', message: 'Error processing image. Please try another PNG or JPG image.' });
    }
  };

  const handleSecondaryLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canEditSettings) return;
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      void processSecondaryLogoFile(file);
    }
  };

  const handleDropSecondaryLogo = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingSecondary(false);
    if (!canEditSettings) return;
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      void processSecondaryLogoFile(file);
    }
  };

  const handleResetSecondaryLogo = () => {
    if (!canEditSettings) return;
    setSecondaryLogoUrl('');
    updateTenant(currentTenant.id, { secondaryLogoUrl: '' });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  // Primary Save Function - Guaranteed Updates Everywhere
  const handleSave = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!canEditSettings) return;

    updateTenant(currentTenant.id, {
      name: name.trim() || currentTenant.name,
      municipalityOrCity: city.trim() || currentTenant.municipalityOrCity,
      province: province.trim() || currentTenant.province,
      region: region.trim() || currentTenant.region,
      district: district.trim(),
      postalCode: postalCode.trim(),
      captainName: captain.trim() || currentTenant.captainName,
      secretaryName: secretary.trim(),
      treasurerName: treasurer.trim(),
      contactNumber: contact.trim(),
      email: email.trim(),
      hallAddress: address.trim(),
      logoUrl: logoUrl || '',
      secondaryLogoUrl: secondaryLogoUrl || '',
      customDomain: customDomain.trim(),
      deploymentEnv,
      databaseType,
      databaseName: databaseName.trim(),
      databaseHost: databaseHost.trim(),
      annualBudget: Number(annualBudget) || 0,
      supplementalBudget: Number(supplementalBudget) || 0,
      budgetYear: Number(budgetYear) || new Date().getFullYear(),
      budgetOrdinanceRef: budgetOrdinanceRef.trim(),
      puroks: puroksList,
      screensaverTimeoutMinutes,
    });

    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 4500);
  };

  const handleSelectScreensaverTimeout = (minutes: ScreensaverTimeoutMinutes) => {
    if (!canEditSettings) return;
    setScreensaverTimeoutMinutes(minutes);
    updateTenant(currentTenant.id, { screensaverTimeoutMinutes: minutes });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  // Purok Actions
  const handleAddPurok = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSettings || !newPurokName.trim()) return;
    const updated = [...puroksList, newPurokName.trim()];
    setPuroksList(updated);
    updateTenant(currentTenant.id, { puroks: updated });
    setNewPurokName('');
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  const handleRemovePurok = (indexToRemove: number) => {
    if (!canEditSettings) return;
    const updated = puroksList.filter((_, idx) => idx !== indexToRemove);
    setPuroksList(updated);
    updateTenant(currentTenant.id, { puroks: updated });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  const handleSelectPresetLogo = (presetUrl: string) => {
    if (!canEditSettings) return;
    setLogoUrl(presetUrl);
    updateTenant(currentTenant.id, { logoUrl: presetUrl });
    setUploadNotice(true);
    setTimeout(() => setUploadNotice(false), 3000);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  // Standalone Database Export & Download
  const handleDownloadBackup = () => {
    const jsonStr = exportDatabaseBackup();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name.replace(/\s+/g, '_')}_Database_Backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Restore Database Backup
  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canEditSettings) return;
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        const success = importDatabaseBackup(content);
        if (success) {
          setStatusAlert({
            type: 'success',
            message: 'Database snapshot verified and successfully restored! All records, clearances, consultations, and budget allocations are updated.',
          });
          setSavedNotice(true);
        } else {
          setStatusAlert({
            type: 'error',
            message: 'Failed to restore database. Please ensure the file is a valid BPMS JSON snapshot (BPMS_STANDALONE_BACKUP_V1) containing an authoritative barangay identity.',
          });
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Reset ALL Data except Barangay Identity, Seal, Users, and Budget
  const handleResetAllData = () => {
    if (!canEditSettings) return;
    setShowResetConfirmModal(true);
  };

  const handleConfirmResetExecution = () => {
    if (!canEditSettings) return;
    resetOperationalData();
    setShowResetConfirmModal(false);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 4500);
  };

  if (currentUser.role !== 'punong_barangay' && currentUser.role !== 'system_admin') {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-8 sm:p-12 text-center max-w-xl mx-auto my-8 sm:my-14 shadow-xs space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto shadow-2xs">
          <Lock className="w-8 h-8" />
        </div>
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 bg-amber-100/80 px-2.5 py-1 rounded-full border border-amber-200">
            Restricted Module · Administrator Authorization Required
          </span>
          <h2 className="text-xl font-black text-[#233B63] mt-3">
            Barangay Settings is Locked
          </h2>
          <p className="text-xs text-slate-600 mt-2 max-w-md mx-auto leading-relaxed">
            Under Republic Act No. 7160 (Local Government Code of 1991), official Barangay configuration, seals, domain bindings, and database backup tools can only be accessed and modified by the <strong>Punong Barangay</strong> or <strong>System Administrator</strong>.
          </p>
        </div>

        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 max-w-sm mx-auto">
          <div>Current User: <strong>{currentUser.name}</strong></div>
          <div className="text-slate-500 text-[11px] mt-0.5">Role: {currentUser.designation}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 lg:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="w-14 h-14 rounded-2xl bg-white border border-[#C7DCF8] p-1.5 shadow-xs flex items-center justify-center shrink-0 overflow-hidden">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt="Barangay Seal"
                className="w-full h-full object-contain"
              />
            ) : (
              <Building2 className="w-7 h-7 text-[#233B63]" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#233B63] uppercase tracking-wider">SYSTEM CONFIGURATION</span>
              <span className="text-slate-300">·</span>
              <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded">
                Barangay PMS Sovereign Deployment
              </span>
            </div>
            <h1 className="text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5">
              Barangay Profile, Domain &amp; Standalone Database
            </h1>
            
          </div>
        </div>

        {canEditSettings && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleSave()}
              className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer ${
                savedNotice
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-[#233B63] hover:bg-[#1a2d4c] text-white'
              }`}
            >
              <Check className="w-4 h-4" />
              <span>{savedNotice ? 'Changes Saved Live!' : 'Save Barangay Configuration'}</span>
            </button>
          </div>
        )}
      </div>

      {!canEditSettings && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs font-medium flex items-start gap-2.5 shadow-xs">
          <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>
            <strong>Mobile View-Only Mode:</strong> Barangay settings, official seals, puroks, domain configuration, and database restore/reset controls cannot be edited on mobile devices. Use a desktop workstation to update settings.
          </span>
        </div>
      )}

      {/* Persistent Success Alert Banner */}
      {savedNotice && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-semibold flex items-center justify-between shadow-xs animate-in fade-in slide-in-from-top-1">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>
              <strong>Barangay Settings Saved Successfully!</strong> All navigation titles, Punong Barangay signatories, official clearance letterheads, and reports across the portal are updated immediately.
            </span>
          </div>
          <span className="text-[11px] text-emerald-600 font-medium">Auto-Synced</span>
        </div>
      )}

      {/* Dynamic Status Alert (Restores, File notices, Errors) */}
      {statusAlert && (
        <div
          className={`p-3.5 rounded-xl text-xs font-semibold flex items-center justify-between shadow-xs animate-in fade-in slide-in-from-top-1 ${
            statusAlert.type === 'error'
              ? 'bg-rose-50 border border-rose-200 text-rose-800'
              : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {statusAlert.type === 'error' ? (
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            )}
            <span>{statusAlert.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusAlert(null)}
            className="text-[11px] font-bold underline cursor-pointer hover:opacity-80"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Tabs Navigation */}
      <div className="flex border-b border-slate-200 gap-2 overflow-x-auto text-xs font-semibold">
        <button
          onClick={() => setActiveTab('profile')}
          className={`pb-3 px-3 flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
            activeTab === 'profile'
              ? 'border-[#233B63] text-[#233B63] font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Barangay Identity &amp; Official Seal</span>
        </button>

        {ENABLE_BUDGET_SETTINGS_TAB && (
          <button
            onClick={() => setActiveTab('budget')}
            className={`pb-3 px-3 flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
              activeTab === 'budget'
                ? 'border-[#233B63] text-[#233B63] font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Coins className="w-4 h-4" />
            <span>Annual &amp; Supplemental Budget</span>
          </button>
        )}

        <button
          onClick={() => setActiveTab('puroks')}
          className={`pb-3 px-3 flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
            activeTab === 'puroks'
              ? 'border-[#233B63] text-[#233B63] font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Territorial Puroks / Zones ({puroksList.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('domain')}
          className={`pb-3 px-3 flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
            activeTab === 'domain'
              ? 'border-[#233B63] text-[#233B63] font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Globe className="w-4 h-4" />
          <span>Custom Domain &amp; Hosting Setup</span>
        </button>

        <button
          onClick={() => setActiveTab('database')}
          className={`pb-3 px-3 flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
            activeTab === 'database'
              ? 'border-[#233B63] text-[#233B63] font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Database className="w-4 h-4" />
          <span>Local &amp; Cloud Storage</span>
        </button>
      </div>

      {/* TAB 1: Barangay Profile & Official Seal */}
      {activeTab === 'profile' && (
        <form onSubmit={handleSave} className="space-y-6">
          {/* SECTION: Official Logo Upload & Live Previews */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-sm text-[#233B63] flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-blue-600" /> Official Barangay Seal &amp; Logo
                </h3>
                
              </div>
              <span className="px-2.5 py-1 text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 rounded-lg">
                Applied Site-Wide
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              {/* Logo Drag & Drop / Preview Box */}
              <div className="lg:col-span-5 flex flex-col items-center">
                <div
                  onDragOver={(e) => {
                    if (!canEditSettings) return;
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDropLogo}
                  onClick={() => {
                    if (canEditSettings) {
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`w-full max-w-sm p-5 rounded-2xl border-2 border-dashed transition-all flex flex-col items-center justify-center text-center group ${
                    !canEditSettings
                      ? 'border-slate-200 bg-slate-50/70 cursor-default'
                      : isDragging
                        ? 'border-blue-500 bg-blue-50 cursor-pointer'
                        : 'border-slate-300 hover:border-[#233B63] bg-slate-50/70 hover:bg-slate-50 cursor-pointer'
                  }`}
                >
                  <div className="relative mb-3">
                    <div className="w-28 h-28 rounded-2xl bg-white border border-slate-200 shadow-md p-2 flex items-center justify-center overflow-hidden">
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt="Official Seal"
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <Building2 className="w-12 h-12 text-slate-300" />
                      )}
                    </div>
                    <div className="absolute -bottom-1 -right-1 bg-emerald-500 text-white rounded-full p-1 shadow-xs" title="Official Seal Active">
                      <Check className="w-3.5 h-3.5" />
                    </div>
                  </div>

                  {canEditSettings ? (
                    <>
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleLogoUpload}
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        className="hidden"
                      />

                      <div className="text-xs font-bold text-[#233B63] flex items-center gap-1.5 group-hover:text-blue-700">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Click or Drag &amp; Drop Official Seal</span>
                      </div>
                      <span className="text-[11px] text-slate-400 mt-1">
                        Supports PNG, JPG, WebP, SVG (Auto-compressed)
                      </span>
                    </>
                  ) : (
                    <span className="text-[11px] font-semibold text-slate-500">
                      Official Seal · View-only on mobile
                    </span>
                  )}
                </div>

                {uploadNotice && (
                  <p className="text-[11px] font-bold text-emerald-600 mt-2 flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Barangay logo updated and active site-wide!
                  </p>
                )}

                {/* Right Report Header Logo (Province / City Seal) */}
                <div className="w-full max-w-sm mt-4 pt-4 border-t border-slate-200/80 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#233B63]">
                      Right Header Logo (Province / City Seal)
                    </span>
                    {canEditSettings && secondaryLogoUrl && (
                      <button
                        type="button"
                        onClick={handleResetSecondaryLogo}
                        className="text-[11px] font-semibold text-slate-500 hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>

                  <div
                    onDragOver={(e) => {
                      if (!canEditSettings) return;
                      e.preventDefault();
                      setIsDraggingSecondary(true);
                    }}
                    onDragLeave={() => setIsDraggingSecondary(false)}
                    onDrop={handleDropSecondaryLogo}
                    onClick={() => {
                      if (canEditSettings) {
                        secondaryFileInputRef.current?.click();
                      }
                    }}
                    className={`w-full p-3.5 rounded-2xl border-2 border-dashed transition-all flex items-center gap-3.5 group ${
                      !canEditSettings
                        ? 'border-slate-200 bg-slate-50/70 cursor-default'
                        : isDraggingSecondary
                          ? 'border-blue-500 bg-blue-50 cursor-pointer'
                          : 'border-slate-300 hover:border-[#233B63] bg-slate-50/70 hover:bg-slate-50 cursor-pointer'
                    }`}
                  >
                    <div className="w-16 h-16 rounded-full bg-white border border-slate-200 shadow-xs p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                      {secondaryLogoUrl ? (
                        <img
                          src={secondaryLogoUrl}
                          alt="Province or City Seal"
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center text-slate-500">
                          <ShieldCheck className="w-6 h-6 text-blue-700" />
                          <span className="text-[7px] font-bold uppercase tracking-tighter">OFFICIAL</span>
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 text-left flex-1">
                      {canEditSettings ? (
                        <>
                          <input
                            type="file"
                            ref={secondaryFileInputRef}
                            onChange={handleSecondaryLogoUpload}
                            accept="image/png,image/jpeg,image/webp,image/svg+xml"
                            className="hidden"
                          />
                          <div className="text-xs font-bold text-[#233B63] flex items-center gap-1.5 group-hover:text-blue-700">
                            <Upload className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              {secondaryLogoUrl ? 'Replace Province / City Logo' : 'Upload Province / City Logo'}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-400 block mt-0.5">
                            Shown on the right side of printed reports &amp; certificates
                          </span>
                        </>
                      ) : (
                        <span className="text-[11px] font-semibold text-slate-500">
                          Right Header Seal · View-only on mobile
                        </span>
                      )}
                    </div>
                  </div>

                  {secondaryUploadNotice && (
                    <p className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> Right header logo updated for all reports &amp; certificates!
                    </p>
                  )}
                </div>
              </div>

              {/* Preset Official Seals & Quick Selector */}
              <div className="lg:col-span-7 space-y-3.5">
                {canEditSettings && (
                  <div>
                    <span className="text-xs font-bold text-slate-700 block mb-1.5">
                      Or Choose from Authentic Philippine Seal Presets:
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleSelectPresetLogo(PRESET_GOLD_SUN_SEAL)}
                        className="p-2.5 rounded-xl border border-slate-200 hover:border-blue-500 bg-white hover:bg-blue-50/50 flex flex-col items-center gap-2 text-center transition-all shadow-2xs group cursor-pointer"
                      >
                        <div className="w-12 h-12 p-1 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center">
                          <img src={PRESET_GOLD_SUN_SEAL} alt="Gold Sun" className="w-full h-full object-contain" />
                        </div>
                        <span className="text-[11px] font-semibold text-slate-700 leading-tight">Gold Sun Seal</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSelectPresetLogo(PRESET_GREEN_SHIELD_SEAL)}
                        className="p-2.5 rounded-xl border border-slate-200 hover:border-blue-500 bg-white hover:bg-blue-50/50 flex flex-col items-center gap-2 text-center transition-all shadow-2xs group cursor-pointer"
                      >
                        <div className="w-12 h-12 p-1 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center">
                          <img src={PRESET_GREEN_SHIELD_SEAL} alt="Green Shield" className="w-full h-full object-contain" />
                        </div>
                        <span className="text-[11px] font-semibold text-slate-700 leading-tight">Green Shield</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSelectPresetLogo(PRESET_EAGLE_SEAL)}
                        className="p-2.5 rounded-xl border border-slate-200 hover:border-blue-500 bg-white hover:bg-blue-50/50 flex flex-col items-center gap-2 text-center transition-all shadow-2xs group cursor-pointer"
                      >
                        <div className="w-12 h-12 p-1 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center">
                          <img src={PRESET_EAGLE_SEAL} alt="Golden Star Crest" className="w-full h-full object-contain" />
                        </div>
                        <span className="text-[11px] font-semibold text-slate-700 leading-tight">Star Crest</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSelectPresetLogo(PRESET_BAGONG_PILIPINAS)}
                        className="p-2.5 rounded-xl border border-slate-200 hover:border-blue-500 bg-white hover:bg-blue-50/50 flex flex-col items-center gap-2 text-center transition-all shadow-2xs group cursor-pointer"
                      >
                        <div className="w-12 h-12 p-1 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center">
                          <img src={PRESET_BAGONG_PILIPINAS} alt="Bagong Pilipinas" className="w-full h-full object-contain" />
                        </div>
                        <span className="text-[11px] font-semibold text-slate-700 leading-tight">Bagong Pilipinas</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Live Preview Letterhead Simulation */}
                {(() => {
                  const previewHeader = formatBarangayHeaderLines({
                    ...currentTenant,
                    name,
                    municipalityOrCity: city,
                    province,
                    region,
                    hallAddress: address,
                    contactNumber: contact,
                    email,
                  });
                  return (
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                      <span className="font-bold text-slate-600 block mb-1.5 text-[11px] uppercase tracking-wider">
                        Live Letterhead Preview (As printed on Official Clearances &amp; Reports)
                      </span>
                      <div className="bg-white p-3.5 rounded-lg border border-slate-200/80 shadow-2xs flex items-center justify-between gap-3">
                        <div className="w-12 h-12 shrink-0 flex items-center justify-center p-1 border border-slate-200 rounded-full overflow-hidden">
                          {logoUrl ? (
                            <img src={logoUrl} alt="Barangay Seal" className="w-full h-full object-contain" />
                          ) : (
                            <Building2 className="w-5 h-5 text-slate-300" />
                          )}
                        </div>
                        <div className="text-center text-[11px] leading-snug min-w-0 flex-1">
                          <p className="uppercase text-slate-500 font-serif text-[9px] tracking-wider">
                            {previewHeader.republicLine}
                          </p>
                          {previewHeader.locationLine && (
                            <p className="text-[10px] text-slate-500">{previewHeader.locationLine}</p>
                          )}
                          {previewHeader.lguLine && (
                            <p className="text-[10px] font-semibold text-slate-700">{previewHeader.lguLine}</p>
                          )}
                          <p className="font-extrabold text-[#233B63] uppercase text-xs tracking-wide mt-0.5">
                            {previewHeader.barangayName}
                          </p>
                          <p className="text-[9px] font-bold uppercase tracking-wider text-slate-700">
                            Office of the Punong Barangay
                          </p>
                          {previewHeader.contactLine && (
                            <p className="text-[9px] text-slate-500 truncate mt-0.5">
                              {previewHeader.contactLine}
                            </p>
                          )}
                        </div>
                        <div className="w-12 h-12 shrink-0 flex items-center justify-center p-1 border border-slate-200 rounded-full overflow-hidden bg-slate-50/50">
                          {secondaryLogoUrl ? (
                            <img
                              src={secondaryLogoUrl}
                              alt="Province or City Seal"
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center text-slate-500">
                              <ShieldCheck className="w-5 h-5 text-blue-700" />
                              <span className="text-[6px] font-bold uppercase tracking-tighter">OFFICIAL</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>

          {/* SECTION: LGU Profile Data */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <h3 className="font-bold text-sm text-[#233B63] border-b border-slate-100 pb-2">
              Official Local Government Unit Information
            </h3>

            <fieldset disabled={!canEditSettings} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Barangay Official Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Barangay San Isidro"
                  className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-blue-500 focus:bg-white bg-slate-50/50 font-semibold"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Municipality / City *</label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Quezon City"
                  className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-blue-500 focus:bg-white bg-slate-50/50"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Province *</label>
                <input
                  type="text"
                  required
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  placeholder="e.g. Metro Manila"
                  className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-blue-500 focus:bg-white bg-slate-50/50"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Region</label>
                <input
                  type="text"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  placeholder="e.g. National Capital Region (NCR)"
                  className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-blue-500 focus:bg-white bg-slate-50/50"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Legislative District</label>
                <input
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="e.g. District IV"
                  className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-blue-500 focus:bg-white bg-slate-50/50"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Postal / ZIP Code</label>
                <input
                  type="text"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="e.g. 1100"
                  className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-blue-500 focus:bg-white bg-slate-50/50"
                />
              </div>
            </div>

            <div className="border-t border-slate-100 pt-3">
              <span className="font-bold text-xs text-slate-700 block mb-2">Key Executive Signatories</span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Punong Barangay (Captain) *</label>
                  <input
                    type="text"
                    required
                    value={captain}
                    onChange={(e) => setCaptain(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-blue-500 focus:bg-white bg-slate-50/50 font-bold text-[#233B63]"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">Signs clearances &amp; executive orders</span>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Barangay Secretary</label>
                  <input
                    type="text"
                    value={secretary}
                    onChange={(e) => setSecretary(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-blue-500 focus:bg-white bg-slate-50/50"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">Certifies resolutions &amp; RBI sheets</span>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Barangay Treasurer</label>
                  <input
                    type="text"
                    value={treasurer}
                    onChange={(e) => setTreasurer(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-blue-500 focus:bg-white bg-slate-50/50"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">Issues ORs &amp; certifies AIP funds</span>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-3">
              <span className="font-bold text-xs text-slate-700 block mb-2">Contact &amp; Physical Hall Address</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Official Hotline / Telephone</label>
                  <input
                    type="text"
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-blue-500 focus:bg-white bg-slate-50/50"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Official Email Address</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-blue-500 focus:bg-white bg-slate-50/50"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="font-semibold text-slate-700 block mb-1">Barangay Hall Physical Address</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-blue-500 focus:bg-white bg-slate-50/50"
                  />
                </div>
              </div>
            </div>
            </fieldset>

            {/* Bottom Save Action Button */}
            {canEditSettings && (
              <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  Changes update all clearance printouts, executive dashboard, and audit logs immediately.
                </span>

                <button
                  type="submit"
                  className={`px-6 py-2.5 rounded-xl font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer ${
                    savedNotice
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-[#233B63] hover:bg-[#1a2d4c] text-white'
                  }`}
                >
                  <Check className="w-4 h-4" />
                  <span>{savedNotice ? 'Settings Saved!' : 'Save Barangay Configuration'}</span>
                </button>
              </div>
            )}
          </div>

          {/* SECTION: Idle Screensaver & Auto-Lock */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-sm text-[#233B63] flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-blue-600" /> Idle Screensaver &amp; Auto-Lock
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  When there is no mouse, touch, or keyboard activity for the selected duration, the screen switches to only the Barangay background logo and locks the session. Any movement returns to the Official Sign-In window.
                </p>
              </div>
              <span
                className={`px-2.5 py-1 text-[11px] font-bold rounded-lg border shrink-0 self-start sm:self-center ${
                  screensaverTimeoutMinutes > 0
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-50 text-slate-600 border-slate-200'
                }`}
              >
                {screensaverTimeoutMinutes > 0
                  ? `Active · ${screensaverTimeoutMinutes} min`
                  : 'Disabled'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(
                [
                  { value: 0 as ScreensaverTimeoutMinutes, label: 'Off', desc: 'Stay open without auto-lock' },
                  { value: 5 as ScreensaverTimeoutMinutes, label: '5 Minutes', desc: 'Frontline & shared desks' },
                  { value: 10 as ScreensaverTimeoutMinutes, label: '10 Minutes', desc: 'Balanced office security' },
                  { value: 30 as ScreensaverTimeoutMinutes, label: '30 Minutes', desc: 'Extended workstation use' },
                ] as const
              ).map((opt) => {
                const isSelected = screensaverTimeoutMinutes === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={!canEditSettings}
                    onClick={() => handleSelectScreensaverTimeout(opt.value)}
                    className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-1.5 ${
                      !canEditSettings
                        ? 'opacity-70 cursor-default'
                        : 'cursor-pointer'
                    } ${
                      isSelected
                        ? 'border-[#233B63] bg-[#E8F1FC]/70 ring-1 ring-[#233B63]/20 shadow-xs'
                        : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#233B63]">
                        <Clock className="w-3.5 h-3.5 text-blue-600" />
                        {opt.label}
                      </span>
                      {isSelected && (
                        <span className="w-4 h-4 rounded-full bg-[#233B63] text-white flex items-center justify-center shrink-0">
                          <Check className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-500 leading-snug">{opt.desc}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
              <div className="flex items-center gap-2 text-slate-500">
                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  {screensaverTimeoutMinutes > 0
                    ? `After ${screensaverTimeoutMinutes} minutes with no movement, the screen displays only the Barangay logo and requires official sign-in upon waking.`
                    : 'Enable a 5, 10, or 30 minute timeout to automatically show the Barangay logo screensaver and lock unattended sessions.'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setScreensaverPreviewOpen(true)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[#233B63] font-bold text-xs inline-flex items-center gap-1.5 shadow-2xs transition-colors shrink-0 cursor-pointer self-start sm:self-center"
              >
                <Eye className="w-3.5 h-3.5 text-blue-600" />
                <span>Preview Screensaver</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* TAB: Annual & Supplemental Budget */}
      {ENABLE_BUDGET_SETTINGS_TAB && activeTab === 'budget' && (
        <div className="space-y-5">
          {/* Top Info Banner */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#233B63] uppercase tracking-wider">STATUTORY FINANCE</span>
                <span className="text-slate-300">·</span>
                <span className="text-xs text-slate-500">RA 7160 Local Government Code</span>
              </div>
              <h3 className="text-lg font-extrabold text-[#233B63] mt-0.5 flex items-center gap-2">
                <Coins className="w-5 h-5 text-amber-600" /> Annual &amp; Supplemental Budget Configuration
              </h3>
              
            </div>

            <button
              type="button"
              onClick={() => handleSave()}
              className="px-5 py-2.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs cursor-pointer transition-colors shrink-0"
            >
              <Check className="w-4 h-4" />
              <span>{savedNotice ? 'Budget Saved Live!' : 'Save Barangay Budget'}</span>
            </button>
          </div>

          {/* Quick Metrics Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide block">Approved Annual Budget</span>
              <div className="text-xl font-extrabold text-[#233B63] tabular-nums mt-1">
                ₱{Number(annualBudget).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-blue-700 font-medium mt-1">Main General Fund Appropriation</div>
            </div>

            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide block">Supplemental Budget</span>
              <div className="text-xl font-extrabold text-amber-900 tabular-nums mt-1">
                ₱{Number(supplementalBudget).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-amber-700 font-medium mt-1">Authorized Supplemental Funds</div>
            </div>

            <div className="p-4 bg-[#E5EFFB] rounded-2xl border border-[#C7DCF8] shadow-xs">
              <span className="text-[11px] font-bold text-[#233B63] uppercase tracking-wide block">Total Authorized Budget</span>
              <div className="text-xl font-extrabold text-[#233B63] tabular-nums mt-1">
                ₱{(Number(annualBudget) + Number(supplementalBudget)).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-blue-800 font-semibold mt-1">Legal Spending Ceiling (Annual + Supp.)</div>
            </div>

            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide block">Programmed in AIP PPAs</span>
              <div className="text-xl font-extrabold text-slate-800 tabular-nums mt-1">
                ₱{ppas.reduce((s, p) => s + p.approvedBudget, 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">{ppas.length} Programmed Line Items</div>
            </div>

            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide block">Total Obligated / Committed</span>
              <div className="text-xl font-extrabold text-amber-900 tabular-nums mt-1">
                ₱{ppas.reduce((s, p) => s + p.obligatedAmount, 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-amber-700 font-medium mt-1">Certified for Purchase Requests</div>
            </div>

            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide block">Total Disbursed (Paid)</span>
              <div className="text-xl font-extrabold text-teal-900 tabular-nums mt-1">
                ₱{ppas.reduce((s, p) => s + p.disbursedAmount, 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-teal-700 font-medium mt-1">Released via Checks &amp; DVs</div>
            </div>

            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide block">Unprogrammed Reserve</span>
              <div className="text-xl font-extrabold text-slate-800 tabular-nums mt-1">
                ₱{Math.max(0, (Number(annualBudget) + Number(supplementalBudget)) - ppas.reduce((s, p) => s + p.approvedBudget, 0)).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-slate-500 font-medium mt-1">Available for New AIP Line Items</div>
            </div>

            <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-200 shadow-xs">
              <span className="text-[11px] font-bold text-emerald-900 uppercase tracking-wide block">Uncommitted Cash Balance</span>
              <div className="text-xl font-extrabold text-emerald-950 tabular-nums mt-1">
                ₱{Math.max(0, (Number(annualBudget) + Number(supplementalBudget)) - ppas.reduce((s, p) => s + p.obligatedAmount, 0)).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-emerald-700 font-semibold mt-1">Remaining Legal Spending Authority</div>
            </div>
          </div>

          {/* Form Controls */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-5">
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-sm text-[#233B63]">Barangay Appropriation Controls</h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Directly edit the annual and supplemental budget allocations. Changes persist in standalone storage and propagate to all modules.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
              {/* Annual Budget Control */}
              <div className="space-y-3 p-4 bg-slate-50/70 rounded-xl border border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                    <Coins className="w-4 h-4 text-amber-600" /> Annual Budget Amount (₱) *
                  </label>
                  <span className="text-[11px] text-blue-700 font-semibold">General Fund</span>
                </div>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 font-bold">₱</span>
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    value={annualBudget}
                    onChange={(e) => setAnnualBudget(Number(e.target.value) || 0)}
                    className="w-full pl-8 pr-3 py-2.5 border border-slate-300 rounded-xl font-mono text-sm font-bold text-slate-800 focus:outline-blue-500 bg-white"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="text-[10px] text-slate-400 font-semibold self-center mr-1">Quick Presets:</span>
                  {[12000000, 15000000, 18500000, 20000000, 25000000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAnnualBudget(preset)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-mono font-medium transition-colors cursor-pointer ${
                        annualBudget === preset
                          ? 'bg-[#233B63] text-white'
                          : 'bg-white hover:bg-slate-200 text-slate-700 border border-slate-200'
                      }`}
                    >
                      ₱{(preset / 1000000).toFixed(1)}M
                    </button>
                  ))}
                </div>
              </div>

              {/* Supplemental Budget Control */}
              <div className="space-y-3 p-4 bg-slate-50/70 rounded-xl border border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-emerald-600" /> Supplemental Budget Amount (₱) *
                  </label>
                  <span className="text-[11px] text-amber-700 font-semibold">Supplemental Ordinances</span>
                </div>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 font-bold">₱</span>
                  <input
                    type="number"
                    min="0"
                    step="5000"
                    value={supplementalBudget}
                    onChange={(e) => setSupplementalBudget(Number(e.target.value) || 0)}
                    className="w-full pl-8 pr-3 py-2.5 border border-slate-300 rounded-xl font-mono text-sm font-bold text-slate-800 focus:outline-blue-500 bg-white"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="text-[10px] text-slate-400 font-semibold self-center mr-1">Quick Adjust:</span>
                  {[0, 500000, 850000, 1200000, 2000000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setSupplementalBudget(preset)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-mono font-medium transition-colors cursor-pointer ${
                        supplementalBudget === preset
                          ? 'bg-amber-700 text-white'
                          : 'bg-white hover:bg-slate-200 text-slate-700 border border-slate-200'
                      }`}
                    >
                      {preset === 0 ? '₱0.00' : `₱${(preset / 1000).toLocaleString()}k`}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setSupplementalBudget((prev) => prev + 250000)}
                    className="px-2 py-1 rounded-lg text-[11px] font-medium bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 cursor-pointer"
                  >
                    + ₱250k
                  </button>
                </div>
              </div>

              {/* Fiscal Year & Ordinance Reference */}
              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700 block">Fiscal Year</label>
                <input
                  type="number"
                  value={budgetYear}
                  onChange={(e) => setBudgetYear(Number(e.target.value) || new Date().getFullYear())}
                  className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-blue-500 bg-slate-50/50"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700 block">Enacted Appropriation Ordinance Reference</label>
                <input
                  type="text"
                  value={budgetOrdinanceRef}
                  onChange={(e) => setBudgetOrdinanceRef(e.target.value)}
                  placeholder={`e.g. Barangay Appropriation Ordinance No. 01-${new Date().getFullYear()}`}
                  className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-blue-500 bg-slate-50/50"
                />
              </div>
            </div>

            {/* Save Button */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Updating the budget updates all statutory allocations, procurement ceilings, and executive widgets immediately.
              </span>

              <button
                type="button"
                onClick={() => handleSave()}
                className={`px-6 py-2.5 rounded-xl font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer ${
                  savedNotice
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-[#233B63] hover:bg-[#1a2d4c] text-white'
                }`}
              >
                <Check className="w-4 h-4" />
                <span>{savedNotice ? 'Budget Saved!' : 'Save Barangay Budget'}</span>
              </button>
            </div>
          </div>

          {/* Statutory Allocations Recalculation Preview (RA 7160) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h4 className="font-bold text-sm text-[#233B63] flex items-center gap-2">
                  <Shield className="w-4 h-4 text-blue-600" /> Statutory Earmarks &amp; Allocations Breakdown (RA 7160)
                </h4>
                
              </div>
              <span className="px-2.5 py-1 text-[11px] font-bold bg-blue-50 text-blue-800 rounded-lg border border-blue-200">
                Auto-Computed Mandates
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-slate-500 text-[10px] uppercase font-bold block">20% BDF (Dev Fund)</span>
                <div className="font-extrabold text-[#233B63] text-sm mt-1">
                  ₱{(Number(annualBudget) * 0.20).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                </div>
                <span className="text-[10px] text-slate-400 mt-0.5 block">Capital outlays</span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-slate-500 text-[10px] uppercase font-bold block">5% BDRRMF (Disaster)</span>
                <div className="font-extrabold text-[#233B63] text-sm mt-1">
                  ₱{(Number(annualBudget) * 0.05).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                </div>
                <span className="text-[10px] text-slate-400 mt-0.5 block">DRRM &amp; QRF</span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-slate-500 text-[10px] uppercase font-bold block">10% SK Youth Fund</span>
                <div className="font-extrabold text-[#233B63] text-sm mt-1">
                  ₱{(Number(annualBudget) * 0.10).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                </div>
                <span className="text-[10px] text-slate-400 mt-0.5 block">Youth Council</span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-slate-500 text-[10px] uppercase font-bold block">5% GAD (Gender)</span>
                <div className="font-extrabold text-[#233B63] text-sm mt-1">
                  ₱{(Number(annualBudget) * 0.05).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                </div>
                <span className="text-[10px] text-slate-400 mt-0.5 block">Women &amp; Family</span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-slate-500 text-[10px] uppercase font-bold block">1% BCPC (Children)</span>
                <div className="font-extrabold text-[#233B63] text-sm mt-1">
                  ₱{(Number(annualBudget) * 0.01).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                </div>
                <span className="text-[10px] text-slate-400 mt-0.5 block">Child Protection</span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-slate-500 text-[10px] uppercase font-bold block">55% PS Ceiling</span>
                <div className="font-extrabold text-[#233B63] text-sm mt-1">
                  ₱{(Number(annualBudget) * 0.55).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                </div>
                <span className="text-[10px] text-slate-400 mt-0.5 block">Personnel Services</span>
              </div>
            </div>
          </div>

          {/* Module Lineage Explanation Card */}
          <div className="p-4 bg-blue-50/60 rounded-2xl border border-blue-200/80 text-xs text-blue-950 space-y-2">
            <span className="font-bold block text-blue-900 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-blue-700" /> Real-Time Cross-Module Budget Lineage &amp; Automatic Adjustments:
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px] text-blue-900/90 pt-1">
              <div className="p-2.5 bg-white rounded-xl border border-blue-200">
                <strong>Module 7 (Plans &amp; Budget):</strong>
                <p className="text-slate-600 mt-0.5">Statutory earmark bars and AIP allocation ceilings calculate live from the updated Annual &amp; Supplemental values.</p>
              </div>
              <div className="p-2.5 bg-white rounded-xl border border-blue-200">
                <strong>Module 8 (Procurement BAC &amp; RFQs):</strong>
                <p className="text-slate-600 mt-0.5">Validates Purchase Requests against uncommitted PPA balances, enforcing hard-stops if costs exceed appropriations.</p>
              </div>
              <div className="p-2.5 bg-white rounded-xl border border-blue-200">
                <strong>Executive Dashboard &amp; Analytics:</strong>
                <p className="text-slate-600 mt-0.5">Captain's overview summary card and reports instantly adjust available balances and obligation rates.</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Territorial Puroks / Zones */}
      {activeTab === 'puroks' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-sm text-[#233B63] flex items-center gap-2">
                <Layers className="w-4 h-4 text-blue-600" /> Territorial Puroks &amp; Zoning
              </h3>
              
            </div>
            <span className="px-2.5 py-1 text-xs font-bold bg-slate-100 text-slate-700 rounded-lg">
              {puroksList.length} Active Puroks
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {puroksList.map((p, idx) => {
              const purokResidentsCount = residents.filter((r) => r.purok === p).length;
              const purokHouseholdsCount = households.filter((h) => h.purok === p).length;

              return (
                <div
                  key={idx}
                  className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between text-xs group hover:border-slate-300 transition-colors"
                >
                  <div>
                    <span className="font-bold text-slate-800 block">{p}</span>
                    <span className="text-[10px] text-slate-500 mt-0.5 block">
                      Sector {idx + 1} · <strong className="text-[#233B63]">{purokResidentsCount}</strong> Inhabitants · <strong className="text-slate-700">{purokHouseholdsCount}</strong> Households
                    </span>
                  </div>
                  {canEditSettings && (
                    <button
                      type="button"
                      onClick={() => handleRemovePurok(idx)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                      title={`Remove ${p}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {canEditSettings && (
            <form onSubmit={handleAddPurok} className="flex gap-2 pt-2 border-t border-slate-100 max-w-md">
              <input
                type="text"
                value={newPurokName}
                onChange={(e) => setNewPurokName(e.target.value)}
                placeholder="e.g. Purok 6 Riverside"
                className="flex-1 p-2.5 border border-slate-300 rounded-xl text-xs focus:outline-blue-500 bg-slate-50/50"
              />
              <button
                type="submit"
                disabled={!newPurokName.trim()}
                className="px-4 py-2.5 bg-[#233B63] hover:bg-slate-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" /> Add Purok
              </button>
            </form>
          )}
        </div>
      )}

      {/* TAB 3: Custom Domain & Hosting Setup */}
      {activeTab === 'domain' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="font-bold text-sm text-[#233B63] flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-600" /> Dedicated Domain &amp; Standalone Hosting Setup
            </h3>
            
          </div>

          <fieldset disabled={!canEditSettings} className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Official Custom Domain</label>
              <input
                type="text"
                value={customDomain}
                onChange={(e) => setCustomDomain(e.target.value)}
                placeholder="e.g. portal.barangay.gov.ph"
                className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-blue-500 font-mono text-slate-800 bg-slate-50/50"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Primary FQDN for your barangay online portal
              </span>
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">Deployment Instance Mode</label>
              <select
                value={deploymentEnv}
                onChange={(e) => setDeploymentEnv(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-blue-500 bg-slate-50/50"
              >
                <option value="Production Standalone Instance">Production Standalone Instance (Self-Hosted)</option>
                <option value="Municipal Cloud Host">Municipal LGU Cloud Host</option>
                <option value="Local Intranet Server">Barangay Hall Local LAN Intranet</option>
              </select>
              <span className="text-[11px] text-slate-400 mt-1 block">
                Barangay PMS isolated deployment mode
              </span>
            </div>
          </fieldset>

          {/* DNS Records Guide */}
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs space-y-3">
            <div className="font-bold text-[#233B63] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>DNS Configuration for Your Own Domain (LGU IT Instructions)</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-[11px] bg-white rounded-lg border border-slate-200">
                <thead className="bg-slate-100 text-slate-700">
                  <tr>
                    <th className="p-2 border-b border-slate-200">Type</th>
                    <th className="p-2 border-b border-slate-200">Host / Name</th>
                    <th className="p-2 border-b border-slate-200">Points To (Target)</th>
                    <th className="p-2 border-b border-slate-200">TTL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  <tr>
                    <td className="p-2 font-bold text-blue-700">CNAME</td>
                    <td className="p-2">{customDomain.split('.')[0] || 'portal'}</td>
                    <td className="p-2">your-lgu-server.gov.ph</td>
                    <td className="p-2 text-slate-500">3600 (Auto)</td>
                  </tr>
                  <tr>
                    <td className="p-2 font-bold text-emerald-700">A</td>
                    <td className="p-2">@ (Apex)</td>
                    <td className="p-2">YOUR_SERVER_STATIC_IP</td>
                    <td className="p-2 text-slate-500">3600 (Auto)</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <p className="text-[11px] text-slate-500">
              SSL certificate will automatically terminate via Let's Encrypt / Certbot TLS 1.3 on your dedicated domain.
            </p>
          </div>

          {canEditSettings && (
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => handleSave()}
                className="px-5 py-2.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                Save Domain Configuration
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Local-First Storage & Cloud Sync */}
      {activeTab === 'database' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-5">
          <div className="border-b border-slate-100 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-sm text-[#233B63] flex items-center gap-2">
                {isMobileCloudOnly ? (
                  <>
                    <Cloud className="w-4 h-4 text-blue-600" /> Mobile Cloud-Only Mode (Zero Local Storage)
                  </>
                ) : (
                  <>
                    <HardDrive className="w-4 h-4 text-blue-600" /> Local-First Primary Storage &amp; Cloud Sync
                  </>
                )}
              </h3>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-1">
                <span>
                  {isMobileCloudOnly
                    ? '0 KB stored locally · Cloud-Only'
                    : localDbReady
                      ? 'IndexedDB Primary Active'
                      : 'Initializing Local DB'}
                </span>
                <span aria-hidden="true">·</span>
                <span className={isOnline ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                  {isOnline ? 'Online' : isMobileCloudOnly ? 'Offline · Cloud Required' : 'Offline · Local Mode'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {isMobileCloudOnly
                    ? `${cloudRecordCount.toLocaleString()} synced cloud row(s)`
                    : localStorageStats.usageBytes > 0
                      ? `${(localStorageStats.usageBytes / (1024 * 1024)).toFixed(2)} MB used locally`
                      : 'Zero-latency local storage'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsSyncModalOpen(true)}
              className="px-3.5 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>Open Cloud Sync Center</span>
            </button>
          </div>

          {/* Cloud Sync Summary */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-[#F8FAFC] space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[#233B63] flex items-center gap-1.5">
                  <Cloud className="w-4 h-4 text-blue-600" />
                  <span>Cloud Database Sync (Single-Tenant)</span>
                </div>
                <div className="text-[11px] text-slate-600 mt-1 flex flex-wrap items-center gap-1.5">
                  {cloudConfigured ? (
                    <>
                      <span className={cloudConnected ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                        {cloudConnected ? 'Cloud Connected' : 'Cloud Ready'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {cloudRecordCount.toLocaleString()} cloud row(s)
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Queued: {pendingChanges.length}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Last sync: {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString() : 'Not synced yet'}
                      </span>
                    </>
                  ) : (
                    <span>
                      Running in Local-First mode. Configure server cloud database credentials to enable automatic cloud syncing.
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={!isOnline || cloudSyncStatus === 'syncing'}
                  onClick={() => void syncNow(true)}
                  className="px-3 py-2 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${cloudSyncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  Sync Now
                </button>
                <button
                  type="button"
                  onClick={() => setIsSyncModalOpen(true)}
                  className="px-3.5 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  {cloudConfigured ? 'Sync Details & Logs' : 'Open Sync Details'}
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
              <div className="flex flex-wrap items-center gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>
                  Workstation: <strong className="text-[#233B63]">{deviceLabel}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Merge Engine: <strong className="text-[#233B63]">Automatic Two-Way Latest-Timestamp</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Media: <strong className="text-[#233B63]">Compressed Inline in Local &amp; Cloud DB</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsSyncModalOpen(true)}
                className="text-blue-700 hover:underline font-semibold cursor-pointer"
              >
                Manage Workstation &amp; Cloud Sync
              </button>
            </div>
          </div>

          {/* Database Statistics */}
          <div>
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center justify-between">
              <span>
                {isMobileCloudOnly
                  ? 'Live Synced Cloud Records (In Memory Only · 0 KB Local):'
                  : 'Local IndexedDB Records (Instant Offline-First):'}
              </span>
              <span className="text-emerald-700 font-semibold font-mono tabular-nums">
                {residents.length + households.length + serviceRequests.length + businesses.length + blotter.length + luponCases.length + legislation.length + ppas.length + purchaseRequests.length + rfqs.length + vouchers.length + projects.length + dispatches.length + allUsers.length} Total Sovereign Records
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-center">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-lg font-extrabold font-mono tabular-nums text-[#233B63] block">{residents.length}</span>
                <span className="text-[11px] text-slate-600 block">Residents (RBI)</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-lg font-extrabold font-mono tabular-nums text-[#233B63] block">{households.length}</span>
                <span className="text-[11px] text-slate-600 block">Households</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-lg font-extrabold font-mono tabular-nums text-[#233B63] block">{serviceRequests.length}</span>
                <span className="text-[11px] text-slate-600 block">Clearances</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-lg font-extrabold font-mono tabular-nums text-[#233B63] block">{businesses.length}</span>
                <span className="text-[11px] text-slate-600 block">Businesses</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-lg font-extrabold font-mono tabular-nums text-[#233B63] block">{blotter.length}</span>
                <span className="text-[11px] text-slate-600 block">Blotters</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-lg font-extrabold font-mono tabular-nums text-[#233B63] block">{luponCases.length}</span>
                <span className="text-[11px] text-slate-600 block">Lupon Cases</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-lg font-extrabold font-mono tabular-nums text-[#233B63] block">{legislation.length}</span>
                <span className="text-[11px] text-slate-600 block">Legislation</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-lg font-extrabold font-mono tabular-nums text-[#233B63] block">{ppas.length}</span>
                <span className="text-[11px] text-slate-600 block">AIP PPAs</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-lg font-extrabold font-mono tabular-nums text-[#233B63] block">{purchaseRequests.length}</span>
                <span className="text-[11px] text-slate-600 block">PRs</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-lg font-extrabold font-mono tabular-nums text-[#233B63] block">{rfqs.length}</span>
                <span className="text-[11px] text-slate-600 block">RFQs</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-lg font-extrabold font-mono tabular-nums text-[#233B63] block">{vouchers.length}</span>
                <span className="text-[11px] text-slate-600 block">Vouchers (DV)</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-lg font-extrabold font-mono tabular-nums text-[#233B63] block">{projects.length}</span>
                <span className="text-[11px] text-slate-600 block">Projects</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-lg font-extrabold font-mono tabular-nums text-[#233B63] block">{dispatches.length}</span>
                <span className="text-[11px] text-slate-600 block">Dispatches</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-lg font-extrabold font-mono tabular-nums text-[#233B63] block">{allUsers.length}</span>
                <span className="text-[11px] text-slate-600 block">System Users</span>
              </div>
            </div>
          </div>

          {/* Backup, Export & Restore Actions */}
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-4">
            <span className="font-bold text-xs text-[#233B63] block">
              Backup, Migration &amp; Restore Tools
            </span>

            <div className="flex flex-wrap gap-3">
              {/* Backup Full Database */}
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="px-4 py-2.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs cursor-pointer transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Backup Full Database</span>
              </button>

              {/* Restore Full Database & Erase ALL Data (Desktop Settings Only) */}
              {canEditSettings && (
                <>
                  <input
                    type="file"
                    ref={restoreFileRef}
                    onChange={handleRestoreFile}
                    accept=".json"
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => restoreFileRef.current?.click()}
                    className="px-4 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Restore Full Database</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetAllData}
                    className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 hover:border-rose-300 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors shadow-2xs"
                    title="Erase all records, dispatches, disaster logs and RFQs while preserving Barangay Identity, Seal, Users, and Budget"
                  >
                    <Trash2 className="w-4 h-4 text-rose-600" />
                    <span>Erase ALL Data</span>
                  </button>
                </>
              )}
            </div>

            {canEditSettings && (
              <p className="text-[11px] text-slate-500 leading-normal">
                <strong>Erase ALL Data</strong> clears all <strong>Annual Investment Program (AIP) line items</strong>, resident profiling (RBI), household censuses, frontline clearances, blotters, lupon cases, <strong>BAC Resolutions &amp; Awards</strong>, <strong>Module 13: Community Health &amp; Social Services</strong>, <strong>Module 14: Ayuda &amp; Social Assistance Management</strong>, PRs, Requests for Quotation (RFQs), vouchers, and projects, while safely preserving your <strong>Barangay Identity &amp; Seal</strong>, <strong>User Accounts</strong>, and <strong>Annual &amp; Supplemental Budget</strong> appropriations.
              </p>
            )}
          </div>
        </div>
      )}

      {/* ERASE ALL DATA CONFIRMATION MODAL */}
      {showResetConfirmModal && (
        <div className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border-2 border-rose-300 w-full max-w-lg max-h-[90dvh] overflow-y-auto p-5 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-rose-950">Confirm Erase ALL Data</h3>
                  <p className="text-xs text-rose-600 mt-0.5">
                    Irreversible operation on barangay database records
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowResetConfirmModal(false)}
                aria-label="Close confirmation dialog"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 md:p-1.5 bg-rose-50 md:bg-transparent border border-rose-200 md:border-transparent text-rose-700 md:text-slate-400 hover:text-rose-900 rounded-xl md:rounded-lg text-xs font-bold shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span className="md:hidden">Close</span>
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 bg-emerald-50/80 border border-emerald-200 rounded-xl text-emerald-900 space-y-1">
                <span className="font-bold flex items-center gap-1.5 text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" /> STRICTLY PRESERVED:
                </span>
                <ul className="list-disc list-inside space-y-0.5 text-[11px] text-emerald-800">
                  <li>Official Barangay Identity &amp; Seal ({currentTenant.name})</li>
                  <li>User Accounts &amp; Official Role Assignments ({currentUser.name})</li>
                  <li>Approved Annual Budget (₱{Number(annualBudget).toLocaleString()}) &amp; Supplemental Budget (₱{Number(supplementalBudget).toLocaleString()})</li>
                  <li>Official Domain &amp; Standalone Database Settings</li>
                </ul>
              </div>

              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-950 space-y-1">
                <span className="font-bold flex items-center gap-1.5 text-rose-800">
                  <Trash2 className="w-4 h-4 text-rose-600" /> WIPED &amp; ERASED:
                </span>
                <ul className="list-disc list-inside space-y-0.5 text-[11px] text-rose-800">
                  <li><strong>Annual Investment Program (AIP) Line Items</strong> (reset to 0 active PPAs)</li>
                  <li><strong>Requests for Quotation (RFQs)</strong> will reset to empty (0 active postings)</li>
                  <li><strong>BAC Resolutions &amp; Awards</strong> will reset to empty (0 records)</li>
                  <li>All Purchase Requests (PRs) and Disbursement Vouchers</li>
                  <li>All Resident Profiling records (RBI) &amp; Household censuses</li>
                  <li>All Frontline clearance transactions &amp; Business permits</li>
                  <li>All Blotter incidents, Lupon mediation cases, and Projects</li>
                  <li><strong>Module 13: Community Health &amp; Social Services</strong></li>
                  <li><strong>Module 14: Ayuda &amp; Social Assistance Management</strong></li>
                </ul>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowResetConfirmModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmResetExecution}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Confirm Erase ALL Data</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
