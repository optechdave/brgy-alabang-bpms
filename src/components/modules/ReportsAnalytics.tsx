import React, { useState } from 'react';
import { Printer, Download } from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import { formatPesoAmount, resolveOfficialSignatories, sanitizePrintFilename } from '../../lib/printHelpers.ts';

export const ReportsAnalytics: React.FC = () => {
  const {
    residents,
    households,
    serviceRequests,
    luponCases,
    currentTenant,
    currentUser,
    allUsers,
    openPrintPreview,
    canPrintRecords,
  } = useBPMS();

  const [activeReport, setActiveReport] = useState<'demographics' | 'justice' | 'frontline'>('demographics');

  const signatories = resolveOfficialSignatories(currentTenant, allUsers, currentUser);
  const fy = currentTenant.budgetYear || new Date().getFullYear();

  // Live computations
  const totalResidents = residents.length;
  const seniorCount = residents.filter((r) => r.isSeniorCitizen).length;
  const pwdCount = residents.filter((r) => r.isPWD).length;
  const indigentCount = residents.filter((r) => r.is4PsBeneficiary).length;
  const jobseekerCount = residents.filter((r) => r.isFirstTimeJobseeker).length;
  const voterCount = residents.filter((r) => r.isRegisteredVoter).length;

  const configuredPuroks = currentTenant.puroks || [];
  const unassignedPurokResidents = residents.filter((r) => !configuredPuroks.includes(r.purok));

  const issuedClearances = serviceRequests.filter((r) => r.status === 'issued').length;
  const freeExemptions = serviceRequests.filter((r) => r.isExempted).length;
  const collectionsTotal = serviceRequests.filter((r) => r.receiptNumber).reduce((s, r) => s + r.feeAmount, 0);

  // Universal Print Preview Handler for All Reports
  const handlePrintReport = () => {
    if (activeReport === 'demographics') {
      openPrintPreview({
        title: 'Socio-Demographic & Registry of Barangay Inhabitants (RBI) Statistical Return',
        subtitle: 'Consolidated Population Census, Vulnerability Profiles, and Territorial Purok Distribution',
        reportCode: `DILG-RBI-ANNUAL-${fy}`,
        period: `Calendar Year ${fy}`,
        orientation: 'landscape',
        preparedBy: {
          name: signatories.barangaySecretary.name,
          designation: 'Barangay Secretary / RBI Records Custodian',
        },
        certifiedBy: signatories.barangayTreasurer,
        approvedBy: signatories.punongBarangay,
        content: (
          <div className="space-y-4">
            {/* KPI Summary Tiles */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center text-xs">
              <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Total Inhabitants</span>
                <span className="text-base font-black text-[#233B63]">{totalResidents}</span>
              </div>
              <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Households</span>
                <span className="text-base font-black text-slate-800">{households.length}</span>
              </div>
              <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Seniors (60+)</span>
                <span className="text-base font-black text-purple-900">{seniorCount}</span>
              </div>
              <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">PWDs</span>
                <span className="text-base font-black text-teal-900">{pwdCount}</span>
              </div>
              <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Indigents / 4Ps</span>
                <span className="text-base font-black text-amber-900">{indigentCount}</span>
              </div>
              <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Voters</span>
                <span className="text-base font-black text-blue-900">{voterCount}</span>
              </div>
            </div>

            {/* Purok Breakdown Table */}
            <div className="border border-slate-300 rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="p-2 border-r border-slate-200">Territorial Purok / Zone</th>
                    <th className="p-2 border-r border-slate-200 text-right">Total Inhabitants</th>
                    <th className="p-2 border-r border-slate-200 text-right">Senior Citizens</th>
                    <th className="p-2 border-r border-slate-200 text-right">PWD Inhabitants</th>
                    <th className="p-2 border-r border-slate-200 text-right">4Ps / Indigent</th>
                    <th className="p-2 border-r border-slate-200 text-right">First-Time Jobseeker</th>
                    <th className="p-2 text-right">% Population Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {configuredPuroks.map((p) => {
                    const pResidents = residents.filter((r) => r.purok === p);
                    const count = pResidents.length;
                    const seniors = pResidents.filter((r) => r.isSeniorCitizen).length;
                    const pwds = pResidents.filter((r) => r.isPWD).length;
                    const indigents = pResidents.filter((r) => r.is4PsBeneficiary).length;
                    const jobseekers = pResidents.filter((r) => r.isFirstTimeJobseeker).length;
                    const pct = totalResidents ? ((count / totalResidents) * 100).toFixed(1) : '0.0';

                    return (
                      <tr key={p} className="hover:bg-slate-50">
                        <td className="p-2 border-r border-slate-200 font-bold text-slate-900">{p}</td>
                        <td className="p-2 border-r border-slate-200 text-right font-mono font-bold text-[#233B63]">{count}</td>
                        <td className="p-2 border-r border-slate-200 text-right font-mono">{seniors}</td>
                        <td className="p-2 border-r border-slate-200 text-right font-mono">{pwds}</td>
                        <td className="p-2 border-r border-slate-200 text-right font-mono">{indigents}</td>
                        <td className="p-2 border-r border-slate-200 text-right font-mono">{jobseekers}</td>
                        <td className="p-2 text-right font-mono font-bold text-blue-800">{pct}%</td>
                      </tr>
                    );
                  })}
                  {unassignedPurokResidents.length > 0 && (
                    <tr className="hover:bg-slate-50 bg-amber-50/40">
                      <td className="p-2 border-r border-slate-200 font-bold text-slate-900">Other / Unassigned Purok</td>
                      <td className="p-2 border-r border-slate-200 text-right font-mono font-bold text-[#233B63]">{unassignedPurokResidents.length}</td>
                      <td className="p-2 border-r border-slate-200 text-right font-mono">{unassignedPurokResidents.filter((r) => r.isSeniorCitizen).length}</td>
                      <td className="p-2 border-r border-slate-200 text-right font-mono">{unassignedPurokResidents.filter((r) => r.isPWD).length}</td>
                      <td className="p-2 border-r border-slate-200 text-right font-mono">{unassignedPurokResidents.filter((r) => r.is4PsBeneficiary).length}</td>
                      <td className="p-2 border-r border-slate-200 text-right font-mono">{unassignedPurokResidents.filter((r) => r.isFirstTimeJobseeker).length}</td>
                      <td className="p-2 text-right font-mono font-bold text-blue-800">
                        {totalResidents ? ((unassignedPurokResidents.length / totalResidents) * 100).toFixed(1) : '0.0'}%
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot className="bg-slate-100 border-t-2 border-slate-400 font-bold text-slate-900">
                  <tr>
                    <td className="p-2 border-r border-slate-300 uppercase">Consolidated Total</td>
                    <td className="p-2 border-r border-slate-300 text-right font-mono font-black text-sm">{totalResidents}</td>
                    <td className="p-2 border-r border-slate-300 text-right font-mono">{seniorCount}</td>
                    <td className="p-2 border-r border-slate-300 text-right font-mono">{pwdCount}</td>
                    <td className="p-2 border-r border-slate-300 text-right font-mono">{indigentCount}</td>
                    <td className="p-2 border-r border-slate-300 text-right font-mono">{jobseekerCount}</td>
                    <td className="p-2 text-right font-mono font-black">{totalResidents > 0 ? '100.0%' : '0.0%'}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <p className="text-[10px] text-slate-500 italic">
              Certified authentic demographic return formulated pursuant to Section 394(d)(6) of RA 7160 and DILG Memorandum Circular No. 2008-144.
            </p>
          </div>
        ),
      });
    } else if (activeReport === 'frontline') {
      const frontlineCategories = [
        { type: 'Barangay Clearance', fee: 100, key: 'barangay_clearance' },
        { type: 'Certificate of Residency', fee: 50, key: 'certificate_of_residency' },
        { type: 'Certificate of Indigency', fee: 0, key: 'certificate_of_indigency' },
        { type: 'First-Time Jobseeker Certification (RA 11261)', fee: 0, key: 'first_time_jobseeker' },
        { type: 'Barangay Business Clearance', fee: 500, key: 'business_clearance' },
        { type: 'Official Barangay Endorsement', fee: 50, key: 'barangay_endorsement' },
        { type: 'Certificate of Good Moral Character', fee: 50, key: 'good_moral' },
      ];
      const knownKeys = new Set(frontlineCategories.map((c) => c.key));
      const otherRequests = serviceRequests.filter((r) => !knownKeys.has(r.certificateType));

      openPrintPreview({
        title: 'Official Report on Frontline Services & Local Revenue Collections',
        subtitle: 'Statutory Barangay Clearances, Business Permits, Official Receipts, and RA 11261 Fee Waivers',
        reportCode: `BLGF-LGU-REV-${fy}`,
        period: `Fiscal Year ${fy} To Date`,
        orientation: 'portrait',
        preparedBy: {
          name: signatories.barangayTreasurer.name,
          designation: 'Barangay Treasurer / Collecting Officer',
        },
        certifiedBy: signatories.barangaySecretary,
        approvedBy: signatories.punongBarangay,
        content: (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-lg">
                <span className="text-[10px] text-emerald-800 uppercase font-bold block">Total Collections</span>
                <span className="text-base font-black text-emerald-950 font-mono">
                  ₱{collectionsTotal.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="p-3 bg-blue-50 border border-blue-300 rounded-lg">
                <span className="text-[10px] text-blue-800 uppercase font-bold block">Documents Issued</span>
                <span className="text-base font-black text-blue-950 font-mono">{issuedClearances}</span>
              </div>
              <div className="p-3 bg-teal-50 border border-teal-300 rounded-lg">
                <span className="text-[10px] text-teal-800 uppercase font-bold block">Exemptions (RA 11261)</span>
                <span className="text-base font-black text-teal-950 font-mono">{freeExemptions}</span>
              </div>
            </div>

            <div className="border border-slate-300 rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="p-2 border-r border-slate-200">Frontline Clearance / Service</th>
                    <th className="p-2 border-r border-slate-200 text-right">Standard Fee</th>
                    <th className="p-2 border-r border-slate-200 text-right">Issued Count</th>
                    <th className="p-2 border-r border-slate-200 text-right">Fee Waivers</th>
                    <th className="p-2 text-right">Gross Collections (₱)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {frontlineCategories.map((srv) => {
                    const reqs = serviceRequests.filter((r) => r.certificateType === srv.key);
                    const issued = reqs.filter((r) => r.status === 'issued').length;
                    const exempt = reqs.filter((r) => r.isExempted).length;
                    const gross = reqs.filter((r) => r.receiptNumber).reduce((sum, r) => sum + r.feeAmount, 0);

                    return (
                      <tr key={srv.key} className="hover:bg-slate-50">
                        <td className="p-2 border-r border-slate-200 font-bold text-slate-900">{srv.type}</td>
                        <td className="p-2 border-r border-slate-200 text-right font-mono">
                          {srv.fee === 0 ? 'FREE / Exempt' : formatPesoAmount(srv.fee)}
                        </td>
                        <td className="p-2 border-r border-slate-200 text-right font-mono font-bold text-slate-800">{issued}</td>
                        <td className="p-2 border-r border-slate-200 text-right font-mono text-teal-800">{exempt}</td>
                        <td className="p-2 text-right font-mono font-bold text-emerald-900">
                          {formatPesoAmount(gross)}
                        </td>
                      </tr>
                    );
                  })}
                  {otherRequests.length > 0 && (
                    <tr className="hover:bg-slate-50">
                      <td className="p-2 border-r border-slate-200 font-bold text-slate-900">Other Barangay Certifications</td>
                      <td className="p-2 border-r border-slate-200 text-right font-mono">Varies</td>
                      <td className="p-2 border-r border-slate-200 text-right font-mono font-bold text-slate-800">
                        {otherRequests.filter((r) => r.status === 'issued').length}
                      </td>
                      <td className="p-2 border-r border-slate-200 text-right font-mono text-teal-800">
                        {otherRequests.filter((r) => r.isExempted).length}
                      </td>
                      <td className="p-2 text-right font-mono font-bold text-emerald-900">
                        {formatPesoAmount(otherRequests.filter((r) => r.receiptNumber).reduce((sum, r) => sum + r.feeAmount, 0))}
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot className="bg-slate-100 border-t-2 border-slate-400 font-bold text-slate-900">
                  <tr>
                    <td className="p-2 border-r border-slate-300 uppercase">Total Revenue Summary</td>
                    <td className="p-2 border-r border-slate-300 text-right">—</td>
                    <td className="p-2 border-r border-slate-300 text-right font-mono font-bold">{issuedClearances}</td>
                    <td className="p-2 border-r border-slate-300 text-right font-mono font-bold">{freeExemptions}</td>
                    <td className="p-2 text-right font-mono font-black text-emerald-950 text-sm">
                      {formatPesoAmount(collectionsTotal)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <p className="text-[10px] text-slate-500 italic">
              Official receipts issued in compliance with COA Accounting Rules and Local Government Code Section 152.
            </p>
          </div>
        ),
      });
    } else {
      // Justice / Katarungang Pambarangay Report
      const settledCount = luponCases.filter((c) => c.stage === 'settled').length;
      const courtCount = luponCases.filter((c) => c.certificateToFileActionIssued).length;
      const mediationCount = luponCases.filter((c) => c.stage === 'mediation').length;
      const pangkatCount = luponCases.filter((c) => c.stage === 'pangkat_conciliation').length;

      openPrintPreview({
        title: 'Katarungang Pambarangay (KP) Compliance & Case Disposition Report',
        subtitle: 'Lupon Tagapamayapa Mediation Dockets, Amicable Settlements, and Certificates to File Action',
        reportCode: `DILG-KP-LUPON-${fy}`,
        period: `CY ${fy} To Date`,
        orientation: 'portrait',
        preparedBy: {
          name: signatories.barangaySecretary.name,
          designation: 'Lupon Secretary / Records Officer',
        },
        certifiedBy: signatories.peaceAndOrderChair,
        approvedBy: {
          name: signatories.punongBarangay.name,
          designation: 'Punong Barangay / Lupon Chairman',
        },
        content: (
          <div className="space-y-4">
            <div className="grid grid-cols-4 gap-2 text-center text-xs">
              <div className="p-3 bg-purple-50 border border-purple-300 rounded-lg">
                <span className="text-[10px] text-purple-800 uppercase font-bold block">Total Dockets</span>
                <span className="text-base font-black text-purple-950 font-mono">{luponCases.length}</span>
              </div>
              <div className="p-3 bg-teal-50 border border-teal-300 rounded-lg">
                <span className="text-[10px] text-teal-800 uppercase font-bold block">Amicable Settlements</span>
                <span className="text-base font-black text-teal-950 font-mono">{settledCount}</span>
              </div>
              <div className="p-3 bg-blue-50 border border-blue-300 rounded-lg">
                <span className="text-[10px] text-blue-800 uppercase font-bold block">Ongoing Conciliation</span>
                <span className="text-base font-black text-blue-950 font-mono">{mediationCount + pangkatCount}</span>
              </div>
              <div className="p-3 bg-rose-50 border border-rose-300 rounded-lg">
                <span className="text-[10px] text-rose-800 uppercase font-bold block">Certified to Court</span>
                <span className="text-base font-black text-rose-950 font-mono">{courtCount}</span>
              </div>
            </div>

            <div className="border border-slate-300 rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="p-2 border-r border-slate-200">Docket No</th>
                    <th className="p-2 border-r border-slate-200">Complainant vs. Respondent</th>
                    <th className="p-2 border-r border-slate-200">Dispute Subject</th>
                    <th className="p-2 border-r border-slate-200">Stage</th>
                    <th className="p-2 text-right">Court Certified</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {luponCases.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-slate-500 italic">
                        No Katarungang Pambarangay case dockets currently recorded for this reporting period.
                      </td>
                    </tr>
                  ) : (
                    luponCases.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="p-2 border-r border-slate-200 font-mono font-bold text-slate-800">{c.docketNumber}</td>
                        <td className="p-2 border-r border-slate-200">
                          <span className="font-bold text-slate-900">{c.complainantName}</span>
                          <span className="text-slate-400"> vs </span>
                          <span className="font-bold text-slate-900">{c.respondentName}</span>
                        </td>
                        <td className="p-2 border-r border-slate-200 text-slate-700">{c.disputeSubject}</td>
                        <td className="p-2 border-r border-slate-200 font-semibold uppercase text-[10px]">
                          {c.stage.replace(/_/g, ' ')}
                        </td>
                        <td className="p-2 text-right font-bold text-xs">
                          {c.certificateToFileActionIssued ? (
                            <span className="text-rose-700 font-bold">YES (CFA Issued)</span>
                          ) : (
                            <span className="text-slate-400">NO</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <p className="text-[10px] text-slate-500 italic">
              Certified authentic Katarungang Pambarangay compliance record pursuant to Chapter 7 of RA 7160 and Supreme Court Admin Circular No. 14-93.
            </p>
          </div>
        ),
      });
    }
  };

  // Export to CSV (UTF-8 BOM Blob with quote escaping & spreadsheet formula neutralization)
  const escapeCsvCell = (value: unknown): string => {
    const raw = String(value ?? '');
    const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${neutralized.replace(/"/g, '""')}"`;
  };

  const handleExportCsv = () => {
    const rows: string[] = [];
    if (activeReport === 'demographics') {
      rows.push('Record No,Full Name,Purok,Gender,Civil Status,Senior,PWD,4Ps,Jobseeker');
      residents.forEach((r) => {
        rows.push(
          [
            r.recordNumber,
            `${r.lastName}, ${r.firstName}`,
            r.purok,
            r.gender,
            r.civilStatus,
            r.isSeniorCitizen,
            r.isPWD,
            r.is4PsBeneficiary,
            r.isFirstTimeJobseeker,
          ]
            .map(escapeCsvCell)
            .join(',')
        );
      });
    } else if (activeReport === 'frontline') {
      rows.push('Ref Number,Applicant,Type,Fee,Exempted,Status');
      serviceRequests.forEach((s) => {
        rows.push(
          [
            s.referenceNumber,
            s.applicantName,
            s.certificateType,
            s.feeAmount,
            s.isExempted,
            s.status,
          ]
            .map(escapeCsvCell)
            .join(',')
        );
      });
    } else {
      rows.push('Docket No,Complainant,Respondent,Dispute Subject,Stage,Court Certified');
      luponCases.forEach((c) => {
        rows.push(
          [
            c.docketNumber,
            c.complainantName,
            c.respondentName,
            c.disputeSubject,
            c.stage,
            c.certificateToFileActionIssued ? 'YES' : 'NO',
          ]
            .map(escapeCsvCell)
            .join(',')
        );
      });
    }

    const blob = new Blob(['\uFEFF' + rows.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    const barangaySlug = sanitizePrintFilename(currentTenant.name || 'barangay').toLowerCase();
    link.setAttribute('download', `${barangaySlug}_${activeReport}_report.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 lg:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <span className="text-xs font-semibold text-blue-700">Official Statistical Returns</span>
          <h2 className="text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5">
            Reports &amp; Executive Analytics Center
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExportCsv}
            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors no-print cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          {canPrintRecords && (
            <button
              onClick={handlePrintReport}
              className="px-3.5 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors no-print cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print Report
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center border-b border-slate-200 bg-white px-4 rounded-t-2xl gap-x-4 gap-y-1 text-xs font-medium">
        <button
          onClick={() => setActiveReport('demographics')}
          className={`py-3 px-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
            activeReport === 'demographics'
              ? 'border-blue-700 text-[#233B63] font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Demographics &amp; Population (RBI)
        </button>
        <button
          onClick={() => setActiveReport('frontline')}
          className={`py-3 px-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
            activeReport === 'frontline'
              ? 'border-blue-700 text-[#233B63] font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Frontline Collections &amp; RA 11261
        </button>
        <button
          onClick={() => setActiveReport('justice')}
          className={`py-3 px-2 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
            activeReport === 'justice'
              ? 'border-blue-700 text-[#233B63] font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Katarungang Pambarangay Compliance
        </button>
      </div>

      {/* Report Content */}
      <div className="bg-white rounded-b-2xl border border-slate-200/80 p-6 space-y-6">
        {activeReport === 'demographics' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 bg-blue-50/50 border border-blue-100 rounded-xl">
                <span className="text-slate-500 text-xs">Total Inhabitants</span>
                <div className="text-2xl font-extrabold text-[#233B63] mt-1 tabular-nums">{totalResidents}</div>
              </div>
              <div className="p-3.5 bg-purple-50/50 border border-purple-100 rounded-xl">
                <span className="text-slate-500 text-xs">Senior Citizens (60+)</span>
                <div className="text-2xl font-extrabold text-purple-950 mt-1 tabular-nums">{seniorCount}</div>
              </div>
              <div className="p-3.5 bg-amber-50/50 border border-amber-100 rounded-xl">
                <span className="text-slate-500 text-xs">Indigent / 4Ps Families</span>
                <div className="text-2xl font-extrabold text-amber-950 mt-1 tabular-nums">{indigentCount}</div>
              </div>
              <div className="p-3.5 bg-teal-50/50 border border-teal-100 rounded-xl">
                <span className="text-slate-500 text-xs">PWD Inhabitants</span>
                <div className="text-2xl font-extrabold text-teal-950 mt-1 tabular-nums">{pwdCount}</div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl p-4">
              <h4 className="font-bold text-slate-800 text-xs mb-3">Purok Population Breakdown</h4>
              <div className="space-y-2 text-xs">
                {configuredPuroks.map((p) => {
                  const count = residents.filter((r) => r.purok === p).length;
                  const pct = totalResidents ? Math.round((count / totalResidents) * 100) : 0;
                  return (
                    <div key={p}>
                      <div className="flex justify-between text-slate-700 font-medium mb-1">
                        <span>{p}</span>
                        <span>{count} residents ({pct}%)</span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                        <div className="bg-[#233B63] h-2 rounded-full" style={{ width: `${pct}%` }}></div>
                      </div>
                    </div>
                  );
                })}
                {unassignedPurokResidents.length > 0 && (
                  <div>
                    <div className="flex justify-between text-amber-800 font-medium mb-1">
                      <span>Other / Unassigned Purok</span>
                      <span>
                        {unassignedPurokResidents.length} residents (
                        {totalResidents ? Math.round((unassignedPurokResidents.length / totalResidents) * 100) : 0}%)
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-amber-600 h-2 rounded-full"
                        style={{
                          width: `${totalResidents ? Math.round((unassignedPurokResidents.length / totalResidents) * 100) : 0}%`,
                        }}
                      ></div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeReport === 'frontline' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 bg-emerald-50 border border-emerald-100 rounded-xl">
                <span className="text-slate-500 text-xs">Total Local Revenue Collected</span>
                <div className="text-xl font-extrabold text-emerald-900 mt-1 font-mono">
                  ₱{collectionsTotal.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div className="p-3.5 bg-blue-50 border border-blue-100 rounded-xl">
                <span className="text-slate-500 text-xs">Official Documents Issued</span>
                <div className="text-xl font-extrabold text-[#233B63] mt-1 tabular-nums">{issuedClearances} Certificates</div>
              </div>
              <div className="p-3.5 bg-teal-50 border border-teal-100 rounded-xl">
                <span className="text-slate-500 text-xs">RA 11261 &amp; Indigency Exemptions</span>
                <div className="text-xl font-extrabold text-teal-900 mt-1 tabular-nums">{freeExemptions} Free Clearances</div>
              </div>
            </div>
          </div>
        )}

        {activeReport === 'justice' && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 bg-purple-50 border border-purple-100 rounded-xl">
                <span className="text-slate-500 text-xs">Total Lupon Dockets</span>
                <div className="text-xl font-extrabold text-purple-950 mt-1">{luponCases.length} Cases</div>
              </div>
              <div className="p-3.5 bg-teal-50 border border-teal-100 rounded-xl">
                <span className="text-slate-500 text-xs">Amicable Settlements Reached</span>
                <div className="text-xl font-extrabold text-teal-900 mt-1">
                  {luponCases.filter((c) => c.stage === 'settled').length} Settled
                </div>
              </div>
              <div className="p-3.5 bg-rose-50 border border-rose-100 rounded-xl">
                <span className="text-slate-500 text-xs">Certificates to File Action Issued</span>
                <div className="text-xl font-extrabold text-rose-900 mt-1">
                  {luponCases.filter((c) => c.certificateToFileActionIssued).length} Certified to Court
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
