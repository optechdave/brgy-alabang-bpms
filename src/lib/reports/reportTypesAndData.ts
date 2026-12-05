import type React from 'react';
import type {
  TenantBarangay,
  UserAccount,
  Resident,
  Household,
  ServiceRequest,
  BusinessRecord,
  BlotterIncident,
  LuponCase,
  LegislativeMeasure,
  BudgetPPA,
  PurchaseRequest,
  RequestForQuotation,
  BacResolution,
  DisbursementVoucher,
  ProjectRecord,
  TanodDispatch,
  EvacuationCenter,
  ReliefDistribution,
  HealthProgram,
  HealthConsultation,
  SocialProgram,
  AyudaBeneficiary,
  AuditLog,
  PrintReportConfig,
} from '../../types/bpms.ts';
import type { UploadedDocumentRecord } from '../localDb.ts';
import type { ResolvedOfficialSignatories } from '../printHelpers.ts';

export type ReportCategoryId =
  | 'all'
  | 'coa_financial'
  | 'procurement_infra'
  | 'population_economy'
  | 'justice_legislation'
  | 'social_health_drrm';

export type OfficialReportId =
  | 'coa_rcd'
  | 'coa_rci'
  | 'coa_saaob'
  | 'dilg_aip'
  | 'dilg_bfdp'
  | 'gppb_pmr'
  | 'coa_infra'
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
  | 'coa_audit';

export type PeriodPreset = 'all' | 'fy' | 'q1' | 'q2' | 'q3' | 'q4' | 'custom';

export interface ReportPeriodRange {
  preset: PeriodPreset;
  year: number;
  startDate: string | null; // YYYY-MM-DD
  endDate: string | null; // YYYY-MM-DD
  label: string;
}

export interface BPMSReportDataset {
  currentTenant: TenantBarangay;
  currentUser: UserAccount;
  allUsers: UserAccount[];
  signatories: ResolvedOfficialSignatories;
  fiscalYear: number;
  period: ReportPeriodRange;
  residents: Resident[];
  households: Household[];
  serviceRequests: ServiceRequest[];
  businesses: BusinessRecord[];
  blotter: BlotterIncident[];
  luponCases: LuponCase[];
  legislation: LegislativeMeasure[];
  ppas: BudgetPPA[];
  purchaseRequests: PurchaseRequest[];
  rfqs: RequestForQuotation[];
  bacResolutions: BacResolution[];
  vouchers: DisbursementVoucher[];
  projects: ProjectRecord[];
  dispatches: TanodDispatch[];
  evacuationCenters: EvacuationCenter[];
  reliefDistributions: ReliefDistribution[];
  healthPrograms: HealthProgram[];
  healthConsultations: HealthConsultation[];
  socialPrograms: SocialProgram[];
  ayudaBeneficiaries: AyudaBeneficiary[];
  auditLogs: AuditLog[];
  uploadedDocuments: UploadedDocumentRecord[];
}

export interface OfficialReportMeta {
  id: OfficialReportId;
  category: Exclude<ReportCategoryId, 'all'>;
  title: string;
  shortTitle: string;
  subtitle: string;
  codePrefix: string;
  authority: 'COA' | 'COA / DBM' | 'DILG' | 'DILG / DBM' | 'GPPB / COA' | 'BPLO / LGU' | 'COA / DSWD' | 'DOH' | 'NDRRMC / COA';
  standardRef: string;
  legalBasis: string;
  frequency: string;
  defaultOrientation: 'portrait' | 'landscape';
  dataSources: string[];
  getRecordCount: (data: BPMSReportDataset) => number;
}

export interface BuiltOfficialReport {
  printConfig: PrintReportConfig;
  previewContent: React.ReactNode;
  csvHeaders: string[];
  csvRows: Array<Array<string | number | boolean | null | undefined>>;
  csvSlug: string;
}

export const REPORT_CATEGORIES: Array<{
  id: ReportCategoryId;
  label: string;
  shortLabel: string;
}> = [
  { id: 'all', label: 'All Statutory Reports', shortLabel: 'All Reports' },
  { id: 'coa_financial', label: 'COA Financial & Budget', shortLabel: 'COA Finance' },
  { id: 'procurement_infra', label: 'Procurement & Infra', shortLabel: 'BAC & Infra' },
  { id: 'population_economy', label: 'RBI, Frontline & Business', shortLabel: 'RBI & Economy' },
  { id: 'justice_legislation', label: 'KP Justice, BPOC & Council', shortLabel: 'Justice & SB' },
  { id: 'social_health_drrm', label: 'Ayuda, Health, DRRM & Audit', shortLabel: 'Social & DRRM' },
];

