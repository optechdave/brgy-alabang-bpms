import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  Plus,
  Search,
  Scale,
  Eye,
  X,
  Pencil,
  Trash2,
  CheckCircle2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import { BlotterIncident } from '../../types/bpms.ts';
import { ResidentSearchSelect } from '../common/ResidentSearchSelect.tsx';

export const BlotterIncidents: React.FC = () => {
  const {
    blotter,
    residents,
    addBlotter,
    updateBlotter,
    deleteBlotter,
    elevateBlotterToLupon,
    setActiveModule,
    currentUser,
    canAddRecords,
    canDeleteRecords,
  } = useBPMS();

  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'entryNumber' | 'complainant' | 'category' | 'status'>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [showAddModal, setShowAddModal] = useState(false);
  const [viewingBlotterId, setViewingBlotterId] = useState<string | null>(null);
  const [editingBlotter, setEditingBlotter] = useState<BlotterIncident | null>(null);
  const [confirmDeleteBlotter, setConfirmDeleteBlotter] = useState(false);

  // Form State (shared for Add & Edit)
  const [complainantName, setComplainantName] = useState('');
  const [complainantResidentId, setComplainantResidentId] = useState('');
  const [complainantContact, setComplainantContact] = useState('');
  const [respondentName, setRespondentName] = useState('');
  const [respondentAddress, setRespondentAddress] = useState('');
  const [incidentType, setIncidentType] = useState<BlotterIncident['incidentType']>('Neighborhood Dispute');
  const [incidentLocation, setIncidentLocation] = useState('');
  const [incidentDateTime, setIncidentDateTime] = useState('');
  const [narrative, setNarrative] = useState('');
  const [actionTaken, setActionTaken] = useState('Intake blotter entry recorded; parties requested to mediate.');
  const [editStatus, setEditStatus] = useState<BlotterIncident['status']>('intake');

  const activeViewingBlotter = viewingBlotterId
    ? blotter.find((b) => b.id === viewingBlotterId) || null
    : null;

  const openAddBlotterModal = () => {
    setEditingBlotter(null);
    setComplainantName('');
    setComplainantResidentId('');
    setComplainantContact('');
    setRespondentName('');
    setRespondentAddress('');
    setIncidentType('Neighborhood Dispute');
    setIncidentLocation('');
    setIncidentDateTime('');
    setNarrative('');
    setActionTaken('Intake blotter entry recorded; parties requested to mediate.');
    setEditStatus('intake');
    setShowAddModal(true);
  };

  const openEditBlotterModal = (b: BlotterIncident) => {
    setEditingBlotter(b);
    setComplainantName(b.complainantName);
    setComplainantResidentId(b.complainantResidentId || '');
    setComplainantContact(b.complainantContact || '');
    setRespondentName(b.respondentName);
    setRespondentAddress(b.respondentAddress || '');
    setIncidentType(b.incidentType);
    setIncidentLocation(b.incidentLocation);
    setIncidentDateTime(b.incidentDateTime);
    setNarrative(b.narrative);
    setActionTaken(b.actionTaken);
    setEditStatus(b.status);
    setShowAddModal(true);
  };

  const handleSelectComplainant = (id: string) => {
    setComplainantResidentId(id);
    const r = residents.find((res) => res.id === id);
    if (r) {
      setComplainantName(`${r.firstName} ${r.lastName}`);
      setComplainantContact(r.contactNumber);
    }
  };

  const handleSaveBlotter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!complainantName.trim() || !respondentName.trim() || !narrative.trim()) return;

    if (editingBlotter) {
      updateBlotter(editingBlotter.id, {
        complainantName: complainantName.trim(),
        complainantResidentId: complainantResidentId || undefined,
        complainantContact: complainantContact.trim(),
        respondentName: respondentName.trim(),
        respondentAddress: respondentAddress.trim(),
        incidentType,
        incidentLocation: incidentLocation.trim(),
        incidentDateTime: incidentDateTime || editingBlotter.incidentDateTime,
        narrative: narrative.trim(),
        actionTaken: actionTaken.trim(),
        status: editStatus,
      });
      setEditingBlotter(null);
      setShowAddModal(false);
      return;
    }

    addBlotter({
      entryNumber: '', // auto generated
      dateTimeReported: new Date().toISOString().replace('T', ' ').substring(0, 16),
      complainantName: complainantName.trim(),
      complainantResidentId: complainantResidentId || undefined,
      complainantContact: complainantContact.trim(),
      respondentName: respondentName.trim(),
      respondentAddress: respondentAddress.trim(),
      incidentType,
      incidentLocation: incidentLocation.trim(),
      incidentDateTime: incidentDateTime || new Date().toISOString().replace('T', ' ').substring(0, 16),
      narrative: narrative.trim(),
      recordedBy: currentUser.name,
      actionTaken: actionTaken.trim(),
    });

    setShowAddModal(false);
  };

  const handleElevateToLupon = (b: BlotterIncident) => {
    elevateBlotterToLupon(b.id);
    setViewingBlotterId(null);
    setActiveModule('lupon');
  };

  const handleSortByChange = (value: typeof sortBy) => {
    setSortBy(value);
    setSortDir(value === 'date' ? 'desc' : 'asc');
  };

  const filteredBlotter = useMemo(() => {
    const q = search.toLowerCase();
    const matched = blotter.filter((b) => {
      return (
        (b.entryNumber || '').toLowerCase().includes(q) ||
        (b.complainantName || '').toLowerCase().includes(q) ||
        (b.respondentName || '').toLowerCase().includes(q) ||
        (b.incidentType || '').toLowerCase().includes(q)
      );
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    return [...matched].sort((a, b) => {
      let cmp = 0;
      switch (sortBy) {
        case 'date': {
          const timeA = Date.parse(a.dateTimeReported || '');
          const timeB = Date.parse(b.dateTimeReported || '');
          cmp =
            !Number.isNaN(timeA) && !Number.isNaN(timeB)
              ? timeA - timeB
              : (a.dateTimeReported || '').localeCompare(b.dateTimeReported || '');
          break;
        }
        case 'entryNumber':
          cmp = (a.entryNumber || '').localeCompare(b.entryNumber || '', undefined, {
            numeric: true,
            sensitivity: 'base',
          });
          break;
        case 'complainant':
          cmp = (a.complainantName || '').localeCompare(b.complainantName || '', undefined, {
            sensitivity: 'base',
          });
          break;
        case 'category':
          cmp = (a.incidentType || '').localeCompare(b.incidentType || '', undefined, {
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
  }, [blotter, search, sortBy, sortDir]);

  const getStatusBadgeClass = (status: BlotterIncident['status']) => {
    if (status === 'referred_to_lupon') return 'bg-purple-100 text-purple-900 border border-purple-200';
    if (status === 'in_investigation') return 'bg-amber-100 text-amber-900 border border-amber-200';
    if (status === 'settled') return 'bg-[#DDF3EC] text-teal-800 border border-[#BBE7D7]';
    if (status === 'referred_to_police') return 'bg-rose-100 text-rose-800 border border-rose-200';
    if (status === 'closed') return 'bg-slate-200/80 text-slate-800 border border-slate-300';
    return 'bg-slate-100 text-slate-700 border border-slate-200';
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Public Order &amp; Incident Desk</span>
          </div>
          <h2 className="text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5">
            Blotter &amp; Incident Record Management
          </h2>
        </div>

        {canAddRecords && (
          <button
            onClick={openAddBlotterModal}
            className="px-3.5 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Record New Incident
          </button>
        )}
      </div>

      {/* Search & Sort */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1 min-w-0">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search blotter entry #, complainant, respondent, violation..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <label
            htmlFor="blotter-sort-by"
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 whitespace-nowrap"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
            <span>Sort by:</span>
          </label>
          <select
            id="blotter-sort-by"
            value={sortBy}
            onChange={(e) => handleSortByChange(e.target.value as typeof sortBy)}
            className="flex-1 sm:flex-initial px-2.5 py-2 text-xs font-medium text-slate-700 bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500 cursor-pointer"
          >
            <option value="date">Date Reported</option>
            <option value="entryNumber">Blotter #</option>
            <option value="complainant">Complainant</option>
            <option value="category">Category</option>
            <option value="status">Status</option>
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

      {/* Mobile-only Blotter List: Blotter # & Complainant only, clickable, zero horizontal scroll */}
      <div className="md:hidden bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] font-bold border-b border-slate-200 px-3.5 py-2.5 flex items-center gap-3">
          <span className="w-[116px] shrink-0">Blotter #</span>
          <span className="flex-1 min-w-0">Complainant</span>
        </div>
        <div className="divide-y divide-slate-100">
          {filteredBlotter.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No blotter entries found.
            </div>
          ) : (
            filteredBlotter.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setConfirmDeleteBlotter(false);
                  setViewingBlotterId(b.id);
                }}
                className="w-full text-left px-3.5 py-3 flex items-center gap-3 hover:bg-rose-50/40 active:bg-rose-50 transition-colors cursor-pointer"
              >
                <span className="w-[116px] shrink-0 font-mono text-xs font-bold text-slate-800 whitespace-nowrap">
                  {b.entryNumber}
                </span>
                <span className="flex-1 min-w-0 text-xs font-bold text-[#233B63] break-words leading-snug">
                  {b.complainantName}
                </span>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Desktop Table (unchanged on md+) */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="p-3.5">Blotter #</th>
                <th className="p-3.5">Date &amp; Time</th>
                <th className="p-3.5">Category</th>
                <th className="p-3.5">Complainant vs Respondent</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredBlotter.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">
                    No blotter entries found.
                  </td>
                </tr>
              ) : (
                filteredBlotter.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-3.5 font-mono font-bold text-slate-800">{b.entryNumber}</td>
                    <td className="p-3.5 text-slate-500 whitespace-nowrap">{b.dateTimeReported}</td>
                    <td className="p-3.5">
                      <span className="font-semibold text-rose-900">{b.incidentType}</span>
                      <div className="text-[11px] text-slate-400 truncate max-w-[150px]">{b.incidentLocation}</div>
                    </td>
                    <td className="p-3.5">
                      <div className="font-bold text-[#233B63]">{b.complainantName}</div>
                      <div className="text-[11px] text-slate-500">vs <span className="font-semibold text-slate-700">{b.respondentName}</span></div>
                    </td>
                    <td className="p-3.5">
                      <select
                        value={b.status}
                        onChange={(e) =>
                          updateBlotter(b.id, { status: e.target.value as BlotterIncident['status'] })
                        }
                        aria-label={`Change status for blotter ${b.entryNumber}`}
                        className={`px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer focus:outline-blue-500 ${getStatusBadgeClass(b.status)}`}
                      >
                        <option value="intake">Intake</option>
                        <option value="in_investigation">In Investigation</option>
                        <option value="referred_to_lupon">Referred to Lupon</option>
                        <option value="settled">Settled</option>
                        <option value="referred_to_police">Referred to Police</option>
                        <option value="closed">Closed</option>
                        <option value="dismissed">Dismissed</option>
                      </select>
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap space-x-1.5">
                      {b.status !== 'closed' && b.status !== 'settled' && b.status !== 'dismissed' && (
                        <button
                          type="button"
                          onClick={() => updateBlotter(b.id, { status: 'closed' })}
                          className="px-2.5 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1 shadow-2xs cursor-pointer"
                          title="Mark blotter incident as Closed"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Close
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setConfirmDeleteBlotter(false);
                          setViewingBlotterId(b.id);
                        }}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1 shadow-2xs cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> Details
                      </button>
                      {canAddRecords && b.status !== 'referred_to_lupon' && b.status !== 'closed' && (
                        <button
                          onClick={() => handleElevateToLupon(b)}
                          className="px-2.5 py-1 bg-purple-700 hover:bg-purple-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1 shadow-2xs cursor-pointer"
                          title="Transfer case to Lupon Tagapamayapa for conciliation under RA 7160"
                        >
                          <Scale className="w-3.5 h-3.5" /> Elevate to Lupon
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

      {/* VIEW COMPLETE BLOTTER DETAILS MODAL */}
      {activeViewingBlotter && (
        <div
          onClick={() => {
            setConfirmDeleteBlotter(false);
            setViewingBlotterId(null);
          }}
          className="fixed inset-0 z-[80] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            {/* Header */}
            <div className="p-4 border-b border-slate-100 bg-rose-50/60 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white border border-rose-200 flex items-center justify-center text-rose-700 shrink-0">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 break-words leading-snug">
                    {activeViewingBlotter.incidentType}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span className="font-mono text-[11px] font-semibold text-rose-800 bg-rose-100 px-1.5 py-0.5 rounded">
                      {activeViewingBlotter.entryNumber}
                    </span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold capitalize ${getStatusBadgeClass(activeViewingBlotter.status)}`}>
                      {activeViewingBlotter.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteBlotter(false);
                  setViewingBlotterId(null);
                }}
                aria-label="Close blotter details"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 overflow-y-auto space-y-3.5 text-xs text-slate-700 flex-1">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                <div>
                  <span className="text-[11px] text-slate-400 block">Complainant:</span>
                  <strong className="text-[#233B63]">{activeViewingBlotter.complainantName}</strong>
                  {activeViewingBlotter.complainantContact && (
                    <div className="text-[11px] text-slate-500">{activeViewingBlotter.complainantContact}</div>
                  )}
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Respondent:</span>
                  <strong className="text-slate-800">{activeViewingBlotter.respondentName}</strong>
                  {activeViewingBlotter.respondentAddress && (
                    <div className="text-[11px] text-slate-500">{activeViewingBlotter.respondentAddress}</div>
                  )}
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Date &amp; Time Reported:</span>
                  <strong className="text-slate-800">{activeViewingBlotter.dateTimeReported}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Recorded By:</span>
                  <strong className="text-slate-800">{activeViewingBlotter.recordedBy}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-400 block">Incident Location:</span>
                  <strong className="text-slate-800">{activeViewingBlotter.incidentLocation}</strong>
                </div>
              </div>

              <div>
                <span className="font-bold text-slate-700 block mb-1">Official Narrative:</span>
                <p className="p-3 bg-white border border-slate-200 rounded-xl text-slate-700 leading-relaxed">
                  {activeViewingBlotter.narrative}
                </p>
              </div>

              <div>
                <span className="font-bold text-slate-700 block mb-0.5">Initial Action Taken:</span>
                <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl text-slate-600">
                  {activeViewingBlotter.actionTaken}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-[#F4F7FB] rounded-xl border border-slate-200/80">
                <span className="text-[11px] font-semibold text-slate-600">Blotter Status:</span>
                <div className="flex items-center gap-2">
                  <select
                    value={activeViewingBlotter.status}
                    onChange={(e) =>
                      updateBlotter(activeViewingBlotter.id, {
                        status: e.target.value as BlotterIncident['status'],
                      })
                    }
                    className="px-2.5 py-1 text-xs bg-white border border-slate-200 rounded-lg font-semibold text-slate-700 focus:outline-blue-500 cursor-pointer"
                  >
                    <option value="intake">Intake</option>
                    <option value="in_investigation">In Investigation</option>
                    <option value="referred_to_lupon">Referred to Lupon</option>
                    <option value="settled">Settled</option>
                    <option value="referred_to_police">Referred to Police</option>
                    <option value="closed">Closed</option>
                    <option value="dismissed">Dismissed</option>
                  </select>
                  {activeViewingBlotter.status !== 'closed' && (
                    <button
                      type="button"
                      onClick={() => updateBlotter(activeViewingBlotter.id, { status: 'closed' })}
                      className="px-2.5 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Close
                    </button>
                  )}
                </div>
              </div>

              {canAddRecords && activeViewingBlotter.status !== 'referred_to_lupon' && activeViewingBlotter.status !== 'closed' && (
                <div className="flex items-center justify-between gap-2 p-3 bg-purple-50/70 rounded-xl border border-purple-200/80">
                  <span className="text-[11px] font-semibold text-purple-900">KP Escalation:</span>
                  <button
                    type="button"
                    onClick={() => handleElevateToLupon(activeViewingBlotter)}
                    className="px-3 py-1.5 bg-purple-700 hover:bg-purple-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                  >
                    <Scale className="w-3.5 h-3.5" /> Elevate to Lupon
                  </button>
                </div>
              )}
            </div>

            {/* Footer: Small Pencil (edit) & Trash Can (delete) icon buttons */}
            <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs shrink-0">
              <span className="text-slate-400 font-mono truncate">{activeViewingBlotter.entryNumber}</span>

              <div className="flex items-center gap-2">
                {canDeleteRecords && confirmDeleteBlotter ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-rose-700">Delete?</span>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteBlotter(false)}
                      className="px-2.5 py-1 bg-white border border-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteBlotter(activeViewingBlotter.id);
                        setConfirmDeleteBlotter(false);
                        setViewingBlotterId(null);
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
                      onClick={() => openEditBlotterModal(activeViewingBlotter)}
                      aria-label="Edit blotter entry"
                      title="Edit"
                      className="w-8 h-8 rounded-lg bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] inline-flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {canDeleteRecords && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteBlotter(true)}
                        aria-label="Delete blotter entry"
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

      {/* RECORD / EDIT BLOTTER MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-[90] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 border-b border-slate-100 bg-rose-50/50 flex items-center justify-between gap-2 shrink-0">
              <div>
                <h3 className="text-sm font-bold text-rose-950">
                  {editingBlotter
                    ? `Edit Blotter Entry (${editingBlotter.entryNumber})`
                    : 'Record Official Blotter Entry'}
                </h3>
                <p className="text-[11px] text-slate-500">Subject to Katarungang Pambarangay Screening (RA 7160)</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingBlotter(null);
                  setShowAddModal(false);
                }}
                aria-label="Close blotter form"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBlotter} className="p-4 md:p-5 overflow-y-auto space-y-3.5 text-xs">
              {/* Complainant Selection from RBI */}
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Complainant (Search RBI if registered)</label>
                <ResidentSearchSelect
                  residents={residents}
                  value={complainantResidentId}
                  onChange={handleSelectComplainant}
                  placeholder="Type resident name or RBI # (or enter manually below)..."
                  className="mb-1.5"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={complainantName}
                    onChange={(e) => setComplainantName(e.target.value)}
                    placeholder="Complainant Full Name *"
                    className="p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                  <input
                    type="text"
                    value={complainantContact}
                    onChange={(e) => setComplainantContact(e.target.value)}
                    placeholder="Contact Number"
                    className="p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
              </div>

              {/* Respondent */}
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Respondent / Offender *</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={respondentName}
                    onChange={(e) => setRespondentName(e.target.value)}
                    placeholder="Respondent Full Name *"
                    className="p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                  <input
                    type="text"
                    value={respondentAddress}
                    onChange={(e) => setRespondentAddress(e.target.value)}
                    placeholder="Address / Purok"
                    className="p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Incident Category</label>
                  <select
                    value={incidentType}
                    onChange={(e) => setIncidentType(e.target.value as BlotterIncident['incidentType'])}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="Neighborhood Dispute">Neighborhood Dispute</option>
                    <option value="Noise Complaint">Noise Complaint / Curfew</option>
                    <option value="Property Damage">Property Damage</option>
                    <option value="Physical Altercation">Physical Altercation</option>
                    <option value="Boundary Conflict">Boundary Conflict</option>
                    <option value="Other">Other Civil Dispute</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Location of Incident *</label>
                  <input
                    type="text"
                    required
                    value={incidentLocation}
                    onChange={(e) => setIncidentLocation(e.target.value)}
                    placeholder="Street / Corner / Purok"
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
              </div>

              {editingBlotter && (
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Blotter Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as BlotterIncident['status'])}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="intake">Intake</option>
                    <option value="in_investigation">In Investigation</option>
                    <option value="referred_to_lupon">Referred to Lupon</option>
                    <option value="settled">Settled</option>
                    <option value="referred_to_police">Referred to Police</option>
                    <option value="closed">Closed</option>
                    <option value="dismissed">Dismissed</option>
                  </select>
                </div>
              )}

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Narrative of Events *</label>
                <textarea
                  required
                  rows={3}
                  value={narrative}
                  onChange={(e) => setNarrative(e.target.value)}
                  placeholder="State detailed account of facts, date and time, witnesses present..."
                  className="w-full p-2.5 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Action Taken / Referral</label>
                <input
                  type="text"
                  value={actionTaken}
                  onChange={(e) => setActionTaken(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setEditingBlotter(null);
                    setShowAddModal(false);
                  }}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-rose-700 hover:bg-rose-800 text-white font-semibold rounded-lg cursor-pointer"
                >
                  {editingBlotter ? 'Save Changes' : 'Commit Blotter Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
