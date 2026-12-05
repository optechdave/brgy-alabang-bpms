import React from 'react';
import { formatPesoAmount, formatPrintDate } from '../printHelpers.ts';
import {
  CERTIFICATE_LABELS,
  OFFICIAL_REPORT_CATALOG,
  filterByPeriod,
  type BPMSReportDataset,
  type BuiltOfficialReport,
  type OfficialReportId,
} from './reportTypesAndData.ts';

const findMeta = (id: OfficialReportId) =>
  OFFICIAL_REPORT_CATALOG.find((m) => m.id === id)!;

const pct = (part: number, whole: number): string =>
  whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : '0.0%';

const STATUTORY_FUND_BENCHMARKS: Array<{
  fundSource: string;
  requiredMinPct: number | null;
  legalBasis: string;
}> = [
  { fundSource: '20% Development Fund', requiredMinPct: 20, legalBasis: 'Sec. 287 RA 7160 / DBM-DOF-DILG JMC 2020-1' },
  { fundSource: '5% BDRRMF', requiredMinPct: 5, legalBasis: 'Sec. 21 RA 10121 (PDRRM Act)' },
  { fundSource: '10% SK Fund', requiredMinPct: 10, legalBasis: 'Sec. 20 RA 10742 (SK Reform Act)' },
  { fundSource: '5% GAD', requiredMinPct: 5, legalBasis: 'RA 9710 (Magna Carta of Women)' },
  { fundSource: '1% BCPC', requiredMinPct: 1, legalBasis: 'Sec. 15 RA 9344 (Juvenile Justice Act)' },
  { fundSource: 'General Fund', requiredMinPct: null, legalBasis: 'Personal Services, MOOE & General Admin (RA 7160)' },
];

