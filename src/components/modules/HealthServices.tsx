import React, { useState } from 'react';
import {
  HeartPulse,
  Plus,
  Search,
  Users,
  Stethoscope,
  Trash2,
  Pencil,
  Eye,
  X,
} from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import { HealthConsultation, HealthProgram } from '../../types/bpms.ts';
import { ResidentSearchSelect } from '../common/ResidentSearchSelect.tsx';

export const HealthServices: React.FC = () => {
  const {
    healthPrograms,
    addHealthProgram,
    updateHealthProgram,
    deleteHealthProgram,
    healthConsultations,
    addConsultation,
    updateConsultation,
    deleteConsultation,
    residents,
    currentUser,
    canAddRecords,
    canDeleteRecords,
  } = useBPMS();

  const [activeTab, setActiveTab] = useState<'programs' | 'consultations'>('consultations');
  const [searchQuery, setSearchQuery] = useState('');
  const [programSearchQuery, setProgramSearchQuery] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [viewingConsultationId, setViewingConsultationId] = useState<string | null>(null);
  const [editingConsultation, setEditingConsultation] = useState<HealthConsultation | null>(null);
  const [confirmDeleteConsultation, setConfirmDeleteConsultation] = useState(false);
  const [confirmDeleteConsultationId, setConfirmDeleteConsultationId] = useState<string | null>(null);

  // Health Programs & Outreach CRUD state
  const [showProgramModal, setShowProgramModal] = useState(false);
  const [viewingProgramId, setViewingProgramId] = useState<string | null>(null);
  const [editingProgram, setEditingProgram] = useState<HealthProgram | null>(null);
  const [confirmDeleteProgramId, setConfirmDeleteProgramId] = useState<string | null>(null);
  const [confirmDeleteProgramModal, setConfirmDeleteProgramModal] = useState(false);

  const [programTitle, setProgramTitle] = useState('');
  const [programSchedule, setProgramSchedule] = useState('');
  const [programVenue, setProgramVenue] = useState('');
  const [programBeneficiaries, setProgramBeneficiaries] = useState('');
  const [programCoordinator, setProgramCoordinator] = useState('');
  const [programTargetCount, setProgramTargetCount] = useState('50');

  // Form State (shared for Add & Edit Consultation)
  const [selectedResidentId, setSelectedResidentId] = useState('');
  const [residentName, setResidentName] = useState('');
  const [consultationDate, setConsultationDate] = useState(
    new Date().toISOString().split('T')[0]
  );
  const [serviceType, setServiceType] = useState<HealthConsultation['serviceType']>('General Checkup');
  const [symptomsOrVitals, setSymptomsOrVitals] = useState('');
  const [attendingHealthWorker, setAttendingHealthWorker] = useState(
    currentUser.name || 'Nurse Elena Soriano (BHW)'
  );
  const [prescriptionOrRemarks, setPrescriptionOrRemarks] = useState('');
  const [status, setStatus] = useState<HealthConsultation['status']>('Completed');

  const activeViewingConsultation = viewingConsultationId
    ? healthConsultations.find((c) => c.id === viewingConsultationId) || null
    : null;

  const activeViewingProgram = viewingProgramId
    ? healthPrograms.find((p) => p.id === viewingProgramId) || null
    : null;

  const filteredConsultations = healthConsultations.filter((c) => {
    const q = searchQuery.toLowerCase();
    return (
      (c.residentName || '').toLowerCase().includes(q) ||
      (c.serviceType || '').toLowerCase().includes(q) ||
      (c.attendingHealthWorker || '').toLowerCase().includes(q) ||
      (c.consultationDate || '').toLowerCase().includes(q) ||
      Boolean(c.prescriptionOrRemarks && c.prescriptionOrRemarks.toLowerCase().includes(q))
    );
  });

  const filteredPrograms = healthPrograms.filter((p) => {
    const q = programSearchQuery.toLowerCase();
    return (
      (p.title || '').toLowerCase().includes(q) ||
      (p.schedule || '').toLowerCase().includes(q) ||
      (p.venue || '').toLowerCase().includes(q) ||
      (p.beneficiaries || '').toLowerCase().includes(q) ||
      (p.coordinator || '').toLowerCase().includes(q)
    );
  });

  const openAddProgramModal = () => {
    setEditingProgram(null);
    setProgramTitle('');
    setProgramSchedule('');
    setProgramVenue('Barangay Health Center');
    setProgramBeneficiaries('');
    setProgramCoordinator(currentUser.name || '');
    setProgramTargetCount('50');
    setShowProgramModal(true);
  };

  const openEditProgramModal = (program: HealthProgram) => {
    setEditingProgram(program);
    setProgramTitle(program.title);
    setProgramSchedule(program.schedule);
    setProgramVenue(program.venue);
    setProgramBeneficiaries(program.beneficiaries);
    setProgramCoordinator(program.coordinator);
    setProgramTargetCount(String(program.targetCount));
    setShowProgramModal(true);
  };

  const handleSaveProgram = (e: React.FormEvent) => {
    e.preventDefault();
    if (!programTitle.trim()) return;

    const parsedTarget = Math.max(1, Number.parseInt(programTargetCount, 10) || 1);
    const payload = {
      title: programTitle.trim(),
      schedule: programSchedule.trim() || 'TBA',
      venue: programVenue.trim() || 'Barangay Health Center',
      beneficiaries: programBeneficiaries.trim() || 'Barangay Residents',
      coordinator: programCoordinator.trim() || currentUser.name || 'BHW Coordinator',
      targetCount: parsedTarget,
    };

    if (editingProgram) {
      updateHealthProgram(editingProgram.id, payload);
      setEditingProgram(null);
      setShowProgramModal(false);
      return;
    }

    addHealthProgram(payload);
    setShowProgramModal(false);
  };

  const openAddConsultationModal = () => {
    setEditingConsultation(null);
    setSelectedResidentId('');
    setResidentName('');
    setConsultationDate(new Date().toISOString().split('T')[0]);
    setServiceType('General Checkup');
    setSymptomsOrVitals('');
    setAttendingHealthWorker(currentUser.name || 'Nurse Elena Soriano (BHW)');
    setPrescriptionOrRemarks('');
    setStatus('Completed');
    setShowAddModal(true);
  };

  const openEditConsultationModal = (item: HealthConsultation) => {
    setEditingConsultation(item);
    setSelectedResidentId(item.residentId || '');
    setResidentName(item.residentName);
    setConsultationDate(item.consultationDate);
    setServiceType(item.serviceType);
    setSymptomsOrVitals(item.symptomsOrVitals);
    setAttendingHealthWorker(item.attendingHealthWorker);
    setPrescriptionOrRemarks(item.prescriptionOrRemarks || '');
    setStatus(item.status);
    setShowAddModal(true);
  };

  const handleResidentSelect = (resId: string) => {
    setSelectedResidentId(resId);
    const target = residents.find((r) => r.id === resId);
    if (target) {
      setResidentName(`${target.firstName} ${target.lastName}`);
    }
  };

  const handleSaveConsultation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!residentName.trim()) return;

    if (editingConsultation) {
      updateConsultation(editingConsultation.id, {
        residentId: selectedResidentId || undefined,
        residentName: residentName.trim(),
        consultationDate,
        serviceType,
        symptomsOrVitals: symptomsOrVitals.trim() || 'Vitals checked normal',
        attendingHealthWorker: attendingHealthWorker.trim() || currentUser.name,
        prescriptionOrRemarks: prescriptionOrRemarks.trim() || undefined,
        status,
      });
      setEditingConsultation(null);
      setShowAddModal(false);
      return;
    }

    addConsultation({
      residentId: selectedResidentId || undefined,
      residentName: residentName.trim(),
      consultationDate,
      serviceType,
      symptomsOrVitals: symptomsOrVitals.trim() || 'Vitals checked normal',
      attendingHealthWorker: attendingHealthWorker.trim() || currentUser.name,
      prescriptionOrRemarks: prescriptionOrRemarks.trim() || undefined,
      status,
    });

    setShowAddModal(false);
  };

  const getStatusBadgeClass = (s: HealthConsultation['status']) => {
    if (s === 'Completed') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    if (s === 'Referred to RHU') return 'bg-amber-50 text-amber-800 border-amber-200';
    return 'bg-rose-50 text-rose-800 border-rose-200';
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Barangay Health Station &amp; Outreach</span>
          </div>
          <h2 className="text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5">
            Community Health &amp; Social Services
          </h2>
        </div>

        {canAddRecords && (
          <div className="flex items-center gap-2 shrink-0">
            {activeTab === 'consultations' ? (
              <button
                type="button"
                onClick={openAddConsultationModal}
                className="w-full sm:w-auto px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Log Patient Consultation
              </button>
            ) : (
              <button
                type="button"
                onClick={openAddProgramModal}
                className="w-full sm:w-auto px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Health Program
              </button>
            )}
          </div>
        )}
      </div>

      {/* Tabs (clean 2-column fit on mobile with zero horizontal overflow) */}
      <div className="grid grid-cols-2 md:flex border-b border-slate-200 gap-1 md:gap-2 text-xs font-semibold">
        <button
          type="button"
          onClick={() => setActiveTab('consultations')}
          className={`pb-3 px-2 md:px-3 flex items-center justify-center md:justify-start gap-1.5 md:gap-2 border-b-2 transition-all cursor-pointer ${
            activeTab === 'consultations'
              ? 'border-rose-600 text-rose-700 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Stethoscope className="w-4 h-4 shrink-0" />
          <span className="md:hidden truncate">Consultations ({healthConsultations.length})</span>
          <span className="hidden md:inline">Patient Consultations &amp; Clinical Log ({healthConsultations.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('programs')}
          className={`pb-3 px-2 md:px-3 flex items-center justify-center md:justify-start gap-1.5 md:gap-2 border-b-2 transition-all cursor-pointer ${
            activeTab === 'programs'
              ? 'border-rose-600 text-rose-700 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <HeartPulse className="w-4 h-4 shrink-0" />
          <span className="md:hidden truncate">Programs ({healthPrograms.length})</span>
          <span className="hidden md:inline">Health Programs &amp; Outreach ({healthPrograms.length})</span>
        </button>
      </div>

      {/* TAB 1: CONSULTATIONS & CLINICAL LOG */}
      {activeTab === 'consultations' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200/80 shadow-2xs">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search patient, service type, or attending health worker..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-rose-500"
              />
            </div>
            <div className="text-xs text-slate-500 font-medium shrink-0 px-1">
              Showing {filteredConsultations.length} of {healthConsultations.length} records
            </div>
          </div>

          {/* Mobile-only Consultations List: Consultation Date & Patient/Resident only, clickable, zero horizontal scroll */}
          <div className="md:hidden bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
            <div className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] font-bold border-b border-slate-200 px-3.5 py-2.5 flex items-center gap-3">
              <span className="w-[106px] shrink-0">Consult Date</span>
              <span className="flex-1 min-w-0">Patient / Resident</span>
            </div>
            <div className="divide-y divide-slate-100">
              {filteredConsultations.length === 0 ? (
                <div className="p-8 text-center text-slate-400 space-y-2">
                  <Stethoscope className="w-8 h-8 mx-auto text-slate-300" />
                  <div className="text-xs font-semibold text-slate-600">No Patient Consultations Recorded</div>
                  {canAddRecords && healthConsultations.length === 0 && (
                    <button
                      type="button"
                      onClick={openAddConsultationModal}
                      className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1 mt-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Log First Consultation
                    </button>
                  )}
                </div>
              ) : (
                filteredConsultations.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setConfirmDeleteConsultation(false);
                      setViewingConsultationId(item.id);
                    }}
                    className="w-full text-left px-3.5 py-3 flex items-center gap-3 hover:bg-rose-50/40 active:bg-rose-50 transition-colors cursor-pointer"
                  >
                    <span className="w-[106px] shrink-0 font-mono text-xs font-bold text-slate-700 whitespace-nowrap">
                      {item.consultationDate}
                    </span>
                    <span className="flex-1 min-w-0 text-xs font-bold text-[#233B63] break-words leading-snug">
                      {item.residentName}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Desktop Consultations Table (unchanged on md+) */}
          <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] border-b border-slate-200">
                  <tr>
                    <th className="p-3.5">Consultation Date</th>
                    <th className="p-3.5">Patient / Resident Name</th>
                    <th className="p-3.5">Clinical Service</th>
                    <th className="p-3.5">Symptoms / Vitals</th>
                    <th className="p-3.5">Attending Health Worker</th>
                    <th className="p-3.5">Prescription / Remarks</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredConsultations.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-400">
                        <div className="max-w-sm mx-auto space-y-2">
                          <Stethoscope className="w-8 h-8 mx-auto text-slate-300" />
                          <div className="font-semibold text-slate-600">No Patient Consultations Recorded</div>
                          <p className="text-[11px] text-slate-400">
                            {healthConsultations.length === 0
                              ? 'All consultation logs have been reset or none have been recorded yet.'
                              : 'No records matching your search query.'}
                          </p>
                          {canAddRecords && healthConsultations.length === 0 && (
                            <button
                              onClick={openAddConsultationModal}
                              className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1 mt-2"
                            >
                              <Plus className="w-3.5 h-3.5" /> Log First Consultation
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredConsultations.map((item) => (
                      <tr
                        key={item.id}
                        onClick={() => {
                          setConfirmDeleteConsultation(false);
                          setViewingConsultationId(item.id);
                        }}
                        className="hover:bg-rose-50/35 transition-colors cursor-pointer"
                      >
                        <td className="p-3.5 font-mono text-slate-600 whitespace-nowrap">
                          {item.consultationDate}
                        </td>
                        <td className="p-3.5 font-bold text-[#233B63]">
                          <div className="flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{item.residentName}</span>
                          </div>
                        </td>
                        <td className="p-3.5">
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                            {item.serviceType}
                          </span>
                        </td>
                        <td className="p-3.5 font-mono text-[11px] text-slate-700 max-w-xs truncate">
                          {item.symptomsOrVitals}
                        </td>
                        <td className="p-3.5 text-slate-700 font-medium">
                          {item.attendingHealthWorker}
                        </td>
                        <td className="p-3.5 text-slate-600 text-[11px] max-w-xs truncate">
                          {item.prescriptionOrRemarks || '—'}
                        </td>
                        <td className="p-3.5">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${getStatusBadgeClass(item.status)}`}
                          >
                            {item.status}
                          </span>
                        </td>
                        <td
                          className="p-3.5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {canDeleteRecords && confirmDeleteConsultationId === item.id ? (
                            <div className="inline-flex items-center gap-1">
                              <span className="text-[10px] font-semibold text-rose-700">Delete?</span>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteConsultationId(null)}
                                className="px-2 py-0.5 bg-white border border-slate-200 text-slate-600 rounded-md text-[10px] font-semibold cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  deleteConsultation(item.id);
                                  setConfirmDeleteConsultationId(null);
                                  if (viewingConsultationId === item.id) setViewingConsultationId(null);
                                }}
                                className="px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white rounded-md text-[10px] font-bold cursor-pointer"
                              >
                                Confirm
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteConsultation(false);
                                  setViewingConsultationId(item.id);
                                }}
                                aria-label={`View ${item.residentName} consultation`}
                                title="View consultation details"
                                className="w-7 h-7 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 inline-flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditConsultationModal(item)}
                                aria-label={`Edit ${item.residentName} consultation`}
                                title="Edit consultation record"
                                className="w-7 h-7 rounded-lg bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] inline-flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {canDeleteRecords && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteConsultationId(item.id)}
                                  aria-label={`Delete ${item.residentName} consultation`}
                                  title="Delete consultation record"
                                  className="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 inline-flex items-center justify-center transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: HEALTH PROGRAMS & OUTREACH */}
      {activeTab === 'programs' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200/80 shadow-2xs">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search program title, venue, schedule, target group, or coordinator..."
                value={programSearchQuery}
                onChange={(e) => setProgramSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-rose-500"
              />
            </div>
            <div className="text-xs text-slate-500 font-medium shrink-0 px-1">
              Showing {filteredPrograms.length} of {healthPrograms.length} programs
            </div>
          </div>

          {filteredPrograms.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 md:p-12 text-center text-slate-500 space-y-2">
              <HeartPulse className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="font-bold text-sm text-slate-700">
                {healthPrograms.length === 0
                  ? 'No active health programs found.'
                  : 'No health programs match your search.'}
              </p>
              <p className="text-xs text-slate-400">
                {healthPrograms.length === 0
                  ? 'Add a barangay health program or outreach campaign to start tracking.'
                  : 'Try adjusting your search keywords.'}
              </p>
              {canAddRecords && healthPrograms.length === 0 && (
                <button
                  type="button"
                  onClick={openAddProgramModal}
                  className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 mt-2"
                >
                  <Plus className="w-3.5 h-3.5" /> Program and Outreach
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {filteredPrograms.map((p) => (
                <div
                  key={p.id}
                  onClick={() => {
                    setConfirmDeleteProgramModal(false);
                    setViewingProgramId(p.id);
                  }}
                  className="bg-white rounded-2xl border border-slate-200 hover:border-rose-300 p-5 shadow-xs space-y-3 flex flex-col justify-between transition-colors cursor-pointer"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="w-8 h-8 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center font-bold shrink-0">
                        <HeartPulse className="w-4 h-4" />
                      </div>

                      <div
                        className="flex items-center gap-1.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {canDeleteRecords && confirmDeleteProgramId === p.id ? (
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] font-semibold text-rose-700">Delete?</span>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteProgramId(null)}
                              className="px-2 py-0.5 bg-white border border-slate-200 text-slate-600 rounded-md text-[10px] font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                deleteHealthProgram(p.id);
                                setConfirmDeleteProgramId(null);
                                if (viewingProgramId === p.id) setViewingProgramId(null);
                              }}
                              className="px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white rounded-md text-[10px] font-bold cursor-pointer"
                            >
                              Confirm
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteProgramModal(false);
                                setViewingProgramId(p.id);
                              }}
                              aria-label={`View ${p.title}`}
                              title="View program details"
                              className="w-7 h-7 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 inline-flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditProgramModal(p)}
                              aria-label={`Edit ${p.title}`}
                              title="Edit program"
                              className="w-7 h-7 rounded-lg bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] inline-flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {canDeleteRecords && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteProgramId(p.id)}
                                aria-label={`Delete ${p.title}`}
                                title="Delete program"
                                className="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 inline-flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    <h3 className="font-bold text-[#233B63] text-sm leading-snug break-words">{p.title}</h3>

                    <div className="space-y-1.5 text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100 break-words">
                      <div><strong>Schedule:</strong> {p.schedule}</div>
                      <div><strong>Venue:</strong> {p.venue}</div>
                      <div><strong>Target:</strong> {p.beneficiaries}</div>
                      <div><strong>Coordinator:</strong> {p.coordinator}</div>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1">
                    <span>Target Cohort: {p.targetCount} residents</span>
                    <span className="text-emerald-700 font-semibold">Active Campaign</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW CONSULTATION COMPLETE DETAILS MODAL */}
      {activeViewingConsultation && (
        <div
          onClick={() => {
            setConfirmDeleteConsultation(false);
            setViewingConsultationId(null);
          }}
          className="fixed inset-0 z-[80] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            {/* Header */}
            <div className="p-4 border-b border-slate-100 bg-rose-50/70 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white border border-rose-200 flex items-center justify-center text-rose-700 shrink-0">
                  <Stethoscope className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#233B63] break-words leading-snug">
                    {activeViewingConsultation.residentName}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span className="font-mono text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                      {activeViewingConsultation.consultationDate}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${getStatusBadgeClass(activeViewingConsultation.status)}`}
                    >
                      {activeViewingConsultation.status}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteConsultation(false);
                  setViewingConsultationId(null);
                }}
                aria-label="Close consultation details"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 overflow-y-auto space-y-3.5 text-xs text-slate-700 flex-1">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-400 block">Patient / Resident Name:</span>
                  <strong className="text-[#233B63]">{activeViewingConsultation.residentName}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Consultation Date:</span>
                  <strong className="font-mono text-slate-800">{activeViewingConsultation.consultationDate}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Clinical Service:</span>
                  <strong className="text-blue-700">{activeViewingConsultation.serviceType}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-400 block">Attending Health Worker:</span>
                  <strong className="text-slate-800">{activeViewingConsultation.attendingHealthWorker}</strong>
                </div>
              </div>

              <div>
                <span className="font-bold text-slate-700 block mb-1">Symptoms &amp; Vital Signs:</span>
                <div className="p-3 bg-white border border-slate-200 rounded-xl font-mono text-[11px] text-slate-700 leading-relaxed">
                  {activeViewingConsultation.symptomsOrVitals}
                </div>
              </div>

              <div>
                <span className="font-bold text-slate-700 block mb-1">Prescription / Doctor Remarks:</span>
                <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl text-slate-600 leading-relaxed">
                  {activeViewingConsultation.prescriptionOrRemarks || 'No prescription or remarks recorded.'}
                </div>
              </div>
            </div>

            {/* Footer: Small Pencil (edit) & Trash Can (delete) icon buttons */}
            <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs shrink-0">
              <span className="text-slate-400 font-mono truncate">{activeViewingConsultation.consultationDate}</span>

              <div className="flex items-center gap-2">
                {canDeleteRecords && confirmDeleteConsultation ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-rose-700">Delete?</span>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteConsultation(false)}
                      className="px-2.5 py-1 bg-white border border-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteConsultation(activeViewingConsultation.id);
                        setConfirmDeleteConsultation(false);
                        setViewingConsultationId(null);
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
                      onClick={() => openEditConsultationModal(activeViewingConsultation)}
                      aria-label="Edit consultation record"
                      title="Edit"
                      className="w-8 h-8 rounded-lg bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] inline-flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {canDeleteRecords && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteConsultation(true)}
                        aria-label="Delete consultation record"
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

      {/* LOG / EDIT PATIENT CONSULTATION MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-[90] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-2 bg-rose-50/70 shrink-0">
              <div className="flex items-center gap-2">
                <Stethoscope className="w-5 h-5 text-rose-700" />
                <h3 className="text-sm font-bold text-rose-950">
                  {editingConsultation
                    ? 'Edit Patient Consultation'
                    : 'Log Barangay Patient Consultation'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingConsultation(null);
                  setShowAddModal(false);
                }}
                aria-label="Close consultation form"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveConsultation} className="p-4 md:p-5 overflow-y-auto space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Search Verified Resident (Optional)</label>
                  <ResidentSearchSelect
                    residents={residents}
                    value={selectedResidentId}
                    onChange={handleResidentSelect}
                    placeholder="Type patient name or RBI # (optional)..."
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Patient Full Name *</label>
                  <input
                    type="text"
                    required
                    value={residentName}
                    onChange={(e) => setResidentName(e.target.value)}
                    placeholder="e.g. Juan Dela Cruz"
                    className="w-full p-2 border border-slate-300 rounded-xl focus:outline-rose-500 font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Service Type</label>
                  <select
                    value={serviceType}
                    onChange={(e) => setServiceType(e.target.value as HealthConsultation['serviceType'])}
                    className="w-full p-2 border border-slate-300 rounded-xl focus:outline-rose-500 font-semibold"
                  >
                    <option value="General Checkup">General Checkup</option>
                    <option value="Prenatal Care">Prenatal Care</option>
                    <option value="Immunization">Immunization</option>
                    <option value="Senior Wellness">Senior Wellness</option>
                    <option value="Dental">Dental</option>
                    <option value="First Aid">First Aid</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Consultation Date</label>
                  <input
                    type="date"
                    required
                    value={consultationDate}
                    onChange={(e) => setConsultationDate(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-xl font-mono focus:outline-rose-500"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Symptoms, Vital Signs &amp; Complaints *</label>
                <input
                  type="text"
                  required
                  value={symptomsOrVitals}
                  onChange={(e) => setSymptomsOrVitals(e.target.value)}
                  placeholder="e.g. BP: 120/80, Temp: 36.6°C, Mild dry cough for 3 days"
                  className="w-full p-2 border border-slate-300 rounded-xl focus:outline-rose-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Attending Health Worker / Doctor</label>
                  <input
                    type="text"
                    required
                    value={attendingHealthWorker}
                    onChange={(e) => setAttendingHealthWorker(e.target.value)}
                    placeholder="e.g. Nurse Elena Soriano (BHW)"
                    className="w-full p-2 border border-slate-300 rounded-xl focus:outline-rose-500"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Status / Disposition</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as HealthConsultation['status'])}
                    className="w-full p-2 border border-slate-300 rounded-xl focus:outline-rose-500 font-semibold"
                  >
                    <option value="Completed">Completed</option>
                    <option value="Referred to RHU">Referred to RHU</option>
                    <option value="Follow-up Required">Follow-up Required</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Prescription, Dispensed Meds &amp; Doctor Remarks</label>
                <textarea
                  rows={2}
                  value={prescriptionOrRemarks}
                  onChange={(e) => setPrescriptionOrRemarks(e.target.value)}
                  placeholder="e.g. Prescribed maintenance amlodipine 5mg. Advised low-salt diet and hydration."
                  className="w-full p-2 border border-slate-300 rounded-xl focus:outline-rose-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setEditingConsultation(null);
                    setShowAddModal(false);
                  }}
                  className="px-3.5 py-1.5 border border-slate-300 rounded-xl text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-xl cursor-pointer"
                >
                  {editingConsultation ? 'Save Changes' : 'Save Consultation Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW HEALTH PROGRAM DETAILS MODAL */}
      {activeViewingProgram && (
        <div
          onClick={() => {
            setConfirmDeleteProgramModal(false);
            setViewingProgramId(null);
          }}
          className="fixed inset-0 z-[80] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="p-4 border-b border-slate-100 bg-rose-50/70 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white border border-rose-200 flex items-center justify-center text-rose-700 shrink-0">
                  <HeartPulse className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#233B63] break-words leading-snug">
                    {activeViewingProgram.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      Active Campaign
                    </span>
                    <span className="text-[11px] font-semibold text-slate-600">
                      Target Cohort: {activeViewingProgram.targetCount} residents
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteProgramModal(false);
                  setViewingProgramId(null);
                }}
                aria-label="Close health program details"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 text-xs text-slate-700 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                <div className="sm:col-span-2">
                  <span className="text-[11px] text-slate-400 block">Schedule:</span>
                  <strong className="text-slate-800">{activeViewingProgram.schedule}</strong>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[11px] text-slate-400 block">Venue / Location:</span>
                  <strong className="text-slate-800">{activeViewingProgram.venue}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Target Beneficiaries:</span>
                  <strong className="text-[#233B63]">{activeViewingProgram.beneficiaries}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Target Cohort Size:</span>
                  <strong className="text-slate-800">{activeViewingProgram.targetCount} residents</strong>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[11px] text-slate-400 block">Program Coordinator:</span>
                  <strong className="text-slate-800">{activeViewingProgram.coordinator}</strong>
                </div>
              </div>
            </div>

            <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs shrink-0">
              <span className="text-emerald-700 font-semibold">Active Campaign</span>

              <div className="flex items-center gap-2">
                {canDeleteRecords && confirmDeleteProgramModal ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-rose-700">Delete?</span>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteProgramModal(false)}
                      className="px-2.5 py-1 bg-white border border-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteHealthProgram(activeViewingProgram.id);
                        setConfirmDeleteProgramModal(false);
                        setViewingProgramId(null);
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
                      onClick={() => openEditProgramModal(activeViewingProgram)}
                      aria-label="Edit health program"
                      title="Edit"
                      className="w-8 h-8 rounded-lg bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] inline-flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {canDeleteRecords && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteProgramModal(true)}
                        aria-label="Delete health program"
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

      {/* ADD / EDIT HEALTH PROGRAM & OUTREACH MODAL */}
      {showProgramModal && (
        <div className="fixed inset-0 z-[90] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-2 bg-rose-50/70 shrink-0">
              <div className="flex items-center gap-2">
                <HeartPulse className="w-5 h-5 text-rose-700" />
                <h3 className="text-sm font-bold text-rose-950">
                  {editingProgram
                    ? 'Edit Health Program & Outreach'
                    : 'Add Health Program & Outreach'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingProgram(null);
                  setShowProgramModal(false);
                }}
                aria-label="Close program form"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProgram} className="p-4 md:p-5 overflow-y-auto space-y-3.5 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Program / Campaign Title *</label>
                <input
                  type="text"
                  required
                  value={programTitle}
                  onChange={(e) => setProgramTitle(e.target.value)}
                  placeholder="e.g. Expanded Immunization Program (EPI) for Infants"
                  className="w-full p-2 border border-slate-300 rounded-xl focus:outline-rose-500 font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Schedule *</label>
                  <input
                    type="text"
                    required
                    value={programSchedule}
                    onChange={(e) => setProgramSchedule(e.target.value)}
                    placeholder="e.g. Every Wednesday 8:00 AM - 12:00 PM"
                    className="w-full p-2 border border-slate-300 rounded-xl focus:outline-rose-500"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Venue / Location *</label>
                  <input
                    type="text"
                    required
                    value={programVenue}
                    onChange={(e) => setProgramVenue(e.target.value)}
                    placeholder="e.g. Barangay Health Center"
                    className="w-full p-2 border border-slate-300 rounded-xl focus:outline-rose-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Target Beneficiaries *</label>
                  <input
                    type="text"
                    required
                    value={programBeneficiaries}
                    onChange={(e) => setProgramBeneficiaries(e.target.value)}
                    placeholder="e.g. Senior Citizens & PWDs"
                    className="w-full p-2 border border-slate-300 rounded-xl focus:outline-rose-500"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Target Cohort (Residents) *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={programTargetCount}
                    onChange={(e) => setProgramTargetCount(e.target.value)}
                    placeholder="e.g. 120"
                    className="w-full p-2 border border-slate-300 rounded-xl focus:outline-rose-500 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Program Coordinator *</label>
                <input
                  type="text"
                  required
                  value={programCoordinator}
                  onChange={(e) => setProgramCoordinator(e.target.value)}
                  placeholder="e.g. Analyn Flores, RN"
                  className="w-full p-2 border border-slate-300 rounded-xl focus:outline-rose-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setEditingProgram(null);
                    setShowProgramModal(false);
                  }}
                  className="px-3.5 py-1.5 border border-slate-300 rounded-xl text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-xl cursor-pointer"
                >
                  {editingProgram ? 'Save Changes' : 'Save Program'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
