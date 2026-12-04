import React, { useState } from 'react';
import { Store, Plus, Search, X, Pencil, Trash2, FileText, ShieldAlert, Eye } from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import { BusinessRecord } from '../../types/bpms.ts';
import { ResidentSearchSelect } from '../common/ResidentSearchSelect.tsx';

export const BusinessPermits: React.FC = () => {
  const {
    businesses,
    residents,
    currentTenant,
    addBusiness,
    updateBusiness,
    updateBusinessStatus,
    deleteBusiness,
    createServiceRequest,
    getResidentOpenCases,
    checkServiceRequestEligibility,
    setActiveModule,
    canAddRecords,
    canDeleteRecords,
  } = useBPMS();

  const [search, setSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [viewingBusinessId, setViewingBusinessId] = useState<string | null>(null);
  const [editingBusiness, setEditingBusiness] = useState<BusinessRecord | null>(null);
  const [confirmDeleteBusiness, setConfirmDeleteBusiness] = useState(false);
  const [confirmDeleteRowId, setConfirmDeleteRowId] = useState<string | null>(null);
  const [complianceAlert, setComplianceAlert] = useState<{
    title: string;
    message: string;
    actionLabel?: string;
    targetModule?: string;
  } | null>(null);

  const viewingBusiness = viewingBusinessId
    ? businesses.find((b) => b.id === viewingBusinessId) || null
    : null;

  // Form State (shared for Add & Edit)
  const [businessName, setBusinessName] = useState('');
  const [tradeName, setTradeName] = useState('');
  const [ownerResidentId, setOwnerResidentId] = useState('');
  const [purok, setPurok] = useState(currentTenant.puroks[0] || 'Purok 1');
  const [businessAddress, setBusinessAddress] = useState('');
  const [lineOfBusiness, setLineOfBusiness] = useState('');
  const [businessNature, setBusinessNature] = useState<BusinessRecord['businessNature']>('Retail');
  const [capitalInvestment, setCapitalInvestment] = useState(50000);
  const [permitStatus, setPermitStatus] = useState<BusinessRecord['permitStatus']>('Active');

  const selectedOwner = residents.find((r) => r.id === ownerResidentId);
  const selectedOwnerOpenCases =
    !editingBusiness && selectedOwner
      ? getResidentOpenCases(selectedOwner.id, `${selectedOwner.firstName} ${selectedOwner.lastName}`)
      : { openBlotters: [], openLuponCases: [], hasOpenCase: false };

  const openAddBusinessModal = () => {
    setEditingBusiness(null);
    setBusinessName('');
    setTradeName('');
    setOwnerResidentId('');
    setPurok(currentTenant.puroks[0] || 'Purok 1');
    setBusinessAddress('');
    setLineOfBusiness('');
    setBusinessNature('Retail');
    setCapitalInvestment(50000);
    setPermitStatus('Active');
    setShowAddModal(true);
  };

  const openEditBusinessModal = (b: BusinessRecord) => {
    setEditingBusiness(b);
    setBusinessName(b.businessName);
    setTradeName(b.tradeName || '');
    setOwnerResidentId(b.ownerResidentId);
    setPurok(b.purok);
    setBusinessAddress(b.businessAddress);
    setLineOfBusiness(b.lineOfBusiness);
    setBusinessNature(b.businessNature);
    setCapitalInvestment(b.capitalInvestment);
    setPermitStatus(b.permitStatus);
    setShowAddModal(true);
  };

  const handleSaveBusiness = (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim()) return;

    if (editingBusiness) {
      const ownerName = selectedOwner
        ? `${selectedOwner.firstName} ${selectedOwner.lastName}`
        : editingBusiness.ownerName;
      const ownerContact = selectedOwner
        ? selectedOwner.contactNumber
        : editingBusiness.ownerContact;

      const updates: Partial<BusinessRecord> = {
        businessName: businessName.trim(),
        tradeName: tradeName.trim() || undefined,
        ownerResidentId: selectedOwner?.id || editingBusiness.ownerResidentId,
        ownerName,
        ownerContact,
        businessAddress: businessAddress.trim(),
        purok,
        lineOfBusiness: lineOfBusiness.trim(),
        businessNature,
        capitalInvestment,
        permitStatus,
      };

      updateBusiness(editingBusiness.id, updates);
      setEditingBusiness(null);
      setShowAddModal(false);
      return;
    }

    if (!selectedOwner || selectedOwnerOpenCases.hasOpenCase) return;

    const today = new Date().toISOString().split('T')[0];
    const expiry = new Date();
    expiry.setFullYear(expiry.getFullYear() + 1);

    addBusiness({
      businessName: businessName.trim(),
      tradeName: tradeName.trim() || undefined,
      ownerResidentId: selectedOwner.id,
      ownerName: `${selectedOwner.firstName} ${selectedOwner.lastName}`,
      ownerContact: selectedOwner.contactNumber,
      businessAddress: businessAddress.trim(),
      purok,
      lineOfBusiness: lineOfBusiness.trim(),
      businessNature,
      capitalInvestment,
      permitStatus: 'Active',
      dateEstablished: today,
      lastRenewalDate: today,
      expiryDate: expiry.toISOString().split('T')[0],
    });

    setShowAddModal(false);
  };

  const handleRequestClearance = (b: BusinessRecord) => {
    const eligibility = checkServiceRequestEligibility(
      b.ownerResidentId,
      'business_clearance',
      `${b.ownerName} (${b.businessName})`,
      b.businessName
    );
    if (!eligibility.valid) {
      const openCases = getResidentOpenCases(b.ownerResidentId, b.ownerName);
      setViewingBusinessId(null);
      setComplianceAlert({
        title: eligibility.title || 'Clearance Request Blocked',
        message: eligibility.message || 'Unable to issue clearance for this establishment.',
        actionLabel: openCases.hasOpenCase
          ? openCases.openLuponCases.length > 0
            ? 'Open Lupon Cases'
            : 'Open Blotter Records'
          : 'View Frontline Requests',
        targetModule: openCases.hasOpenCase
          ? openCases.openLuponCases.length > 0
            ? 'lupon'
            : 'blotter'
          : 'frontline',
      });
      return;
    }

    const created = createServiceRequest({
      certificateType: 'business_clearance',
      residentId: b.ownerResidentId,
      applicantName: `${b.ownerName} (${b.businessName})`,
      applicantAddress: b.businessAddress,
      purpose: `${new Date().getFullYear()} Barangay Business Clearance for ${b.businessName}`,
      feeAmount: 500,
      isExempted: false,
    });
    if (!created) return;

    setComplianceAlert(null);
    setViewingBusinessId(null);
    setActiveModule('frontline');
  };

  const filteredBusinesses = businesses.filter((b) => {
    const q = search.toLowerCase();
    return (
      (b.businessName || '').toLowerCase().includes(q) ||
      (b.businessId || '').toLowerCase().includes(q) ||
      (b.ownerName || '').toLowerCase().includes(q) ||
      (b.lineOfBusiness || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Commercial &amp; Enterprise Registry</span>
          </div>
          <h2 className="text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5">
            Business Profile &amp; Permit Management
          </h2>
        </div>

        {canAddRecords && (
          <button
            onClick={openAddBusinessModal}
            className="px-3.5 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Register New Business
          </button>
        )}
      </div>

      {/* Compliance / Duplicate Block Notice */}
      {complianceAlert && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs text-rose-900 shadow-xs">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-rose-950">{complianceAlert.title}</div>
              <p className="text-[11px] text-rose-800 leading-relaxed">{complianceAlert.message}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {complianceAlert.targetModule && complianceAlert.actionLabel && (
              <button
                type="button"
                onClick={() => {
                  const mod = complianceAlert.targetModule!;
                  setComplianceAlert(null);
                  setActiveModule(mod);
                }}
                className="px-3 py-1.5 bg-white border border-rose-300 hover:bg-rose-100 text-rose-800 rounded-lg text-[11px] font-bold cursor-pointer"
              >
                {complianceAlert.actionLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => setComplianceAlert(null)}
              className="p-1 text-rose-500 hover:bg-rose-100 rounded-lg cursor-pointer"
              aria-label="Dismiss notice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Search */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80">
        <div className="relative w-full">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search business name, ID, proprietor, trade name..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        </div>
      </div>

      {/* Mobile-only Business List: Business ID & Proprietor only, clickable, zero horizontal scroll */}
      <div className="md:hidden bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] font-bold border-b border-slate-200 px-3.5 py-2.5 flex items-center gap-3">
          <span className="w-[108px] shrink-0">Business ID</span>
          <span className="flex-1 min-w-0">Proprietor</span>
        </div>
        <div className="divide-y divide-slate-100">
          {filteredBusinesses.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No business records found.
            </div>
          ) : (
            filteredBusinesses.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setConfirmDeleteBusiness(false);
                  setViewingBusinessId(b.id);
                }}
                className="w-full text-left px-3.5 py-3 flex items-center gap-3 hover:bg-blue-50/50 active:bg-blue-50 transition-colors cursor-pointer"
              >
                <span className="w-[108px] shrink-0 font-mono text-xs font-bold text-slate-700 whitespace-nowrap">
                  {b.businessId}
                </span>
                <span className="flex-1 min-w-0 text-xs font-bold text-[#233B63] break-words leading-snug">
                  {b.ownerName}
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
                <th className="p-3.5">Business ID</th>
                <th className="p-3.5">Business Name &amp; Trade Name</th>
                <th className="p-3.5">Proprietor (RBI Linked)</th>
                <th className="p-3.5">Line of Business</th>
                <th className="p-3.5 text-right">Capital / Gross</th>
                <th className="p-3.5">Permit Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredBusinesses.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="p-3.5 font-mono font-bold text-slate-700">{b.businessId}</td>
                  <td className="p-3.5">
                    <div className="font-bold text-[#233B63]">{b.businessName}</div>
                    <div className="text-[11px] text-slate-400">{b.businessAddress} ({b.purok})</div>
                  </td>
                  <td className="p-3.5">
                    <div className="font-semibold text-slate-800">{b.ownerName}</div>
                    <div className="text-[11px] text-slate-400">{b.ownerContact}</div>
                  </td>
                  <td className="p-3.5 text-slate-700">
                    <div>{b.lineOfBusiness}</div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold">{b.businessNature}</span>
                  </td>
                  <td className="p-3.5 text-right font-mono tabular-nums">
                    <div className="font-bold text-slate-800">₱{b.capitalInvestment.toLocaleString()}</div>
                    {b.grossSales && <div className="text-[10px] text-slate-400">Gross: ₱{b.grossSales.toLocaleString()}</div>}
                  </td>
                  <td className="p-3.5">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                        b.permitStatus === 'Active'
                          ? 'bg-[#DDF3EC] text-teal-800 border border-[#BBE7D7]'
                          : 'bg-[#FFF2CE] text-amber-800 border border-[#FEE398]'
                      }`}
                    >
                      {b.permitStatus}
                    </span>
                  </td>
                  <td className="p-3.5 text-right">
                    {canDeleteRecords && confirmDeleteRowId === b.id ? (
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <span className="text-[11px] font-semibold text-rose-700">Delete?</span>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteRowId(null)}
                          className="px-2 py-1 bg-white border border-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            deleteBusiness(b.id);
                            setConfirmDeleteRowId(null);
                          }}
                          className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          Confirm
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {canAddRecords && (
                          <button
                            type="button"
                            onClick={() => handleRequestClearance(b)}
                            className="px-2.5 py-1.5 bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] rounded-lg text-xs font-semibold inline-flex items-center gap-1 shadow-2xs cursor-pointer"
                          >
                            Issue Clearance
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteBusiness(false);
                            setViewingBusinessId(b.id);
                          }}
                          title="View Details"
                          aria-label={`View ${b.businessName}`}
                          className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 inline-flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditBusinessModal(b)}
                          title="Edit Business"
                          aria-label={`Edit ${b.businessName}`}
                          className="w-7 h-7 rounded-lg bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] inline-flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {canDeleteRecords && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteRowId(b.id)}
                            title="Delete Business"
                            aria-label={`Delete ${b.businessName}`}
                            className="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 inline-flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* VIEW BUSINESS COMPLETE DETAILS MODAL */}
      {viewingBusiness && (
        <div
          onClick={() => {
            setConfirmDeleteBusiness(false);
            setViewingBusinessId(null);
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
                  <Store className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#233B63] break-words leading-snug">
                    {viewingBusiness.businessName}
                  </h3>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="font-mono text-[11px] font-semibold text-blue-800 bg-blue-100 px-1.5 py-0.5 rounded">
                      {viewingBusiness.businessId}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                        viewingBusiness.permitStatus === 'Active'
                          ? 'bg-[#DDF3EC] text-teal-800 border border-[#BBE7D7]'
                          : 'bg-[#FFF2CE] text-amber-800 border border-[#FEE398]'
                      }`}
                    >
                      {viewingBusiness.permitStatus}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteBusiness(false);
                  setViewingBusinessId(null);
                }}
                aria-label="Close business details"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Complete Business Details Body */}
            <div className="p-4 overflow-y-auto space-y-3.5 text-xs text-slate-700 flex-1">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-400 block">Business / Trade Name:</span>
                  <strong className="text-[#233B63]">
                    {viewingBusiness.businessName}
                    {viewingBusiness.tradeName ? ` (${viewingBusiness.tradeName})` : ''}
                  </strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Proprietor (RBI Linked):</span>
                  <strong className="text-slate-800">{viewingBusiness.ownerName}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Owner Contact:</span>
                  <strong className="text-slate-800">{viewingBusiness.ownerContact || 'N/A'}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-400 block">Line of Business:</span>
                  <strong className="text-slate-800">{viewingBusiness.lineOfBusiness}</strong>
                  <span className="ml-1.5 text-[10px] uppercase font-semibold text-slate-500">
                    ({viewingBusiness.businessNature})
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-400 block">Business Address &amp; Purok:</span>
                  <strong className="text-slate-800">
                    {viewingBusiness.businessAddress} ({viewingBusiness.purok})
                  </strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Capital Investment:</span>
                  <strong className="font-mono text-slate-800">
                    ₱{viewingBusiness.capitalInvestment.toLocaleString()}
                  </strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Gross Sales:</span>
                  <strong className="font-mono text-slate-800">
                    {viewingBusiness.grossSales ? `₱${viewingBusiness.grossSales.toLocaleString()}` : 'Not declared'}
                  </strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Date Established:</span>
                  <strong className="text-slate-800">{viewingBusiness.dateEstablished}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Permit Expiry:</span>
                  <strong className="text-slate-800">{viewingBusiness.expiryDate}</strong>
                </div>
              </div>

              {/* Permit Status & Clearance Action */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-[#F4F7FB] rounded-xl border border-slate-200/80">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-600">Status:</span>
                  <select
                    value={viewingBusiness.permitStatus}
                    onChange={(e) => {
                      const nextStatus = e.target.value as BusinessRecord['permitStatus'];
                      updateBusinessStatus(viewingBusiness.id, nextStatus);
                    }}
                    className="px-2 py-1 text-xs bg-white border border-slate-200 rounded-lg font-semibold text-slate-700 focus:outline-blue-500"
                  >
                    <option value="Active">Active</option>
                    <option value="Pending Renewal">Pending Renewal</option>
                    <option value="Under Inspection">Under Inspection</option>
                    <option value="Suspended">Suspended</option>
                  </select>
                </div>

                {canAddRecords && (
                  <button
                    type="button"
                    onClick={() => handleRequestClearance(viewingBusiness)}
                    className="px-3 py-1.5 bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" /> Issue Clearance
                  </button>
                )}
              </div>
            </div>

            {/* Footer: Small Pencil (edit) & Trash Can (delete) icon buttons */}
            <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs shrink-0">
              <span className="text-slate-400 font-mono truncate">{viewingBusiness.businessId}</span>

              <div className="flex items-center gap-2">
                {canDeleteRecords && confirmDeleteBusiness ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-rose-700">Delete?</span>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteBusiness(false)}
                      className="px-2.5 py-1 bg-white border border-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteBusiness(viewingBusiness.id);
                        setConfirmDeleteBusiness(false);
                        setViewingBusinessId(null);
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
                      onClick={() => openEditBusinessModal(viewingBusiness)}
                      aria-label="Edit business details"
                      title="Edit"
                      className="w-8 h-8 rounded-lg bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] inline-flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {canDeleteRecords && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteBusiness(true)}
                        aria-label="Delete business record"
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

      {/* REGISTER / EDIT BUSINESS MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-[90] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-100 bg-[#F4F7FB] flex items-center justify-between gap-2 shrink-0">
              <h3 className="text-sm font-bold text-[#233B63]">
                {editingBusiness
                  ? `Edit Business (${editingBusiness.businessId})`
                  : 'Register New Business Entity'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingBusiness(null);
                  setShowAddModal(false);
                }}
                aria-label="Close business form"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBusiness} className="p-4 md:p-5 overflow-y-auto space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Business Name *</label>
                <input
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Barangay Hardware & Electrical Supply"
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Trade Name (Optional)</label>
                <input
                  type="text"
                  value={tradeName}
                  onChange={(e) => setTradeName(e.target.value)}
                  placeholder="e.g. Doing Business As..."
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Search &amp; Select Owner from RBI *</label>
                <ResidentSearchSelect
                  residents={residents}
                  value={ownerResidentId}
                  onChange={setOwnerResidentId}
                  required={!editingBusiness}
                  placeholder="Type proprietor name, RBI #, or purok..."
                />
              </div>

              {!editingBusiness && selectedOwner && selectedOwnerOpenCases.hasOpenCase && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl space-y-1 text-xs text-rose-900">
                  <div className="font-bold flex items-center gap-1.5 text-rose-950">
                    <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                    Permit Blocked — Proprietor Has Open Blotter / Lupon Case
                  </div>
                  <p className="text-[11px] text-rose-800">
                    {selectedOwner.firstName} {selectedOwner.lastName} cannot register or request a business permit while the following case(s) remain unresolved:{' '}
                    {[
                      ...selectedOwnerOpenCases.openBlotters.map((b) => b.entryNumber),
                      ...selectedOwnerOpenCases.openLuponCases.map((k) => k.docketNumber),
                    ].join(', ')}.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Purok</label>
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
                  <label className="font-semibold text-slate-700 block mb-1">Business Address *</label>
                  <input
                    type="text"
                    required
                    value={businessAddress}
                    onChange={(e) => setBusinessAddress(e.target.value)}
                    placeholder="Street / Unit Number"
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Line of Business *</label>
                  <input
                    type="text"
                    required
                    value={lineOfBusiness}
                    onChange={(e) => setLineOfBusiness(e.target.value)}
                    placeholder="e.g. Sari-Sari Store, Bakery, Car Wash"
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Nature of Business</label>
                  <select
                    value={businessNature}
                    onChange={(e) => setBusinessNature(e.target.value as BusinessRecord['businessNature'])}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="Retail">Retail</option>
                    <option value="Services">Services</option>
                    <option value="Food & Beverage">Food &amp; Beverage</option>
                    <option value="Manufacturing">Manufacturing</option>
                    <option value="Wholesale">Wholesale</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Capital Investment (₱) *</label>
                  <input
                    type="number"
                    required
                    value={capitalInvestment}
                    onChange={(e) => setCapitalInvestment(Number(e.target.value))}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500 font-mono"
                  />
                </div>
                {editingBusiness && (
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Permit Status</label>
                    <select
                      value={permitStatus}
                      onChange={(e) => setPermitStatus(e.target.value as BusinessRecord['permitStatus'])}
                      className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    >
                      <option value="Active">Active</option>
                      <option value="Pending Renewal">Pending Renewal</option>
                      <option value="Under Inspection">Under Inspection</option>
                      <option value="Suspended">Suspended</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setEditingBusiness(null);
                    setShowAddModal(false);
                  }}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!editingBusiness && (!ownerResidentId || selectedOwnerOpenCases.hasOpenCase)}
                  className="px-4 py-1.5 bg-[#233B63] hover:bg-[#1a2d4c] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-lg cursor-pointer"
                >
                  {editingBusiness ? 'Save Changes' : 'Save Business'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