export function resolvePeriodRange(
  preset: PeriodPreset,
  year: number,
  customStart?: string,
  customEnd?: string
): ReportPeriodRange {
  switch (preset) {
    case 'fy':
      return {
        preset,
        year,
        startDate: `${year}-01-01`,
        endDate: `${year}-12-31`,
        label: `Fiscal Year ${year} (Jan 1 – Dec 31, ${year})`,
      };
    case 'q1':
      return {
        preset,
        year,
        startDate: `${year}-01-01`,
        endDate: `${year}-03-31`,
        label: `Q1 CY ${year} (January – March ${year})`,
      };
    case 'q2':
      return {
        preset,
        year,
        startDate: `${year}-04-01`,
        endDate: `${year}-06-30`,
        label: `Q2 CY ${year} (April – June ${year})`,
      };
    case 'q3':
      return {
        preset,
        year,
        startDate: `${year}-07-01`,
        endDate: `${year}-09-30`,
        label: `Q3 CY ${year} (July – September ${year})`,
      };
    case 'q4':
      return {
        preset,
        year,
        startDate: `${year}-10-01`,
        endDate: `${year}-12-31`,
        label: `Q4 CY ${year} (October – December ${year})`,
      };
    case 'custom': {
      const s = customStart?.trim() || null;
      const e = customEnd?.trim() || null;
      const label =
        s && e
          ? `${s} to ${e}`
          : s
          ? `From ${s}`
          : e
          ? `Up to ${e}`
          : `All Recorded Transactions (FY ${year})`;
      return { preset, year, startDate: s, endDate: e, label };
    }
    case 'all':
    default:
      return {
        preset: 'all',
        year,
        startDate: null,
        endDate: null,
        label: `Cumulative / All Recorded Data (FY ${year})`,
      };
  }
}

export function extractYmd(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  const ymd = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  if (ymd) return ymd[1];
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isDateInPeriod(rawDate: string | undefined | null, period: ReportPeriodRange): boolean {
  if (!period.startDate && !period.endDate) return true;
  const ymd = extractYmd(rawDate);
  if (!ymd) return false;
  if (period.startDate && ymd < period.startDate) return false;
  if (period.endDate && ymd > period.endDate) return false;
  return true;
}

export function filterByPeriod<T>(
  items: T[],
  period: ReportPeriodRange,
  getDate: (item: T) => string | undefined | null
): T[] {
  if (!period.startDate && !period.endDate) return items;
  return items.filter((item) => isDateInPeriod(getDate(item), period));
}

export function computeAgeYears(birthDate?: string | null): number | null {
  const ymd = extractYmd(birthDate);
  if (!ymd) return null;
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return null;
  const today = new Date();
  let age = today.getFullYear() - y;
  const monthDiff = today.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age--;
  }
  return age >= 0 && age <= 130 ? age : null;
}

export function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const CERTIFICATE_LABELS: Record<string, { label: string; standardFee: number }> = {
  barangay_clearance: { label: 'Barangay Clearance', standardFee: 100 },
  certificate_of_residency: { label: 'Certificate of Residency', standardFee: 50 },
  certificate_of_indigency: { label: 'Certificate of Indigency', standardFee: 0 },
  first_time_jobseeker: { label: 'First-Time Jobseeker Certification (RA 11261)', standardFee: 0 },
  business_clearance: { label: 'Barangay Business Clearance', standardFee: 500 },
  barangay_endorsement: { label: 'Official Barangay Endorsement', standardFee: 50 },
  good_moral: { label: 'Certificate of Good Moral Character', standardFee: 50 },
};

