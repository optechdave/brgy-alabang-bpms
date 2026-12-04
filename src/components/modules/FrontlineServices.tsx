import React, { useState } from 'react';
import {
  FileText,
  Search,
  Plus,
  Printer,
  CreditCard,
  Check,
  X,
  Pencil,
  Trash2,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import { CertificateType, RequestStatus, ServiceRequest } from '../../types/bpms.ts';
import { PrintDocumentModal } from './PrintDocumentModal.tsx';
import { ResidentSearchSelect } from '../common/ResidentSearchSelect.tsx';

export const FrontlineServices: React.FC = () => {
  const {
    serviceRequests,
    residents,
    createServiceRequest,
    updateServiceRequest,
    deleteServiceRequest,
    processPayment,
    approveServiceRequest,
    getResidentOpenCases,
    findDuplicateServiceRequest,
    checkServiceRequestEligibility,
    setActiveModule,
    currentUser,
    currentTenant,
    allUsers,
    canAddRecords,
    canDeleteRecords,
    canPrintRecords,
  } = useBPMS();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [showNewModal, setShowNewModal] = useState(false);
  const [viewingRequest, setViewingRequest] = useState<ServiceRequest | null>(null);

  // Mobile/Detail View & Edit/Delete State
  const [detailRequestId, setDetailRequestId] = useState<string | null>(null);
  const [editingRequest, setEditingRequest] = useState<ServiceRequest | null>(null);
  const [confirmDeleteRequest, setConfirmDeleteRequest] = useState(false);
  const [confirmDeleteRowId, setConfirmDeleteRowId] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Cashier Payment Modal
  const [payingRequest, setPayingRequest] = useState<ServiceRequest | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'Digital LGU Pay'>('Cash');

  // Form State (shared for New & Edit)
  const [selectedResidentId, setSelectedResidentId] = useState('');
  const [certType, setCertType] = useState<CertificateType>('barangay_clearance');
  const [purpose, setPurpose] = useState('Local Employment / Job Application');
  const [editStatus, setEditStatus] = useState<RequestStatus>('pending_payment');
  const [formError, setFormError] = useState<string | null>(null);

  const activeDetailRequest = detailRequestId
    ? serviceRequests.find((r) => r.id === detailRequestId) || null
    : null;

  // Calculate default fees based on standard Philippine barangay revenue schedule
  const getFeeForType = (type: CertificateType, isJobseeker: boolean, isIndigent: boolean) => {
    if (type === 'first_time_jobseeker' || isJobseeker)
      return { fee: 0, exempt: true, basis: 'Republic Act No. 11261 (First Time Jobseekers Act)' };
    if (type === 'certificate_of_indigency' || isIndigent)
      return { fee: 0, exempt: true, basis: 'Barangay Indigency Ordinance / 4Ps Beneficiary' };
    if (type === 'business_clearance') return { fee: 500, exempt: false, basis: undefined };
    if (type === 'barangay_clearance') return { fee: 100, exempt: false, basis: undefined };
    if (type === 'certificate_of_residency') return { fee: 80, exempt: false, basis: undefined };
    return { fee: 50, exempt: false, basis: undefined };
  };

  const selectedResident = residents.find((r) => r.id === selectedResidentId);
  const feeAssessment = getFeeForType(
    certType,
    selectedResident?.isFirstTimeJobseeker || false,
    selectedResident?.is4PsBeneficiary || false
  );

  const selectedResidentOpenCases =
    !editingRequest && selectedResident
      ? getResidentOpenCases(selectedResident.id, `${selectedResident.firstName} ${selectedResident.lastName}`)
      : { openBlotters: [], openLuponCases: [], hasOpenCase: false };

  const existingDuplicateRequest =
    !editingRequest && selectedResident
      ? findDuplicateServiceRequest(selectedResident.id, certType)
      : null;

  const isNewRequestBlocked =
    !editingRequest &&
    Boolean(selectedResident) &&
    (selectedResidentOpenCases.hasOpenCase || Boolean(existingDuplicateRequest));

  const openNewRequestModal = () => {
    setEditingRequest(null);
    setSelectedResidentId('');
    setCertType('barangay_clearance');
    setPurpose('Local Employment / Job Application');
    setEditStatus('pending_payment');
    setFormError(null);
    setShowNewModal(true);
  };

  const openEditRequestModal = (req: ServiceRequest) => {
    setEditingRequest(req);
    setSelectedResidentId(req.residentId);
    setCertType(req.certificateType);
    setPurpose(req.purpose);
    setEditStatus(req.status);
    setFormError(null);
    setConfirmDeleteRowId(null);
    setShowNewModal(true);
  };

  const handleSaveRequest = (e: React.FormEvent) => {
    e.preventDefault();

    if (editingRequest) {
      const applicantName = selectedResident
        ? `${selectedResident.firstName} ${selectedResident.lastName}`
        : editingRequest.applicantName;
      const applicantAddress = selectedResident
        ? `${selectedResident.streetAddress}, ${selectedResident.purok}`
        : editingRequest.applicantAddress;

      const updatedFee = selectedResident
        ? feeAssessment
        : getFeeForType(certType, false, false);

      updateServiceRequest(editingRequest.id, {
        certificateType: certType,
        residentId: selectedResident?.id || editingRequest.residentId,
        applicantName,
        applicantAddress,
        purpose: purpose.trim(),
        feeAmount: updatedFee.fee,
        isExempted: updatedFee.exempt,
        exemptionLegalBasis: updatedFee.basis,
        status: editStatus,
      });

      setStatusBanner(`Updated request ${editingRequest.referenceNumber} (${applicantName}).`);
      setEditingRequest(null);
      setShowNewModal(false);
      return;
    }

    if (!selectedResident) return;

    const eligibility = checkServiceRequestEligibility(
      selectedResident.id,
      certType,
      `${selectedResident.firstName} ${selectedResident.lastName}`
    );
    if (!eligibility.valid) {
      setFormError(eligibility.message || 'This request cannot be created right now.');
      return;
    }

    const created = createServiceRequest({
      certificateType: certType,
      residentId: selectedResident.id,
      applicantName: `${selectedResident.firstName} ${selectedResident.lastName}`,
      applicantAddress: `${selectedResident.streetAddress}, ${selectedResident.purok}`,
      purpose: purpose.trim(),
      feeAmount: feeAssessment.fee,
      isExempted: feeAssessment.exempt,
      exemptionLegalBasis: feeAssessment.basis,
    });

    if (!created) {
      setFormError('Request blocked due to active case hold or duplicate certificate request.');
      return;
    }

    setFormError(null);
    setShowNewModal(false);
    setSelectedResidentId('');
  };

  const handleConfirmPayment = () => {
    if (payingRequest) {
      processPayment(payingRequest.id, paymentMethod, currentUser.name);
      setPayingRequest(null);
    }
  };

  const filteredRequests = serviceRequests.filter((r) => {
    const q = search.toLowerCase();
    const matchesSearch =
      (r.applicantName || '').toLowerCase().includes(q) ||
      (r.referenceNumber || '').toLowerCase().includes(q) ||
      (r.purpose || '').toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || r.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const statusCounts = {
    all: serviceRequests.length,
    pending_payment: serviceRequests.filter((r) => r.status === 'pending_payment').length,
    pending_approval: serviceRequests.filter((r) => r.status === 'pending_approval').length,
    issued: serviceRequests.filter((r) => r.status === 'issued').length,
    rejected: serviceRequests.filter((r) => r.status === 'rejected').length,
  };

  const getStatusBadgeClass = (status: RequestStatus) => {
    if (status === 'issued') return 'bg-[#DDF3EC] text-teal-800 border border-[#BBE7D7]';
    if (status === 'pending_approval') return 'bg-[#FFF2CE] text-amber-800 border border-[#FEE398]';
    if (status === 'pending_payment') return 'bg-rose-50 text-rose-700 border border-rose-200';
    return 'bg-slate-100 text-slate-700 border border-slate-200';
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Citizen Frontline Services</span>
          </div>
          <h2 className="text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5">
            Clearance &amp; Certificate Issuance Desk
          </h2>
        </div>

        {canAddRecords && (
          <button
            onClick={openNewRequestModal}
            className="px-3.5 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> New Certificate Request
          </button>
        )}
      </div>

      {/* Status Banner */}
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

      {/* Filter and stats row */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200/80">
        <div className="relative flex-1 w-full">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by applicant name, reference number..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        </div>

        {/* Mobile-only Status Dropdown (replaces horizontal scroll tabs on mobile) */}
        <div className="md:hidden w-full">
          <select
            aria-label="Filter by request status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-[#F4F7FB] border border-slate-200 rounded-xl font-medium text-slate-700 focus:bg-white focus:outline-blue-500"
          >
            <option value="all">All Statuses ({statusCounts.all})</option>
            <option value="pending_payment">Pending Payment ({statusCounts.pending_payment})</option>
            <option value="pending_approval">Pending Approval ({statusCounts.pending_approval})</option>
            <option value="issued">Issued ({statusCounts.issued})</option>
            {statusCounts.rejected > 0 && (
              <option value="rejected">Rejected ({statusCounts.rejected})</option>
            )}
          </select>
        </div>

        {/* Desktop Status Pills (unchanged on md+) */}
        <div className="hidden md:flex items-center gap-1.5 overflow-x-auto text-xs w-auto">
          {['all', 'pending_payment', 'pending_approval', 'issued'].map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === s ? 'bg-[#233B63] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {s.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Mobile-only Requests List: Ref # & Applicant Name only, clickable, zero horizontal scroll */}
      <div className="md:hidden bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] font-bold border-b border-slate-200 px-3.5 py-2.5 flex items-center gap-3">
          <span className="w-[116px] shrink-0">Ref #</span>
          <span className="flex-1 min-w-0">Applicant Name</span>
        </div>
        <div className="divide-y divide-slate-100">
          {filteredRequests.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No requests found matching criteria.
            </div>
          ) : (
            filteredRequests.map((req) => (
              <button
                key={req.id}
                type="button"
                onClick={() => {
                  setConfirmDeleteRequest(false);
                  setDetailRequestId(req.id);
                }}
                className="w-full text-left px-3.5 py-3 flex items-center gap-3 hover:bg-blue-50/50 active:bg-blue-50 transition-colors cursor-pointer"
              >
                <span className="w-[116px] shrink-0 font-mono text-xs font-bold text-slate-800 whitespace-nowrap">
                  {req.referenceNumber}
                </span>
                <span className="flex-1 min-w-0 text-xs font-bold text-[#233B63] break-words leading-snug">
                  {req.applicantName}
                </span>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Desktop Requests Table (unchanged on md+) */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="p-3.5">Ref #</th>
                <th className="p-3.5">Document Type</th>
                <th className="p-3.5">Applicant Name</th>
                <th className="p-3.5">Purpose</th>
                <th className="p-3.5">Fee &amp; Basis</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRequests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    No requests found matching criteria.
                  </td>
                </tr>
              ) : (
                filteredRequests.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-3.5 font-mono font-bold text-slate-800">
                      {req.referenceNumber}
                    </td>
                    <td className="p-3.5 font-semibold text-[#233B63] capitalize">
                      {req.certificateType.replace(/_/g, ' ')}
                    </td>
                    <td className="p-3.5">
                      <div className="font-bold text-slate-800">{req.applicantName}</div>
                      <div className="text-[11px] text-slate-400 truncate max-w-[180px]">{req.applicantAddress}</div>
                    </td>
                    <td className="p-3.5 text-slate-700 max-w-xs truncate">
                      {req.purpose}
                    </td>
                    <td className="p-3.5">
                      {req.isExempted ? (
                        <div>
                          <span className="font-bold text-emerald-700">₱0.00 (EXEMPT)</span>
                          <div className="text-[10px] text-emerald-600 truncate max-w-[150px]">{req.exemptionLegalBasis}</div>
                        </div>
                      ) : (
                        <div>
                          <span className="font-bold text-slate-800 tabular-nums">₱{req.feeAmount}.00</span>
                          {req.receiptNumber ? (
                            <div className="text-[10px] text-slate-500">OR: {req.receiptNumber}</div>
                          ) : (
                            <div className="text-[10px] text-amber-600 font-medium">Unpaid</div>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${getStatusBadgeClass(req.status)}`}
                      >
                        {req.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="p-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                        {canDeleteRecords && confirmDeleteRowId === req.id ? (
                          <>
                            <span className="text-[11px] font-semibold text-rose-700">Delete?</span>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteRowId(null)}
                              className="px-2 py-1 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg text-[11px] font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                deleteServiceRequest(req.id);
                                setConfirmDeleteRowId(null);
                                setStatusBanner(`Deleted request ${req.referenceNumber} (${req.applicantName}).`);
                              }}
                              className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                            >
                              Confirm
                            </button>
                          </>
                        ) : (
                          <>
                            {/* Cashier Payment button if pending payment */}
                            {req.status === 'pending_payment' && (
                              <button
                                type="button"
                                onClick={() => setPayingRequest(req)}
                                className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1 shadow-2xs cursor-pointer"
                              >
                                <CreditCard className="w-3.5 h-3.5" /> Record Payment
                              </button>
                            )}

                            {/* Captain approval button if pending approval */}
                            {req.status === 'pending_approval' && (
                              <button
                                type="button"
                                onClick={() => approveServiceRequest(req.id, currentUser.name)}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1 shadow-2xs cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" /> Sign &amp; Issue
                              </button>
                            )}

                            {/* Print button if already issued */}
                            {canPrintRecords && req.status === 'issued' && (
                              <button
                                type="button"
                                onClick={() => setViewingRequest(req)}
                                className="px-2.5 py-1 bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] rounded-lg text-xs font-semibold inline-flex items-center gap-1 shadow-2xs cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" /> View &amp; Print
                              </button>
                            )}

                            {/* Edit & Delete controls */}
                            <button
                              type="button"
                              onClick={() => openEditRequestModal(req)}
                              aria-label={`Edit request ${req.referenceNumber}`}
                              title="Edit request"
                              className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 inline-flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {canDeleteRecords && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteRowId(req.id)}
                                aria-label={`Delete request ${req.referenceNumber}`}
                                title="Delete request"
                                className="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 inline-flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* VIEW COMPLETE SERVICE REQUEST DETAILS MODAL */}
      {activeDetailRequest && (
        <div
          onClick={() => {
            setConfirmDeleteRequest(false);
            setDetailRequestId(null);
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
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#233B63] capitalize break-words leading-snug">
                    {activeDetailRequest.certificateType.replace(/_/g, ' ')}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span className="font-mono text-[11px] font-semibold text-blue-800 bg-blue-100 px-1.5 py-0.5 rounded">
                      {activeDetailRequest.referenceNumber}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold capitalize ${getStatusBadgeClass(activeDetailRequest.status)}`}
                    >
                      {activeDetailRequest.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteRequest(false);
                  setDetailRequestId(null);
                }}
                aria-label="Close request details"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 overflow-y-auto space-y-3.5 text-xs text-slate-700 flex-1">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-400 block">Applicant Name:</span>
                  <strong className="text-[#233B63]">{activeDetailRequest.applicantName}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-400 block">Applicant Address:</span>
                  <strong className="text-slate-800">{activeDetailRequest.applicantAddress}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Document Type:</span>
                  <strong className="text-slate-800 capitalize">
                    {activeDetailRequest.certificateType.replace(/_/g, ' ')}
                  </strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Date Requested:</span>
                  <strong className="text-slate-800">{activeDetailRequest.dateRequested}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-400 block">Official Purpose:</span>
                  <strong className="text-slate-800">{activeDetailRequest.purpose}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-400 block">Fee &amp; Legal Basis:</span>
                  {activeDetailRequest.isExempted ? (
                    <div>
                      <strong className="text-emerald-700">₱0.00 (EXEMPT)</strong>
                      {activeDetailRequest.exemptionLegalBasis && (
                        <div className="text-[11px] text-emerald-700 mt-0.5">
                          {activeDetailRequest.exemptionLegalBasis}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div>
                      <strong className="font-mono text-slate-800">
                        ₱{activeDetailRequest.feeAmount}.00
                      </strong>
                      {activeDetailRequest.receiptNumber ? (
                        <span className="ml-2 text-[11px] text-slate-500 font-mono">
                          OR: {activeDetailRequest.receiptNumber}
                        </span>
                      ) : (
                        <span className="ml-2 text-[11px] text-amber-600 font-semibold">Unpaid</span>
                      )}
                    </div>
                  )}
                </div>

                {activeDetailRequest.paymentMethod && (
                  <div>
                    <span className="text-[11px] text-slate-400 block">Payment Method:</span>
                    <strong className="text-slate-800">{activeDetailRequest.paymentMethod}</strong>
                  </div>
                )}
                {activeDetailRequest.paymentDate && (
                  <div>
                    <span className="text-[11px] text-slate-400 block">Payment Date:</span>
                    <strong className="text-slate-800">{activeDetailRequest.paymentDate}</strong>
                  </div>
                )}
                {activeDetailRequest.approvedBy && (
                  <div>
                    <span className="text-[11px] text-slate-400 block">Approved By:</span>
                    <strong className="text-slate-800">{activeDetailRequest.approvedBy}</strong>
                  </div>
                )}
                {activeDetailRequest.dateIssued && (
                  <div>
                    <span className="text-[11px] text-slate-400 block">Date Issued:</span>
                    <strong className="text-slate-800">{activeDetailRequest.dateIssued}</strong>
                  </div>
                )}
                {activeDetailRequest.validUntil && (
                  <div>
                    <span className="text-[11px] text-slate-400 block">Valid Until:</span>
                    <strong className="text-slate-800">{activeDetailRequest.validUntil}</strong>
                  </div>
                )}
                {activeDetailRequest.qrVerificationCode && (
                  <div>
                    <span className="text-[11px] text-slate-400 block">Verification Code:</span>
                    <strong className="font-mono text-[#233B63]">
                      {activeDetailRequest.qrVerificationCode}
                    </strong>
                  </div>
                )}
                {activeDetailRequest.rejectionReason && (
                  <div className="col-span-2">
                    <span className="text-[11px] text-rose-500 block">Rejection Reason:</span>
                    <strong className="text-rose-700">{activeDetailRequest.rejectionReason}</strong>
                  </div>
                )}
              </div>

              {/* Workflow Action Bar */}
              {(activeDetailRequest.status === 'pending_payment' ||
                activeDetailRequest.status === 'pending_approval' ||
                activeDetailRequest.status === 'issued') && (
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-[#F4F7FB] rounded-xl border border-slate-200/80">
                  <span className="text-[11px] font-semibold text-slate-600">Action:</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {activeDetailRequest.status === 'pending_payment' && (
                      <button
                        type="button"
                        onClick={() => setPayingRequest(activeDetailRequest)}
                        className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                      >
                        <CreditCard className="w-3.5 h-3.5" /> Record Payment
                      </button>
                    )}

                    {activeDetailRequest.status === 'pending_approval' && (
                      <button
                        type="button"
                        onClick={() => approveServiceRequest(activeDetailRequest.id, currentUser.name)}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" /> Sign &amp; Issue
                      </button>
                    )}

                    {canPrintRecords && activeDetailRequest.status === 'issued' && (
                      <button
                        type="button"
                        onClick={() => setViewingRequest(activeDetailRequest)}
                        className="px-3 py-1.5 bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" /> View &amp; Print
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Footer: Small Pencil (edit) & Trash Can (delete) icon buttons */}
            <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs shrink-0">
              <span className="text-slate-400 font-mono truncate">
                {activeDetailRequest.referenceNumber}
              </span>

              <div className="flex items-center gap-2">
                {canDeleteRecords && confirmDeleteRequest ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-rose-700">Delete?</span>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteRequest(false)}
                      className="px-2.5 py-1 bg-white border border-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const deletedRef = activeDetailRequest.referenceNumber;
                        const deletedApplicant = activeDetailRequest.applicantName;
                        deleteServiceRequest(activeDetailRequest.id);
                        setConfirmDeleteRequest(false);
                        setDetailRequestId(null);
                        setStatusBanner(`Deleted request ${deletedRef} (${deletedApplicant}).`);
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
                      onClick={() => openEditRequestModal(activeDetailRequest)}
                      aria-label="Edit service request"
                      title="Edit"
                      className="w-8 h-8 rounded-lg bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] inline-flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {canDeleteRecords && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteRequest(true)}
                        aria-label="Delete service request"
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

      {/* NEW / EDIT REQUEST MODAL */}
      {showNewModal && (
        <div className="fixed inset-0 z-[90] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 border-b border-slate-100 bg-[#F4F7FB] flex items-center justify-between gap-2 shrink-0">
              <div>
                <h3 className="text-sm font-bold text-[#233B63]">
                  {editingRequest
                    ? `Edit Certificate Request (${editingRequest.referenceNumber})`
                    : 'File New Citizen Request'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Auto-pulls verified details from Registry of Inhabitants (RBI)
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingRequest(null);
                  setShowNewModal(false);
                }}
                aria-label="Close request form"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRequest} className="p-4 md:p-5 overflow-y-auto space-y-4 text-xs">
              {/* Step 1: Select Resident from RBI */}
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  1. Search &amp; Select Resident from Authoritative RBI *
                </label>
                <ResidentSearchSelect
                  residents={residents}
                  value={selectedResidentId}
                  onChange={setSelectedResidentId}
                  required={!editingRequest}
                  placeholder="Type resident name, RBI #, or purok..."
                />
              </div>

              {selectedResident && (
                <div className="p-3 bg-blue-50/60 border border-blue-100 rounded-xl space-y-1">
                  <div className="font-bold text-[#233B63]">
                    {selectedResident.firstName} {selectedResident.lastName} ({selectedResident.civilStatus})
                  </div>
                  <div className="text-slate-600">{selectedResident.streetAddress}, {selectedResident.purok}</div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {selectedResident.isFirstTimeJobseeker && (
                      <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-800 text-[10px] font-bold">
                        RA 11261 First-Time Jobseeker Qualified
                      </span>
                    )}
                    {selectedResident.is4PsBeneficiary && (
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                        4Ps / Indigent Registered
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Statutory Hold Alert: Open Blotter or Lupon Case */}
              {!editingRequest && selectedResident && selectedResidentOpenCases.hasOpenCase && (
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl space-y-2 text-xs text-rose-900">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-bold text-rose-900">
                        Clearance Request Blocked — Active Blotter / Lupon Case
                      </div>
                      <p className="text-[11px] text-rose-800 leading-relaxed">
                        This resident has an open record and cannot request any clearance or permit until all cases are closed, settled, or mediated:
                      </p>
                      <ul className="space-y-1 pt-0.5">
                        {selectedResidentOpenCases.openBlotters.map((blt) => (
                          <li key={blt.id} className="text-[11px] font-semibold">
                            • Blotter <span className="font-mono">{blt.entryNumber}</span> — {blt.incidentType} ({blt.status.replace(/_/g, ' ')})
                          </li>
                        ))}
                        {selectedResidentOpenCases.openLuponCases.map((kp) => (
                          <li key={kp.id} className="text-[11px] font-semibold">
                            • Lupon <span className="font-mono">{kp.docketNumber}</span> — {kp.disputeSubject} ({kp.stage.replace(/_/g, ' ')})
                          </li>
                        ))}
                      </ul>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {selectedResidentOpenCases.openBlotters.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowNewModal(false);
                              setActiveModule('blotter');
                            }}
                            className="px-2.5 py-1 bg-white border border-rose-300 text-rose-700 hover:bg-rose-100 rounded-lg text-[11px] font-bold cursor-pointer"
                          >
                            Review Blotter Record
                          </button>
                        )}
                        {selectedResidentOpenCases.openLuponCases.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowNewModal(false);
                              setActiveModule('lupon');
                            }}
                            className="px-2.5 py-1 bg-white border border-rose-300 text-rose-700 hover:bg-rose-100 rounded-lg text-[11px] font-bold cursor-pointer"
                          >
                            Review Lupon Case
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* One-Time Duplicate Request Alert */}
              {!editingRequest &&
                selectedResident &&
                !selectedResidentOpenCases.hasOpenCase &&
                existingDuplicateRequest && (
                  <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl space-y-2 text-xs text-amber-950">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <div className="font-bold text-amber-950">
                          Duplicate Request Not Allowed (One-Time Per Document Type)
                        </div>
                        <p className="text-[11px] text-amber-900 leading-relaxed">
                          This resident already has a{' '}
                          <strong className="capitalize">{existingDuplicateRequest.certificateType.replace(/_/g, ' ')}</strong>{' '}
                          request on record (<span className="font-mono font-bold">{existingDuplicateRequest.referenceNumber}</span> · Status:{' '}
                          <strong className="capitalize">{existingDuplicateRequest.status.replace(/_/g, ' ')}</strong>).
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setShowNewModal(false);
                            setDetailRequestId(existingDuplicateRequest.id);
                          }}
                          className="px-2.5 py-1 bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          View Existing Request ({existingDuplicateRequest.referenceNumber})
                        </button>
                      </div>
                    </div>
                  </div>
                )}

              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-[11px] font-semibold text-rose-700">
                  {formError}
                </div>
              )}

              {/* Step 2: Certificate Type */}
              <div>
                <label className="font-semibold text-slate-700 block mb-1">2. Select Certificate / Document Type *</label>
                <select
                  value={certType}
                  onChange={(e) => setCertType(e.target.value as CertificateType)}
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                >
                  <option value="barangay_clearance">Barangay Clearance (Standard)</option>
                  <option value="first_time_jobseeker">First-Time Jobseeker Certificate (RA 11261 Zero Fee)</option>
                  <option value="certificate_of_indigency">Certificate of Indigency (Free)</option>
                  <option value="certificate_of_residency">Certificate of Residency</option>
                  <option value="business_clearance">Barangay Business Clearance</option>
                  <option value="barangay_endorsement">Barangay Endorsement</option>
                  <option value="good_moral">Certificate of Good Moral Character</option>
                </select>
              </div>

              {/* Step 3: Purpose */}
              <div>
                <label className="font-semibold text-slate-700 block mb-1">3. Official Purpose *</label>
                <input
                  type="text"
                  required
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  placeholder="e.g. Job Application, Passport Renewal, Bank Account Opening..."
                />
              </div>

              {/* Status selector when editing */}
              {editingRequest && (
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">4. Request Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as RequestStatus)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="pending_payment">Pending Payment</option>
                    <option value="pending_approval">Pending Approval</option>
                    <option value="issued">Issued</option>
                    <option value="rejected">Rejected</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              )}

              {/* Fee & Statutory Exemption Calculation */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-700">Fee Assessment:</span>
                  <div className="text-[11px] text-slate-500">
                    {feeAssessment.exempt ? feeAssessment.basis : 'Standard local revenue fee schedule'}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-base font-extrabold text-[#233B63]">
                    {feeAssessment.exempt ? 'FREE (₱0.00)' : `₱${feeAssessment.fee}.00`}
                  </div>
                  {feeAssessment.exempt && (
                    <span className="text-[10px] font-semibold text-emerald-700">
                      ✓ Lawful Exemption Applied
                    </span>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setEditingRequest(null);
                    setShowNewModal(false);
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!editingRequest && (!selectedResidentId || isNewRequestBlocked)}
                  className="px-5 py-2 bg-[#233B63] hover:bg-[#1a2d4c] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-lg shadow-xs cursor-pointer"
                >
                  {editingRequest ? 'Save Changes' : 'Submit Service Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CASHIER PAYMENT RECORDING MODAL */}
      {payingRequest && (
        <div className="fixed inset-0 z-[90] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-800">Record Cashier Collection</h3>
              <button
                type="button"
                onClick={() => setPayingRequest(null)}
                aria-label="Close payment window"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl space-y-1 text-xs">
              <div>Ref: <strong className="font-mono">{payingRequest.referenceNumber}</strong></div>
              <div>Applicant: <strong>{payingRequest.applicantName}</strong></div>
              <div>Document: <strong className="capitalize">{payingRequest.certificateType.replace(/_/g, ' ')}</strong></div>
              <div className="text-sm font-extrabold text-[#233B63] pt-1">
                Amount Due: ₱{payingRequest.feeAmount}.00
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <label className="font-semibold text-slate-700 block">Payment Method</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('Cash')}
                  className={`p-2.5 rounded-xl border text-center font-medium cursor-pointer ${
                    paymentMethod === 'Cash' ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-slate-200'
                  }`}
                >
                  Over-the-Counter Cash
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('Digital LGU Pay')}
                  className={`p-2.5 rounded-xl border text-center font-medium cursor-pointer ${
                    paymentMethod === 'Digital LGU Pay' ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-slate-200'
                  }`}
                >
                  GCash / Digital Pay
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayingRequest(null)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmPayment}
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-xs cursor-pointer"
              >
                Generate Official Receipt &amp; Post
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PRINT OFFICIAL DOCUMENT MODAL */}
      {viewingRequest && (
        <PrintDocumentModal
          request={viewingRequest}
          tenant={currentTenant}
          allUsers={allUsers}
          onClose={() => setViewingRequest(null)}
        />
      )}
    </div>
  );
};
