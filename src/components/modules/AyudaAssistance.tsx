import React, { useMemo, useState } from 'react';
import {
  Gift,
  Plus,
  Search,
  CheckCircle2,
  Users,
  FileCheck,
  Clock,
  Wallet,
  Package,
  Printer,
  ShieldAlert,
  AlertTriangle,
  X,
  UserPlus,
  Check,
  Ban,
  Receipt,
  Sparkles,
  Filter,
  Building2,
} from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import {
  AyudaAssistanceType,
  AyudaBeneficiary,
  AyudaBeneficiaryStatus,
  AyudaSectorCategory,
  Resident,
  SocialProgram,
} from '../../types/bpms.ts';
import {
  formatBarangayHeaderLines,
  formatPrintDate,
  resolveOfficialSignatories,
  sanitizePrintFilename,
} from '../../lib/printHelpers.ts';

type ActiveTab = 'masterlist' | 'programs' | 'relief';

const SECTOR_OPTIONS: AyudaSectorCategory[] = [
  'Senior Citizen',
  'PWD',
  'Solo Parent',
  '4Ps',
  'Indigent / AICS',
  'General',
];

const ASSISTANCE_TYPE_OPTIONS: AyudaAssistanceType[] = [
  'Cash Grant',
  'AICS Medical/Burial',
  'Food / Relief Pack',
  'Educational Aid',
];

const STATUS_STYLES: Record<AyudaBeneficiaryStatus, string> = {
  'Pending Verification': 'bg-amber-50 text-amber-800 border-amber-200',
  Approved: 'bg-blue-50 text-blue-800 border-blue-200',
  Released: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Disqualified: 'bg-rose-50 text-rose-800 border-rose-200',
};

const SECTOR_BADGE_STYLES: Record<AyudaSectorCategory, string> = {
  'Senior Citizen': 'bg-violet-50 text-violet-800 border-violet-200',
  PWD: 'bg-sky-50 text-sky-800 border-sky-200',
  'Solo Parent': 'bg-pink-50 text-pink-800 border-pink-200',
  '4Ps': 'bg-teal-50 text-teal-800 border-teal-200',
  'Indigent / AICS': 'bg-amber-50 text-amber-800 border-amber-200',
  General: 'bg-slate-100 text-slate-700 border-slate-200',
};

function inferSectorFromProgram(program?: SocialProgram): AyudaSectorCategory {
  if (!program) return 'Indigent / AICS';
  if (program.targetSector) return program.targetSector;
  const title = (program.title || '').toLowerCase();
  if (title.includes('senior') || title.includes('osca')) return 'Senior Citizen';
  if (title.includes('pwd') || title.includes('disabil')) return 'PWD';
  if (title.includes('solo parent')) return 'Solo Parent';
  if (title.includes('4ps') || title.includes('pantawid')) return '4Ps';
  if (title.includes('aics') || title.includes('indigent') || title.includes('burial') || title.includes('medical')) {
    return 'Indigent / AICS';
  }
  return 'General';
}

function inferAssistanceType(program?: SocialProgram): AyudaAssistanceType {
  if (!program) return 'Cash Grant';
  const title = (program.title || '').toLowerCase();
  if (title.includes('aics') || title.includes('medical') || title.includes('burial')) {
    return 'AICS Medical/Burial';
  }
  if (title.includes('educ') || title.includes('scholar')) return 'Educational Aid';
  if (title.includes('food') || title.includes('relief')) return 'Food / Relief Pack';
  return 'Cash Grant';
}

function checkResidentSectorMismatch(
  resident: Resident | undefined,
  sector: AyudaSectorCategory
): { mismatch: boolean; flagKey?: keyof Resident; label?: string } {
  if (!resident) return { mismatch: false };
  if (sector === 'Senior Citizen' && !resident.isSeniorCitizen) {
    return { mismatch: true, flagKey: 'isSeniorCitizen', label: 'Senior Citizen' };
  }
  if (sector === 'PWD' && !resident.isPWD) {
    return { mismatch: true, flagKey: 'isPWD', label: 'PWD' };
  }
  if (sector === 'Solo Parent' && !resident.isSoloParent) {
    return { mismatch: true, flagKey: 'isSoloParent', label: 'Solo Parent' };
  }
  if (sector === '4Ps' && !resident.is4PsBeneficiary) {
    return { mismatch: true, flagKey: 'is4PsBeneficiary', label: '4Ps Beneficiary' };
  }
  return { mismatch: false };
}

