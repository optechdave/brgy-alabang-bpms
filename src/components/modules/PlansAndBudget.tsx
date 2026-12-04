import React, { useState } from 'react';
import { PieChart, Plus, Search, Coins, TrendingUp, AlertCircle, ArrowUpRight, Edit2, X, Check, Trash2 } from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import { BudgetPPA } from '../../types/bpms.ts';

export const PlansAndBudget: React.FC = () => {
  const { ppas, currentTenant, addPPA, updatePPA, deletePPA, canAddRecords, canDeleteRecords } = useBPMS();
  const [selectedFund, setSelectedFund] = useState<string>('All');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingPpa, setEditingPpa] = useState<BudgetPPA | null>(null);

  // Form State
  const [ppaCode, setPpaCode] = useState('');
  const [title, setTitle] = useState('');
  const [sector, setSector] = useState<BudgetPPA['sector']>('Economic Services');
  const [fundSource, setFundSource] = useState<BudgetPPA['fundSource']>('20% Development Fund');
  const [approvedBudget, setApprovedBudget] = useState(250000);
  const [responsibleCommittee, setResponsibleCommittee] = useState('Committee on Public Works');
  const [targetCompletionDate, setTargetCompletionDate] = useState('2026-12-31');

  // Edit Form State
  const [editTitle, setEditTitle] = useState('');
  const [editSector, setEditSector] = useState<BudgetPPA['sector']>('Economic Services');
  const [editFundSource, setEditFundSource] = useState<BudgetPPA['fundSource']>('20% Development Fund');
  const [editApprovedBudget, setEditApprovedBudget] = useState(0);
  const [editCommittee, setEditCommittee] = useState('');

  const startEdit = (p: BudgetPPA) => {
    setEditingPpa(p);
    setEditTitle(p.title);
    setEditSector(p.sector);
    setEditFundSource(p.fundSource);
    setEditApprovedBudget(p.approvedBudget);
    setEditCommittee(p.responsibleCommittee);
  };

  const handleUpdatePpa = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPpa) return;

    updatePPA(editingPpa.id, {
      title: editTitle,
      sector: editSector,
      fundSource: editFundSource,
      approvedBudget: editApprovedBudget,
      responsibleCommittee: editCommittee,
    });

    setEditingPpa(null);
  };

  const handleSavePpa = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ppaCode || !title) return;

    addPPA({
      ppaCode,
      title,
      sector,
      fundSource,
      approvedBudget,
      obligatedAmount: 0,
      disbursedAmount: 0,
      year: 2026,
      responsibleCommittee,
      targetCompletionDate,
      status: 'Approved',
    });

    setShowAddModal(false);
    setPpaCode('');
    setTitle('');
  };

  const annualBudgetAmount = currentTenant.annualBudget ?? 0;
  const supplementalBudgetAmount = currentTenant.supplementalBudget ?? 0;
  const totalAuthorizedBudget = annualBudgetAmount + supplementalBudgetAmount;

  const totalApproved = ppas.reduce((s, p) => s + p.approvedBudget, 0);
  const totalObligated = ppas.reduce((s, p) => s + p.obligatedAmount, 0);
  const totalDisbursed = ppas.reduce((s, p) => s + p.disbursedAmount, 0);
  const totalRemaining = totalApproved - totalObligated;
  const unprogrammedReserve = Math.max(0, totalAuthorizedBudget - totalApproved);

  const filteredPpas = ppas.filter((p) => {
    return selectedFund === 'All' || p.fundSource === selectedFund;
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">BDP &amp; Annual Investment Program (AIP)</span>
          </div>
          <h2 className="text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5">
            Plans, Budget &amp; Statutory Allocations
          </h2>
          
        </div>

        {canAddRecords && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                setPpaCode(`PPA-2026-0${ppas.length + 1}`);
                setShowAddModal(true);
              }}
              className="px-3.5 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" /> Enroll New PPA Line Item
            </button>
          </div>
        )}
      </div>

      {/* Statutory Allocation Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Total Authorized Budget</span>
          <div className="text-xl font-extrabold text-[#233B63] tabular-nums mt-1">
            ₱{totalAuthorizedBudget.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-blue-700 font-medium mt-1">
            ₱{(annualBudgetAmount / 1000000).toFixed(1)}M Annual + ₱{(supplementalBudgetAmount / 1000000).toFixed(1)}M Supp.
          </div>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Total AIP Appropriation</span>
          <div className="text-xl font-extrabold text-[#233B63] tabular-nums mt-1">
            ₱{totalApproved.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Allocated in {ppas.length} AIP Items</div>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Total Obligated (Committed)</span>
          <div className="text-xl font-extrabold text-amber-900 tabular-nums mt-1">
            ₱{totalObligated.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-amber-700 font-medium mt-1">
            {((totalObligated / (totalApproved || 1)) * 100).toFixed(1)}% Obligation Rate
          </div>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Actual Disbursed (Paid)</span>
          <div className="text-xl font-extrabold text-teal-900 tabular-nums mt-1">
            ₱{totalDisbursed.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-teal-700 font-medium mt-1">Supported by Vouchers &amp; Checks</div>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Remaining Uncommitted</span>
          <div className="text-xl font-extrabold text-blue-900 tabular-nums mt-1">
            ₱{totalRemaining.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-blue-700 font-medium mt-1">Available for new PRs</div>
        </div>
      </div>

      {/* Statutory Funds Reference Bar */}
      <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-bold text-slate-700 block">
            Statutory Earmarks Tracking (RA 7160 Compliant · Calculated from ₱{annualBudgetAmount.toLocaleString()} Annual Budget):
          </span>
          <span className="text-[11px] text-blue-700 font-semibold hidden sm:inline">
            Unprogrammed Reserve: ₱{unprogrammedReserve.toLocaleString()}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
            <span className="text-slate-400 text-[10px] uppercase font-bold block">20% BDF (Dev Fund)</span>
            <div className="font-bold text-[#233B63] mt-0.5">
              ₱{(annualBudgetAmount * 0.20).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
            <span className="text-slate-400 text-[10px] uppercase font-bold block">5% BDRRMF (Disaster)</span>
            <div className="font-bold text-[#233B63] mt-0.5">
              ₱{(annualBudgetAmount * 0.05).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
            <span className="text-slate-400 text-[10px] uppercase font-bold block">10% SK Youth Fund</span>
            <div className="font-bold text-[#233B63] mt-0.5">
              ₱{(annualBudgetAmount * 0.10).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
            <span className="text-slate-400 text-[10px] uppercase font-bold block">5% GAD (Gender)</span>
            <div className="font-bold text-[#233B63] mt-0.5">
              ₱{(annualBudgetAmount * 0.05).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
            <span className="text-slate-400 text-[10px] uppercase font-bold block">1% BCPC (Children)</span>
            <div className="font-bold text-[#233B63] mt-0.5">
              ₱{(annualBudgetAmount * 0.01).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
            </div>
          </div>
        </div>
      </div>

      {/* Table of PPAs */}
      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="p-3 border-b border-slate-100 flex items-center justify-between">
          <div className="font-bold text-xs text-slate-800">Annual Investment Program (AIP) Line Items</div>
          <select
            value={selectedFund}
            onChange={(e) => setSelectedFund(e.target.value)}
            className="p-1 text-xs border border-slate-200 rounded-lg text-slate-700 bg-slate-50"
          >
            <option value="All">All Statutory Funds</option>
            <option value="20% Development Fund">20% Development Fund</option>
            <option value="5% BDRRMF">5% BDRRMF</option>
            <option value="10% SK Fund">10% SK Fund</option>
            <option value="5% GAD">5% GAD</option>
            <option value="1% BCPC">1% BCPC</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="p-3.5">PPA Code</th>
                <th className="p-3.5">Program / Project / Activity Title</th>
                <th className="p-3.5">Fund Source</th>
                <th className="p-3.5 text-right">Approved Budget</th>
                <th className="p-3.5 text-right">Obligated</th>
                <th className="p-3.5 text-right">Available Balance</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPpas.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-slate-400">
                    <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-3 text-slate-400">
                      <PieChart className="w-6 h-6" />
                    </div>
                    <div className="text-sm font-bold text-slate-700">No AIP Line Items Enrolled</div>
                    <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                      All AIP line items have been reset. Click below to program a new development Project, Program, or Activity (PPA) under the Annual Investment Program.
                    </p>
                    {canAddRecords && (
                      <button
                        type="button"
                        onClick={() => setShowAddModal(true)}
                        className="mt-4 px-4 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                      >
                        <Plus className="w-4 h-4" /> Enroll First AIP Item
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredPpas.map((p) => {
                  const balance = p.approvedBudget - p.obligatedAmount;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3.5 font-mono font-bold text-slate-800">{p.ppaCode}</td>
                      <td className="p-3.5">
                        <div className="font-bold text-[#233B63]">{p.title}</div>
                        <div className="text-[11px] text-slate-400">Sector: {p.sector} · Committee: {p.responsibleCommittee}</div>
                      </td>
                      <td className="p-3.5 font-semibold text-slate-700">{p.fundSource}</td>
                      <td className="p-3.5 text-right font-mono tabular-nums font-bold text-slate-800">
                        ₱{p.approvedBudget.toLocaleString()}
                      </td>
                      <td className="p-3.5 text-right font-mono tabular-nums text-amber-800 font-semibold">
                        ₱{p.obligatedAmount.toLocaleString()}
                      </td>
                      <td className="p-3.5 text-right font-mono tabular-nums font-bold text-emerald-800">
                        ₱{balance.toLocaleString()}
                      </td>
                      <td className="p-3.5">
                        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#DDF3EC] text-teal-800 border border-[#BBE7D7]">
                          {p.status}
                        </span>
                      </td>
                      <td className="p-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => startEdit(p)}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                            title="Edit AIP PPA"
                          >
                            <Edit2 className="w-3 h-3" /> Edit
                          </button>
                          {canDeleteRecords && (
                            <button
                              onClick={() => deletePPA(p.id)}
                              className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold inline-flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                              title="Delete AIP PPA"
                            >
                              <Trash2 className="w-3 h-3" /> Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ENROLL PPA MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-[#233B63]">Enroll New AIP Budget Item</h3>
              <button onClick={() => setShowAddModal(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleSavePpa} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">PPA Code *</label>
                  <input
                    type="text"
                    required
                    value={ppaCode}
                    onChange={(e) => setPpaCode(e.target.value)}
                    placeholder="e.g. PPA-2026-05"
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500 font-mono"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Sector *</label>
                  <select
                    value={sector}
                    onChange={(e) => setSector(e.target.value as BudgetPPA['sector'])}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="General Public Services">General Public Services</option>
                    <option value="Economic Services">Economic Services</option>
                    <option value="Social Services">Social Services</option>
                    <option value="Other Services">Other Services</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Program / Project Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Installation of Solar LED Streetlights"
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Fund Source *</label>
                  <select
                    value={fundSource}
                    onChange={(e) => setFundSource(e.target.value as BudgetPPA['fundSource'])}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="20% Development Fund">20% Development Fund</option>
                    <option value="5% BDRRMF">5% BDRRMF (Disaster)</option>
                    <option value="10% SK Fund">10% SK Fund</option>
                    <option value="5% GAD">5% GAD (Gender & Development)</option>
                    <option value="1% BCPC">1% BCPC (Children)</option>
                    <option value="General Fund">General Fund</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Approved Budget (₱) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={approvedBudget}
                    onChange={(e) => setApprovedBudget(Number(e.target.value))}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500 font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Responsible Committee</label>
                  <input
                    type="text"
                    value={responsibleCommittee}
                    onChange={(e) => setResponsibleCommittee(e.target.value)}
                    placeholder="e.g. Committee on Public Works"
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Target Completion</label>
                  <input
                    type="date"
                    value={targetCompletionDate}
                    onChange={(e) => setTargetCompletionDate(e.target.value)}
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
                  Save AIP Line Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT PPA MODAL */}
      {editingPpa && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-[#233B63]">Edit AIP Budget Item ({editingPpa.ppaCode})</h3>
              <button onClick={() => setEditingPpa(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleUpdatePpa} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Program / Project Title *</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Sector *</label>
                  <select
                    value={editSector}
                    onChange={(e) => setEditSector(e.target.value as BudgetPPA['sector'])}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="General Public Services">General Public Services</option>
                    <option value="Economic Services">Economic Services</option>
                    <option value="Social Services">Social Services</option>
                    <option value="Other Services">Other Services</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Fund Source *</label>
                  <select
                    value={editFundSource}
                    onChange={(e) => setEditFundSource(e.target.value as BudgetPPA['fundSource'])}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="20% Development Fund">20% Development Fund</option>
                    <option value="5% BDRRMF">5% BDRRMF (Disaster)</option>
                    <option value="10% SK Fund">10% SK Fund</option>
                    <option value="5% GAD">5% GAD (Gender & Development)</option>
                    <option value="1% BCPC">1% BCPC (Children)</option>
                    <option value="General Fund">General Fund</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Approved Budget (₱) *</label>
                  <input
                    type="number"
                    required
                    min={editingPpa.obligatedAmount}
                    value={editApprovedBudget}
                    onChange={(e) => setEditApprovedBudget(Number(e.target.value))}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500 font-mono font-bold"
                  />
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Obligated: ₱{editingPpa.obligatedAmount.toLocaleString()}
                  </div>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Responsible Committee</label>
                  <input
                    type="text"
                    value={editCommittee}
                    onChange={(e) => setEditCommittee(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingPpa(null)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white font-semibold rounded-lg"
                >
                  Save Changes to PPA
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
