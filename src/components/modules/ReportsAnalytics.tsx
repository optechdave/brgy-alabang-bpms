import React, { useMemo, useState } from 'react';
import {
  Printer,
  Download,
  Search,
  FileText,
  Calendar,
  Database,
  ShieldCheck,
  Scale,
  Landmark,
  Briefcase,
  Users,
  HeartPulse,
  CheckCircle2,
} from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import { resolveOfficialSignatories, sanitizePrintFilename } from '../../lib/printHelpers.ts';
import {
  OFFICIAL_REPORT_CATALOG,
  REPORT_CATEGORIES,
  downloadCsvFile,
  resolvePeriodRange,
  type BPMSReportDataset,
  type BuiltOfficialReport,
  type OfficialReportId,
  type PeriodPreset,
  type ReportCategoryId,
} from '../../lib/reports/reportTypesAndData.ts';
import { buildCoaFinancialReport } from '../../lib/reports/coaFinancialReports.tsx';
import { buildBarangayGovernanceReport } from '../../lib/reports/barangayGovernanceReports.tsx';

const COA_FINANCIAL_IDS = new Set<OfficialReportId>([
  'coa_rcd',
  'coa_rci',
  'coa_saaob',
  'dilg_aip',
  'dilg_bfdp',
  'gppb_pmr',
  'coa_infra',
]);

function buildSelectedReport(id: OfficialReportId, dataset: BPMSReportDataset): BuiltOfficialReport {
  if (COA_FINANCIAL_IDS.has(id)) {
    return buildCoaFinancialReport(
      id as 'coa_rcd' | 'coa_rci' | 'coa_saaob' | 'dilg_aip' | 'dilg_bfdp' | 'gppb_pmr' | 'coa_infra',
      dataset
    );
  }
  return buildBarangayGovernanceReport(
    id as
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
    dataset
  );
}

const getAuthorityBadgeClass = (authority: string): string => {
  if (authority.startsWith('COA')) return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  if (authority.startsWith('GPPB')) return 'bg-indigo-50 text-indigo-800 border-indigo-200';
  if (authority.startsWith('DILG')) return 'bg-blue-50 text-blue-800 border-blue-200';
  if (authority.startsWith('DOH')) return 'bg-teal-50 text-teal-800 border-teal-200';
  if (authority.startsWith('NDRRMC')) return 'bg-amber-50 text-amber-800 border-amber-200';
  return 'bg-slate-100 text-slate-700 border-slate-200';
};

const getCategoryIcon = (category: ReportCategoryId) => {
  switch (category) {
    case 'coa_financial':
      return Landmark;
    case 'procurement_infra':
      return Briefcase;
    case 'population_economy':
      return Users;
    case 'justice_legislation':
      return Scale;
    case 'social_health_drrm':
      return HeartPulse;
    default:
      return FileText;
  }
};

