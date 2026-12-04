import React, { useState } from 'react';
import { Scroll, Plus, Search, CheckCircle2, Clock, Eye, X, Vote } from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import { LegislativeMeasure } from '../../types/bpms.ts';

export const SanggunianLegislative: React.FC = () => {
  const { legislation, addLegislativeMeasure, updateLegislativeStatus, currentUser, canAddRecords } = useBPMS();
  const [search, setSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);

  // Form State
  const [type, setType] = useState<LegislativeMeasure['type']>('Resolution');
  const [refNumber, setRefNumber] = useState('');
  const [title, setTitle] = useState('');
  const [committee, setCommittee] = useState('Committee on Rules & Ordinances');
  const [summary, setSummary] = useState('');

  const handleSaveMeasure = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !refNumber) return;

    addLegislativeMeasure({
      type,
      referenceNumber: refNumber,
      title,
      authorKagawad: currentUser.name,
      committee,
      dateProposed: new Date().toISOString().split('T')[0],
      status: 'First Reading',
      summary,
      votingSummary: { yesVotes: 7, noVotes: 0, abstainVotes: 0 },
    });

    setShowAddModal(false);
  };

  const filteredLegislation = legislation.filter((l) => {
    const q = search.toLowerCase();
    return (
      (l.referenceNumber || '').toLowerCase().includes(q) ||
      (l.title || '').toLowerCase().includes(q) ||
      (l.committee || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Sangguniang Barangay Legislative Tracking</span>
          </div>
          <h2 className="text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5">
            Ordinances &amp; Council Resolutions
          </h2>
          
        </div>

        {canAddRecords && (
          <button
            onClick={() => setShowAddModal(true)}
            className="px-3.5 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" /> Propose New Measure
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="p-3.5">Measure #</th>
                <th className="p-3.5">Title &amp; Summary</th>
                <th className="p-3.5">Sponsor &amp; Committee</th>
                <th className="p-3.5">Voting Result</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLegislation.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="p-3.5 font-mono font-bold text-slate-800">
                    <span className="block">{l.referenceNumber}</span>
                    <span className="text-[10px] text-slate-400 font-normal">{l.type}</span>
                  </td>
                  <td className="p-3.5 max-w-md">
                    <div className="font-bold text-[#233B63]">{l.title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{l.summary}</div>
                  </td>
                  <td className="p-3.5">
                    <div className="font-semibold text-slate-800">{l.authorKagawad}</div>
                    <div className="text-[11px] text-slate-400">{l.committee}</div>
                  </td>
                  <td className="p-3.5">
                    {l.votingSummary ? (
                      <span className="text-emerald-700 font-bold">
                        {l.votingSummary.yesVotes} Yes / {l.votingSummary.noVotes} No
                      </span>
                    ) : (
                      <span className="text-slate-400">Unvoted</span>
                    )}
                  </td>
                  <td className="p-3.5">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                        l.status === 'Enacted' || l.status === 'Transmitted'
                          ? 'bg-[#DDF3EC] text-teal-800 border border-[#BBE7D7]'
                          : 'bg-[#FFF2CE] text-amber-800 border border-[#FEE398]'
                      }`}
                    >
                      {l.status}
                    </span>
                  </td>
                  <td className="p-3.5 text-right space-x-1">
                    {l.status !== 'Enacted' && l.status !== 'Transmitted' && (
                      <button
                        onClick={() => updateLegislativeStatus(l.id, 'Enacted')}
                        className="px-2.5 py-1 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold shadow-2xs"
                      >
                        Enact Measure
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* NEW MEASURE MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-[#233B63]">Draft Legislative Measure</h3>
              <button onClick={() => setShowAddModal(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleSaveMeasure} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Type</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as LegislativeMeasure['type'])}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="Resolution">Resolution</option>
                    <option value="Ordinance">Ordinance</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Reference Number *</label>
                  <input
                    type="text"
                    required
                    value={refNumber}
                    onChange={(e) => setRefNumber(e.target.value)}
                    placeholder="e.g. RES-2026-019"
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Committee Referral</label>
                <input
                  type="text"
                  required
                  value={committee}
                  onChange={(e) => setCommittee(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Official Title of the measure..."
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Summary / Explanatory Note</label>
                <textarea
                  rows={3}
                  required
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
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
                  Submit for Plenary
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
