import React from 'react';
import { formatPesoAmount, formatPrintDate } from '../printHelpers.ts';
import {
  CERTIFICATE_LABELS,
  OFFICIAL_REPORT_CATALOG,
  computeAgeYears,
  filterByPeriod,
  type BPMSReportDataset,
  type BuiltOfficialReport,
  type OfficialReportId,
} from './reportTypesAndData.ts';

const findMeta = (id: OfficialReportId) =>
  OFFICIAL_REPORT_CATALOG.find((m) => m.id === id)!;

const pct = (part: number, whole: number): string =>
  whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : '0.0%';

export function buildBarangayGovernanceReport(
  id:
    | 'dilg_rbi'
    | 'dilg_cbms'
    | 'dilg_frontline'
    | 'bplo_business'
    | 'dilg_kp'
    | 'dilg_bpoc'
    | 'dilg_legislation'
    | 'coa_ayuda'
    | 'doh_bhs'
    | 'ndrrmc_bdrrm'
    | 'coa_audit',
  data: BPMSReportDataset
): BuiltOfficialReport {
  const meta = findMeta(id);
  const { signatories, fiscalYear, period, currentTenant } = data;
  const reportCode = `${meta.codePrefix}-${fiscalYear}`;

  // =========================================================================
  // 8. DILG RBI — Registry of Barangay Inhabitants & Socio-Demographic Return
  // =========================================================================
  if (id === 'dilg_rbi') {
    const residents = data.residents;
    const total = residents.length;
    const maleCount = residents.filter((r) => r.gender === 'Male').length;
    const femaleCount = residents.filter((r) => r.gender === 'Female').length;
    const otherGender = total - maleCount - femaleCount;
    const seniors = residents.filter((r) => r.isSeniorCitizen).length;
    const pwds = residents.filter((r) => r.isPWD).length;
    const indigents = residents.filter((r) => r.is4PsBeneficiary).length;
    const soloParents = residents.filter((r) => r.isSoloParent).length;
    const jobseekers = residents.filter((r) => r.isFirstTimeJobseeker).length;
    const voters = residents.filter((r) => r.isRegisteredVoter).length;

    // Age brackets computed dynamically from birthDate
    let infantsChildren = 0; // 0-14
    let youth = 0; // 15-30 (SK bracket)
    let workingAdult = 0; // 31-59
    let elderly = 0; // 60+
    let unknownAge = 0;
    residents.forEach((r) => {
      const age = computeAgeYears(r.birthDate);
      if (age === null) unknownAge++;
      else if (age <= 14) infantsChildren++;
      else if (age <= 30) youth++;
      else if (age <= 59) workingAdult++;
      else elderly++;
    });

    const configuredPuroks = currentTenant.puroks || [];
    const unassigned = residents.filter((r) => !configuredPuroks.includes(r.purok));

    const content = (
      <div className="space-y-4">
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center text-xs">
          <div className="p-2.5 bg-blue-50 border border-blue-300 rounded-lg">
            <span className="text-[10px] text-blue-800 uppercase font-bold block">Total Inhabitants</span>
            <span className="text-base font-black text-[#233B63] font-mono">{total}</span>
          </div>
          <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
            <span className="text-[10px] text-slate-600 uppercase font-bold block">Households</span>
            <span className="text-base font-black text-slate-900 font-mono">{data.households.length}</span>
          </div>
          <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
            <span className="text-[10px] text-slate-600 uppercase font-bold block">Male / Female</span>
            <span className="text-sm font-black text-slate-900 font-mono">{maleCount} / {femaleCount}</span>
            {otherGender > 0 && <span className="text-[10px] text-slate-500 block">Other: {otherGender}</span>}
          </div>
          <div className="p-2.5 bg-purple-50 border border-purple-300 rounded-lg">
            <span className="text-[10px] text-purple-800 uppercase font-bold block">Seniors / PWDs</span>
            <span className="text-sm font-black text-purple-950 font-mono">{seniors} / {pwds}</span>
          </div>
          <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-lg">
            <span className="text-[10px] text-amber-800 uppercase font-bold block">4Ps / Solo Parents</span>
            <span className="text-sm font-black text-amber-950 font-mono">{indigents} / {soloParents}</span>
          </div>
          <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg">
            <span className="text-[10px] text-emerald-800 uppercase font-bold block">Registered Voters</span>
            <span className="text-base font-black text-emerald-950 font-mono">{voters}</span>
          </div>
        </div>

        {/* Age-Group Distribution */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Part I — Population Age-Group &amp; Sectoral Distribution
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">Age Bracket / Demographic Group</th>
                <th className="p-2 border-r border-slate-200 text-right">Count</th>
                <th className="p-2 text-right">% Share of Population</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="p-2 border-r border-slate-200 font-semibold">Children &amp; Minors (Ages 0–14)</td>
                <td className="p-2 border-r border-slate-200 text-right font-mono font-bold">{infantsChildren}</td>
                <td className="p-2 text-right font-mono">{pct(infantsChildren, total)}</td>
              </tr>
              <tr>
                <td className="p-2 border-r border-slate-200 font-semibold">Katipunan ng Kabataan / Youth (Ages 15–30)</td>
                <td className="p-2 border-r border-slate-200 text-right font-mono font-bold">{youth}</td>
                <td className="p-2 text-right font-mono">{pct(youth, total)}</td>
              </tr>
              <tr>
                <td className="p-2 border-r border-slate-200 font-semibold">Working-Age Adults (Ages 31–59)</td>
                <td className="p-2 border-r border-slate-200 text-right font-mono font-bold">{workingAdult}</td>
                <td className="p-2 text-right font-mono">{pct(workingAdult, total)}</td>
              </tr>
              <tr>
                <td className="p-2 border-r border-slate-200 font-semibold">Senior Citizens (Ages 60 &amp; Above)</td>
                <td className="p-2 border-r border-slate-200 text-right font-mono font-bold">{elderly}</td>
                <td className="p-2 text-right font-mono">{pct(elderly, total)}</td>
              </tr>
              {unknownAge > 0 && (
                <tr>
                  <td className="p-2 border-r border-slate-200 text-slate-500 italic">Unspecified Birth Date</td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono">{unknownAge}</td>
                  <td className="p-2 text-right font-mono">{pct(unknownAge, total)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Purok Breakdown */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Part II — Territorial Purok / Zone Breakdown
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">Territorial Purok / Zone</th>
                <th className="p-2 border-r border-slate-200 text-right">Inhabitants</th>
                <th className="p-2 border-r border-slate-200 text-right">Male / Female</th>
                <th className="p-2 border-r border-slate-200 text-right">Seniors</th>
                <th className="p-2 border-r border-slate-200 text-right">PWDs</th>
                <th className="p-2 border-r border-slate-200 text-right">4Ps / Indigent</th>
                <th className="p-2 border-r border-slate-200 text-right">Jobseekers</th>
                <th className="p-2 text-right">% Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {configuredPuroks.map((p) => {
                const list = residents.filter((r) => r.purok === p);
                return (
                  <tr key={p} className="hover:bg-slate-50">
                    <td className="p-2 border-r border-slate-200 font-bold text-slate-900">{p}</td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono font-bold text-[#233B63]">{list.length}</td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono">
                      {list.filter((r) => r.gender === 'Male').length} / {list.filter((r) => r.gender === 'Female').length}
                    </td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono">{list.filter((r) => r.isSeniorCitizen).length}</td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono">{list.filter((r) => r.isPWD).length}</td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono">{list.filter((r) => r.is4PsBeneficiary).length}</td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono">{list.filter((r) => r.isFirstTimeJobseeker).length}</td>
                    <td className="p-2 text-right font-mono font-bold text-blue-900">{pct(list.length, total)}</td>
                  </tr>
                );
              })}
              {unassigned.length > 0 && (
                <tr className="bg-amber-50/40">
                  <td className="p-2 border-r border-slate-200 font-bold text-slate-900">Other / Unassigned Purok</td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono font-bold">{unassigned.length}</td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono">
                    {unassigned.filter((r) => r.gender === 'Male').length} / {unassigned.filter((r) => r.gender === 'Female').length}
                  </td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono">{unassigned.filter((r) => r.isSeniorCitizen).length}</td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono">{unassigned.filter((r) => r.isPWD).length}</td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono">{unassigned.filter((r) => r.is4PsBeneficiary).length}</td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono">{unassigned.filter((r) => r.isFirstTimeJobseeker).length}</td>
                  <td className="p-2 text-right font-mono font-bold">{pct(unassigned.length, total)}</td>
                </tr>
              )}
            </tbody>
            <tfoot className="bg-slate-100 border-t-2 border-slate-400 font-bold">
              <tr>
                <td className="p-2 border-r border-slate-300 uppercase">Consolidated Barangay Total</td>
                <td className="p-2 border-r border-slate-300 text-right font-mono font-black">{total}</td>
                <td className="p-2 border-r border-slate-300 text-right font-mono">{maleCount} / {femaleCount}</td>
                <td className="p-2 border-r border-slate-300 text-right font-mono">{seniors}</td>
                <td className="p-2 border-r border-slate-300 text-right font-mono">{pwds}</td>
                <td className="p-2 border-r border-slate-300 text-right font-mono">{indigents}</td>
                <td className="p-2 border-r border-slate-300 text-right font-mono">{jobseekers}</td>
                <td className="p-2 text-right font-mono font-black">{total > 0 ? '100.0%' : '0.0%'}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <p className="text-[10px] text-slate-500 italic">
          Certified authentic Registry of Barangay Inhabitants (RBI) statistical return formulated pursuant to {meta.legalBasis}
        </p>
      </div>
    );

    return {
      printConfig: {
        title: meta.title,
        subtitle: meta.subtitle,
        reportCode,
        period: `As of ${formatPrintDate(new Date())} (${period.label})`,
        orientation: meta.defaultOrientation,
        preparedBy: {
          name: signatories.barangaySecretary.name,
          designation: 'Barangay Secretary / RBI Records Custodian',
        },
        certifiedBy: signatories.barangayTreasurer,
        approvedBy: signatories.punongBarangay,
        content,
      },
      previewContent: content,
      csvHeaders: ['Record No', 'Full Name', 'Birth Date', 'Gender', 'Civil Status', 'Purok', 'Residency Status', 'Registered Voter', 'Senior', 'PWD', '4Ps', 'Solo Parent', 'First-Time Jobseeker'],
      csvRows: residents.map((r) => [
        r.recordNumber,
        `${r.lastName}, ${r.firstName}${r.middleName ? ` ${r.middleName}` : ''}`,
        r.birthDate,
        r.gender,
        r.civilStatus,
        r.purok,
        r.residencyStatus,
        r.isRegisteredVoter ? 'YES' : 'NO',
        r.isSeniorCitizen ? 'YES' : 'NO',
        r.isPWD ? 'YES' : 'NO',
        r.is4PsBeneficiary ? 'YES' : 'NO',
        r.isSoloParent ? 'YES' : 'NO',
        r.isFirstTimeJobseeker ? 'YES' : 'NO',
      ]),
      csvSlug: 'dilg_rbi_population_demographics',
    };
  }

  // =========================================================================
  // 9. DILG / CBMS — Household Census, Tenure & Basic Utilities Profile
  // =========================================================================
  if (id === 'dilg_cbms') {
    const households = data.households;
    const totalHh = households.length;
    const totalMembers = households.reduce((s, h) => s + Number(h.memberCount || 0), 0);
    const avgSize = totalHh > 0 ? (totalMembers / totalHh).toFixed(1) : '0.0';

    const countBy = (getter: (h: (typeof households)[number]) => string) => {
      const map = new Map<string, number>();
      households.forEach((h) => {
        const key = getter(h) || 'Unspecified';
        map.set(key, (map.get(key) || 0) + 1);
      });
      return Array.from(map.entries());
    };

    const housingBreakdown = countBy((h) => h.housingType);
    const waterBreakdown = countBy((h) => h.waterSource);
    const toiletBreakdown = countBy((h) => h.toiletFacility);
    const vulnBreakdown = countBy((h) => h.vulnerabilityTag || 'None');

    const content = (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
          <div className="p-2.5 bg-blue-50 border border-blue-300 rounded-lg">
            <span className="text-[10px] text-blue-800 uppercase font-bold block">Total Households</span>
            <span className="text-base font-black text-[#233B63] font-mono">{totalHh}</span>
          </div>
          <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
            <span className="text-[10px] text-slate-600 uppercase font-bold block">Covered Household Members</span>
            <span className="text-base font-black text-slate-900 font-mono">{totalMembers}</span>
          </div>
          <div className="p-2.5 bg-teal-50 border border-teal-300 rounded-lg">
            <span className="text-[10px] text-teal-800 uppercase font-bold block">Avg. Household Size</span>
            <span className="text-base font-black text-teal-950 font-mono">{avgSize} persons</span>
          </div>
          <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-lg">
            <span className="text-[10px] text-amber-800 uppercase font-bold block">Vulnerable Households</span>
            <span className="text-base font-black text-amber-950 font-mono">
              {households.filter((h) => h.vulnerabilityTag && h.vulnerabilityTag !== 'None').length}
            </span>
          </div>
        </div>

        {/* 2x2 Utility & Tenure Matrix */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { title: 'Housing Tenure Distribution', rows: housingBreakdown },
            { title: 'Primary Water Source Access', rows: waterBreakdown },
            { title: 'Sanitary Toilet Facility Access', rows: toiletBreakdown },
            { title: 'Household Vulnerability Classification', rows: vulnBreakdown },
          ].map((block) => (
            <div key={block.title} className="border border-slate-300 rounded-lg overflow-hidden">
              <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase text-slate-800">
                {block.title}
              </div>
              <table className="w-full text-left text-xs border-collapse">
                <tbody className="divide-y divide-slate-200">
                  {block.rows.length === 0 ? (
                    <tr>
                      <td className="p-3 text-slate-500 italic">No records</td>
                    </tr>
                  ) : (
                    block.rows.map(([label, count]) => (
                      <tr key={label}>
                        <td className="p-1.5 px-2.5 font-semibold text-slate-800">{label}</td>
                        <td className="p-1.5 px-2.5 text-right font-mono font-bold text-[#233B63]">{count}</td>
                        <td className="p-1.5 px-2.5 text-right font-mono text-slate-600">{pct(count, totalHh)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ))}
        </div>

        {/* Household Masterlist */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Household Census Registry ({totalHh} Households)
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">HH No.</th>
                <th className="p-2 border-r border-slate-200">Head of Household</th>
                <th className="p-2 border-r border-slate-200">Purok / Address</th>
                <th className="p-2 border-r border-slate-200 text-right">Members</th>
                <th className="p-2 border-r border-slate-200">Tenure</th>
                <th className="p-2 border-r border-slate-200">Water / Toilet / Power</th>
                <th className="p-2 text-right">Vulnerability</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {households.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-5 text-center text-slate-500 italic">
                    No household census records currently encoded in the database.
                  </td>
                </tr>
              ) : (
                households.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50">
                    <td className="p-2 border-r border-slate-200 font-mono font-bold">{h.householdNumber}</td>
                    <td className="p-2 border-r border-slate-200 font-semibold text-slate-900">{h.headName}</td>
                    <td className="p-2 border-r border-slate-200 text-slate-700">
                      <span className="font-semibold">{h.purok}</span> · {h.address}
                    </td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono font-bold">{h.memberCount}</td>
                    <td className="p-2 border-r border-slate-200 text-slate-700">{h.housingType}</td>
                    <td className="p-2 border-r border-slate-200 text-[11px] text-slate-600">
                      {h.waterSource} · {h.toiletFacility} · {h.electricitySource}
                    </td>
                    <td className="p-2 text-right text-[10px] font-bold uppercase text-slate-700">
                      {h.vulnerabilityTag || 'None'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <p className="text-[10px] text-slate-500 italic">
          Compiled in accordance with {meta.legalBasis}
        </p>
      </div>
    );

    return {
      printConfig: {
        title: meta.title,
        subtitle: meta.subtitle,
        reportCode,
        period: `As of ${formatPrintDate(new Date())}`,
        orientation: meta.defaultOrientation,
        preparedBy: signatories.barangaySecretary,
        certifiedBy: signatories.barangayTreasurer,
        approvedBy: signatories.punongBarangay,
        content,
      },
      previewContent: content,
      csvHeaders: ['Household No', 'Head of Household', 'Purok', 'Address', 'Members', 'Housing Tenure', 'Water Source', 'Toilet Facility', 'Electricity Source', 'Vulnerability Tag', 'Last Survey Date'],
      csvRows: households.map((h) => [
        h.householdNumber,
        h.headName,
        h.purok,
        h.address,
        h.memberCount,
        h.housingType,
        h.waterSource,
        h.toiletFacility,
        h.electricitySource,
        h.vulnerabilityTag || 'None',
        h.lastSurveyDate,
      ]),
      csvSlug: 'dilg_cbms_household_census_profile',
    };
  }

  // =========================================================================
  // 10. DILG / ARTA Frontline Clearances & RA 11261 Fee Waiver Compliance
  // =========================================================================
  if (id === 'dilg_frontline') {
    const reqs = filterByPeriod(data.serviceRequests, period, (r) => r.dateIssued || r.dateRequested);
    const issued = reqs.filter((r) => r.status === 'issued');
    const exempted = reqs.filter((r) => r.isExempted);
    const collections = reqs.filter((r) => Boolean(r.receiptNumber)).reduce((s, r) => s + Number(r.feeAmount || 0), 0);

    const categories = Object.entries(CERTIFICATE_LABELS);
    const knownKeys = new Set(categories.map(([k]) => k));
    const otherReqs = reqs.filter((r) => !knownKeys.has(r.certificateType));

    const content = (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
          <div className="p-2.5 bg-blue-50 border border-blue-300 rounded-lg">
            <span className="text-[10px] text-blue-800 uppercase font-bold block">Total Requests</span>
            <span className="text-base font-black text-[#233B63] font-mono">{reqs.length}</span>
          </div>
          <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
            <span className="text-[10px] text-slate-600 uppercase font-bold block">Issued Certificates</span>
            <span className="text-base font-black text-slate-900 font-mono">{issued.length}</span>
          </div>
          <div className="p-2.5 bg-teal-50 border border-teal-300 rounded-lg">
            <span className="text-[10px] text-teal-800 uppercase font-bold block">RA 11261 / Fee Waivers</span>
            <span className="text-base font-black text-teal-950 font-mono">{exempted.length}</span>
          </div>
          <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg">
            <span className="text-[10px] text-emerald-800 uppercase font-bold block">Gross Fee Collections</span>
            <span className="text-sm font-black text-emerald-950 font-mono">{formatPesoAmount(collections)}</span>
          </div>
        </div>

        {/* Summary Table */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Part I — Frontline Service Volume &amp; Fee Collection Summary
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">Frontline Clearance / Certificate</th>
                <th className="p-2 border-r border-slate-200 text-right">Standard Fee</th>
                <th className="p-2 border-r border-slate-200 text-right">Total Filed</th>
                <th className="p-2 border-r border-slate-200 text-right">Issued</th>
                <th className="p-2 border-r border-slate-200 text-right">Fee Waivers</th>
                <th className="p-2 text-right">Gross Collections (₱)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {categories.map(([key, info]) => {
                const list = reqs.filter((r) => r.certificateType === key);
                const gross = list.filter((r) => Boolean(r.receiptNumber)).reduce((s, r) => s + Number(r.feeAmount || 0), 0);
                return (
                  <tr key={key} className="hover:bg-slate-50">
                    <td className="p-2 border-r border-slate-200 font-semibold text-slate-900">{info.label}</td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono">
                      {info.standardFee === 0 ? 'FREE / Exempt' : formatPesoAmount(info.standardFee)}
                    </td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono">{list.length}</td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono font-bold">
                      {list.filter((r) => r.status === 'issued').length}
                    </td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono text-teal-800">
                      {list.filter((r) => r.isExempted).length}
                    </td>
                    <td className="p-2 text-right font-mono font-bold text-emerald-900">{formatPesoAmount(gross)}</td>
                  </tr>
                );
              })}
              {otherReqs.length > 0 && (
                <tr>
                  <td className="p-2 border-r border-slate-200 font-semibold">Other Certifications</td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono">Varies</td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono">{otherReqs.length}</td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono font-bold">
                    {otherReqs.filter((r) => r.status === 'issued').length}
                  </td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono text-teal-800">
                    {otherReqs.filter((r) => r.isExempted).length}
                  </td>
                  <td className="p-2 text-right font-mono font-bold text-emerald-900">
                    {formatPesoAmount(
                      otherReqs.filter((r) => Boolean(r.receiptNumber)).reduce((s, r) => s + Number(r.feeAmount || 0), 0)
                    )}
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot className="bg-slate-100 border-t-2 border-slate-400 font-bold">
              <tr>
                <td colSpan={2} className="p-2 border-r border-slate-300 uppercase">Total Frontline Summary</td>
                <td className="p-2 border-r border-slate-300 text-right font-mono">{reqs.length}</td>
                <td className="p-2 border-r border-slate-300 text-right font-mono">{issued.length}</td>
                <td className="p-2 border-r border-slate-300 text-right font-mono">{exempted.length}</td>
                <td className="p-2 text-right font-mono font-black text-emerald-950">{formatPesoAmount(collections)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Part II: RA 11261 & Indigency Beneficiaries Register */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Part II — Statutory Fee Waiver &amp; RA 11261 Beneficiaries Register ({exempted.length} Beneficiaries)
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">Ref No.</th>
                <th className="p-2 border-r border-slate-200">Beneficiary / Applicant</th>
                <th className="p-2 border-r border-slate-200">Certificate Type</th>
                <th className="p-2 border-r border-slate-200">Legal Basis for Exemption</th>
                <th className="p-2 text-right">Date Requested / Issued</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {exempted.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-4 text-center text-slate-500 italic">
                    No fee-exempted clearances or RA 11261 issuances recorded for this reporting period.
                  </td>
                </tr>
              ) : (
                exempted.map((r) => (
                  <tr key={r.id}>
                    <td className="p-2 border-r border-slate-200 font-mono font-bold">{r.referenceNumber}</td>
                    <td className="p-2 border-r border-slate-200 font-semibold">{r.applicantName}</td>
                    <td className="p-2 border-r border-slate-200">
                      {CERTIFICATE_LABELS[r.certificateType]?.label || r.certificateType}
                    </td>
                    <td className="p-2 border-r border-slate-200 text-teal-900">
                      {r.exemptionLegalBasis || 'Statutory Exemption / Indigency'}
                    </td>
                    <td className="p-2 text-right whitespace-nowrap">
                      {formatPrintDate(r.dateIssued || r.dateRequested)}
                    </td>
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
        preparedBy: signatories.barangaySecretary,
        certifiedBy: signatories.barangayTreasurer,
        approvedBy: signatories.punongBarangay,
        content,
      },
      previewContent: content,
      csvHeaders: ['Ref Number', 'Applicant', 'Certificate Type', 'Purpose', 'Fee (PHP)', 'Exempted', 'Exemption Legal Basis', 'OR Number', 'Status', 'Date Requested', 'Date Issued'],
      csvRows: reqs.map((s) => [
        s.referenceNumber,
        s.applicantName,
        CERTIFICATE_LABELS[s.certificateType]?.label || s.certificateType,
        s.purpose,
        s.feeAmount,
        s.isExempted ? 'YES' : 'NO',
        s.exemptionLegalBasis || '',
        s.receiptNumber || '',
        s.status,
        s.dateRequested,
        s.dateIssued || '',
      ]),
      csvSlug: 'dilg_arta_frontline_services_ra11261',
    };
  }

  // =========================================================================
  // 11. BPLO / LGU — Registry of Barangay Business Establishments
  // =========================================================================
  if (id === 'bplo_business') {
    const businesses = data.businesses;
    const activeCount = businesses.filter((b) => b.permitStatus === 'Active').length;
    const renewalCount = businesses.filter((b) => b.permitStatus === 'Pending Renewal').length;
    const totalCapital = businesses.reduce((s, b) => s + Number(b.capitalInvestment || 0), 0);
    const totalGrossSales = businesses.reduce((s, b) => s + Number(b.grossSales || 0), 0);

    const natureMap = new Map<string, { count: number; capital: number }>();
    businesses.forEach((b) => {
      const prev = natureMap.get(b.businessNature) || { count: 0, capital: 0 };
      prev.count += 1;
      prev.capital += Number(b.capitalInvestment || 0);
      natureMap.set(b.businessNature, prev);
    });

    const content = (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
          <div className="p-2.5 bg-blue-50 border border-blue-300 rounded-lg">
            <span className="text-[10px] text-blue-800 uppercase font-bold block">Total Establishments</span>
            <span className="text-base font-black text-[#233B63] font-mono">{businesses.length}</span>
          </div>
          <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg">
            <span className="text-[10px] text-emerald-800 uppercase font-bold block">Active Permits</span>
            <span className="text-base font-black text-emerald-950 font-mono">{activeCount}</span>
          </div>
          <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-lg">
            <span className="text-[10px] text-amber-800 uppercase font-bold block">Pending Renewal</span>
            <span className="text-base font-black text-amber-950 font-mono">{renewalCount}</span>
          </div>
          <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
            <span className="text-[10px] text-slate-600 uppercase font-bold block">Total Capitalization</span>
            <span className="text-sm font-black text-slate-900 font-mono">{formatPesoAmount(totalCapital)}</span>
          </div>
          <div className="p-2.5 bg-purple-50 border border-purple-300 rounded-lg">
            <span className="text-[10px] text-purple-800 uppercase font-bold block">Declared Gross Sales</span>
            <span className="text-sm font-black text-purple-950 font-mono">{formatPesoAmount(totalGrossSales)}</span>
          </div>
        </div>

        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Barangay Business Establishments Masterlist ({businesses.length} Registered)
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">Business ID</th>
                <th className="p-2 border-r border-slate-200">Business / Trade Name</th>
                <th className="p-2 border-r border-slate-200">Proprietor &amp; Purok</th>
                <th className="p-2 border-r border-slate-200">Nature / Line</th>
                <th className="p-2 border-r border-slate-200 text-right">Capital (₱)</th>
                <th className="p-2 border-r border-slate-200">Valid Until</th>
                <th className="p-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {businesses.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-5 text-center text-slate-500 italic">
                    No barangay business establishments recorded in the database.
                  </td>
                </tr>
              ) : (
                businesses.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="p-2 border-r border-slate-200 font-mono font-bold">{b.businessId}</td>
                    <td className="p-2 border-r border-slate-200">
                      <div className="font-semibold text-slate-900">{b.businessName}</div>
                      {b.clearanceRefNumber && (
                        <div className="text-[10px] font-mono text-slate-500">Clearance: {b.clearanceRefNumber}</div>
                      )}
                    </td>
                    <td className="p-2 border-r border-slate-200">
                      <div className="font-medium text-slate-800">{b.ownerName}</div>
                      <div className="text-[10px] text-slate-500">{b.purok}</div>
                    </td>
                    <td className="p-2 border-r border-slate-200 text-slate-700">
                      {b.businessNature} · {b.lineOfBusiness}
                    </td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono font-bold">
                      {formatPesoAmount(b.capitalInvestment)}
                    </td>
                    <td className="p-2 border-r border-slate-200 whitespace-nowrap text-slate-600">
                      {formatPrintDate(b.expiryDate)}
                    </td>
                    <td className="p-2 text-right text-[10px] font-bold uppercase text-slate-800">{b.permitStatus}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <p className="text-[10px] text-slate-500 italic">
          Certified business registry submitted for LGU Business Permits and Licensing Office (BPLO) reconciliation pursuant to {meta.legalBasis}
        </p>
      </div>
    );

    return {
      printConfig: {
        title: meta.title,
        subtitle: meta.subtitle,
        reportCode,
        period: `As of ${formatPrintDate(new Date())}`,
        orientation: meta.defaultOrientation,
        preparedBy: signatories.barangayTreasurer,
        certifiedBy: signatories.barangaySecretary,
        approvedBy: signatories.punongBarangay,
        content,
      },
      previewContent: content,
      csvHeaders: ['Business ID', 'Business Name', 'Owner Name', 'Purok', 'Address', 'Nature', 'Line of Business', 'Capital Investment (PHP)', 'Gross Sales (PHP)', 'Clearance Ref', 'Permit Status', 'Last Renewal', 'Expiry Date'],
      csvRows: businesses.map((b) => [
        b.businessId,
        b.businessName,
        b.ownerName,
        b.purok,
        b.businessAddress,
        b.businessNature,
        b.lineOfBusiness,
        b.capitalInvestment,
        b.grossSales ?? '',
        b.clearanceRefNumber || '',
        b.permitStatus,
        b.lastRenewalDate,
        b.expiryDate,
      ]),
      csvSlug: 'lgu_bplo_barangay_business_registry',
    };
  }

  // =========================================================================
  // 12. DILG KP — Katarungang Pambarangay (Lupon) Compliance Report
  // =========================================================================
  if (id === 'dilg_kp') {
    const cases = filterByPeriod(data.luponCases, period, (c) => c.dateFiled);
    const settled = cases.filter((c) => c.stage === 'settled').length;
    const mediation = cases.filter((c) => c.stage === 'mediation').length;
    const pangkat = cases.filter((c) => c.stage === 'pangkat_conciliation').length;
    const cfa = cases.filter((c) => c.certificateToFileActionIssued).length;
    const repudiated = cases.filter((c) => c.stage === 'repudiated').length;
    const dismissed = cases.filter((c) => c.stage === 'dismissed').length;

    const content = (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-center text-xs">
          <div className="p-2.5 bg-purple-50 border border-purple-300 rounded-lg">
            <span className="text-[10px] text-purple-800 uppercase font-bold block">Total Dockets</span>
            <span className="text-base font-black text-purple-950 font-mono">{cases.length}</span>
          </div>
          <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg">
            <span className="text-[10px] text-emerald-800 uppercase font-bold block">Settled ({pct(settled, cases.length)})</span>
            <span className="text-base font-black text-emerald-950 font-mono">{settled}</span>
          </div>
          <div className="p-2.5 bg-blue-50 border border-blue-300 rounded-lg">
            <span className="text-[10px] text-blue-800 uppercase font-bold block">Mediation</span>
            <span className="text-base font-black text-blue-950 font-mono">{mediation}</span>
          </div>
          <div className="p-2.5 bg-indigo-50 border border-indigo-300 rounded-lg">
            <span className="text-[10px] text-indigo-800 uppercase font-bold block">Pangkat Panel</span>
            <span className="text-base font-black text-indigo-950 font-mono">{pangkat}</span>
          </div>
          <div className="p-2.5 bg-rose-50 border border-rose-300 rounded-lg">
            <span className="text-[10px] text-rose-800 uppercase font-bold block">CFA Issued (Form 20)</span>
            <span className="text-base font-black text-rose-950 font-mono">{cfa}</span>
          </div>
          <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
            <span className="text-[10px] text-slate-600 uppercase font-bold block">Repudiated / Dism.</span>
            <span className="text-base font-black text-slate-900 font-mono">{repudiated} / {dismissed}</span>
          </div>
        </div>

        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-100 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">Docket No.</th>
                <th className="p-2 border-r border-slate-200">Date Filed</th>
                <th className="p-2 border-r border-slate-200">Complainant vs. Respondent</th>
                <th className="p-2 border-r border-slate-200">Dispute Subject &amp; Nature</th>
                <th className="p-2 border-r border-slate-200">15-Day Deadline</th>
                <th className="p-2 border-r border-slate-200">Stage / Disposition</th>
                <th className="p-2 text-right">KP Form 20 (CFA)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {cases.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-5 text-center text-slate-500 italic">
                    No Katarungang Pambarangay case dockets recorded for this reporting period.
                  </td>
                </tr>
              ) : (
                cases.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="p-2 border-r border-slate-200 font-mono font-bold text-slate-900">{c.docketNumber}</td>
                    <td className="p-2 border-r border-slate-200 whitespace-nowrap text-slate-600">
                      {formatPrintDate(c.dateFiled)}
                    </td>
                    <td className="p-2 border-r border-slate-200">
                      <span className="font-semibold text-slate-900">{c.complainantName}</span>
                      <span className="text-slate-400"> vs. </span>
                      <span className="font-semibold text-slate-900">{c.respondentName}</span>
                    </td>
                    <td className="p-2 border-r border-slate-200">
                      <div className="font-medium text-slate-800">{c.disputeSubject}</div>
                      <div className="text-[10px] text-slate-500">{c.disputeNature}</div>
                    </td>
                    <td className="p-2 border-r border-slate-200 whitespace-nowrap text-slate-600">
                      {formatPrintDate(c.mediationDeadline)}
                    </td>
                    <td className="p-2 border-r border-slate-200 text-[10px] font-bold uppercase text-slate-800">
                      {c.stage.replace(/_/g, ' ')}
                    </td>
                    <td className="p-2 text-right text-xs font-bold">
                      {c.certificateToFileActionIssued ? (
                        <span className="text-rose-700">ISSUED ({formatPrintDate(c.certificateToFileActionDate)})</span>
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
          Certified authentic Katarungang Pambarangay compliance return pursuant to {meta.legalBasis}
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
          designation: 'Lupon Secretary / Records Officer',
        },
        certifiedBy: signatories.peaceAndOrderChair,
        approvedBy: {
          name: signatories.punongBarangay.name,
          designation: 'Punong Barangay / Lupon Chairman',
        },
        content,
      },
      previewContent: content,
      csvHeaders: ['Docket No', 'Date Filed', 'Complainant', 'Respondent', 'Dispute Subject', 'Nature', 'Mediator', 'Stage', 'Mediation Deadline', 'Hearing Date', 'Settlement Date', 'CFA Issued', 'CFA Date'],
      csvRows: cases.map((c) => [
        c.docketNumber,
        c.dateFiled,
        c.complainantName,
        c.respondentName,
        c.disputeSubject,
        c.disputeNature,
        c.mediatorName,
        c.stage,
        c.mediationDeadline,
        c.hearingDate || '',
        c.settlementDate || '',
        c.certificateToFileActionIssued ? 'YES' : 'NO',
        c.certificateToFileActionDate || '',
      ]),
      csvSlug: 'dilg_kp_lupon_compliance_report',
    };
  }

  // =========================================================================
  // 13. DILG BPOC — Blotter Incidents & Tanod Peace & Order Operations
  // =========================================================================
  if (id === 'dilg_bpoc') {
    const blotters = filterByPeriod(data.blotter, period, (b) => b.dateTimeReported || b.incidentDateTime);
    const dispatches = filterByPeriod(data.dispatches, period, (d) => d.dateTime);

    const elevatedLupon = blotters.filter((b) => b.status === 'referred_to_lupon').length;
    const referredPnp = blotters.filter((b) => b.status === 'referred_to_police').length;
    const settledClosed = blotters.filter((b) => b.status === 'settled' || b.status === 'closed').length;

    const content = (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
          <div className="p-2.5 bg-blue-50 border border-blue-300 rounded-lg">
            <span className="text-[10px] text-blue-800 uppercase font-bold block">Blotter Entries</span>
            <span className="text-base font-black text-[#233B63] font-mono">{blotters.length}</span>
          </div>
          <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg">
            <span className="text-[10px] text-emerald-800 uppercase font-bold block">Settled / Closed</span>
            <span className="text-base font-black text-emerald-950 font-mono">{settledClosed}</span>
          </div>
          <div className="p-2.5 bg-purple-50 border border-purple-300 rounded-lg">
            <span className="text-[10px] text-purple-800 uppercase font-bold block">Elevated to Lupon</span>
            <span className="text-base font-black text-purple-950 font-mono">{elevatedLupon}</span>
          </div>
          <div className="p-2.5 bg-rose-50 border border-rose-300 rounded-lg">
            <span className="text-[10px] text-rose-800 uppercase font-bold block">Referred to PNP</span>
            <span className="text-base font-black text-rose-950 font-mono">{referredPnp}</span>
          </div>
          <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-lg">
            <span className="text-[10px] text-amber-800 uppercase font-bold block">Tanod Dispatches</span>
            <span className="text-base font-black text-amber-950 font-mono">{dispatches.length}</span>
          </div>
        </div>

        {/* Part I: Blotter Incident Registry */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Part I — Barangay Blotter &amp; Incident Log ({blotters.length} Entries)
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">Entry No.</th>
                <th className="p-2 border-r border-slate-200">Date Reported</th>
                <th className="p-2 border-r border-slate-200">Classification</th>
                <th className="p-2 border-r border-slate-200">Complainant vs. Respondent</th>
                <th className="p-2 border-r border-slate-200">Location</th>
                <th className="p-2 text-right">Disposition</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {blotters.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-4 text-center text-slate-500 italic">
                    No blotter incident entries recorded for this reporting period.
                  </td>
                </tr>
              ) : (
                blotters.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="p-2 border-r border-slate-200 font-mono font-bold">{b.entryNumber}</td>
                    <td className="p-2 border-r border-slate-200 whitespace-nowrap text-slate-600">
                      {formatPrintDate(b.dateTimeReported)}
                    </td>
                    <td className="p-2 border-r border-slate-200 font-semibold">{b.incidentType}</td>
                    <td className="p-2 border-r border-slate-200">
                      {b.complainantName} <span className="text-slate-400">vs.</span> {b.respondentName}
                    </td>
                    <td className="p-2 border-r border-slate-200 text-slate-600">{b.incidentLocation}</td>
                    <td className="p-2 text-right text-[10px] font-bold uppercase text-slate-800">
                      {b.status.replace(/_/g, ' ')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Part II: Tanod Patrol Dispatches */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Part II — Barangay Tanod Peace &amp; Order Dispatch Operations ({dispatches.length} Dispatches)
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">Dispatch No.</th>
                <th className="p-2 border-r border-slate-200">Date / Shift</th>
                <th className="p-2 border-r border-slate-200">Purok / Sector</th>
                <th className="p-2 border-r border-slate-200">Team Leader</th>
                <th className="p-2 border-r border-slate-200">Mission / Purpose</th>
                <th className="p-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {dispatches.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-4 text-center text-slate-500 italic">
                    No Barangay Tanod patrol dispatches recorded for this reporting period.
                  </td>
                </tr>
              ) : (
                dispatches.map((d) => (
                  <tr key={d.id}>
                    <td className="p-2 border-r border-slate-200 font-mono font-bold">{d.dispatchNumber}</td>
                    <td className="p-2 border-r border-slate-200 whitespace-nowrap">{formatPrintDate(d.dateTime)}</td>
                    <td className="p-2 border-r border-slate-200 font-semibold">{d.purok}</td>
                    <td className="p-2 border-r border-slate-200">{d.teamLeader}</td>
                    <td className="p-2 border-r border-slate-200">{d.purpose}</td>
                    <td className="p-2 text-right text-[10px] font-bold uppercase">{d.status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <p className="text-[10px] text-slate-500 italic">
          Submitted to the Barangay Peace and Order Committee (BPOC) and DILG Field Office pursuant to {meta.legalBasis}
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
        certifiedBy: signatories.peaceAndOrderChair,
        approvedBy: signatories.punongBarangay,
        content,
      },
      previewContent: content,
      csvHeaders: ['Record Type', 'Reference No', 'Date', 'Category / Purpose', 'Parties / Team Leader', 'Location / Purok', 'Status', 'Action / Remarks'],
      csvRows: [
        ...blotters.map((b) => [
          'Blotter Incident',
          b.entryNumber,
          b.dateTimeReported,
          b.incidentType,
          `${b.complainantName} vs. ${b.respondentName}`,
          b.incidentLocation,
          b.status,
          b.actionTaken,
        ]),
        ...dispatches.map((d) => [
          'Tanod Dispatch',
          d.dispatchNumber,
          d.dateTime,
          d.purpose,
          d.teamLeader,
          d.purok,
          d.status,
          d.remarks,
        ]),
      ],
      csvSlug: 'dilg_bpoc_blotter_peace_order',
    };
  }

  // =========================================================================
  // 14. DILG Sangguniang Barangay Legislative Performance & Transmittal
  // =========================================================================
  if (id === 'dilg_legislation') {
    const measures = filterByPeriod(data.legislation, period, (m) => m.dateEnacted || m.dateProposed);
    const ordinances = measures.filter((m) => m.type === 'Ordinance').length;
    const resolutions = measures.filter((m) => m.type === 'Resolution').length;
    const enacted = measures.filter((m) => m.status === 'Enacted' || m.status === 'Transmitted').length;
    const approvedCouncil = measures.filter(
      (m) => m.transmittalStatus === 'Approved by Sangguniang Bayan/Panlungsod'
    ).length;

    const content = (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
          <div className="p-2.5 bg-blue-50 border border-blue-300 rounded-lg">
            <span className="text-[10px] text-blue-800 uppercase font-bold block">Total Measures</span>
            <span className="text-base font-black text-[#233B63] font-mono">{measures.length}</span>
          </div>
          <div className="p-2.5 bg-indigo-50 border border-indigo-300 rounded-lg">
            <span className="text-[10px] text-indigo-800 uppercase font-bold block">Ordinances</span>
            <span className="text-base font-black text-indigo-950 font-mono">{ordinances}</span>
          </div>
          <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
            <span className="text-[10px] text-slate-600 uppercase font-bold block">Resolutions</span>
            <span className="text-base font-black text-slate-900 font-mono">{resolutions}</span>
          </div>
          <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg">
            <span className="text-[10px] text-emerald-800 uppercase font-bold block">Enacted / Transmitted</span>
            <span className="text-base font-black text-emerald-950 font-mono">{enacted}</span>
          </div>
          <div className="p-2.5 bg-teal-50 border border-teal-300 rounded-lg">
            <span className="text-[10px] text-teal-800 uppercase font-bold block">Approved by SB/SP</span>
            <span className="text-base font-black text-teal-950 font-mono">{approvedCouncil}</span>
          </div>
        </div>

        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-100 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">Reference No.</th>
                <th className="p-2 border-r border-slate-200">Type</th>
                <th className="p-2 border-r border-slate-200">Title &amp; Summary</th>
                <th className="p-2 border-r border-slate-200">Author / Committee</th>
                <th className="p-2 border-r border-slate-200">Date Enacted</th>
                <th className="p-2 border-r border-slate-200 text-center">Vote (Y-N-A)</th>
                <th className="p-2 text-right">Status / Review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {measures.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-5 text-center text-slate-500 italic">
                    No Sangguniang Barangay ordinances or resolutions recorded for this reporting period.
                  </td>
                </tr>
              ) : (
                measures.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="p-2 border-r border-slate-200 font-mono font-bold text-slate-900">{m.referenceNumber}</td>
                    <td className="p-2 border-r border-slate-200 font-semibold">{m.type}</td>
                    <td className="p-2 border-r border-slate-200">
                      <div className="font-semibold text-slate-900">{m.title}</div>
                      {m.summary && <div className="text-[10px] text-slate-500 line-clamp-2">{m.summary}</div>}
                    </td>
                    <td className="p-2 border-r border-slate-200">
                      <div className="font-medium text-slate-800">{m.authorKagawad}</div>
                      <div className="text-[10px] text-slate-500">{m.committee}</div>
                    </td>
                    <td className="p-2 border-r border-slate-200 whitespace-nowrap text-slate-600">
                      {formatPrintDate(m.dateEnacted || m.dateProposed)}
                    </td>
                    <td className="p-2 border-r border-slate-200 text-center font-mono text-[11px]">
                      {m.votingSummary
                        ? `${m.votingSummary.yesVotes}-${m.votingSummary.noVotes}-${m.votingSummary.abstainVotes}`
                        : '—'}
                    </td>
                    <td className="p-2 text-right">
                      <div className="text-[10px] font-bold uppercase text-slate-800">{m.status}</div>
                      {m.transmittalStatus && (
                        <div className="text-[10px] text-blue-800">{m.transmittalStatus}</div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <p className="text-[10px] text-slate-500 italic">
          Attested legislative journal of the Sangguniang Barangay pursuant to {meta.legalBasis}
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
          designation: 'Secretary to the Sangguniang Barangay',
        },
        certifiedBy: signatories.barangayTreasurer,
        approvedBy: {
          name: signatories.punongBarangay.name,
          designation: 'Punong Barangay / Presiding Officer',
        },
        content,
      },
      previewContent: content,
      csvHeaders: ['Reference No', 'Type', 'Title', 'Author Kagawad', 'Committee', 'Date Proposed', 'Date Enacted', 'Status', 'Yes Votes', 'No Votes', 'Abstain', 'Transmittal Status'],
      csvRows: measures.map((m) => [
        m.referenceNumber,
        m.type,
        m.title,
        m.authorKagawad,
        m.committee,
        m.dateProposed,
        m.dateEnacted || '',
        m.status,
        m.votingSummary?.yesVotes ?? '',
        m.votingSummary?.noVotes ?? '',
        m.votingSummary?.abstainVotes ?? '',
        m.transmittalStatus || '',
      ]),
      csvSlug: 'dilg_sanggunian_legislative_report',
    };
  }

  // =========================================================================
  // 15. COA / DSWD Ayuda & Social Assistance Distribution & Liquidation Payroll
  // =========================================================================
  if (id === 'coa_ayuda') {
    const beneficiaries = filterByPeriod(
      data.ayudaBeneficiaries,
      period,
      (b) => b.dateReleased || b.dateApplied
    );
    const released = beneficiaries.filter((b) => b.status === 'Released');
    const approved = beneficiaries.filter((b) => b.status === 'Approved');
    const totalReleasedVal = released.reduce((s, b) => s + Number(b.amountOrValue || 0), 0);
    const totalCommittedVal = beneficiaries
      .filter((b) => b.status !== 'Disqualified')
      .reduce((s, b) => s + Number(b.amountOrValue || 0), 0);

    const sectorMap = new Map<string, { total: number; released: number; amount: number }>();
    beneficiaries.forEach((b) => {
      const prev = sectorMap.get(b.sectorCategory) || { total: 0, released: 0, amount: 0 };
      prev.total += 1;
      if (b.status === 'Released') {
        prev.released += 1;
        prev.amount += Number(b.amountOrValue || 0);
      }
      sectorMap.set(b.sectorCategory, prev);
    });

    const content = (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
          <div className="p-2.5 bg-blue-50 border border-blue-300 rounded-lg">
            <span className="text-[10px] text-blue-800 uppercase font-bold block">Social Programs</span>
            <span className="text-base font-black text-[#233B63] font-mono">{data.socialPrograms.length}</span>
          </div>
          <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
            <span className="text-[10px] text-slate-600 uppercase font-bold block">Total Beneficiaries</span>
            <span className="text-base font-black text-slate-900 font-mono">{beneficiaries.length}</span>
          </div>
          <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg">
            <span className="text-[10px] text-emerald-800 uppercase font-bold block">Released / Claimed</span>
            <span className="text-base font-black text-emerald-950 font-mono">{released.length}</span>
          </div>
          <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-lg">
            <span className="text-[10px] text-amber-800 uppercase font-bold block">Approved (Unclaimed)</span>
            <span className="text-base font-black text-amber-950 font-mono">{approved.length}</span>
          </div>
          <div className="p-2.5 bg-teal-50 border border-teal-300 rounded-lg">
            <span className="text-[10px] text-teal-800 uppercase font-bold block">Total Value Released</span>
            <span className="text-sm font-black text-teal-950 font-mono">{formatPesoAmount(totalReleasedVal)}</span>
          </div>
        </div>

        {/* Part I: Sectoral Distribution Summary */}
        {sectorMap.size > 0 && (
          <div className="border border-slate-300 rounded-lg overflow-hidden">
            <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
              Part I — Assistance Distribution by Vulnerable Sector (Committed Value: {formatPesoAmount(totalCommittedVal)})
            </div>
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
                <tr>
                  <th className="p-2 border-r border-slate-200">Sector Category</th>
                  <th className="p-2 border-r border-slate-200 text-right">Enrolled</th>
                  <th className="p-2 border-r border-slate-200 text-right">Released</th>
                  <th className="p-2 text-right">Total Disbursed / Value (₱)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {Array.from(sectorMap.entries()).map(([sector, stat]) => (
                  <tr key={sector}>
                    <td className="p-2 border-r border-slate-200 font-bold text-slate-900">{sector}</td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono">{stat.total}</td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono font-bold text-emerald-900">{stat.released}</td>
                    <td className="p-2 text-right font-mono font-bold">{formatPesoAmount(stat.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Part II: COA Beneficiary Liquidation Payroll */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Part II — COA Beneficiary Assistance Payroll &amp; Liquidation Schedule
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">Ref / COA Claim No.</th>
                <th className="p-2 border-r border-slate-200">Beneficiary &amp; Purok</th>
                <th className="p-2 border-r border-slate-200">Program &amp; Assistance Type</th>
                <th className="p-2 border-r border-slate-200">Sector</th>
                <th className="p-2 border-r border-slate-200">Date Released</th>
                <th className="p-2 border-r border-slate-200 text-right">Amount / Value (₱)</th>
                <th className="p-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {beneficiaries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-5 text-center text-slate-500 italic">
                    No Ayuda or social assistance beneficiaries recorded for this reporting period.
                  </td>
                </tr>
              ) : (
                beneficiaries.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="p-2 border-r border-slate-200 font-mono">
                      <div className="font-bold text-slate-900">{b.referenceNumber}</div>
                      {b.claimReference && <div className="text-[10px] text-emerald-800">{b.claimReference}</div>}
                    </td>
                    <td className="p-2 border-r border-slate-200">
                      <div className="font-semibold text-slate-900">{b.residentName}</div>
                      <div className="text-[10px] text-slate-500">{b.purok}</div>
                    </td>
                    <td className="p-2 border-r border-slate-200">
                      <div className="font-medium text-slate-800">{b.programTitle}</div>
                      <div className="text-[10px] text-slate-500">{b.assistanceType}</div>
                    </td>
                    <td className="p-2 border-r border-slate-200 text-slate-700">{b.sectorCategory}</td>
                    <td className="p-2 border-r border-slate-200 whitespace-nowrap text-slate-600">
                      {b.dateReleased ? formatPrintDate(b.dateReleased) : 'Pending'}
                    </td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono font-bold">
                      {formatPesoAmount(b.amountOrValue)}
                    </td>
                    <td className="p-2 text-right text-[10px] font-bold uppercase text-slate-800">{b.status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <p className="text-[10px] text-slate-500 italic">
          Payroll liquidation schedule prepared in accordance with {meta.legalBasis}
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
      csvHeaders: ['Ref Number', 'COA Claim Ref', 'Beneficiary Name', 'Purok', 'Program', 'Sector', 'Assistance Type', 'Amount / Value (PHP)', 'Status', 'Date Applied', 'Date Released', 'Released By'],
      csvRows: beneficiaries.map((b) => [
        b.referenceNumber,
        b.claimReference || '',
        b.residentName,
        b.purok,
        b.programTitle,
        b.sectorCategory,
        b.assistanceType,
        b.amountOrValue,
        b.status,
        b.dateApplied,
        b.dateReleased || '',
        b.releasedBy || '',
      ]),
      csvSlug: 'coa_dswd_ayuda_social_assistance_payroll',
    };
  }

  // =========================================================================
  // 16. DOH FHSIS — Barangay Health Station (BHS) Report
  // =========================================================================
  if (id === 'doh_bhs') {
    const consultations = filterByPeriod(data.healthConsultations, period, (c) => c.consultationDate);
    const completed = consultations.filter((c) => c.status === 'Completed').length;
    const referredRhu = consultations.filter((c) => c.status === 'Referred to RHU').length;
    const followUp = consultations.filter((c) => c.status === 'Follow-up Required').length;

    const serviceTypes = [
      'Prenatal Care',
      'Immunization',
      'General Checkup',
      'Senior Wellness',
      'Dental',
      'First Aid',
    ];

    const content = (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
          <div className="p-2.5 bg-blue-50 border border-blue-300 rounded-lg">
            <span className="text-[10px] text-blue-800 uppercase font-bold block">Total Consultations</span>
            <span className="text-base font-black text-[#233B63] font-mono">{consultations.length}</span>
          </div>
          <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg">
            <span className="text-[10px] text-emerald-800 uppercase font-bold block">Completed</span>
            <span className="text-base font-black text-emerald-950 font-mono">{completed}</span>
          </div>
          <div className="p-2.5 bg-rose-50 border border-rose-300 rounded-lg">
            <span className="text-[10px] text-rose-800 uppercase font-bold block">Referred to RHU</span>
            <span className="text-base font-black text-rose-950 font-mono">{referredRhu}</span>
          </div>
          <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-lg">
            <span className="text-[10px] text-amber-800 uppercase font-bold block">Follow-Up Needed</span>
            <span className="text-base font-black text-amber-950 font-mono">{followUp}</span>
          </div>
          <div className="p-2.5 bg-teal-50 border border-teal-300 rounded-lg">
            <span className="text-[10px] text-teal-800 uppercase font-bold block">Health Programs</span>
            <span className="text-base font-black text-teal-950 font-mono">{data.healthPrograms.length}</span>
          </div>
        </div>

        {/* Service Type Breakdown */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Part I — BHS Consultation Summary by Primary Health Service Type
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">Health Service Category</th>
                <th className="p-2 border-r border-slate-200 text-right">Consultations</th>
                <th className="p-2 border-r border-slate-200 text-right">Referred to RHU</th>
                <th className="p-2 text-right">% Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {serviceTypes.map((st) => {
                const list = consultations.filter((c) => c.serviceType === st);
                return (
                  <tr key={st}>
                    <td className="p-2 border-r border-slate-200 font-semibold text-slate-900">{st}</td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono font-bold">{list.length}</td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono text-rose-800">
                      {list.filter((c) => c.status === 'Referred to RHU').length}
                    </td>
                    <td className="p-2 text-right font-mono">{pct(list.length, consultations.length)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Part II: Patient Consultation Log */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Part II — Barangay Health Station Consultation Register ({consultations.length} Visits)
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">Date</th>
                <th className="p-2 border-r border-slate-200">Patient / Resident</th>
                <th className="p-2 border-r border-slate-200">Service Type</th>
                <th className="p-2 border-r border-slate-200">Vitals / Chief Complaint</th>
                <th className="p-2 border-r border-slate-200">Attending BHW</th>
                <th className="p-2 text-right">Disposition</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {consultations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-5 text-center text-slate-500 italic">
                    No Barangay Health Station consultations recorded for this reporting period.
                  </td>
                </tr>
              ) : (
                consultations.map((c) => (
                  <tr key={c.id}>
                    <td className="p-2 border-r border-slate-200 whitespace-nowrap">{formatPrintDate(c.consultationDate)}</td>
                    <td className="p-2 border-r border-slate-200 font-semibold text-slate-900">{c.residentName}</td>
                    <td className="p-2 border-r border-slate-200">{c.serviceType}</td>
                    <td className="p-2 border-r border-slate-200 text-slate-700">{c.symptomsOrVitals}</td>
                    <td className="p-2 border-r border-slate-200 text-slate-600">{c.attendingHealthWorker}</td>
                    <td className="p-2 text-right text-[10px] font-bold uppercase">{c.status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <p className="text-[10px] text-slate-500 italic">
          Submitted to the Municipal/City Health Office pursuant to {meta.legalBasis}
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
          designation: 'Barangay Health Desk / Secretary',
        },
        certifiedBy: signatories.barangayTreasurer,
        approvedBy: signatories.punongBarangay,
        content,
      },
      previewContent: content,
      csvHeaders: ['Date', 'Patient Name', 'Service Type', 'Symptoms / Vitals', 'Attending BHW', 'Prescription / Remarks', 'Status'],
      csvRows: consultations.map((c) => [
        c.consultationDate,
        c.residentName,
        c.serviceType,
        c.symptomsOrVitals,
        c.attendingHealthWorker,
        c.prescriptionOrRemarks || '',
        c.status,
      ]),
      csvSlug: 'doh_fhsis_barangay_health_report',
    };
  }

  // =========================================================================
  // 17. NDRRMC / COA — BDRRM Evacuation Centers & Relief Accountability
  // =========================================================================
  if (id === 'ndrrmc_bdrrm') {
    const centers = data.evacuationCenters;
    const reliefs = filterByPeriod(data.reliefDistributions, period, (r) => r.distributedAt);
    const totalCapacity = centers.reduce((s, c) => s + Number(c.capacityPersons || 0), 0);
    const totalOccupancy = centers.reduce((s, c) => s + Number(c.currentOccupancy || 0), 0);
    const bdrrmPpas = data.ppas.filter((p) => p.fundSource === '5% BDRRMF');
    const bdrrmAllocated = bdrrmPpas.reduce((s, p) => s + Number(p.approvedBudget || 0), 0);
    const bdrrmDisbursed = bdrrmPpas.reduce((s, p) => s + Number(p.disbursedAmount || 0), 0);

    const content = (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
          <div className="p-2.5 bg-blue-50 border border-blue-300 rounded-lg">
            <span className="text-[10px] text-blue-800 uppercase font-bold block">Evacuation Centers</span>
            <span className="text-base font-black text-[#233B63] font-mono">{centers.length}</span>
          </div>
          <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
            <span className="text-[10px] text-slate-600 uppercase font-bold block">Occupancy / Capacity</span>
            <span className="text-sm font-black text-slate-900 font-mono">
              {totalOccupancy} / {totalCapacity}
            </span>
          </div>
          <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg">
            <span className="text-[10px] text-emerald-800 uppercase font-bold block">Relief Packs Issued</span>
            <span className="text-base font-black text-emerald-950 font-mono">{reliefs.length}</span>
          </div>
          <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-lg">
            <span className="text-[10px] text-amber-800 uppercase font-bold block">5% BDRRMF Allocated</span>
            <span className="text-sm font-black text-amber-950 font-mono">{formatPesoAmount(bdrrmAllocated)}</span>
          </div>
          <div className="p-2.5 bg-teal-50 border border-teal-300 rounded-lg">
            <span className="text-[10px] text-teal-800 uppercase font-bold block">5% BDRRMF Disbursed</span>
            <span className="text-sm font-black text-teal-950 font-mono">{formatPesoAmount(bdrrmDisbursed)}</span>
          </div>
        </div>

        {/* Part I: Evacuation Center Readiness */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Part I — Designated Evacuation Center Inventory &amp; Occupancy
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">Evacuation Facility</th>
                <th className="p-2 border-r border-slate-200">Location</th>
                <th className="p-2 border-r border-slate-200">Focal / Contact Person</th>
                <th className="p-2 border-r border-slate-200 text-right">Capacity</th>
                <th className="p-2 border-r border-slate-200 text-right">Occupancy</th>
                <th className="p-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {centers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-4 text-center text-slate-500 italic">
                    No designated evacuation centers recorded in the database.
                  </td>
                </tr>
              ) : (
                centers.map((c) => (
                  <tr key={c.id}>
                    <td className="p-2 border-r border-slate-200 font-semibold text-slate-900">{c.name}</td>
                    <td className="p-2 border-r border-slate-200 text-slate-700">{c.location}</td>
                    <td className="p-2 border-r border-slate-200 text-slate-600">{c.contactPerson}</td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono">{c.capacityPersons}</td>
                    <td className="p-2 border-r border-slate-200 text-right font-mono font-bold">{c.currentOccupancy}</td>
                    <td className="p-2 text-right text-[10px] font-bold uppercase">{c.status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Part II: COA Relief Distribution Log */}
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
            Part II — Disaster Relief Goods Distribution Accountability Log ({reliefs.length} Distributions)
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
              <tr>
                <th className="p-2 border-r border-slate-200">Date Distributed</th>
                <th className="p-2 border-r border-slate-200">Calamity / Event</th>
                <th className="p-2 border-r border-slate-200">Recipient Name</th>
                <th className="p-2 border-r border-slate-200">Purok</th>
                <th className="p-2 border-r border-slate-200">Relief Package / Goods</th>
                <th className="p-2 text-right">Distributed By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {reliefs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-4 text-center text-slate-500 italic">
                    No disaster relief distributions recorded for this reporting period.
                  </td>
                </tr>
              ) : (
                reliefs.map((r) => (
                  <tr key={r.id}>
                    <td className="p-2 border-r border-slate-200 whitespace-nowrap">{formatPrintDate(r.distributedAt)}</td>
                    <td className="p-2 border-r border-slate-200 font-semibold">{r.eventName}</td>
                    <td className="p-2 border-r border-slate-200 font-semibold text-slate-900">{r.recipientName}</td>
                    <td className="p-2 border-r border-slate-200">{r.purok}</td>
                    <td className="p-2 border-r border-slate-200 text-slate-700">{r.packageType}</td>
                    <td className="p-2 text-right text-slate-600">{r.distributedBy}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <p className="text-[10px] text-slate-500 italic">
          Submitted pursuant to {meta.legalBasis}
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
          designation: 'BDRRMC Secretariat / Barangay Secretary',
        },
        certifiedBy: signatories.barangayTreasurer,
        approvedBy: {
          name: signatories.punongBarangay.name,
          designation: 'Punong Barangay / BDRRMC Chairman',
        },
        content,
      },
      previewContent: content,
      csvHeaders: ['Date Distributed', 'Event Name', 'Recipient Name', 'Household ID', 'Purok', 'Package Type', 'Distributed By'],
      csvRows: reliefs.map((r) => [
        r.distributedAt,
        r.eventName,
        r.recipientName,
        r.householdId,
        r.purok,
        r.packageType,
        r.distributedBy,
      ]),
      csvSlug: 'ndrrmc_coa_bdrrm_relief_accountability',
    };
  }

  // =========================================================================
  // 18. COA Internal Control & System Audit Trail Compliance Report
  // =========================================================================
  const logs = filterByPeriod(data.auditLogs, period, (a) => a.timestamp);
  const successCount = logs.filter((l) => l.status === 'SUCCESS').length;
  const blockedCount = logs.filter((l) => l.status === 'BLOCKED').length;
  const warningCount = logs.filter((l) => l.status === 'WARNING').length;
  const financialEvents = logs.filter((l) => Number(l.financialImpact || 0) > 0);
  const totalFinancialImpact = financialEvents.reduce((s, l) => s + Number(l.financialImpact || 0), 0);

  const displayLogs = logs.slice(0, 100);

  const content = (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
        <div className="p-2.5 bg-blue-50 border border-blue-300 rounded-lg">
          <span className="text-[10px] text-blue-800 uppercase font-bold block">Total Audit Events</span>
          <span className="text-base font-black text-[#233B63] font-mono">{logs.length}</span>
        </div>
        <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg">
          <span className="text-[10px] text-emerald-800 uppercase font-bold block">Verified Success</span>
          <span className="text-base font-black text-emerald-950 font-mono">{successCount}</span>
        </div>
        <div className="p-2.5 bg-rose-50 border border-rose-300 rounded-lg">
          <span className="text-[10px] text-rose-800 uppercase font-bold block">Blocked / Warnings</span>
          <span className="text-base font-black text-rose-950 font-mono">
            {blockedCount} / {warningCount}
          </span>
        </div>
        <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-lg">
          <span className="text-[10px] text-amber-800 uppercase font-bold block">Financial Impact Logged</span>
          <span className="text-sm font-black text-amber-950 font-mono">{formatPesoAmount(totalFinancialImpact)}</span>
        </div>
        <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-lg">
          <span className="text-[10px] text-slate-600 uppercase font-bold block">Users / Archived Docs</span>
          <span className="text-base font-black text-slate-900 font-mono">
            {data.allUsers.length} / {data.uploadedDocuments.length}
          </span>
        </div>
      </div>

      <div className="border border-slate-300 rounded-lg overflow-hidden">
        <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-800">
          Immutable System Audit Trail Register (Showing {displayLogs.length} of {logs.length} Entries)
        </div>
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-50 border-b border-slate-300 text-slate-800 font-bold uppercase text-[10px]">
            <tr>
              <th className="p-2 border-r border-slate-200">Timestamp</th>
              <th className="p-2 border-r border-slate-200">Official &amp; Role</th>
              <th className="p-2 border-r border-slate-200">Module</th>
              <th className="p-2 border-r border-slate-200">Action &amp; Reference</th>
              <th className="p-2 border-r border-slate-200">Details</th>
              <th className="p-2 border-r border-slate-200 text-right">Financial Impact</th>
              <th className="p-2 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {displayLogs.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-5 text-center text-slate-500 italic">
                  No audit trail entries recorded for this reporting period.
                </td>
              </tr>
            ) : (
              displayLogs.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50">
                  <td className="p-2 border-r border-slate-200 whitespace-nowrap font-mono text-[10px] text-slate-600">
                    {formatPrintDate(l.timestamp)}
                  </td>
                  <td className="p-2 border-r border-slate-200">
                    <div className="font-semibold text-slate-900">{l.userName}</div>
                    <div className="text-[10px] text-slate-500 uppercase">{String(l.userRole).replace(/_/g, ' ')}</div>
                  </td>
                  <td className="p-2 border-r border-slate-200 text-slate-700">{l.module}</td>
                  <td className="p-2 border-r border-slate-200">
                    <div className="font-semibold text-slate-900">{l.action}</div>
                    <div className="text-[10px] font-mono text-slate-500">{l.recordReference}</div>
                  </td>
                  <td className="p-2 border-r border-slate-200 text-slate-700">{l.details}</td>
                  <td className="p-2 border-r border-slate-200 text-right font-mono">
                    {l.financialImpact ? formatPesoAmount(l.financialImpact) : '—'}
                  </td>
                  <td className="p-2 text-right text-[10px] font-bold uppercase">{l.status}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <p className="text-[10px] text-slate-500 italic">
        Generated for internal audit inspection and statutory compliance pursuant to {meta.legalBasis}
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
    csvHeaders: ['Timestamp', 'Official', 'Role', 'Module', 'Action', 'Record Reference', 'Details', 'Financial Impact (PHP)', 'Status'],
    csvRows: logs.map((l) => [
      l.timestamp,
      l.userName,
      l.userRole,
      l.module,
      l.action,
      l.recordReference,
      l.details,
      l.financialImpact ?? '',
      l.status,
    ]),
    csvSlug: 'coa_internal_control_audit_trail',
  };
}
