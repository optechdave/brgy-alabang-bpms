import type React from 'react';

export type BuiltInUserRole =
  | 'punong_barangay'      // Barangay Captain
  | 'barangay_secretary'   // Secretary
  | 'barangay_treasurer'   // Treasurer
  | 'barangay_kagawad'     // Council Member / Committee Chair
  | 'lupon_member'         // Lupon Tagapamayapa
  | 'desk_officer'         // Frontline / Blotter Intake
  | 'tanod_patrol'         // Peace and Order Officer
  | 'health_worker'        // BHW / Social Services
  | 'system_admin';        // Platform Admin

export type UserRole = BuiltInUserRole | (string & {});

export interface RoleDefinition {
  role: UserRole;
  shortLabel: string;
  title: string;
  description?: string;
  isBuiltIn?: boolean;
}

export interface UserAccount {
  id: string;
  tenantId: string;
  authUserId?: string;
  name: string;
  email: string;
  role: UserRole;
  designation: string;
  committee?: string;
  avatar?: string;
  hasPassword?: boolean;
}

export type ScreensaverTimeoutMinutes = 0 | 5 | 10 | 30;

export interface TenantBarangay {
  id: string;
  name: string;
  municipalityOrCity: string;
  province: string;
  region: string;
  district: string;
  postalCode: string;
  captainName: string;
  secretaryName?: string;
  treasurerName?: string;
  contactNumber: string;
  email: string;
  hallAddress: string;
  puroks: string[];
  logoUrl?: string;
  secondaryLogoUrl?: string;
  customDomain?: string;
  deploymentEnv?: string;
  databaseType?: string;
  databaseName?: string;
  databaseHost?: string;
  annualBudget?: number;
  supplementalBudget?: number;
  budgetYear?: number;
  budgetOrdinanceRef?: string;
  screensaverTimeoutMinutes?: ScreensaverTimeoutMinutes;
}

export type CivilStatus = 'Single' | 'Married' | 'Widowed' | 'Separated' | 'Divorced';
export type Gender = 'Male' | 'Female' | 'Other';
export type ResidencyStatus = 'Permanent' | 'Temporary' | 'Transferred' | 'Deceased';

export interface Resident {
  id: string;
  tenantId: string;
  recordNumber: string; // e.g., RBI-2026-001
  photoUrl?: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  suffix?: string;
  alias?: string;
  birthDate: string; // YYYY-MM-DD
  gender: Gender;
  civilStatus: CivilStatus;
  citizenship: string;
  occupation: string;
  monthlyIncome?: number;
  contactNumber: string;
  email?: string;
  purok: string;
  streetAddress: string;
  householdId: string;
  isHouseholdHead: boolean;
  relationshipToHead: string;
  residencyStatus: ResidencyStatus;
  residencyDate: string;
  isRegisteredVoter: boolean;
  voterPrecinct?: string;
  isSeniorCitizen: boolean;
  isPWD: boolean;
  is4PsBeneficiary: boolean;
  isSoloParent: boolean;
  isFirstTimeJobseeker: boolean;
  emergencyContactName: string;
  emergencyContactPhone: string;
  verifiedBy: string;
  dateRegistered: string;
  updatedAt: string;
}

export interface Household {
  id: string;
  tenantId: string;
  householdNumber: string; // e.g. HH-04-012
  headResidentId: string;
  headName: string;
  purok: string;
  address: string;
  housingType: 'Owned' | 'Rented' | 'Informal Settler' | 'Living with Relatives';
  toiletFacility: 'Water-sealed' | 'Open pit' | 'Shared' | 'None';
  waterSource: 'Piped Water' | 'Deep Well' | 'Water Refilling Station' | 'Spring';
  electricitySource: 'Direct Line' | 'Sub-meter' | 'Solar' | 'None';
  memberCount: number;
  memberResidentIds: string[];
  vulnerabilityTag?: 'Low Income' | 'Senior-headed' | 'Disaster-prone' | 'None';
  lastSurveyDate: string;
}

export type CertificateType =
  | 'barangay_clearance'
  | 'certificate_of_indigency'
  | 'certificate_of_residency'
  | 'first_time_jobseeker'
  | 'business_clearance'
  | 'barangay_endorsement'
  | 'good_moral';

export type RequestStatus =
  | 'draft'
  | 'pending_payment'
  | 'pending_approval'
  | 'approved'
  | 'issued'
  | 'rejected'
  | 'cancelled';