export function buildCoaFinancialReport(
  id: 'coa_rcd' | 'coa_rci' | 'coa_saaob' | 'dilg_aip' | 'dilg_bfdp' | 'gppb_pmr' | 'coa_infra',
  data: BPMSReportDataset
): BuiltOfficialReport {
  const meta = findMeta(id);
  const { signatories, fiscalYear, period, currentTenant } = data;
  const reportCode = `${meta.codePrefix}-${fiscalYear}`;

  // =========================================================================
  // 1. COA RCD — Report of Collections and Deposits
  // =========================================================================
  if (id === 'coa_rcd') {
    const periodRequests = filterByPeriod(
      data.serviceRequests,
      period,
      (r) => r.paymentDate || r.dateIssued || r.dateRequested
    );
    const paidReceipts = periodRequests
      .filter((r) => Boolean(r.receiptNumber))
      .sort((a, b) =>
        (a.paymentDate || a.dateRequested || '').localeCompare(b.paymentDate || b.dateRequested || '')
      );
    const exemptedRequests = periodRequests.filter((r) => r.isExempted);

    const grossCollections = paidReceipts.reduce((s, r) => s + Number(r.feeAmount || 0), 0);
    const cashCollections = paidReceipts
      .filter((r) => r.paymentMethod !== 'Digital LGU Pay')
      .reduce((s, r) => s + Number(r.feeAmount || 0), 0);
    const digitalCollections = paidReceipts
      .filter((r) => r.paymentMethod === 'Digital LGU Pay')
      .reduce((s, r) => s + Number(r.feeAmount || 0), 0);

    // Group by certificate type
    const groupedMap = new Map<
      string,
      { label: string; countPaid: number; countExempt: number; amount: number }
    >();
    periodRequests.forEach((r) => {
      if (!r.receiptNumber && !r.isExempted) return;
      const key = r.certificateType || 'other';
      const label = CERTIFICATE_LABELS[key]?.label || key.replace(/_/g, ' ');
      const prev = groupedMap.get(key) || { label, countPaid: 0, countExempt: 0, amount: 0 };
      if (r.receiptNumber) {
        prev.countPaid += 1;
        prev.amount += Number(r.feeAmount || 0);
      }
      if (r.isExempted) {
        prev.countExempt += 1;
      }
      groupedMap.set(key, prev);
    });
    const groupedRows = Array.from(groupedMap.values());

    const content = (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
          <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg">
            <span className="text-[10px] text-emerald-800 uppercase font-bold block">Total Collections (ORs)</span>
            <span className="text-base font-black text-emerald-950 font-mono">
              {formatPesoAmount(grossCollections)}
            </span>
          </div>
          <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
            <span className="text-[10px] text-slate-600 uppercase font-bold block">Cash / Digital Split</span>
            <span className="text-xs font-bold text-slate-900 font-mono block mt-0.5">
              Cash: {formatPesoAmount(cashCollections)}
            </span>
            <span className="text-[10px] text-blue-800 font-mono block">
              Digital: {formatPesoAmount(digitalCollections)}
            </span>
          </div>
          <div className="p-2.5 bg-blue-50 border border-blue-300 rounded-lg">
            <span className="text-[10px] text-blue-800 uppercase font-bold block">Official Receipts Issued</span>
            <span className="text-base font-black text-blue-950 font-mono">{paidReceipts.length}</span>
          </div>
          <div className="p-2.5 bg-teal-50 border border-teal-300 rounded-lg">
            <span className="text-[10px] text-teal-800 uppercase font-bold block">Fee Waivers (Exempt)</span>
            <span className="text-base font-black text-teal-950 font-mono">{exemptedRequests.length}</span>
          </div>
        </div>

        {/* Part I: Summary by Revenue Classification */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Part I — Summary of Collections by Nature of Revenue
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">Nature of Collection / Fee Classification</th>
                <th className="p-2 border-r border-slate-200 text-right">Paid OR Count</th>
                <th className="p-2 border-r border-slate-200 text-right">Exempted / Waived</th>
                <th className="p-2 text-right">Total Collected (₱)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {groupedRows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-4 text-center text-slate-500 italic">
                    No revenue collections or fee waivers recorded for this reporting period.
                  </td>
                </tr>
              ) : (
                groupedRows.map((row) => (
                  <tr key={row.label} className="hover:bg-slate-50">
                    <td className="p-2 border-r border-slate-200 font-semibold text-slate-900">{row.label}</td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono">{row.countPaid}</td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono text-teal-800">{row.countExempt}</td>
                    <td className="p-2 text-right font-mono font-bold text-emerald-900">{formatPesoAmount(row.amount)}</td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot className="bg-slate-100 border-t-2 border-slate-400 font-bold text-slate-900">
              <tr>
                <td className="p-2 border-r border-slate-300 uppercase">Total Collections</td>
                <td className="p-2 border-r border-slate-300 text-right font-mono">{paidReceipts.length}</td>
                <td className="p-2 border-r border-slate-300 text-right font-mono">{exemptedRequests.length}</td>
                <td className="p-2 text-right font-mono font-black text-emerald-950">
                  {formatPesoAmount(grossCollections)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Part II: Detailed Official Receipt Register */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Part II — Chronological Official Receipt (OR) Register ({paidReceipts.length} Entries)
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">OR Number</th>
                <th className="p-2 border-r border-slate-200">Date Paid</th>
                <th className="p-2 border-r border-slate-200">Payor / Applicant</th>
                <th className="p-2 border-r border-slate-200">Nature of Collection</th>
                <th className="p-2 border-r border-slate-200">Mode</th>
                <th className="p-2 border-r border-slate-200">Collecting Officer</th>
                <th className="p-2 text-right">Amount (₱)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {paidReceipts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-5 text-center text-slate-500 italic">
                    No paid Official Receipts recorded in the database for the selected period.
                  </td>
                </tr>
              ) : (
                paidReceipts.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="p-2 border-r border-slate-200 font-mono font-bold text-slate-900">{r.receiptNumber}</td>
                    <td className="p-2 border-r border-slate-200 text-slate-700 whitespace-nowrap">
                      {formatPrintDate(r.paymentDate || r.dateRequested)}
                    </td>
                    <td className="p-2 border-r border-slate-200 font-semibold text-slate-900">{r.applicantName}</td>
                    <td className="p-2 border-r border-slate-200 text-slate-700">
                      {CERTIFICATE_LABELS[r.certificateType]?.label || r.certificateType}
                    </td>
                    <td className="p-2 border-r border-slate-200 text-slate-600">{r.paymentMethod || 'Cash'}</td>
                    <td className="p-2 border-r border-slate-200 text-slate-600">
                      {r.cashierName || signatories.barangayTreasurer.name}
                    </td>
                    <td className="p-2 text-right font-mono font-bold text-emerald-900">
                      {formatPesoAmount(r.feeAmount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {paidReceipts.length > 0 && (
              <tfoot className="bg-slate-100 border-t-2 border-slate-400 font-bold">
                <tr>
                  <td colSpan={6} className="p-2 border-r border-slate-300 text-right uppercase">
                    Grand Total Accounted Collections
                  </td>
                  <td className="p-2 text-right font-mono font-black text-emerald-950">
                    {formatPesoAmount(grossCollections)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        <p className="text-[10px] text-slate-500 italic">
          Certification: I hereby certify on my official oath that the above is a true statement of all collections received by me during the period stated above, pursuant to {meta.legalBasis}
        </p>
      </div>
    );

    return {
      printConfig: {
        title: meta.title,
        subtitle: meta.subtitle,
        reportCode,
        period: period.label,
        orientation: meta.defaultOrientation,
        preparedBy: {
          name: signatories.barangayTreasurer.name,
          designation: 'Barangay Treasurer / Accountable Collecting Officer',
        },
        certifiedBy: signatories.barangaySecretary,
        approvedBy: signatories.punongBarangay,
        content,
      },
      previewContent: content,
      csvHeaders: ['OR Number', 'Reference No', 'Date Paid', 'Payor', 'Nature of Collection', 'Payment Mode', 'Exempted', 'Collecting Officer', 'Amount (PHP)'],
      csvRows: periodRequests
        .filter((r) => Boolean(r.receiptNumber) || r.isExempted)
        .map((r) => [
          r.receiptNumber || 'EXEMPT',
          r.referenceNumber,
          r.paymentDate || r.dateIssued || r.dateRequested,
          r.applicantName,
          CERTIFICATE_LABELS[r.certificateType]?.label || r.certificateType,
          r.paymentMethod || (r.isExempted ? 'Exempted' : 'Cash'),
          r.isExempted ? 'YES' : 'NO',
          r.cashierName || signatories.barangayTreasurer.name,
          r.receiptNumber ? r.feeAmount : 0,
        ]),
      csvSlug: 'coa_rcd_collections_deposits',
    };
  }

  // =========================================================================
  // 2. COA RCI — Report of Checks Issued & Disbursement Register
  // =========================================================================
  if (id === 'coa_rci') {
    const periodVouchers = filterByPeriod(
      data.vouchers,
      period,
      (v) => v.dateReleased || v.dateApproved || v.datePrepared
    ).sort((a, b) => (a.datePrepared || '').localeCompare(b.datePrepared || ''));

    const totalVoucherAmt = periodVouchers.reduce((s, v) => s + Number(v.amount || 0), 0);
    const releasedVouchers = periodVouchers.filter(
      (v) => v.status === 'Released' || v.status === 'Liquidated' || v.status === 'Check Issued'
    );
    const totalChecksIssued = releasedVouchers.reduce((s, v) => s + Number(v.amount || 0), 0);
    const pendingVouchers = periodVouchers.filter(
      (v) => v.status === 'Pending Review' || v.status === 'Approved'
    );
    const totalPendingAmt = pendingVouchers.reduce((s, v) => s + Number(v.amount || 0), 0);

    // Breakdown by Fund Source
    const fundMap = new Map<string, { count: number; total: number; released: number }>();
    periodVouchers.forEach((v) => {
      const key = v.fundSource || 'General Fund';
      const prev = fundMap.get(key) || { count: 0, total: 0, released: 0 };
      prev.count += 1;
      prev.total += Number(v.amount || 0);
      if (v.status === 'Released' || v.status === 'Liquidated' || v.status === 'Check Issued') {
        prev.released += Number(v.amount || 0);
      }
      fundMap.set(key, prev);
    });
    const fundBreakdown = Array.from(fundMap.entries());

    const content = (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
          <div className="p-2.5 bg-blue-50 border border-blue-300 rounded-lg">
            <span className="text-[10px] text-blue-800 uppercase font-bold block">Total DVs Processed</span>
            <span className="text-base font-black text-blue-950 font-mono">{periodVouchers.length}</span>
          </div>
          <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg">
            <span className="text-[10px] text-emerald-800 uppercase font-bold block">Checks Issued / Released</span>
            <span className="text-base font-black text-emerald-950 font-mono">
              {formatPesoAmount(totalChecksIssued)}
            </span>
          </div>
          <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-lg">
            <span className="text-[10px] text-amber-800 uppercase font-bold block">Pending / Unreleased DVs</span>
            <span className="text-base font-black text-amber-950 font-mono">
              {formatPesoAmount(totalPendingAmt)}
            </span>
          </div>
          <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
            <span className="text-[10px] text-slate-600 uppercase font-bold block">Gross Voucher Total</span>
            <span className="text-base font-black text-slate-900 font-mono">
              {formatPesoAmount(totalVoucherAmt)}
            </span>
          </div>
        </div>

        {/* Summary by Fund Source */}
        {fundBreakdown.length > 0 && (
          <div className="border border-slate-300 rounded-lg overflow-hidden">
            <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
              Part I — Disbursements Summary by Fund Source
            </div>
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
                <tr>
                  <th className="p-2 border-r border-slate-200">Fund Source / Account</th>
                  <th className="p-2 border-r border-slate-200 text-right">DV Count</th>
                  <th className="p-2 border-r border-slate-200 text-right">Checks Issued / Released (₱)</th>
                  <th className="p-2 text-right">Total Voucher Amount (₱)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {fundBreakdown.map(([fund, stat]) => (
                  <tr key={fund} className="hover:bg-slate-50">
                    <td className="p-2 border-r border-slate-200 font-bold text-slate-900">{fund}</td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono">{stat.count}</td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono text-emerald-900 font-semibold">
                      {formatPesoAmount(stat.released)}
                    </td>
                    <td className="p-2 text-right font-mono font-bold text-slate-900">
                      {formatPesoAmount(stat.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Detailed RCI Table */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Part II — Chronological Check &amp; Disbursement Voucher Register
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">DV No.</th>
                <th className="p-2 border-r border-slate-200">Check No.</th>
                <th className="p-2 border-r border-slate-200">Date Prepared</th>
                <th className="p-2 border-r border-slate-200">Payee / Claimant</th>
                <th className="p-2 border-r border-slate-200">Nature of Payment / Particulars</th>
                <th className="p-2 border-r border-slate-200">Fund Source</th>
                <th className="p-2 border-r border-slate-200">Status</th>
                <th className="p-2 text-right">Amount (₱)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {periodVouchers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-5 text-center text-slate-500 italic">
                    No disbursement vouchers or checks recorded in the database for this reporting period.
                  </td>
                </tr>
              ) : (
                periodVouchers.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50">
                    <td className="p-2 border-r border-slate-200 font-mono font-bold text-slate-900">{v.dvNumber}</td>
                    <td className="p-2 border-r border-slate-200 font-mono text-slate-700">{v.checkNumber || '—'}</td>
                    <td className="p-2 border-r border-slate-200 text-slate-600 whitespace-nowrap">
                      {formatPrintDate(v.datePrepared)}
                    </td>
                    <td className="p-2 border-r border-slate-200 font-semibold text-slate-900">{v.payee}</td>
                    <td className="p-2 border-r border-slate-200 text-slate-700">{v.particulars}</td>
                    <td className="p-2 border-r border-slate-200 text-slate-600">{v.fundSource}</td>
                    <td className="p-2 border-r border-slate-200 font-semibold text-[10px] uppercase">{v.status}</td>
                    <td className="p-2 text-right font-mono font-bold text-slate-900">{formatPesoAmount(v.amount)}</td>
                  </tr>
                ))
              )}
            </tbody>
            {periodVouchers.length > 0 && (
              <tfoot className="bg-slate-100 border-t-2 border-slate-400 font-bold">
                <tr>
                  <td colSpan={7} className="p-2 border-r border-slate-300 text-right uppercase">
                    Total Disbursement Vouchers
                  </td>
                  <td className="p-2 text-right font-mono font-black text-[#233B63]">
                    {formatPesoAmount(totalVoucherAmt)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        <p className="text-[10px] text-slate-500 italic">
          Certified correct pursuant to {meta.legalBasis} All checks listed are supported by duly approved Disbursement Vouchers and complete documentary requirements.
        </p>
      </div>
    );

    return {
      printConfig: {
        title: meta.title,
        subtitle: meta.subtitle,
        reportCode,
        period: period.label,
        orientation: meta.defaultOrientation,
        preparedBy: {
          name: signatories.barangayTreasurer.name,
          designation: 'Barangay Treasurer / Disbursing Officer',
        },
        certifiedBy: signatories.barangaySecretary,
        approvedBy: signatories.punongBarangay,
        content,
      },
      previewContent: content,
      csvHeaders: ['DV Number', 'Check Number', 'Date Prepared', 'Date Approved', 'Date Released', 'Payee', 'Particulars', 'Fund Source', 'Treasurer Certified', 'Captain Approved', 'Status', 'Amount (PHP)'],
      csvRows: periodVouchers.map((v) => [
        v.dvNumber,
        v.checkNumber || '',
        v.datePrepared,
        v.dateApproved || '',
        v.dateReleased || '',
        v.payee,
        v.particulars,
        v.fundSource,
        v.treasurerCertified ? 'YES' : 'NO',
        v.captainApproved ? 'YES' : 'NO',
        v.status,
        v.amount,
      ]),
      csvSlug: 'coa_rci_checks_disbursements',
    };
  }

  // =========================================================================
  // 3. COA / DBM SAAOB — Statement of Appropriations, Allotments, Obligations & Balances
  // =========================================================================
  if (id === 'coa_saaob') {
    const annualBudget = Number(currentTenant.annualBudget || 0);
    const supplementalBudget = Number(currentTenant.supplementalBudget || 0);
    const totalAuthorized = annualBudget + supplementalBudget;

    const totalAppropriated = data.ppas.reduce((s, p) => s + Number(p.approvedBudget || 0), 0);
    const totalObligated = data.ppas.reduce((s, p) => s + Number(p.obligatedAmount || 0), 0);
    const totalDisbursed = data.ppas.reduce((s, p) => s + Number(p.disbursedAmount || 0), 0);
    const totalUnobligated = totalAppropriated - totalObligated;
    const totalUnpaidObligations = Math.max(0, totalObligated - totalDisbursed);
    const unprogrammedReserve = Math.max(0, totalAuthorized - totalAppropriated);

    // Group by Sector
    const sectors: Array<string> = [
      'General Public Services',
      'Social Services',
      'Economic Services',
      'Other Services',
    ];
    const sectorRows = sectors.map((sector) => {
      const items = data.ppas.filter((p) => p.sector === sector);
      const approp = items.reduce((s, p) => s + Number(p.approvedBudget || 0), 0);
      const oblig = items.reduce((s, p) => s + Number(p.obligatedAmount || 0), 0);
      const disb = items.reduce((s, p) => s + Number(p.disbursedAmount || 0), 0);
      return { sector, count: items.length, approp, oblig, disb, unoblig: approp - oblig };
    });

    const content = (
      <div className="space-y-4">
        {/* Authorized Budget Ceiling Banner */}
        <div className="p-3 bg-slate-50 border border-slate-300 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <span className="text-[10px] font-bold uppercase text-slate-500 block">
              Appropriation Ordinance Reference
            </span>
            <span className="font-bold text-slate-900">
              {currentTenant.budgetOrdinanceRef || `Annual Barangay Budget FY ${fiscalYear}`}
            </span>
          </div>
          <div className="flex flex-wrap gap-4 text-right font-mono">
            <div>
              <span className="text-[10px] text-slate-500 uppercase block font-sans">Annual Budget</span>
              <span className="font-bold text-slate-800">{formatPesoAmount(annualBudget)}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 uppercase block font-sans">Supplemental</span>
              <span className="font-bold text-slate-800">{formatPesoAmount(supplementalBudget)}</span>
            </div>
            <div>
              <span className="text-[10px] text-blue-700 uppercase block font-sans font-bold">Total Authorized</span>
              <span className="font-black text-[#233B63]">{formatPesoAmount(totalAuthorized)}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
          <div className="p-2.5 bg-blue-50 border border-blue-300 rounded-lg">
            <span className="text-[10px] text-blue-800 uppercase font-bold block">Total Appropriations</span>
            <span className="text-sm font-black text-[#233B63] font-mono">{formatPesoAmount(totalAppropriated)}</span>
          </div>
          <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-lg">
            <span className="text-[10px] text-amber-800 uppercase font-bold block">Obligations ({pct(totalObligated, totalAppropriated)})</span>
            <span className="text-sm font-black text-amber-950 font-mono">{formatPesoAmount(totalObligated)}</span>
          </div>
          <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg">
            <span className="text-[10px] text-emerald-800 uppercase font-bold block">Disbursed ({pct(totalDisbursed, totalAppropriated)})</span>
            <span className="text-sm font-black text-emerald-950 font-mono">{formatPesoAmount(totalDisbursed)}</span>
          </div>
          <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
            <span className="text-[10px] text-slate-600 uppercase font-bold block">Unobligated Balance</span>
            <span className="text-sm font-black text-slate-900 font-mono">{formatPesoAmount(totalUnobligated)}</span>
          </div>
          <div className="p-2.5 bg-purple-50 border border-purple-300 rounded-lg">
            <span className="text-[10px] text-purple-800 uppercase font-bold block">Unprogrammed Reserve</span>
            <span className="text-sm font-black text-purple-950 font-mono">{formatPesoAmount(unprogrammedReserve)}</span>
          </div>
        </div>

        {/* Sectoral Summary */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Part I — Summary by Functional Sector
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">Sector Classification</th>
                <th className="p-2 border-r border-slate-200 text-right">PPAs</th>
                <th className="p-2 border-r border-slate-200 text-right">Appropriation (₱)</th>
                <th className="p-2 border-r border-slate-200 text-right">Obligated (₱)</th>
                <th className="p-2 border-r border-slate-200 text-right">Disbursed (₱)</th>
                <th className="p-2 border-r border-slate-200 text-right">Unobligated Bal. (₱)</th>
                <th className="p-2 text-right">Util. Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {sectorRows.map((row) => (
                <tr key={row.sector} className="hover:bg-slate-50">
                  <td className="p-2 border-r border-slate-200 font-bold text-slate-900">{row.sector}</td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono">{row.count}</td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono">{formatPesoAmount(row.approp)}</td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono text-amber-900">{formatPesoAmount(row.oblig)}</td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono text-emerald-900">{formatPesoAmount(row.disb)}</td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono font-semibold">{formatPesoAmount(row.unoblig)}</td>
                  <td className="p-2 text-right font-mono font-bold text-blue-900">{pct(row.oblig, row.approp)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Line-Item PPA SAAOB Schedule */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Part II — Detailed PPA Appropriations, Obligations, Disbursements &amp; Balances
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">PPA Code</th>
                <th className="p-2 border-r border-slate-200">Program / Project / Activity</th>
                <th className="p-2 border-r border-slate-200">Fund Source</th>
                <th className="p-2 border-r border-slate-200 text-right">Appropriation (₱)</th>
                <th className="p-2 border-r border-slate-200 text-right">Obligated (₱)</th>
                <th className="p-2 border-r border-slate-200 text-right">Disbursed (₱)</th>
                <th className="p-2 border-r border-slate-200 text-right">Unobligated Bal. (₱)</th>
                <th className="p-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {data.ppas.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-5 text-center text-slate-500 italic">
                    No budget PPA line items recorded in the database.
                  </td>
                </tr>
              ) : (
                data.ppas.map((p) => {
                  const unoblig = Number(p.approvedBudget || 0) - Number(p.obligatedAmount || 0);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="p-2 border-r border-slate-200 font-mono font-bold text-slate-900">{p.ppaCode}</td>
                      <td className="p-2 border-r border-slate-200 font-semibold text-slate-900">{p.title}</td>
                      <td className="p-2 border-r border-slate-200 text-slate-600">{p.fundSource}</td>
                      <td className="p-2 border-r border-slate-200 text-right font-mono">{formatPesoAmount(p.approvedBudget)}</td>
                      <td className="p-2 border-r border-slate-200 text-right font-mono text-amber-900">{formatPesoAmount(p.obligatedAmount)}</td>
                      <td className="p-2 border-r border-slate-200 text-right font-mono text-emerald-900">{formatPesoAmount(p.disbursedAmount)}</td>
                      <td className="p-2 border-r border-slate-200 text-right font-mono font-semibold">{formatPesoAmount(unoblig)}</td>
                      <td className="p-2 text-right text-[10px] font-bold uppercase text-slate-700">{p.status}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot className="bg-slate-100 border-t-2 border-slate-400 font-bold text-slate-900">
              <tr>
                <td colSpan={3} className="p-2 border-r border-slate-300 uppercase">
                  Total Appropriations &amp; Obligations (Unpaid Obligations: {formatPesoAmount(totalUnpaidObligations)})
                </td>
                <td className="p-2 border-r border-slate-300 text-right font-mono">{formatPesoAmount(totalAppropriated)}</td>
                <td className="p-2 border-r border-slate-300 text-right font-mono">{formatPesoAmount(totalObligated)}</td>
                <td className="p-2 border-r border-slate-300 text-right font-mono">{formatPesoAmount(totalDisbursed)}</td>
                <td className="p-2 border-r border-slate-300 text-right font-mono font-black">{formatPesoAmount(totalUnobligated)}</td>
                <td className="p-2 text-right font-mono font-black">{pct(totalObligated, totalAppropriated)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <p className="text-[10px] text-slate-500 italic">
          Prepared in accordance with {meta.legalBasis}
        </p>
      </div>
    );

    return {
      printConfig: {
        title: meta.title,
        subtitle: meta.subtitle,
        reportCode,
        period: period.label,
        orientation: meta.defaultOrientation,
        preparedBy: {
          name: signatories.barangayTreasurer.name,
          designation: 'Barangay Treasurer / Budget Officer',
        },
        certifiedBy: signatories.barangaySecretary,
        approvedBy: signatories.punongBarangay,
        content,
      },
      previewContent: content,
      csvHeaders: ['PPA Code', 'Title', 'Sector', 'Fund Source', 'Fiscal Year', 'Appropriation (PHP)', 'Obligated (PHP)', 'Disbursed (PHP)', 'Unobligated Balance (PHP)', 'Responsible Committee', 'Target Completion', 'Status'],
      csvRows: data.ppas.map((p) => [
        p.ppaCode,
        p.title,
        p.sector,
        p.fundSource,
        p.year,
        p.approvedBudget,
        p.obligatedAmount,
        p.disbursedAmount,
        Number(p.approvedBudget || 0) - Number(p.obligatedAmount || 0),
        p.responsibleCommittee,
        p.targetCompletionDate,
        p.status,
      ]),
      csvSlug: 'coa_dbm_saaob_budget_obligations',
    };
  }

  // =========================================================================
  // 4. DILG / DBM AIP & Mandatory Statutory Funds Utilization
  // =========================================================================
  if (id === 'dilg_aip') {
    const totalAuthorized =
      Number(currentTenant.annualBudget || 0) + Number(currentTenant.supplementalBudget || 0);
    const totalAppropriated = data.ppas.reduce((s, p) => s + Number(p.approvedBudget || 0), 0);
    const benchmarkBase = totalAuthorized > 0 ? totalAuthorized : totalAppropriated;

    const statutoryMatrix = STATUTORY_FUND_BENCHMARKS.map((item) => {
      const items = data.ppas.filter((p) => p.fundSource === item.fundSource);
      const allocated = items.reduce((s, p) => s + Number(p.approvedBudget || 0), 0);
      const obligated = items.reduce((s, p) => s + Number(p.obligatedAmount || 0), 0);
      const disbursed = items.reduce((s, p) => s + Number(p.disbursedAmount || 0), 0);
      const sharePct = benchmarkBase > 0 ? (allocated / benchmarkBase) * 100 : 0;
      const meetsMin =
        item.requiredMinPct === null
          ? null
          : benchmarkBase > 0 && sharePct + 0.01 >= item.requiredMinPct;
      return {
        ...item,
        ppaCount: items.length,
        allocated,
        obligated,
        disbursed,
        unexpended: allocated - disbursed,
        sharePct,
        meetsMin,
      };
    });

    const content = (
      <div className="space-y-4">
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Part I — Mandatory Statutory Fund Allocation &amp; Utilization Matrix (Base: {formatPesoAmount(benchmarkBase)})
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">Statutory Fund</th>
                <th className="p-2 border-r border-slate-200 text-right">Mandate</th>
                <th className="p-2 border-r border-slate-200 text-right">Allocated (₱)</th>
                <th className="p-2 border-r border-slate-200 text-right">Actual Share</th>
                <th className="p-2 border-r border-slate-200 text-right">Obligated (₱)</th>
                <th className="p-2 border-r border-slate-200 text-right">Disbursed (₱)</th>
                <th className="p-2 border-r border-slate-200 text-right">Unexpended (₱)</th>
                <th className="p-2 text-right">Compliance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {statutoryMatrix.map((row) => (
                <tr key={row.fundSource} className="hover:bg-slate-50">
                  <td className="p-2 border-r border-slate-200">
                    <div className="font-bold text-slate-900">{row.fundSource}</div>
                    <div className="text-[10px] text-slate-500">{row.legalBasis}</div>
                  </td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono">
                    {row.requiredMinPct !== null ? `≥ ${row.requiredMinPct}%` : 'Discretionary'}
                  </td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono font-bold">
                    {formatPesoAmount(row.allocated)}
                  </td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono font-bold text-blue-900">
                    {row.sharePct.toFixed(1)}%
                  </td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono text-amber-900">
                    {formatPesoAmount(row.obligated)}
                  </td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono text-emerald-900">
                    {formatPesoAmount(row.disbursed)}
                  </td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono">
                    {formatPesoAmount(row.unexpended)}
                  </td>
                  <td className="p-2 text-right text-[10px] font-bold uppercase">
                    {row.meetsMin === null ? (
                      <span className="text-slate-600">Standard</span>
                    ) : row.meetsMin ? (
                      <span className="text-emerald-800">Compliant</span>
                    ) : (
                      <span className="text-amber-800">Below Min %</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Part II: AIP Implementation Schedule */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Part II — Annual Investment Program (AIP) Schedule &amp; Linked Projects ({data.ppas.length} PPAs)
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">AIP / PPA Code</th>
                <th className="p-2 border-r border-slate-200">Program / Project / Activity</th>
                <th className="p-2 border-r border-slate-200">Implementing Committee</th>
                <th className="p-2 border-r border-slate-200">Fund Source</th>
                <th className="p-2 border-r border-slate-200">Target Date</th>
                <th className="p-2 border-r border-slate-200 text-right">Linked Projects</th>
                <th className="p-2 border-r border-slate-200 text-right">AIP Budget (₱)</th>
                <th className="p-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {data.ppas.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-5 text-center text-slate-500 italic">
                    No Annual Investment Program (AIP) line items recorded in the database.
                  </td>
                </tr>
              ) : (
                data.ppas.map((p) => {
                  const linkedCount = data.projects.filter((pr) => pr.linkedPpaId === p.id).length;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="p-2 border-r border-slate-200 font-mono font-bold text-slate-900">{p.ppaCode}</td>
                      <td className="p-2 border-r border-slate-200 font-semibold text-slate-900">{p.title}</td>
                      <td className="p-2 border-r border-slate-200 text-slate-700">{p.responsibleCommittee}</td>
                      <td className="p-2 border-r border-slate-200 text-slate-600">{p.fundSource}</td>
                      <td className="p-2 border-r border-slate-200 whitespace-nowrap text-slate-600">
                        {formatPrintDate(p.targetCompletionDate)}
                      </td>
                      <td className="p-2 border-r border-slate-200 text-right font-mono">{linkedCount}</td>
                      <td className="p-2 border-r border-slate-200 text-right font-mono font-bold">
                        {formatPesoAmount(p.approvedBudget)}
                      </td>
                      <td className="p-2 text-right text-[10px] font-bold uppercase text-slate-700">{p.status}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <p className="text-[10px] text-slate-500 italic">
          Formulated pursuant to {meta.legalBasis}
        </p>
      </div>
    );

    return {
      printConfig: {
        title: meta.title,
        subtitle: meta.subtitle,
        reportCode,
        period: period.label,
        orientation: meta.defaultOrientation,
        preparedBy: {
          name: signatories.barangaySecretary.name,
          designation: 'Barangay Secretary / BDC Secretariat',
        },
        certifiedBy: signatories.barangayTreasurer,
        approvedBy: signatories.punongBarangay,
        content,
      },
      previewContent: content,
      csvHeaders: ['Statutory Fund', 'Mandated Min %', 'PPA Count', 'Allocated (PHP)', 'Actual Share %', 'Obligated (PHP)', 'Disbursed (PHP)', 'Unexpended (PHP)', 'Compliance'],
      csvRows: statutoryMatrix.map((row) => [
        row.fundSource,
        row.requiredMinPct !== null ? `${row.requiredMinPct}%` : 'Discretionary',
        row.ppaCount,
        row.allocated,
        `${row.sharePct.toFixed(1)}%`,
        row.obligated,
        row.disbursed,
        row.unexpended,
        row.meetsMin === null ? 'Standard' : row.meetsMin ? 'Compliant' : 'Below Min %',
      ]),
      csvSlug: 'dilg_dbm_aip_statutory_funds',
    };
  }

  // =========================================================================
  // 5. DILG BFDP — Barangay Full Disclosure Policy Summary Board
  // =========================================================================
  if (id === 'dilg_bfdp') {
    const annualBudget = Number(currentTenant.annualBudget || 0);
    const supplementalBudget = Number(currentTenant.supplementalBudget || 0);
    const totalBudget = annualBudget + supplementalBudget;

    const periodCollections = filterByPeriod(
      data.serviceRequests,
      period,
      (r) => r.paymentDate || r.dateIssued || r.dateRequested
    )
      .filter((r) => Boolean(r.receiptNumber))
      .reduce((s, r) => s + Number(r.feeAmount || 0), 0);

    const periodVouchers = filterByPeriod(
      data.vouchers,
      period,
      (v) => v.dateReleased || v.dateApproved || v.datePrepared
    );
    const totalDisbursedVouchers = periodVouchers
      .filter((v) => v.status === 'Released' || v.status === 'Liquidated' || v.status === 'Check Issued')
      .reduce((s, v) => s + Number(v.amount || 0), 0);

    const dfPpas = data.ppas.filter((p) => p.fundSource === '20% Development Fund');
    const dfAllocated = dfPpas.reduce((s, p) => s + Number(p.approvedBudget || 0), 0);
    const dfDisbursed = dfPpas.reduce((s, p) => s + Number(p.disbursedAmount || 0), 0);

    const bdrrmPpas = data.ppas.filter((p) => p.fundSource === '5% BDRRMF');
    const bdrrmAllocated = bdrrmPpas.reduce((s, p) => s + Number(p.approvedBudget || 0), 0);
    const bdrrmDisbursed = bdrrmPpas.reduce((s, p) => s + Number(p.disbursedAmount || 0), 0);

    const awardedPrs = filterByPeriod(data.purchaseRequests, period, (p) => p.dateCreated).filter(
      (p) => Boolean(p.supplierAwarded)
    );
    const enactedMeasures = filterByPeriod(
      data.legislation,
      period,
      (m) => m.dateEnacted || m.dateProposed
    ).filter((m) => m.status === 'Enacted' || m.status === 'Transmitted');

    const content = (
      <div className="space-y-4">
        <div className="p-3 bg-blue-50/70 border border-blue-300 rounded-lg text-xs text-blue-950">
          <div className="font-bold uppercase text-[10px] text-blue-800 tracking-wider">
            Public Transparency Posting — DILG Memorandum Circular No. 2014-81
          </div>
          <p className="mt-1">
            This consolidated Barangay Full Disclosure Policy (BFDP) summary is compiled directly from live Barangay operational records for mandatory public posting at the Barangay Hall bulletin board and conspicuous community places.
          </p>
        </div>

        {/* Section A: Financial Disclosure Summary */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Section A — Barangay Budget, Income &amp; Expenditure Disclosure
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="p-2 border-r border-slate-200 font-semibold text-slate-800">
                  Authorized Annual Budget ({currentTenant.budgetOrdinanceRef || `FY ${fiscalYear}`})
                </td>
                <td className="p-2 text-right font-mono font-bold text-slate-900">{formatPesoAmount(annualBudget)}</td>
              </tr>
              <tr>
                <td className="p-2 border-r border-slate-200 font-semibold text-slate-800">Supplemental Budget Appropriations</td>
                <td className="p-2 text-right font-mono font-bold text-slate-900">{formatPesoAmount(supplementalBudget)}</td>
              </tr>
              <tr className="bg-slate-50">
                <td className="p-2 border-r border-slate-200 font-bold text-[#233B63]">Total Authorized Barangay Budget</td>
                <td className="p-2 text-right font-mono font-black text-[#233B63]">{formatPesoAmount(totalBudget)}</td>
              </tr>
              <tr>
                <td className="p-2 border-r border-slate-200 font-semibold text-slate-800">Local Frontline Collections (Official Receipts)</td>
                <td className="p-2 text-right font-mono font-bold text-emerald-900">{formatPesoAmount(periodCollections)}</td>
              </tr>
              <tr>
                <td className="p-2 border-r border-slate-200 font-semibold text-slate-800">Actual Check Disbursements Released / Liquidated</td>
                <td className="p-2 text-right font-mono font-bold text-blue-900">{formatPesoAmount(totalDisbursedVouchers)}</td>
              </tr>
              <tr>
                <td className="p-2 border-r border-slate-200 font-semibold text-slate-800">
                  20% Development Fund — Allocated / Disbursed ({pct(dfDisbursed, dfAllocated)})
                </td>
                <td className="p-2 text-right font-mono font-bold text-slate-900">
                  {formatPesoAmount(dfAllocated)} / {formatPesoAmount(dfDisbursed)}
                </td>
              </tr>
              <tr>
                <td className="p-2 border-r border-slate-200 font-semibold text-slate-800">
                  5% BDRRMF (Calamity Fund) — Allocated / Disbursed ({pct(bdrrmDisbursed, bdrrmAllocated)})
                </td>
                <td className="p-2 text-right font-mono font-bold text-slate-900">
                  {formatPesoAmount(bdrrmAllocated)} / {formatPesoAmount(bdrrmDisbursed)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Section B: Bids & Awards Disclosure */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Section B — Summary of Awarded Procurements ({awardedPrs.length} Contracts)
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">PR / PO Ref</th>
                <th className="p-2 border-r border-slate-200">Item / Project Description</th>
                <th className="p-2 border-r border-slate-200">Awarded Supplier</th>
                <th className="p-2 text-right">Contract Price (₱)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {awardedPrs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-4 text-center text-slate-500 italic">
                    No awarded procurement contracts recorded for this reporting period.
                  </td>
                </tr>
              ) : (
                awardedPrs.map((pr) => (
                  <tr key={pr.id}>
                    <td className="p-2 border-r border-slate-200 font-mono font-bold">
                      {pr.poNumber || pr.prNumber}
                    </td>
                    <td className="p-2 border-r border-slate-200">{pr.itemDescription}</td>
                    <td className="p-2 border-r border-slate-200 font-semibold">{pr.supplierAwarded}</td>
                    <td className="p-2 text-right font-mono font-bold">
                      {formatPesoAmount(pr.awardedAmount ?? pr.estimatedCost)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Section C: Enacted Ordinances & Resolutions */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Section C — Enacted Sanggunian Ordinances &amp; Resolutions ({enactedMeasures.length} Measures)
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">Ref No.</th>
                <th className="p-2 border-r border-slate-200">Type</th>
                <th className="p-2 border-r border-slate-200">Measure Title</th>
                <th className="p-2 text-right">Date Enacted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {enactedMeasures.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-4 text-center text-slate-500 italic">
                    No enacted ordinances or resolutions recorded for this reporting period.
                  </td>
                </tr>
              ) : (
                enactedMeasures.map((m) => (
                  <tr key={m.id}>
                    <td className="p-2 border-r border-slate-200 font-mono font-bold">{m.referenceNumber}</td>
                    <td className="p-2 border-r border-slate-200">{m.type}</td>
                    <td className="p-2 border-r border-slate-200 font-semibold">{m.title}</td>
                    <td className="p-2 text-right whitespace-nowrap">{formatPrintDate(m.dateEnacted || m.dateProposed)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <p className="text-[10px] text-slate-500 italic">
          Posted in compliance with {meta.legalBasis}
        </p>
      </div>
    );

    return {
      printConfig: {
        title: meta.title,
        subtitle: meta.subtitle,
        reportCode,
        period: period.label,
        orientation: meta.defaultOrientation,
        preparedBy: signatories.barangaySecretary,
        certifiedBy: signatories.barangayTreasurer,
        approvedBy: signatories.punongBarangay,
        content,
      },
      previewContent: content,
      csvHeaders: ['Disclosure Item', 'Category', 'Amount / Metric'],
      csvRows: [
        ['Annual Budget', 'Budget', annualBudget],
        ['Supplemental Budget', 'Budget', supplementalBudget],
        ['Total Authorized Budget', 'Budget', totalBudget],
        ['Local Revenue Collections (ORs)', 'Revenue', periodCollections],
        ['Checks Released / Liquidated', 'Expenditure', totalDisbursedVouchers],
        ['20% Development Fund Allocated', '20% DF', dfAllocated],
        ['20% Development Fund Disbursed', '20% DF', dfDisbursed],
        ['5% BDRRMF Allocated', '5% BDRRMF', bdrrmAllocated],
        ['5% BDRRMF Disbursed', '5% BDRRMF', bdrrmDisbursed],
        ['Awarded Procurement Contracts', 'Procurement', awardedPrs.length],
        ['Infrastructure Projects Tracked', 'Projects', data.projects.length],
        ['Enacted Ordinances & Resolutions', 'Legislation', enactedMeasures.length],
      ],
      csvSlug: 'dilg_bfdp_full_disclosure_summary',
    };
  }

  // =========================================================================
  // 6. GPPB / RA 9184 PMR — Procurement Monitoring Report & BAC Awards Registry
  // =========================================================================
  if (id === 'gppb_pmr') {
    const periodPrs = filterByPeriod(data.purchaseRequests, period, (p) => p.dateCreated);
    const periodRfqs = filterByPeriod(data.rfqs, period, (r) => r.datePosted);
    const periodBac = filterByPeriod(data.bacResolutions, period, (b) => b.dateAdopted);

    const ppaLookup = new Map(data.ppas.map((p) => [p.id, p]));
    const totalAbc = periodPrs.reduce((s, p) => s + Number(p.estimatedCost || 0), 0);
    const awardedPrs = periodPrs.filter((p) => Number(p.awardedAmount || 0) > 0);
    const totalAwarded = awardedPrs.reduce((s, p) => s + Number(p.awardedAmount || 0), 0);
    const totalAwardedAbc = awardedPrs.reduce((s, p) => s + Number(p.estimatedCost || 0), 0);
    const procurementSavings = Math.max(0, totalAwardedAbc - totalAwarded);

    const content = (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
          <div className="p-2.5 bg-blue-50 border border-blue-300 rounded-lg">
            <span className="text-[10px] text-blue-800 uppercase font-bold block">Purchase Requests</span>
            <span className="text-base font-black text-[#233B63] font-mono">{periodPrs.length}</span>
          </div>
          <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
            <span className="text-[10px] text-slate-600 uppercase font-bold block">Total ABC (Est.)</span>
            <span className="text-sm font-black text-slate-900 font-mono">{formatPesoAmount(totalAbc)}</span>
          </div>
          <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg">
            <span className="text-[10px] text-emerald-800 uppercase font-bold block">Total Awarded</span>
            <span className="text-sm font-black text-emerald-950 font-mono">{formatPesoAmount(totalAwarded)}</span>
          </div>
          <div className="p-2.5 bg-teal-50 border border-teal-300 rounded-lg">
            <span className="text-[10px] text-teal-800 uppercase font-bold block">Procurement Savings</span>
            <span className="text-sm font-black text-teal-950 font-mono">{formatPesoAmount(procurementSavings)}</span>
          </div>
          <div className="p-2.5 bg-purple-50 border border-purple-300 rounded-lg">
            <span className="text-[10px] text-purple-800 uppercase font-bold block">RFQs / BAC Res.</span>
            <span className="text-base font-black text-purple-950 font-mono">
              {periodRfqs.length} / {periodBac.length}
            </span>
          </div>
        </div>

        {/* Part I: Purchase Requests & Contract Awards */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Part I — Procurement Monitoring Schedule (Purchase Requests, Modes &amp; Awards)
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">PR / PO No.</th>
                <th className="p-2 border-r border-slate-200">Item / Particulars &amp; Linked PPA</th>
                <th className="p-2 border-r border-slate-200">Mode of Procurement</th>
                <th className="p-2 border-r border-slate-200 text-right">ABC (₱)</th>
                <th className="p-2 border-r border-slate-200">Awarded Supplier</th>
                <th className="p-2 border-r border-slate-200 text-right">Awarded Price (₱)</th>
                <th className="p-2 text-right">Stage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {periodPrs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-5 text-center text-slate-500 italic">
                    No purchase requests recorded in the database for this reporting period.
                  </td>
                </tr>
              ) : (
                periodPrs.map((pr) => {
                  const ppa = ppaLookup.get(pr.linkedPpaId);
                  return (
                    <tr key={pr.id} className="hover:bg-slate-50">
                      <td className="p-2 border-r border-slate-200 font-mono font-bold text-slate-900">
                        <div>{pr.prNumber}</div>
                        {pr.poNumber && <div className="text-[10px] text-blue-700">{pr.poNumber}</div>}
                      </td>
                      <td className="p-2 border-r border-slate-200">
                        <div className="font-semibold text-slate-900">
                          {pr.itemDescription} ({pr.quantity} {pr.unit})
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {ppa ? `${ppa.ppaCode} · ${ppa.fundSource}` : pr.requestingOffice}
                        </div>
                      </td>
                      <td className="p-2 border-r border-slate-200 text-slate-700">{pr.procurementMethod}</td>
                      <td className="p-2 border-r border-slate-200 text-right font-mono">
                        {formatPesoAmount(pr.estimatedCost)}
                      </td>
                      <td className="p-2 border-r border-slate-200 font-semibold text-slate-800">
                        {pr.supplierAwarded || 'Pending Award'}
                      </td>
                      <td className="p-2 border-r border-slate-200 text-right font-mono font-bold text-emerald-900">
                        {pr.awardedAmount ? formatPesoAmount(pr.awardedAmount) : '—'}
                      </td>
                      <td className="p-2 text-right text-[10px] font-bold uppercase text-slate-700">
                        {pr.status.replace(/_/g, ' ')}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Part II: BAC Resolutions */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Part II — Bids &amp; Awards Committee (BAC) Resolutions ({periodBac.length} Resolutions)
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">Resolution No.</th>
                <th className="p-2 border-r border-slate-200">Procurement Project</th>
                <th className="p-2 border-r border-slate-200">Mode / Supplier</th>
                <th className="p-2 border-r border-slate-200">Date Adopted</th>
                <th className="p-2 border-r border-slate-200 text-right">ABC (₱)</th>
                <th className="p-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {periodBac.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-4 text-center text-slate-500 italic">
                    No BAC resolutions recorded for this reporting period.
                  </td>
                </tr>
              ) : (
                periodBac.map((b) => (
                  <tr key={b.id}>
                    <td className="p-2 border-r border-slate-200 font-mono font-bold">{b.resolutionNumber}</td>
                    <td className="p-2 border-r border-slate-200 font-semibold">{b.projectName}</td>
                    <td className="p-2 border-r border-slate-200 text-slate-600">
                      {[b.modeOfProcurement, b.supplierAwarded].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="p-2 border-r border-slate-200 whitespace-nowrap">{formatPrintDate(b.dateAdopted)}</td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono font-bold">
                      {formatPesoAmount(b.approvedBudget)}
                    </td>
                    <td className="p-2 text-right text-[10px] font-bold uppercase">{b.status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <p className="text-[10px] text-slate-500 italic">
          Submitted in compliance with {meta.legalBasis}
        </p>
      </div>
    );

    return {
      printConfig: {
        title: meta.title,
        subtitle: meta.subtitle,
        reportCode,
        period: period.label,
        orientation: meta.defaultOrientation,
        preparedBy: {
          name: signatories.barangaySecretary.name,
          designation: 'BAC Secretariat / Barangay Secretary',
        },
        certifiedBy: {
          name: signatories.barangayTreasurer.name,
          designation: 'Barangay Treasurer / Funds Certifying Officer',
        },
        approvedBy: {
          name: signatories.punongBarangay.name,
          designation: 'Punong Barangay / Head of Procuring Entity (HoPE)',
        },
        content,
      },
      previewContent: content,
      csvHeaders: ['PR Number', 'PO Number', 'Date Created', 'Requesting Office', 'Item Description', 'Qty', 'Unit', 'Procurement Method', 'ABC (PHP)', 'Supplier Awarded', 'Awarded Amount (PHP)', 'Status'],
      csvRows: periodPrs.map((pr) => [
        pr.prNumber,
        pr.poNumber || '',
        pr.dateCreated,
        pr.requestingOffice,
        pr.itemDescription,
        pr.quantity,
        pr.unit,
        pr.procurementMethod,
        pr.estimatedCost,
        pr.supplierAwarded || '',
        pr.awardedAmount ?? '',
        pr.status,
      ]),
      csvSlug: 'gppb_ra9184_procurement_monitoring_report',
    };
  }

  // =========================================================================
  // 7. COA / DILG Infrastructure & Development Projects Monitoring Report
  // =========================================================================
  const ppaLookup = new Map(data.ppas.map((p) => [p.id, p]));
  const totalContractCost = data.projects.reduce((s, p) => s + Number(p.contractAmount || 0), 0);
  const completedProjects = data.projects.filter((p) => p.status === 'Completed').length;
  const ongoingProjects = data.projects.filter(
    (p) => p.status === 'Ongoing' || p.status === 'Under Inspection'
  ).length;
  const delayedProjects = data.projects.filter((p) => p.status === 'Delayed').length;
  const avgProgress =
    data.projects.length > 0
      ? (data.projects.reduce((s, p) => s + Number(p.progressPercent || 0), 0) / data.projects.length).toFixed(1)
      : '0.0';

  const content = (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
        <div className="p-2.5 bg-blue-50 border border-blue-300 rounded-lg">
          <span className="text-[10px] text-blue-800 uppercase font-bold block">Total Projects</span>
          <span className="text-base font-black text-[#233B63] font-mono">{data.projects.length}</span>
        </div>
        <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
          <span className="text-[10px] text-slate-600 uppercase font-bold block">Total Contract Cost</span>
          <span className="text-sm font-black text-slate-900 font-mono">{formatPesoAmount(totalContractCost)}</span>
        </div>
        <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg">
          <span className="text-[10px] text-emerald-800 uppercase font-bold block">Completed</span>
          <span className="text-base font-black text-emerald-950 font-mono">{completedProjects}</span>
        </div>
        <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-lg">
          <span className="text-[10px] text-amber-800 uppercase font-bold block">Ongoing / Delayed</span>
          <span className="text-base font-black text-amber-950 font-mono">
            {ongoingProjects} / {delayedProjects}
          </span>
        </div>
        <div className="p-2.5 bg-teal-50 border border-teal-300 rounded-lg">
          <span className="text-[10px] text-teal-800 uppercase font-bold block">Avg. Accomplishment</span>
          <span className="text-base font-black text-teal-950 font-mono">{avgProgress}%</span>
        </div>
      </div>

      <div className="border border-slate-300 rounded-lg overflow-hidden">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-100 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
            <tr>
              <th className="p-2 border-r border-slate-200">Project Code</th>
              <th className="p-2 border-r border-slate-200">Project Title &amp; Location</th>
              <th className="p-2 border-r border-slate-200">Contractor / Implementing Mode</th>
              <th className="p-2 border-r border-slate-200">Fund Source / PPA</th>
              <th className="p-2 border-r border-slate-200">Timeline</th>
              <th className="p-2 border-r border-slate-200 text-right">Contract Cost (₱)</th>
              <th className="p-2 border-r border-slate-200 text-right">% Done</th>
              <th className="p-2 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {data.projects.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-5 text-center text-slate-500 italic">
                  No barangay infrastructure or development projects currently recorded in the database.
                </td>
              </tr>
            ) : (
              data.projects.map((p) => {
                const ppa = ppaLookup.get(p.linkedPpaId);
                return (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="p-2 border-r border-slate-200 font-mono font-bold text-slate-900">{p.projectCode}</td>
                    <td className="p-2 border-r border-slate-200">
                      <div className="font-semibold text-slate-900">{p.title}</div>
                      <div className="text-[10px] text-slate-500">{p.location}</div>
                    </td>
                    <td className="p-2 border-r border-slate-200 text-slate-700">{p.contractorOrInHouse}</td>
                    <td className="p-2 border-r border-slate-200 text-slate-600">
                      {ppa ? `${ppa.ppaCode} (${ppa.fundSource})` : '—'}
                    </td>
                    <td className="p-2 border-r border-slate-200 text-[10px] text-slate-600 whitespace-nowrap">
                      {formatPrintDate(p.startDate)} – {formatPrintDate(p.targetEndDate)}
                    </td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono font-bold">
                      {formatPesoAmount(p.contractAmount)}
                    </td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono font-bold text-blue-900">
                      {p.progressPercent}%
                    </td>
                    <td className="p-2 text-right text-[10px] font-bold uppercase text-slate-700">{p.status}</td>
                  </tr>
                );
              })
            )}
          </tbody>
          {data.projects.length > 0 && (
            <tfoot className="bg-slate-100 border-t-2 border-slate-400 font-bold">
              <tr>
                <td colSpan={5} className="p-2 border-r border-slate-300 uppercase">
                  Total Portfolio Contract Amount ({data.projects.length} Projects)
                </td>
                <td className="p-2 border-r border-slate-300 text-right font-mono font-black text-[#233B63]">
                  {formatPesoAmount(totalContractCost)}
                </td>
                <td className="p-2 border-r border-slate-300 text-right font-mono font-black">{avgProgress}%</td>
                <td className="p-2 text-right">—</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <p className="text-[10px] text-slate-500 italic">
        Prepared for quarterly infrastructure monitoring and public transparency pursuant to {meta.legalBasis}
      </p>
    </div>
  );

  return {
    printConfig: {
      title: meta.title,
      subtitle: meta.subtitle,
      reportCode,
      period: period.label,
      orientation: meta.defaultOrientation,
      preparedBy: signatories.barangaySecretary,
      certifiedBy: signatories.barangayTreasurer,
      approvedBy: signatories.punongBarangay,
      content,
    },
    previewContent: content,
    csvHeaders: ['Project Code', 'Title', 'Location', 'Contractor / Mode', 'Linked PPA', 'Fund Source', 'Start Date', 'Target End Date', 'Contract Amount (PHP)', 'Progress %', 'Status', 'Inspector Notes'],
    csvRows: data.projects.map((p) => {
      const ppa = ppaLookup.get(p.linkedPpaId);
      return [
        p.projectCode,
        p.title,
        p.location,
        p.contractorOrInHouse,
        ppa?.ppaCode || '',
        ppa?.fundSource || '',
        p.startDate,
        p.targetEndDate,
        p.contractAmount,
        p.progressPercent,
        p.status,
        p.inspectorNotes || '',
      ];
    }),
    csvSlug: 'coa_dilg_infrastructure_projects_report',
  };
}