export const OFFICIAL_REPORT_CATALOG: OfficialReportMeta[] = [
  // 1. COA Financial & Budget
  {
    id: 'coa_rcd',
    category: 'coa_financial',
    title: 'Report of Collections and Deposits (RCD)',
    shortTitle: 'Report of Collections & Deposits (RCD)',
    subtitle: 'Official Receipt (OR) Register, Local Fee Collections, and Statutory Fee Waivers',
    codePrefix: 'COA-MFMB-RCD',
    authority: 'COA',
    standardRef: 'COA Circular 2015-011 · MFMB Annex 7',
    legalBasis: 'COA Circular No. 2015-011 (Manual on Financial Management for Barangays), Sec. 152 & 334 of RA 7160, and BLGF SRE Guidelines.',
    frequency: 'Monthly / Quarterly / Annual',
    defaultOrientation: 'landscape',
    dataSources: ['Frontline Service Requests', 'Official Receipts'],
    getRecordCount: (d) =>
      filterByPeriod(d.serviceRequests, d.period, (r) => r.paymentDate || r.dateIssued || r.dateRequested).filter(
        (r) => Boolean(r.receiptNumber) || r.isExempted
      ).length,
  },
  {
    id: 'coa_rci',
    category: 'coa_financial',
    title: 'Report of Checks Issued & Disbursement Register (RCI)',
    shortTitle: 'Checks Issued & Disbursement Register (RCI)',
    subtitle: 'Chronological Check Disbursements, Voucher Certifications, and Liquidation Tracking',
    codePrefix: 'COA-MFMB-RCI',
    authority: 'COA',
    standardRef: 'COA Circular 2015-011 · MFMB Annex 13 & 15',
    legalBasis: 'COA Circular No. 2015-011 (MFMB — Report of Checks Issued & Cashbook Register) and Section 344 of RA 7160.',
    frequency: 'Monthly / Quarterly / Annual',
    defaultOrientation: 'landscape',
    dataSources: ['Treasury Disbursement Vouchers'],
    getRecordCount: (d) =>
      filterByPeriod(d.vouchers, d.period, (v) => v.dateReleased || v.dateApproved || v.datePrepared).length,
  },
  {
    id: 'coa_saaob',
    category: 'coa_financial',
    title: 'Statement of Appropriations, Allotments, Obligations & Balances (SAAOB)',
    shortTitle: 'SAAOB (Budget & Obligations Statement)',
    subtitle: 'Statutory Fund Ceilings, PPA Appropriations, Obligations, Disbursements, and Unobligated Balances',
    codePrefix: 'COA-DBM-SAAOB',
    authority: 'COA / DBM',
    standardRef: 'COA Circular 2015-011 · DBM BOM Annex 18',
    legalBasis: 'DBM Budget Operations Manual (BOM) for Barangays, COA Circular No. 2015-011, and Sections 331–336 of RA 7160.',
    frequency: 'Quarterly / Annual',
    defaultOrientation: 'landscape',
    dataSources: ['Barangay Budget Settings', 'Plans & Budget PPAs', 'Disbursement Vouchers'],
    getRecordCount: (d) => d.ppas.length,
  },
  {
    id: 'dilg_aip',
    category: 'coa_financial',
    title: 'Annual Investment Program (AIP) & Mandatory Statutory Funds Utilization',
    shortTitle: 'AIP & Statutory Funds Utilization',
    subtitle: 'Compliance Monitoring for 20% DF, 5% BDRRMF, 10% SK, 5% GAD, 1% BCPC, and General Fund PPAs',
    codePrefix: 'DILG-DBM-AIP',
    authority: 'DILG / DBM',
    standardRef: 'DILG-DBM-NEDA JMC · Sec. 287 RA 7160',
    legalBasis: 'DILG-DBM-NEDA Joint Memorandum Circular on AIP & Mandatory Statutory Allocations (20% DF, 5% BDRRMF, 10% SK, 5% GAD, 1% BCPC).',
    frequency: 'Quarterly / Annual',
    defaultOrientation: 'landscape',
    dataSources: ['Plans & Budget PPAs', 'Projects & Infrastructure', 'Barangay Budget Settings'],
    getRecordCount: (d) => d.ppas.length,
  },
  {
    id: 'dilg_bfdp',
    category: 'coa_financial',
    title: 'Barangay Full Disclosure Policy (BFDP) Financial & Governance Summary',
    shortTitle: 'Full Disclosure Policy (BFDP) Board',
    subtitle: 'Consolidated Public Transparency Posting: Budget, Collections, Expenditures, 20% DF, Procurement & Ordinances',
    codePrefix: 'DILG-BFDP-POST',
    authority: 'DILG',
    standardRef: 'DILG MC 2014-81 · Full Disclosure Policy',
    legalBasis: 'DILG Memorandum Circular No. 2014-81 (Guidelines on Barangay Full Disclosure Policy Posting Requirements).',
    frequency: 'Quarterly / Annual',
    defaultOrientation: 'portrait',
    dataSources: ['Budget & PPAs', 'Treasury Vouchers', 'Frontline Revenue', 'Procurement BAC', 'Projects', 'Legislation'],
    getRecordCount: (d) => d.ppas.length + d.vouchers.length + d.projects.length + d.legislation.length,
  },

  // 2. Procurement & Infrastructure
  {
    id: 'gppb_pmr',
    category: 'procurement_infra',
    title: 'Procurement Monitoring Report (PMR) & BAC Awards Registry',
    shortTitle: 'Procurement Monitoring Report (PMR)',
    subtitle: 'Purchase Requests, Approved Budget for the Contract (ABC), RFQs, BAC Resolutions, Awards & Savings',
    codePrefix: 'GPPB-BAC-PMR',
    authority: 'GPPB / COA',
    standardRef: 'RA 9184 Revised IRR · GPPB PMR Format',
    legalBasis: 'Republic Act No. 9184 (Government Procurement Reform Act), Revised IRR Sec. 12.2, and COA Circular No. 2009-001.',
    frequency: 'Semestral / Annual',
    defaultOrientation: 'landscape',
    dataSources: ['Purchase Requests', 'Requests for Quotation (RFQs)', 'BAC Resolutions'],
    getRecordCount: (d) =>
      filterByPeriod(d.purchaseRequests, d.period, (pr) => pr.dateCreated).length +
      filterByPeriod(d.bacResolutions, d.period, (b) => b.dateAdopted).length,
  },
  {
    id: 'coa_infra',
    category: 'procurement_infra',
    title: 'Barangay Infrastructure & Development Projects Monitoring Report',
    shortTitle: 'Infrastructure Projects Monitoring',
    subtitle: 'Physical Accomplishment, Contract Cost, Linked AIP Fund Source, and Project Inspection Status',
    codePrefix: 'COA-DILG-INFRA',
    authority: 'COA',
    standardRef: 'COA Circular 2013-004 · Project Publicity',
    legalBasis: 'COA Circular No. 2013-004 (Information and Publicity on Programs/Projects/Activities of Government Agencies) & Sec. 287 RA 7160.',
    frequency: 'Quarterly / Annual',
    defaultOrientation: 'landscape',
    dataSources: ['Projects & Infrastructure', 'Plans & Budget PPAs'],
    getRecordCount: (d) => d.projects.length,
  },

  // 3. Demographics, Frontline & Economy
  {
    id: 'dilg_rbi',
    category: 'population_economy',
    title: 'Registry of Barangay Inhabitants (RBI) & Socio-Demographic Statistical Return',
    shortTitle: 'RBI Population & Demographics Return',
    subtitle: 'Population Census, Age Brackets, Sectoral Vulnerability Profiles, Voter Base & Purok Distribution',
    codePrefix: 'DILG-RBI-STAT',
    authority: 'DILG',
    standardRef: 'DILG MC 2008-144 · RBI Form A & B',
    legalBasis: 'Section 394(d)(6) of RA 7160 and DILG Memorandum Circular No. 2008-144 (Registry of Barangay Inhabitants).',
    frequency: 'Semestral / Annual',
    defaultOrientation: 'landscape',
    dataSources: ['Resident Profiling (RBI)', 'Household Registry'],
    getRecordCount: (d) => d.residents.length,
  },
  {
    id: 'dilg_cbms',
    category: 'population_economy',
    title: 'Household Census, Housing Tenure & Basic Utilities Profile',
    shortTitle: 'Household Census & Basic Utilities',
    subtitle: 'Household Composition, Housing Tenure, Water & Sanitation Access, Electricity, and Vulnerability Tags',
    codePrefix: 'DILG-CBMS-HH',
    authority: 'DILG',
    standardRef: 'RA 11315 (CBMS) · DILG Household Profile',
    legalBasis: 'Republic Act No. 11315 (Community-Based Monitoring System Act) and DILG Barangay Household Profiling Standards.',
    frequency: 'Annual',
    defaultOrientation: 'landscape',
    dataSources: ['Household & Census Registry', 'Resident Profiling (RBI)'],
    getRecordCount: (d) => d.households.length,
  },
  {
    id: 'dilg_frontline',
    category: 'population_economy',
    title: 'Frontline Clearances, Certifications & RA 11261 Fee Waiver Compliance Report',
    shortTitle: 'Frontline Services & RA 11261 Waivers',
    subtitle: 'Clearance Issuance Volume, Revenue by Certificate Type, and First-Time Jobseeker / Indigency Exemptions',
    codePrefix: 'DILG-ARTA-FRONTLINE',
    authority: 'DILG',
    standardRef: 'RA 11032 (ARTA) · RA 11261 Compliance',
    legalBasis: 'RA 11032 (Ease of Doing Business / ARTA), RA 11261 (First-Time Jobseekers Assistance Act), and Sec. 152 RA 7160.',
    frequency: 'Monthly / Quarterly / Annual',
    defaultOrientation: 'portrait',
    dataSources: ['Frontline Service Requests'],
    getRecordCount: (d) =>
      filterByPeriod(d.serviceRequests, d.period, (r) => r.dateIssued || r.dateRequested).length,
  },
  {
    id: 'bplo_business',
    category: 'population_economy',
    title: 'Registry of Barangay Business Establishments & Clearance Renewals',
    shortTitle: 'Business Establishments & Permits',
    subtitle: 'Active Establishments, Nature of Business, Declared Capital & Gross Sales, and Clearance Validity',
    codePrefix: 'LGU-BPLO-BIZ',
    authority: 'BPLO / LGU',
    standardRef: 'Sec. 152(c) RA 7160 · BPLO Clearance List',
    legalBasis: 'Section 152(c) of RA 7160 (Barangay Business Clearance Authority) and Joint DILG-DTI-DICT Circular on Business Permits.',
    frequency: 'Quarterly / Annual',
    defaultOrientation: 'landscape',
    dataSources: ['Business Permits & Establishments'],
    getRecordCount: (d) => d.businesses.length,
  },

  // 4. Justice, Peace & Legislation
  {
    id: 'dilg_kp',
    category: 'justice_legislation',
    title: 'Katarungang Pambarangay (KP) Case Disposition & Lupon Compliance Report',
    shortTitle: 'Katarungang Pambarangay (Lupon) Report',
    subtitle: 'Lupon Tagapamayapa Dockets, Mediation & Pangkat Conciliation, Amicable Settlements & KP Form 20 CFAs',
    codePrefix: 'DILG-KP-LUPON',
    authority: 'DILG',
    standardRef: 'RA 7160 Ch. 7 · DILG KP Monitoring Form',
    legalBasis: 'Chapter 7, Book III of RA 7160 (Katarungang Pambarangay Law) and Supreme Court Administrative Circular No. 14-93.',
    frequency: 'Monthly / Quarterly / Annual',
    defaultOrientation: 'landscape',
    dataSources: ['Lupon / Katarungang Pambarangay Cases'],
    getRecordCount: (d) => filterByPeriod(d.luponCases, d.period, (c) => c.dateFiled).length,
  },
  {
    id: 'dilg_bpoc',
    category: 'justice_legislation',
    title: 'Barangay Blotter, Incident Log & Tanod Peace & Order Operations (BPOC)',
    shortTitle: 'Blotter & Tanod Peace & Order (BPOC)',
    subtitle: 'Incident Classification Summary, Blotter Dispositions, and Barangay Tanod Patrol Dispatch Operations',
    codePrefix: 'DILG-BPOC-OPS',
    authority: 'DILG',
    standardRef: 'DILG BPOC Guidelines · Sec. 389 RA 7160',
    legalBasis: 'DILG Memorandum Circular on Barangay Peace and Order Committee (BPOC) Reporting and Section 389 of RA 7160.',
    frequency: 'Monthly / Quarterly',
    defaultOrientation: 'landscape',
    dataSources: ['Blotter & Incidents', 'Peace & Order / Tanod Dispatches'],
    getRecordCount: (d) =>
      filterByPeriod(d.blotter, d.period, (b) => b.dateTimeReported || b.incidentDateTime).length +
      filterByPeriod(d.dispatches, d.period, (t) => t.dateTime).length,
  },
  {
    id: 'dilg_legislation',
    category: 'justice_legislation',
    title: 'Sangguniang Barangay Legislative Performance & Transmittal Report',
    shortTitle: 'Sanggunian Ordinances & Resolutions',
    subtitle: 'Enacted Barangay Ordinances, Resolutions, Council Voting Tallies, and City/Municipal Council Transmittals',
    codePrefix: 'DILG-SB-LEG',
    authority: 'DILG',
    standardRef: 'Sec. 56 & 391 RA 7160 · SB Legislative Log',
    legalBasis: 'Sections 56 and 391 of RA 7160 (Review of Barangay Ordinances by Sangguniang Panlungsod / Sangguniang Bayan).',
    frequency: 'Quarterly / Annual',
    defaultOrientation: 'landscape',
    dataSources: ['Sanggunian & Legislative Measures'],
    getRecordCount: (d) =>
      filterByPeriod(d.legislation, d.period, (m) => m.dateEnacted || m.dateProposed).length,
  },

  // 5. Social, Health, DRRM & Audit
  {
    id: 'coa_ayuda',
    category: 'social_health_drrm',
    title: 'Ayuda & Social Assistance Distribution & Liquidation Payroll Report',
    shortTitle: 'Ayuda & Social Assistance Payroll',
    subtitle: 'Social Protection Programs, Sectoral Disbursements, Released Beneficiaries, and COA Claim References',
    codePrefix: 'COA-DSWD-AYUDA',
    authority: 'COA / DSWD',
    standardRef: 'COA Circular 2012-001 · Assistance Payroll',
    legalBasis: 'COA Circular No. 2012-001 (Documentary Requirements for Social Assistance Disbursements & Beneficiary Payrolls).',
    frequency: 'Per Distribution / Quarterly',
    defaultOrientation: 'landscape',
    dataSources: ['Social Programs', 'Ayuda Beneficiaries Register'],
    getRecordCount: (d) =>
      filterByPeriod(d.ayudaBeneficiaries, d.period, (b) => b.dateReleased || b.dateApplied).length,
  },
  {
    id: 'doh_bhs',
    category: 'social_health_drrm',
    title: 'Barangay Health Station (BHS) Consultations & Community Health Report',
    shortTitle: 'Barangay Health Station (BHS / FHSIS)',
    subtitle: 'Patient Consultations by Service Type, RHU Referrals, Follow-ups, and Active Community Health Programs',
    codePrefix: 'DOH-FHSIS-BHS',
    authority: 'DOH',
    standardRef: 'DOH FHSIS · Barangay Health Services',
    legalBasis: 'Department of Health Field Health Services Information System (FHSIS) & Primary Health Care Barangay Reporting.',
    frequency: 'Monthly / Quarterly',
    defaultOrientation: 'landscape',
    dataSources: ['Health Consultations', 'Community Health Programs'],
    getRecordCount: (d) =>
      filterByPeriod(d.healthConsultations, d.period, (c) => c.consultationDate).length + d.healthPrograms.length,
  },
  {
    id: 'ndrrmc_bdrrm',
    category: 'social_health_drrm',
    title: 'BDRRM Evacuation Centers & Disaster Relief Accountability Report',
    shortTitle: 'BDRRM Readiness & Relief Accountability',
    subtitle: '5% BDRRMF Utilization, Evacuation Center Capacity & Occupancy, and Household Relief Distribution Log',
    codePrefix: 'NDRRMC-BDRRM',
    authority: 'NDRRMC / COA',
    standardRef: 'RA 10121 · COA Circular 2014-002 (DRRM)',
    legalBasis: 'Republic Act No. 10121 (PDRRM Act) and COA Circular No. 2014-002 (Accounting and Reporting Guidelines for DRRM Funds & Relief).',
    frequency: 'Quarterly / Post-Disaster',
    defaultOrientation: 'landscape',
    dataSources: ['Evacuation Centers', 'Relief Distributions', '5% BDRRMF PPAs'],
    getRecordCount: (d) =>
      d.evacuationCenters.length +
      filterByPeriod(d.reliefDistributions, d.period, (r) => r.distributedAt).length,
  },
  {
    id: 'coa_audit',
    category: 'social_health_drrm',
    title: 'COA Internal Control & System Audit Trail Compliance Report',
    shortTitle: 'Internal Control & Audit Trail Log',
    subtitle: 'Accountability Log of Official Actions, Blocked Compliance Hard-Stops, Financial-Impact Events & Archives',
    codePrefix: 'COA-AUDIT-LOG',
    authority: 'COA',
    standardRef: 'COA Internal Control · RA 10173 DPA',
    legalBasis: 'COA Internal Control Standards (GAAM), PD 1445 (Government Auditing Code), and RA 10173 (Data Privacy Act).',
    frequency: 'Monthly / Quarterly / Audit',
    defaultOrientation: 'landscape',
    dataSources: ['System Audit Trail', 'Official User Accounts', 'Document Repository'],
    getRecordCount: (d) => filterByPeriod(d.auditLogs, d.period, (a) => a.timestamp).length,
  },
];
