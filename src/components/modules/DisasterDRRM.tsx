import React, { useMemo, useState } from 'react';
import {
  Gift,
  Plus,
  ShieldAlert,
  X,
  Pencil,
  Trash2,
  Building2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import { EvacuationCenter, ReliefDistribution } from '../../types/bpms.ts';

export const DisasterDRRM: React.FC = () => {
  const {
    evacuationCenters,
    reliefDistributions,
    households,
    addEvacuationCenter,
    updateEvacuationCenter,
    deleteEvacuationCenter,
    recordReliefDistribution,
    updateReliefDistribution,
    deleteReliefDistribution,
    currentUser,
    canAddRecords,
    canDeleteRecords,
  } = useBPMS();

  const [activeTab, setActiveTab] = useState<'evacuation' | 'relief'>('relief');
  const [reliefSortBy, setReliefSortBy] = useState<'distributedAt' | 'eventName' | 'recipientName' | 'purok'>('distributedAt');
  const [reliefSortDir, setReliefSortDir] = useState<'asc' | 'desc'>('desc');
  const [evacSortBy, setEvacSortBy] = useState<'name' | 'status' | 'occupancy' | 'capacity'>('name');
  const [evacSortDir, setEvacSortDir] = useState<'asc' | 'desc'>('asc');
  const [showDistributeModal, setShowDistributeModal] = useState(false);
  const [viewingReliefId, setViewingReliefId] = useState<string | null>(null);
  const [editingRelief, setEditingRelief] = useState<ReliefDistribution | null>(null);
  const [confirmDeleteRelief, setConfirmDeleteRelief] = useState(false);

  // Evacuation Center Add / Edit Modal state
  const [showEvacModal, setShowEvacModal] = useState(false);
  const [editingEvacCenter, setEditingEvacCenter] = useState<EvacuationCenter | null>(null);
  const [confirmDeleteEvacId, setConfirmDeleteEvacId] = useState<string | null>(null);
  const [evacName, setEvacName] = useState('');
  const [evacLocation, setEvacLocation] = useState('');
  const [evacCapacity, setEvacCapacity] = useState('100');
  const [evacOccupancy, setEvacOccupancy] = useState('0');
  const [evacStatus, setEvacStatus] = useState<EvacuationCenter['status']>('Standby');
  const [evacContactPerson, setEvacContactPerson] = useState('');

  // Form State (shared for Add & Edit Relief)
  const [eventName, setEventName] = useState('Typhoon Kristine Relief Ops');
  const [packageType, setPackageType] = useState('Family Food Pack (5kg Rice + Canned Goods + Coffee)');
  const [selectedHhId, setSelectedHhId] = useState('');

  // Hard stop error modal state
  const [hardStopError, setHardStopError] = useState<{ title: string; message: string; action: string } | null>(null);

  const selectedHousehold = households.find((h) => h.id === selectedHhId);
  const activeViewingRelief = viewingReliefId
    ? reliefDistributions.find((r) => r.id === viewingReliefId) || null
    : null;

  const openAddReliefModal = () => {
    setEditingRelief(null);
    setEventName('Typhoon Kristine Relief Ops');
    setPackageType('Family Food Pack (5kg Rice + Canned Goods + Coffee)');
    setSelectedHhId('');
    setShowDistributeModal(true);
  };

  const openEditReliefModal = (r: ReliefDistribution) => {
    setEditingRelief(r);
    setEventName(r.eventName);
    setPackageType(r.packageType);
    setSelectedHhId(r.householdId);
    setShowDistributeModal(true);
  };

  const handleCommitDistribution = (e: React.FormEvent) => {
    e.preventDefault();

    if (editingRelief) {
      const targetHh = households.find((h) => h.id === selectedHhId);
      updateReliefDistribution(editingRelief.id, {
        eventName: eventName.trim(),
        packageType: packageType.trim(),
        householdId: targetHh?.id || editingRelief.householdId,
        recipientName: targetHh?.headName || editingRelief.recipientName,
        purok: targetHh?.purok || editingRelief.purok,
      });
      setEditingRelief(null);
      setShowDistributeModal(false);
      return;
    }

    if (!selectedHousehold) return;

    const res = recordReliefDistribution({
      eventName: eventName.trim(),
      packageType: packageType.trim(),
      householdId: selectedHousehold.id,
      recipientName: selectedHousehold.headName,
      purok: selectedHousehold.purok,
      distributedBy: currentUser.name,
    });

    if (!res.valid) {
      setHardStopError({
        title: res.title || 'Hard Stop: Duplicate Assistance Blocked',
        message: res.message || 'Cannot distribute aid.',
        action: res.suggestedAction || 'Check existing relief records.',
      });
    } else {
      setShowDistributeModal(false);
      setSelectedHhId('');
    }
  };

  const openAddEvacModal = () => {
    if (!canAddRecords) return;
    setEditingEvacCenter(null);
    setEvacName('');
    setEvacLocation('');
    setEvacCapacity('100');
    setEvacOccupancy('0');
    setEvacStatus('Standby');
    setEvacContactPerson('');
    setShowEvacModal(true);
  };

  const openEditEvacModal = (center: EvacuationCenter) => {
    setEditingEvacCenter(center);
    setEvacName(center.name);
    setEvacLocation(center.location);
    setEvacCapacity(String(center.capacityPersons ?? 0));
    setEvacOccupancy(String(center.currentOccupancy ?? 0));
    setEvacStatus(center.status);
    setEvacContactPerson(center.contactPerson || '');
    setShowEvacModal(true);
  };

  const handleSaveEvacuationCenter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evacName.trim() || !evacLocation.trim()) return;
    const capacityPersons = Math.max(0, parseInt(evacCapacity, 10) || 0);
    const currentOccupancy = Math.max(0, parseInt(evacOccupancy, 10) || 0);

    if (editingEvacCenter) {
      updateEvacuationCenter(editingEvacCenter.id, {
        name: evacName.trim(),
        location: evacLocation.trim(),
        capacityPersons,
        currentOccupancy,
        status: evacStatus,
        contactPerson: evacContactPerson.trim(),
      });
    } else {
      addEvacuationCenter({
        name: evacName.trim(),
        location: evacLocation.trim(),
        capacityPersons,
        currentOccupancy,
        status: evacStatus,
        contactPerson: evacContactPerson.trim(),
      });
      setActiveTab('evacuation');
    }

    setEditingEvacCenter(null);
    setShowEvacModal(false);
  };

  const getEvacStatusClass = (s: EvacuationCenter['status']) => {
    if (s === 'Full') return 'bg-rose-100 text-rose-800 border border-rose-200';
    if (s === 'Active') return 'bg-amber-100 text-amber-800 border border-amber-200';
    return 'bg-emerald-100 text-emerald-800 border border-emerald-200';
  };

  const handleReliefSortChange = (value: typeof reliefSortBy) => {
    setReliefSortBy(value);
    setReliefSortDir(value === 'distributedAt' ? 'desc' : 'asc');
  };

  const handleEvacSortChange = (value: typeof evacSortBy) => {
    setEvacSortBy(value);
    setEvacSortDir(value === 'occupancy' || value === 'capacity' ? 'desc' : 'asc');
  };

  const sortedReliefDistributions = useMemo(() => {
    const dir = reliefSortDir === 'asc' ? 1 : -1;
    return [...reliefDistributions].sort((a, b) => {
      let cmp = 0;
      switch (reliefSortBy) {
        case 'distributedAt': {
          const timeA = Date.parse(a.distributedAt || '');
          const timeB = Date.parse(b.distributedAt || '');
          cmp =
            !Number.isNaN(timeA) && !Number.isNaN(timeB)
              ? timeA - timeB
              : (a.distributedAt || '').localeCompare(b.distributedAt || '');
          break;
        }
        case 'eventName':
          cmp = (a.eventName || '').localeCompare(b.eventName || '', undefined, {
            sensitivity: 'base',
          });
          break;
        case 'recipientName':
          cmp = (a.recipientName || '').localeCompare(b.recipientName || '', undefined, {
            sensitivity: 'base',
          });
          break;
        case 'purok':
          cmp = (a.purok || '').localeCompare(b.purok || '', undefined, {
            numeric: true,
            sensitivity: 'base',
          });
          break;
      }
      return cmp * dir;
    });
  }, [reliefDistributions, reliefSortBy, reliefSortDir]);

  const sortedEvacuationCenters = useMemo(() => {
    const dir = evacSortDir === 'asc' ? 1 : -1;
    return [...evacuationCenters].sort((a, b) => {
      let cmp = 0;
      switch (evacSortBy) {
        case 'name':
          cmp = (a.name || '').localeCompare(b.name || '', undefined, {
            sensitivity: 'base',
          });
          break;
        case 'status':
          cmp = (a.status || '').localeCompare(b.status || '', undefined, {
            sensitivity: 'base',
          });
          break;
        case 'occupancy':
          cmp = (a.currentOccupancy || 0) - (b.currentOccupancy || 0);
          break;
        case 'capacity':
          cmp = (a.capacityPersons || 0) - (b.capacityPersons || 0);
          break;
      }
      return cmp * dir;
    });
  }, [evacuationCenters, evacSortBy, evacSortDir]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Barangay DRRM Committee (BDRRMC)</span>
          </div>
          <h2 className="text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5">
            Disaster Risk Reduction &amp; Relief Management
          </h2>
        </div>

        {canAddRecords && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openAddEvacModal}
              className="px-3.5 py-2 bg-[#E5EFFB] hover:bg-[#d7e7fa] text-[#233B63] border border-[#C7DCF8] rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors shrink-0 cursor-pointer"
            >
              <Building2 className="w-4 h-4" /> Add Evacuation Center
            </button>
            <button
              type="button"
              onClick={openAddReliefModal}
              className="px-3.5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Issue Relief Package
            </button>
          </div>
        )}
      </div>

      {/* Tabs + Sort Bar */}
      <div className="bg-white rounded-t-2xl border-b border-slate-200">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 px-2 md:px-4">
          <div className="grid grid-cols-2 md:flex items-center gap-1 md:gap-3 text-xs font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('relief')}
              className={`py-3 px-2 border-b-2 transition-colors text-center md:text-left leading-tight cursor-pointer ${
                activeTab === 'relief'
                  ? 'border-blue-700 text-[#233B63] font-bold'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <span className="md:hidden">Relief Registry ({reliefDistributions.length})</span>
              <span className="hidden md:inline">Relief Distribution Registry ({reliefDistributions.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('evacuation')}
              className={`py-3 px-2 border-b-2 transition-colors text-center md:text-left leading-tight cursor-pointer ${
                activeTab === 'evacuation'
                  ? 'border-blue-700 text-[#233B63] font-bold'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Evacuation Centers ({evacuationCenters.length})
            </button>
          </div>

          <div className="flex items-center justify-end gap-1.5 pb-2.5 md:pb-0 px-1.5 md:px-0 shrink-0">
            <label
              htmlFor="drrm-sort-by"
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 whitespace-nowrap"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
              <span>Sort by:</span>
            </label>
            {activeTab === 'relief' ? (
              <>
                <select
                  id="drrm-sort-by"
                  value={reliefSortBy}
                  onChange={(e) => handleReliefSortChange(e.target.value as typeof reliefSortBy)}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500 cursor-pointer"
                >
                  <option value="distributedAt">Date Distributed</option>
                  <option value="eventName">Calamity / Event</option>
                  <option value="recipientName">Recipient</option>
                  <option value="purok">Purok</option>
                </select>
                <button
                  type="button"
                  onClick={() => setReliefSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                  aria-label={reliefSortDir === 'asc' ? 'Sort descending' : 'Sort ascending'}
                  title={reliefSortDir === 'asc' ? 'Ascending (click to reverse)' : 'Descending (click to reverse)'}
                  className="p-1.5 bg-[#F4F7FB] hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-xl transition-colors cursor-pointer shrink-0"
                >
                  {reliefSortDir === 'asc' ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />}
                </button>
              </>
            ) : (
              <>
                <select
                  id="drrm-sort-by"
                  value={evacSortBy}
                  onChange={(e) => handleEvacSortChange(e.target.value as typeof evacSortBy)}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500 cursor-pointer"
                >
                  <option value="name">Center Name</option>
                  <option value="status">Status</option>
                  <option value="occupancy">Occupancy</option>
                  <option value="capacity">Capacity</option>
                </select>
                <button
                  type="button"
                  onClick={() => setEvacSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                  aria-label={evacSortDir === 'asc' ? 'Sort descending' : 'Sort ascending'}
                  title={evacSortDir === 'asc' ? 'Ascending (click to reverse)' : 'Descending (click to reverse)'}
                  className="p-1.5 bg-[#F4F7FB] hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-xl transition-colors cursor-pointer shrink-0"
                >
                  {evacSortDir === 'asc' ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Tab 1: Relief Distribution */}
      {activeTab === 'relief' && (
        <>
          {/* Mobile-only Relief List: Calamity/Event & Recipient only, clickable, zero horizontal scroll */}
          <div className="md:hidden bg-white rounded-b-2xl border border-slate-200/80 overflow-hidden shadow-xs">
            <div className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] font-bold border-b border-slate-200 px-3.5 py-2.5 flex items-center gap-3">
              <span className="w-[52%] shrink-0">Calamity / Event</span>
              <span className="flex-1 min-w-0">Recipient</span>
            </div>
            <div className="divide-y divide-slate-100">
              {sortedReliefDistributions.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No relief distributions recorded.
                </div>
              ) : (
                sortedReliefDistributions.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setConfirmDeleteRelief(false);
                      setViewingReliefId(r.id);
                    }}
                    className="w-full text-left px-3.5 py-3 flex items-center gap-3 hover:bg-blue-50/50 active:bg-blue-50 transition-colors cursor-pointer"
                  >
                    <span className="w-[52%] shrink-0 text-xs font-bold text-[#233B63] break-words leading-snug">
                      {r.eventName}
                    </span>
                    <span className="flex-1 min-w-0 text-xs font-semibold text-slate-800 break-words leading-snug">
                      {r.recipientName}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Desktop Relief Table (unchanged on md+) */}
          <div className="hidden md:block bg-white rounded-b-2xl border border-slate-200/80 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] border-b border-slate-200">
                  <tr>
                    <th className="p-3.5">Calamity / Event</th>
                    <th className="p-3.5">Household ID</th>
                    <th className="p-3.5">Recipient (Head of Family)</th>
                    <th className="p-3.5">Purok</th>
                    <th className="p-3.5">Package Details</th>
                    <th className="p-3.5">Distributed Date &amp; Time</th>
                    <th className="p-3.5">Officer</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedReliefDistributions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-400">
                        No relief distributions recorded.
                      </td>
                    </tr>
                  ) : (
                    sortedReliefDistributions.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-3.5 font-bold text-[#233B63]">{r.eventName}</td>
                        <td className="p-3.5 font-mono text-slate-600">{r.householdId}</td>
                        <td className="p-3.5 font-semibold text-slate-800">{r.recipientName}</td>
                        <td className="p-3.5 text-slate-700">{r.purok}</td>
                        <td className="p-3.5 text-slate-700 font-medium">{r.packageType}</td>
                        <td className="p-3.5 text-slate-500 whitespace-nowrap">{r.distributedAt}</td>
                        <td className="p-3.5 text-slate-500">{r.distributedBy}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Tab 2: Evacuation Centers */}
      {activeTab === 'evacuation' && (
        sortedEvacuationCenters.length === 0 ? (
          <div className="bg-white rounded-b-2xl border border-slate-200/80 p-10 text-center space-y-3 shadow-xs">
            <div className="w-11 h-11 mx-auto rounded-xl bg-[#E5EFFB] border border-[#C7DCF8] text-[#233B63] flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-[#233B63]">No Evacuation Centers Registered</h3>
              <p className="text-xs text-slate-500">
                Add designated barangay evacuation centers to monitor capacity, occupancy, and readiness.
              </p>
            </div>
            {canAddRecords && (
              <button
                type="button"
                onClick={openAddEvacModal}
                className="px-4 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Evacuation Center
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sortedEvacuationCenters.map((e) => (
              <div key={e.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
                <div className="flex justify-between items-start gap-2">
                  <div className="min-w-0">
                    <h3 className="font-bold text-[#233B63] text-sm break-words">{e.name}</h3>
                    <div className="text-xs text-slate-500 break-words">{e.location}</div>
                  </div>
                  <select
                    value={e.status}
                    onChange={(ev) =>
                      updateEvacuationCenter(e.id, {
                        status: ev.target.value as EvacuationCenter['status'],
                      })
                    }
                    aria-label={`Change status for ${e.name}`}
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer focus:outline-blue-500 ${getEvacStatusClass(e.status)}`}
                  >
                    <option value="Standby">Standby</option>
                    <option value="Active">Active</option>
                    <option value="Full">Full</option>
                  </select>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl flex justify-between text-xs gap-2">
                  <div>
                    <span className="text-slate-400 block text-[11px]">Capacity:</span>
                    <strong className="text-slate-800 tabular-nums">{e.capacityPersons} persons</strong>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400 block text-[11px]">Current Occupancy:</span>
                    <strong className="text-slate-800 tabular-nums">{e.currentOccupancy} evacuees</strong>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div className="text-[11px] text-slate-500 truncate">
                    Contact: {e.contactPerson || 'Not specified'}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {canDeleteRecords && confirmDeleteEvacId === e.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteEvacId(null)}
                          className="px-2 py-1 bg-white border border-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            deleteEvacuationCenter(e.id);
                            setConfirmDeleteEvacId(null);
                          }}
                          className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          Confirm
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditEvacModal(e)}
                          aria-label={`Edit ${e.name}`}
                          title="Edit Evacuation Center"
                          className="w-7 h-7 rounded-lg bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] inline-flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {canDeleteRecords && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteEvacId(e.id)}
                            aria-label={`Delete ${e.name}`}
                            title="Delete Evacuation Center"
                            className="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 inline-flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* VIEW RELIEF DISTRIBUTION COMPLETE DETAILS MODAL */}
      {activeViewingRelief && (
        <div
          onClick={() => {
            setConfirmDeleteRelief(false);
            setViewingReliefId(null);
          }}
          className="fixed inset-0 z-[80] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            {/* Header */}
            <div className="p-4 border-b border-slate-100 bg-[#F4F7FB] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white border border-[#C7DCF8] flex items-center justify-center text-blue-700 shrink-0">
                  <Gift className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#233B63] break-words leading-snug">
                    {activeViewingRelief.eventName}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span className="font-mono text-[11px] font-semibold text-blue-800 bg-blue-100 px-1.5 py-0.5 rounded">
                      {activeViewingRelief.householdId}
                    </span>
                    <span className="text-[11px] text-slate-500">{activeViewingRelief.purok}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteRelief(false);
                  setViewingReliefId(null);
                }}
                aria-label="Close relief details"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 overflow-y-auto space-y-3.5 text-xs text-slate-700 flex-1">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-400 block">Calamity / Relief Event:</span>
                  <strong className="text-[#233B63]">{activeViewingRelief.eventName}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Recipient (Head of Family):</span>
                  <strong className="text-slate-800">{activeViewingRelief.recipientName}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Household ID:</span>
                  <strong className="font-mono text-slate-800">{activeViewingRelief.householdId}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Purok / Zone:</span>
                  <strong className="text-slate-800">{activeViewingRelief.purok}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Distributed Date &amp; Time:</span>
                  <strong className="text-slate-800">{activeViewingRelief.distributedAt}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-400 block">Package Details:</span>
                  <strong className="text-slate-800">{activeViewingRelief.packageType}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-400 block">Distributing Officer:</span>
                  <strong className="text-slate-800">{activeViewingRelief.distributedBy}</strong>
                </div>
              </div>
            </div>

            {/* Footer: Small Pencil (edit) & Trash Can (delete) icon buttons */}
            <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs shrink-0">
              <span className="text-slate-400 font-mono truncate">{activeViewingRelief.householdId}</span>

              <div className="flex items-center gap-2">
                {canDeleteRecords && confirmDeleteRelief ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-rose-700">Delete?</span>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteRelief(false)}
                      className="px-2.5 py-1 bg-white border border-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteReliefDistribution(activeViewingRelief.id);
                        setConfirmDeleteRelief(false);
                        setViewingReliefId(null);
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
                      onClick={() => openEditReliefModal(activeViewingRelief)}
                      aria-label="Edit relief distribution"
                      title="Edit"
                      className="w-8 h-8 rounded-lg bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] inline-flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {canDeleteRecords && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteRelief(true)}
                        aria-label="Delete relief distribution"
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

      {/* HARD STOP MODAL (Anti-Duplicate Relief) */}
      {hardStopError && (
        <div className="fixed inset-0 z-[95] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border-2 border-rose-400 w-full max-w-lg max-h-[90dvh] overflow-y-auto p-5 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-rose-900">{hardStopError.title}</h3>
                  <div className="text-[11px] font-semibold text-rose-600 uppercase tracking-wider mt-0.5">
                    Equity &amp; Anti-Duplicate Distribution Safeguard
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHardStopError(null)}
                aria-label="Close safeguard alert"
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
              <span className="font-bold text-slate-800 block">Recommended Action:</span>
              <p className="text-slate-600">{hardStopError.action}</p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setHardStopError(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Acknowledge &amp; Return
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ISSUE / EDIT RELIEF MODAL */}
      {showDistributeModal && (
        <div className="fixed inset-0 z-[90] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-100 bg-[#F4F7FB] flex items-center justify-between gap-2 shrink-0">
              <h3 className="text-sm font-bold text-[#233B63]">
                {editingRelief
                  ? 'Edit Relief Goods Distribution'
                  : 'Record Relief Goods Distribution'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingRelief(null);
                  setShowDistributeModal(false);
                }}
                aria-label="Close relief form"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCommitDistribution} className="p-4 md:p-5 overflow-y-auto space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Calamity / Relief Operation Program *</label>
                <input
                  type="text"
                  required
                  value={eventName}
                  onChange={(e) => setEventName(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Package Type &amp; Composition *</label>
                <input
                  type="text"
                  required
                  value={packageType}
                  onChange={(e) => setPackageType(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Select Beneficiary Household (RBI Linked) *</label>
                <select
                  required={!editingRelief}
                  value={selectedHhId}
                  onChange={(e) => setSelectedHhId(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                >
                  <option value="">-- Choose Household --</option>
                  {households.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.householdNumber}: {h.headName} ({h.purok})
                    </option>
                  ))}
                </select>
                {selectedHousehold && (
                  <div className="p-2.5 bg-blue-50 rounded-lg mt-1 text-[11px] text-blue-900">
                    Recipient: <strong>{selectedHousehold.headName}</strong> · Address: {selectedHousehold.address}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setEditingRelief(null);
                    setShowDistributeModal(false);
                  }}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!editingRelief && !selectedHhId}
                  className="px-4 py-1.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white font-semibold rounded-lg cursor-pointer"
                >
                  {editingRelief ? 'Save Changes' : 'Confirm & Record Distribution'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT EVACUATION CENTER MODAL */}
      {showEvacModal && (
        <div className="fixed inset-0 z-[90] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 border-b border-slate-100 bg-[#F4F7FB] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-white border border-[#C7DCF8] text-[#233B63] flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-[#233B63]">
                  {editingEvacCenter ? 'Edit Evacuation Center' : 'Add Evacuation Center'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingEvacCenter(null);
                  setShowEvacModal(false);
                }}
                aria-label="Close evacuation center form"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEvacuationCenter} className="p-4 md:p-5 overflow-y-auto space-y-3.5 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Evacuation Center Name *</label>
                <input
                  type="text"
                  required
                  value={evacName}
                  onChange={(e) => setEvacName(e.target.value)}
                  placeholder="e.g., Barangay Covered Court / Elementary School"
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Location / Address *</label>
                <input
                  type="text"
                  required
                  value={evacLocation}
                  onChange={(e) => setEvacLocation(e.target.value)}
                  placeholder="Street / Purok / Landmark"
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Capacity (Persons) *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={evacCapacity}
                    onChange={(e) => setEvacCapacity(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Current Occupancy</label>
                  <input
                    type="number"
                    min={0}
                    value={evacOccupancy}
                    onChange={(e) => setEvacOccupancy(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Status</label>
                  <select
                    value={evacStatus}
                    onChange={(e) => setEvacStatus(e.target.value as EvacuationCenter['status'])}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="Standby">Standby</option>
                    <option value="Active">Active</option>
                    <option value="Full">Full</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Contact Person / Camp Manager *</label>
                <input
                  type="text"
                  required
                  value={evacContactPerson}
                  onChange={(e) => setEvacContactPerson(e.target.value)}
                  placeholder="Name & mobile number of assigned BDRRMC officer"
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setEditingEvacCenter(null);
                    setShowEvacModal(false);
                  }}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white font-semibold rounded-lg cursor-pointer"
                >
                  {editingEvacCenter ? 'Save Changes' : 'Save Evacuation Center'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
