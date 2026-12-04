import React, { useMemo, useState } from 'react';
import {
  Scale,
  Plus,
  Clock,
  Printer,
  X,
  ShieldAlert,
  Edit2,
  Pencil,
  Trash2,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Camera,
  Upload,
  AlertTriangle,
} from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import { LuponCase, LuponCaseStage } from '../../types/bpms.ts';
import { ResidentSearchSelect } from '../common/ResidentSearchSelect.tsx';
import { PhotoCaptureModal } from '../common/PhotoCaptureModal.tsx';
import {
  formatBarangayHeaderLines,
  formatPrintDate,
  resolveOfficialSignatories,
} from '../../lib/printHelpers.ts';
import {
  MAX_CASES_PER_HEARING_DATE,
  findNextValidHearingDate,
  resolveLuponHearingDate,
} from '../../lib/luponSchedule.ts';

const DISPUTE_SUBJECT_OPTIONS = [
  'Boundary & Property Line Dispute',
  'Collection of Sum of Money / Unpaid Debt',
  'Ejectment / Unlawful Detainer (Lease Dispute)',
  'Neighborhood Noise & Nuisance Complaint',
  'Slight Physical Injuries / Altercation',
  'Oral Defamation / Slander',
  'Malicious Mischief / Property Damage',
  'Family / Domestic Civil Dispute',
  'Other Civil / KP Cognizable Dispute',
];

const HEARING_VENUE_OPTIONS = [
  'Barangay Lupon Mediation Hall',
  'Office of the Punong Barangay',
  'Barangay Session Hall (2nd Floor)',
  'Pangkat Conciliation Room',
  'On-Site Ocular Inspection & Mediation',
];

