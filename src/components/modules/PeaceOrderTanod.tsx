import React, { useMemo, useState } from 'react';
import { Radio, Plus, X, Trash2, Pencil, Eye, CheckCircle2, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import { TanodDispatch } from '../../types/bpms.ts';

export const PeaceOrderTanod: React.FC = () => {
  const {
    dispatches,
    addDispatch,
    updateDispatch,
    updateDispatchStatus,
    deleteDispatch,
    currentTenant,
    canAddRecords,
    canDeleteRecords,
  } = useBPMS();

  const [sortBy, setSortBy] = useState<'dateTime' | 'dispatchNumber' | 'purok' | 'teamLeader' | 'purpose' | 'status'>('dateTime');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [showAddModal, setShowAddModal] = useState(false);
  const [viewingDispatchId, setViewingDispatchId] = useState<string | null>(null);
  const [editingDispatch, setEditingDispatch] = useState<TanodDispatch | null>(null);
  const [confirmDeleteDispatch, setConfirmDeleteDispatch] = useState(false);

  // Dispatch Form State (shared for Add & Edit)
  const [dispatchNumber, setDispatchNumber] = useState(`DSP-${Date.now().toString().slice(-4)}`);
  const [purok, setPurok] = useState(currentTenant.puroks[0] || '');
  const [teamLeader, setTeamLeader] = useState('');
  const [members, setMembers] = useState('');
  const [purpose, setPurpose] = useState('');
  const [status, setStatus] = useState<TanodDispatch['status']>('Ongoing');
  const [remarks, setRemarks] = useState('');

  const activeViewingDispatch = viewingDispatchId
    ? dispatches.find((d) => d.id === viewingDispatchId) || null
    : null;

  const openAddDispatchModal = () => {
    setEditingDispatch(null);
    setDispatchNumber(`DSP-${Date.now().toString().slice(-4)}`);
    setPurok(currentTenant.puroks[0] || '');
    setTeamLeader('');
    setMembers('');
    setPurpose('');
    setStatus('Ongoing');
    setRemarks('');
    setShowAddModal(true);
  };

  const openEditDispatchModal = (d: TanodDispatch) => {
    setEditingDispatch(d);
    setDispatchNumber(d.dispatchNumber);
    setPurok(d.purok);
    setTeamLeader(d.teamLeader);
    setMembers(d.members.join(', '));
    setPurpose(d.purpose);
    setStatus(d.status);
    setRemarks(d.remarks || '');
    setShowAddModal(true);
  };

  const handleSaveDispatch = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedMembers = members
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean);

    if (editingDispatch) {
      updateDispatch(editingDispatch.id, {
        purok,
        teamLeader: teamLeader.trim(),
        members: parsedMembers,
        purpose: purpose as TanodDispatch['purpose'],
        status,
        remarks: remarks.trim(),
      });
      setEditingDispatch(null);
      setShowAddModal(false);
      return;
    }

    addDispatch({
      dispatchNumber,
      purok,
      teamLeader: teamLeader.trim(),
      members: parsedMembers,
      purpose: purpose as TanodDispatch['purpose'],
      status: 'Ongoing',
      remarks: remarks.trim(),
    });
    setShowAddModal(false);
  };

  const handleSortByChange = (value: typeof sortBy) => {
    setSortBy(value);
    setSortDir(value === 'dateTime' ? 'desc' : 'asc');
  };

  const sortedDispatches = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...dispatches].sort((a, b) => {
      let cmp = 0;
      switch (sortBy) {
        case 'dateTime': {
          const timeA = Date.parse(a.dateTime || '');
          const timeB = Date.parse(b.dateTime || '');
          cmp =
            !Number.isNaN(timeA) && !Number.isNaN(timeB)
              ? timeA - timeB
              : (a.dateTime || '').localeCompare(b.dateTime || '');
          break;
        }
        case 'dispatchNumber':
          cmp = (a.dispatchNumber || '').localeCompare(b.dispatchNumber || '', undefined, {
            numeric: true,
            sensitivity: 'base',
          });
          break;
        case 'purok':
          cmp = (a.purok || '').localeCompare(b.purok || '', undefined, {
            numeric: true,
            sensitivity: 'base',
          });
          break;
        case 'teamLeader':
          cmp = (a.teamLeader || '').localeCompare(b.teamLeader || '', undefined, {
            sensitivity: 'base',
          });
          break;
        case 'purpose':
          cmp = (a.purpose || '').localeCompare(b.purpose || '', undefined, {
            sensitivity: 'base',
          });
          break;
        case 'status':
          cmp = (a.status || '').localeCompare(b.status || '', undefined, {
            sensitivity: 'base',
          });
          break;
      }
      return cmp * dir;
    });
  }, [dispatches, sortBy, sortDir]);

  const getDispatchStatusClass = (s: TanodDispatch['status']) => {
    if (s === 'Closed') return 'bg-slate-200/80 text-slate-800 border border-slate-300';
    if (s === 'Completed') return 'bg-[#DDF3EC] text-teal-800 border border-[#BBE7D7]';
    if (s === 'Escalated to PNP') return 'bg-rose-100 text-rose-800 border border-rose-200';
    return 'bg-[#FFF2CE] text-amber-800 border border-[#FEE398]';
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Barangay Peace &amp; Order Council (BPOC)</span>
          </div>
          <h2 className="text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5">
            Peace &amp; Order, Tanod &amp; Incident Dispatch
          </h2>
        </div>
        {canAddRecords && (
          <button
            onClick={openAddDispatchModal}
            className="px-3.5 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" /> Record New Incident / Dispatch
          </button>
        )}
      </div>

      {/* Sort Toolbar */}
      <div className="bg-white px-3.5 py-2.5 rounded-2xl border border-slate-200/80 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500">
          {sortedDispatches.length} Dispatch {sortedDispatches.length === 1 ? 'Record' : 'Records'}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <label
            htmlFor="tanod-sort-by"
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 whitespace-nowrap"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
            <span>Sort by:</span>
          </label>
          <select
            id="tanod-sort-by"
            value={sortBy}
            onChange={(e) => handleSortByChange(e.target.value as typeof sortBy)}
            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500 cursor-pointer"
          >
            <option value="dateTime">Date &amp; Time</option>
            <option value="dispatchNumber">Dispatch #</option>
            <option value="purok">Purok</option>
            <option value="teamLeader">Team Leader</option>
            <option value="purpose">Mission Purpose</option>
            <option value="status">Status</option>
          </select>
          <button
            type="button"
            onClick={() => setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
            aria-label={sortDir === 'asc' ? 'Sort descending' : 'Sort ascending'}
            title={sortDir === 'asc' ? 'Ascending (click to reverse)' : 'Descending (click to reverse)'}
            className="p-1.5 bg-[#F4F7FB] hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-xl transition-colors cursor-pointer shrink-0"
          >
            {sortDir === 'asc' ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Mobile-only Dispatches List: Dispatch # & Team Leader & Members only, clickable, zero horizontal scroll */}
      <div className="md:hidden bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] font-bold border-b border-slate-200 px-3.5 py-2.5 flex items-center gap-3">
          <span className="w-[108px] shrink-0">Dispatch #</span>
          <span className="flex-1 min-w-0">Team Leader &amp; Members</span>
        </div>
        <div className="divide-y divide-slate-100">
          {sortedDispatches.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No Tanod dispatch records found.
            </div>
          ) : (
            sortedDispatches.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  setConfirmDeleteDispatch(false);
                  setViewingDispatchId(d.id);
                }}
                className="w-full text-left px-3.5 py-3 flex items-start gap-3 hover:bg-blue-50/50 active:bg-blue-50 transition-colors cursor-pointer"
              >
                <span className="w-[108px] shrink-0 font-mono text-xs font-bold text-slate-800 whitespace-nowrap pt-0.5">
                  {d.dispatchNumber}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-[#233B63] break-words leading-snug">
                    {d.teamLeader}
                  </div>
                  {d.members.length > 0 && (
                    <div className="text-[11px] text-slate-500 break-words leading-snug mt-0.5">
                      {d.members.join(', ')}
                    </div>
                  )}
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Desktop Dispatches Table (unchanged on md+) */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="p-3.5">Dispatch #</th>
                <th className="p-3.5">Date &amp; Time</th>
                <th className="p-3.5">Assigned Sector / Purok</th>
                <th className="p-3.5">Team Leader &amp; Members</th>
                <th className="p-3.5">Mission Purpose</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Field Remarks</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedDispatches.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-400">
                    No Tanod dispatch records found.
                  </td>
                </tr>
              ) : (
                sortedDispatches.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-3.5 font-mono font-bold text-slate-800">{d.dispatchNumber}</td>
                    <td className="p-3.5 text-slate-500 whitespace-nowrap">{d.dateTime}</td>
                    <td className="p-3.5 font-semibold text-[#233B63]">{d.purok}</td>
                    <td className="p-3.5">
                      <div className="font-bold text-slate-800">{d.teamLeader}</div>
                      <div className="text-[11px] text-slate-400">{d.members.join(', ')}</div>
                    </td>
                    <td className="p-3.5 font-medium text-slate-700">{d.purpose}</td>
                    <td className="p-3.5">
                      <select
                        value={d.status}
                        onChange={(e) =>
                          updateDispatchStatus(d.id, e.target.value as TanodDispatch['status'])
                        }
                        aria-label={`Change status for dispatch ${d.dispatchNumber}`}
                        className={`px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer focus:outline-blue-500 ${getDispatchStatusClass(d.status)}`}
                      >
                        <option value="Ongoing">Ongoing</option>
                        <option value="Closed">Closed</option>
                        <option value="Completed">Completed</option>
                        <option value="Escalated to PNP">Escalated to PNP</option>
                      </select>
                    </td>
                    <td className="p-3.5 text-slate-600 max-w-xs">{d.remarks}</td>
                    <td className="p-3.5 text-right whitespace-nowrap space-x-1.5">
                      {d.status === 'Ongoing' && (
                        <button
                          type="button"
                          onClick={() => updateDispatchStatus(d.id, 'Closed')}
                          className="px-2.5 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 shadow-2xs cursor-pointer transition-colors"
                          title="Mark dispatch as Closed"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Close
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteDispatch(false);
                          setViewingDispatchId(d.id);
                        }}
                        className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 shadow-2xs cursor-pointer transition-colors"
                        title="View or Edit Dispatch Details"
                      >
                        <Eye className="w-3 h-3" /> Details
                      </button>
                      {canDeleteRecords && (
                        <button
                          type="button"
                          onClick={() => deleteDispatch(d.id)}
                          className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer transition-colors align-middle"
                          title="Delete Dispatch Record"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* VIEW COMPLETE DISPATCH DETAILS MODAL */}
      {activeViewingDispatch && (
        <div
          onClick={() => {
            setConfirmDeleteDispatch(false);
            setViewingDispatchId(null);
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
                <div className="w-9 h-9 rounded-xl bg-white border border-[#C7DCF8] flex items-center justify-center text-[#233B63] shrink-0">
                  <Radio className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#233B63] break-words leading-snug">
                    {activeViewingDispatch.purpose}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span className="font-mono text-[11px] font-semibold text-blue-800 bg-blue-100 px-1.5 py-0.5 rounded">
                      {activeViewingDispatch.dispatchNumber}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${getDispatchStatusClass(activeViewingDispatch.status)}`}
                    >
                      {activeViewingDispatch.status}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteDispatch(false);
                  setViewingDispatchId(null);
                }}
                aria-label="Close dispatch details"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 overflow-y-auto space-y-3.5 text-xs text-slate-700 flex-1">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                <div>
                  <span className="text-[11px] text-slate-400 block">Date &amp; Time:</span>
                  <strong className="text-slate-800">{activeViewingDispatch.dateTime}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Assigned Sector / Purok:</span>
                  <strong className="text-[#233B63]">{activeViewingDispatch.purok}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-400 block">Team Leader:</span>
                  <strong className="text-[#233B63]">{activeViewingDispatch.teamLeader}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-400 block">Patrol Members:</span>
                  <strong className="text-slate-800">
                    {activeViewingDispatch.members.length > 0
                      ? activeViewingDispatch.members.join(', ')
                      : 'None listed'}
                  </strong>
                </div>
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-400 block">Mission Purpose:</span>
                  <strong className="text-slate-800">{activeViewingDispatch.purpose}</strong>
                </div>
              </div>

              <div>
                <span className="font-bold text-slate-700 block mb-1">Field Remarks:</span>
                <div className="p-3 bg-white border border-slate-200 rounded-xl text-slate-700 leading-relaxed">
                  {activeViewingDispatch.remarks || 'No field remarks recorded.'}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-[#F4F7FB] rounded-xl border border-slate-200/80">
                <span className="text-[11px] font-semibold text-slate-600">Dispatch Status:</span>
                <div className="flex items-center gap-2">
                  <select
                    value={activeViewingDispatch.status}
                    onChange={(e) =>
                      updateDispatchStatus(
                        activeViewingDispatch.id,
                        e.target.value as TanodDispatch['status']
                      )
                    }
                    className="px-2.5 py-1 text-xs bg-white border border-slate-200 rounded-lg font-semibold text-slate-700 focus:outline-blue-500 cursor-pointer"
                  >
                    <option value="Ongoing">Ongoing</option>
                    <option value="Closed">Closed</option>
                    <option value="Completed">Completed</option>
                    <option value="Escalated to PNP">Escalated to PNP</option>
                  </select>
                  {activeViewingDispatch.status === 'Ongoing' && (
                    <button
                      type="button"
                      onClick={() => updateDispatchStatus(activeViewingDispatch.id, 'Closed')}
                      className="px-2.5 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Close
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Footer: Small Pencil (edit) & Trash Can (delete) icon buttons */}
            <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs shrink-0">
              <span className="text-slate-400 font-mono truncate">{activeViewingDispatch.dispatchNumber}</span>

              <div className="flex items-center gap-2">
                {canDeleteRecords && confirmDeleteDispatch ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-rose-700">Delete?</span>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteDispatch(false)}
                      className="px-2.5 py-1 bg-white border border-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteDispatch(activeViewingDispatch.id);
                        setConfirmDeleteDispatch(false);
                        setViewingDispatchId(null);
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
                      onClick={() => openEditDispatchModal(activeViewingDispatch)}
                      aria-label="Edit dispatch record"
                      title="Edit"
                      className="w-8 h-8 rounded-lg bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] inline-flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {canDeleteRecords && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteDispatch(true)}
                        aria-label="Delete dispatch record"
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

      {/* ADD / EDIT DISPATCH MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-[90] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50 shrink-0">
              <h3 className="text-sm font-bold text-[#233B63]">
                {editingDispatch
                  ? `Edit Dispatch (${editingDispatch.dispatchNumber})`
                  : 'Record New Incident Dispatch'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingDispatch(null);
                  setShowAddModal(false);
                }}
                aria-label="Close dispatch form"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveDispatch} className="p-4 md:p-5 overflow-y-auto space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Dispatch #</label>
                  <input type="text" readOnly value={dispatchNumber} className="w-full p-2 border border-slate-300 rounded-xl bg-slate-50 font-mono" />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Assigned Purok</label>
                  <select value={purok} onChange={(e) => setPurok(e.target.value)} className="w-full p-2 border border-slate-300 rounded-xl focus:outline-blue-500">
                    {!currentTenant.puroks.includes(purok) && purok && (
                      <option value={purok}>{purok}</option>
                    )}
                    {currentTenant.puroks.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Team Leader *</label>
                <input required type="text" value={teamLeader} onChange={(e) => setTeamLeader(e.target.value)} className="w-full p-2 border border-slate-300 rounded-xl focus:outline-blue-500" />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Members (comma separated) *</label>
                <input required type="text" value={members} onChange={(e) => setMembers(e.target.value)} className="w-full p-2 border border-slate-300 rounded-xl focus:outline-blue-500" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Mission Purpose *</label>
                  <select required value={purpose} onChange={(e) => setPurpose(e.target.value)} className="w-full p-2 border border-slate-300 rounded-xl focus:outline-blue-500">
                    <option value="">Select Purpose</option>
                    <option value="Roving Patrol">Roving Patrol</option>
                    <option value="Noise Response">Noise Response</option>
                    <option value="Curfew Enforcement">Curfew Enforcement</option>
                    <option value="Traffic Assistance">Traffic Assistance</option>
                    <option value="Emergency Assistance">Emergency Assistance</option>
                  </select>
                </div>
                {editingDispatch && (
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Status</label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as TanodDispatch['status'])}
                      className="w-full p-2 border border-slate-300 rounded-xl focus:outline-blue-500"
                    >
                      <option value="Ongoing">Ongoing</option>
                      <option value="Closed">Closed</option>
                      <option value="Completed">Completed</option>
                      <option value="Escalated to PNP">Escalated to PNP</option>
                    </select>
                  </div>
                )}
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Remarks</label>
                <textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} className="w-full p-2 border border-slate-300 rounded-xl focus:outline-blue-500" />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setEditingDispatch(null);
                    setShowAddModal(false);
                  }}
                  className="px-3 py-1.5 border border-slate-300 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-1.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white font-semibold rounded-xl cursor-pointer">
                  {editingDispatch ? 'Save Changes' : 'Save Dispatch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
