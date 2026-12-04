import React, { useState } from 'react';
import { Home, Plus, Search, Eye, Edit2, X, Pencil, Trash2, UserPlus, UserMinus, CheckCircle2 } from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import { Household } from '../../types/bpms.ts';
import { ResidentSearchSelect } from '../common/ResidentSearchSelect.tsx';

const RELATIONSHIP_OPTIONS = [
  'Spouse',
  'Son',
  'Daughter',
  'Parent',
  'Sibling',
  'Grandchild',
  'In-Law',
  'Relative',
  'Boarder / Tenant',
  'Member',
];

export const HouseholdCensus: React.FC = () => {
  const {
    households,
    residents,
    currentTenant,
    addHousehold,
    updateHousehold,
    deleteHousehold,
    addHouseholdMember,
    removeHouseholdMember,
    canAddRecords,
    canDeleteRecords,
  } = useBPMS();

  const [search, setSearch] = useState('');
  const [selectedPurok, setSelectedPurok] = useState('All');
  const [showAddModal, setShowAddModal] = useState(false);
  const [viewingHhId, setViewingHhId] = useState<string | null>(null);
  const [editingHh, setEditingHh] = useState<Household | null>(null);
  const [confirmDeleteHh, setConfirmDeleteHh] = useState(false);

  // Add Member inside Household Details modal
  const [showAddMemberForm, setShowAddMemberForm] = useState(false);
  const [memberToAddId, setMemberToAddId] = useState('');
  const [memberRelationship, setMemberRelationship] = useState('Spouse');
  const [memberNotice, setMemberNotice] = useState<string | null>(null);

  // Optional initial members during New Household enrollment
  const [stagedMembers, setStagedMembers] = useState<Array<{ residentId: string; relationship: string }>>([]);
  const [stagedMemberId, setStagedMemberId] = useState('');
  const [stagedMemberRel, setStagedMemberRel] = useState('Spouse');

  // New Household Form
  const [headResidentId, setHeadResidentId] = useState('');
  const [purok, setPurok] = useState(currentTenant.puroks[0] || 'Purok 1');
  const [address, setAddress] = useState('');
  const [housingType, setHousingType] = useState<Household['housingType']>('Owned');
  const [toiletFacility, setToiletFacility] = useState<Household['toiletFacility']>('Water-sealed');
  const [waterSource, setWaterSource] = useState<Household['waterSource']>('Piped Water');
  const [electricitySource, setElectricitySource] = useState<Household['electricitySource']>('Direct Line');
  const [vulnerabilityTag, setVulnerabilityTag] = useState<Household['vulnerabilityTag']>('None');

  // Edit form state
  const [editPurok, setEditPurok] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editHousingType, setEditHousingType] = useState<Household['housingType']>('Owned');
  const [editToiletFacility, setEditToiletFacility] = useState<Household['toiletFacility']>('Water-sealed');
  const [editWaterSource, setEditWaterSource] = useState<Household['waterSource']>('Piped Water');
  const [editElectricitySource, setEditElectricitySource] = useState<Household['electricitySource']>('Direct Line');
  const [editVulnerabilityTag, setEditVulnerabilityTag] = useState<Household['vulnerabilityTag']>('None');

  const activeViewingHh = viewingHhId
    ? households.find((h) => h.id === viewingHhId) || null
    : null;

  const startEditHh = (hh: Household) => {
    setEditingHh(hh);
    setEditPurok(hh.purok);
    setEditAddress(hh.address);
    setEditHousingType(hh.housingType);
    setEditToiletFacility(hh.toiletFacility);
    setEditWaterSource(hh.waterSource);
    setEditElectricitySource(hh.electricitySource);
    setEditVulnerabilityTag(hh.vulnerabilityTag);
  };

  const handleUpdateHh = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHh) return;

    updateHousehold(editingHh.id, {
      purok: editPurok,
      address: editAddress.trim(),
      housingType: editHousingType,
      toiletFacility: editToiletFacility,
      waterSource: editWaterSource,
      electricitySource: editElectricitySource,
      vulnerabilityTag: editVulnerabilityTag,
    });

    setEditingHh(null);
  };

  const filteredHouseholds = households.filter((h) => {
    const q = search.toLowerCase();
    const matchQ =
      (h.householdNumber || '').toLowerCase().includes(q) ||
      (h.headName || '').toLowerCase().includes(q) ||
      (h.address || '').toLowerCase().includes(q);
    const matchP = selectedPurok === 'All' || h.purok === selectedPurok;
    return matchQ && matchP;
  });

  const handleSaveHh = (e: React.FormEvent) => {
    e.preventDefault();
    const head = residents.find((r) => r.id === headResidentId);
    if (!head) return;

    const validExtraMembers = stagedMembers.filter((m) => m.residentId && m.residentId !== head.id);

    addHousehold(
      {
        headResidentId: head.id,
        headName: `${head.firstName} ${head.lastName}`,
        purok,
        address: address.trim(),
        housingType,
        toiletFacility,
        waterSource,
        electricitySource,
        memberCount: 1 + validExtraMembers.length,
        memberResidentIds: [head.id, ...validExtraMembers.map((m) => m.residentId)],
        vulnerabilityTag,
      },
      validExtraMembers
    );

    setShowAddModal(false);
    setHeadResidentId('');
    setAddress('');
    setStagedMembers([]);
    setStagedMemberId('');
    setStagedMemberRel('Spouse');
  };

  const viewingMembers = activeViewingHh
    ? residents.filter(
        (r) =>
          r.householdId === activeViewingHh.id ||
          (activeViewingHh.memberResidentIds || []).includes(r.id)
      )
    : [];

  const availableResidentsForViewingHh = activeViewingHh
    ? residents.filter(
        (r) =>
          r.householdId !== activeViewingHh.id &&
          !(activeViewingHh.memberResidentIds || []).includes(r.id)
      )
    : [];

  const handleAddMemberToViewingHh = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeViewingHh || !memberToAddId) return;
    const chosen = residents.find((r) => r.id === memberToAddId);
    addHouseholdMember(activeViewingHh.id, memberToAddId, memberRelationship);
    setMemberToAddId('');
    setMemberRelationship('Member');
    setShowAddMemberForm(false);
    if (chosen) {
      setMemberNotice(`Added ${chosen.firstName} ${chosen.lastName} as ${memberRelationship}.`);
    }
  };

  const calculateAge = (dob: string) => {
    if (!dob) return 0;
    const diffMs = Date.now() - new Date(dob).getTime();
    const ageDt = new Date(diffMs);
    return Math.abs(ageDt.getUTCFullYear() - 1970);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Demographics &amp; Living Conditions</span>
          </div>
          <h2 className="text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5">
            Household Registry &amp; Census Management
          </h2>
        </div>

        {canAddRecords && (
          <button
            onClick={() => setShowAddModal(true)}
            className="px-3.5 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Household Unit
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 bg-white p-3.5 rounded-2xl border border-slate-200/80">
        <div className="relative flex-1 w-full">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search household number, head of family, street..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        </div>

        <select
          aria-label="Filter by Purok"
          value={selectedPurok}
          onChange={(e) => setSelectedPurok(e.target.value)}
          className="w-full sm:w-auto px-3 py-2 text-xs bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500 text-slate-700 font-medium"
        >
          <option value="All">All Puroks ({currentTenant.puroks.length})</option>
          {currentTenant.puroks.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
      </div>

      {/* Mobile-only Household List: Household # & Household Head only, clickable, zero horizontal scroll */}
      <div className="md:hidden bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] font-bold border-b border-slate-200 px-3.5 py-2.5 flex items-center gap-3">
          <span className="w-[112px] shrink-0">Household #</span>
          <span className="flex-1 min-w-0">Household Head</span>
        </div>
        <div className="divide-y divide-slate-100">
          {filteredHouseholds.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No household units found.
            </div>
          ) : (
            filteredHouseholds.map((hh) => (
              <button
                key={hh.id}
                type="button"
                onClick={() => {
                  setConfirmDeleteHh(false);
                  setViewingHhId(hh.id);
                }}
                className="w-full text-left px-3.5 py-3 flex items-center gap-3 hover:bg-blue-50/50 active:bg-blue-50 transition-colors cursor-pointer"
              >
                <span className="w-[112px] shrink-0 font-mono text-xs font-bold text-slate-800 whitespace-nowrap">
                  {hh.householdNumber}
                </span>
                <span className="flex-1 min-w-0 text-xs font-bold text-[#233B63] break-words leading-snug">
                  {hh.headName}
                </span>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Desktop Household Table (unchanged on md+) */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="p-3.5">Household #</th>
                <th className="p-3.5">Household Head</th>
                <th className="p-3.5">Purok &amp; Address</th>
                <th className="p-3.5">Members</th>
                <th className="p-3.5">Living Conditions</th>
                <th className="p-3.5">Vulnerability Tag</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredHouseholds.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    No household units found.
                  </td>
                </tr>
              ) : (
                filteredHouseholds.map((hh) => {
                  const members = residents.filter((r) => r.householdId === hh.id);
                  return (
                    <tr key={hh.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3.5 font-mono font-bold text-slate-800">
                        {hh.householdNumber}
                      </td>
                      <td className="p-3.5">
                        <div className="font-bold text-[#233B63]">{hh.headName}</div>
                        <div className="text-[11px] text-slate-400">Head ID: {hh.headResidentId}</div>
                      </td>
                      <td className="p-3.5">
                        <div className="font-medium text-slate-800">{hh.purok}</div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[160px]">{hh.address}</div>
                      </td>
                      <td className="p-3.5 font-mono font-bold text-slate-700 tabular-nums">
                        {members.length || hh.memberCount} member(s)
                      </td>
                      <td className="p-3.5 text-[11px] text-slate-600 space-y-0.5">
                        <div>Tenure: <span className="font-medium text-slate-800">{hh.housingType}</span></div>
                        <div>Water: <span className="text-slate-600">{hh.waterSource}</span> · Toilet: {hh.toiletFacility}</div>
                      </td>
                      <td className="p-3.5">
                        {hh.vulnerabilityTag && hh.vulnerabilityTag !== 'None' ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200">
                            {hh.vulnerabilityTag}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">Standard</span>
                        )}
                      </td>
                      <td className="p-3.5 text-right space-x-1.5">
                        <button
                          onClick={() => {
                            setConfirmDeleteHh(false);
                            setShowAddMemberForm(false);
                            setMemberNotice(null);
                            setViewingHhId(hh.id);
                          }}
                          className="px-2.5 py-1.5 bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] rounded-lg text-xs font-semibold inline-flex items-center gap-1 shadow-2xs cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> Members &amp; Manage
                        </button>
                        <button
                          onClick={() => startEditHh(hh)}
                          className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1 shadow-2xs cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" /> Edit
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

      {/* VIEW COMPLETE HOUSEHOLD DETAILS & MEMBERS MODAL */}
      {activeViewingHh && (
        <div
          onClick={() => {
            setConfirmDeleteHh(false);
            setViewingHhId(null);
          }}
          className="fixed inset-0 z-[80] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            {/* Header */}
            <div className="p-4 border-b border-slate-100 bg-[#F4F7FB] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white border border-[#C7DCF8] flex items-center justify-center text-[#233B63] shrink-0">
                  <Home className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#233B63] break-words leading-snug">
                    Household Unit {activeViewingHh.householdNumber}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span className="text-[11px] font-medium text-slate-600 truncate">
                      Head: {activeViewingHh.headName}
                    </span>
                    {activeViewingHh.vulnerabilityTag && activeViewingHh.vulnerabilityTag !== 'None' && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200">
                        {activeViewingHh.vulnerabilityTag}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteHh(false);
                  setViewingHhId(null);
                }}
                aria-label="Close household details"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 overflow-y-auto space-y-4 text-xs text-slate-700 flex-1">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                <div>
                  <span className="text-[11px] text-slate-400 block">Household Head:</span>
                  <strong className="text-[#233B63]">{activeViewingHh.headName}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Head RBI ID:</span>
                  <strong className="font-mono text-slate-800">{activeViewingHh.headResidentId}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-400 block">Purok &amp; Address:</span>
                  <strong className="text-slate-800">
                    {activeViewingHh.purok} — {activeViewingHh.address}
                  </strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Members Count:</span>
                  <strong className="font-mono text-slate-800">
                    {viewingMembers.length || activeViewingHh.memberCount} member(s)
                  </strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Last Survey Date:</span>
                  <strong className="text-slate-800">{activeViewingHh.lastSurveyDate}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Housing Tenure:</span>
                  <strong className="text-slate-800">{activeViewingHh.housingType}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Vulnerability Tag:</span>
                  <strong className="text-slate-800">
                    {activeViewingHh.vulnerabilityTag && activeViewingHh.vulnerabilityTag !== 'None'
                      ? activeViewingHh.vulnerabilityTag
                      : 'Standard'}
                  </strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Water Source:</span>
                  <strong className="text-slate-800">{activeViewingHh.waterSource}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Toilet Facility:</span>
                  <strong className="text-slate-800">{activeViewingHh.toiletFacility}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-400 block">Electricity Source:</span>
                  <strong className="text-slate-800">{activeViewingHh.electricitySource}</strong>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700">
                    Enrolled Family Members (RBI Linked · {viewingMembers.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddMemberForm((prev) => !prev);
                      setMemberNotice(null);
                    }}
                    className="px-2.5 py-1.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 shadow-2xs cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    {showAddMemberForm ? 'Close Form' : 'Add Member'}
                  </button>
                </div>

                {memberNotice && (
                  <div className="px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] font-semibold text-emerald-800 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      {memberNotice}
                    </span>
                    <button
                      type="button"
                      onClick={() => setMemberNotice(null)}
                      className="text-emerald-700 hover:underline cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {showAddMemberForm && (
                  <form
                    onSubmit={handleAddMemberToViewingHh}
                    className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2.5"
                  >
                    <div className="font-bold text-[#233B63] text-xs">
                      Add Resident to {activeViewingHh.householdNumber}
                    </div>
                    {availableResidentsForViewingHh.length === 0 ? (
                      <p className="text-[11px] text-slate-500">
                        All registered RBI residents are already members of this household. Register a new resident in Resident Profiling first.
                      </p>
                    ) : (
                      <>
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1 text-[11px]">
                            Search &amp; Select Resident (RBI) *
                          </label>
                          <ResidentSearchSelect
                            residents={availableResidentsForViewingHh}
                            value={memberToAddId}
                            onChange={setMemberToAddId}
                            required
                            placeholder="Type resident name, RBI #, or purok..."
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-end">
                          <div>
                            <label className="font-semibold text-slate-700 block mb-1 text-[11px]">
                              Relationship to Household Head
                            </label>
                            <select
                              value={memberRelationship}
                              onChange={(e) => setMemberRelationship(e.target.value)}
                              className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs focus:outline-blue-500"
                            >
                              {RELATIONSHIP_OPTIONS.map((rel) => (
                                <option key={rel} value={rel}>{rel}</option>
                              ))}
                            </select>
                          </div>
                          <button
                            type="submit"
                            disabled={!memberToAddId}
                            className="px-3 py-2 bg-[#233B63] hover:bg-[#1a2d4c] disabled:opacity-50 text-white rounded-lg text-xs font-semibold cursor-pointer"
                          >
                            Confirm Add Member
                          </button>
                        </div>
                      </>
                    )}
                  </form>
                )}

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {viewingMembers.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-400">
                      No RBI residents currently linked to this household unit.
                    </div>
                  ) : (
                    viewingMembers.map((m) => {
                      const isHead = m.id === activeViewingHh.headResidentId;
                      return (
                        <div key={m.id} className="p-3 flex items-center justify-between gap-2 text-xs bg-slate-50/50">
                          <div className="min-w-0">
                            <div className="font-bold text-[#233B63] break-words flex items-center gap-1.5 flex-wrap">
                              <span>{m.firstName} {m.lastName} {m.suffix || ''}</span>
                              {isHead && (
                                <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                                  Head
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Role: <strong>{isHead ? 'Head' : (m.relationshipToHead || 'Member')}</strong> · Age: {calculateAge(m.birthDate)} yrs · {m.civilStatus}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono text-[11px] text-slate-500">{m.recordNumber}</span>
                            {!isHead && (
                              <button
                                type="button"
                                onClick={() => {
                                  removeHouseholdMember(activeViewingHh.id, m.id);
                                  setMemberNotice(`Removed ${m.firstName} ${m.lastName} from this household.`);
                                }}
                                title="Remove member from household"
                                aria-label={`Remove ${m.firstName} ${m.lastName} from household`}
                                className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition-colors cursor-pointer"
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Footer: Small Pencil (edit) & Trash Can (delete) icon buttons */}
            <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs shrink-0">
              <span className="text-slate-400 font-mono truncate">{activeViewingHh.householdNumber}</span>

              <div className="flex items-center gap-2">
                {canDeleteRecords && confirmDeleteHh ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-rose-700">Delete?</span>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteHh(false)}
                      className="px-2.5 py-1 bg-white border border-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteHousehold(activeViewingHh.id);
                        setConfirmDeleteHh(false);
                        setViewingHhId(null);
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
                      onClick={() => startEditHh(activeViewingHh)}
                      aria-label="Edit household unit"
                      title="Edit"
                      className="w-8 h-8 rounded-lg bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] inline-flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {canDeleteRecords && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteHh(true)}
                        aria-label="Delete household unit"
                        title="Delete"
                        className="w-8 h-8 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADD HOUSEHOLD MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-[90] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-100 bg-[#F4F7FB] flex items-center justify-between gap-2 shrink-0">
              <h3 className="text-sm font-bold text-[#233B63]">Enroll New Household Unit</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close new household form"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveHh} className="p-4 md:p-5 overflow-y-auto space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Search &amp; Select Head of Household (from RBI) *</label>
                <ResidentSearchSelect
                  residents={residents}
                  value={headResidentId}
                  onChange={setHeadResidentId}
                  required
                  placeholder="Type resident name, RBI #, or purok..."
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Purok / Zone *</label>
                  <select
                    value={purok}
                    onChange={(e) => setPurok(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    {currentTenant.puroks.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">House &amp; Street Address *</label>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Lot / Block / Street"
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Housing Tenure</label>
                  <select
                    value={housingType}
                    onChange={(e) => setHousingType(e.target.value as Household['housingType'])}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="Owned">Owned</option>
                    <option value="Rented">Rented</option>
                    <option value="Informal Settler">Informal Settler</option>
                    <option value="Living with Relatives">Living with Relatives</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Vulnerability Tag</label>
                  <select
                    value={vulnerabilityTag}
                    onChange={(e) => setVulnerabilityTag(e.target.value as Household['vulnerabilityTag'])}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="None">None</option>
                    <option value="Low Income">Low Income</option>
                    <option value="Senior-headed">Senior-headed</option>
                    <option value="Disaster-prone">Disaster-prone (Riverside/Landslide)</option>
                  </select>
                </div>
              </div>

              {/* Optional Initial Household Members */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <span className="font-bold text-slate-700 block">
                  Add Family Members (Optional — you can also add more later)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                  <div className="sm:col-span-6">
                    <ResidentSearchSelect
                      residents={residents.filter(
                        (r) =>
                          r.id !== headResidentId &&
                          !stagedMembers.some((sm) => sm.residentId === r.id)
                      )}
                      value={stagedMemberId}
                      onChange={setStagedMemberId}
                      placeholder="Select family member..."
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <select
                      value={stagedMemberRel}
                      onChange={(e) => setStagedMemberRel(e.target.value)}
                      className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs focus:outline-blue-500"
                    >
                      {RELATIONSHIP_OPTIONS.map((rel) => (
                        <option key={rel} value={rel}>{rel}</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      disabled={!stagedMemberId}
                      onClick={() => {
                        if (!stagedMemberId) return;
                        setStagedMembers((prev) => [
                          ...prev,
                          { residentId: stagedMemberId, relationship: stagedMemberRel },
                        ]);
                        setStagedMemberId('');
                      }}
                      className="w-full px-2.5 py-2 bg-[#E5EFFB] hover:bg-blue-100 disabled:opacity-40 text-[#233B63] border border-[#C7DCF8] rounded-lg text-xs font-bold cursor-pointer"
                    >
                      + Add
                    </button>
                  </div>
                </div>

                {stagedMembers.length > 0 && (
                  <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-lg overflow-hidden">
                    {stagedMembers.map((sm) => {
                      const res = residents.find((r) => r.id === sm.residentId);
                      if (!res) return null;
                      return (
                        <div key={sm.residentId} className="px-2.5 py-1.5 flex items-center justify-between text-[11px]">
                          <span>
                            <strong className="text-[#233B63]">{res.firstName} {res.lastName}</strong> · {sm.relationship}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setStagedMembers((prev) => prev.filter((item) => item.residentId !== sm.residentId))
                            }
                            className="text-rose-600 hover:underline font-semibold cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!headResidentId}
                  className="px-4 py-1.5 bg-[#233B63] hover:bg-[#1a2d4c] disabled:opacity-50 text-white font-semibold rounded-lg cursor-pointer"
                >
                  Save Household Unit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT HOUSEHOLD MODAL */}
      {editingHh && (
        <div className="fixed inset-0 z-[90] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-100 bg-[#F4F7FB] flex items-center justify-between gap-2 shrink-0">
              <div>
                <h3 className="text-sm font-bold text-[#233B63]">Edit Household Unit ({editingHh.householdNumber})</h3>
                <p className="text-[11px] text-slate-500">Head: {editingHh.headName}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingHh(null)}
                aria-label="Close edit household form"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateHh} className="p-4 md:p-5 overflow-y-auto space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Purok / Zone *</label>
                  <select
                    value={editPurok}
                    onChange={(e) => setEditPurok(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    {currentTenant.puroks.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Address *</label>
                  <input
                    type="text"
                    required
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Housing Tenure</label>
                  <select
                    value={editHousingType}
                    onChange={(e) => setEditHousingType(e.target.value as Household['housingType'])}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="Owned">Owned</option>
                    <option value="Rented">Rented</option>
                    <option value="Informal Settler">Informal Settler</option>
                    <option value="Living with Relatives">Living with Relatives</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Vulnerability Tag</label>
                  <select
                    value={editVulnerabilityTag}
                    onChange={(e) => setEditVulnerabilityTag(e.target.value as Household['vulnerabilityTag'])}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="None">None</option>
                    <option value="Low Income">Low Income</option>
                    <option value="Senior-headed">Senior-headed</option>
                    <option value="Disaster-prone">Disaster-prone</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Toilet</label>
                  <select
                    value={editToiletFacility}
                    onChange={(e) => setEditToiletFacility(e.target.value as Household['toiletFacility'])}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="Water-sealed">Water-sealed</option>
                    <option value="Open pit">Open pit</option>
                    <option value="Shared">Shared</option>
                    <option value="None">None</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Water Source</label>
                  <select
                    value={editWaterSource}
                    onChange={(e) => setEditWaterSource(e.target.value as Household['waterSource'])}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="Piped Water">Piped Water</option>
                    <option value="Deep Well">Deep Well</option>
                    <option value="Water Refilling Station">Water Refilling Station</option>
                    <option value="Spring">Spring</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Electricity</label>
                  <select
                    value={editElectricitySource}
                    onChange={(e) => setEditElectricitySource(e.target.value as Household['electricitySource'])}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="Direct Line">Direct Line</option>
                    <option value="Sub-meter">Sub-meter</option>
                    <option value="Solar">Solar</option>
                    <option value="None">None</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingHh(null)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white font-semibold rounded-lg cursor-pointer"
                >
                  Save Changes to Household
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