export const LuponKP: React.FC = () => {
  const {
    luponCases,
    residents,
    blotter,
    allUsers,
    currentTenant,
    updateLuponStage,
    addLuponCase,
    updateLuponCase,
    deleteLuponCase,
    issueCertificateToFileAction,
    openPrintPreview,
    canAddRecords,
    canDeleteRecords,
    canPrintRecords,
  } = useBPMS();

  const header = formatBarangayHeaderLines(currentTenant);
  const signatories = resolveOfficialSignatories(currentTenant, allUsers);

  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'dateFiled' | 'docketNumber' | 'complainant' | 'disputeSubject' | 'stage'>('dateFiled');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedCase, setSelectedCase] = useState<LuponCase | null>(null);
  const [confirmDeleteCase, setConfirmDeleteCase] = useState(false);
  const [showKpFormModal, setShowKpFormModal] = useState<string | null>(null); // 'form7', 'form9', 'form11', 'form16', 'form20'
  const [showCaseForm, setShowCaseForm] = useState<LuponCase | 'add' | null>(null);

  // Controlled Form State for Add / Edit Lupon Case Modal
  const [linkedBlotterId, setLinkedBlotterId] = useState('');
  const [complainantResidentId, setComplainantResidentId] = useState('');
  const [complainantName, setComplainantName] = useState('');
  const [respondentResidentId, setRespondentResidentId] = useState('');
  const [respondentName, setRespondentName] = useState('');
  const [respondentPhotoUrl, setRespondentPhotoUrl] = useState('');
  const [photoModalState, setPhotoModalState] = useState<{
    open: boolean;
    initialTab: 'camera' | 'upload';
  }>({ open: false, initialTab: 'upload' });
  const [previewRespondentPhoto, setPreviewRespondentPhoto] = useState<{
    url: string;
    name: string;
  } | null>(null);
  const [disputeSubject, setDisputeSubject] = useState(DISPUTE_SUBJECT_OPTIONS[0]);
  const [disputeNature, setDisputeNature] = useState('');
  const [hearingVenue, setHearingVenue] = useState(HEARING_VENUE_OPTIONS[0]);
  const [mediatorName, setMediatorName] = useState(signatories.punongBarangay.name);
  const [stage, setStage] = useState<LuponCaseStage>('mediation');
  const [hearingDate, setHearingDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().split('T')[0];
  });
  const [caseNotes, setCaseNotes] = useState('15-day statutory mediation period commenced under RA 7160 Sec. 410.');

  // Hard stop error state
  const [hardStopError, setHardStopError] = useState<{ title: string; message: string; action: string } | null>(null);

  // Warning banner when a case exceeds max 3 cases per hearing date and is auto-moved
  const [scheduleWarning, setScheduleWarning] = useState<{
    docketLabel: string;
    originalDate: string;
    movedToDate: string;
  } | null>(null);

  // Settlement Form State
  const [settlementTerms, setSettlementTerms] = useState('');

  const mediatorOptions = Array.from(
    new Set([
      `${signatories.punongBarangay.name} (Punong Barangay / Lupon Chairman)`,
      signatories.punongBarangay.name,
      ...allUsers
        .filter((u) => u.role === 'lupon_member' || u.role === 'barangay_secretary' || u.role === 'barangay_kagawad')
        .map((u) => `${u.name} (${u.designation})`),
      'Pangkat Tagapagkasundo Conciliation Panel',
    ].filter(Boolean))
  );

  const openAddCaseModal = () => {
    setLinkedBlotterId('');
    setComplainantResidentId('');
    setComplainantName('');
    setRespondentResidentId('');
    setRespondentName('');
    setRespondentPhotoUrl('');
    setDisputeSubject(DISPUTE_SUBJECT_OPTIONS[0]);
    setDisputeNature('');
    setHearingVenue(HEARING_VENUE_OPTIONS[0]);
    setMediatorName(currentTenant.captainName || mediatorOptions[0]);
    setStage('mediation');
    const d = new Date();
    d.setDate(d.getDate() + 3);
    const defaultStart = d.toISOString().split('T')[0];
    setHearingDate(findNextValidHearingDate(luponCases, defaultStart));
    setCaseNotes('15-day statutory mediation period commenced under RA 7160 Sec. 410.');
    setShowCaseForm('add');
  };

  const openEditCaseModal = (c: LuponCase) => {
    setLinkedBlotterId(c.blotterId || '');
    setComplainantResidentId(c.complainantResidentId || '');
    setComplainantName(c.complainantName);
    setRespondentResidentId(c.respondentResidentId || '');
    setRespondentName(c.respondentName);
    setRespondentPhotoUrl(c.respondentPhotoUrl || '');
    setDisputeSubject(c.disputeSubject || DISPUTE_SUBJECT_OPTIONS[0]);
    setDisputeNature(c.disputeNature);
    setHearingVenue(c.hearingVenue || HEARING_VENUE_OPTIONS[0]);
    setMediatorName(c.mediatorName || currentTenant.captainName);
    setStage(c.stage);
    setHearingDate(c.hearingDate || new Date().toISOString().split('T')[0]);
    setCaseNotes(c.notes || '');
    setShowCaseForm(c);
  };

  const handleSelectBlotterSource = (blotterId: string) => {
    setLinkedBlotterId(blotterId);
    const b = blotter.find((item) => item.id === blotterId);
    if (b) {
      setComplainantName(b.complainantName);
      setComplainantResidentId(b.complainantResidentId || '');
      setRespondentName(b.respondentName);
      setRespondentResidentId(b.respondentResidentId || '');
      if (b.respondentResidentId) {
        setRespondentPhotoUrl('');
      }
      setDisputeSubject(`Elevated from ${b.entryNumber}: ${b.incidentType}`);
      setDisputeNature(b.narrative);
    }
  };

  const handleSelectComplainantResident = (resId: string) => {
    setComplainantResidentId(resId);
    const r = residents.find((item) => item.id === resId);
    if (r) {
      setComplainantName(`${r.firstName} ${r.lastName}`);
    }
  };

  const handleSelectRespondentResident = (resId: string) => {
    setRespondentResidentId(resId);
    const r = residents.find((item) => item.id === resId);
    if (r) {
      setRespondentName(`${r.firstName} ${r.lastName}`);
      setRespondentPhotoUrl('');
    }
  };

  const editingCaseId = showCaseForm && showCaseForm !== 'add' ? showCaseForm.id : undefined;

  const hearingDateCheck = useMemo(
    () => resolveLuponHearingDate(luponCases, hearingDate, editingCaseId),
    [luponCases, hearingDate, editingCaseId]
  );

  const handleSaveCaseForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!complainantName.trim() || !respondentName.trim() || !disputeSubject.trim()) return;

    const scheduleCheck = resolveLuponHearingDate(luponCases, hearingDate, editingCaseId);
    const finalHearingDate = scheduleCheck.resolvedDate || hearingDate;

    const payload = {
      blotterId: linkedBlotterId || undefined,
      complainantName: complainantName.trim(),
      complainantResidentId: complainantResidentId || undefined,
      respondentName: respondentName.trim(),
      respondentResidentId: respondentResidentId || undefined,
      respondentPhotoUrl: !respondentResidentId && respondentPhotoUrl ? respondentPhotoUrl : undefined,
      disputeSubject: disputeSubject.trim(),
      disputeNature: disputeNature.trim(),
      hearingVenue,
      mediatorName,
      stage,
      hearingDate: finalHearingDate,
      notes: caseNotes.trim() || 'Recorded in Katarungang Pambarangay Docket Registry.',
    };

    if (showCaseForm === 'add') {
      const created = addLuponCase(payload);
      if (scheduleCheck.wasMoved) {
        setScheduleWarning({
          docketLabel: `${created.docketNumber || 'New Case'} (${payload.complainantName} vs ${payload.respondentName})`,
          originalDate: scheduleCheck.requestedDate,
          movedToDate: scheduleCheck.resolvedDate,
        });
      }
    } else if (showCaseForm) {
      updateLuponCase(showCaseForm.id, payload);
      if (selectedCase?.id === showCaseForm.id) {
        setSelectedCase((prev) => (prev ? { ...prev, ...payload } : null));
      }
      if (scheduleCheck.wasMoved) {
        setScheduleWarning({
          docketLabel: `${showCaseForm.docketNumber} (${payload.complainantName} vs ${payload.respondentName})`,
          originalDate: scheduleCheck.requestedDate,
          movedToDate: scheduleCheck.resolvedDate,
        });
      }
    }
    setShowCaseForm(null);
  };

  const calculateDaysRemaining = (deadline: string) => {
    if (!deadline) return 0;
    const diffMs = new Date(deadline).getTime() - new Date().setHours(0, 0, 0, 0);
    return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  };

  const handleIssueForm20 = (c: LuponCase) => {
    const res = issueCertificateToFileAction(c.id);
    if (!res.valid) {
      setHardStopError({
        title: res.title || 'Hard Stop Triggered',
        message: res.message || 'Procedural requirement not met.',
        action: res.suggestedAction || 'Please comply with mandatory conciliation stages.',
      });
    } else {
      setShowKpFormModal('form20');
      setSelectedCase(c);
    }
  };

  const handleRecordSettlement = (c: LuponCase) => {
    if (!settlementTerms.trim()) return;
    updateLuponStage(c.id, 'settled', settlementTerms);
    setSettlementTerms('');
    setSelectedCase(null);
  };

  const renderKpFormBody = (formKey: string, caseData: LuponCase) => {
    const venue = caseData.hearingVenue?.trim() || `${header.barangayName} Hall`;
    const formattedHearingDate = caseData.hearingDate
      ? formatPrintDate(caseData.hearingDate)
      : 'the appointed hearing date';
    const formattedFiledDate = formatPrintDate(caseData.dateFiled);

    if (formKey === 'form7') {
      return (
        <div className="space-y-3">
          <p>
            I / We hereby complain against the above-named respondent(s) for violating my / our rights and interests in the following manner:
          </p>
          <div className="p-3.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-800 space-y-1">
            <div className="font-sans text-[11px] uppercase tracking-wider font-bold text-slate-600">
              Subject Matter: {caseData.disputeSubject}
            </div>
            <p className="italic">
              {caseData.disputeNature?.trim() ||
                caseData.notes?.trim() ||
                `Formal barangay complaint filed on ${formattedFiledDate} regarding ${caseData.disputeSubject}.`}
            </p>
          </div>
          <p>
            THEREFORE, I / We pray that the following relief(s) be granted to me / us in accordance with law and/or equity through mandatory mediation and conciliation before the Office of the Lupon Tagapamayapa of <strong>{header.barangayName}</strong>.
          </p>
        </div>
      );
    }

    if (formKey === 'form9') {
      return (
        <div className="space-y-3">
          <p>
            TO: <strong>{caseData.respondentName}</strong> (Respondent)
          </p>
          <p>
            You are hereby summoned to appear before the Punong Barangay / Lupon Tagapamayapa of{' '}
            <strong>{header.barangayName}</strong> in person, together with your witnesses, on{' '}
            <strong>{formattedHearingDate}</strong> at <strong>{venue}</strong>, then and there to answer to a complaint made before this Office by{' '}
            <strong>{caseData.complainantName}</strong> concerning <strong>{caseData.disputeSubject}</strong>.
          </p>
          <p>
            You are hereby warned that if you refuse or willfully fail to appear in obedience to this summons, you may be barred from filing any counterclaim arising from said complaint and may be subject to indirect contempt proceedings pursuant to Section 415 and Section 515 of Republic Act No. 7160.
          </p>
        </div>
      );
    }

    if (formKey === 'form11') {
      return (
        <div className="space-y-3">
          <p>
            TO: <strong>{caseData.complainantName}</strong> (Complainant) &amp;{' '}
            <strong>{caseData.respondentName}</strong> (Respondent)
          </p>
          <p>
            You are hereby notified to appear before the Lupon Tagapamayapa / Pangkat ng Tagapagkasundo on{' '}
            <strong>{formattedHearingDate}</strong> at <strong>{venue}</strong> for the scheduled{' '}
            <strong>{caseData.stage === 'pangkat_conciliation' ? 'Pangkat Conciliation' : 'Mediation'} Hearing</strong> of your complaint regarding{' '}
            <strong>{caseData.disputeSubject}</strong>.
          </p>
          {caseData.mediatorName && (
            <p>
              Presiding Mediator / Conciliator: <strong>{caseData.mediatorName}</strong>.
            </p>
          )}
          <p>
            Personal appearance of the parties is mandatory under Section 415 of Republic Act No. 7160 without the assistance of counsel or representative.
          </p>
        </div>
      );
    }

    if (formKey === 'form16') {
      return (
        <div className="space-y-3">
          <p>
            We, <strong>{caseData.complainantName}</strong> (Complainant) and{' '}
            <strong>{caseData.respondentName}</strong> (Respondent) in the above-captioned barangay dispute, do hereby mutually and voluntarily agree to settle our differences under the following terms and stipulations:
          </p>
          <div className="p-4 bg-slate-50 border border-slate-300 rounded-lg italic text-slate-800">
            {caseData.settlementTerms?.trim() ||
              'Terms of amicable settlement recorded faithfully pursuant to Section 411 and Section 416 of Republic Act No. 7160.'}
          </div>
          <p>
            We bind ourselves to comply honestly and faithfully with the above terms of settlement, which shall have the force and effect of a final judgment of a court upon the expiration of ten (10) days from the date hereof unless repudiated in accordance with Section 418 of Republic Act No. 7160.
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-3">
        <p>
          This is to certify that pursuant to Chapter 7, Title One, Book III of Republic Act No. 7160 (Local Government Code of 1991), personal confrontation between{' '}
          <strong>{caseData.complainantName}</strong> and <strong>{caseData.respondentName}</strong> was duly scheduled before the Office of the Lupon Tagapamayapa of{' '}
          <strong>{header.barangayName}</strong>, but mediation and Pangkat conciliation efforts failed to effect an amicable settlement (or respondent willfully failed to appear despite due notice).
        </p>
        <p>
          THEREFORE, the corresponding complaint for <strong>{caseData.disputeSubject}</strong> may now be officially filed before the proper regular court or competent government office.
        </p>
      </div>
    );
  };

  const handlePrintKpForm = () => {
    if (!selectedCase || !showKpFormModal) return;
    const formKey = showKpFormModal;
    const formTitle =
      formKey === 'form7' ? 'KP FORM NO. 7: COMPLAINANT’S COMPLAINT' :
      formKey === 'form9' ? 'KP FORM NO. 9: SUMMONS' :
      formKey === 'form11' ? 'KP FORM NO. 11: NOTICE OF HEARING' :
      formKey === 'form16' ? 'KP FORM NO. 16: AMICABLE SETTLEMENT (KASUNDUAN)' :
      'KP FORM NO. 20: CERTIFICATE TO FILE ACTION';

    const caseData = selectedCase;
    const fy = header.fiscalYear;
    const mediatorClean = (caseData.mediatorName || '').trim();
    const certifiedSignatory =
      mediatorClean &&
      !mediatorClean.toLowerCase().includes((signatories.punongBarangay.name || '').toLowerCase())
        ? {
            name: mediatorClean.replace(/\s*\([^)]*\)\s*$/, ''),
            designation: 'Assigned Lupon Mediator / Conciliator',
          }
        : signatories.peaceAndOrderChair;

    setShowKpFormModal(null);

    openPrintPreview({
      title: formTitle,
      subtitle: `Office of the Lupon Tagapamayapa · Dispute: ${caseData.disputeSubject} · Case Docket: ${caseData.docketNumber}`,
      reportCode: `KP-${formKey.toUpperCase()}-${fy}`,
      period: `CY ${fy}`,
      orientation: 'portrait',
      preparedBy: {
        name: signatories.barangaySecretary.name,
        designation: 'Lupon Secretary',
      },
      certifiedBy: certifiedSignatory,
      approvedBy: {
        name: signatories.punongBarangay.name,
        designation: 'Punong Barangay / Lupon Chairman',
      },
      content: (
        <div className="space-y-4 font-serif text-slate-900 leading-relaxed text-sm">
          <div className="flex justify-between items-start text-xs border-b border-slate-300 pb-3 font-sans">
            <div>
              <span className="text-slate-500 block">Complainant:</span>
              <strong className="text-slate-900 text-sm">{caseData.complainantName}</strong>
              <span className="text-slate-400 block text-[11px]">— against —</span>
              <span className="text-slate-500 block">Respondent:</span>
              <strong className="text-slate-900 text-sm">{caseData.respondentName}</strong>
            </div>
            <div className="text-right">
              <div><span className="text-slate-500">Barangay Case No:</span> <strong className="font-mono text-slate-900">{caseData.docketNumber}</strong></div>
              <div><span className="text-slate-500">Subject Matter:</span> <strong>{caseData.disputeSubject}</strong></div>
              <div><span className="text-slate-500">Date Filed:</span> <strong>{formatPrintDate(caseData.dateFiled)}</strong></div>
            </div>
          </div>

          <div className="py-2 text-justify">
            {renderKpFormBody(formKey, caseData)}
          </div>
        </div>
      ),
    });
  };

  const handleSortByChange = (value: typeof sortBy) => {
    setSortBy(value);
    setSortDir(value === 'dateFiled' ? 'desc' : 'asc');
  };

  const filteredCases = useMemo(() => {
    const q = search.toLowerCase();
    const matched = luponCases.filter((c) => {
      return (
        (c.docketNumber || '').toLowerCase().includes(q) ||
        (c.complainantName || '').toLowerCase().includes(q) ||
        (c.respondentName || '').toLowerCase().includes(q) ||
        (c.disputeSubject || '').toLowerCase().includes(q)
      );
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    return [...matched].sort((a, b) => {
      let cmp = 0;
      switch (sortBy) {
        case 'dateFiled': {
          const timeA = Date.parse(a.dateFiled || '');
          const timeB = Date.parse(b.dateFiled || '');
          cmp =
            !Number.isNaN(timeA) && !Number.isNaN(timeB)
              ? timeA - timeB
              : (a.dateFiled || '').localeCompare(b.dateFiled || '');
          break;
        }
        case 'docketNumber':
          cmp = (a.docketNumber || '').localeCompare(b.docketNumber || '', undefined, {
            numeric: true,
            sensitivity: 'base',
          });
          break;
        case 'complainant':
          cmp = (a.complainantName || '').localeCompare(b.complainantName || '', undefined, {
            sensitivity: 'base',
          });
          break;
        case 'disputeSubject':
          cmp = (a.disputeSubject || '').localeCompare(b.disputeSubject || '', undefined, {
            sensitivity: 'base',
          });
          break;
        case 'stage':
          cmp = (a.stage || '').localeCompare(b.stage || '', undefined, {
            sensitivity: 'base',
          });
          break;
      }
      return cmp * dir;
    });
  }, [luponCases, search, sortBy, sortDir]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Sections 399–422 of RA 7160</span>
          </div>
          <h2 className="text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5">
            Katarungang Pambarangay &amp; Lupon Tagapamayapa
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canAddRecords && (
            <button
              onClick={openAddCaseModal}
              className="px-3.5 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Record New Case
            </button>
          )}
          <span className="px-3 py-1.5 bg-purple-50 text-purple-900 border border-purple-200 rounded-xl text-xs font-semibold">
            {luponCases.length} Active Dockets
          </span>
        </div>
      </div>

      {/* Hearing Date Limit Warning Banner (Max 3 Cases per Hearing Date) */}
      {scheduleWarning && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 flex items-start justify-between gap-3 shadow-xs animate-in fade-in">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-100 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="text-xs text-amber-950 space-y-1 min-w-0">
              <div className="font-bold text-amber-900">
                Hearing Date Full (Maximum {MAX_CASES_PER_HEARING_DATE} Cases Per Date) — Automatically Rescheduled
              </div>
              <p className="text-amber-900/90 leading-relaxed">
                <strong>{scheduleWarning.docketLabel}</strong> could not be scheduled on{' '}
                <strong className="font-mono">{formatPrintDate(scheduleWarning.originalDate)}</strong> because that hearing date already has the maximum of{' '}
                <strong>{MAX_CASES_PER_HEARING_DATE} cases</strong>. It has been automatically moved to the next valid hearing date:{' '}
                <strong className="font-mono underline decoration-amber-500">
                  {formatPrintDate(scheduleWarning.movedToDate)} ({scheduleWarning.movedToDate})
                </strong>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setScheduleWarning(null)}
            aria-label="Dismiss scheduling warning"
            className="p-1 text-amber-700 hover:text-amber-900 hover:bg-amber-100 rounded-lg shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Sort */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1 min-w-0">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search docket #, complainant, respondent, or dispute subject..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <label
            htmlFor="lupon-sort-by"
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 whitespace-nowrap"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
            <span>Sort by:</span>
          </label>
          <select
            id="lupon-sort-by"
            value={sortBy}
            onChange={(e) => handleSortByChange(e.target.value as typeof sortBy)}
            className="flex-1 sm:flex-initial px-2.5 py-2 text-xs font-medium text-slate-700 bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500 cursor-pointer"
          >
            <option value="dateFiled">Date Filed</option>
            <option value="docketNumber">Docket #</option>
            <option value="complainant">Complainant</option>
            <option value="disputeSubject">Dispute Subject</option>
            <option value="stage">Stage</option>
          </select>
          <button
            type="button"
            onClick={() => setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
            aria-label={sortDir === 'asc' ? 'Sort descending' : 'Sort ascending'}
            title={sortDir === 'asc' ? 'Ascending (click to reverse)' : 'Descending (click to reverse)'}
            className="p-2 bg-[#F4F7FB] hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-xl transition-colors cursor-pointer shrink-0"
          >
            {sortDir === 'asc' ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Case Dockets List (Mobile-only: Docket # & Parties Involved, clickable, zero horizontal scroll) */}
      <div className="md:hidden bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] font-bold border-b border-slate-200 px-3.5 py-2.5 flex items-center gap-3">
          <span className="w-[104px] shrink-0">Docket #</span>
          <span className="flex-1 min-w-0">Parties Involved</span>
        </div>
        <div className="divide-y divide-slate-100">
          {filteredCases.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No Lupon / KP case dockets recorded.
            </div>
          ) : (
            filteredCases.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setConfirmDeleteCase(false);
                  setSelectedCase(c);
                }}
                className="w-full text-left px-3.5 py-3 flex items-center gap-3 hover:bg-purple-50/40 active:bg-purple-50 transition-colors cursor-pointer"
              >
                <span className="w-[104px] shrink-0 font-mono text-xs font-bold text-purple-950 whitespace-nowrap">
                  {c.docketNumber}
                </span>
                <div className="flex-1 min-w-0 text-xs leading-snug break-words">
                  <div className="font-bold text-[#233B63]">{c.complainantName}</div>
                  <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                    <span>
                      vs <span className="font-semibold text-slate-700">{c.respondentName}</span>
                    </span>
                    {c.respondentPhotoUrl && (
                      <img
                        src={c.respondentPhotoUrl}
                        alt={c.respondentName}
                        className="w-5 h-5 rounded-full object-cover border border-purple-200 shrink-0"
                      />
                    )}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Desktop Case Dockets Table (unchanged on md+) */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="p-3.5">Docket #</th>
                <th className="p-3.5">Dispute Subject</th>
                <th className="p-3.5">Parties Involved</th>
                <th className="p-3.5">Procedural Stage</th>
                <th className="p-3.5">Statutory Clock</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCases.map((c) => {
                const daysLeft = calculateDaysRemaining(c.mediationDeadline);
                return (
                  <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-3.5 font-mono font-bold text-purple-950">{c.docketNumber}</td>
                    <td className="p-3.5">
                      <div className="font-bold text-slate-800">{c.disputeSubject}</div>
                      <div className="text-[11px] text-slate-400">Filed: {c.dateFiled} · Venue: {c.hearingVenue}</div>
                    </td>
                    <td className="p-3.5">
                      <div className="font-bold text-[#233B63]">{c.complainantName}</div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                        <span>
                          vs <span className="font-semibold text-slate-700">{c.respondentName}</span>
                        </span>
                        {c.respondentPhotoUrl && (
                          <img
                            src={c.respondentPhotoUrl}
                            alt={c.respondentName}
                            title="Non-RBI respondent photo on record"
                            className="w-5 h-5 rounded-full object-cover border border-purple-200 shrink-0"
                          />
                        )}
                      </div>
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${
                          c.stage === 'settled'
                            ? 'bg-[#DDF3EC] text-teal-800 border border-[#BBE7D7]'
                            : c.stage === 'mediation'
                            ? 'bg-[#EEE8FA] text-purple-900 border border-[#DCD1F5]'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {c.stage.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="p-3.5">
                      {c.stage === 'mediation' ? (
                        <div className="flex items-center gap-1.5 text-amber-800 font-semibold">
                          <Clock className="w-3.5 h-3.5" />
                          <span>{daysLeft > 0 ? `${daysLeft} days remaining` : 'Mediation Elapsed'}</span>
                        </div>
                      ) : c.stage === 'settled' ? (
                        <div className="text-teal-800 font-medium">
                          Repudiation expires: <strong>{c.repudiationDeadline}</strong>
                        </div>
                      ) : (
                        <span className="text-slate-400">Court Certified</span>
                      )}
                    </td>
                    <td className="p-3.5 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => setSelectedCase(c)}
                        className="px-2.5 py-1 bg-[#EEE8FA] hover:bg-purple-100 text-purple-900 rounded-lg text-xs font-semibold inline-flex items-center gap-1 shadow-2xs cursor-pointer"
                      >
                        Manage Conciliation
                      </button>
                      {canPrintRecords && (
                        <button
                          onClick={() => handleIssueForm20(c)}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1 shadow-2xs cursor-pointer"
                          title="Issue KP Form 20 (Certificate to File Action)"
                        >
                          KP Form 20
                        </button>
                      )}
                      <button
                        onClick={() => openEditCaseModal(c)}
                        className="p-1.5 bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-700 rounded-lg inline-flex items-center shadow-2xs cursor-pointer"
                        title="Edit Case Docket"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      {canDeleteRecords && (
                        <button
                          onClick={() => deleteLuponCase(c.id)}
                          className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg inline-flex items-center shadow-2xs cursor-pointer"
                          title="Delete Case Docket"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* HARD STOP ERROR MODAL (Mandatory Section 26 / Module 23 compliance!) */}
      {hardStopError && (
        <div className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border-2 border-rose-300 w-full max-w-lg max-h-[90dvh] overflow-y-auto p-5 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-rose-900">{hardStopError.title}</h3>
                  <div className="text-[11px] font-semibold text-rose-600 uppercase tracking-wider mt-0.5">
                    Administrative &amp; Statutory Procedural Block
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHardStopError(null)}
                aria-label="Close procedural alert"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 md:p-1.5 bg-rose-50 md:bg-transparent border border-rose-200 md:border-transparent text-rose-700 md:text-slate-400 hover:text-rose-900 rounded-xl md:rounded-lg text-xs font-bold shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span className="md:hidden">Close</span>
              </button>
            </div>

            <div className="p-3.5 bg-rose-50/70 border border-rose-200 rounded-xl text-xs text-rose-950 leading-relaxed">
              {hardStopError.message}
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 space-y-1">
              <span className="font-bold text-slate-800 block">Required Next Steps:</span>
              <p className="text-slate-600">{hardStopError.action}</p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setHardStopError(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Acknowledge &amp; Return to Docket
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MANAGE CASE & GENERATE KP FORMS MODAL */}
      {selectedCase && (
        <div className="fixed inset-0 z-[80] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 border-b border-slate-100 bg-purple-50/50 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-purple-950 break-words">
                  Case Docket {selectedCase.docketNumber}: {selectedCase.complainantName} vs {selectedCase.respondentName}
                </h3>
                <p className="text-[11px] text-slate-500 truncate">Mediator: {selectedCase.mediatorName}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteCase(false);
                  setSelectedCase(null);
                }}
                aria-label="Close case details"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 md:p-5 overflow-y-auto space-y-4 text-xs">
              {(() => {
                const rbiRespondent = selectedCase.respondentResidentId
                  ? residents.find((r) => r.id === selectedCase.respondentResidentId)
                  : undefined;
                const displayRespondentPhoto =
                  selectedCase.respondentPhotoUrl || rbiRespondent?.photoUrl || '';
                return (
                  <div className="p-3 bg-slate-50 rounded-xl space-y-2 border border-slate-100">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pb-2 border-b border-slate-200/70">
                      <div>
                        <span className="text-[11px] text-slate-400 block">Complainant:</span>
                        <strong className="text-[#233B63]">{selectedCase.complainantName}</strong>
                      </div>
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="min-w-0">
                          <span className="text-[11px] text-slate-400 block">
                            Respondent {!selectedCase.respondentResidentId ? '(Non-RBI)' : '(RBI)'}:
                          </span>
                          <strong className="text-slate-800 break-words">{selectedCase.respondentName}</strong>
                        </div>
                        {displayRespondentPhoto && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewRespondentPhoto({
                                url: displayRespondentPhoto,
                                name: selectedCase.respondentName,
                              })
                            }
                            title="Click to enlarge respondent photo"
                            className="shrink-0 group relative cursor-pointer"
                          >
                            <img
                              src={displayRespondentPhoto}
                              alt={`Respondent ${selectedCase.respondentName}`}
                              className="w-12 h-12 rounded-xl object-cover border-2 border-purple-200 group-hover:border-purple-500 shadow-2xs transition-colors"
                            />
                          </button>
                        )}
                      </div>
                    </div>
                    <div><strong>Subject:</strong> {selectedCase.disputeSubject}</div>
                    <div><strong>Nature:</strong> {selectedCase.disputeNature}</div>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <span className="text-[11px] text-slate-400 block">Date Filed:</span>
                        <strong className="text-slate-800">{selectedCase.dateFiled}</strong>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-400 block">Hearing Date:</span>
                        <strong className="text-slate-800">{selectedCase.hearingDate || 'To be set'}</strong>
                      </div>
                      <div className="col-span-2">
                        <span className="text-[11px] text-slate-400 block">Hearing Venue:</span>
                        <strong className="text-slate-800">{selectedCase.hearingVenue}</strong>
                      </div>
                    </div>
                    <div><strong>15-Day Mediation Deadline:</strong> {selectedCase.mediationDeadline}</div>
                    <div>
                      <strong>Current Stage:</strong>{' '}
                      <span className="capitalize font-bold text-purple-900">{selectedCase.stage.replace(/_/g, ' ')}</span>
                    </div>
                    {selectedCase.stage === 'mediation' && (
                      <div className="flex items-center gap-1.5 text-amber-800 font-semibold pt-0.5">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {calculateDaysRemaining(selectedCase.mediationDeadline) > 0
                            ? `${calculateDaysRemaining(selectedCase.mediationDeadline)} days remaining`
                            : 'Mediation Elapsed'}
                        </span>
                      </div>
                    )}
                    {selectedCase.stage === 'settled' && selectedCase.repudiationDeadline && (
                      <div className="text-teal-800 font-medium pt-0.5">
                        Repudiation expires: <strong>{selectedCase.repudiationDeadline}</strong>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Update Procedural Stage Selection */}
              <div className="border border-purple-200 bg-purple-50/30 rounded-xl p-3.5 space-y-2">
                <label className="font-bold text-purple-950 block">Update Procedural Conciliation Stage:</label>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'mediation', label: '15-Day Mediation' },
                      { id: 'pangkat_conciliation', label: 'Pangkat Conciliation' },
                      { id: 'settled', label: 'Settled (Kasunduan)' },
                      { id: 'repudiated', label: 'Repudiated' },
                      { id: 'dismissed', label: 'Dismissed' },
                    ] as { id: LuponCaseStage; label: string }[]
                  ).map((stg) => (
                    <button
                      key={stg.id}
                      type="button"
                      onClick={() => {
                        updateLuponStage(selectedCase.id, stg.id);
                        setSelectedCase({ ...selectedCase, stage: stg.id });
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        selectedCase.stage === stg.id
                          ? 'bg-purple-800 text-white border-purple-800'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-purple-50'
                      }`}
                    >
                      {stg.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Generate Official KP Forms */}
              {canPrintRecords && (
                <div className="border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                  <span className="font-bold text-slate-800 block">Print Official Katarungang Pambarangay Forms:</span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setShowKpFormModal('form7')}
                      className="p-2.5 bg-slate-50 hover:bg-purple-50 border border-slate-200 rounded-lg text-left flex items-center justify-between cursor-pointer"
                    >
                      <div>
                        <div className="font-bold text-slate-800">KP Form 7</div>
                        <div className="text-[10px] text-slate-500">Complainant&apos;s Complaint</div>
                      </div>
                      <Printer className="w-3.5 h-3.5 text-slate-400" />
                    </button>

                    <button
                      onClick={() => setShowKpFormModal('form9')}
                      className="p-2.5 bg-slate-50 hover:bg-purple-50 border border-slate-200 rounded-lg text-left flex items-center justify-between cursor-pointer"
                    >
                      <div>
                        <div className="font-bold text-slate-800">KP Form 9</div>
                        <div className="text-[10px] text-slate-500">Summons for Respondent</div>
                      </div>
                      <Printer className="w-3.5 h-3.5 text-slate-400" />
                    </button>

                    <button
                      onClick={() => setShowKpFormModal('form11')}
                      className="p-2.5 bg-slate-50 hover:bg-purple-50 border border-slate-200 rounded-lg text-left flex items-center justify-between cursor-pointer"
                    >
                      <div>
                        <div className="font-bold text-slate-800">KP Form 11</div>
                        <div className="text-[10px] text-slate-500">Notice of Hearing</div>
                      </div>
                      <Printer className="w-3.5 h-3.5 text-slate-400" />
                    </button>

                    <button
                      onClick={() => setShowKpFormModal('form16')}
                      className="p-2.5 bg-slate-50 hover:bg-purple-50 border border-slate-200 rounded-lg text-left flex items-center justify-between cursor-pointer"
                    >
                      <div>
                        <div className="font-bold text-slate-800">KP Form 16</div>
                        <div className="text-[10px] text-slate-500">Amicable Settlement</div>
                      </div>
                      <Printer className="w-3.5 h-3.5 text-slate-400" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleIssueForm20(selectedCase)}
                      className="col-span-2 p-2.5 bg-rose-50/70 hover:bg-rose-50 border border-rose-200 rounded-lg text-left flex items-center justify-between cursor-pointer"
                    >
                      <div>
                        <div className="font-bold text-rose-900">KP Form 20</div>
                        <div className="text-[10px] text-rose-700">Certificate to File Action (CFA)</div>
                      </div>
                      <Printer className="w-3.5 h-3.5 text-rose-500" />
                    </button>
                  </div>
                </div>
              )}

              {/* Record Amicable Settlement (KP Form 16) */}
              {selectedCase.stage !== 'settled' && (
                <div className="border border-teal-200 bg-teal-50/40 rounded-xl p-3.5 space-y-2">
                  <span className="font-bold text-teal-900 block">Record Amicable Settlement (Kasunduan):</span>
                  <textarea
                    rows={2}
                    value={settlementTerms}
                    onChange={(e) => setSettlementTerms(e.target.value)}
                    placeholder="Enter agreed terms, installment dates, or compliance actions..."
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-teal-500 bg-white"
                  />
                  <button
                    onClick={() => handleRecordSettlement(selectedCase)}
                    disabled={!settlementTerms.trim()}
                    className="px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-lg font-semibold shadow-2xs cursor-pointer"
                  >
                    Commit Amicable Settlement (Starts 10-Day Repudiation Clock)
                  </button>
                </div>
              )}
            </div>

            {/* Footer: Mobile shows small Pencil (edit) & Trash Can (delete) icons only; Desktop unchanged */}
            <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs shrink-0">
              <span className="text-slate-400 font-mono truncate">{selectedCase.docketNumber}</span>

              {/* Mobile-only footer actions: small pencil & trash can icons only */}
              <div className="flex md:hidden items-center gap-2">
                {canDeleteRecords && confirmDeleteCase ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-rose-700">Delete?</span>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteCase(false)}
                      className="px-2.5 py-1 bg-white border border-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteLuponCase(selectedCase.id);
                        setConfirmDeleteCase(false);
                        setSelectedCase(null);
                      }}
                      className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      Confirm
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => openEditCaseModal(selectedCase)}
                      aria-label="Edit case docket"
                      title="Edit"
                      className="w-8 h-8 rounded-lg bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] inline-flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {canDeleteRecords && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCase(true)}
                        aria-label="Delete case docket"
                        title="Delete"
                        className="w-8 h-8 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </>
                )}
              </div>

              {/* Desktop footer (unchanged) */}
              <div className="hidden md:flex justify-end">
                <button
                  onClick={() => {
                    setConfirmDeleteCase(false);
                    setSelectedCase(null);
                  }}
                  className="px-4 py-1.5 bg-[#233B63] text-white rounded-lg font-medium cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RECORD NEW / EDIT LUPON CASE MODAL WITH FULL SELECTIONS & OPTIONS */}
      {showCaseForm && (
        <div className="fixed inset-0 z-[90] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 border-b border-slate-100 bg-purple-50/60 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-purple-950 flex items-center gap-1.5">
                  <Scale className="w-4 h-4 text-purple-800" />
                  <span>
                    {showCaseForm === 'add'
                      ? 'Record New Lupon / Katarungang Pambarangay Case'
                      : `Edit Case Docket (${showCaseForm.docketNumber})`}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Mandatory 15-Day Conciliation Docket under RA 7160 Sections 399–422
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCaseForm(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCaseForm} className="p-5 overflow-y-auto space-y-3.5 text-xs">
              {/* Optional Blotter Referral Selection */}
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Link to Existing Blotter Entry (Optional Referral)
                </label>
                <select
                  value={linkedBlotterId}
                  onChange={(e) => handleSelectBlotterSource(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:outline-blue-500"
                >
                  <option value="">-- Direct KP Docket Filing (No linked blotter) --</option>
                  {blotter.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.entryNumber}: {b.complainantName} vs {b.respondentName} ({b.incidentType})
                    </option>
                  ))}
                </select>
              </div>

              {/* Complainant Selection from RBI + Name Input */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Search Complainant from RBI
                  </label>
                  <ResidentSearchSelect
                    residents={residents}
                    value={complainantResidentId}
                    onChange={handleSelectComplainantResident}
                    placeholder="Type complainant name or RBI #..."
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Complainant Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={complainantName}
                    onChange={(e) => setComplainantName(e.target.value)}
                    placeholder="Enter or select complainant name"
                    className="w-full py-2.5 px-3 border border-slate-300 rounded-xl focus:outline-blue-500"
                  />
                </div>
              </div>

              {/* Respondent Selection from RBI + Name Input */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Search Respondent from RBI
                  </label>
                  <ResidentSearchSelect
                    residents={residents}
                    value={respondentResidentId}
                    onChange={handleSelectRespondentResident}
                    placeholder="Type respondent name or RBI #..."
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Respondent Full Name *
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      required
                      value={respondentName}
                      onChange={(e) => setRespondentName(e.target.value)}
                      placeholder="Enter or select respondent name"
                      className="flex-1 min-w-0 py-2.5 px-3 border border-slate-300 rounded-xl focus:outline-blue-500"
                    />
                    {!respondentResidentId && (
                      respondentPhotoUrl ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setPhotoModalState({ open: true, initialTab: 'upload' })
                            }
                            title="View or change respondent photo"
                            className="w-[38px] h-[38px] rounded-xl overflow-hidden border-2 border-purple-500 shadow-2xs shrink-0 cursor-pointer"
                          >
                            <img
                              src={respondentPhotoUrl}
                              alt="Respondent photo"
                              className="w-full h-full object-cover"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRespondentPhotoUrl('')}
                            title="Remove respondent photo"
                            aria-label="Remove respondent photo"
                            className="w-7 h-[38px] inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setPhotoModalState({ open: true, initialTab: 'camera' })
                            }
                            title="Take picture of respondent (not in RBI)"
                            aria-label="Take picture of respondent"
                            className="w-[38px] h-[38px] inline-flex items-center justify-center bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 rounded-xl transition-colors cursor-pointer"
                          >
                            <Camera className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPhotoModalState({ open: true, initialTab: 'upload' })
                            }
                            title="Upload picture of respondent (not in RBI)"
                            aria-label="Upload picture of respondent"
                            className="w-[38px] h-[38px] inline-flex items-center justify-center bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl transition-colors cursor-pointer"
                          >
                            <Upload className="w-4 h-4" />
                          </button>
                        </div>
                      )
                    )}
                  </div>
                  {!respondentResidentId && (
                    <p className="text-[10px] text-slate-400 mt-1">
                      {respondentPhotoUrl
                        ? 'Respondent record photo attached · Click photo to retake or replace.'
                        : 'Not in RBI? Take or upload a respondent photo for records.'}
                    </p>
                  )}
                </div>
              </div>

              {/* Dispute Subject Category Dropdown & Procedural Stage Dropdown */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Dispute Subject / Cause of Action *
                  </label>
                  <select
                    value={
                      DISPUTE_SUBJECT_OPTIONS.includes(disputeSubject)
                        ? disputeSubject
                        : 'Custom'
                    }
                    onChange={(e) => {
                      if (e.target.value !== 'Custom') {
                        setDisputeSubject(e.target.value);
                      }
                    }}
                    className="w-full p-2 border border-slate-300 rounded-xl focus:outline-blue-500"
                  >
                    {DISPUTE_SUBJECT_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                    {!DISPUTE_SUBJECT_OPTIONS.includes(disputeSubject) && (
                      <option value="Custom">{disputeSubject}</option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Procedural Stage *
                  </label>
                  <select
                    value={stage}
                    onChange={(e) => setStage(e.target.value as LuponCaseStage)}
                    className="w-full p-2 border border-slate-300 rounded-xl focus:outline-blue-500"
                  >
                    <option value="mediation">Mediation (15-Day Window)</option>
                    <option value="pangkat_conciliation">Pangkat Conciliation</option>
                    <option value="settled">Settled (Kasunduan)</option>
                    <option value="repudiated">Repudiated</option>
                    <option value="certified_to_court">Certified to Court (KP Form 20)</option>
                    <option value="dismissed">Dismissed</option>
                  </select>
                </div>
              </div>

              {/* Hearing Venue Dropdown, Mediator Dropdown & Hearing Date */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Hearing Venue *
                  </label>
                  <select
                    value={hearingVenue}
                    onChange={(e) => setHearingVenue(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-xl focus:outline-blue-500"
                  >
                    {HEARING_VENUE_OPTIONS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Assigned Mediator *
                  </label>
                  <select
                    value={mediatorName}
                    onChange={(e) => setMediatorName(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-xl focus:outline-blue-500"
                  >
                    {mediatorOptions.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Scheduled Hearing Date
                  </label>
                  <input
                    type="date"
                    value={hearingDate}
                    onChange={(e) => setHearingDate(e.target.value)}
                    className={`w-full p-2 border rounded-xl focus:outline-blue-500 ${
                      hearingDateCheck.wasMoved
                        ? 'border-amber-400 bg-amber-50/50'
                        : 'border-slate-300'
                    }`}
                  />
                  {hearingDate && (
                    <div
                      className={`text-[10px] mt-1 font-semibold ${
                        hearingDateCheck.wasMoved ? 'text-amber-700' : 'text-slate-500'
                      }`}
                    >
                      {hearingDateCheck.existingCount} / {MAX_CASES_PER_HEARING_DATE} cases scheduled on this date
                      {hearingDateCheck.wasMoved ? ' (Full)' : ''}
                    </div>
                  )}
                </div>
              </div>

              {hearingDateCheck.wasMoved && (
                <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-start justify-between gap-2.5 text-xs text-amber-950">
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="leading-relaxed">
                      <strong className="text-amber-900 block">
                        Maximum {MAX_CASES_PER_HEARING_DATE} cases reached for {formatPrintDate(hearingDateCheck.requestedDate)}
                      </strong>
                      <span>
                        Saving this case will automatically move its hearing to the next valid hearing date:{' '}
                        <strong>{formatPrintDate(hearingDateCheck.resolvedDate)} ({hearingDateCheck.resolvedDate})</strong>.
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHearingDate(hearingDateCheck.resolvedDate)}
                    className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    Use {hearingDateCheck.resolvedDate}
                  </button>
                </div>
              )}

              {/* Dispute Nature / Narrative */}
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Dispute Nature / Statement of Facts &amp; Relief Sought *
                </label>
                <textarea
                  rows={3}
                  required
                  value={disputeNature}
                  onChange={(e) => setDisputeNature(e.target.value)}
                  placeholder="Describe the facts of the dispute, claims of the complainant, and relief sought..."
                  className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCaseForm(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-semibold shadow-xs cursor-pointer"
                >
                  {showCaseForm === 'add' ? 'Save Case Docket' : 'Save Case Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* KP FORM PREVIEW MODAL (Printable Legal Document) */}
      {showKpFormModal && selectedCase && (
        <div className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between no-print">
              <span className="text-xs font-bold text-slate-700 uppercase">
                {showKpFormModal.toUpperCase()} Preview · Katarungang Pambarangay
              </span>
              <div className="flex items-center gap-2">
                {canPrintRecords && (
                  <button
                    onClick={handlePrintKpForm}
                    className="px-3.5 py-1.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print Form
                  </button>
                )}
                <button onClick={() => setShowKpFormModal(null)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-8 font-serif text-slate-900 print-document text-xs sm:text-sm leading-relaxed space-y-4">
              <div className="text-center pb-4 border-b border-slate-900">
                <div className="uppercase tracking-widest text-slate-600 text-[11px]">{header.republicLine}</div>
                {header.locationLine && (
                  <div className="text-[11px] text-slate-600">{header.locationLine}</div>
                )}
                {header.lguLine && (
                  <div className="text-xs font-semibold text-slate-700">{header.lguLine}</div>
                )}
                <div className="font-bold text-[#233B63] text-base uppercase mt-0.5">{header.barangayName}</div>
                <div className="text-xs font-bold uppercase mt-1">OFFICE OF THE LUPON TAGAPAMAYAPA</div>
              </div>

              <div className="flex justify-between items-start text-xs pt-2">
                <div>
                  <strong>{selectedCase.complainantName}</strong>, Complainant<br />
                  — against —<br />
                  <strong>{selectedCase.respondentName}</strong>, Respondent
                </div>
                <div className="text-right">
                  <strong>Barangay Case No:</strong> {selectedCase.docketNumber}<br />
                  <strong>For:</strong> {selectedCase.disputeSubject}<br />
                  <strong>Date Filed:</strong> {formatPrintDate(selectedCase.dateFiled)}
                </div>
              </div>

              <div className="text-center py-3">
                <h3 className="font-bold text-base uppercase underline tracking-wider">
                  {showKpFormModal === 'form7' && 'KP FORM NO. 7: COMPLAINANT’S COMPLAINT'}
                  {showKpFormModal === 'form9' && 'KP FORM NO. 9: SUMMONS'}
                  {showKpFormModal === 'form11' && 'KP FORM NO. 11: NOTICE OF HEARING'}
                  {showKpFormModal === 'form16' && 'KP FORM NO. 16: AMICABLE SETTLEMENT (KASUNDUAN)'}
                  {showKpFormModal === 'form20' && 'KP FORM NO. 20: CERTIFICATE TO FILE ACTION'}
                </h3>
              </div>

              <div className="text-justify">
                {renderKpFormBody(showKpFormModal, selectedCase)}
              </div>

              <div className="mt-10 pt-6 grid grid-cols-3 gap-6 text-center">
                <div>
                  <div className="border-t border-slate-800 pt-1 font-bold uppercase text-xs">{signatories.barangaySecretary.name}</div>
                  <div className="text-[10px] text-slate-500">Lupon Secretary</div>
                </div>
                <div>
                  <div className="border-t border-slate-800 pt-1 font-bold text-xs">{selectedCase.complainantName}</div>
                  <div className="text-[10px] text-slate-500">Complainant</div>
                </div>
                <div>
                  <div className="border-t border-slate-800 pt-1 font-bold uppercase text-xs">{signatories.punongBarangay.name}</div>
                  <div className="text-[10px] text-slate-500">Punong Barangay / Lupon Chairman</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RESPONDENT PHOTO CAPTURE / UPLOAD MODAL (Non-RBI Respondent Records) */}
      <PhotoCaptureModal
        isOpen={photoModalState.open}
        onClose={() => setPhotoModalState((prev) => ({ ...prev, open: false }))}
        onSave={(dataUrl) => setRespondentPhotoUrl(dataUrl)}
        onRemove={() => setRespondentPhotoUrl('')}
        currentPhoto={respondentPhotoUrl || undefined}
        initialTab={photoModalState.initialTab}
        showPresets={false}
        saveButtonLabel="Save Photo"
        title="Respondent Record Photo"
        subtitle="Take a live picture or upload a photo of the non-RBI respondent for official KP records"
      />

      {/* ENLARGED RESPONDENT PHOTO PREVIEW MODAL */}
      {previewRespondentPhoto && (
        <div
          onClick={() => setPreviewRespondentPhoto(null)}
          className="fixed inset-0 z-[95] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-sm w-full overflow-hidden animate-in fade-in zoom-in-95"
          >
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-800 truncate">
                  {previewRespondentPhoto.name}
                </div>
                <div className="text-[10px] text-slate-500">Respondent Photo on Record</div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRespondentPhoto(null)}
                aria-label="Close photo preview"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-900/5 flex items-center justify-center">
              <img
                src={previewRespondentPhoto.url}
                alt={previewRespondentPhoto.name}
                className="w-full max-h-80 object-contain rounded-xl border border-slate-200 bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