export interface ServiceRequest {
  id: string;
  tenantId: string;
  referenceNumber: string; // e.g. REQ-2026-0042
  certificateType: CertificateType;
  residentId: string;
  applicantName: string;
  applicantAddress: string;
  purpose: string;
  feeAmount: number;
  isExempted: boolean;
  exemptionLegalBasis?: string; // e.g., 'RA 11261 (First Time Jobseekers Act)' or 'Indigency'
  status: RequestStatus;
  receiptNumber?: string;
  paymentDate?: string;
  paymentMethod?: 'Cash' | 'Digital LGU Pay' | 'Exempted';
  cashierName?: string;
  approvedBy?: string;
  approvalDate?: string;
  rejectionReason?: string;
  documentHash?: string;
  qrVerificationCode?: string;
  dateRequested: string;
  dateIssued?: string;
  validUntil?: string;
}

export interface BusinessRecord {
  id: string;
  tenantId: string;
  businessId: string; // e.g. BIZ-2026-005
  businessName: string;
  tradeName?: string;
  ownerResidentId: string;
  ownerName: string;
  ownerContact: string;
  businessAddress: string;
  purok: string;
  lineOfBusiness: string;
  businessNature: 'Retail' | 'Services' | 'Manufacturing' | 'Food & Beverage' | 'Wholesale';
  capitalInvestment: number;
  grossSales?: number;
  permitStatus: 'Active' | 'Pending Renewal' | 'Under Inspection' | 'Suspended';
  clearanceRefNumber?: string;
  dateEstablished: string;
  lastRenewalDate: string;
  expiryDate: string;
}

export type BlotterStatus =
  | 'intake'
  | 'in_investigation'
  | 'referred_to_lupon'
  | 'settled'
  | 'referred_to_police'
  | 'closed'
  | 'dismissed';

export interface BlotterIncident {
  id: string;
  tenantId: string;
  entryNumber: string; // e.g. BLT-2026-0089
  dateTimeReported: string;
  complainantName: string;
  complainantResidentId?: string;
  complainantContact: string;
  respondentName: string;
  respondentResidentId?: string;
  respondentAddress: string;
  incidentType: 'Neighborhood Dispute' | 'Property Damage' | 'Noise Complaint' | 'Physical Altercation' | 'Boundary Conflict' | 'Other';
  incidentLocation: string;
  incidentDateTime: string;
  narrative: string;
  recordedBy: string;
  status: BlotterStatus;
  actionTaken: string;
  linkedLuponCaseId?: string;
  createdAt: string;
  updatedAt: string;
}

export type LuponCaseStage =
  | 'mediation'             // 15 days window with Punong Barangay
  | 'pangkat_conciliation'  // Conciliation panel
  | 'settled'               // Amicable settlement signed (10-day repudiation window)
  | 'repudiated'            // Settlement repudiated within 10 days
  | 'certified_to_court'    // Certificate to File Action issued (Form 20)
  | 'dismissed';

export interface LuponCase {
  id: string;
  tenantId: string;
  docketNumber: string; // e.g. KP-2026-015
  blotterId?: string;
  complainantName: string;
  complainantResidentId?: string;
  respondentName: string;
  respondentResidentId?: string;
  respondentPhotoUrl?: string;
  disputeSubject: string;
  disputeNature: string;
  dateFiled: string;
  mediatorName: string; // Punong Barangay or designated officer
  stage: LuponCaseStage;
  mediationDeadline: string; // Exactly 15 days after filing
  summonsIssuedDate?: string;
  hearingDate?: string;
  hearingVenue: string;
  settlementTerms?: string;
  settlementDate?: string;
  repudiationDeadline?: string; // 10 days after settlement
  certificateToFileActionIssued: boolean;
  certificateToFileActionDate?: string;
  notes: string;
}

export type MeasureType = 'Ordinance' | 'Resolution';
export type LegislativeStatus = 'Draft' | 'First Reading' | 'Committee Review' | 'Enacted' | 'Vetoed' | 'Transmitted';

export interface LegislativeMeasure {
  id: string;
  tenantId: string;
  type: MeasureType;
  referenceNumber: string; // e.g. ORD-2026-002 or RES-2026-014
  title: string;
  authorKagawad: string;
  committee: string;
  dateProposed: string;
  dateEnacted?: string;
  status: LegislativeStatus;
  summary: string;
  votingSummary?: {
    yesVotes: number;
    noVotes: number;
    abstainVotes: number;
  };
  transmittalDate?: string; // Transmitted to City/Municipal Council
  transmittalStatus?: 'Pending' | 'Approved by Sangguniang Bayan/Panlungsod' | 'Returned';
  documentUrl?: string;
}