function formatPeso(value: number): string {
  return `₱${Number(value || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const AyudaAssistance: React.FC = () => {
  const {
    currentTenant,
    currentUser,
    allUsers,
    residents,
    households,
    serviceRequests,
    socialPrograms,
    ayudaBeneficiaries,
    reliefDistributions,
    addSocialProgram,
    enrollAyudaBeneficiary,
    approveAyudaBeneficiary,
    releaseAyudaBeneficiary,
    disqualifyAyudaBeneficiary,
    recordReliefDistribution,
    updateResident,
    setActiveModule,
    openPrintPreview,
    canAddRecords,
    canPrintRecords,
  } = useBPMS();

  const [activeTab, setActiveTab] = useState<ActiveTab>('masterlist');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'info'; message: string } | null>(null);

  // Masterlist Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [programFilter, setProgramFilter] = useState('ALL');
  const [purokFilter, setPurokFilter] = useState('ALL');
  const [sectorFilter, setSectorFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Relief Tab Filters
  const [reliefSearch, setReliefSearch] = useState('');
  const [reliefEventFilter, setReliefEventFilter] = useState('ALL');

  // Enroll Beneficiary Modal State
  const [showEnrollModal, setShowEnrollModal] = useState(false);
  const [residentSearch, setResidentSearch] = useState('');
  const [selectedResidentId, setSelectedResidentId] = useState('');
  const [selectedProgramId, setSelectedProgramId] = useState('');
  const [enrollSector, setEnrollSector] = useState<AyudaSectorCategory>('Senior Citizen');
  const [enrollAssistanceType, setEnrollAssistanceType] = useState<AyudaAssistanceType>('Cash Grant');
  const [enrollAmount, setEnrollAmount] = useState<string>('1000');
  const [enrollIndigencyRef, setEnrollIndigencyRef] = useState('');
  const [enrollRemarks, setEnrollRemarks] = useState('');
  const [overrideSectorWarning, setOverrideSectorWarning] = useState(false);
  const [enrollHardStop, setEnrollHardStop] = useState<{
    title: string;
    message: string;
    suggestedAction?: string;
  } | null>(null);

  // Create Social Program Modal State
  const [showProgramModal, setShowProgramModal] = useState(false);
  const [progTitle, setProgTitle] = useState('');
  const [progSponsor, setProgSponsor] = useState('DSWD / Barangay Social Welfare');
  const [progTargetSector, setProgTargetSector] = useState<AyudaSectorCategory>('Indigent / AICS');
  const [progGrantLabel, setProgGrantLabel] = useState('₱2,000 / Grant');
  const [progDefaultAmount, setProgDefaultAmount] = useState('2000');
  const [progTargetSlots, setProgTargetSlots] = useState('50');
  const [progCriteria, setProgCriteria] = useState('');
  const [progStatus, setProgStatus] = useState('Active');

  // Log Relief Pack Release Modal State
  const [showReliefModal, setShowReliefModal] = useState(false);
  const [reliefEventName, setReliefEventName] = useState(
    () => `Typhoon & Calamity Family Relief Ops ${new Date().getFullYear()}`
  );
  const [reliefPackageType, setReliefPackageType] = useState(
    'Family Food Pack (5kg Rice + Canned Goods + Hygiene Kit)'
  );
  const [reliefHouseholdSearch, setReliefHouseholdSearch] = useState('');
  const [selectedHouseholdId, setSelectedHouseholdId] = useState('');
  const [reliefHardStop, setReliefHardStop] = useState<{
    title: string;
    message: string;
    suggestedAction?: string;
  } | null>(null);

  // Disqualify Modal State
  const [disqualifyTarget, setDisqualifyTarget] = useState<AyudaBeneficiary | null>(null);
  const [disqualifyReason, setDisqualifyReason] = useState('');

  const canApproveOrRelease =
    currentUser.role === 'punong_barangay' ||
    currentUser.role === 'health_worker' ||
    currentUser.role === 'barangay_kagawad' ||
    currentUser.role === 'barangay_secretary';

  // Derived KPI metrics
  const kpis = useMemo(() => {
    const activeProgramsCount = socialPrograms.filter(
      (p) => (p.status || '').toLowerCase() !== 'closed' && (p.status || '').toLowerCase() !== 'archived'
    ).length;
    const verifiedCount = ayudaBeneficiaries.filter(
      (b) => b.status === 'Approved' || b.status === 'Released'
    ).length;
    const pendingCount = ayudaBeneficiaries.filter(
      (b) => b.status === 'Pending Verification'
    ).length;
    const totalDisbursed = ayudaBeneficiaries
      .filter((b) => b.status === 'Released')
      .reduce((acc, b) => acc + Number(b.amountOrValue || 0), 0);
    const releasedCount = ayudaBeneficiaries.filter((b) => b.status === 'Released').length;

    return {
      activeProgramsCount,
      verifiedCount,
      pendingCount,
      totalDisbursed,
      releasedCount,
    };
  }, [socialPrograms, ayudaBeneficiaries]);

  const purokOptions = useMemo(() => {
    const set = new Set<string>(currentTenant.puroks || []);
    ayudaBeneficiaries.forEach((b) => {
      if (b.purok) set.add(b.purok);
    });
    return Array.from(set);
  }, [currentTenant.puroks, ayudaBeneficiaries]);

  // Filtered Beneficiary Masterlist
  const filteredBeneficiaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ayudaBeneficiaries.filter((b) => {
      if (programFilter !== 'ALL' && b.programId !== programFilter) return false;
      if (purokFilter !== 'ALL' && b.purok !== purokFilter) return false;
      if (sectorFilter !== 'ALL' && b.sectorCategory !== sectorFilter) return false;
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      if (q) {
        const resident = residents.find((r) => r.id === b.residentId);
        const haystack = [
          b.referenceNumber,
          b.residentName,
          resident?.recordNumber || '',
          b.programTitle,
          b.purok,
          b.sectorCategory,
          b.claimReference || '',
          b.indigencyCertRef || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [ayudaBeneficiaries, programFilter, purokFilter, sectorFilter, statusFilter, searchQuery, residents]);

  // Relief events list & filtered relief logs
  const reliefEvents = useMemo(() => {
    return Array.from(new Set(reliefDistributions.map((r) => r.eventName).filter(Boolean)));
  }, [reliefDistributions]);

  const filteredRelief = useMemo(() => {
    const q = reliefSearch.trim().toLowerCase();
    return reliefDistributions.filter((r) => {
      if (reliefEventFilter !== 'ALL' && r.eventName !== reliefEventFilter) return false;
      if (q) {
        const hay = `${r.eventName} ${r.packageType} ${r.householdId} ${r.recipientName} ${r.purok} ${r.distributedBy}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [reliefDistributions, reliefEventFilter, reliefSearch]);

  // Selected resident in Enroll Modal + auto-lookup of Indigency Certificate
  const selectedResident = useMemo(
    () => residents.find((r) => r.id === selectedResidentId),
    [residents, selectedResidentId]
  );

  const selectedResidentHousehold = useMemo(() => {
    if (!selectedResident) return undefined;
    return households.find(
      (h) =>
        h.id === selectedResident.householdId ||
        h.householdNumber === selectedResident.householdId ||
        h.headResidentId === selectedResident.id
    );
  }, [households, selectedResident]);

  const issuedIndigencyCert = useMemo(() => {
    if (!selectedResident) return undefined;
    const fullName = `${selectedResident.firstName} ${selectedResident.lastName}`.toLowerCase();
    return serviceRequests.find(
      (req) =>
        req.certificateType === 'certificate_of_indigency' &&
        req.status === 'issued' &&
        (req.residentId === selectedResident.id ||
          (req.applicantName || '').toLowerCase().includes(fullName))
    );
  }, [serviceRequests, selectedResident]);

  const filteredRbiResidents = useMemo(() => {
    const q = residentSearch.trim().toLowerCase();
    if (!q) return residents;
    return residents.filter((r) => {
      const hay = `${r.recordNumber} ${r.firstName} ${r.middleName || ''} ${r.lastName} ${r.purok} ${r.residencyStatus}`.toLowerCase();
      return hay.includes(q);
    });
  }, [residents, residentSearch]);

  const sectorCheck = useMemo(
    () => checkResidentSectorMismatch(selectedResident, enrollSector),
    [selectedResident, enrollSector]
  );

  const isSelectedResidentIneligibleStatus =
    selectedResident?.residencyStatus === 'Deceased' ||
    selectedResident?.residencyStatus === 'Transferred';

  const duplicateEnrollmentMatch = useMemo(() => {
    if (!selectedResidentId || !selectedProgramId) return undefined;
    return ayudaBeneficiaries.find(
      (b) =>
        b.residentId === selectedResidentId &&
        b.programId === selectedProgramId &&
        b.status !== 'Disqualified'
    );
  }, [ayudaBeneficiaries, selectedResidentId, selectedProgramId]);

  const showToast = (message: string, type: 'success' | 'info' = 'success') => {
    setFeedback({ type, message });
  };

  // Open Enroll Modal (optionally pre-selecting a Social Program)
  const openEnrollModal = (preselectedProgramId?: string) => {
    const targetProgram =
      socialPrograms.find((p) => p.id === preselectedProgramId) || socialPrograms[0];
    setSelectedProgramId(targetProgram?.id || '');
    setEnrollSector(inferSectorFromProgram(targetProgram));
    setEnrollAssistanceType(inferAssistanceType(targetProgram));
    setEnrollAmount(String(targetProgram?.defaultAmount || 1500));
    setSelectedResidentId('');
    setResidentSearch('');
    setEnrollIndigencyRef('');
    setEnrollRemarks('');
    setOverrideSectorWarning(false);
    setEnrollHardStop(null);
    setShowEnrollModal(true);
  };

  const handleSelectResident = (res: Resident) => {
    setSelectedResidentId(res.id);
    setEnrollHardStop(null);
    setOverrideSectorWarning(false);

    const fullName = `${res.firstName} ${res.lastName}`.toLowerCase();
    const cert = serviceRequests.find(
      (req) =>
        req.certificateType === 'certificate_of_indigency' &&
        req.status === 'issued' &&
        (req.residentId === res.id || (req.applicantName || '').toLowerCase().includes(fullName))
    );
    setEnrollIndigencyRef(cert ? cert.referenceNumber : '');
  };

  const handleSelectProgram = (programId: string) => {
    setSelectedProgramId(programId);
    setEnrollHardStop(null);
    setOverrideSectorWarning(false);
    const prog = socialPrograms.find((p) => p.id === programId);
    if (prog) {
      setEnrollSector(inferSectorFromProgram(prog));
      setEnrollAssistanceType(inferAssistanceType(prog));
      if (prog.defaultAmount) {
        setEnrollAmount(String(prog.defaultAmount));
      }
    }
  };

  const handleQuickUpdateRbiFlag = () => {
    if (!selectedResident || !sectorCheck.flagKey) return;
    updateResident(selectedResident.id, {
      [sectorCheck.flagKey]: true,
    } as Partial<Resident>);
    setOverrideSectorWarning(false);
    showToast(
      `Updated RBI profile for ${selectedResident.firstName} ${selectedResident.lastName}: tagged as ${sectorCheck.label}.`
    );
  };

  const handleSubmitEnrollment = (e: React.FormEvent) => {
    e.preventDefault();
    setEnrollHardStop(null);

    if (!selectedResident) {
      setEnrollHardStop({
        title: 'RBI Resident Required',
        message: 'Please search and select a verified resident from the Registry of Barangay Inhabitants (RBI).',
      });
      return;
    }

    const program = socialPrograms.find((p) => p.id === selectedProgramId);
    if (!program) {
      setEnrollHardStop({
        title: 'Social Program Required',
        message: 'Please select a valid social welfare or Ayuda program.',
      });
      return;
    }

    if (sectorCheck.mismatch && !overrideSectorWarning) {
      setEnrollHardStop({
        title: 'Sector Verification Required',
        message: `Resident is not tagged as "${sectorCheck.label}" in the RBI. Either click "Update RBI Flag" or check the Authorized Override confirmation with justification remarks.`,
      });
      return;
    }

    if (sectorCheck.mismatch && overrideSectorWarning && !enrollRemarks.trim()) {
      setEnrollHardStop({
        title: 'Override Remarks Required',
        message: 'COA audit policy requires written remarks explaining why a sector flag override was authorized.',
      });
      return;
    }

    const parsedAmount = Number(enrollAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setEnrollHardStop({
        title: 'Invalid Grant Amount',
        message: 'Please enter a valid grant amount or assistance value greater than ₱0.',
      });
      return;
    }

    const fullName = `${selectedResident.firstName} ${selectedResident.lastName}`.trim();
    const householdRef =
      selectedResidentHousehold?.householdNumber || selectedResident.householdId || 'UNASSIGNED-HH';

    const finalRemarks =
      sectorCheck.mismatch && overrideSectorWarning
        ? `[Sector Override by ${currentUser.name}] ${enrollRemarks.trim()}`
        : enrollRemarks.trim() || undefined;

    const result = enrollAyudaBeneficiary({
      programId: program.id,
      programTitle: program.title,
      residentId: selectedResident.id,
      residentName: fullName,
      householdId: householdRef,
      purok: selectedResident.purok,
      sectorCategory: enrollSector,
      assistanceType: enrollAssistanceType,
      amountOrValue: parsedAmount,
      indigencyCertRef: enrollIndigencyRef.trim() || undefined,
      remarks: finalRemarks,
    });

    if (!result.valid) {
      setEnrollHardStop({
        title: result.title || 'Enrollment Blocked',
        message: result.message || 'Statutory validation failed.',
        suggestedAction: result.suggestedAction,
      });
      return;
    }

    setShowEnrollModal(false);
    setActiveTab('masterlist');
    showToast(
      `Enrolled ${fullName} into ${program.title} (${result.record?.referenceNumber || 'Pending Verification'}).`
    );
  };

  const handleCreateProgram = (e: React.FormEvent) => {
    e.preventDefault();
    if (!progTitle.trim() || !progCriteria.trim()) return;

    const created = addSocialProgram({
      title: progTitle.trim(),
      sponsor: progSponsor.trim() || 'Barangay Social Welfare Committee',
      criteria: progCriteria.trim(),
      status: progStatus,
      grantAmount: progGrantLabel.trim() || `₱${Number(progDefaultAmount || 0).toLocaleString()}`,
      defaultAmount: Number(progDefaultAmount) || 0,
      targetSlots: Number(progTargetSlots) || 50,
      targetSector: progTargetSector,
    });

    setShowProgramModal(false);
    setProgTitle('');
    setProgCriteria('');
    setActiveTab('programs');
    showToast(`Created Ayuda program "${created.title}" and synced to registry.`);
  };

  const handleLogReliefRelease = (e: React.FormEvent) => {
    e.preventDefault();
    setReliefHardStop(null);

    const hh = households.find((h) => h.id === selectedHouseholdId);
    if (!hh) {
      setReliefHardStop({
        title: 'Household Required',
        message: 'Please select a verified household from the barangay household census.',
      });
      return;
    }

    const res = recordReliefDistribution({
      eventName: reliefEventName.trim() || 'Barangay Relief Distribution',
      packageType: reliefPackageType.trim() || 'Family Food Pack',
      householdId: hh.householdNumber,
      recipientName: hh.headName,
      purok: hh.purok,
      distributedBy: currentUser.name,
    });

    if (!res.valid) {
      setReliefHardStop({
        title: res.title || 'Duplicate Relief Blocked',
        message: res.message || 'This household has already claimed relief for this event.',
        suggestedAction: res.suggestedAction,
      });
      return;
    }

    setShowReliefModal(false);
    setSelectedHouseholdId('');
    setActiveTab('relief');
    showToast(
      `Logged relief release (${reliefPackageType}) to Household ${hh.householdNumber} (${hh.headName}).`
    );
  };

  const handleConfirmDisqualify = (e: React.FormEvent) => {
    e.preventDefault();
    if (!disqualifyTarget) return;
    disqualifyAyudaBeneficiary(
      disqualifyTarget.id,
      disqualifyReason.trim() || 'Failed DSWD/Barangay eligibility screening'
    );
    showToast(`Marked ${disqualifyTarget.residentName} (${disqualifyTarget.referenceNumber}) as Disqualified.`, 'info');
    setDisqualifyTarget(null);
    setDisqualifyReason('');
  };

  // Filtered Households for Relief Modal
  const filteredHouseholds = useMemo(() => {
    const q = reliefHouseholdSearch.trim().toLowerCase();
    if (!q) return households;
    return households.filter((h) =>
      `${h.householdNumber} ${h.headName} ${h.purok} ${h.address}`.toLowerCase().includes(q)
    );
  }, [households, reliefHouseholdSearch]);

  // Print COA Beneficiary Payroll & Acknowledgement Receipt Sheet
  const handlePrintCoaPayroll = (singleRecord?: AyudaBeneficiary) => {
    const rows = singleRecord
      ? [singleRecord]
      : filteredBeneficiaries.filter((b) => b.status !== 'Disqualified');

    const totalPayroll = rows.reduce((sum, r) => sum + Number(r.amountOrValue || 0), 0);
    const activeProgramLabel = singleRecord
      ? singleRecord.programTitle
      : programFilter !== 'ALL'
        ? socialPrograms.find((p) => p.id === programFilter)?.title || 'Filtered Program'
        : 'All Active Barangay Social Welfare & Ayuda Programs';

    const header = formatBarangayHeaderLines(currentTenant);
    const signatories = resolveOfficialSignatories(currentTenant, allUsers, currentUser);
    const locationSummary = [header.barangayName, header.lguLine, currentTenant.province]
      .filter(Boolean)
      .join(', ');

    openPrintPreview({
      title: singleRecord
        ? 'COA AYUDA BENEFICIARY ACKNOWLEDGEMENT RECEIPT'
        : 'DSWD / COA BENEFICIARY PAYROLL & ACKNOWLEDGEMENT SHEET',
      subtitle: `${activeProgramLabel} — ${locationSummary}`,
      reportCode: singleRecord
        ? singleRecord.claimReference || singleRecord.referenceNumber
        : `COA-AYUDA-${header.fiscalYear}-${String(rows.length).padStart(3, '0')}`,
      period: `As of ${formatPrintDate(new Date())}`,
      orientation: 'landscape',
      preparedBy: {
        name: signatories.preparedByCurrent.name,
        designation: `${signatories.preparedByCurrent.designation} / Social Welfare Focal`,
      },
      certifiedBy: {
        name: signatories.barangayTreasurer.name,
        designation: 'Barangay Treasurer (Funds & Liquidation)',
      },
      approvedBy: signatories.punongBarangay,
      verificationToken: singleRecord
        ? singleRecord.claimReference || singleRecord.referenceNumber
        : `AYUDA-PAYROLL-${sanitizePrintFilename(currentTenant.name || 'BARANGAY').toUpperCase()}`,
      content: (
        <div className="space-y-4 text-xs text-slate-800">
          <div className="grid grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-500">Program Scope</div>
              <div className="font-bold text-slate-900 mt-0.5">{activeProgramLabel}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-500">Total Listed Beneficiaries</div>
              <div className="font-bold text-slate-900 mt-0.5">{rows.length} Verified Recipient(s)</div>
            </div>
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-500">Total Payroll Obligation / Grant Value</div>
              <div className="font-extrabold text-emerald-800 text-sm mt-0.5">{formatPeso(totalPayroll)}</div>
            </div>
          </div>

          <p className="text-[11px] italic text-slate-600">
            We hereby acknowledge receipt of the financial assistance / social grant indicated opposite our respective names under the Barangay Social Protection &amp; Ayuda Program, subject to Commission on Audit (COA) and DILG/DSWD liquidation guidelines.
          </p>

          <table className="w-full border-collapse border border-slate-400 text-[11px]">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th className="border border-slate-400 px-2 py-2 text-center w-8">#</th>
                <th className="border border-slate-400 px-2 py-2 text-left">Ref # / Claim Ref</th>
                <th className="border border-slate-400 px-2 py-2 text-left">Beneficiary Name &amp; RBI #</th>
                <th className="border border-slate-400 px-2 py-2 text-left">Purok / HH #</th>
                <th className="border border-slate-400 px-2 py-2 text-left">Program &amp; Sector</th>
                <th className="border border-slate-400 px-2 py-2 text-right">Grant Amount</th>
                <th className="border border-slate-400 px-2 py-2 text-center">Status</th>
                <th className="border border-slate-400 px-2 py-2 text-center w-44">
                  Signature / Right Thumbmark
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="border border-slate-400 px-4 py-6 text-center text-slate-500">
                    No eligible beneficiary records matching the current filter.
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => {
                  const res = residents.find((r) => r.id === row.residentId);
                  const hh = households.find((h) => h.id === row.householdId);
                  const householdLabel = hh?.householdNumber || row.householdId || '—';
                  return (
                    <tr key={row.id}>
                      <td className="border border-slate-400 px-2 py-3 text-center font-semibold">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-400 px-2 py-3 font-mono text-[10px]">
                        <div className="font-bold">{row.referenceNumber}</div>
                        {row.claimReference && (
                          <div className="text-emerald-700">{row.claimReference}</div>
                        )}
                      </td>
                      <td className="border border-slate-400 px-2 py-3">
                        <div className="font-bold text-slate-900">{row.residentName}</div>
                        <div className="text-[10px] text-slate-500">
                          {res?.recordNumber || row.residentId}
                          {row.indigencyCertRef ? ` · Indigency: ${row.indigencyCertRef}` : ''}
                        </div>
                      </td>
                      <td className="border border-slate-400 px-2 py-3">
                        <div>{row.purok || '—'}</div>
                        <div className="text-[10px] text-slate-500 font-mono">{householdLabel}</div>
                      </td>
                      <td className="border border-slate-400 px-2 py-3">
                        <div className="font-semibold">{row.programTitle}</div>
                        <div className="text-[10px] text-slate-500">
                          {row.sectorCategory} · {row.assistanceType}
                        </div>
                      </td>
                      <td className="border border-slate-400 px-2 py-3 text-right font-bold tabular-nums">
                        {formatPeso(row.amountOrValue)}
                      </td>
                      <td className="border border-slate-400 px-2 py-3 text-center">
                        <div className="font-bold">{row.status}</div>
                        {row.dateReleased && (
                          <div className="text-[9px] text-slate-500">{formatPrintDate(row.dateReleased)}</div>
                        )}
                      </td>
                      <td className="border border-slate-400 px-2 py-3">
                        <div className="h-9 border-b border-dashed border-slate-400 flex items-end justify-between text-[9px] text-slate-400 pb-0.5">
                          <span>Signature</span>
                          <span>Thumbmark</span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
              {rows.length > 0 && (
                <tr className="bg-slate-100 font-bold">
                  <td colSpan={5} className="border border-slate-400 px-2 py-2.5 text-right uppercase">
                    Grand Total ({rows.length} Beneficiaries)
                  </td>
                  <td className="border border-slate-400 px-2 py-2.5 text-right text-emerald-900 tabular-nums">
                    {formatPeso(totalPayroll)}
                  </td>
                  <td colSpan={2} className="border border-slate-400 px-2 py-2.5 text-[10px] text-slate-600">
                    COA Liquidation Ready · RA 7160 / RA 10173 Compliant
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ),
    });
  };

  return (
    <div className="space-y-5 pb-20 md:pb-6">
      {/* Header & Action Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-slate-500">
                DSWD / DILG / COA-Compliant Social Protection Registry
              </span>
            </div>
            <h2 className="text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5">
              Ayuda &amp; Social Assistance Management
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              RBI-verified sectoral cash grants, AICS assistance, household calamity relief packs, and COA payout audit tracking.
            </p>
          </div>

          {(canAddRecords || canPrintRecords) && (
            <div className="flex flex-wrap items-center gap-2">
              {canAddRecords && (
                <>
                  <button
                    type="button"
                    onClick={() => openEnrollModal()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#233B63] hover:bg-[#1B2E4E] text-white text-xs font-bold shadow-xs transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Enroll / Encode Beneficiary
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowProgramModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-violet-50 hover:bg-violet-100 text-violet-900 border border-violet-200 text-xs font-bold transition cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Create Ayuda Program
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReliefHardStop(null);
                      setShowReliefModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold transition cursor-pointer"
                  >
                    <Package className="w-3.5 h-3.5" />
                    Log Relief Pack Release
                  </button>
                </>
              )}
              {canPrintRecords && (
                <button
                  type="button"
                  onClick={() => handlePrintCoaPayroll()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-bold transition cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print COA Payroll Sheet
                </button>
              )}
            </div>
          )}
        </div>

        {/* Dismissible Toast Banner */}
        {feedback && (
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="truncate">{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="p-1 rounded-lg hover:bg-emerald-100 text-emerald-700 cursor-pointer shrink-0"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* 4 Top Pastel KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-2xl bg-[#F3EEFF] border border-violet-200/70 p-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-violet-700">
              Active Social Programs
            </p>
            <p className="text-2xl font-extrabold text-violet-950 mt-1 tabular-nums">
              {kpis.activeProgramsCount}
            </p>
            <p className="text-[11px] text-violet-700/80 mt-1">
              4Ps · OSCA · PWD · Solo Parent · AICS
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/80 border border-violet-200/80 flex items-center justify-center text-violet-700 shrink-0">
            <Gift className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl bg-[#EAF3FF] border border-blue-200/70 p-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
              Verified Beneficiaries
            </p>
            <p className="text-2xl font-extrabold text-blue-950 mt-1 tabular-nums">
              {kpis.verifiedCount}
            </p>
            <p className="text-[11px] text-blue-700/80 mt-1">
              {ayudaBeneficiaries.length} total encoded · RBI cross-checked
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/80 border border-blue-200/80 flex items-center justify-center text-blue-700 shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl bg-[#FFF6E5] border border-amber-200/70 p-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
              Pending Captain Approval
            </p>
            <p className="text-2xl font-extrabold text-amber-950 mt-1 tabular-nums">
              {kpis.pendingCount}
            </p>
            <p className="text-[11px] text-amber-800/80 mt-1">
              Awaiting Punong Barangay sign-off
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/80 border border-amber-200/80 flex items-center justify-center text-amber-700 shrink-0">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl bg-[#E7F8F0] border border-emerald-200/70 p-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
              Total Disbursed / Released
            </p>
            <p className="text-2xl font-extrabold text-emerald-950 mt-1 tabular-nums">
              {formatPeso(kpis.totalDisbursed)}
            </p>
            <p className="text-[11px] text-emerald-800/80 mt-1">
              {kpis.releasedCount} grant(s) · {reliefDistributions.length} relief pack(s)
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/80 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Sub-Tabs Navigation */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center gap-1 p-2 border-b border-slate-200 bg-[#F8FAFC]">
          <button
            type="button"
            onClick={() => setActiveTab('masterlist')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'masterlist'
                ? 'bg-[#233B63] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-200/60'
            }`}
          >
            <FileCheck className="w-3.5 h-3.5" />
            Beneficiary Masterlist &amp; Payouts
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] ${
                activeTab === 'masterlist'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {ayudaBeneficiaries.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('programs')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'programs'
                ? 'bg-[#233B63] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-200/60'
            }`}
          >
            <Gift className="w-3.5 h-3.5" />
            Social Welfare Programs
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] ${
                activeTab === 'programs'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {socialPrograms.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('relief')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'relief'
                ? 'bg-[#233B63] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-200/60'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            Calamity &amp; Relief Pack Logs
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] ${
                activeTab === 'relief'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {reliefDistributions.length}
            </span>
          </button>
        </div>

        {/* ============================================================ */}
        {/* TAB 1: BENEFICIARY MASTERLIST & PAYOUTS                      */}
        {/* ============================================================ */}
        {activeTab === 'masterlist' && (
          <div className="p-4 space-y-4">
            {/* Search & Multi-Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div className="relative sm:col-span-2 lg:col-span-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, Ref #, RBI..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400"
                />
              </div>

              <select
                value={programFilter}
                onChange={(e) => setProgramFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-blue-400"
              >
                <option value="ALL">All Programs</option>
                {socialPrograms.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>

              <select
                value={purokFilter}
                onChange={(e) => setPurokFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-blue-400"
              >
                <option value="ALL">All Puroks</option>
                {purokOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              <select
                value={sectorFilter}
                onChange={(e) => setSectorFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-blue-400"
              >
                <option value="ALL">All Sectors</option>
                {SECTOR_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-blue-400"
              >
                <option value="ALL">All Statuses</option>
                <option value="Pending Verification">Pending Verification</option>
                <option value="Approved">Approved</option>
                <option value="Released">Released / Claimed</option>
                <option value="Disqualified">Disqualified</option>
              </select>
            </div>

            {filteredBeneficiaries.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-slate-200 rounded-2xl bg-[#F8FAFC]">
                <Filter className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-bold text-slate-700">
                  No Ayuda beneficiary records match your filter.
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Adjust filters or click &ldquo;Enroll / Encode Beneficiary&rdquo; to screen an RBI resident.
                </p>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden lg:block overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="px-3.5 py-3">Ref # &amp; Date</th>
                        <th className="px-3.5 py-3">Beneficiary (RBI)</th>
                        <th className="px-3.5 py-3">Program &amp; Sector</th>
                        <th className="px-3.5 py-3 text-right">Grant Value</th>
                        <th className="px-3.5 py-3">Status &amp; COA Trail</th>
                        <th className="px-3.5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredBeneficiaries.map((b) => {
                        const resident = residents.find((r) => r.id === b.residentId);
                        return (
                          <tr key={b.id} className="hover:bg-slate-50/80 transition">
                            <td className="px-3.5 py-3 align-top whitespace-nowrap">
                              <div className="font-mono font-bold text-[#233B63]">
                                {b.referenceNumber}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                Applied {b.dateApplied}
                              </div>
                            </td>
                            <td className="px-3.5 py-3 align-top">
                              <div className="font-bold text-slate-900">{b.residentName}</div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {resident?.recordNumber || b.residentId} · {b.purok} · {b.householdId}
                              </div>
                              {b.indigencyCertRef && (
                                <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-semibold">
                                  <FileCheck className="w-3 h-3" />
                                  Indigency: {b.indigencyCertRef}
                                </span>
                              )}
                            </td>
                            <td className="px-3.5 py-3 align-top">
                              <div className="font-semibold text-[#233B63]">{b.programTitle}</div>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                <span
                                  className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${SECTOR_BADGE_STYLES[b.sectorCategory]}`}
                                >
                                  {b.sectorCategory}
                                </span>
                                <span className="text-[11px] text-slate-500">
                                  {b.assistanceType}
                                </span>
                              </div>
                              {b.remarks && (
                                <p className="text-[11px] text-slate-500 mt-1 max-w-xs">
                                  {b.remarks}
                                </p>
                              )}
                            </td>
                            <td className="px-3.5 py-3 align-top text-right whitespace-nowrap">
                              <div className="font-extrabold text-[#233B63] tabular-nums">
                                {formatPeso(b.amountOrValue)}
                              </div>
                            </td>
                            <td className="px-3.5 py-3 align-top">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-lg border text-[11px] font-bold ${STATUS_STYLES[b.status]}`}
                              >
                                {b.status === 'Released' ? 'Released / Claimed' : b.status}
                              </span>
                              {b.approvedBy && (
                                <div className="text-[10px] text-slate-500 mt-1">
                                  Approved by: {b.approvedBy}
                                </div>
                              )}
                              {b.claimReference && (
                                <div className="text-[10px] font-mono font-bold text-emerald-700 mt-0.5">
                                  Voucher: {b.claimReference}
                                </div>
                              )}
                              {b.dateReleased && (
                                <div className="text-[10px] text-slate-400">
                                  Released: {b.dateReleased}
                                </div>
                              )}
                            </td>
                            <td className="px-3.5 py-3 align-top text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5 justify-end">
                                {b.status === 'Pending Verification' && canApproveOrRelease && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        approveAyudaBeneficiary(b.id);
                                        showToast(
                                          `Approved ${b.residentName} (${b.referenceNumber}) for payout.`
                                        );
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold transition cursor-pointer"
                                    >
                                      <Check className="w-3 h-3" />
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setDisqualifyTarget(b);
                                        setDisqualifyReason('');
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold transition cursor-pointer"
                                    >
                                      <Ban className="w-3 h-3" />
                                      Disqualify
                                    </button>
                                  </>
                                )}

                                {b.status === 'Approved' && canApproveOrRelease && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        releaseAyudaBeneficiary(b.id);
                                        showToast(
                                          `Marked ${b.residentName} (${b.referenceNumber}) as Released with COA Claim Voucher.`
                                        );
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition cursor-pointer"
                                    >
                                      <CheckCircle2 className="w-3 h-3" />
                                      Mark Released
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setDisqualifyTarget(b);
                                        setDisqualifyReason('');
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold transition cursor-pointer"
                                    >
                                      <Ban className="w-3 h-3" />
                                    </button>
                                  </>
                                )}

                                {canPrintRecords && b.status === 'Released' && (
                                  <button
                                    type="button"
                                    onClick={() => handlePrintCoaPayroll(b)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition cursor-pointer"
                                  >
                                    <Receipt className="w-3 h-3" />
                                    Receipt
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Card Layout (Zero Horizontal Overflow) */}
                <div className="lg:hidden space-y-3">
                  {filteredBeneficiaries.map((b) => {
                    const resident = residents.find((r) => r.id === b.residentId);
                    return (
                      <div
                        key={b.id}
                        className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-mono text-[11px] font-bold text-slate-500">
                              {b.referenceNumber} · {b.dateApplied}
                            </div>
                            <div className="font-extrabold text-sm text-[#233B63] truncate">
                              {b.residentName}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {resident?.recordNumber || b.residentId} · {b.purok}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold shrink-0 ${STATUS_STYLES[b.status]}`}
                          >
                            {b.status === 'Released' ? 'Released' : b.status}
                          </span>
                        </div>

                        <div className="bg-[#F8FAFC] rounded-xl p-2.5 space-y-1.5 text-xs">
                          <div className="font-bold text-slate-800">{b.programTitle}</div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${SECTOR_BADGE_STYLES[b.sectorCategory]}`}
                            >
                              {b.sectorCategory} · {b.assistanceType}
                            </span>
                            <span className="font-extrabold text-[#233B63] tabular-nums">
                              {formatPeso(b.amountOrValue)}
                            </span>
                          </div>
                          {b.indigencyCertRef && (
                            <div className="text-[11px] text-emerald-700 font-semibold">
                              Indigency Cert: {b.indigencyCertRef}
                            </div>
                          )}
                          {b.claimReference && (
                            <div className="text-[11px] font-mono text-emerald-700 font-bold">
                              Claim Voucher: {b.claimReference} ({b.dateReleased})
                            </div>
                          )}
                          {b.remarks && (
                            <p className="text-[11px] text-slate-500">{b.remarks}</p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {b.status === 'Pending Verification' && canApproveOrRelease && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  approveAyudaBeneficiary(b.id);
                                  showToast(`Approved ${b.residentName} (${b.referenceNumber}).`);
                                }}
                                className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDisqualifyTarget(b);
                                  setDisqualifyReason('');
                                }}
                                className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5" />
                                Disqualify
                              </button>
                            </>
                          )}
                          {b.status === 'Approved' && canApproveOrRelease && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  releaseAyudaBeneficiary(b.id);
                                  showToast(`Released grant for ${b.residentName}.`);
                                }}
                                className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Mark Released
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDisqualifyTarget(b);
                                  setDisqualifyReason('');
                                }}
                                className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          {canPrintRecords && b.status === 'Released' && (
                            <button
                              type="button"
                              onClick={() => handlePrintCoaPayroll(b)}
                              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                              Print COA Acknowledgement Receipt
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 2: SOCIAL WELFARE PROGRAMS                               */}
        {/* ============================================================ */}
        {activeTab === 'programs' && (
          <div className="p-4 space-y-4">
            {socialPrograms.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-slate-200 rounded-2xl bg-[#F8FAFC]">
                <Gift className="w-9 h-9 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-bold text-slate-700">
                  No social welfare programs registered yet.
                </p>
                {canAddRecords && (
                  <button
                    type="button"
                    onClick={() => setShowProgramModal(true)}
                    className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#233B63] text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create First Ayuda Program
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {socialPrograms.map((sp) => {
                  const sector = inferSectorFromProgram(sp);
                  const liveCount = ayudaBeneficiaries.filter(
                    (b) => b.programId === sp.id && b.status !== 'Disqualified'
                  ).length;
                  const enrolledDisplay = Math.max(sp.registeredBeneficiaries || 0, liveCount);
                  const slots = sp.targetSlots || Math.max(enrolledDisplay + 20, 50);
                  const pct = Math.min(100, Math.round((enrolledDisplay / slots) * 100));

                  return (
                    <div
                      key={sp.id}
                      className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4 hover:border-blue-200 transition"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${SECTOR_BADGE_STYLES[sector]}`}
                            >
                              {sector}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                              {sp.status}
                            </span>
                          </div>
                          <span className="text-xs font-extrabold text-[#233B63] shrink-0">
                            {sp.grantAmount}
                          </span>
                        </div>

                        <h3 className="text-sm font-extrabold text-[#233B63]">{sp.title}</h3>
                        <p className="text-xs text-slate-600 leading-relaxed">{sp.criteria}</p>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                          <Building2 className="w-3.5 h-3.5 text-slate-400" />
                          <span>
                            Sponsor: <strong className="text-slate-700">{sp.sponsor}</strong>
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2.5 pt-3 border-t border-slate-100">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-600">
                            Enrolled Beneficiaries
                          </span>
                          <span className="font-bold text-[#233B63] tabular-nums">
                            {enrolledDisplay} / {slots} slots ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#233B63] transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setProgramFilter(sp.id);
                              setActiveTab('masterlist');
                            }}
                            className="text-xs font-bold text-slate-600 hover:text-[#233B63] cursor-pointer"
                          >
                            View Masterlist →
                          </button>
                          {canAddRecords && (
                            <button
                              type="button"
                              onClick={() => openEnrollModal(sp.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EAF3FF] hover:bg-blue-100 text-blue-900 border border-blue-200 text-xs font-bold transition cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Enroll Beneficiary
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 3: CALAMITY & RELIEF PACK LOGS                           */}
        {/* ============================================================ */}
        {activeTab === 'relief' && (
          <div className="p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={reliefSearch}
                    onChange={(e) => setReliefSearch(e.target.value)}
                    placeholder="Search household, recipient, purok..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-blue-400"
                  />
                </div>
                <select
                  value={reliefEventFilter}
                  onChange={(e) => setReliefEventFilter(e.target.value)}
                  className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-blue-400"
                >
                  <option value="ALL">All Relief Operations</option>
                  {reliefEvents.map((ev) => (
                    <option key={ev} value={ev}>
                      {ev}
                    </option>
                  ))}
                </select>
              </div>
              {canAddRecords && (
                <button
                  type="button"
                  onClick={() => {
                    setReliefHardStop(null);
                    setShowReliefModal(true);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition cursor-pointer shrink-0"
                >
                  <Package className="w-3.5 h-3.5" />
                  Log Relief Pack Release
                </button>
              )}
            </div>

            {filteredRelief.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-slate-200 rounded-2xl bg-[#F8FAFC]">
                <Package className="w-9 h-9 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-bold text-slate-700">
                  No calamity or relief pack releases recorded.
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Enforces 1 relief pack per household per calamity operation to prevent double-claiming.
                </p>
              </div>
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="px-3.5 py-3">Operation / Event</th>
                        <th className="px-3.5 py-3">Household &amp; Recipient</th>
                        <th className="px-3.5 py-3">Relief Package</th>
                        <th className="px-3.5 py-3">Distributed By</th>
                        <th className="px-3.5 py-3 text-right">Date &amp; Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredRelief.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/80">
                          <td className="px-3.5 py-3 font-bold text-[#233B63]">{r.eventName}</td>
                          <td className="px-3.5 py-3">
                            <div className="font-bold text-slate-900">{r.recipientName}</div>
                            <div className="text-[11px] text-slate-500">
                              {r.householdId} · {r.purok}
                            </div>
                          </td>
                          <td className="px-3.5 py-3">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200 text-[11px] font-semibold">
                              <Package className="w-3 h-3" />
                              {r.packageType}
                            </span>
                          </td>
                          <td className="px-3.5 py-3 text-slate-600">{r.distributedBy}</td>
                          <td className="px-3.5 py-3 text-right font-mono text-[11px] text-slate-500">
                            {r.distributedAt}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="md:hidden space-y-2.5">
                  {filteredRelief.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-2xl border border-slate-200 p-3.5 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#233B63]">{r.recipientName}</span>
                        <span className="font-mono text-[10px] text-slate-500">{r.householdId}</span>
                      </div>
                      <div className="text-[11px] font-semibold text-amber-800">{r.eventName}</div>
                      <div className="text-[11px] text-slate-600">{r.packageType}</div>
                      <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1">
                        <span>{r.purok} · By {r.distributedBy}</span>
                        <span>{r.distributedAt}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* MODAL 1: ENROLL / ENCODE AYUDA BENEFICIARY (RBI-DRIVEN SCREENING) */}
      {/* ================================================================= */}
      {showEnrollModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-[#F8FAFC]">
              <div>
                <h3 className="text-base font-extrabold text-[#233B63]">
                  Enroll / Encode Ayuda Beneficiary
                </h3>
                <p className="text-xs text-slate-500">
                  RBI-verified screening with residency, sector, indigency &amp; anti-duplication guardrails
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowEnrollModal(false)}
                className="p-1.5 rounded-xl hover:bg-slate-200/70 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitEnrollment} className="overflow-y-auto p-5 space-y-4">
              {/* Red Hard-Stop Alert Banner */}
              {(enrollHardStop || isSelectedResidentIneligibleStatus || duplicateEnrollmentMatch) && (
                <div className="rounded-xl bg-rose-50 border border-rose-300 p-3.5 text-rose-900 space-y-1">
                  <div className="flex items-center gap-2 font-extrabold text-xs">
                    <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>
                      {enrollHardStop?.title ||
                        (isSelectedResidentIneligibleStatus
                          ? `Hard Stop: Ineligible Residency Status (${selectedResident?.residencyStatus})`
                          : 'Hard Stop: Duplicate Beneficiary Enrollment')}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed">
                    {enrollHardStop?.message ||
                      (isSelectedResidentIneligibleStatus
                        ? `${selectedResident?.firstName} ${selectedResident?.lastName} (${selectedResident?.recordNumber}) is tagged as ${selectedResident?.residencyStatus} in the RBI and cannot be enrolled into barangay Ayuda payrolls.`
                        : `${selectedResident?.firstName} ${selectedResident?.lastName} is already enrolled in this program (${duplicateEnrollmentMatch?.referenceNumber} · ${duplicateEnrollmentMatch?.status}).`)}
                  </p>
                  {enrollHardStop?.suggestedAction && (
                    <p className="text-[11px] font-semibold text-rose-700">
                      Action: {enrollHardStop.suggestedAction}
                    </p>
                  )}
                </div>
              )}

              {/* Step 1: Searchable RBI Resident Dropdown */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-[#233B63]">
                    1. Select Applicant from Registry of Barangay Inhabitants (RBI) *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setShowEnrollModal(false);
                      setActiveModule('residents');
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:text-blue-900 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Register New Resident in RBI
                  </button>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={residentSearch}
                    onChange={(e) => setResidentSearch(e.target.value)}
                    placeholder={`Type resident name, RBI number (e.g. RBI-${new Date().getFullYear()}-004), or Purok...`}
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-blue-400"
                  />
                </div>

                <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 bg-white">
                  {filteredRbiResidents.length === 0 ? (
                    <div className="p-3 text-center text-xs text-slate-400">
                      No matching RBI residents found.
                    </div>
                  ) : (
                    filteredRbiResidents.map((r) => {
                      const isSelected = r.id === selectedResidentId;
                      const isBlocked =
                        r.residencyStatus === 'Deceased' || r.residencyStatus === 'Transferred';
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => handleSelectResident(r)}
                          className={`w-full text-left px-3 py-2.5 flex items-center justify-between gap-2 transition cursor-pointer ${
                            isSelected
                              ? 'bg-[#EAF3FF] border-l-4 border-l-[#233B63]'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-[10px] font-bold text-slate-500">
                                {r.recordNumber}
                              </span>
                              <span className="text-xs font-bold text-[#233B63]">
                                {r.firstName} {r.lastName}
                              </span>
                              <span className="text-[11px] text-slate-500">· {r.purok}</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1 mt-1">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                  isBlocked
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {r.residencyStatus}
                              </span>
                              {r.isSeniorCitizen && (
                                <span className="px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 text-[9px] font-bold">
                                  Senior
                                </span>
                              )}
                              {r.isPWD && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[9px] font-bold">
                                  PWD
                                </span>
                              )}
                              {r.is4PsBeneficiary && (
                                <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 text-[9px] font-bold">
                                  4Ps
                                </span>
                              )}
                              {r.isSoloParent && (
                                <span className="px-1.5 py-0.5 rounded bg-pink-100 text-pink-800 text-[9px] font-bold">
                                  Solo Parent
                                </span>
                              )}
                            </div>
                          </div>
                          {isSelected && (
                            <CheckCircle2 className="w-4 h-4 text-[#233B63] shrink-0" />
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Auto-Populated RBI Eligibility & Indigency Panel */}
              {selectedResident && (
                <div className="rounded-xl bg-[#F4F7FB] border border-slate-200 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-500">
                      Household &amp; Purok
                    </span>
                    <div className="font-bold text-[#233B63] mt-0.5">
                      {selectedResidentHousehold?.householdNumber ||
                        selectedResident.householdId ||
                        'Unassigned HH'}
                    </div>
                    <div className="text-[11px] text-slate-500">{selectedResident.purok}</div>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-500">
                      Residency Status
                    </span>
                    <div
                      className={`font-bold mt-0.5 ${
                        isSelectedResidentIneligibleStatus ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {selectedResident.residencyStatus}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {selectedResident.occupation || 'Resident'}
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-500">
                      Certificate of Indigency
                    </span>
                    {issuedIndigencyCert ? (
                      <div className="mt-0.5">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 font-bold text-[10px]">
                          <CheckCircle2 className="w-3 h-3" />
                          Verified: {issuedIndigencyCert.referenceNumber}
                        </span>
                      </div>
                    ) : (
                      <div className="text-[11px] text-amber-700 font-semibold mt-0.5">
                        None issued yet in Frontline Services
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Step 2: Program & Assistance Configuration */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#233B63] mb-1">
                    2. Social Welfare / Ayuda Program *
                  </label>
                  <select
                    value={selectedProgramId}
                    onChange={(e) => handleSelectProgram(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-400"
                  >
                    <option value="">-- Select Program --</option>
                    {socialPrograms.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({p.grantAmount})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#233B63] mb-1">
                    Target Sector Category *
                  </label>
                  <select
                    value={enrollSector}
                    onChange={(e) => {
                      setEnrollSector(e.target.value as AyudaSectorCategory);
                      setOverrideSectorWarning(false);
                    }}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-400"
                  >
                    {SECTOR_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#233B63] mb-1">
                    Assistance Type *
                  </label>
                  <select
                    value={enrollAssistanceType}
                    onChange={(e) => setEnrollAssistanceType(e.target.value as AyudaAssistanceType)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-400"
                  >
                    {ASSISTANCE_TYPE_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#233B63] mb-1">
                    Grant Amount / Value (₱) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={enrollAmount}
                    onChange={(e) => setEnrollAmount(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#233B63] mb-1">
                    Certificate of Indigency Ref (Optional)
                  </label>
                  <input
                    type="text"
                    value={enrollIndigencyRef}
                    onChange={(e) => setEnrollIndigencyRef(e.target.value)}
                    placeholder={`Auto-filled if issued (e.g. REQ-${new Date().getFullYear()}-0040)`}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-400"
                  />
                </div>
              </div>

              {/* Sector Match Warning with 1-Click RBI Flag Update OR Authorized Override */}
              {selectedResident && sectorCheck.mismatch && !isSelectedResidentIneligibleStatus && (
                <div className="rounded-xl bg-amber-50 border border-amber-300 p-3.5 space-y-2.5 text-amber-950">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="text-xs">
                      <div className="font-extrabold">
                        Sector Match Warning: Missing &ldquo;{sectorCheck.label}&rdquo; RBI Flag
                      </div>
                      <p className="text-amber-900/90 mt-0.5">
                        {selectedResident.firstName} {selectedResident.lastName} is not currently tagged as{' '}
                        <strong>{sectorCheck.label}</strong> in the Registry of Barangay Inhabitants.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pl-6">
                    <button
                      type="button"
                      onClick={handleQuickUpdateRbiFlag}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold transition cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      1-Click Update RBI as {sectorCheck.label}
                    </button>

                    <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-amber-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={overrideSectorWarning}
                        onChange={(e) => setOverrideSectorWarning(e.target.checked)}
                        className="rounded border-amber-400 text-amber-700 focus:ring-amber-500"
                      />
                      Authorized Override (requires remarks below)
                    </label>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#233B63] mb-1">
                  Verification Remarks / Supporting ID Details {overrideSectorWarning ? '*' : ''}
                </label>
                <textarea
                  rows={2}
                  value={enrollRemarks}
                  onChange={(e) => setEnrollRemarks(e.target.value)}
                  placeholder="e.g., Presented OSCA ID / PWD ID / Medical Abstract verified by BHW..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-400"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowEnrollModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    !selectedResident ||
                    !selectedProgramId ||
                    isSelectedResidentIneligibleStatus ||
                    Boolean(duplicateEnrollmentMatch)
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#233B63] hover:bg-[#1B2E4E] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Submit for Captain Approval
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 2: CREATE AYUDA / SOCIAL WELFARE PROGRAM                    */}
      {/* ================================================================= */}
      {showProgramModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-[#F8FAFC]">
              <div>
                <h3 className="text-base font-extrabold text-[#233B63]">
                  Create Ayuda / Social Welfare Program
                </h3>
                <p className="text-xs text-slate-500">
                  Register a new DSWD, LGU, or Barangay GAD/Social Protection grant track
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowProgramModal(false)}
                className="p-1.5 rounded-xl hover:bg-slate-200/70 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProgram} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#233B63] mb-1">
                  Program Title *
                </label>
                <input
                  type="text"
                  required
                  value={progTitle}
                  onChange={(e) => setProgTitle(e.target.value)}
                  placeholder="e.g., Barangay Educational Assistance for Indigent Students"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-blue-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#233B63] mb-1">
                    Sponsoring Agency / Fund *
                  </label>
                  <input
                    type="text"
                    required
                    value={progSponsor}
                    onChange={(e) => setProgSponsor(e.target.value)}
                    placeholder="e.g., DSWD / Barangay GAD Fund"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-blue-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#233B63] mb-1">
                    Target Sector *
                  </label>
                  <select
                    value={progTargetSector}
                    onChange={(e) => setProgTargetSector(e.target.value as AyudaSectorCategory)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-400"
                  >
                    {SECTOR_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#233B63] mb-1">
                    Grant Label *
                  </label>
                  <input
                    type="text"
                    required
                    value={progGrantLabel}
                    onChange={(e) => setProgGrantLabel(e.target.value)}
                    placeholder="₱2,000 / Grant"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-blue-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#233B63] mb-1">
                    Default Cash (₱) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={progDefaultAmount}
                    onChange={(e) => setProgDefaultAmount(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-blue-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#233B63] mb-1">
                    Target Slots
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={progTargetSlots}
                    onChange={(e) => setProgTargetSlots(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-blue-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#233B63] mb-1">
                  Eligibility Criteria &amp; Documentary Requirements *
                </label>
                <textarea
                  rows={3}
                  required
                  value={progCriteria}
                  onChange={(e) => setProgCriteria(e.target.value)}
                  placeholder="e.g., Bonafide resident registered in RBI with Certificate of Indigency and valid sectoral ID."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-blue-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#233B63] mb-1">
                  Program Status
                </label>
                <select
                  value={progStatus}
                  onChange={(e) => setProgStatus(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-400"
                >
                  <option value="Active">Active</option>
                  <option value="Ongoing Enrollment">Ongoing Enrollment</option>
                  <option value="Standby">Standby</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowProgramModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#233B63] hover:bg-[#1B2E4E] text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Save Social Program
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 3: LOG RELIEF PACK RELEASE (HOUSEHOLD-LEVEL ANTI-DUPLICATE) */}
      {/* ================================================================= */}
      {showReliefModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-[#F8FAFC]">
              <div>
                <h3 className="text-base font-extrabold text-[#233B63]">
                  Log Calamity / Relief Pack Release
                </h3>
                <p className="text-xs text-slate-500">
                  Household-level distribution with 1-pack-per-household anti-duplication lock
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReliefModal(false)}
                className="p-1.5 rounded-xl hover:bg-slate-200/70 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleLogReliefRelease} className="overflow-y-auto p-5 space-y-3.5">
              {reliefHardStop && (
                <div className="rounded-xl bg-rose-50 border border-rose-300 p-3.5 text-rose-900 space-y-1">
                  <div className="flex items-center gap-2 font-extrabold text-xs">
                    <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{reliefHardStop.title}</span>
                  </div>
                  <p className="text-xs leading-relaxed">{reliefHardStop.message}</p>
                  {reliefHardStop.suggestedAction && (
                    <p className="text-[11px] font-semibold text-rose-700">
                      {reliefHardStop.suggestedAction}
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#233B63] mb-1">
                  Relief Event / Calamity Operation *
                </label>
                <input
                  type="text"
                  required
                  value={reliefEventName}
                  onChange={(e) => {
                    setReliefEventName(e.target.value);
                    setReliefHardStop(null);
                  }}
                  placeholder="e.g., Typhoon Kristine Relief Ops"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-blue-400"
                />
                {reliefEvents.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {reliefEvents.slice(0, 3).map((ev) => (
                      <button
                        key={ev}
                        type="button"
                        onClick={() => {
                          setReliefEventName(ev);
                          setReliefHardStop(null);
                        }}
                        className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-[10px] font-semibold text-slate-600 cursor-pointer"
                      >
                        {ev}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#233B63] mb-1">
                  Relief Package Contents *
                </label>
                <input
                  type="text"
                  required
                  value={reliefPackageType}
                  onChange={(e) => setReliefPackageType(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-blue-400"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-[#233B63]">
                  Select Recipient Household *
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={reliefHouseholdSearch}
                    onChange={(e) => setReliefHouseholdSearch(e.target.value)}
                    placeholder="Search Household #, Head of Household, or Purok..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-blue-400"
                  />
                </div>

                <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                  {filteredHouseholds.map((hh) => {
                    const alreadyClaimed = reliefDistributions.some(
                      (r) =>
                        r.eventName === reliefEventName.trim() &&
                        r.householdId === hh.householdNumber
                    );
                    const isSelected = selectedHouseholdId === hh.id;
                    return (
                      <button
                        key={hh.id}
                        type="button"
                        onClick={() => {
                          setSelectedHouseholdId(hh.id);
                          setReliefHardStop(null);
                        }}
                        className={`w-full text-left px-3 py-2.5 flex items-center justify-between gap-2 transition cursor-pointer ${
                          isSelected
                            ? 'bg-amber-50 border-l-4 border-l-amber-600'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#233B63]">
                            {hh.headName}{' '}
                            <span className="font-mono text-[10px] text-slate-500">
                              ({hh.householdNumber})
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {hh.purok} · {hh.memberCount} member(s)
                          </div>
                        </div>
                        {alreadyClaimed ? (
                          <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-[10px] font-bold shrink-0">
                            Already Claimed
                          </span>
                        ) : isSelected ? (
                          <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowReliefModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedHouseholdId}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  <Package className="w-3.5 h-3.5" />
                  Confirm Relief Release
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 4: DISQUALIFY BENEFICIARY REASON                            */}
      {/* ================================================================= */}
      {disqualifyTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-rose-50/70">
              <div>
                <h3 className="text-sm font-extrabold text-rose-900">
                  Disqualify Beneficiary Application
                </h3>
                <p className="text-[11px] text-rose-700">
                  {disqualifyTarget.residentName} ({disqualifyTarget.referenceNumber})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDisqualifyTarget(null)}
                className="p-1.5 rounded-xl hover:bg-rose-100 text-rose-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmDisqualify} className="p-5 space-y-3.5">
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Duplicate Household Claimant',
                  'Non-Resident / Transferred',
                  'Income Exceeds Indigency Threshold',
                  'Incomplete Supporting Documents',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDisqualifyReason(preset)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Reason for Disqualification *
                </label>
                <textarea
                  rows={3}
                  required
                  value={disqualifyReason}
                  onChange={(e) => setDisqualifyReason(e.target.value)}
                  placeholder="Enter statutory/verification reason for COA audit trail..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-rose-400"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDisqualifyTarget(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Ban className="w-3.5 h-3.5" />
                  Confirm Disqualification
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
