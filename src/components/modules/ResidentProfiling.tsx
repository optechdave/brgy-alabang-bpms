import React, { useState } from 'react';
import {
  Users,
  Search,
  Plus,
  Eye,
  Edit2,
  FileText,
  Printer,
  X,
  CheckCircle2,
  ShieldAlert,
  Gift,
  Building,
  Scale,
  Camera,
  Pencil,
  Trash2,
} from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import { Resident, Gender, CivilStatus, ResidencyStatus } from '../../types/bpms.ts';
import { PhotoCaptureModal } from '../common/PhotoCaptureModal.tsx';
import { resolveOfficialSignatories } from '../../lib/printHelpers.ts';

export const ResidentProfiling: React.FC = () => {
  const {
    residents,
    households,
    serviceRequests,
    businesses,
    blotter,
    luponCases,
    reliefDistributions,
    getResidentOpenCases,
    addResident,
    updateResident,
    deleteResident,
    currentTenant,
    currentUser,
    allUsers,
    setActiveModule,
    openPrintPreview,
    canAddRecords,
    canDeleteRecords,
    canPrintRecords,
  } = useBPMS();

  const [search, setSearch] = useState('');
  const [selectedPurok, setSelectedPurok] = useState('All');
  const [selectedTag, setSelectedTag] = useState<'all' | 'senior' | 'pwd' | '4ps' | 'jobseeker' | 'blotter_lupon'>('all');

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [viewingResidentId, setViewingResidentId] = useState<string | null>(null);
  const [editingResident, setEditingResident] = useState<Resident | null>(null);
  const [activeResidentTab, setActiveResidentTab] = useState<'profile' | 'services' | 'businesses' | 'justice' | 'ayuda'>('profile');
  const [confirmDeleteResident, setConfirmDeleteResident] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const viewingResident = viewingResidentId
    ? residents.find((r) => r.id === viewingResidentId) || null
    : null;

  // Profile Photo Modal State
  const [photoModalConfig, setPhotoModalConfig] = useState<{
    isOpen: boolean;
    target: 'viewing' | 'editing' | 'adding';
    currentPhoto?: string;
    title: string;
  }>({
    isOpen: false,
    target: 'viewing',
    currentPhoto: undefined,
    title: 'Resident Profile Picture',
  });

  // Edit form state (complete field parity with Resident model & Register modal)
  const [editFormData, setEditFormData] = useState({
    firstName: '',
    middleName: '',
    lastName: '',
    suffix: '',
    birthDate: '',
    gender: 'Male' as Gender,
    civilStatus: 'Single' as CivilStatus,
    citizenship: 'Filipino',
    occupation: '',
    monthlyIncome: 0,
    contactNumber: '',
    email: '',
    purok: '',
    streetAddress: '',
    photoUrl: '',
    householdId: '',
    isHouseholdHead: false,
    relationshipToHead: 'Member',
    residencyStatus: 'Permanent' as ResidencyStatus,
    residencyDate: new Date().toISOString().split('T')[0],
    isRegisteredVoter: true,
    voterPrecinct: '',
    isSeniorCitizen: false,
    isPWD: false,
    is4PsBeneficiary: false,
    isSoloParent: false,
    isFirstTimeJobseeker: false,
    emergencyContactName: '',
    emergencyContactPhone: '',
  });

  const startEditResident = (r: Resident) => {
    setEditingResident(r);
    setEditFormData({
      firstName: r.firstName || '',
      middleName: r.middleName || '',
      lastName: r.lastName || '',
      suffix: r.suffix || '',
      birthDate: r.birthDate || '',
      gender: r.gender || 'Male',
      civilStatus: r.civilStatus || 'Single',
      citizenship: r.citizenship || 'Filipino',
      occupation: r.occupation || '',
      monthlyIncome: Number(r.monthlyIncome || 0),
      contactNumber: r.contactNumber || '',
      email: r.email || '',
      purok: r.purok || currentTenant.puroks[0] || '',
      streetAddress: r.streetAddress || '',
      photoUrl: r.photoUrl || '',
      householdId: r.householdId || '',
      isHouseholdHead: Boolean(r.isHouseholdHead || r.relationshipToHead === 'Head'),
      relationshipToHead: r.relationshipToHead || (r.isHouseholdHead ? 'Head' : 'Member'),
      residencyStatus: r.residencyStatus || 'Permanent',
      residencyDate: r.residencyDate || r.dateRegistered || new Date().toISOString().split('T')[0],
      isRegisteredVoter: Boolean(r.isRegisteredVoter),
      voterPrecinct: r.voterPrecinct || '',
      isSeniorCitizen: Boolean(r.isSeniorCitizen),
      isPWD: Boolean(r.isPWD),
      is4PsBeneficiary: Boolean(r.is4PsBeneficiary),
      isSoloParent: Boolean(r.isSoloParent),
      isFirstTimeJobseeker: Boolean(r.isFirstTimeJobseeker),
      emergencyContactName: r.emergencyContactName || '',
      emergencyContactPhone: r.emergencyContactPhone || '',
    });
  };

  const handleUpdateResident = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingResident) return;
    const age = calculateAge(editFormData.birthDate);
    const isSenior = age >= 60 || editFormData.isSeniorCitizen;
    const isHead = Boolean(editFormData.isHouseholdHead || editFormData.relationshipToHead === 'Head');

    updateResident(editingResident.id, {
      ...editFormData,
      firstName: editFormData.firstName.trim(),
      middleName: editFormData.middleName.trim(),
      lastName: editFormData.lastName.trim(),
      suffix: editFormData.suffix.trim(),
      citizenship: editFormData.citizenship.trim() || 'Filipino',
      streetAddress: editFormData.streetAddress.trim(),
      occupation: editFormData.occupation.trim(),
      monthlyIncome: Number(editFormData.monthlyIncome) || 0,
      contactNumber: editFormData.contactNumber.trim(),
      email: editFormData.email.trim(),
      purok: editFormData.purok.trim() || currentTenant.puroks[0] || '',
      isHouseholdHead: isHead,
      relationshipToHead: editFormData.relationshipToHead || (isHead ? 'Head' : 'Member'),
      voterPrecinct: editFormData.isRegisteredVoter ? editFormData.voterPrecinct.trim() : '',
      emergencyContactName: editFormData.emergencyContactName.trim(),
      emergencyContactPhone: editFormData.emergencyContactPhone.trim(),
      isSeniorCitizen: isSenior,
    });

    setStatusBanner(`Updated resident record for ${editFormData.firstName.trim()} ${editFormData.lastName.trim()}.`);
    setEditingResident(null);
  };

  const handleSavePhoto = (newPhotoUrl: string) => {
    if (photoModalConfig.target === 'viewing' && viewingResident) {
      updateResident(viewingResident.id, { photoUrl: newPhotoUrl });
      setStatusBanner(`Profile picture saved for ${viewingResident.firstName} ${viewingResident.lastName}.`);
    } else if (photoModalConfig.target === 'editing') {
      setEditFormData((prev) => ({ ...prev, photoUrl: newPhotoUrl }));
      if (editingResident) {
        updateResident(editingResident.id, { photoUrl: newPhotoUrl });
      }
    } else if (photoModalConfig.target === 'adding') {
      setFormData((prev) => ({ ...prev, photoUrl: newPhotoUrl }));
    }
  };

  const handleRemovePhoto = () => {
    if (photoModalConfig.target === 'viewing' && viewingResident) {
      updateResident(viewingResident.id, { photoUrl: '' });
      setStatusBanner(`Profile picture removed for ${viewingResident.firstName} ${viewingResident.lastName}.`);
    } else if (photoModalConfig.target === 'editing') {
      setEditFormData((prev) => ({ ...prev, photoUrl: '' }));
      if (editingResident) {
        updateResident(editingResident.id, { photoUrl: '' });
      }
    } else if (photoModalConfig.target === 'adding') {
      setFormData((prev) => ({ ...prev, photoUrl: '' }));
    }
  };

  const createInitialFormData = () => ({
    firstName: '',
    middleName: '',
    lastName: '',
    suffix: '',
    birthDate: '1995-01-01',
    gender: 'Male' as Gender,
    civilStatus: 'Single' as CivilStatus,
    citizenship: 'Filipino',
    occupation: '',
    monthlyIncome: 0,
    contactNumber: '',
    email: '',
    purok: currentTenant.puroks[0] || 'Purok 1',
    streetAddress: '',
    photoUrl: '',
    householdId: '',
    isHouseholdHead: false,
    relationshipToHead: 'Member',
    residencyStatus: 'Permanent' as ResidencyStatus,
    residencyDate: new Date().toISOString().split('T')[0],
    isRegisteredVoter: true,
    voterPrecinct: '',
    isSeniorCitizen: false,
    isPWD: false,
    is4PsBeneficiary: false,
    isSoloParent: false,
    isFirstTimeJobseeker: false,
    emergencyContactName: '',
    emergencyContactPhone: '',
    verifiedBy: currentUser.name,
  });

  // Form State
  const [formData, setFormData] = useState(createInitialFormData);

  const openAddResidentModal = () => {
    setFormData(createInitialFormData());
    setShowAddModal(true);
  };

  // Calculate age automatically from birthDate (NaN-safe)
  const calculateAge = (dob: string) => {
    if (!dob) return 0;
    const parsed = new Date(dob);
    if (Number.isNaN(parsed.getTime())) return 0;
    const today = new Date();
    let age = today.getFullYear() - parsed.getFullYear();
    const monthDiff = today.getMonth() - parsed.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < parsed.getDate())) {
      age -= 1;
    }
    return Math.max(0, age);
  };

  const normalizeName = (val?: string) =>
    String(val || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const getResidentCaseSummary = (r: Resident) => {
    const first = normalizeName(r.firstName);
    const last = normalizeName(r.lastName);
    const candidateNames = new Set<string>(
      [
        normalizeName(`${r.firstName} ${r.lastName}`),
        normalizeName(`${r.firstName} ${r.middleName || ''} ${r.lastName}`),
        normalizeName(`${r.lastName} ${r.firstName}`),
      ].filter(Boolean)
    );

    const matchesParty = (partyResidentId?: string, partyName?: string) => {
      if (partyResidentId && partyResidentId === r.id) return true;
      if (!partyName) return false;
      const norm = normalizeName(partyName);
      if (!norm) return false;
      if (candidateNames.has(norm)) return true;
      if (first && last) {
        const tokens = norm.split(' ');
        if (tokens.includes(first) && tokens.includes(last)) return true;
      }
      return false;
    };

    const matchedBlotters = blotter.filter(
      (b) =>
        matchesParty(b.complainantResidentId, b.complainantName) ||
        matchesParty(b.respondentResidentId, b.respondentName)
    );
    const matchedLupon = luponCases.filter(
      (k) =>
        matchesParty(k.complainantResidentId, k.complainantName) ||
        matchesParty(k.respondentResidentId, k.respondentName)
    );
    const openSummary = getResidentOpenCases(r.id, `${r.firstName} ${r.lastName}`);
    return {
      matchedBlotters,
      matchedLupon,
      totalCount: matchedBlotters.length + matchedLupon.length,
      openCount: openSummary.openBlotters.length + openSummary.openLuponCases.length,
      hasOpenCase: openSummary.hasOpenCase,
      matchesParty,
    };
  };

  const residentsWithCaseCount = residents.filter(
    (r) => getResidentCaseSummary(r).totalCount > 0
  ).length;

  const filteredResidents = residents.filter((r) => {
    const q = search.toLowerCase();
    const matchesQuery =
      (r.firstName || '').toLowerCase().includes(q) ||
      (r.lastName || '').toLowerCase().includes(q) ||
      (r.recordNumber || '').toLowerCase().includes(q) ||
      (r.streetAddress || '').toLowerCase().includes(q);

    const matchesPurok = selectedPurok === 'All' || r.purok === selectedPurok;

    const matchesTag =
      selectedTag === 'all' ||
      (selectedTag === 'senior' && r.isSeniorCitizen) ||
      (selectedTag === 'pwd' && r.isPWD) ||
      (selectedTag === '4ps' && r.is4PsBeneficiary) ||
      (selectedTag === 'jobseeker' && r.isFirstTimeJobseeker) ||
      (selectedTag === 'blotter_lupon' && getResidentCaseSummary(r).totalCount > 0);

    return matchesQuery && matchesPurok && matchesTag;
  });

  const handleSaveResident = (e: React.FormEvent) => {
    e.preventDefault();
    const first = formData.firstName.trim();
    const last = formData.lastName.trim();
    if (!first || !last) return;

    const age = calculateAge(formData.birthDate);
    const isSenior = age >= 60 || formData.isSeniorCitizen;
    const isHead = Boolean(formData.isHouseholdHead || formData.relationshipToHead === 'Head');

    const created = addResident({
      ...formData,
      firstName: first,
      middleName: formData.middleName.trim(),
      lastName: last,
      suffix: formData.suffix.trim(),
      citizenship: formData.citizenship.trim() || 'Filipino',
      streetAddress: formData.streetAddress.trim(),
      occupation: formData.occupation.trim(),
      monthlyIncome: Number(formData.monthlyIncome) || 0,
      contactNumber: formData.contactNumber.trim(),
      email: formData.email.trim(),
      purok: formData.purok.trim() || currentTenant.puroks[0] || '',
      isHouseholdHead: isHead,
      relationshipToHead: formData.relationshipToHead || (isHead ? 'Head' : 'Member'),
      residencyStatus: formData.residencyStatus || 'Permanent',
      residencyDate: formData.residencyDate || new Date().toISOString().split('T')[0],
      voterPrecinct: formData.isRegisteredVoter ? formData.voterPrecinct.trim() : '',
      emergencyContactName: formData.emergencyContactName.trim(),
      emergencyContactPhone: formData.emergencyContactPhone.trim(),
      isSeniorCitizen: isSenior,
      verifiedBy: currentUser.name,
    });

    // Clear filters if they would hide the newly added resident
    if (search.trim()) setSearch('');
    if (selectedPurok !== 'All' && selectedPurok !== created.purok) setSelectedPurok('All');
    if (selectedTag !== 'all') setSelectedTag('all');

    setStatusBanner(`Registered ${created.firstName} ${created.lastName} (${created.recordNumber}) to the RBI registry.`);
    setFormData(createInitialFormData());
    setShowAddModal(false);
  };

  const handlePrintRbiExtract = () => {
    const signatories = resolveOfficialSignatories(currentTenant, allUsers, currentUser);
    const fy = currentTenant.budgetYear || new Date().getFullYear();

    openPrintPreview({
      title: 'Registry of Barangay Inhabitants (RBI) Official Masterlist Extract',
      subtitle: `Official Masterlist of Bonafide Residents · Filter: ${selectedPurok === 'All' ? 'All Territorial Puroks' : selectedPurok} · Category: ${selectedTag === 'blotter_lupon' ? 'WITH BLOTTER/LUPON CASE' : selectedTag.toUpperCase()}`,
      reportCode: `DILG-RBI-EXTRACT-${fy}`,
      period: `Calendar Year ${fy}`,
      orientation: 'landscape',
      preparedBy: {
        name: signatories.barangaySecretary.name,
        designation: 'Barangay Secretary / RBI Custodian',
      },
      certifiedBy: signatories.barangayTreasurer,
      approvedBy: signatories.punongBarangay,
      content: (
        <div className="space-y-4">
          <div className="grid grid-cols-4 gap-2 text-center text-xs">
            <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
              <span className="text-[10px] text-slate-500 uppercase font-bold block">Inhabitants Listed</span>
              <span className="text-base font-black text-[#233B63]">{filteredResidents.length}</span>
            </div>
            <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
              <span className="text-[10px] text-slate-500 uppercase font-bold block">Senior Citizens</span>
              <span className="text-base font-black text-purple-900">{filteredResidents.filter((r) => r.isSeniorCitizen).length}</span>
            </div>
            <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
              <span className="text-[10px] text-slate-500 uppercase font-bold block">PWDs</span>
              <span className="text-base font-black text-teal-900">{filteredResidents.filter((r) => r.isPWD).length}</span>
            </div>
            <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
              <span className="text-[10px] text-slate-500 uppercase font-bold block">4Ps / Indigents</span>
              <span className="text-base font-black text-amber-900">{filteredResidents.filter((r) => r.is4PsBeneficiary).length}</span>
            </div>
          </div>

          <div className="border border-slate-300 rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-100 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
                <tr>
                  <th className="p-2 border-r border-slate-200">RBI Record #</th>
                  <th className="p-2 border-r border-slate-200">Full Name (Last, First, Middle)</th>
                  <th className="p-2 border-r border-slate-200">Purok / Address</th>
                  <th className="p-2 border-r border-slate-200">Gender / Age</th>
                  <th className="p-2 border-r border-slate-200">Civil Status</th>
                  <th className="p-2 border-r border-slate-200">Voter Status</th>
                  <th className="p-2 text-right">Classifications</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredResidents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-slate-500 italic">
                      No resident records matching the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredResidents.map((r) => {
                    const addressLine =
                      r.streetAddress &&
                      r.streetAddress.trim() &&
                      r.streetAddress.trim().toLowerCase() !== (r.purok || '').trim().toLowerCase()
                        ? r.streetAddress.trim()
                        : '';
                    const ageLabel = r.birthDate && !Number.isNaN(new Date(r.birthDate).getTime())
                      ? `${calculateAge(r.birthDate)} yrs`
                      : '—';

                    return (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="p-2 border-r border-slate-200 font-mono font-bold text-slate-800">{r.recordNumber}</td>
                        <td className="p-2 border-r border-slate-200 font-bold text-slate-900">
                          {r.lastName}, {r.firstName} {r.middleName || ''}
                        </td>
                        <td className="p-2 border-r border-slate-200 text-slate-700">
                          <div className="font-medium text-slate-800">{r.purok || '—'}</div>
                          {addressLine && <div className="text-[10px] text-slate-500">{addressLine}</div>}
                        </td>
                        <td className="p-2 border-r border-slate-200 text-slate-700">{r.gender} · {ageLabel}</td>
                        <td className="p-2 border-r border-slate-200 text-slate-700">{r.civilStatus}</td>
                        <td className="p-2 border-r border-slate-200 text-slate-700">{r.isRegisteredVoter ? 'Registered Voter' : 'Non-Voter'}</td>
                        <td className="p-2 text-right text-[11px] font-medium text-slate-600">
                          {(() => {
                            const cs = getResidentCaseSummary(r);
                            return [
                              r.isSeniorCitizen && 'Senior',
                              r.isPWD && 'PWD',
                              r.is4PsBeneficiary && '4Ps',
                              r.isFirstTimeJobseeker && 'Jobseeker',
                              cs.hasOpenCase
                                ? 'Open Blotter/Lupon Case'
                                : cs.totalCount > 0
                                  ? 'Blotter/Lupon Record'
                                  : false,
                            ].filter(Boolean).join(', ') || 'Regular';
                          })()}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <p className="text-[10px] text-slate-500 italic">
            Certified authentic Registry of Barangay Inhabitants (RBI) extract generated under Republic Act No. 7160 and DILG Memorandum Circular No. 2008-144.
          </p>
        </div>
      ),
    });
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 lg:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-xs font-semibold text-blue-700">{currentTenant.name}</span>
            <span className="text-slate-300 hidden sm:inline">·</span>
            <span className="text-xs text-slate-500 hidden sm:inline">Registry of Barangay Inhabitants (RBI)</span>
          </div>
          <h2 className="text-base sm:text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5 leading-snug">
            Resident Profiling &amp; Authoritative Identity
          </h2>
        </div>

        {(canPrintRecords || canAddRecords) && (
          <div className="flex flex-wrap items-center gap-2">
            {canPrintRecords && (
              <button
                onClick={handlePrintRbiExtract}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors no-print cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print RBI Extract
              </button>
            )}
            {canAddRecords && (
              <button
                onClick={openAddResidentModal}
                className="px-3.5 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Register New Resident
              </button>
            )}
          </div>
        )}
      </div>

      {statusBanner && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{statusBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="p-1 text-emerald-700 hover:bg-emerald-100 rounded-lg cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white p-3.5 md:p-4 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row items-center gap-2.5 md:gap-3">
          <div className="relative flex-1 w-full">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, RBI record number, address..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500 transition-all"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          </div>

          {/* Mobile-only: Purok + Category dropdowns side-by-side (zero horizontal scroll) */}
          <div className="grid grid-cols-2 gap-2 w-full md:hidden">
            <select
              aria-label="Filter by Purok"
              value={selectedPurok}
              onChange={(e) => setSelectedPurok(e.target.value)}
              className="w-full min-w-0 px-2.5 py-2 text-xs bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500 text-slate-700 truncate"
            >
              <option value="All">All Puroks ({currentTenant.puroks.length})</option>
              {currentTenant.puroks.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>

            <select
              aria-label="Filter by Category"
              value={selectedTag}
              onChange={(e) => setSelectedTag(e.target.value as 'all' | 'senior' | 'pwd' | '4ps' | 'jobseeker' | 'blotter_lupon')}
              className="w-full min-w-0 px-2.5 py-2 text-xs bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500 text-slate-700 truncate"
            >
              <option value="all">All Categories ({residents.length})</option>
              <option value="senior">Senior Citizens ({residents.filter((r) => r.isSeniorCitizen).length})</option>
              <option value="pwd">PWD ({residents.filter((r) => r.isPWD).length})</option>
              <option value="4ps">4Ps / Indigent ({residents.filter((r) => r.is4PsBeneficiary).length})</option>
              <option value="jobseeker">Jobseeker ({residents.filter((r) => r.isFirstTimeJobseeker).length})</option>
              <option value="blotter_lupon">With Blotter/Lupon Case ({residentsWithCaseCount})</option>
            </select>
          </div>

          {/* Desktop Purok dropdown (unchanged) */}
          <div className="hidden md:flex items-center gap-2 w-auto">
            <select
              value={selectedPurok}
              onChange={(e) => setSelectedPurok(e.target.value)}
              className="px-3 py-2 text-xs bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500 text-slate-700"
            >
              <option value="All">All Puroks ({currentTenant.puroks.length})</option>
              {currentTenant.puroks.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Desktop Tag Filters (hidden on mobile where Category dropdown sits beside Purok) */}
        <div className="hidden md:flex items-center gap-1.5 overflow-x-auto pt-1 text-xs">
          <span className="text-[11px] font-semibold text-slate-400 mr-1 shrink-0">Filter by Category:</span>
          <button
            onClick={() => setSelectedTag('all')}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              selectedTag === 'all' ? 'bg-[#233B63] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All ({residents.length})
          </button>
          <button
            onClick={() => setSelectedTag('senior')}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              selectedTag === 'senior' ? 'bg-purple-700 text-white' : 'bg-purple-50 text-purple-700 hover:bg-purple-100'
            }`}
          >
            Senior Citizens ({residents.filter((r) => r.isSeniorCitizen).length})
          </button>
          <button
            onClick={() => setSelectedTag('pwd')}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              selectedTag === 'pwd' ? 'bg-blue-700 text-white' : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
            }`}
          >
            PWD ({residents.filter((r) => r.isPWD).length})
          </button>
          <button
            onClick={() => setSelectedTag('4ps')}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              selectedTag === '4ps' ? 'bg-amber-700 text-white' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
            }`}
          >
            4Ps / Indigent ({residents.filter((r) => r.is4PsBeneficiary).length})
          </button>
          <button
            onClick={() => setSelectedTag('jobseeker')}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              selectedTag === 'jobseeker' ? 'bg-teal-700 text-white' : 'bg-teal-50 text-teal-700 hover:bg-teal-100'
            }`}
          >
            First-Time Jobseeker RA 11261 ({residents.filter((r) => r.isFirstTimeJobseeker).length})
          </button>
          <button
            onClick={() => setSelectedTag('blotter_lupon')}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              selectedTag === 'blotter_lupon' ? 'bg-rose-700 text-white' : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
            }`}
          >
            With Blotter/Lupon Case ({residentsWithCaseCount})
          </button>
        </div>
      </div>

      {/* Residents List (Mobile-only: Record # & Full Legal Name, clickable, zero horizontal scroll) */}
      <div className="md:hidden bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] font-bold border-b border-slate-200 px-3.5 py-2.5 flex items-center gap-3">
          <span className="w-[108px] shrink-0">Record #</span>
          <span className="flex-1 min-w-0">Full Legal Name</span>
        </div>
        <div className="divide-y divide-slate-100">
          {filteredResidents.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No resident records found matching filters.
            </div>
          ) : (
            filteredResidents.map((res) => (
              <button
                key={res.id}
                type="button"
                onClick={() => {
                  setActiveResidentTab('profile');
                  setConfirmDeleteResident(false);
                  setViewingResidentId(res.id);
                }}
                className="w-full text-left px-3.5 py-3 flex items-center gap-3 hover:bg-blue-50/50 active:bg-blue-50 transition-colors cursor-pointer"
              >
                <span className="w-[108px] shrink-0 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                  {res.recordNumber}
                </span>
                <span className="flex-1 min-w-0 text-xs font-bold text-[#233B63] break-words leading-snug">
                  {res.lastName}, {res.firstName} {res.middleName || ''} {res.suffix || ''}
                </span>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Desktop Residents Table (unchanged on md+) */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="p-3.5">Record #</th>
                <th className="p-3.5">Full Legal Name</th>
                <th className="p-3.5">Age / Sex</th>
                <th className="p-3.5">Purok &amp; Address</th>
                <th className="p-3.5">Occupation</th>
                <th className="p-3.5">Vulnerabilities / Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredResidents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    No resident records found matching filters.
                  </td>
                </tr>
              ) : (
                filteredResidents.map((res) => {
                  const age = calculateAge(res.birthDate);
                  return (
                    <tr key={res.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3.5 font-mono font-medium text-slate-700">
                        {res.recordNumber}
                      </td>
                      <td className="p-3.5">
                        <div className="flex items-center gap-2.5">
                          {res.photoUrl ? (
                            <img
                              src={res.photoUrl}
                              alt=""
                              className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0 shadow-2xs bg-white"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-[#E5EFFB] border border-[#C7DCF8] flex items-center justify-center text-[#233B63] font-bold text-xs shrink-0">
                              {res.firstName[0]}
                              {res.lastName[0]}
                            </div>
                          )}
                          <div>
                            <div className="font-bold text-[#233B63]">
                              {res.lastName}, {res.firstName} {res.middleName || ''} {res.suffix || ''}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              Residency: {res.residencyStatus} ({res.residencyDate})
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="p-3.5">
                        <span className="font-semibold text-slate-700 tabular-nums">{age} yrs</span> · {res.gender}
                        <div className="text-[11px] text-slate-400">{res.civilStatus}</div>
                      </td>
                      <td className="p-3.5">
                        <div className="font-medium text-slate-800">{res.purok}</div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[180px]">
                          {res.streetAddress}
                        </div>
                      </td>
                      <td className="p-3.5">
                        <div className="text-slate-800">{res.occupation}</div>
                        {res.isHouseholdHead && (
                          <span className="inline-block px-1.5 py-0.5 rounded text-[10px] bg-blue-100 text-blue-800 font-semibold mt-0.5">
                            Household Head
                          </span>
                        )}
                      </td>
                      <td className="p-3.5">
                        {(() => {
                          const caseSummary = getResidentCaseSummary(res);
                          return (
                            <div className="flex flex-wrap gap-1">
                              {res.isSeniorCitizen && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-purple-100 text-purple-800 font-medium">
                                  Senior
                                </span>
                              )}
                              {res.isPWD && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-blue-100 text-blue-800 font-medium">
                                  PWD
                                </span>
                              )}
                              {res.is4PsBeneficiary && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-100 text-amber-800 font-medium">
                                  4Ps
                                </span>
                              )}
                              {res.isFirstTimeJobseeker && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-teal-100 text-teal-800 font-medium">
                                  RA 11261
                                </span>
                              )}
                              {res.isSoloParent && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-rose-100 text-rose-800 font-medium">
                                  Solo Parent
                                </span>
                              )}
                              {caseSummary.hasOpenCase ? (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-rose-100 text-rose-800 font-semibold border border-rose-200">
                                  Open Case ({caseSummary.openCount})
                                </span>
                              ) : caseSummary.totalCount > 0 ? (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-100 text-slate-700 font-medium border border-slate-200">
                                  Blotter/Lupon ({caseSummary.totalCount})
                                </span>
                              ) : null}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="p-3.5 text-right space-x-1.5">
                        <button
                          onClick={() => startEditResident(res)}
                          className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                        >
                          <Edit2 className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button
                          onClick={() => {
                            setActiveResidentTab('profile');
                            setConfirmDeleteResident(false);
                            setViewingResidentId(res.id);
                          }}
                          className="px-2.5 py-1.5 bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> View Profile
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* REGISTER NEW RESIDENT MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-[#F4F7FB]">
              <div>
                <h3 className="text-sm font-bold text-[#233B63]">Register New Resident (RBI Encoding)</h3>
                <p className="text-[11px] text-slate-500">Registry of Barangay Inhabitants under DILG Guidelines</p>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveResident} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {/* Resident Profile Picture Section */}
              <div className="p-3 bg-blue-50/60 border border-blue-200/70 rounded-xl flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {formData.photoUrl ? (
                    <img
                      src={formData.photoUrl}
                      alt="Profile preview"
                      className="w-12 h-12 rounded-full object-cover border-2 border-blue-500 shadow-2xs bg-white"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-blue-100 border border-blue-200 flex items-center justify-center text-blue-700 font-bold text-xs">
                      <Camera className="w-5 h-5 text-blue-600" />
                    </div>
                  )}
                  <div>
                    <span className="font-bold text-slate-800 block text-xs">Resident Profile Picture</span>
                    <span className="text-[11px] text-slate-500">
                      {formData.photoUrl ? 'Profile photo attached' : 'Upload image or take live photo with camera'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setPhotoModalConfig({
                        isOpen: true,
                        target: 'adding',
                        currentPhoto: formData.photoUrl,
                        title: 'Add Resident Profile Photo',
                      })
                    }
                    className="px-3 py-1.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    {formData.photoUrl ? 'Change Photo' : 'Upload or Take Photo'}
                  </button>
                  {formData.photoUrl && (
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, photoUrl: '' }))}
                      className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">First Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.firstName}
                    onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    placeholder="e.g. Juan"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Middle Name</label>
                  <input
                    type="text"
                    value={formData.middleName}
                    onChange={(e) => setFormData({ ...formData, middleName: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    placeholder="e.g. Reyes"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Last Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.lastName}
                    onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    placeholder="e.g. Dela Cruz"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Suffix</label>
                  <input
                    type="text"
                    value={formData.suffix}
                    onChange={(e) => setFormData({ ...formData, suffix: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    placeholder="e.g. Jr., Sr., III"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Date of Birth *</label>
                  <input
                    type="date"
                    required
                    value={formData.birthDate}
                    onChange={(e) => {
                      const nextDob = e.target.value;
                      setFormData({
                        ...formData,
                        birthDate: nextDob,
                        isSeniorCitizen: calculateAge(nextDob) >= 60 ? true : formData.isSeniorCitizen,
                      });
                    }}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Sex</label>
                  <select
                    value={formData.gender}
                    onChange={(e) => setFormData({ ...formData, gender: e.target.value as Gender })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Civil Status</label>
                  <select
                    value={formData.civilStatus}
                    onChange={(e) => setFormData({ ...formData, civilStatus: e.target.value as CivilStatus })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="Single">Single</option>
                    <option value="Married">Married</option>
                    <option value="Widowed">Widowed</option>
                    <option value="Separated">Separated</option>
                    <option value="Divorced">Divorced</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Citizenship</label>
                  <input
                    type="text"
                    value={formData.citizenship}
                    onChange={(e) => setFormData({ ...formData, citizenship: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    placeholder="Filipino"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Purok / Zone *</label>
                  {currentTenant.puroks.length > 0 ? (
                    <select
                      required
                      value={formData.purok}
                      onChange={(e) => setFormData({ ...formData, purok: e.target.value })}
                      className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    >
                      {formData.purok && !currentTenant.puroks.includes(formData.purok) && (
                        <option value={formData.purok}>{formData.purok}</option>
                      )}
                      {currentTenant.puroks.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      required
                      value={formData.purok}
                      onChange={(e) => setFormData({ ...formData, purok: e.target.value })}
                      className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                      placeholder="e.g. Purok 1"
                    />
                  )}
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Street Address / House No.</label>
                  <input
                    type="text"
                    value={formData.streetAddress}
                    onChange={(e) => setFormData({ ...formData, streetAddress: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    placeholder="e.g. Block 4 Lot 12, Sampaguita St."
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Residency Status</label>
                  <select
                    value={formData.residencyStatus}
                    onChange={(e) => setFormData({ ...formData, residencyStatus: e.target.value as ResidencyStatus })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="Permanent">Permanent</option>
                    <option value="Temporary">Temporary</option>
                    <option value="Transferred">Transferred</option>
                    <option value="Deceased">Deceased</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Residency Since (Date)</label>
                  <input
                    type="date"
                    value={formData.residencyDate}
                    onChange={(e) => setFormData({ ...formData, residencyDate: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Occupation</label>
                  <input
                    type="text"
                    value={formData.occupation}
                    onChange={(e) => setFormData({ ...formData, occupation: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    placeholder="e.g. Electrician / Teacher / Unemployed"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Est. Monthly Income (PHP)</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.monthlyIncome || ''}
                    onChange={(e) => setFormData({ ...formData, monthlyIncome: Number(e.target.value) || 0 })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    placeholder="0"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Contact Number</label>
                  <input
                    type="text"
                    value={formData.contactNumber}
                    onChange={(e) => setFormData({ ...formData, contactNumber: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    placeholder="0917-000-0000"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Email Address</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    placeholder="resident@email.com"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Voter Precinct #</label>
                  <input
                    type="text"
                    value={formData.voterPrecinct}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        voterPrecinct: e.target.value,
                        isRegisteredVoter: e.target.value.trim() ? true : formData.isRegisteredVoter,
                      })
                    }
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    placeholder="e.g. 0123A"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Emergency Contact Name</label>
                  <input
                    type="text"
                    value={formData.emergencyContactName}
                    onChange={(e) => setFormData({ ...formData, emergencyContactName: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    placeholder="e.g. Maria Dela Cruz"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Emergency Contact Phone</label>
                  <input
                    type="text"
                    value={formData.emergencyContactPhone}
                    onChange={(e) => setFormData({ ...formData, emergencyContactPhone: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    placeholder="0917-000-0000"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Assign to Household Unit (Optional)</label>
                  <select
                    value={formData.householdId}
                    onChange={(e) => setFormData({ ...formData, householdId: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="">— Unassigned / Assign Later —</option>
                    {households.map((hh) => (
                      <option key={hh.id} value={hh.id}>
                        {hh.householdNumber} · {hh.headName} ({hh.purok})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Relationship to Household Head</label>
                  <select
                    value={formData.relationshipToHead}
                    onChange={(e) => {
                      const nextRel = e.target.value;
                      setFormData({
                        ...formData,
                        relationshipToHead: nextRel,
                        isHouseholdHead: nextRel === 'Head' ? true : formData.isHouseholdHead && nextRel === 'Head',
                      });
                    }}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="Head">Head</option>
                    <option value="Spouse">Spouse</option>
                    <option value="Son">Son</option>
                    <option value="Daughter">Daughter</option>
                    <option value="Parent">Parent</option>
                    <option value="Sibling">Sibling</option>
                    <option value="Relative">Relative</option>
                    <option value="Boarder / Tenant">Boarder / Tenant</option>
                    <option value="Member">Member</option>
                  </select>
                </div>
              </div>

              {/* Special classifications */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <span className="font-bold text-slate-700 block">Assistance Classifications &amp; Rights</span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={formData.isPWD}
                      onChange={(e) => setFormData({ ...formData, isPWD: e.target.checked })}
                    />
                    <span>Person with Disability (PWD)</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={formData.is4PsBeneficiary}
                      onChange={(e) => setFormData({ ...formData, is4PsBeneficiary: e.target.checked })}
                    />
                    <span>4Ps / Indigent</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={formData.isSoloParent}
                      onChange={(e) => setFormData({ ...formData, isSoloParent: e.target.checked })}
                    />
                    <span>Solo Parent</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={formData.isFirstTimeJobseeker}
                      onChange={(e) => setFormData({ ...formData, isFirstTimeJobseeker: e.target.checked })}
                    />
                    <span>First-Time Jobseeker (RA 11261)</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={formData.isRegisteredVoter}
                      onChange={(e) => setFormData({ ...formData, isRegisteredVoter: e.target.checked })}
                    />
                    <span>Registered Voter</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={formData.isSeniorCitizen}
                      onChange={(e) => setFormData({ ...formData, isSeniorCitizen: e.target.checked })}
                    />
                    <span>Senior Citizen (60+)</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={formData.isHouseholdHead}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          isHouseholdHead: e.target.checked,
                          relationshipToHead: e.target.checked
                            ? 'Head'
                            : formData.relationshipToHead === 'Head'
                              ? 'Member'
                              : formData.relationshipToHead,
                        })
                      }
                    />
                    <span>Household Head</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white font-semibold rounded-lg shadow-xs"
                >
                  Save Resident to RBI
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW RESIDENT COMPLETE DOSSIER MODAL (Connected records across all modules!) */}
      {viewingResident && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="p-4 border-b border-slate-100 bg-[#F4F7FB] flex items-center justify-between">
              <div className="flex items-center gap-3.5">
                <div
                  onClick={() =>
                    setPhotoModalConfig({
                      isOpen: true,
                      target: 'viewing',
                      currentPhoto: viewingResident.photoUrl,
                      title: `Profile Photo - ${viewingResident.firstName} ${viewingResident.lastName}`,
                    })
                  }
                  className="relative group cursor-pointer"
                  title="Click to upload or take a photo"
                >
                  {viewingResident.photoUrl ? (
                    <img
                      src={viewingResident.photoUrl}
                      alt={`${viewingResident.firstName} ${viewingResident.lastName}`}
                      className="w-14 h-14 rounded-full object-cover border-2 border-blue-500 shadow-xs bg-white"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-[#E5EFFB] border-2 border-[#C7DCF8] flex items-center justify-center text-[#233B63] font-black text-lg shadow-2xs">
                      {viewingResident.firstName[0]}
                      {viewingResident.lastName[0]}
                    </div>
                  )}
                  {/* Camera overlay badge */}
                  <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#233B63] group-hover:bg-blue-600 text-white flex items-center justify-center shadow-xs transition-colors border-2 border-white">
                    <Camera className="w-3.5 h-3.5" />
                  </div>
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-[#233B63]">
                      {[viewingResident.firstName, viewingResident.middleName, viewingResident.lastName, viewingResident.suffix]
                        .filter(Boolean)
                        .join(' ')}
                    </h3>
                    <span className="font-mono text-xs font-semibold px-2 py-0.5 bg-blue-100 text-blue-800 rounded">
                      {viewingResident.recordNumber}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 mt-0.5">
                    <p className="text-xs text-slate-500">
                      {viewingResident.purok} · Verified by {viewingResident.verifiedBy}
                    </p>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      onClick={() =>
                        setPhotoModalConfig({
                          isOpen: true,
                          target: 'viewing',
                          currentPhoto: viewingResident.photoUrl,
                          title: `Profile Photo - ${viewingResident.firstName} ${viewingResident.lastName}`,
                        })
                      }
                      className="text-xs text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1 hover:underline cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      {viewingResident.photoUrl ? 'Change Profile Pic' : 'Add Profile Pic'}
                    </button>
                  </div>
                </div>
              </div>

              <button
                onClick={() => setViewingResidentId(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Cross-Module Tabs (wrap cleanly on mobile with zero horizontal scroll) */}
            <div className="flex flex-wrap md:flex-nowrap items-center border-b border-slate-200 px-3 md:px-4 bg-white gap-1 md:gap-2 md:overflow-x-auto text-[11px] md:text-xs font-medium shrink-0">
              <button
                onClick={() => setActiveResidentTab('profile')}
                className={`py-2 px-2.5 md:py-3 md:px-3 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  activeResidentTab === 'profile'
                    ? 'border-blue-700 text-[#233B63] font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Profile &amp; Household
              </button>
              <button
                onClick={() => setActiveResidentTab('services')}
                className={`py-2 px-2.5 md:py-3 md:px-3 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  activeResidentTab === 'services'
                    ? 'border-blue-700 text-[#233B63] font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Clearances ({serviceRequests.filter((r) => r.residentId === viewingResident.id).length})
              </button>
              <button
                onClick={() => setActiveResidentTab('businesses')}
                className={`py-2 px-2.5 md:py-3 md:px-3 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  activeResidentTab === 'businesses'
                    ? 'border-blue-700 text-[#233B63] font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Businesses ({businesses.filter((b) => b.ownerResidentId === viewingResident.id).length})
              </button>
              <button
                onClick={() => setActiveResidentTab('justice')}
                className={`py-2 px-2.5 md:py-3 md:px-3 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  activeResidentTab === 'justice'
                    ? 'border-blue-700 text-[#233B63] font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Blotter &amp; Lupon ({getResidentCaseSummary(viewingResident).totalCount})
              </button>
              <button
                onClick={() => setActiveResidentTab('ayuda')}
                className={`py-2 px-2.5 md:py-3 md:px-3 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  activeResidentTab === 'ayuda'
                    ? 'border-blue-700 text-[#233B63] font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Ayuda History
              </button>
            </div>

            {/* Tab content */}
            <div className="flex-1 overflow-y-auto p-4 md:p-5 text-xs text-slate-700 space-y-4">
              {activeResidentTab === 'profile' && (() => {
                const linkedHousehold = households.find((h) => h.id === viewingResident.householdId);
                return (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                    <div>
                      <span className="text-[11px] text-slate-400 block">Date of Birth:</span>
                      <strong className="text-slate-800">{viewingResident.birthDate || 'N/A'}</strong>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-400 block">Age:</span>
                      <strong className="text-slate-800">{calculateAge(viewingResident.birthDate)} years old</strong>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-400 block">Sex:</span>
                      <strong className="text-slate-800">{viewingResident.gender}</strong>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-400 block">Civil Status:</span>
                      <strong className="text-slate-800">{viewingResident.civilStatus}</strong>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-400 block">Citizenship:</span>
                      <strong className="text-slate-800">{viewingResident.citizenship || 'Filipino'}</strong>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-400 block">Occupation:</span>
                      <strong className="text-slate-800">{viewingResident.occupation || 'N/A'}</strong>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-400 block">Est. Monthly Income:</span>
                      <strong className="text-slate-800">
                        {viewingResident.monthlyIncome && viewingResident.monthlyIncome > 0
                          ? `₱${Number(viewingResident.monthlyIncome).toLocaleString()}`
                          : 'N/A'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-400 block">Contact Phone:</span>
                      <strong className="text-slate-800">{viewingResident.contactNumber || 'N/A'}</strong>
                    </div>
                    <div className="col-span-2">
                      <span className="text-[11px] text-slate-400 block">Email Address:</span>
                      <strong className="text-slate-800 break-all">{viewingResident.email || 'N/A'}</strong>
                    </div>
                    <div className="col-span-2">
                      <span className="text-[11px] text-slate-400 block">Voter Status / Precinct:</span>
                      <strong className="text-slate-800">
                        {viewingResident.isRegisteredVoter
                          ? viewingResident.voterPrecinct
                            ? `Registered Voter (${viewingResident.voterPrecinct})`
                            : 'Registered Voter'
                          : 'Non-Voter'}
                      </strong>
                    </div>
                    <div className="col-span-2">
                      <span className="text-[11px] text-slate-400 block">Purok &amp; Address:</span>
                      <strong className="text-slate-800">
                        {[viewingResident.purok, viewingResident.streetAddress].filter(Boolean).join(' · ') || 'N/A'}
                      </strong>
                    </div>
                    <div className="col-span-2">
                      <span className="text-[11px] text-slate-400 block">Residency Status:</span>
                      <strong className="text-slate-800">
                        {viewingResident.residencyStatus || 'Permanent'}
                        {viewingResident.residencyDate ? ` (Since ${viewingResident.residencyDate})` : ''}
                      </strong>
                    </div>
                    <div className="col-span-2">
                      <span className="text-[11px] text-slate-400 block">Emergency Contact:</span>
                      <strong className="text-slate-800">
                        {viewingResident.emergencyContactName || viewingResident.emergencyContactPhone
                          ? [viewingResident.emergencyContactName, viewingResident.emergencyContactPhone]
                              .filter(Boolean)
                              .join(' · ')
                          : 'None recorded'}
                      </strong>
                    </div>
                    <div className="col-span-2">
                      <span className="text-[11px] text-slate-400 block">Date Registered:</span>
                      <strong className="text-slate-800">
                        {viewingResident.dateRegistered || 'N/A'}
                        {viewingResident.verifiedBy ? ` · Verified by ${viewingResident.verifiedBy}` : ''}
                      </strong>
                    </div>
                  </div>

                  {/* Classifications & Sector Flags */}
                  <div>
                    <h4 className="font-bold text-[#233B63] mb-1.5">Classifications &amp; Status</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {viewingResident.isRegisteredVoter && (
                        <span className="px-2 py-0.5 rounded text-[11px] bg-emerald-100 text-emerald-800 font-medium">
                          Registered Voter
                        </span>
                      )}
                      {viewingResident.isHouseholdHead && (
                        <span className="px-2 py-0.5 rounded text-[11px] bg-blue-100 text-blue-800 font-semibold">
                          Household Head
                        </span>
                      )}
                      {viewingResident.isSeniorCitizen && (
                        <span className="px-2 py-0.5 rounded text-[11px] bg-purple-100 text-purple-800 font-medium">
                          Senior Citizen
                        </span>
                      )}
                      {viewingResident.isPWD && (
                        <span className="px-2 py-0.5 rounded text-[11px] bg-blue-100 text-blue-800 font-medium">
                          PWD
                        </span>
                      )}
                      {viewingResident.is4PsBeneficiary && (
                        <span className="px-2 py-0.5 rounded text-[11px] bg-amber-100 text-amber-800 font-medium">
                          4Ps / Indigent
                        </span>
                      )}
                      {viewingResident.isFirstTimeJobseeker && (
                        <span className="px-2 py-0.5 rounded text-[11px] bg-teal-100 text-teal-800 font-medium">
                          First-Time Jobseeker (RA 11261)
                        </span>
                      )}
                      {viewingResident.isSoloParent && (
                        <span className="px-2 py-0.5 rounded text-[11px] bg-rose-100 text-rose-800 font-medium">
                          Solo Parent
                        </span>
                      )}
                      {!viewingResident.isRegisteredVoter &&
                        !viewingResident.isHouseholdHead &&
                        !viewingResident.isSeniorCitizen &&
                        !viewingResident.isPWD &&
                        !viewingResident.is4PsBeneficiary &&
                        !viewingResident.isFirstTimeJobseeker &&
                        !viewingResident.isSoloParent && (
                          <span className="text-slate-400">Regular Resident</span>
                        )}
                    </div>
                  </div>

                  <div>
                    <h4 className="font-bold text-[#233B63] mb-1">Household Linkage</h4>
                    <p className="text-slate-500">
                      Household:{' '}
                      <span className="font-semibold text-slate-700">
                        {linkedHousehold
                          ? `${linkedHousehold.householdNumber} · ${linkedHousehold.headName} (${linkedHousehold.purok})`
                          : viewingResident.householdId || 'Unassigned'}
                      </span>{' '}
                      · Role in Household: <strong>{viewingResident.relationshipToHead || 'Member'}</strong>
                    </p>
                  </div>
                </div>
                );
              })()}

              {activeResidentTab === 'services' && (
                <div className="space-y-2">
                  {serviceRequests.filter((r) => r.residentId === viewingResident.id).length === 0 ? (
                    <div className="py-6 text-center text-slate-400">No clearance requests on record.</div>
                  ) : (
                    serviceRequests
                      .filter((r) => r.residentId === viewingResident.id)
                      .map((req) => (
                        <div key={req.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                          <div>
                            <div className="font-bold text-[#233B63]">{req.referenceNumber} · {req.certificateType.replace(/_/g, ' ')}</div>
                            <div className="text-[11px] text-slate-500">Purpose: {req.purpose} · Status: <strong>{req.status}</strong></div>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                            {req.status}
                          </span>
                        </div>
                      ))
                  )}
                </div>
              )}

              {activeResidentTab === 'businesses' && (
                <div className="space-y-2">
                  {businesses.filter((b) => b.ownerResidentId === viewingResident.id).length === 0 ? (
                    <div className="py-6 text-center text-slate-400">No registered commercial businesses.</div>
                  ) : (
                    businesses
                      .filter((b) => b.ownerResidentId === viewingResident.id)
                      .map((biz) => (
                        <div key={biz.id} className="p-3 rounded-xl border border-slate-200">
                          <div className="font-bold text-[#233B63]">{biz.businessName} [{biz.businessId}]</div>
                          <div className="text-slate-500 text-[11px]">{biz.lineOfBusiness} · Status: {biz.permitStatus}</div>
                        </div>
                      ))
                  )}
                </div>
              )}

              {activeResidentTab === 'justice' && (() => {
                const { matchedBlotters, matchedLupon, matchesParty } = getResidentCaseSummary(viewingResident);
                if (matchedBlotters.length === 0 && matchedLupon.length === 0) {
                  return (
                    <div className="py-6 text-center text-slate-400">
                      No blotter or Lupon cases associated with this resident.
                    </div>
                  );
                }
                return (
                  <div className="space-y-2">
                    {matchedBlotters.map((blt) => (
                      <div key={blt.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-800">{blt.entryNumber}: {blt.incidentType}</div>
                          <div className="text-slate-500 text-[11px]">
                            Blotter · Involved as: {matchesParty(blt.complainantResidentId, blt.complainantName) ? 'Complainant' : 'Respondent'}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-50 text-amber-800 border border-amber-200">
                          {blt.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                    ))}
                    {matchedLupon.map((kp) => (
                      <div key={kp.id} className="p-3 rounded-xl border border-purple-200 bg-purple-50/30 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-purple-950">{kp.docketNumber}: {kp.disputeSubject}</div>
                          <div className="text-slate-600 text-[11px]">
                            Lupon Case · {kp.complainantName} vs {kp.respondentName}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-purple-100 text-purple-800 border border-purple-200">
                          {kp.stage.replace(/_/g, ' ')}
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })()}

              {activeResidentTab === 'ayuda' && (
                <div className="space-y-2">
                  {reliefDistributions.filter((r) => r.householdId === viewingResident.householdId).length === 0 ? (
                    <div className="py-6 text-center text-slate-400">No calamity assistance releases recorded for this household.</div>
                  ) : (
                    reliefDistributions
                      .filter((r) => r.householdId === viewingResident.householdId)
                      .map((rel) => (
                        <div key={rel.id} className="p-3 rounded-xl border border-slate-200 bg-amber-50/30">
                          <div className="font-bold text-amber-900">{rel.eventName}</div>
                          <div className="text-slate-600 text-[11px]">{rel.packageType} · Released on {rel.distributedAt}</div>
                        </div>
                      ))
                  )}
                </div>
              )}
            </div>

            {/* Footer: Mobile shows small Pencil (edit) & Trash Can (delete) icons only; Desktop unchanged */}
            <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs shrink-0">
              <span className="text-slate-400 font-mono truncate">{viewingResident.recordNumber}</span>

              {/* Mobile-only footer actions: Edit allowed, Delete hidden when !canDeleteRecords */}
              <div className="flex md:hidden items-center gap-2">
                {canDeleteRecords && confirmDeleteResident ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-rose-700">Delete?</span>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteResident(false)}
                      className="px-2.5 py-1 bg-white border border-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteResident(viewingResident.id);
                        setConfirmDeleteResident(false);
                        setViewingResidentId(null);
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
                      onClick={() => startEditResident(viewingResident)}
                      aria-label="Edit resident profile"
                      title="Edit"
                      className="w-8 h-8 rounded-lg bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] inline-flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {canDeleteRecords && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteResident(true)}
                        aria-label="Delete resident profile"
                        title="Delete"
                        className="w-8 h-8 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </>
                )}
              </div>

              {/* Desktop footer actions (unchanged) */}
              <div className="hidden md:flex items-center gap-2">
                <button
                  onClick={() => startEditResident(viewingResident)}
                  className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" /> Edit Profile
                </button>
                <button
                  onClick={() => {
                    setConfirmDeleteResident(false);
                    setViewingResidentId(null);
                  }}
                  className="px-4 py-1.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-lg font-medium cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EDIT RESIDENT MODAL */}
      {editingResident && (
        <div className="fixed inset-0 z-[90] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-blue-50/50">
              <div>
                <h3 className="text-sm font-bold text-[#233B63]">Edit Resident Information ({editingResident.recordNumber})</h3>
                <p className="text-[11px] text-slate-500">Update verified identity details in the Registry of Barangay Inhabitants</p>
              </div>
              <button
                onClick={() => setEditingResident(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateResident} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {/* Resident Profile Picture Section */}
              <div className="p-3 bg-blue-50/60 border border-blue-200/70 rounded-xl flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {editFormData.photoUrl ? (
                    <img
                      src={editFormData.photoUrl}
                      alt="Profile preview"
                      className="w-12 h-12 rounded-full object-cover border-2 border-blue-500 shadow-2xs bg-white"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-blue-100 border border-blue-200 flex items-center justify-center text-blue-700 font-bold text-xs">
                      {editFormData.firstName
                        ? `${editFormData.firstName[0]}${editFormData.lastName ? editFormData.lastName[0] : ''}`
                        : <Camera className="w-5 h-5 text-blue-600" />}
                    </div>
                  )}
                  <div>
                    <span className="font-bold text-slate-800 block text-xs">Resident Profile Picture</span>
                    <span className="text-[11px] text-slate-500">
                      {editFormData.photoUrl ? 'Verified profile photo in registry' : 'No photo uploaded yet'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setPhotoModalConfig({
                        isOpen: true,
                        target: 'editing',
                        currentPhoto: editFormData.photoUrl,
                        title: `Profile Photo - ${editFormData.firstName} ${editFormData.lastName}`,
                      })
                    }
                    className="px-3 py-1.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    {editFormData.photoUrl ? 'Change Photo' : 'Upload or Take Photo'}
                  </button>
                  {editFormData.photoUrl && (
                    <button
                      type="button"
                      onClick={() => setEditFormData((prev) => ({ ...prev, photoUrl: '' }))}
                      className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">First Name *</label>
                  <input
                    type="text"
                    required
                    value={editFormData.firstName}
                    onChange={(e) => setEditFormData({ ...editFormData, firstName: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Middle Name</label>
                  <input
                    type="text"
                    value={editFormData.middleName}
                    onChange={(e) => setEditFormData({ ...editFormData, middleName: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Last Name *</label>
                  <input
                    type="text"
                    required
                    value={editFormData.lastName}
                    onChange={(e) => setEditFormData({ ...editFormData, lastName: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Suffix</label>
                  <input
                    type="text"
                    value={editFormData.suffix}
                    onChange={(e) => setEditFormData({ ...editFormData, suffix: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    placeholder="e.g. Jr., Sr., III"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Date of Birth *</label>
                  <input
                    type="date"
                    required
                    value={editFormData.birthDate}
                    onChange={(e) => {
                      const nextDob = e.target.value;
                      setEditFormData({
                        ...editFormData,
                        birthDate: nextDob,
                        isSeniorCitizen: calculateAge(nextDob) >= 60 ? true : editFormData.isSeniorCitizen,
                      });
                    }}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Sex</label>
                  <select
                    value={editFormData.gender}
                    onChange={(e) => setEditFormData({ ...editFormData, gender: e.target.value as Gender })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Civil Status</label>
                  <select
                    value={editFormData.civilStatus}
                    onChange={(e) => setEditFormData({ ...editFormData, civilStatus: e.target.value as CivilStatus })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="Single">Single</option>
                    <option value="Married">Married</option>
                    <option value="Widowed">Widowed</option>
                    <option value="Separated">Separated</option>
                    <option value="Divorced">Divorced</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Citizenship</label>
                  <input
                    type="text"
                    value={editFormData.citizenship}
                    onChange={(e) => setEditFormData({ ...editFormData, citizenship: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    placeholder="Filipino"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Purok / Zone *</label>
                  {currentTenant.puroks.length > 0 ? (
                    <select
                      required
                      value={editFormData.purok}
                      onChange={(e) => setEditFormData({ ...editFormData, purok: e.target.value })}
                      className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    >
                      {editFormData.purok && !currentTenant.puroks.includes(editFormData.purok) && (
                        <option value={editFormData.purok}>{editFormData.purok}</option>
                      )}
                      {currentTenant.puroks.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      required
                      value={editFormData.purok}
                      onChange={(e) => setEditFormData({ ...editFormData, purok: e.target.value })}
                      className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                      placeholder="e.g. Purok 1"
                    />
                  )}
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Street Address</label>
                  <input
                    type="text"
                    value={editFormData.streetAddress}
                    onChange={(e) => setEditFormData({ ...editFormData, streetAddress: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Residency Status</label>
                  <select
                    value={editFormData.residencyStatus}
                    onChange={(e) => setEditFormData({ ...editFormData, residencyStatus: e.target.value as ResidencyStatus })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="Permanent">Permanent</option>
                    <option value="Temporary">Temporary</option>
                    <option value="Transferred">Transferred</option>
                    <option value="Deceased">Deceased</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Residency Since (Date)</label>
                  <input
                    type="date"
                    value={editFormData.residencyDate}
                    onChange={(e) => setEditFormData({ ...editFormData, residencyDate: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Occupation</label>
                  <input
                    type="text"
                    value={editFormData.occupation}
                    onChange={(e) => setEditFormData({ ...editFormData, occupation: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Est. Monthly Income (PHP)</label>
                  <input
                    type="number"
                    min="0"
                    value={editFormData.monthlyIncome || ''}
                    onChange={(e) => setEditFormData({ ...editFormData, monthlyIncome: Number(e.target.value) || 0 })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    placeholder="0"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Contact Phone</label>
                  <input
                    type="text"
                    value={editFormData.contactNumber}
                    onChange={(e) => setEditFormData({ ...editFormData, contactNumber: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Email Address</label>
                  <input
                    type="email"
                    value={editFormData.email}
                    onChange={(e) => setEditFormData({ ...editFormData, email: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Voter Precinct #</label>
                  <input
                    type="text"
                    value={editFormData.voterPrecinct}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        voterPrecinct: e.target.value,
                        isRegisteredVoter: e.target.value.trim() ? true : editFormData.isRegisteredVoter,
                      })
                    }
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Emergency Contact Name</label>
                  <input
                    type="text"
                    value={editFormData.emergencyContactName}
                    onChange={(e) => setEditFormData({ ...editFormData, emergencyContactName: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Emergency Contact Phone</label>
                  <input
                    type="text"
                    value={editFormData.emergencyContactPhone}
                    onChange={(e) => setEditFormData({ ...editFormData, emergencyContactPhone: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Household Unit Linkage</label>
                  <select
                    value={editFormData.householdId}
                    onChange={(e) => setEditFormData({ ...editFormData, householdId: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="">— Unassigned —</option>
                    {households.map((hh) => (
                      <option key={hh.id} value={hh.id}>
                        {hh.householdNumber} · {hh.headName} ({hh.purok})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Relationship to Head</label>
                  <select
                    value={editFormData.relationshipToHead}
                    onChange={(e) => {
                      const nextRel = e.target.value;
                      setEditFormData({
                        ...editFormData,
                        relationshipToHead: nextRel,
                        isHouseholdHead: nextRel === 'Head' ? true : editFormData.isHouseholdHead && nextRel === 'Head',
                      });
                    }}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="Head">Head</option>
                    <option value="Spouse">Spouse</option>
                    <option value="Son">Son</option>
                    <option value="Daughter">Daughter</option>
                    <option value="Parent">Parent</option>
                    <option value="Sibling">Sibling</option>
                    <option value="Relative">Relative</option>
                    <option value="Boarder / Tenant">Boarder / Tenant</option>
                    <option value="Member">Member</option>
                  </select>
                </div>
              </div>

              {/* Classifications */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <span className="font-bold text-slate-700 block">Assistance Classifications &amp; Rights</span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={editFormData.isPWD}
                      onChange={(e) => setEditFormData({ ...editFormData, isPWD: e.target.checked })}
                    />
                    <span>Person with Disability (PWD)</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={editFormData.is4PsBeneficiary}
                      onChange={(e) => setEditFormData({ ...editFormData, is4PsBeneficiary: e.target.checked })}
                    />
                    <span>4Ps / Indigent</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={editFormData.isSoloParent}
                      onChange={(e) => setEditFormData({ ...editFormData, isSoloParent: e.target.checked })}
                    />
                    <span>Solo Parent</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={editFormData.isFirstTimeJobseeker}
                      onChange={(e) => setEditFormData({ ...editFormData, isFirstTimeJobseeker: e.target.checked })}
                    />
                    <span>First-Time Jobseeker (RA 11261)</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={editFormData.isRegisteredVoter}
                      onChange={(e) => setEditFormData({ ...editFormData, isRegisteredVoter: e.target.checked })}
                    />
                    <span>Registered Voter</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={editFormData.isSeniorCitizen}
                      onChange={(e) => setEditFormData({ ...editFormData, isSeniorCitizen: e.target.checked })}
                    />
                    <span>Senior Citizen (60+)</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={editFormData.isHouseholdHead}
                      onChange={(e) =>
                        setEditFormData({
                          ...editFormData,
                          isHouseholdHead: e.target.checked,
                          relationshipToHead: e.target.checked
                            ? 'Head'
                            : editFormData.relationshipToHead === 'Head'
                              ? 'Member'
                              : editFormData.relationshipToHead,
                        })
                      }
                    />
                    <span>Household Head</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingResident(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white font-semibold rounded-lg shadow-xs"
                >
                  Save Changes to RBI
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PHOTO CAPTURE & UPLOAD MODAL */}
      <PhotoCaptureModal
        isOpen={photoModalConfig.isOpen}
        onClose={() => setPhotoModalConfig((prev) => ({ ...prev, isOpen: false }))}
        onSave={handleSavePhoto}
        onRemove={handleRemovePhoto}
        currentPhoto={photoModalConfig.currentPhoto}
        title={photoModalConfig.title}
      />
    </div>
  );
};