export interface BudgetPPA {
  id: string;
  tenantId: string;
  ppaCode: string; // e.g. PPA-2026-01
  title: string;
  sector: 'General Public Services' | 'Social Services' | 'Economic Services' | 'Other Services';
  fundSource: '20% Development Fund' | '5% BDRRMF' | '10% SK Fund' | '5% GAD' | '1% BCPC' | 'General Fund';
  approvedBudget: number;
  obligatedAmount: number;
  disbursedAmount: number;
  year: number;
  responsibleCommittee: string;
  targetCompletionDate: string;
  status: 'Proposed' | 'Approved' | 'Ongoing' | 'Completed' | 'Deferred';
}

export type ProcurementStatus =
  | 'pr_submitted'
  | 'funds_certified'
  | 'captain_approved'
  | 'rfq_published'
  | 'bac_resolution'
  | 'po_issued'
  | 'delivered_inspected'
  | 'dv_prepared'
  | 'paid_liquidated';

export interface PurchaseRequest {
  id: string;
  tenantId: string;
  prNumber: string; // e.g. PR-2026-008
  linkedPpaId: string;
  requestingOffice: string;
  itemDescription: string;
  quantity: number;
  unit: string;
  estimatedCost: number;
  procurementMethod: 'Small Value Procurement' | 'Shopping' | 'Public Bidding' | 'Emergency Cases';
  status: ProcurementStatus;
  requestedBy: string;
  fundCertifiedByTreasurer: boolean;
  captainApproved: boolean;
  supplierAwarded?: string;
  awardedAmount?: number;
  poNumber?: string;
  deliveryDate?: string;
  inspectionPassed?: boolean;
  dateCreated: string;
}

export type RfqStatus =
  | 'Draft'
  | 'Published'
  | 'Canvass Ongoing'
  | 'Under Evaluation'
  | 'Canvass Closed'
  | 'Awarded'
  | 'Cancelled';

export interface RequestForQuotation {
  id: string;
  tenantId: string;
  rfqNumber: string; // e.g. RFQ-2026-004
  title: string;
  linkedPrId?: string;
  prNumber?: string;
  procurementMode: 'Small Value Procurement' | 'Shopping' | 'Public Bidding' | 'Emergency Cases';
  abc: number; // Approved Budget for the Contract (₱)
  deadline: string;
  status: RfqStatus;
  suppliersCount: number;
  datePosted: string;
  remarks?: string;
}

export interface BacResolution {
  id: string;
  tenantId: string;
  resolutionNumber: string; // e.g. BAC-004
  projectName: string;
  approvedBudget: number; // ABC in PHP
  status: 'Approved' | 'Pending Sign' | 'Under Evaluation' | 'Deferred';
  dateAdopted: string;
  modeOfProcurement?: string;
  supplierAwarded?: string;
  remarks?: string;
}

export interface DisbursementVoucher {
  id: string;
  tenantId: string;
  dvNumber: string; // e.g. DV-2026-031
  checkNumber?: string;
  payee: string;
  particulars: string;
  amount: number;
  linkedPrId?: string;
  fundSource: string;
  treasurerCertified: boolean;
  captainApproved: boolean;
  status: 'Pending Review' | 'Approved' | 'Check Issued' | 'Released' | 'Liquidated';
  preparedBy?: string;
  datePrepared: string;
  dateApproved?: string;
  dateReleased?: string;
}

export interface ProjectRecord {
  id: string;
  tenantId: string;
  projectCode: string; // e.g. PRJ-2026-03
  title: string;
  location: string;
  contractorOrInHouse: string;
  linkedPpaId: string;
  contractAmount: number;
  progressPercent: number;
  startDate: string;
  targetEndDate: string;
  status: 'Planning' | 'Ongoing' | 'Under Inspection' | 'Completed' | 'Delayed';
  inspectorNotes?: string;
}

export interface TanodDispatch {
  id: string;
  tenantId: string;
  dispatchNumber: string; // e.g. DSP-2026-019
  dateTime: string;
  purok: string;
  teamLeader: string;
  members: string[];
  purpose: 'Roving Patrol' | 'Noise Response' | 'Curfew Enforcement' | 'Traffic Assistance' | 'Emergency Assistance';
  linkedBlotterId?: string;
  status: 'Ongoing' | 'Closed' | 'Completed' | 'Escalated to PNP';
  remarks: string;
}

