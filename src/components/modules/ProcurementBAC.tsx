import React, { useState } from 'react';
import {
  ShoppingBag,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  ShieldAlert,
  ArrowRight,
  X,
  FileCheck2,
  Check,
  FileText,
  Trash2,
  Edit2,
  Layers,
  Scale,
} from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import { PurchaseRequest, RequestForQuotation, RfqStatus, BacResolution } from '../../types/bpms.ts';

export const ProcurementBAC: React.FC = () => {
  const {
    purchaseRequests,
    rfqs,
    bacResolutions,
    ppas,
    addPurchaseRequest,
    certifyPrFunds,
    approvePrCaptain,
    issuePurchaseOrder,
    addRfq,
    updateRfq,
    deleteRfq,
    addBacResolution,
    deleteBacResolution,
    currentUser,
    canAddRecords,
    canDeleteRecords,
  } = useBPMS();

  const [activeTab, setActiveTab] = useState<'prs' | 'rfqs' | 'resolutions'>('prs');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showRfqModal, setShowRfqModal] = useState(false);
  const [showResoModal, setShowResoModal] = useState(false);
  const [awardModalPr, setAwardModalPr] = useState<PurchaseRequest | null>(null);

  // Resolution Form State
  const [resoNumber, setResoNumber] = useState('');
  const [resoProjectName, setResoProjectName] = useState('');
  const [resoBudget, setResoBudget] = useState(100000);
  const [resoStatus, setResoStatus] = useState<BacResolution['status']>('Approved');
  const [resoMode, setResoMode] = useState('Small Value Procurement');
  const [resoSupplier, setResoSupplier] = useState('');
  const [resoRemarks, setResoRemarks] = useState('');

  // Form State
  const [prNumber, setPrNumber] = useState('');
  const [linkedPpaId, setLinkedPpaId] = useState(ppas[0]?.id || '');
  const [requestingOffice, setRequestingOffice] = useState('Committee on Public Works');
  const [itemDescription, setItemDescription] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [unit, setUnit] = useState('lot');
  const [estimatedCost, setEstimatedCost] = useState(50000);
  const [procurementMethod, setProcurementMethod] = useState<PurchaseRequest['procurementMethod']>('Small Value Procurement');

  // Hard Stop Modal State
  const [hardStopError, setHardStopError] = useState<{ title: string; message: string; action: string } | null>(null);

  // Award PO State
  const [supplierName, setSupplierName] = useState('');
  const [awardedPrice, setAwardedPrice] = useState(0);

  // RFQ Form State
  const [editingRfqId, setEditingRfqId] = useState<string | null>(null);
  const [rfqNumber, setRfqNumber] = useState('');
  const [rfqTitle, setRfqTitle] = useState('');
  const [rfqLinkedPrId, setRfqLinkedPrId] = useState('');
  const [rfqProcMode, setRfqProcMode] = useState<RequestForQuotation['procurementMode']>('Small Value Procurement');
  const [rfqAbc, setRfqAbc] = useState(100000);
  const [rfqDeadline, setRfqDeadline] = useState('2026-10-31');
  const [rfqStatus, setRfqStatus] = useState<RfqStatus>('Published');
  const [rfqSuppliers, setRfqSuppliers] = useState(2);
  const [rfqRemarks, setRfqRemarks] = useState('');

  const selectedPpa = ppas.find((p) => p.id === linkedPpaId);
  const availablePpaBalance = selectedPpa ? selectedPpa.approvedBudget - selectedPpa.obligatedAmount : 0;

  const handleSavePr = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemDescription || !prNumber) return;

    const res = addPurchaseRequest({
      prNumber,
      linkedPpaId,
      requestingOffice,
      itemDescription,
      quantity,
      unit,
      estimatedCost,
      procurementMethod,
      requestedBy: currentUser.name,
    });

    if (!res.valid) {
      setHardStopError({
        title: res.title || 'Hard Stop: Procurement Blocked',
        message: res.message || 'Cannot commit PR.',
        action: res.suggestedAction || 'Review budget appropriations.',
      });
    } else {
      setShowAddModal(false);
      setPrNumber('');
      setItemDescription('');
    }
  };

  const handleConfirmAward = () => {
    if (awardModalPr && supplierName) {
      const poNum = `PO-2026-${Math.floor(100 + Math.random() * 900)}`;
      issuePurchaseOrder(awardModalPr.id, supplierName, awardedPrice || awardModalPr.estimatedCost, poNum);
      setAwardModalPr(null);
      setSupplierName('');
    }
  };

  const handleOpenAddRfq = (prefillPr?: PurchaseRequest) => {
    setEditingRfqId(null);
    setRfqNumber(`RFQ-2026-${String(rfqs.length + 10).padStart(3, '0')}`);
    if (prefillPr) {
      setRfqTitle(prefillPr.itemDescription);
      setRfqLinkedPrId(prefillPr.id);
      setRfqProcMode(prefillPr.procurementMethod);
      setRfqAbc(prefillPr.estimatedCost);
    } else {
      setRfqTitle('');
      setRfqLinkedPrId('');
      setRfqProcMode('Small Value Procurement');
      setRfqAbc(50000);
    }
    setRfqDeadline('2026-10-31');
    setRfqStatus('Published');
    setRfqSuppliers(2);
    setRfqRemarks('');
    setShowRfqModal(true);
  };

  const handleOpenEditRfq = (rfq: RequestForQuotation) => {
    setEditingRfqId(rfq.id);
    setRfqNumber(rfq.rfqNumber);
    setRfqTitle(rfq.title);
    setRfqLinkedPrId(rfq.linkedPrId || '');
    setRfqProcMode(rfq.procurementMode);
    setRfqAbc(rfq.abc);
    setRfqDeadline(rfq.deadline);
    setRfqStatus(rfq.status);
    setRfqSuppliers(rfq.suppliersCount || 0);
    setRfqRemarks(rfq.remarks || '');
    setShowRfqModal(true);
  };

  const handleSaveRfqForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rfqNumber || !rfqTitle) return;

    const pr = purchaseRequests.find((p) => p.id === rfqLinkedPrId);
    if (editingRfqId) {
      updateRfq(editingRfqId, {
        rfqNumber,
        title: rfqTitle,
        linkedPrId: rfqLinkedPrId || undefined,
        prNumber: pr?.prNumber,
        procurementMode: rfqProcMode,
        abc: rfqAbc,
        deadline: rfqDeadline,
        status: rfqStatus,
        suppliersCount: rfqSuppliers,
        remarks: rfqRemarks,
      });
    } else {
      addRfq({
        rfqNumber,
        title: rfqTitle,
        linkedPrId: rfqLinkedPrId || undefined,
        prNumber: pr?.prNumber,
        procurementMode: rfqProcMode,
        abc: rfqAbc,
        deadline: rfqDeadline,
        status: rfqStatus,
        suppliersCount: rfqSuppliers,
        remarks: rfqRemarks,
      });
    }
    setShowRfqModal(false);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">RA 9184 &amp; RA 12009 Procurement Modernization</span>
          </div>
          <h2 className="text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5">
            Procurement &amp; Bids and Awards Committee (BAC)
          </h2>
          
        </div>

        {canAddRecords && (
          <div className="flex items-center gap-2 shrink-0">
            {activeTab === 'prs' && (
              <button
                onClick={() => {
                  setPrNumber(`PR-2026-${String(purchaseRequests.length + 11).padStart(3, '0')}`);
                  setShowAddModal(true);
                }}
                className="px-3.5 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Create Purchase Request
              </button>
            )}
            {activeTab === 'rfqs' && (
              <button
                onClick={() => handleOpenAddRfq()}
                className="px-3.5 py-2 bg-amber-700 hover:bg-amber-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Post New RFQ
              </button>
            )}
            {activeTab === 'resolutions' && (
              <button
                onClick={() => {
                  setResoNumber(`BAC-00${bacResolutions.length + 5}`);
                  setResoProjectName('');
                  setResoBudget(100000);
                  setResoStatus('Approved');
                  setResoMode('Small Value Procurement');
                  setResoSupplier('');
                  setResoRemarks('');
                  setShowResoModal(true);
                }}
                className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> New BAC Resolution
              </button>
            )}
          </div>
        )}
      </div>

      {/* Tabs Switcher */}
      <div className="flex border-b border-slate-200 gap-2 text-xs font-semibold">
        <button
          onClick={() => setActiveTab('prs')}
          className={`pb-3 px-3 flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
            activeTab === 'prs'
              ? 'border-[#233B63] text-[#233B63] font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <ShoppingBag className="w-4 h-4" />
          <span>Purchase Requests ({purchaseRequests.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('rfqs')}
          className={`pb-3 px-3 flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
            activeTab === 'rfqs'
              ? 'border-[#233B63] text-[#233B63] font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Requests for Quotation - RFQ ({rfqs.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('resolutions')}
          className={`pb-3 px-3 flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
            activeTab === 'resolutions'
              ? 'border-[#233B63] text-[#233B63] font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Scale className="w-4 h-4" />
          <span>BAC Resolutions &amp; Awards ({bacResolutions.length})</span>
        </button>
      </div>

      {/* TAB 1: PR Table */}
      {activeTab === 'prs' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="p-3.5">PR #</th>
                  <th className="p-3.5">Item &amp; Specifications</th>
                  <th className="p-3.5">Linked PPA Budget Item</th>
                  <th className="p-3.5 text-right">Est. Cost</th>
                  <th className="p-3.5">Procurement Status</th>
                  <th className="p-3.5 text-right">Workflow Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchaseRequests.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-400">
                      No active purchase requests recorded.
                    </td>
                  </tr>
                ) : (
                  purchaseRequests.map((pr) => {
                    const ppa = ppas.find((p) => p.id === pr.linkedPpaId);
                    return (
                      <tr key={pr.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-3.5 font-mono font-bold text-slate-800">
                          {pr.prNumber}
                          {pr.poNumber && <div className="text-[10px] text-blue-700 font-semibold">{pr.poNumber}</div>}
                        </td>
                        <td className="p-3.5 max-w-xs">
                          <div className="font-bold text-[#233B63]">{pr.itemDescription}</div>
                          <div className="text-[11px] text-slate-400">Qty: {pr.quantity} {pr.unit} · Mode: {pr.procurementMethod}</div>
                        </td>
                        <td className="p-3.5">
                          <div className="font-semibold text-slate-800">{ppa?.ppaCode}: {ppa?.title}</div>
                          <div className="text-[11px] text-slate-400">{ppa?.fundSource}</div>
                        </td>
                        <td className="p-3.5 text-right font-mono tabular-nums">
                          <div className="font-bold text-slate-800">₱{pr.estimatedCost.toLocaleString()}</div>
                          {pr.awardedAmount && (
                            <div className="text-[10px] text-emerald-700 font-semibold">Award: ₱{pr.awardedAmount.toLocaleString()}</div>
                          )}
                        </td>
                        <td className="p-3.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${
                              pr.status === 'po_issued'
                                ? 'bg-[#DDF3EC] text-teal-800 border border-[#BBE7D7]'
                                : pr.status === 'captain_approved'
                                ? 'bg-blue-100 text-blue-800 border border-blue-200'
                                : pr.status === 'funds_certified'
                                ? 'bg-[#FFF2CE] text-amber-800 border border-[#FEE398]'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {pr.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="p-3.5 text-right space-x-1.5">
                          {/* Treasurer Certification */}
                          {pr.status === 'pr_submitted' && (
                            <button
                              onClick={() => certifyPrFunds(pr.id)}
                              className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold shadow-2xs cursor-pointer"
                              title="Treasurer certifies available budget appropriation"
                            >
                              Certify Funds
                            </button>
                          )}

                          {/* Captain Approval */}
                          {pr.status === 'funds_certified' && (
                            <button
                              onClick={() => approvePrCaptain(pr.id)}
                              className="px-2.5 py-1 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-semibold shadow-2xs cursor-pointer"
                            >
                              Approve PR
                            </button>
                          )}

                          {/* Issue RFQ Canvass or Award */}
                          {pr.status === 'captain_approved' && (
                            <>
                              {canAddRecords && (
                                <button
                                  onClick={() => {
                                    setActiveTab('rfqs');
                                    handleOpenAddRfq(pr);
                                  }}
                                  className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold shadow-2xs cursor-pointer"
                                  title="Solicit supplier quotes via RFQ"
                                >
                                  Canvass RFQ
                                </button>
                              )}
                              <button
                                onClick={() => {
                                  setAwardModalPr(pr);
                                  setAwardedPrice(pr.estimatedCost);
                                }}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-2xs cursor-pointer"
                              >
                                Award &amp; PO
                              </button>
                            </>
                          )}

                          {pr.status === 'po_issued' && (
                            <span className="text-[11px] text-teal-800 font-medium">
                              PO Awarded: {pr.supplierAwarded}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: RFQ Table */}
      {activeTab === 'rfqs' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm text-[#233B63] flex items-center gap-2">
                <FileText className="w-4 h-4 text-amber-700" /> Requests for Quotation (RFQ Canvass Registry)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                RA 12009 Procurement Modernization: Solicit canvass quotes from verified local merchants.
              </p>
            </div>

            {canAddRecords && (
              <button
                onClick={() => handleOpenAddRfq()}
                className="px-3.5 py-1.5 bg-amber-700 hover:bg-amber-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> Post New RFQ
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="p-3.5">RFQ #</th>
                  <th className="p-3.5">Solicitation Title &amp; Spec</th>
                  <th className="p-3.5">Procurement Mode</th>
                  <th className="p-3.5 text-right">ABC (₱)</th>
                  <th className="p-3.5">Deadline</th>
                  <th className="p-3.5">Suppliers</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rfqs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400">
                      <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs text-slate-600 font-semibold">No active Requests for Quotation.</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">All RFQs were reset or none have been published yet.</p>
                      {canAddRecords && (
                        <button
                          onClick={() => handleOpenAddRfq()}
                          className="mt-3 px-3 py-1.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-lg text-xs font-semibold cursor-pointer"
                        >
                          Create First RFQ
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  rfqs.map((rfq) => (
                    <tr key={rfq.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3.5 font-mono font-bold text-slate-800">
                        {rfq.rfqNumber}
                        {rfq.prNumber && <div className="text-[10px] text-blue-700 font-semibold">{rfq.prNumber}</div>}
                      </td>
                      <td className="p-3.5 max-w-xs">
                        <div className="font-bold text-[#233B63]">{rfq.title}</div>
                        {rfq.remarks && <div className="text-[11px] text-slate-400 mt-0.5">{rfq.remarks}</div>}
                      </td>
                      <td className="p-3.5 text-slate-600">{rfq.procurementMode}</td>
                      <td className="p-3.5 text-right font-mono tabular-nums font-bold text-slate-800">
                        ₱{rfq.abc.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-3.5 text-slate-600 font-mono text-[11px]">{rfq.deadline}</td>
                      <td className="p-3.5">
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md font-semibold text-[11px]">
                          {rfq.suppliersCount} Responded
                        </span>
                      </td>
                      <td className="p-3.5">
                        <select
                          value={rfq.status}
                          onChange={(e) => updateRfq(rfq.id, { status: e.target.value as RfqStatus })}
                          className={`px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                            rfq.status === 'Canvass Closed' || rfq.status === 'Awarded'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : rfq.status === 'Under Evaluation' || rfq.status === 'Canvass Ongoing'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-slate-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          <option value="Draft">Draft</option>
                          <option value="Published">Published</option>
                          <option value="Canvass Ongoing">Canvass Ongoing</option>
                          <option value="Under Evaluation">Under Evaluation</option>
                          <option value="Canvass Closed">Canvass Closed</option>
                          <option value="Awarded">Awarded</option>
                          <option value="Cancelled">Cancelled</option>
                        </select>
                      </td>
                      <td className="p-3.5 text-right space-x-1">
                        <button
                          onClick={() => handleOpenEditRfq(rfq)}
                          className="p-1.5 hover:bg-slate-100 text-slate-600 hover:text-blue-700 rounded-lg cursor-pointer transition-colors"
                          title="Edit RFQ"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {canDeleteRecords && (
                          <button
                            onClick={() => deleteRfq(rfq.id)}
                            className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer transition-colors"
                            title="Delete RFQ"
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
      )}

      {/* TAB 3: BAC Resolutions & Awards */}
      {activeTab === 'resolutions' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="p-3.5">Resolution #</th>
                  <th className="p-3.5">Procurement Project Title</th>
                  <th className="p-3.5">Procurement Mode</th>
                  <th className="p-3.5 text-right">Approved Budget (ABC)</th>
                  <th className="p-3.5">Awarded Supplier</th>
                  <th className="p-3.5">Adoption Date</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bacResolutions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400">
                      <div className="max-w-sm mx-auto space-y-2">
                        <Scale className="w-8 h-8 mx-auto text-slate-300" />
                        <div className="font-semibold text-slate-600">No BAC Resolutions &amp; Awards Recorded (0)</div>
                        <p className="text-[11px] text-slate-400">
                          All BAC resolutions and award notices have been erased or none have been adopted yet.
                        </p>
                        {canAddRecords && (
                          <button
                            onClick={() => {
                              setResoNumber(`BAC-00${bacResolutions.length + 5}`);
                              setResoProjectName('');
                              setResoBudget(100000);
                              setResoStatus('Approved');
                              setResoMode('Small Value Procurement');
                              setResoSupplier('');
                              setResoRemarks('');
                              setShowResoModal(true);
                            }}
                            className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1 mt-2"
                          >
                            <Plus className="w-3.5 h-3.5" /> Adopt New Resolution
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  bacResolutions.map((reso) => (
                    <tr key={reso.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3.5 font-mono font-bold text-slate-800">
                        {reso.resolutionNumber}
                      </td>
                      <td className="p-3.5 max-w-xs">
                        <div className="font-bold text-[#233B63]">{reso.projectName}</div>
                        {reso.remarks && <div className="text-[11px] text-slate-400 mt-0.5">{reso.remarks}</div>}
                      </td>
                      <td className="p-3.5 text-slate-600">{reso.modeOfProcurement || 'Small Value Procurement'}</td>
                      <td className="p-3.5 text-right font-mono tabular-nums font-bold text-slate-800">
                        ₱{reso.approvedBudget.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-3.5 text-slate-700 font-medium">
                        {reso.supplierAwarded || <span className="text-slate-400 italic">Pending Award</span>}
                      </td>
                      <td className="p-3.5 text-slate-600 font-mono text-[11px]">{reso.dateAdopted}</td>
                      <td className="p-3.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                            reso.status === 'Approved'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : reso.status === 'Pending Sign'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-slate-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          {reso.status}
                        </span>
                      </td>
                      <td className="p-3.5 text-right">
                        {canDeleteRecords && (
                          <button
                            onClick={() => deleteBacResolution(reso.id)}
                            className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer transition-colors"
                            title="Delete Resolution"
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
      )}

      {/* HARD STOP MODAL (Module 23 / Insufficient Funds) */}
      {hardStopError && (
        <div className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border-2 border-rose-400 w-full max-w-lg max-h-[90dvh] overflow-y-auto p-5 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-rose-900">{hardStopError.title}</h3>
                  <div className="text-[11px] font-semibold text-rose-600 uppercase tracking-wider mt-0.5">
                    Budget Deficiency Hard-Stop Enforced
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHardStopError(null)}
                aria-label="Close budget alert"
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
              <span className="font-bold text-slate-800 block">Recommended Resolution:</span>
              <p className="text-slate-600">{hardStopError.action}</p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setHardStopError(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-semibold"
              >
                Return to Procurement Desk
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE PURCHASE REQUEST MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-[#233B63]">Initiate Purchase Request (PR)</h3>
              <button onClick={() => setShowAddModal(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleSavePr} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">PR Reference Number *</label>
                  <input
                    type="text"
                    required
                    value={prNumber}
                    onChange={(e) => setPrNumber(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500 font-mono"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Requesting Office</label>
                  <input
                    type="text"
                    required
                    value={requestingOffice}
                    onChange={(e) => setRequestingOffice(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Linked AIP Program / Budget Item *</label>
                <select
                  required
                  value={linkedPpaId}
                  onChange={(e) => setLinkedPpaId(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500 font-medium"
                >
                  {ppas.map((p) => {
                    const balance = p.approvedBudget - p.obligatedAmount;
                    return (
                      <option key={p.id} value={p.id}>
                        {p.ppaCode}: {p.title} (Available: ₱{balance.toLocaleString()})
                      </option>
                    );
                  })}
                </select>
                {selectedPpa && (
                  <div className="text-[11px] text-slate-500 mt-1 flex justify-between">
                    <span>Fund: {selectedPpa.fundSource}</span>
                    <span className="font-bold text-blue-700">Available: ₱{availablePpaBalance.toLocaleString()}</span>
                  </div>
                )}
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Item Description &amp; Technical Specifications *</label>
                <textarea
                  required
                  rows={2}
                  value={itemDescription}
                  onChange={(e) => setItemDescription(e.target.value)}
                  placeholder="Specify brand, model, dimensions, warranty..."
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Quantity</label>
                  <input
                    type="number"
                    min={1}
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Unit</label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="sets / units"
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Estimated Cost (₱) *</label>
                  <input
                    type="number"
                    required
                    value={estimatedCost}
                    onChange={(e) => setEstimatedCost(Number(e.target.value))}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500 font-mono"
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
                  Submit for Treasurer Certification
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AWARD & ISSUE PO MODAL */}
      {awardModalPr && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-[#233B63]">Award Purchase Order (PO)</h3>
              <button onClick={() => setAwardModalPr(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl space-y-1 text-xs">
              <div>PR: <strong className="font-mono">{awardModalPr.prNumber}</strong></div>
              <div>Requirement: <strong>{awardModalPr.itemDescription}</strong></div>
              <div>Estimated ABC: ₱{awardModalPr.estimatedCost.toLocaleString()}</div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Winning Supplier Name *</label>
                <input
                  type="text"
                  required
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="e.g. SolTek Green Energy Solutions"
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Awarded Contract Amount (₱) *</label>
                <input
                  type="number"
                  required
                  value={awardedPrice}
                  onChange={(e) => setAwardedPrice(Number(e.target.value))}
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500 font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setAwardModalPr(null)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmAward}
                disabled={!supplierName}
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold rounded-lg cursor-pointer"
              >
                Commit Award &amp; Obligate Funds
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POST / EDIT RFQ MODAL */}
      {showRfqModal && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-5 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-amber-700" />
                <h3 className="font-bold text-sm text-[#233B63]">
                  {editingRfqId ? 'Edit Request for Quotation (RFQ)' : 'Post New Request for Quotation (RFQ)'}
                </h3>
              </div>
              <button
                onClick={() => setShowRfqModal(false)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRfqForm} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">RFQ Reference # *</label>
                  <input
                    type="text"
                    required
                    value={rfqNumber}
                    onChange={(e) => setRfqNumber(e.target.value)}
                    placeholder="e.g. RFQ-2026-006"
                    className="w-full p-2 border border-slate-300 rounded-xl font-mono text-xs focus:outline-blue-500 bg-slate-50/50"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Procurement Method *</label>
                  <select
                    value={rfqProcMode}
                    onChange={(e) => setRfqProcMode(e.target.value as RequestForQuotation['procurementMode'])}
                    className="w-full p-2 border border-slate-300 rounded-xl focus:outline-blue-500 bg-slate-50/50"
                  >
                    <option value="Small Value Procurement">Small Value Procurement</option>
                    <option value="Shopping">Shopping</option>
                    <option value="Public Bidding">Public Bidding</option>
                    <option value="Emergency Cases">Emergency Cases</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Solicitation Title &amp; Scope *</label>
                <textarea
                  rows={2}
                  required
                  value={rfqTitle}
                  onChange={(e) => setRfqTitle(e.target.value)}
                  placeholder="e.g. Supply and Delivery of 25 Units Solar Streetlights with Galvanized Poles"
                  className="w-full p-2 border border-slate-300 rounded-xl focus:outline-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Link to Approved Purchase Request (Optional)</label>
                <select
                  value={rfqLinkedPrId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setRfqLinkedPrId(id);
                    const pr = purchaseRequests.find((p) => p.id === id);
                    if (pr && !rfqTitle) {
                      setRfqTitle(pr.itemDescription);
                      setRfqAbc(pr.estimatedCost);
                      setRfqProcMode(pr.procurementMethod);
                    }
                  }}
                  className="w-full p-2 border border-slate-300 rounded-xl focus:outline-blue-500 bg-slate-50/50 font-mono text-[11px]"
                >
                  <option value="">-- Standalone Soliciation / No PR Linked --</option>
                  {purchaseRequests.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.prNumber}: {pr.itemDescription.substring(0, 45)}... (₱{pr.estimatedCost.toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Approved Budget (ABC ₱) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={rfqAbc}
                    onChange={(e) => setRfqAbc(Number(e.target.value) || 0)}
                    className="w-full p-2 border border-slate-300 rounded-xl font-mono focus:outline-blue-500"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Quotation Deadline *</label>
                  <input
                    type="date"
                    required
                    value={rfqDeadline}
                    onChange={(e) => setRfqDeadline(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-xl font-mono focus:outline-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Solicitation Status *</label>
                  <select
                    value={rfqStatus}
                    onChange={(e) => setRfqStatus(e.target.value as RfqStatus)}
                    className="w-full p-2 border border-slate-300 rounded-xl focus:outline-blue-500 bg-slate-50/50"
                  >
                    <option value="Draft">Draft</option>
                    <option value="Published">Published</option>
                    <option value="Canvass Ongoing">Canvass Ongoing</option>
                    <option value="Under Evaluation">Under Evaluation</option>
                    <option value="Canvass Closed">Canvass Closed</option>
                    <option value="Awarded">Awarded</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Verified Suppliers Responding</label>
                  <input
                    type="number"
                    min="0"
                    value={rfqSuppliers}
                    onChange={(e) => setRfqSuppliers(Number(e.target.value) || 0)}
                    className="w-full p-2 border border-slate-300 rounded-xl font-mono focus:outline-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Canvass Remarks &amp; BAC Notes</label>
                <input
                  type="text"
                  value={rfqRemarks}
                  onChange={(e) => setRfqRemarks(e.target.value)}
                  placeholder="e.g. Posted in 3 conspicuous places as required by RA 9184"
                  className="w-full p-2 border border-slate-300 rounded-xl focus:outline-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowRfqModal(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded-xl text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white font-semibold rounded-xl cursor-pointer"
                >
                  {editingRfqId ? 'Save Changes' : 'Publish RFQ Solicitation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* NEW BAC RESOLUTION MODAL */}
      {showResoModal && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-teal-50/60">
              <div className="flex items-center gap-2">
                <Scale className="w-5 h-5 text-teal-700" />
                <h3 className="text-sm font-bold text-teal-950">Adopt Bids &amp; Awards Committee Resolution</h3>
              </div>
              <button
                onClick={() => setShowResoModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!resoNumber.trim() || !resoProjectName.trim()) return;
                addBacResolution({
                  resolutionNumber: resoNumber.trim(),
                  projectName: resoProjectName.trim(),
                  approvedBudget: Number(resoBudget) || 0,
                  status: resoStatus,
                  dateAdopted: new Date().toISOString().split('T')[0],
                  modeOfProcurement: resoMode,
                  supplierAwarded: resoSupplier.trim() || undefined,
                  remarks: resoRemarks.trim() || undefined,
                });
                setShowResoModal(false);
              }}
              className="p-5 space-y-3.5 text-xs"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Resolution Number *</label>
                  <input
                    type="text"
                    required
                    value={resoNumber}
                    onChange={(e) => setResoNumber(e.target.value)}
                    placeholder="e.g. BAC-005"
                    className="w-full p-2 border border-slate-300 rounded-xl font-mono focus:outline-blue-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Status</label>
                  <select
                    value={resoStatus}
                    onChange={(e) => setResoStatus(e.target.value as BacResolution['status'])}
                    className="w-full p-2 border border-slate-300 rounded-xl focus:outline-blue-500 font-semibold"
                  >
                    <option value="Approved">Approved</option>
                    <option value="Pending Sign">Pending Sign</option>
                    <option value="Under Evaluation">Under Evaluation</option>
                    <option value="Deferred">Deferred</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Procurement Project Title *</label>
                <input
                  type="text"
                  required
                  value={resoProjectName}
                  onChange={(e) => setResoProjectName(e.target.value)}
                  placeholder="e.g. Purchase of Community Disaster Equipment"
                  className="w-full p-2 border border-slate-300 rounded-xl focus:outline-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Approved Budget / ABC (₱)</label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    value={resoBudget}
                    onChange={(e) => setResoBudget(Number(e.target.value) || 0)}
                    className="w-full p-2 border border-slate-300 rounded-xl font-mono focus:outline-blue-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Procurement Mode</label>
                  <select
                    value={resoMode}
                    onChange={(e) => setResoMode(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-xl focus:outline-blue-500"
                  >
                    <option value="Small Value Procurement">Small Value Procurement</option>
                    <option value="Shopping">Shopping</option>
                    <option value="Public Bidding">Public Bidding</option>
                    <option value="Emergency Cases">Emergency Cases</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Awarded Supplier / Contractor</label>
                <input
                  type="text"
                  value={resoSupplier}
                  onChange={(e) => setResoSupplier(e.target.value)}
                  placeholder="e.g. SolTek Green Energy Solutions"
                  className="w-full p-2 border border-slate-300 rounded-xl focus:outline-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Committee Notes &amp; Legal Basis</label>
                <input
                  type="text"
                  value={resoRemarks}
                  onChange={(e) => setResoRemarks(e.target.value)}
                  placeholder="e.g. Pursuant to RA 9184 and RA 12009 Procurement Modernization"
                  className="w-full p-2 border border-slate-300 rounded-xl focus:outline-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowResoModal(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded-xl text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-xl cursor-pointer"
                >
                  Adopt BAC Resolution
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
