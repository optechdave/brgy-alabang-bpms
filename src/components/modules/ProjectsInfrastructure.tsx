import React, { useState } from 'react';
import { Hammer, Plus, CheckCircle2, Clock, AlertTriangle, Eye, Edit2, X } from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import { ProjectRecord } from '../../types/bpms.ts';

export const ProjectsInfrastructure: React.FC = () => {
  const { projects, ppas, currentTenant, addProject, updateProject, canAddRecords } = useBPMS();
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectRecord | null>(null);

  // New Project Form
  const [projectCode, setProjectCode] = useState('');
  const [title, setTitle] = useState('');
  const [linkedPpaId, setLinkedPpaId] = useState(ppas[0]?.id || '');
  const [location, setLocation] = useState('');
  const [contractorOrInHouse, setContractorOrInHouse] = useState('');
  const [contractAmount, setContractAmount] = useState(150000);
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [targetEndDate, setTargetEndDate] = useState('2026-11-30');

  // Edit Progress Form
  const [editProgress, setEditProgress] = useState(0);
  const [editStatus, setEditStatus] = useState<ProjectRecord['status']>('Ongoing');
  const [editNotes, setEditNotes] = useState('');

  const handleSaveProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !projectCode) return;

    addProject({
      projectCode,
      title,
      linkedPpaId,
      location,
      contractorOrInHouse,
      contractAmount,
      startDate,
      targetEndDate,
      progressPercent: 0,
      status: 'Ongoing',
      inspectorNotes: 'Initial project groundbreaking recorded.',
    });

    setShowAddModal(false);
    setTitle('');
    setProjectCode('');
    setLocation('');
  };

  const handleUpdateProgress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProject) return;

    updateProject(editingProject.id, {
      progressPercent: editProgress,
      status: editStatus,
      inspectorNotes: editNotes,
    });

    setEditingProject(null);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 lg:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="w-14 h-14 rounded-2xl bg-white border border-[#C7DCF8] p-1.5 shadow-xs flex items-center justify-center shrink-0 overflow-hidden">
            {currentTenant.logoUrl ? (
              <img
                src={currentTenant.logoUrl}
                alt={currentTenant.name}
                className="w-full h-full object-contain"
              />
            ) : (
              <Hammer className="w-7 h-7 text-[#233B63]" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-blue-700">{currentTenant.name}</span>
              <span className="text-slate-300">·</span>
              <span className="text-xs text-slate-500">Public Works &amp; Capital Outlay</span>
            </div>
            <h2 className="text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5">
              Projects, Infrastructure &amp; Asset Management
            </h2>
            
          </div>
        </div>

        {canAddRecords && (
          <button
            onClick={() => {
              setProjectCode(`PRJ-2026-0${projects.length + 1}`);
              setShowAddModal(true);
            }}
            className="px-3.5 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" /> Add Infrastructure Project
          </button>
        )}
      </div>

      {/* Projects List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {projects.map((p) => {
          return (
            <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="font-mono text-xs font-bold text-slate-500">{p.projectCode}</span>
                    <h3 className="font-bold text-[#233B63] text-sm mt-0.5">{p.title}</h3>
                    <div className="text-xs text-slate-500">{p.location}</div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                      p.status === 'Completed'
                        ? 'bg-[#DDF3EC] text-teal-800 border border-[#BBE7D7]'
                        : 'bg-[#FFF2CE] text-amber-800 border border-[#FEE398]'
                    }`}
                  >
                    {p.status}
                  </span>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Contractor / Implementer:</span>
                    <strong className="text-slate-800">{p.contractorOrInHouse}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Contract Amount:</span>
                    <strong className="text-slate-800 font-mono">₱{p.contractAmount.toLocaleString()}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Timeline:</span>
                    <span>{p.startDate} to {p.targetEndDate}</span>
                  </div>
                </div>

                {/* Progress bar */}
                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-slate-600">Physical Accomplishment</span>
                    <span className="text-[#233B63] tabular-nums font-mono">{p.progressPercent}%</span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-[#233B63] h-2 rounded-full transition-all duration-300"
                      style={{ width: `${p.progressPercent}%` }}
                    ></div>
                  </div>
                </div>

                {p.inspectorNotes && (
                  <div className="text-[11px] text-slate-500 bg-blue-50/50 p-2.5 rounded-lg border border-blue-100">
                    <strong>Site Inspection Note:</strong> {p.inspectorNotes}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-end">
                <button
                  onClick={() => {
                    setEditingProject(p);
                    setEditProgress(p.progressPercent);
                    setEditStatus(p.status);
                    setEditNotes(p.inspectorNotes || '');
                  }}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 shadow-2xs"
                >
                  <Edit2 className="w-3.5 h-3.5" /> Update Progress
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* ADD PROJECT MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-[#233B63]">Enroll New Public Works Project</h3>
              <button onClick={() => setShowAddModal(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleSaveProject} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Project Code *</label>
                  <input
                    type="text"
                    required
                    value={projectCode}
                    onChange={(e) => setProjectCode(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500 font-mono"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Location / Purok *</label>
                  <input
                    type="text"
                    required
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Purok 3 Riverside"
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Project Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Concreting of Drainage Canal"
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Contractor / Implementer *</label>
                  <input
                    type="text"
                    required
                    value={contractorOrInHouse}
                    onChange={(e) => setContractorOrInHouse(e.target.value)}
                    placeholder="Contractor or In-house Tanod/Labor"
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Contract Amount (₱) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={contractAmount}
                    onChange={(e) => setContractAmount(Number(e.target.value))}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500 font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Start Date</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Target End Date</label>
                  <input
                    type="date"
                    value={targetEndDate}
                    onChange={(e) => setTargetEndDate(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white font-semibold rounded-lg"
                >
                  Save Project Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* UPDATE PROGRESS MODAL */}
      {editingProject && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-[#233B63]">Update Project Status ({editingProject.projectCode})</h3>
              <button onClick={() => setEditingProject(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleUpdateProgress} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Physical Completion (%) *</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  required
                  value={editProgress}
                  onChange={(e) => setEditProgress(Number(e.target.value))}
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500 font-mono text-base font-bold"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as ProjectRecord['status'])}
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                >
                  <option value="Ongoing">Ongoing</option>
                  <option value="Completed">Completed</option>
                  <option value="Suspended">Suspended</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Site Inspection Notes</label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Record findings from committee site visit..."
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingProject(null)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white font-semibold rounded-lg"
                >
                  Save Progress Update
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