export interface EvacuationCenter {
  id: string;
  tenantId: string;
  name: string;
  location: string;
  capacityPersons: number;
  currentOccupancy: number;
  status: 'Standby' | 'Active' | 'Full';
  contactPerson: string;
}

export interface ReliefDistribution {
  id: string;
  tenantId: string;
  eventName: string; // e.g. "Typhoon Kristine Relief Ops"
  packageType: string; // e.g. "Family Food Pack (5kg Rice + Canned Goods)"
  householdId: string;
  recipientName: string;
  purok: string;
  distributedAt: string;
  distributedBy: string;
}

export interface CalendarEvent {
  id: string;
  tenantId: string;
  title: string;
  category: 'Session' | 'Hearing' | 'Inspection' | 'Deadline' | 'Community' | 'Disaster Drill';
  dateTime: string;
  venue: string;
  responsiblePerson: string;
  linkedModule?: string;
  notes?: string;
}

export interface HealthConsultation {
  id: string;
  tenantId: string;
  residentId?: string;
  residentName: string;
  consultationDate: string;
  serviceType: 'Prenatal Care' | 'Immunization' | 'General Checkup' | 'Senior Wellness' | 'Dental' | 'First Aid';
  symptomsOrVitals: string; // e.g. "BP: 120/80, Temp: 36.6°C"
  attendingHealthWorker: string;
  prescriptionOrRemarks?: string;
  status: 'Completed' | 'Referred to RHU' | 'Follow-up Required';
}

export interface HealthProgram {
  id: string;
  tenantId: string;
  title: string;
  schedule: string;
  venue: string;
  beneficiaries: string;
  coordinator: string;
  targetCount: number;
}

export type AyudaSectorCategory =
  | 'Senior Citizen'
  | 'PWD'
  | 'Solo Parent'
  | '4Ps'
  | 'Indigent / AICS'
  | 'General';

export type AyudaAssistanceType =
  | 'Cash Grant'
  | 'AICS Medical/Burial'
  | 'Food / Relief Pack'
  | 'Educational Aid';

export type AyudaBeneficiaryStatus =
  | 'Pending Verification'
  | 'Approved'
  | 'Released'
  | 'Disqualified';

export interface SocialProgram {
  id: string;
  tenantId: string;
  title: string;
  sponsor: string;
  criteria: string;
  registeredBeneficiaries: number;
  status: string;
  grantAmount: string;
  defaultAmount?: number;
  targetSlots?: number;
  targetSector?: AyudaSectorCategory;
}

export interface AyudaBeneficiary {
  id: string;
  tenantId: string;
  referenceNumber: string; // e.g., AYD-2026-0001
  programId: string;
  programTitle: string;
  residentId: string;
  residentName: string;
  householdId: string;
  purok: string;
  sectorCategory: AyudaSectorCategory;
  assistanceType: AyudaAssistanceType;
  amountOrValue: number;
  indigencyCertRef?: string;
  status: AyudaBeneficiaryStatus;
  dateApplied: string;
  approvedBy?: string;
  dateReleased?: string;
  releasedBy?: string;
  claimReference?: string; // Auto-generated COA Claim / Voucher Ref on release
  remarks?: string;
}

export type ActiveAuditDomain =
  | 'Core Administration'
  | 'Justice & Public Order'
  | 'Community & Operations'
  | 'Governance & Security';

export interface AuditLog {
  id: string;
  tenantId: string;
  timestamp: string;
  userName: string;
  userRole: UserRole;
  action: string;
  module: string;
  recordReference: string;
  details: string;
  status: 'SUCCESS' | 'BLOCKED' | 'WARNING';
  previousState?: string;
  newState?: string;
  financialImpact?: number;
  category?:
    | ActiveAuditDomain
    | 'Budget & AIP'
    | 'Procurement & BAC'
    | 'Treasury & Disbursement'
    | 'Operations & Justice';
}

export interface PrintReportConfig {
  title: string;
  subtitle?: string;
  reportCode?: string;
  period?: string;
  orientation?: 'portrait' | 'landscape';
  content: React.ReactNode;
  preparedBy?: { name: string; designation: string };
  certifiedBy?: { name: string; designation: string };
  approvedBy?: { name: string; designation: string };
  verificationToken?: string;
}