export const ReportsAnalytics: React.FC = () => {
  const {
    residents,
    households,
    serviceRequests,
    businesses,
    blotter,
    luponCases,
    legislation,
    ppas,
    purchaseRequests,
    rfqs,
    bacResolutions,
    vouchers,
    projects,
    dispatches,
    evacuationCenters,
    reliefDistributions,
    healthPrograms,
    healthConsultations,
    socialPrograms,
    ayudaBeneficiaries,
    auditLogs,
    uploadedDocuments,
    currentTenant,
    currentUser,
    allUsers,
    openPrintPreview,
    canPrintRecords,
  } = useBPMS();

  const fiscalYear = currentTenant.budgetYear || new Date().getFullYear();

  const [selectedCategory, setSelectedCategory] = useState<ReportCategoryId>('all');
  const [selectedReportId, setSelectedReportId] = useState<OfficialReportId>('coa_rcd');
  const [searchQuery, setSearchQuery] = useState('');
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('all');
  const [customStartDate, setCustomStartDate] = useState(`${fiscalYear}-01-01`);
  const [customEndDate, setCustomEndDate] = useState(`${fiscalYear}-12-31`);

  const signatories = useMemo(
    () => resolveOfficialSignatories(currentTenant, allUsers, currentUser),
    [currentTenant, allUsers, currentUser]
  );

  const periodRange = useMemo(
    () => resolvePeriodRange(periodPreset, fiscalYear, customStartDate, customEndDate),
    [periodPreset, fiscalYear, customStartDate, customEndDate]
  );

  const dataset: BPMSReportDataset = useMemo(
    () => ({
      currentTenant,
      currentUser,
      allUsers,
      signatories,
      fiscalYear,
      period: periodRange,
      residents,
      households,
      serviceRequests,
      businesses,
      blotter,
      luponCases,
      legislation,
      ppas,
      purchaseRequests,
      rfqs,
      bacResolutions,
      vouchers,
      projects,
      dispatches,
      evacuationCenters,
      reliefDistributions,
      healthPrograms,
      healthConsultations,
      socialPrograms,
      ayudaBeneficiaries,
      auditLogs,
      uploadedDocuments,
    }),
    [
      currentTenant,
      currentUser,
      allUsers,
      signatories,
      fiscalYear,
      periodRange,
      residents,
      households,
      serviceRequests,
      businesses,
      blotter,
      luponCases,
      legislation,
      ppas,
      purchaseRequests,
      rfqs,
      bacResolutions,
      vouchers,
      projects,
      dispatches,
      evacuationCenters,
      reliefDistributions,
      healthPrograms,
      healthConsultations,
      socialPrograms,
      ayudaBeneficiaries,
      auditLogs,
      uploadedDocuments,
    ]
  );

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return OFFICIAL_REPORT_CATALOG.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.shortTitle.toLowerCase().includes(q) ||
        item.codePrefix.toLowerCase().includes(q) ||
        item.authority.toLowerCase().includes(q) ||
        item.standardRef.toLowerCase().includes(q) ||
        item.legalBasis.toLowerCase().includes(q)
      );
    });
  }, [selectedCategory, searchQuery]);

  const activeMeta = useMemo(
    () => OFFICIAL_REPORT_CATALOG.find((m) => m.id === selectedReportId) || OFFICIAL_REPORT_CATALOG[0],
    [selectedReportId]
  );

  const builtActiveReport = useMemo(
    () => buildSelectedReport(activeMeta.id, dataset),
    [activeMeta.id, dataset]
  );

  const handlePrintById = (id: OfficialReportId) => {
    const built = id === activeMeta.id ? builtActiveReport : buildSelectedReport(id, dataset);
    openPrintPreview(built.printConfig);
  };

  const handleExportActiveCsv = () => {
    const barangaySlug = sanitizePrintFilename(currentTenant.name || 'barangay').toLowerCase();
    const filename = `${barangaySlug}_${builtActiveReport.csvSlug}_${fiscalYear}.csv`;
    downloadCsvFile(filename, builtActiveReport.csvHeaders, builtActiveReport.csvRows);
  };

  const categoryCounts = useMemo(() => {
    const counts: Record<ReportCategoryId, number> = {
      all: OFFICIAL_REPORT_CATALOG.length,
      coa_financial: 0,
      procurement_infra: 0,
      population_economy: 0,
      justice_legislation: 0,
      social_health_drrm: 0,
    };
    OFFICIAL_REPORT_CATALOG.forEach((m) => {
      counts[m.category] += 1;
    });
    return counts;
  }, []);

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-white p-4 lg:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-blue-700">
                Official COA, DILG, DBM, GPPB &amp; Philippine Barangay Statutory Returns
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-800">
                <Database className="w-3 h-3" /> 100% Live Database
              </span>
            </div>
            <h2 className="text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5">
              Reports &amp; Executive Analytics Center
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {OFFICIAL_REPORT_CATALOG.length} print-ready statutory reports compiled strictly from your barangay database records.
            </p>
          </div>

          {/* Reporting Period Selector */}
          <div className="flex flex-wrap items-center gap-2 no-print">
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="text-[11px] font-semibold text-slate-600 hidden sm:inline">Period:</span>
              <select
                aria-label="Reporting Period"
                value={periodPreset}
                onChange={(e) => setPeriodPreset(e.target.value as PeriodPreset)}
                className="bg-transparent text-xs font-bold text-[#233B63] focus:outline-none cursor-pointer"
              >
                <option value="all">All Recorded Data (Cumulative)</option>
                <option value="fy">Full Fiscal Year {fiscalYear}</option>
                <option value="q1">Q1 CY {fiscalYear} (Jan – Mar)</option>
                <option value="q2">Q2 CY {fiscalYear} (Apr – Jun)</option>
                <option value="q3">Q3 CY {fiscalYear} (Jul – Sep)</option>
                <option value="q4">Q4 CY {fiscalYear} (Oct – Dec)</option>
                <option value="custom">Custom Date Range</option>
              </select>
            </div>

            {periodPreset === 'custom' && (
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1 text-xs">
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="bg-transparent text-xs font-mono text-slate-800 focus:outline-none"
                  aria-label="Start Date"
                />
                <span className="text-slate-400">to</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="bg-transparent text-xs font-mono text-slate-800 focus:outline-none"
                  aria-label="End Date"
                />
              </div>
            )}
          </div>
        </div>

        {/* Category Filter Tabs + Search */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            {REPORT_CATEGORIES.map((cat) => {
              const Icon = getCategoryIcon(cat.id);
              const isActive = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border ${
                    isActive
                      ? 'bg-[#233B63] text-white border-[#233B63] shadow-xs'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{cat.shortLabel}</span>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.2 rounded-md ${
                      isActive ? 'bg-white/20 text-white' : 'bg-white text-slate-500 border border-slate-200'
                    }`}
                  >
                    {categoryCounts[cat.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full xl:w-72 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search COA, RCD, SAAOB, RBI, KP..."
              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
          </div>
        </div>
      </div>

      {/* Main Two-Pane Report Catalog + Live Preview Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Directory: Official Statutory Reports List */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
            <span className="text-xs font-bold text-[#233B63] uppercase tracking-wide">
              Official Report Directory
            </span>
            <span className="text-[11px] font-mono text-slate-500">
              {filteredCatalog.length} {filteredCatalog.length === 1 ? 'report' : 'reports'}
            </span>
          </div>

          <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
            {filteredCatalog.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No statutory reports match "{searchQuery}". Clear your search or switch category.
              </div>
            ) : (
              filteredCatalog.map((item) => {
                const isSelected = item.id === activeMeta.id;
                const recordCount = item.getRecordCount(dataset);
                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedReportId(item.id)}
                    className={`p-3.5 transition-colors cursor-pointer group ${
                      isSelected
                        ? 'bg-blue-50/80 border-l-4 border-l-[#233B63]'
                        : 'hover:bg-slate-50 border-l-4 border-l-transparent'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${getAuthorityBadgeClass(
                              item.authority
                            )}`}
                          >
                            {item.authority}
                          </span>
                          <span className="text-[10px] font-mono font-semibold text-slate-500">
                            {item.codePrefix}-{fiscalYear}
                          </span>
                        </div>
                        <h3
                          className={`text-xs font-bold leading-snug ${
                            isSelected ? 'text-[#233B63]' : 'text-slate-800 group-hover:text-[#233B63]'
                          }`}
                        >
                          {item.shortTitle}
                        </h3>
                        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{item.standardRef}</p>
                        <div className="flex items-center gap-2 mt-1.5 text-[10px] text-slate-500">
                          <span className="font-mono font-semibold text-slate-700">
                            {recordCount} {recordCount === 1 ? 'record' : 'records'}
                          </span>
                          <span>·</span>
                          <span>{item.frequency}</span>
                        </div>
                      </div>

                      {canPrintRecords && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedReportId(item.id);
                            handlePrintById(item.id);
                          }}
                          title={`Open Print Preview for ${item.shortTitle}`}
                          aria-label={`Print ${item.shortTitle}`}
                          className={`p-2 rounded-lg border shrink-0 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#233B63] text-white border-[#233B63] hover:bg-[#1a2d4c]'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-[#233B63] hover:text-white hover:border-[#233B63]'
                          }`}
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Panel: Selected Report Metadata, Actions & Live Database Preview */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          {/* Selected Report Header & Actions */}
          <div className="p-4 lg:p-5 border-b border-slate-200 bg-slate-50/70 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${getAuthorityBadgeClass(
                      activeMeta.authority
                    )}`}
                  >
                    {activeMeta.authority} COMPLIANT
                  </span>
                  <span className="text-[11px] font-mono font-bold text-[#233B63]">
                    {activeMeta.codePrefix}-{fiscalYear}
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium">
                    · {activeMeta.defaultOrientation === 'landscape' ? 'Landscape A4' : 'Portrait A4'}
                  </span>
                </div>
                <h3 className="text-base lg:text-lg font-extrabold text-[#233B63] leading-tight">
                  {activeMeta.title}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">{activeMeta.subtitle}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
                <button
                  type="button"
                  onClick={handleExportActiveCsv}
                  className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
                {canPrintRecords && (
                  <button
                    type="button"
                    onClick={() => handlePrintById(activeMeta.id)}
                    className="px-4 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print / Save Official PDF
                  </button>
                )}
              </div>
            </div>

            {/* Legal Basis, Data Sources & Signatory Summary */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px] pt-2 border-t border-slate-200/80">
              <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-slate-500">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" /> Statutory &amp; COA Basis
                </div>
                <p className="text-slate-700 mt-1 leading-relaxed">{activeMeta.legalBasis}</p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-2.5 space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-slate-500">
                  <CheckCircle2 className="w-3.5 h-3.5 text-blue-700" /> Live Database Sources &amp; Coverage
                </div>
                <div className="text-slate-700">
                  <strong className="text-slate-800">Tables:</strong> {activeMeta.dataSources.join(', ')}
                </div>
                <div className="text-slate-700">
                  <strong className="text-slate-800">Coverage:</strong> {periodRange.label}
                </div>
                <div className="text-slate-600 text-[10px]">
                  Signatories: <strong>{builtActiveReport.printConfig.preparedBy?.name}</strong> ·{' '}
                  <strong>{builtActiveReport.printConfig.certifiedBy?.name}</strong> ·{' '}
                  <strong>{builtActiveReport.printConfig.approvedBy?.name}</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Live On-Screen Database Preview of the Official Report */}
          <div className="p-4 lg:p-6 overflow-x-auto">
            <div className="min-w-[540px]">{builtActiveReport.previewContent}</div>
          </div>
        </div>
      </div>
    </div>
  );
};
