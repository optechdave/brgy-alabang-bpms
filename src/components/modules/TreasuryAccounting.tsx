import React, { useState } from 'react';
import {
  Coins,
  FileText,
  CreditCard,
  Plus,
  CheckCircle2,
  Clock,
  Printer,
  X,
  FileCheck2,
  Check,
} from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import { DisbursementVoucher } from '../../types/bpms.ts';
import {
  formatPesoAmount,
  formatPrintDate,
  resolveOfficialSignatories,
} from '../../lib/printHelpers.ts';

export const TreasuryAccounting: React.FC = () => {
  const {
    vouchers,
    serviceRequests,
    ppas,
    addVoucher,
    approveVoucher,
    releaseVoucherCheck,
    currentUser,
    currentTenant,
    allUsers,
    openPrintPreview,
    canAddRecords,
    canPrintRecords,
  } = useBPMS();

  const [activeTab, setActiveTab] = useState<'disbursements' | 'collections' | 'coa_reports'>('disbursements');
  const [checkReleaseModalDv, setCheckReleaseModalDv] = useState<DisbursementVoucher | null>(null);
  const [checkNumber, setCheckNumber] = useState('');
  const [showAddDvModal, setShowAddDvModal] = useState(false);

  // New DV Form state
  const [dvNumber, setDvNumber] = useState('');
  const [payee, setPayee] = useState('');
  const [particulars, setParticulars] = useState('');
  const [amount, setAmount] = useState(15000);
  const [fundSource, setFundSource] = useState('20% Development Fund');

  const handleSaveDv = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payee || !particulars || !dvNumber) return;

    addVoucher({
      dvNumber,
      payee,
      particulars,
      amount,
      fundSource,
      status: 'Pending Review',
      preparedBy: currentUser.name,
      treasurerCertified: true,
      captainApproved: false,
    });

    setShowAddDvModal(false);
    setPayee('');
    setParticulars('');
  };

  // Collections recorded from Frontline
  const paidRequests = serviceRequests.filter((r) => r.receiptNumber);
  const totalCollections = paidRequests.reduce((s, r) => s + r.feeAmount, 0);

  // Disbursements
  const totalDisbursements = vouchers.filter((v) => v.status === 'Released').reduce((s, v) => s + v.amount, 0);

  const handleConfirmCheckRelease = () => {
    if (checkReleaseModalDv && checkNumber) {
      releaseVoucherCheck(checkReleaseModalDv.id, checkNumber);
      setCheckReleaseModalDv(null);
      setCheckNumber('');
    }
  };

  const handlePrintCoaRegister = () => {
    const signatories = resolveOfficialSignatories(currentTenant, allUsers, currentUser);
    const fy = currentTenant.budgetYear || new Date().getFullYear();

    openPrintPreview({
      title: 'COA Check Disbursements & Official Collections Register',
      subtitle: 'Barangay Financial Records & Liquidation Journal pursuant to COA Circular No. 2019-001 and RA 7160',
      reportCode: `COA-LGU-CK-REG-${fy}`,
      period: `Fiscal Year ${fy} To Date`,
      orientation: 'landscape',
      preparedBy: {
        name: signatories.barangayTreasurer.name,
        designation: 'Barangay Treasurer / Disbursing Officer',
      },
      certifiedBy: signatories.barangaySecretary,
      approvedBy: signatories.punongBarangay,
      content: (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3 text-center text-xs">
            <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-lg">
              <span className="text-[10px] text-emerald-800 uppercase font-bold block">Total Revenue Collections (ORs)</span>
              <span className="text-base font-black text-emerald-950 font-mono">
                {formatPesoAmount(totalCollections)}
              </span>
              <span className="text-[10px] text-emerald-700 block mt-0.5">{paidRequests.length} Official Receipts Issued</span>
            </div>
            <div className="p-3 bg-blue-50 border border-blue-300 rounded-lg">
              <span className="text-[10px] text-blue-800 uppercase font-bold block">Total Check Disbursements</span>
              <span className="text-base font-black text-blue-950 font-mono">
                {formatPesoAmount(totalDisbursements)}
              </span>
              <span className="text-[10px] text-blue-700 block mt-0.5">{vouchers.filter((v) => v.status === 'Released').length} Checks Released</span>
            </div>
            <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg">
              <span className="text-[10px] text-amber-800 uppercase font-bold block">Pending Disbursement Vouchers</span>
              <span className="text-base font-black text-amber-950 font-mono">
                {vouchers.filter((v) => !v.captainApproved).length} Vouchers
              </span>
              <span className="text-[10px] text-amber-700 block mt-0.5">Awaiting Punong Barangay Approval</span>
            </div>
          </div>

          <div className="border border-slate-300 rounded-lg overflow-hidden">
            <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-700">
              Part I — Check Disbursements Register
            </div>
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
                <tr>
                  <th className="p-2 border-r border-slate-200">DV Reference</th>
                  <th className="p-2 border-r border-slate-200">Date Prepared</th>
                  <th className="p-2 border-r border-slate-200">Payee / Claimant</th>
                  <th className="p-2 border-r border-slate-200">Particulars</th>
                  <th className="p-2 border-r border-slate-200">Fund Source</th>
                  <th className="p-2 border-r border-slate-200">Check No.</th>
                  <th className="p-2 border-r border-slate-200">Audit Status</th>
                  <th className="p-2 text-right">Amount (₱)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {vouchers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-5 text-center text-slate-500 italic">
                      No disbursement vouchers recorded for this period.
                    </td>
                  </tr>
                ) : (
                  vouchers.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50">
                      <td className="p-2 border-r border-slate-200 font-mono font-bold text-slate-800">{v.dvNumber}</td>
                      <td className="p-2 border-r border-slate-200 text-slate-600">{formatPrintDate(v.datePrepared)}</td>
                      <td className="p-2 border-r border-slate-200 font-bold text-slate-900">{v.payee}</td>
                      <td className="p-2 border-r border-slate-200 text-slate-700">{v.particulars}</td>
                      <td className="p-2 border-r border-slate-200 text-slate-600">{v.fundSource}</td>
                      <td className="p-2 border-r border-slate-200 font-mono text-slate-800">{v.checkNumber || 'Pending'}</td>
                      <td className="p-2 border-r border-slate-200">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          v.status === 'Released' ? 'bg-emerald-100 text-emerald-800' :
                          v.status === 'Check Issued' ? 'bg-blue-100 text-blue-800' :
                          'bg-amber-100 text-amber-800'
                        }`}>
                          {v.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="p-2 text-right font-mono font-bold text-slate-900">
                        {formatPesoAmount(v.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot className="bg-slate-100 border-t-2 border-slate-400 font-bold text-slate-900">
                <tr>
                  <td colSpan={7} className="p-2 border-r border-slate-300 uppercase text-right">Total Disbursed (Released)</td>
                  <td className="p-2 text-right font-mono font-black text-sm text-blue-950">
                    {formatPesoAmount(totalDisbursements)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {paidRequests.length > 0 && (
            <div className="border border-slate-300 rounded-lg overflow-hidden">
              <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-700">
                Part II — Official Receipts &amp; Local Revenue Collections Register
              </div>
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="p-2 border-r border-slate-200">Official Receipt #</th>
                    <th className="p-2 border-r border-slate-200">Date Paid</th>
                    <th className="p-2 border-r border-slate-200">Payor / Applicant</th>
                    <th className="p-2 border-r border-slate-200">Nature of Collection</th>
                    <th className="p-2 border-r border-slate-200">Payment Mode</th>
                    <th className="p-2 text-right">Amount Collected (₱)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {paidRequests.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50">
                      <td className="p-2 border-r border-slate-200 font-mono font-bold text-slate-800">{req.receiptNumber}</td>
                      <td className="p-2 border-r border-slate-200 text-slate-600">{formatPrintDate(req.paymentDate || req.dateRequested)}</td>
                      <td className="p-2 border-r border-slate-200 font-bold text-slate-900">{req.applicantName}</td>
                      <td className="p-2 border-r border-slate-200 text-slate-700 capitalize">{req.certificateType.replace(/_/g, ' ')}</td>
                      <td className="p-2 border-r border-slate-200 text-slate-600">{req.paymentMethod || 'Cash'}</td>
                      <td className="p-2 text-right font-mono font-bold text-emerald-900">
                        {formatPesoAmount(req.feeAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-100 border-t-2 border-slate-400 font-bold text-slate-900">
                  <tr>
                    <td colSpan={5} className="p-2 border-r border-slate-300 uppercase text-right">Total Revenue Collected</td>
                    <td className="p-2 text-right font-mono font-black text-sm text-emerald-950">
                      {formatPesoAmount(totalCollections)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          <p className="text-[10px] text-slate-500 italic">
            Certified true and correct extract in compliance with COA Circular 2019-001 and Section 336 of the Local Government Code of 1991.
          </p>
        </div>
      ),
    });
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
              <Coins className="w-7 h-7 text-teal-800" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-blue-700">{currentTenant.name}</span>
              <span className="text-slate-300">·</span>
              <span className="text-xs text-slate-500">Commission on Audit (COA) Circulars</span>
            </div>
            <h2 className="text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5">
              Treasury, Collections &amp; Financial Ledgers
            </h2>
            
          </div>
        </div>

        {(canAddRecords || canPrintRecords) && (
          <div className="flex items-center gap-2">
            {canAddRecords && (
              <button
                onClick={() => {
                  setDvNumber(`DV-2026-${String(vouchers.length + 89).padStart(4, '0')}`);
                  setShowAddDvModal(true);
                }}
                className="px-3.5 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Prepare DV
              </button>
            )}
            {canPrintRecords && (
              <button
                onClick={handlePrintCoaRegister}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors no-print cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Export COA Register
              </button>
            )}
          </div>
        )}
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Total Revenue Collected (ORs)</span>
          <div className="text-xl font-extrabold text-teal-900 tabular-nums mt-1">
            ₱{totalCollections.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-teal-700 font-medium mt-1">{paidRequests.length} Official Receipts Issued</div>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Total Check Disbursements</span>
          <div className="text-xl font-extrabold text-blue-900 tabular-nums mt-1">
            ₱{totalDisbursements.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-blue-700 font-medium mt-1">Vouchers Released &amp; Liquidated</div>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Pending Vouchers Awaiting Sign</span>
          <div className="text-xl font-extrabold text-amber-900 tabular-nums mt-1">
            {vouchers.filter((v) => !v.captainApproved).length} Vouchers
          </div>
          <div className="text-[11px] text-amber-700 font-medium mt-1">Requires Punong Barangay Signature</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center border-b border-slate-200 bg-white px-4 rounded-t-2xl gap-3 text-xs font-medium">
        <button
          onClick={() => setActiveTab('disbursements')}
          className={`py-3 px-2 border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'disbursements'
              ? 'border-blue-700 text-[#233B63] font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Disbursement Vouchers (DV)
        </button>
        <button
          onClick={() => setActiveTab('collections')}
          className={`py-3 px-2 border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'collections'
              ? 'border-blue-700 text-[#233B63] font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Official Receipts &amp; Collections Ledger
        </button>
        <button
          onClick={() => setActiveTab('coa_reports')}
          className={`py-3 px-2 border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'coa_reports'
              ? 'border-blue-700 text-[#233B63] font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          COA Registers (RCD, ROD, RCI)
        </button>
      </div>

      {/* Tab 1: Disbursements Table */}
      {activeTab === 'disbursements' && (
        <div className="bg-white rounded-b-2xl border border-slate-200/80 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="p-3.5">DV #</th>
                  <th className="p-3.5">Payee / Claimant</th>
                  <th className="p-3.5">Particulars</th>
                  <th className="p-3.5">Fund Source</th>
                  <th className="p-3.5 text-right">Amount (₱)</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vouchers.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-3.5 font-mono font-bold text-slate-800">
                      {v.dvNumber}
                      {v.checkNumber && <div className="text-[10px] text-blue-700 font-semibold">{v.checkNumber}</div>}
                    </td>
                    <td className="p-3.5 font-bold text-[#233B63]">{v.payee}</td>
                    <td className="p-3.5 text-slate-700 max-w-xs">{v.particulars}</td>
                    <td className="p-3.5 text-slate-600">{v.fundSource}</td>
                    <td className="p-3.5 text-right font-mono tabular-nums font-bold text-slate-800">
                      ₱{v.amount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          v.status === 'Released'
                            ? 'bg-[#DDF3EC] text-teal-800 border border-[#BBE7D7]'
                            : v.status === 'Approved'
                            ? 'bg-blue-100 text-blue-800 border border-blue-200'
                            : 'bg-[#FFF2CE] text-amber-800 border border-[#FEE398]'
                        }`}
                      >
                        {v.status}
                      </span>
                    </td>
                    <td className="p-3.5 text-right space-x-1.5">
                      {!v.captainApproved && (
                        <button
                          onClick={() => approveVoucher(v.id)}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-2xs"
                        >
                          Approve DV
                        </button>
                      )}
                      {v.captainApproved && v.status !== 'Released' && (
                        <button
                          onClick={() => {
                            setCheckReleaseModalDv(v);
                            setCheckNumber(`CHK-LBP-${Math.floor(100000 + Math.random() * 900000)}`);
                          }}
                          className="px-2.5 py-1 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-semibold shadow-2xs"
                        >
                          Release Check
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Collections Table */}
      {activeTab === 'collections' && (
        <div className="bg-white rounded-b-2xl border border-slate-200/80 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="p-3.5">OR Number</th>
                  <th className="p-3.5">Payment Date</th>
                  <th className="p-3.5">Payor / Applicant</th>
                  <th className="p-3.5">Particulars / Service</th>
                  <th className="p-3.5">Payment Method</th>
                  <th className="p-3.5 text-right">Amount (₱)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paidRequests.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-3.5 font-mono font-bold text-slate-800">{r.receiptNumber}</td>
                    <td className="p-3.5 text-slate-500">{r.paymentDate || r.dateRequested}</td>
                    <td className="p-3.5 font-bold text-[#233B63]">{r.applicantName}</td>
                    <td className="p-3.5 text-slate-700">{r.certificateType.replace(/_/g, ' ')}</td>
                    <td className="p-3.5 text-slate-600">{r.paymentMethod || 'Cash'}</td>
                    <td className="p-3.5 text-right font-mono tabular-nums font-bold text-emerald-800">
                      ₱{r.feeAmount}.00
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: COA Reports Preview */}
      {activeTab === 'coa_reports' && (
        <div className="bg-white rounded-b-2xl border border-slate-200/80 p-6 space-y-4 text-xs">
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 space-y-2">
            <div className="font-bold text-slate-800 text-sm">Official COA Financial Reports Matrix</div>
            <p className="text-slate-600">
              Generated in accordance with the Commission on Audit (COA) Barangay Accounting Manual and Local Government Code.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="p-3 bg-white rounded-xl border border-slate-200">
                <span className="font-bold text-[#233B63] block">Report of Collections &amp; Deposits (RCD)</span>
                <span className="text-[11px] text-slate-500 block mt-1">Form 48 · Total Collections: ₱{totalCollections.toLocaleString()}.00</span>
              </div>
              <div className="p-3 bg-white rounded-xl border border-slate-200">
                <span className="font-bold text-[#233B63] block">Report of Disbursements (ROD)</span>
                <span className="text-[11px] text-slate-500 block mt-1">Total Obligated DVs: ₱{totalDisbursements.toLocaleString()}</span>
              </div>
              <div className="p-3 bg-white rounded-xl border border-slate-200">
                <span className="font-bold text-[#233B63] block">Report of Checks Issued (RCI)</span>
                <span className="text-[11px] text-slate-500 block mt-1">Land Bank of the Philippines Account</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Check release modal */}
      {checkReleaseModalDv && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-[#233B63]">Release Check for DV {checkReleaseModalDv.dvNumber}</h3>
              <button onClick={() => setCheckReleaseModalDv(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl space-y-1 text-xs">
              <div>Payee: <strong>{checkReleaseModalDv.payee}</strong></div>
              <div>Amount: <strong>₱{checkReleaseModalDv.amount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}</strong></div>
            </div>

            <div className="space-y-2 text-xs">
              <label className="font-semibold text-slate-700 block">Bank Check / ADA Number *</label>
              <input
                type="text"
                required
                value={checkNumber}
                onChange={(e) => setCheckNumber(e.target.value)}
                className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500 font-mono"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setCheckReleaseModalDv(null)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-slate-600 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmCheckRelease}
                className="px-4 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-semibold"
              >
                Confirm Release &amp; Update Ledger
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PREPARE DISBURSEMENT VOUCHER MODAL */}
      {showAddDvModal && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-[#233B63]">Prepare Disbursement Voucher (DV)</h3>
              <button onClick={() => setShowAddDvModal(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleSaveDv} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">DV Number *</label>
                  <input
                    type="text"
                    required
                    value={dvNumber}
                    onChange={(e) => setDvNumber(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500 font-mono"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Payee / Claimant *</label>
                  <input
                    type="text"
                    required
                    value={payee}
                    onChange={(e) => setPayee(e.target.value)}
                    placeholder="Supplier or Contractor Name"
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Particulars / Payment Explanation *</label>
                <textarea
                  required
                  rows={2}
                  value={particulars}
                  onChange={(e) => setParticulars(e.target.value)}
                  placeholder="e.g. Payment for delivery of emergency relief kits..."
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Fund Source *</label>
                  <select
                    value={fundSource}
                    onChange={(e) => setFundSource(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="20% Development Fund">20% Development Fund</option>
                    <option value="5% BDRRMF">5% BDRRMF</option>
                    <option value="10% SK Fund">10% SK Fund</option>
                    <option value="5% GAD">5% GAD</option>
                    <option value="General Fund">General Fund</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Gross Amount (₱) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={amount}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500 font-mono font-bold"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddDvModal(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white font-semibold rounded-lg"
                >
                  Commit Voucher to Workflow
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
