import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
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
  DisbursementVoucher,
  ProjectRecord,
  TanodDispatch,
  EvacuationCenter,
  ReliefDistribution,
  CalendarEvent,
  AuditLog,
  UserRole,
  RoleDefinition,
  RequestForQuotation,
  BacResolution,
  PrintReportConfig,
  HealthProgram,
  HealthConsultation,
  SocialProgram,
  AyudaBeneficiary,
  CertificateType,
  ScreensaverTimeoutMinutes,
} from '../types/bpms.ts';
import {
  type PendingChangeItem,
  type ConflictLogEntry,
  type LocalStorageStats,
  type UploadedDocumentRecord,
  isIndexedDbAvailable,
  isMobileClientDevice,
  purgeMobileLocalStorage,
  clearMemoryStore,
  localFetchStoredRows,
  normalizeRecordToCamel,
  toEpochMs,
  recordToSnake,
  safeFetchTable,
  safeUpsertRows,
  safeUpdateRow,
  safeDeleteRow,
  safeClearTable,
  safeClearTables,
  getSyncMeta,
  updateSyncMeta,
  subscribeLocalDbChanges,
  estimateLocalStorageUsage,
  compressDataUrlForCloud,
  prepareCompressedDocumentFile,
  localDeleteMediaBlob,
} from '../lib/localDb.ts';
import {
  MAX_CASES_PER_HEARING_DATE,
  resolveLuponHearingDate,
} from '../lib/luponSchedule.ts';
import {
  type TwoWaySyncResult,
  fetchTursoCloudStatus,
  runTwoWayTursoSync,
  resolveLocalDocumentUrl,
} from '../lib/tursoSync.ts';
import {
  type CachedBarangayLogo,
  cacheBarangayLogoInDeviceStorage,
  clearCachedBarangayLogo,
  computeLogoFingerprint,
  readCachedBarangayLogo,
} from '../lib/logoCache.ts';

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: 'approval' | 'warning' | 'deadline' | 'info';
  timestamp: string;
  targetModule: string;
  targetRecordId?: string;
}

interface ValidationResult {
  valid: boolean;
  title?: string;
  message?: string;
  suggestedAction?: string;
}

export interface ResidentOpenCaseSummary {
  openBlotters: BlotterIncident[];
  openLuponCases: LuponCase[];
  hasOpenCase: boolean;
}

interface RbacSettingsRow {
  id: string;
  tenantId?: string;
  rolePermissions?: Record<string, string[]>;
  roleDefinitions?: RoleDefinition[];
  strictPositionAccess?: boolean;
  hideUnauthorizedModules?: boolean;
}

interface ServerAuthSession {
  token: string;
  userId: string;
  email: string;
  role: string;
}

export type CloudSyncStatus =
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'pending'
  | 'offline'
  | 'local_only'
  | 'error';

interface BPMSContextType {
  // Hydration & Auth State
  isLoading: boolean;
  localDbReady: boolean;
  isOnline: boolean;
  isAuthenticated: boolean;
  authenticatedEmail: string | null;
  sessionToken: string | null;
  needsInitialAdminSetup: boolean;
  signInWithEmail: (email: string, password: string) => Promise<{ error?: string }>;
  bootstrapInitialAdmin: (params: {
    name: string;
    email: string;
    password: string;
  }) => Promise<{ error?: string }>;
  signOut: (reason?: 'manual' | 'screensaver') => Promise<void>;
  screensaverPreviewOpen: boolean;
  setScreensaverPreviewOpen: (open: boolean) => void;

  // Local-First IndexedDB Primary (Desktop) + Automatic Turso Cloud Mirror / Mobile Cloud-Only Mode
  isMobileCloudOnly: boolean;
  canAddRecords: boolean;
  canDeleteRecords: boolean;
  canPrintRecords: boolean;
  canEditSettings: boolean;
  deviceId: string;
  deviceLabel: string;
  setDeviceLabel: (label: string) => Promise<void>;
  cloudConfigured: boolean;
  cloudConnected: boolean;
  cloudRecordCount: number;
  cloudSyncStatus: CloudSyncStatus;
  cloudSyncError: string | null;
  cloudAuthRequired: boolean;
  lastSyncedAt: string | null;
  lastPulledAt: string | null;
  pendingChanges: PendingChangeItem[];
  conflictHistory: ConflictLogEntry[];
  syncToast: string | null;
  dismissSyncToast: () => void;
  localStorageStats: LocalStorageStats;
  refreshLocalStorageStats: () => Promise<void>;
  isSyncModalOpen: boolean;
  setIsSyncModalOpen: (open: boolean) => void;
  syncNow: (manual?: boolean) => Promise<TwoWaySyncResult>;
  forcePushAllLocalToCloud: () => Promise<TwoWaySyncResult>;
  forcePullFullFromCloud: () => Promise<TwoWaySyncResult>;

  // Local-First + Cloud-Mirrored Uploaded Documents Repository
  uploadedDocuments: UploadedDocumentRecord[];
  addUploadedDocument: (file: File, category?: string) => Promise<{ doc?: UploadedDocumentRecord; error?: string }>;
  updateUploadedDocument: (id: string, updates: Partial<UploadedDocumentRecord>) => void;
  deleteUploadedDocument: (id: string) => void;
  getDocumentViewUrl: (doc: UploadedDocumentRecord) => Promise<string | null>;

  // Tenant & User
  hasTenantProfile: boolean;
  tenants: TenantBarangay[];
  currentTenant: TenantBarangay;
  setTenantId: (id: string) => void;
  currentUser: UserAccount;
  allUsers: UserAccount[];
  setCurrentUserRole: (role: UserRole) => void;
  switchUser: (userId: string) => void;
  updateUserAvatar: (userId: string, avatarUrl: string) => void;
  addUserAccount: (
    user: Omit<UserAccount, 'id' | 'tenantId' | 'hasPassword'>,
    password?: string
  ) => Promise<{ user?: UserAccount; error?: string }>;
  updateUserAccount: (
    userId: string,
    updates: Partial<Omit<UserAccount, 'id' | 'tenantId' | 'hasPassword'>>,
    newPassword?: string
  ) => Promise<{ error?: string }>;
  setUserPassword: (userId: string, password: string) => Promise<{ error?: string }>;
  deleteUserAccount: (userId: string) => Promise<{ error?: string }>;

  // Active module & navigation
  activeModule: string;
  setActiveModule: (mod: string) => void;
  moduleHistory: string[];
  canGoBack: boolean;
  previousModule: string | null;
  goBack: () => void;

  // Position-Based Access Control (RBAC)
  strictPositionAccess: boolean;
  setStrictPositionAccess: (val: boolean) => void;
  hideUnauthorizedModules: boolean;
  setHideUnauthorizedModules: (val: boolean) => void;
  roleDefinitions: RoleDefinition[];
  rolePermissions: Record<string, string[]>;
  canAccessModule: (moduleId: string, role?: UserRole) => boolean;
  toggleRoleModulePermission: (role: UserRole, moduleId: string) => void;
  addUserRole: (roleDef: {
    shortLabel: string;
    title: string;
    description?: string;
    modules: string[];
  }) => { role?: RoleDefinition; error?: string };
  updateUserRole: (
    roleKey: UserRole,
    updates: {
      shortLabel?: string;
      title?: string;
      description?: string;
      modules?: string[];
    }
  ) => void;
  deleteUserRole: (roleKey: UserRole) => { error?: string };
  resetRolePermissionsToDefault: () => void;

  // Collections (tenant-scoped)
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
  calendarEvents: CalendarEvent[];
  auditLogs: AuditLog[];
  healthPrograms: HealthProgram[];
  healthConsultations: HealthConsultation[];
  socialPrograms: SocialProgram[];
  ayudaBeneficiaries: AyudaBeneficiary[];
  notifications: NotificationItem[];

  // Mutators & Workflows with Hard-Stops
  updateTenant: (tenantId: string, updates: Partial<TenantBarangay>) => void;

  addResident: (resident: Omit<Resident, 'id' | 'tenantId' | 'dateRegistered' | 'updatedAt' | 'recordNumber'>) => Resident;
  updateResident: (id: string, updates: Partial<Resident>) => void;
  deleteResident: (id: string) => void;

  addHousehold: (
    hh: Omit<Household, 'id' | 'tenantId' | 'lastSurveyDate' | 'householdNumber'>,
    extraMembers?: Array<{ residentId: string; relationship: string }>
  ) => Household;
  updateHousehold: (id: string, updates: Partial<Household>) => void;
  deleteHousehold: (id: string) => void;
  addHouseholdMember: (householdId: string, residentId: string, relationshipToHead: string) => void;
  removeHouseholdMember: (householdId: string, residentId: string) => void;

  getResidentOpenCases: (residentId?: string, residentName?: string) => ResidentOpenCaseSummary;
  findDuplicateServiceRequest: (
    residentId: string,
    certificateType: CertificateType,
    businessName?: string
  ) => ServiceRequest | null;
  checkServiceRequestEligibility: (
    residentId: string,
    certificateType: CertificateType,
    applicantName?: string,
    businessName?: string
  ) => ValidationResult;
  createServiceRequest: (
    req: Omit<ServiceRequest, 'id' | 'tenantId' | 'dateRequested' | 'status' | 'referenceNumber'>
  ) => ServiceRequest | null;
  updateServiceRequest: (id: string, updates: Partial<ServiceRequest>) => void;
  deleteServiceRequest: (id: string) => void;
  processPayment: (requestId: string, paymentMethod: 'Cash' | 'Digital LGU Pay', cashierName: string) => void;
  approveServiceRequest: (requestId: string, approverName: string) => void;
  rejectServiceRequest: (requestId: string, reason: string) => void;

  addBusiness: (biz: Omit<BusinessRecord, 'id' | 'tenantId' | 'businessId'>) => BusinessRecord;
  updateBusiness: (id: string, updates: Partial<BusinessRecord>) => void;
  updateBusinessStatus: (id: string, status: BusinessRecord['permitStatus']) => void;
  deleteBusiness: (id: string) => void;

  addBlotter: (blt: Omit<BlotterIncident, 'id' | 'tenantId' | 'createdAt' | 'updatedAt' | 'status'>) => BlotterIncident;
  updateBlotter: (id: string, updates: Partial<BlotterIncident>) => void;
  deleteBlotter: (id: string) => void;
  elevateBlotterToLupon: (blotterId: string) => LuponCase;

  updateLuponStage: (caseId: string, stage: LuponCase['stage'], terms?: string) => void;
  addLuponCase: (kp: Omit<LuponCase, 'id' | 'tenantId' | 'docketNumber' | 'dateFiled' | 'mediationDeadline' | 'certificateToFileActionIssued'>) => LuponCase;
  updateLuponCase: (id: string, updates: Partial<LuponCase>) => void;
  deleteLuponCase: (id: string) => void;
  issueCertificateToFileAction: (caseId: string) => ValidationResult;

  addPPA: (ppa: Omit<BudgetPPA, 'id' | 'tenantId'>) => BudgetPPA;
  updatePPA: (id: string, updates: Partial<BudgetPPA>) => void;
  deletePPA: (id: string) => void;

  addPurchaseRequest: (pr: Omit<PurchaseRequest, 'id' | 'tenantId' | 'dateCreated' | 'status' | 'fundCertifiedByTreasurer' | 'captainApproved'>) => ValidationResult;
  certifyPrFunds: (prId: string) => void;
  approvePrCaptain: (prId: string) => void;
  issuePurchaseOrder: (prId: string, supplier: string, amount: number, poNumber: string) => void;

  addRfq: (rfq: Omit<RequestForQuotation, 'id' | 'tenantId' | 'datePosted'>) => RequestForQuotation;
  updateRfq: (id: string, updates: Partial<RequestForQuotation>) => void;
  deleteRfq: (id: string) => void;

  addBacResolution: (reso: Omit<BacResolution, 'id' | 'tenantId'>) => void;
  deleteBacResolution: (id: string) => void;

  addVoucher: (voucher: Omit<DisbursementVoucher, 'id' | 'tenantId' | 'datePrepared'>) => DisbursementVoucher;
  approveVoucher: (voucherId: string) => void;
  releaseVoucherCheck: (voucherId: string, checkNumber: string) => void;

  addProject: (prj: Omit<ProjectRecord, 'id' | 'tenantId'>) => ProjectRecord;
  updateProject: (id: string, updates: Partial<ProjectRecord>) => void;

  addDispatch: (dsp: Omit<TanodDispatch, 'id' | 'tenantId' | 'dateTime'>) => TanodDispatch;
  updateDispatch: (id: string, updates: Partial<TanodDispatch>) => void;
  updateDispatchStatus: (id: string, status: TanodDispatch['status']) => void;
  deleteDispatch: (id: string) => void;

  addEvacuationCenter: (center: Omit<EvacuationCenter, 'id' | 'tenantId'>) => EvacuationCenter;
  updateEvacuationCenter: (id: string, updates: Partial<EvacuationCenter>) => void;
  deleteEvacuationCenter: (id: string) => void;

  recordReliefDistribution: (dist: Omit<ReliefDistribution, 'id' | 'tenantId' | 'distributedAt'>) => ValidationResult;
  updateReliefDistribution: (id: string, updates: Partial<ReliefDistribution>) => void;
  deleteReliefDistribution: (id: string) => void;

  addSocialProgram: (program: Omit<SocialProgram, 'id' | 'tenantId' | 'registeredBeneficiaries'>) => SocialProgram;
  enrollAyudaBeneficiary: (
    payload: Omit<AyudaBeneficiary, 'id' | 'tenantId' | 'referenceNumber' | 'status' | 'dateApplied'>
  ) => ValidationResult & { record?: AyudaBeneficiary };
  approveAyudaBeneficiary: (id: string) => void;
  releaseAyudaBeneficiary: (id: string) => void;
  disqualifyAyudaBeneficiary: (id: string, reason: string) => void;

  addConsultation: (consultation: Omit<HealthConsultation, 'id' | 'tenantId'>) => HealthConsultation;
  updateConsultation: (id: string, updates: Partial<HealthConsultation>) => void;
  deleteConsultation: (id: string) => void;

  addHealthProgram: (program: Omit<HealthProgram, 'id' | 'tenantId'>) => HealthProgram;
  updateHealthProgram: (id: string, updates: Partial<HealthProgram>) => void;
  deleteHealthProgram: (id: string) => void;

  addCalendarEvent: (evt: Omit<CalendarEvent, 'id' | 'tenantId'>) => void;
  updateCalendarEvent: (id: string, updates: Partial<CalendarEvent>) => void;
  deleteCalendarEvent: (id: string) => void;
  addLegislativeMeasure: (m: Omit<LegislativeMeasure, 'id' | 'tenantId'>) => void;
  updateLegislativeStatus: (id: string, status: LegislativeMeasure['status']) => void;

  // Global search & verification
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  isSearchOpen: boolean;
  setIsSearchOpen: (open: boolean) => void;
  isAssistantOpen: boolean;
  setIsAssistantOpen: (open: boolean) => void;
  verificationCode: string | null;
  setVerificationCode: (code: string | null) => void;

  // Reset operational records
  resetOperationalData: () => void;

  // Single-Tenant Database & Domain Management
  exportDatabaseBackup: () => string;
  importDatabaseBackup: (jsonString: string) => boolean;
  generateSqlDump: () => string;

  // Universal Report Print Preview System
  printPreviewConfig: PrintReportConfig | null;
  openPrintPreview: (config: PrintReportConfig) => void;
  closePrintPreview: () => void;
}

const BPMSContext = createContext<BPMSContextType | undefined>(undefined);

const DEFAULT_TENANT_ID = 'brgy-lagao';

const EMPTY_TENANT_SHELL: TenantBarangay = {
  id: DEFAULT_TENANT_ID,
  name: 'Barangay Portal',
  municipalityOrCity: '',
  province: '',
  region: '',
  district: '',
  postalCode: '',
  captainName: '',
  secretaryName: '',
  treasurerName: '',
  logoUrl: '',
  secondaryLogoUrl: '',
  contactNumber: '',
  email: '',
  hallAddress: '',
  puroks: [],
  annualBudget: 0,
  supplementalBudget: 0,
  budgetYear: new Date().getFullYear(),
  budgetOrdinanceRef: '',
  customDomain: '',
  deploymentEnv: 'Production Standalone Instance',
  databaseType: 'Local-First + Cloud Sync',
  databaseName: '',
  databaseHost: '',
  screensaverTimeoutMinutes: 0,
};

const DEFAULT_ADMIN_USER: UserAccount = {
  id: 'default-punong-barangay',
  tenantId: DEFAULT_TENANT_ID,
  name: 'Punong Barangay',
  email: '',
  role: 'punong_barangay',
  designation: 'Punong Barangay',
};

function normalizeTenantProfile(raw: Record<string, unknown>): TenantBarangay {
  const camel = normalizeRecordToCamel(raw) as Partial<TenantBarangay>;
  const rawPuroks = camel.puroks;
  const puroks = Array.isArray(rawPuroks)
    ? rawPuroks.map((p) => String(p || '').trim()).filter(Boolean)
    : [];

  return {
    ...EMPTY_TENANT_SHELL,
    ...camel,
    id: DEFAULT_TENANT_ID,
    name: String(camel.name || '').trim() || EMPTY_TENANT_SHELL.name,
    municipalityOrCity: String(camel.municipalityOrCity || '').trim(),
    province: String(camel.province || '').trim(),
    region: String(camel.region || '').trim(),
    district: String(camel.district || '').trim(),
    postalCode: String(camel.postalCode || '').trim(),
    captainName: String(camel.captainName || '').trim(),
    secretaryName: String(camel.secretaryName || '').trim(),
    treasurerName: String(camel.treasurerName || '').trim(),
    logoUrl: String(camel.logoUrl || ''),
    secondaryLogoUrl: String(camel.secondaryLogoUrl || ''),
    contactNumber: String(camel.contactNumber || '').trim(),
    email: String(camel.email || '').trim(),
    hallAddress: String(camel.hallAddress || '').trim(),
    puroks,
    annualBudget: Number(camel.annualBudget ?? 0),
    supplementalBudget: Number(camel.supplementalBudget ?? 0),
    budgetYear: Number(camel.budgetYear ?? new Date().getFullYear()),
    budgetOrdinanceRef: String(camel.budgetOrdinanceRef || '').trim(),
    customDomain: String(camel.customDomain || '').trim(),
    deploymentEnv: String(camel.deploymentEnv || EMPTY_TENANT_SHELL.deploymentEnv),
    databaseType: String(camel.databaseType || EMPTY_TENANT_SHELL.databaseType),
    databaseName: String(camel.databaseName || '').trim(),
    databaseHost: String(camel.databaseHost || '').trim(),
    screensaverTimeoutMinutes: (
      camel.screensaverTimeoutMinutes === 5 ||
      camel.screensaverTimeoutMinutes === 10 ||
      camel.screensaverTimeoutMinutes === 30
        ? camel.screensaverTimeoutMinutes
        : 0
    ) as ScreensaverTimeoutMinutes,
  };
}

function toSafeBool(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase();
    return lower === 'true' || lower === '1' || lower === 'yes';
  }
  return false;
}

function normalizeResidentRecord(raw: Resident | Record<string, unknown>, activeTenantId: string): Resident {
  const camel = normalizeRecordToCamel(raw as Record<string, unknown>) as Partial<Resident> & Record<string, unknown>;
  const today = new Date().toISOString().split('T')[0];
  const relationshipToHead = String(camel.relationshipToHead || '').trim() || (toSafeBool(camel.isHouseholdHead) ? 'Head' : 'Member');
  const isHouseholdHead = toSafeBool(camel.isHouseholdHead) || relationshipToHead === 'Head';
  const rawIncome = Number(camel.monthlyIncome ?? 0);

  return {
    id: String(camel.id || ''),
    tenantId: activeTenantId,
    recordNumber: String(camel.recordNumber || '').trim(),
    photoUrl: typeof camel.photoUrl === 'string' ? camel.photoUrl : '',
    firstName: String(camel.firstName || '').trim(),
    middleName: String(camel.middleName || '').trim(),
    lastName: String(camel.lastName || '').trim(),
    suffix: String(camel.suffix || '').trim(),
    alias: typeof camel.alias === 'string' ? camel.alias.trim() : undefined,
    birthDate: String(camel.birthDate || '').trim(),
    gender: (camel.gender === 'Female' || camel.gender === 'Other' ? camel.gender : 'Male') as Resident['gender'],
    civilStatus: (
      camel.civilStatus === 'Married' ||
      camel.civilStatus === 'Widowed' ||
      camel.civilStatus === 'Separated' ||
      camel.civilStatus === 'Divorced'
        ? camel.civilStatus
        : 'Single'
    ) as Resident['civilStatus'],
    citizenship: String(camel.citizenship || '').trim() || 'Filipino',
    occupation: String(camel.occupation || '').trim(),
    monthlyIncome: Number.isFinite(rawIncome) && rawIncome >= 0 ? rawIncome : 0,
    contactNumber: String(camel.contactNumber || '').trim(),
    email: String(camel.email || '').trim(),
    purok: String(camel.purok || '').trim(),
    streetAddress: String(camel.streetAddress || '').trim(),
    householdId: String(camel.householdId || '').trim(),
    isHouseholdHead,
    relationshipToHead,
    residencyStatus: (
      camel.residencyStatus === 'Temporary' ||
      camel.residencyStatus === 'Transferred' ||
      camel.residencyStatus === 'Deceased'
        ? camel.residencyStatus
        : 'Permanent'
    ) as Resident['residencyStatus'],
    residencyDate: String(camel.residencyDate || camel.dateRegistered || today).trim(),
    isRegisteredVoter: toSafeBool(camel.isRegisteredVoter),
    voterPrecinct: String(camel.voterPrecinct || '').trim(),
    isSeniorCitizen: toSafeBool(camel.isSeniorCitizen),
    isPWD: toSafeBool(camel.isPWD ?? camel.isPwd),
    is4PsBeneficiary: toSafeBool(camel.is4PsBeneficiary),
    isSoloParent: toSafeBool(camel.isSoloParent),
    isFirstTimeJobseeker: toSafeBool(camel.isFirstTimeJobseeker),
    emergencyContactName: String(camel.emergencyContactName || '').trim(),
    emergencyContactPhone: String(camel.emergencyContactPhone || '').trim(),
    verifiedBy: String(camel.verifiedBy || '').trim(),
    dateRegistered: String(camel.dateRegistered || today).trim(),
    updatedAt: String(camel.updatedAt || camel.dateRegistered || today).trim(),
  };
}

// Temporarily disabled module groups (Legislation & Finance) for all users
export const DISABLED_MODULES: readonly string[] = [
  'legislation',
  'budget',
  'procurement',
  'treasury',
  'projects',
];

export const DEFAULT_ROLE_DEFINITIONS: RoleDefinition[] = [
  { role: 'punong_barangay', shortLabel: 'Captain', title: 'Punong Barangay', description: 'Chief Executive with full statutory oversight', isBuiltIn: true },
  { role: 'barangay_secretary', shortLabel: 'Secretary', title: 'Barangay Secretary', description: 'Records, RBI registry, clearances & session minutes', isBuiltIn: true },
  { role: 'barangay_treasurer', shortLabel: 'Treasurer', title: 'Barangay Treasurer', description: 'Collections, receipts & fiscal administration', isBuiltIn: true },
  { role: 'barangay_kagawad', shortLabel: 'Kagawad', title: 'Barangay Kagawad', description: 'Committee chairperson & community programs', isBuiltIn: true },
  { role: 'lupon_member', shortLabel: 'Lupon', title: 'Lupon Tagapamayapa', description: 'Katarungang Pambarangay mediation & conciliation', isBuiltIn: true },
  { role: 'desk_officer', shortLabel: 'Desk Officer', title: 'Frontline Desk Officer', description: 'Frontline intake, clearances & blotter recording', isBuiltIn: true },
  { role: 'tanod_patrol', shortLabel: 'Tanod', title: 'Chief Barangay Tanod', description: 'Peace & order patrols, dispatch & DRRM', isBuiltIn: true },
  { role: 'health_worker', shortLabel: 'Health (BHW)', title: 'Barangay Health Coordinator', description: 'Health consultations, BHW & Ayuda screening', isBuiltIn: true },
  { role: 'system_admin', shortLabel: 'SysAdmin', title: 'System Administrator', description: 'User accounts, roles, settings & audit logs', isBuiltIn: true },
];

export const DEFAULT_ROLE_PERMISSIONS: Record<string, string[]> = {
  punong_barangay: [
    'dashboard',
    'residents',
    'households',
    'frontline',
    'businesses',
    'blotter',
    'lupon',
    'tanod',
    'drrm',
    'legislation',
    'budget',
    'procurement',
    'treasury',
    'projects',
    'health',
    'ayuda',
    'calendar',
    'documents',
    'reports',
    'users',
    'settings',
    'audit',
  ],
  barangay_secretary: [
    'dashboard',
    'residents',
    'households',
    'frontline',
    'businesses',
    'blotter',
    'lupon',
    'legislation',
    'calendar',
    'documents',
    'reports',
    'audit',
  ],
  barangay_treasurer: [
    'dashboard',
    'frontline',
    'businesses',
    'budget',
    'procurement',
    'treasury',
    'projects',
    'reports',
    'audit',
  ],
  barangay_kagawad: [
    'dashboard',
    'legislation',
    'budget',
    'procurement',
    'projects',
    'drrm',
    'ayuda',
    'calendar',
    'documents',
    'reports',
    'audit',
  ],
  lupon_member: [
    'dashboard',
    'residents',
    'blotter',
    'lupon',
    'calendar',
    'documents',
  ],
  desk_officer: [
    'dashboard',
    'residents',
    'households',
    'frontline',
    'businesses',
    'blotter',
    'calendar',
    'documents',
  ],
  tanod_patrol: [
    'dashboard',
    'residents',
    'blotter',
    'tanod',
    'drrm',
    'calendar',
  ],
  health_worker: [
    'dashboard',
    'residents',
    'households',
    'health',
    'ayuda',
    'drrm',
    'calendar',
    'reports',
  ],
  system_admin: [
    'dashboard',
    'users',
    'settings',
    'audit',
    'documents',
    'reports',
  ],
};

export const BPMSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isMobileCloudOnly = useMemo(() => isMobileClientDevice(), []);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [localDbReady, setLocalDbReady] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Local Official Credential Session state
  const [serverSession, setServerSession] = useState<ServerAuthSession | null>(null);

  // Local-First IndexedDB Primary (Desktop) + Automatic Turso Cloud Mirror / Mobile Cloud-Only Mode
  const [deviceId, setDeviceId] = useState<string>('');
  const [deviceLabel, setDeviceLabelState] = useState<string>(
    isMobileCloudOnly ? 'Barangay Mobile Device' : 'Barangay Hall Workstation'
  );
  const [cloudConfigured, setCloudConfigured] = useState<boolean>(false);
  const [cloudConnected, setCloudConnected] = useState<boolean>(false);
  const [cloudRecordCount, setCloudRecordCount] = useState<number>(0);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>('idle');
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [cloudAuthRequired, setCloudAuthRequired] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastPulledAt, setLastPulledAt] = useState<string | null>(null);
  const [pendingChanges, setPendingChanges] = useState<PendingChangeItem[]>([]);
  const [conflictHistory, setConflictHistory] = useState<ConflictLogEntry[]>([]);
  const [syncToast, setSyncToast] = useState<string | null>(null);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState<boolean>(false);
  const [localStorageStats, setLocalStorageStats] = useState<LocalStorageStats>({
    usageBytes: 0,
    quotaBytes: 0,
    totalRecords: 0,
    mediaBlobCount: 0,
    mediaTotalBytes: 0,
    pendingCount: 0,
  });
  const isSyncingRef = useRef<boolean>(false);
  const debounceSyncTimerRef = useRef<number | null>(null);
  const toastTimeoutRef = useRef<number | null>(null);
  const serverTokenRef = useRef<string | undefined>(undefined);
  const lastSyncedSessionTokenRef = useRef<string | null>(null);

  useEffect(() => {
    serverTokenRef.current = serverSession?.token;
    if (!serverSession?.token) {
      lastSyncedSessionTokenRef.current = null;
    }
  }, [serverSession?.token]);

  const showSyncToast = useCallback((message: string) => {
    setSyncToast(message);
    if (toastTimeoutRef.current && typeof window !== 'undefined') {
      window.clearTimeout(toastTimeoutRef.current);
    }
    if (typeof window !== 'undefined') {
      toastTimeoutRef.current = window.setTimeout(() => {
        setSyncToast(null);
      }, 6000);
    }
  }, []);

  const dismissSyncToast = useCallback(() => {
    setSyncToast(null);
  }, []);

  const [tenants, setTenants] = useState<TenantBarangay[]>([]);
  const [currentTenantId, setCurrentTenantId] = useState<string>(DEFAULT_TENANT_ID);
  const [cachedBarangayLogo, setCachedBarangayLogo] = useState<CachedBarangayLogo | null>(() =>
    readCachedBarangayLogo()
  );

  const [activeModule, setActiveModuleState] = useState<string>('dashboard');
  const [moduleHistory, setModuleHistory] = useState<string[]>([]);

  const setActiveModule = useCallback((mod: string) => {
    setActiveModuleState((current) => {
      if (mod === current) return current;
      setModuleHistory((prev) => {
        const next = [...prev, current];
        return next.length > 25 ? next.slice(next.length - 25) : next;
      });
      return mod;
    });
  }, []);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState<boolean>(false);
  const [verificationCode, setVerificationCode] = useState<string | null>(null);
  const [printPreviewConfig, setPrintPreviewConfig] = useState<PrintReportConfig | null>(null);

  const canAddRecords = !isMobileCloudOnly;
  const canDeleteRecords = !isMobileCloudOnly;
  const canPrintRecords = !isMobileCloudOnly;
  const canEditSettings = !isMobileCloudOnly;

  const openPrintPreview = (config: PrintReportConfig) => {
    if (isMobileCloudOnly) {
      showSyncToast('Printing is disabled on mobile devices.');
      return;
    }
    setPrintPreviewConfig(config);
  };
  const closePrintPreview = () => setPrintPreviewConfig(null);
  const [screensaverPreviewOpen, setScreensaverPreviewOpen] = useState(false);

  // Users & Position-Based Access Control (RBAC) — always hydrated from local IndexedDB (desktop) or Turso cloud (mobile)
  const [allUsers, setAllUsers] = useState<UserAccount[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [needsInitialAdminSetup, setNeedsInitialAdminSetup] = useState<boolean>(false);
  const [strictPositionAccess, setStrictPositionAccessState] = useState<boolean>(true);
  const [hideUnauthorizedModules, setHideUnauthorizedModulesState] = useState<boolean>(false);
  const [roleDefinitions, setRoleDefinitions] = useState<RoleDefinition[]>(DEFAULT_ROLE_DEFINITIONS);
  const [rolePermissions, setRolePermissions] = useState<Record<string, string[]>>(DEFAULT_ROLE_PERMISSIONS);

  // Operational collections — always start empty so demo/test records never flash or leak before hydration
  const [residents, setResidents] = useState<Resident[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [serviceRequests, setServiceRequests] = useState<ServiceRequest[]>([]);
  const [businesses, setBusinesses] = useState<BusinessRecord[]>([]);
  const [blotter, setBlotter] = useState<BlotterIncident[]>([]);
  const [luponCases, setLuponCases] = useState<LuponCase[]>([]);
  const [legislation, setLegislation] = useState<LegislativeMeasure[]>([]);
  const [ppas, setPpas] = useState<BudgetPPA[]>([]);
  const [purchaseRequests, setPurchaseRequests] = useState<PurchaseRequest[]>([]);
  const [rfqs, setRfqs] = useState<RequestForQuotation[]>([]);
  const [bacResolutions, setBacResolutions] = useState<BacResolution[]>([]);
  const [vouchers, setVouchers] = useState<DisbursementVoucher[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [dispatches, setDispatches] = useState<TanodDispatch[]>([]);
  const [evacuationCenters, setEvacuationCenters] = useState<EvacuationCenter[]>([]);
  const [reliefDistributions, setReliefDistributions] = useState<ReliefDistribution[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [healthPrograms, setHealthPrograms] = useState<HealthProgram[]>([]);
  const [healthConsultations, setHealthConsultations] = useState<HealthConsultation[]>([]);
  const [socialPrograms, setSocialPrograms] = useState<SocialProgram[]>([]);
  const [ayudaBeneficiaries, setAyudaBeneficiaries] = useState<AyudaBeneficiary[]>([]);
  const [uploadedDocuments, setUploadedDocuments] = useState<UploadedDocumentRecord[]>([]);

  // Persist RBAC settings directly to local IndexedDB
  const syncRbacSettings = useCallback(
    (
      nextPerms: Record<string, string[]>,
      nextStrict: boolean,
      nextHide: boolean,
      nextDefs?: RoleDefinition[]
    ) => {
      void safeUpsertRows('rbac_settings', [
        recordToSnake({
          id: 'default',
          tenantId: currentTenantId,
          rolePermissions: nextPerms,
          roleDefinitions: nextDefs || roleDefinitions,
          strictPositionAccess: nextStrict,
          hideUnauthorizedModules: nextHide,
        }),
      ]);
    },
    [currentTenantId, roleDefinitions]
  );

  const setStrictPositionAccess = (val: boolean) => {
    if (isMobileCloudOnly) {
      showSyncToast('Editing access settings is disabled on mobile devices.');
      return;
    }
    setStrictPositionAccessState(val);
    syncRbacSettings(rolePermissions, val, hideUnauthorizedModules);
  };

  const setHideUnauthorizedModules = (val: boolean) => {
    if (isMobileCloudOnly) {
      showSyncToast('Editing access settings is disabled on mobile devices.');
      return;
    }
    setHideUnauthorizedModulesState(val);
    syncRbacSettings(rolePermissions, strictPositionAccess, val);
  };

  // Refresh local IndexedDB sync metadata & storage footprint
  const refreshLocalStorageStats = useCallback(async () => {
    try {
      const [meta, stats] = await Promise.all([
        getSyncMeta(),
        estimateLocalStorageUsage(),
      ]);
      setDeviceId(meta.deviceId);
      setDeviceLabelState(meta.deviceLabel);
      setLastSyncedAt(meta.lastSyncedAt);
      setLastPulledAt(meta.lastPulledAt);
      setPendingChanges(meta.pendingChanges);
      setConflictHistory(meta.conflictHistory || []);
      setLocalStorageStats(stats);

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setCloudSyncStatus('offline');
      } else if (meta.pendingChanges.length > 0) {
        setCloudSyncStatus((curr) =>
          curr === 'syncing' || curr === 'local_only' ? curr : 'pending'
        );
      } else if (meta.lastSyncedAt) {
        setCloudSyncStatus((curr) =>
          curr === 'syncing' || curr === 'local_only' ? curr : 'synced'
        );
      }
    } catch {
      // ignore stats errors
    }
  }, []);

  // Hydrate all React state collections directly from local IndexedDB (desktop) or Ephemeral Cloud RAM (mobile)
  const hydrateStateFromLocalDb = useCallback(
    async (_options?: { skipAutoSeed?: boolean }) => {
      if (!isMobileCloudOnly && !isIndexedDbAvailable()) {
        setLocalDbReady(false);
        return;
      }

      const [
        storedProfileRows,
        userRows,
        rbacRows,
        residentRows,
        householdRows,
        serviceRequestRows,
        businessRows,
        blotterRows,
        luponRows,
        legislationRows,
        ppaRows,
        prRows,
        rfqRows,
        bacRows,
        voucherRows,
        projectRows,
        dispatchRows,
        evacRows,
        reliefRows,
        calendarRows,
        healthProgramRows,
        healthConsultRows,
        socialProgramRows,
        ayudaBeneficiaryRows,
        auditRows,
        uploadedDocRows,
      ] = await Promise.all([
        localFetchStoredRows('barangay_profile'),
        safeFetchTable<UserAccount>('user_accounts'),
        safeFetchTable<RbacSettingsRow>('rbac_settings'),
        safeFetchTable<Resident>('residents'),
        safeFetchTable<Household>('households'),
        safeFetchTable<ServiceRequest>('service_requests'),
        safeFetchTable<BusinessRecord>('business_records'),
        safeFetchTable<BlotterIncident>('blotter_incidents'),
        safeFetchTable<LuponCase>('lupon_cases'),
        safeFetchTable<LegislativeMeasure>('legislative_measures'),
        safeFetchTable<BudgetPPA>('budget_ppas'),
        safeFetchTable<PurchaseRequest>('purchase_requests'),
        safeFetchTable<RequestForQuotation>('request_for_quotations'),
        safeFetchTable<BacResolution>('bac_resolutions'),
        safeFetchTable<DisbursementVoucher>('disbursement_vouchers'),
        safeFetchTable<ProjectRecord>('project_records'),
        safeFetchTable<TanodDispatch>('tanod_dispatches'),
        safeFetchTable<EvacuationCenter>('evacuation_centers'),
        safeFetchTable<ReliefDistribution>('relief_distributions'),
        safeFetchTable<CalendarEvent>('calendar_events'),
        safeFetchTable<HealthProgram>('health_programs'),
        safeFetchTable<HealthConsultation>('health_consultations'),
        safeFetchTable<SocialProgram>('social_programs'),
        safeFetchTable<AyudaBeneficiary>('ayuda_beneficiaries'),
        safeFetchTable<AuditLog>('audit_logs'),
        safeFetchTable<UploadedDocumentRecord>('uploaded_documents'),
      ]);

      // Sort barangay_profile rows by most recent update so the latest saved Barangay Settings always wins
      const profileRows: TenantBarangay[] = [...storedProfileRows]
        .sort(
          (a, b) =>
            toEpochMs(b._updatedAtMs ?? b._updatedAt) -
            toEpochMs(a._updatedAtMs ?? a._updatedAt)
        )
        .map((row) => normalizeTenantProfile({ ...row.data, id: row.id }));

      const activeTenantId = DEFAULT_TENANT_ID;

      if (profileRows.length > 0) {
        const primaryProfile: TenantBarangay = {
          ...profileRows[0],
          id: activeTenantId,
        };
        setTenants([primaryProfile]);
        setCurrentTenantId(activeTenantId);

        // Migrate any legacy profile row IDs to brgy-lagao on desktop while preserving saved barangay settings
        if (!isMobileCloudOnly) {
          const legacyProfileRows = storedProfileRows.filter((row) => row.id !== activeTenantId);
          if (legacyProfileRows.length > 0) {
            void (async () => {
              await safeUpsertRows('barangay_profile', [recordToSnake(primaryProfile)]);
              for (const legacyRow of legacyProfileRows) {
                await safeDeleteRow('barangay_profile', legacyRow.id);
              }
            })();
          }
        }
      } else {
        setTenants([]);
        setCurrentTenantId(activeTenantId);
      }

      if (userRows) {
        setAllUsers(
          userRows
            .filter((row): row is UserAccount => Boolean(row && typeof row === 'object' && row.id))
            .map((row) => {
              const raw = row as UserAccount & { passwordHash?: string };
              const { passwordHash, ...safeUser } = raw;
              return {
                ...safeUser,
                id: String(safeUser.id),
                name: typeof safeUser.name === 'string' ? safeUser.name : '',
                email: typeof safeUser.email === 'string' ? safeUser.email : '',
                role: (typeof safeUser.role === 'string' && safeUser.role.trim()
                  ? safeUser.role
                  : 'desk_officer') as UserRole,
                designation: typeof safeUser.designation === 'string' ? safeUser.designation : '',
                tenantId: activeTenantId,
                hasPassword: Boolean(safeUser.hasPassword || passwordHash),
              };
            })
        );
      }

      if (rbacRows && rbacRows.length > 0) {
        const cfg = rbacRows[0];
        const mergedPerms =
          cfg.rolePermissions && typeof cfg.rolePermissions === 'object'
            ? { ...DEFAULT_ROLE_PERMISSIONS, ...cfg.rolePermissions }
            : DEFAULT_ROLE_PERMISSIONS;
        setRolePermissions(mergedPerms);

        const baseDefs: RoleDefinition[] =
          Array.isArray(cfg.roleDefinitions) && cfg.roleDefinitions.length > 0
            ? cfg.roleDefinitions
            : [...DEFAULT_ROLE_DEFINITIONS];
        const knownKeys = new Set(baseDefs.map((d) => d.role));
        for (const key of Object.keys(mergedPerms)) {
          if (!knownKeys.has(key)) {
            const title = key
              .split('_')
              .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ''))
              .join(' ');
            baseDefs.push({
              role: key,
              shortLabel: title.slice(0, 14),
              title,
              isBuiltIn: false,
            });
          }
        }
        setRoleDefinitions(baseDefs);

        if (typeof cfg.strictPositionAccess === 'boolean') {
          setStrictPositionAccessState(cfg.strictPositionAccess);
        }
        if (typeof cfg.hideUnauthorizedModules === 'boolean') {
          setHideUnauthorizedModulesState(cfg.hideUnauthorizedModules);
        }
      }

      const alignTenant = <T extends { tenantId?: string }>(rows: T[]): T[] =>
        rows.map((item) => ({
          ...item,
          tenantId: activeTenantId,
        }));

      if (residentRows) {
        setResidents(residentRows.map((row) => normalizeResidentRecord(row, activeTenantId)));
      }
      if (householdRows) setHouseholds(alignTenant(householdRows));
      if (serviceRequestRows) setServiceRequests(alignTenant(serviceRequestRows));
      if (businessRows) setBusinesses(alignTenant(businessRows));
      if (blotterRows) setBlotter(alignTenant(blotterRows));
      if (luponRows) setLuponCases(alignTenant(luponRows));
      if (legislationRows) setLegislation(alignTenant(legislationRows));
      if (ppaRows) setPpas(alignTenant(ppaRows));
      if (prRows) setPurchaseRequests(alignTenant(prRows));
      if (rfqRows) setRfqs(alignTenant(rfqRows));
      if (bacRows) setBacResolutions(alignTenant(bacRows));
      if (voucherRows) setVouchers(alignTenant(voucherRows));
      if (projectRows) setProjects(alignTenant(projectRows));
      if (dispatchRows) setDispatches(alignTenant(dispatchRows));
      if (evacRows) setEvacuationCenters(alignTenant(evacRows));
      if (reliefRows) setReliefDistributions(alignTenant(reliefRows));
      if (calendarRows) setCalendarEvents(alignTenant(calendarRows));
      if (healthProgramRows) setHealthPrograms(alignTenant(healthProgramRows));
      if (healthConsultRows) setHealthConsultations(alignTenant(healthConsultRows));
      if (socialProgramRows) setSocialPrograms(alignTenant(socialProgramRows));
      if (ayudaBeneficiaryRows) {
        setAyudaBeneficiaries(
          alignTenant(ayudaBeneficiaryRows).map((a) => ({
            ...a,
            amountOrValue: Number(a.amountOrValue || 0),
          }))
        );
      }
      if (auditRows) {
        const sortedAudits = alignTenant([...auditRows]).sort((a, b) =>
          String(b.timestamp || '').localeCompare(String(a.timestamp || ''))
        );
        setAuditLogs(sortedAudits);
      }
      if (uploadedDocRows) {
        setUploadedDocuments(alignTenant(uploadedDocRows));
      }

      setLocalDbReady(!isMobileCloudOnly);
      await refreshLocalStorageStats();
    },
    [isMobileCloudOnly, refreshLocalStorageStats]
  );

  const setDeviceLabel = useCallback(async (label: string) => {
    if (isMobileCloudOnly) return;
    const cleanLabel = label.trim() || 'Barangay Hall Workstation';
    await updateSyncMeta({ deviceLabel: cleanLabel });
    setDeviceLabelState(cleanLabel);
  }, [isMobileCloudOnly]);

  // Core Automatic Two-Way Sync Runner (Local IndexedDB <-> Turso libSQL)
  const executeTursoSync = useCallback(
    async (opts?: {
      manual?: boolean;
      fullPull?: boolean;
      pushAllLocal?: boolean;
      pullFirst?: boolean;
    }): Promise<TwoWaySyncResult> => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setCloudSyncStatus('offline');
        setCloudConnected(false);
        return {
          ok: false,
          configured: cloudConfigured,
          connected: false,
          pushed: 0,
          pulled: 0,
          deletionsApplied: 0,
          conflictsResolved: 0,
          error: isMobileCloudOnly
            ? 'Mobile device is offline. Connect online to access synced cloud data.'
            : 'Device is offline. Changes are safely saved in local IndexedDB.',
        };
      }

      if (isSyncingRef.current) {
        return {
          ok: true,
          configured: cloudConfigured,
          connected: cloudConnected,
          pushed: 0,
          pulled: 0,
          deletionsApplied: 0,
          conflictsResolved: 0,
        };
      }

      isSyncingRef.current = true;
      setCloudSyncStatus('syncing');
      if (opts?.manual) setCloudSyncError(null);

      try {
        const result = await runTwoWayTursoSync({
          authToken: serverTokenRef.current,
          fullPull: opts?.fullPull,
          pushAllLocal: isMobileCloudOnly ? false : opts?.pushAllLocal,
          pullFirst: opts?.pullFirst,
        });

        setCloudConfigured(result.configured);
        setCloudConnected(result.connected);
        setCloudAuthRequired(Boolean(result.authRequired));

        if (result.barangayProfile && (isMobileCloudOnly || !result.ok)) {
          const publicPatch = normalizeRecordToCamel(result.barangayProfile) as Partial<TenantBarangay>;
          setTenants((prev) => {
            const base = prev[0] || EMPTY_TENANT_SHELL;
            const merged: TenantBarangay = {
              ...base,
              id: DEFAULT_TENANT_ID,
              ...(publicPatch.name ? { name: String(publicPatch.name).trim() } : {}),
              ...(publicPatch.municipalityOrCity
                ? { municipalityOrCity: String(publicPatch.municipalityOrCity).trim() }
                : {}),
              ...(publicPatch.province ? { province: String(publicPatch.province).trim() } : {}),
              ...(publicPatch.region ? { region: String(publicPatch.region).trim() } : {}),
              ...(publicPatch.logoUrl ? { logoUrl: String(publicPatch.logoUrl) } : {}),
              ...(publicPatch.screensaverTimeoutMinutes === 0 ||
              publicPatch.screensaverTimeoutMinutes === 5 ||
              publicPatch.screensaverTimeoutMinutes === 10 ||
              publicPatch.screensaverTimeoutMinutes === 30
                ? { screensaverTimeoutMinutes: publicPatch.screensaverTimeoutMinutes }
                : {}),
            };
            return [merged];
          });
          setCurrentTenantId(DEFAULT_TENANT_ID);
        }

        if (!result.configured) {
          if (result.error) {
            setCloudSyncStatus('error');
            setCloudSyncError(result.error);
          } else {
            setCloudSyncStatus('local_only');
            setCloudSyncError(
              isMobileCloudOnly
                ? 'Cloud database is not configured yet. Mobile devices only display live synced cloud records.'
                : null
            );
          }
          return result;
        }

        if (!result.ok) {
          setCloudSyncError(result.error || 'Cloud sync paused.');
          setCloudSyncStatus(result.authRequired ? 'pending' : 'error');
          return result;
        }

        setCloudSyncError(null);
        const postStatus = await fetchTursoCloudStatus();
        setCloudRecordCount(postStatus.recordCount);

        const totalRemoteApplied = result.pulled + result.deletionsApplied;
        if (totalRemoteApplied > 0 || (isMobileCloudOnly && (opts?.fullPull || opts?.pullFirst || postStatus.recordCount === 0))) {
          await hydrateStateFromLocalDb({ skipAutoSeed: true });
          if (totalRemoteApplied > 0) {
            showSyncToast(
              `Auto-synced ${totalRemoteApplied} remote update${totalRemoteApplied === 1 ? '' : 's'} from cloud${
                result.conflictsResolved > 0
                  ? ` (${result.conflictsResolved} merged by latest timestamp)`
                  : ''
              }.`
            );
          }
        } else {
          await refreshLocalStorageStats();
        }

        setCloudSyncStatus('synced');

        if (opts?.manual && totalRemoteApplied === 0) {
          showSyncToast(
            result.pushed > 0
              ? `Synced ${result.pushed} record${result.pushed === 1 ? '' : 's'} to cloud.`
              : isMobileCloudOnly
                ? 'Mobile view is up to date with the cloud database (0 KB saved on device).'
                : 'Local storage and cloud database are completely in sync.'
          );
        }

        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unexpected cloud sync error.';
        setCloudSyncError(msg);
        setCloudSyncStatus('error');
        return {
          ok: false,
          configured: cloudConfigured,
          connected: false,
          pushed: 0,
          pulled: 0,
          deletionsApplied: 0,
          conflictsResolved: 0,
          error: msg,
        };
      } finally {
        isSyncingRef.current = false;
        await refreshLocalStorageStats();
      }
    },
    [isMobileCloudOnly, cloudConfigured, cloudConnected, hydrateStateFromLocalDb, refreshLocalStorageStats, showSyncToast]
  );

  const syncNow = useCallback(
    async (manual = true) =>
      executeTursoSync({
        manual,
        ...(isMobileCloudOnly ? { fullPull: true } : {}),
      }),
    [executeTursoSync, isMobileCloudOnly]
  );

  const forcePushAllLocalToCloud = useCallback(
    async () => {
      if (isMobileCloudOnly) {
        return executeTursoSync({ manual: true, fullPull: true });
      }
      return executeTursoSync({ manual: true, pushAllLocal: true });
    },
    [executeTursoSync, isMobileCloudOnly]
  );

  const forcePullFullFromCloud = useCallback(
    async () => executeTursoSync({ manual: true, fullPull: true }),
    [executeTursoSync]
  );

  // Schedule automatic debounced cloud push after every local write (dual-update)
  const scheduleAutoSync = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (debounceSyncTimerRef.current) {
      window.clearTimeout(debounceSyncTimerRef.current);
    }
    debounceSyncTimerRef.current = window.setTimeout(() => {
      debounceSyncTimerRef.current = null;
      if (navigator.onLine) {
        void executeTursoSync({ manual: false });
      }
    }, 450);
  }, [executeTursoSync]);

  // Initial Hydration:
  // - Mobile devices: Cloud-Only Mode (purge any legacy local storage, NEVER seed demo data, load strictly from Turso cloud into RAM)
  // - Desktop workstations: Zero-Latency IndexedDB primary + automatic Turso cloud mirror
  useEffect(() => {
    let cancelled = false;
    const boot = async () => {
      setIsLoading(true);
      try {
        if (isMobileCloudOnly) {
          purgeMobileLocalStorage();
          clearMemoryStore();
          setLocalDbReady(false);

          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            setCloudConnected(false);
            setCloudSyncStatus('offline');
            setCloudSyncError(
              'Mobile device is offline. Connect to the internet to load live synced cloud data.'
            );
            await refreshLocalStorageStats();
            return;
          }

          const cloudStatus = await fetchTursoCloudStatus();
          if (cancelled) return;

          setCloudConfigured(cloudStatus.configured);
          setCloudConnected(cloudStatus.connected);
          setCloudRecordCount(cloudStatus.recordCount);

          // Immediately hydrate the real Barangay identity (name, seal, puroks, settings)
          // even during the loading screen and even if Official Sign-In is required for full sync!
          if (cloudStatus.barangayProfile) {
            const normalizedCloudTenant = normalizeTenantProfile(cloudStatus.barangayProfile);
            setTenants([normalizedCloudTenant]);
            setCurrentTenantId(normalizedCloudTenant.id);
          }

          if (cloudStatus.configured && cloudStatus.connected) {
            if (!serverTokenRef.current) {
              setCloudAuthRequired(true);
              setCloudSyncStatus('pending');
              setCloudSyncError(null);
              await refreshLocalStorageStats();
            } else {
              const syncRes = await runTwoWayTursoSync({
                pullFirst: true,
                fullPull: true,
                authToken: serverTokenRef.current,
              });
              if (cancelled) return;

              setCloudAuthRequired(Boolean(syncRes.authRequired));
              if (syncRes.ok) {
                await hydrateStateFromLocalDb({ skipAutoSeed: true });
                if (cancelled) return;
                setCloudSyncStatus('synced');
                setCloudSyncError(null);
              } else {
                await refreshLocalStorageStats();
                if (cancelled) return;
                setCloudSyncStatus(syncRes.authRequired ? 'pending' : 'error');
                setCloudSyncError(syncRes.error || 'Unable to load synced cloud records.');
              }
            }
          } else {
            setCloudSyncStatus(cloudStatus.configured ? 'offline' : 'local_only');
            setCloudSyncError(
              cloudStatus.error ||
                (cloudStatus.configured
                  ? 'Cloud database is unreachable. Mobile devices only display live synced cloud records.'
                  : 'Cloud database is not configured yet. Connect the cloud database on the main system to view data on mobile.')
            );
            await refreshLocalStorageStats();
          }
          return;
        }

        const meta = await getSyncMeta();
        const profileProbe = await safeFetchTable<TenantBarangay>('barangay_profile');
        const isBrandNewBrowser = !meta.seeded && (!profileProbe || profileProbe.length === 0);

        if (isBrandNewBrowser) {
          // Brand-new desktop browser: check Turso cloud first so online users inherit live barangay data!
          const cloudStatus =
            typeof navigator !== 'undefined' && navigator.onLine
              ? await fetchTursoCloudStatus()
              : {
                  configured: false,
                  connected: false,
                  recordCount: 0,
                  totalRowCount: 0,
                  latestCloudUpdatedAt: 0,
                  barangayProfile: null,
                  serverTime: Date.now(),
                };
          if (cancelled) return;

          setCloudConfigured(cloudStatus.configured);
          setCloudConnected(cloudStatus.connected);
          setCloudRecordCount(cloudStatus.recordCount);

          if (cloudStatus.barangayProfile) {
            const normalizedCloudTenant = normalizeTenantProfile(cloudStatus.barangayProfile);
            setTenants([normalizedCloudTenant]);
            setCurrentTenantId(normalizedCloudTenant.id);
          }

          if (
            cloudStatus.configured &&
            cloudStatus.connected &&
            (cloudStatus.recordCount > 0 || cloudStatus.totalRowCount > 0)
          ) {
            if (!serverTokenRef.current) {
              // Wait for official sign-in before pulling protected cloud records on a brand-new desktop
              setCloudAuthRequired(true);
              await hydrateStateFromLocalDb({ skipAutoSeed: true });
              if (cancelled) return;
              setCloudSyncStatus('pending');
            } else {
              const syncRes = await runTwoWayTursoSync({
                pullFirst: true,
                authToken: serverTokenRef.current,
              });
              if (cancelled) return;
              if (syncRes.authRequired) {
                setCloudAuthRequired(true);
              }
              await hydrateStateFromLocalDb({ skipAutoSeed: true });
              if (cancelled) return;
              setCloudSyncStatus(
                syncRes.ok ? 'synced' : syncRes.authRequired ? 'pending' : 'error'
              );
              if (!syncRes.ok && syncRes.error) {
                setCloudSyncError(syncRes.error);
              }
            }
          } else {
            // Both local and cloud are genuinely brand-new -> start with a clean empty database (no demo records)
            await updateSyncMeta({ seeded: true });
            if (cancelled) return;
            await hydrateStateFromLocalDb({ skipAutoSeed: true });
            setCloudSyncStatus(
              cloudStatus.configured ? (cloudStatus.connected ? 'synced' : 'offline') : 'local_only'
            );
          }
        } else {
          // Existing local IndexedDB -> instant zero-latency open, then background two-way sync!
          await hydrateStateFromLocalDb({ skipAutoSeed: true });
          if (cancelled) return;
          setIsLoading(false);
          if (typeof navigator !== 'undefined' && navigator.onLine) {
            void executeTursoSync({ manual: false });
          }
          return;
        }
      } catch (err) {
        console.error('Data hydration error:', err);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void boot();
    return () => {
      cancelled = true;
    };
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Subscribe to local/RAM changes: trigger automatic debounced Turso mirror + cross-tab live updates (desktop)
  useEffect(() => {
    const unsubscribe = subscribeLocalDbChanges((source) => {
      void refreshLocalStorageStats();
      if (source === 'local_mutation') {
        scheduleAutoSync();
      } else if (source === 'cross_tab' && !isMobileCloudOnly) {
        void hydrateStateFromLocalDb({ skipAutoSeed: true });
      }
    });
    return () => {
      unsubscribe();
      if (debounceSyncTimerRef.current && typeof window !== 'undefined') {
        window.clearTimeout(debounceSyncTimerRef.current);
      }
    };
  }, [isMobileCloudOnly, refreshLocalStorageStats, scheduleAutoSync, hydrateStateFromLocalDb]);

  // Online/Offline detection — only sync automatically on reconnect if queued changes exist (no periodic/focus polling)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleOnline = () => {
      setIsOnline(true);
      setCloudSyncError(null);
      void getSyncMeta().then((meta) => {
        if (meta.pendingChanges.length > 0) {
          void executeTursoSync({ manual: false });
        } else if (isMobileCloudOnly && !cloudConnected) {
          void executeTursoSync({ manual: false, fullPull: true });
        }
      });
    };
    const handleOffline = () => {
      setIsOnline(false);
      setCloudConnected(false);
      setCloudSyncStatus('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [isMobileCloudOnly, cloudConnected, executeTursoSync]);

  // Run once per official sign-in: load live cloud records on mobile, or pull/flush changes on desktop
  useEffect(() => {
    const token = serverSession?.token;
    if (!token || !isOnline || lastSyncedSessionTokenRef.current === token) return;
    lastSyncedSessionTokenRef.current = token;

    if (isMobileCloudOnly) {
      void executeTursoSync({ manual: false, fullPull: true });
    } else {
      void getSyncMeta().then((meta) => {
        const needsInitialCloudPull = !meta.lastPulledAt;
        if (meta.pendingChanges.length > 0 || cloudAuthRequired || needsInitialCloudPull) {
          void executeTursoSync({ manual: false, pullFirst: needsInitialCloudPull });
        }
      });
    }
  }, [serverSession?.token, isOnline, isMobileCloudOnly, cloudAuthRequired, executeTursoSync]);

  // Local-First + Turso-Mirrored Uploaded Document Repository (Compressed Inline Storage)
  const addUploadedDocument = useCallback(
    async (file: File, category = 'Uploaded Barangay Record') => {
      if (isMobileCloudOnly) {
        return { error: 'Adding or uploading new documents is disabled on mobile devices.' };
      }
      const prepared = await prepareCompressedDocumentFile(file);
      if (prepared.error || !prepared.dataUrl) {
        return { error: prepared.error || 'Unable to process uploaded document.' };
      }

      const docId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const today = new Date().toISOString().split('T')[0];
      const refNum = `DOC-${new Date().getFullYear()}-${String(uploadedDocuments.length + 1).padStart(3, '0')}`;

      const newDoc: UploadedDocumentRecord = {
        id: docId,
        tenantId: currentTenantId,
        title: file.name,
        ref: refNum,
        category,
        date: today,
        hash: prepared.hash,
        fileName: file.name,
        mimeType: prepared.mimeType,
        size: prepared.size,
        fileDataUrl: prepared.dataUrl,
        syncedToCloud: cloudConfigured && cloudConnected,
      };

      setUploadedDocuments((prev) => [newDoc, ...prev]);
      await safeUpsertRows('uploaded_documents', [recordToSnake(newDoc)]);
      return { doc: newDoc };
    },
    [isMobileCloudOnly, currentTenantId, uploadedDocuments.length, cloudConfigured, cloudConnected]
  );

  const updateUploadedDocument = useCallback((id: string, updates: Partial<UploadedDocumentRecord>) => {
    setUploadedDocuments((prev) => prev.map((d) => (d.id === id ? { ...d, ...updates } : d)));
    void safeUpdateRow('uploaded_documents', id, recordToSnake(updates));
  }, []);

  const deleteUploadedDocument = useCallback((id: string) => {
    if (isMobileCloudOnly) {
      showSyncToast('Deleting records is disabled on mobile devices.');
      return;
    }
    setUploadedDocuments((prev) => {
      const target = prev.find((d) => d.id === id);
      if (target?.mediaId) {
        void localDeleteMediaBlob(target.mediaId);
      }
      return prev.filter((d) => d.id !== id);
    });
    void safeDeleteRow('uploaded_documents', id);
  }, [isMobileCloudOnly, showSyncToast]);

  const getDocumentViewUrl = useCallback(async (doc: UploadedDocumentRecord) => {
    return await resolveLocalDocumentUrl(doc);
  }, []);

  // Sync password-configured status flags from server (never receives hashes)
  useEffect(() => {
    let cancelled = false;
    const loadCredentialStatus = async () => {
      try {
        const headers: Record<string, string> = {};
        if (serverSession?.token) {
          headers.Authorization = `Bearer ${serverSession.token}`;
        }
        const res = await fetch('/api/auth/status', { headers });
        if (!res.ok) return;
        const data = (await res.json()) as {
          userIdsWithPassword?: string[];
          emailsWithPassword?: string[];
          needsInitialSetup?: boolean;
        };
        if (cancelled) return;
        setNeedsInitialAdminSetup(Boolean(data.needsInitialSetup));
        const idSet = new Set(
          (data.userIdsWithPassword || []).filter(
            (id): id is string => typeof id === 'string' && id.length > 0
          )
        );
        const emailSet = new Set(
          (data.emailsWithPassword || [])
            .filter((e): e is string => typeof e === 'string' && e.length > 0)
            .map((e) => e.toLowerCase())
        );
        if (idSet.size > 0 || emailSet.size > 0) {
          setAllUsers((prev) =>
            prev.map((u) => {
              const normalizedEmail = typeof u.email === 'string' ? u.email.toLowerCase() : '';
              return {
                ...u,
                hasPassword:
                  Boolean(u.hasPassword) ||
                  idSet.has(u.id) ||
                  (normalizedEmail.length > 0 && emailSet.has(normalizedEmail)),
              };
            })
          );
        }
      } catch {
        // Ignore if running offline or without backend auth route
      }
    };
    void loadCredentialStatus();
    return () => {
      cancelled = true;
    };
  }, [serverSession?.token]);

  const signInWithEmail = async (
    email: string,
    password: string
  ): Promise<{ error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      return { error: 'Please enter both email and password.' };
    }

    try {
      const serverRes = await fetch('/api/auth/sign-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password }),
      });

      if (serverRes.ok) {
        const data = (await serverRes.json()) as {
          token?: string;
          user?: { userId: string; email: string; role: string };
        };
        if (data.token && data.user) {
          setServerSession({
            token: data.token,
            userId: data.user.userId,
            email: data.user.email,
            role: data.user.role,
          });
          const matched = allUsers.find(
            (u) =>
              u.id === data.user?.userId ||
              (u.email || '').toLowerCase() === cleanEmail
          );
          if (matched) {
            setCurrentUserId(matched.id);
          }
          logAudit(
            'OFFICIAL_SIGNED_IN',
            'Authentication',
            cleanEmail,
            `Official authenticated with verified password credentials (${cleanEmail})`,
            'SUCCESS',
            { category: 'Governance & Security' }
          );
          return {};
        }
      } else {
        const errBody = (await serverRes.json().catch(() => ({}))) as { error?: string };
        return {
          error:
            errBody.error ||
            'Invalid email or password. Set a password for this official in User Roles & Access first.',
        };
      }
    } catch {
      return {
        error: 'Unable to reach the local authentication service. Please check your connection.',
      };
    }

    return { error: 'Invalid email or password.' };
  };

  const bootstrapInitialAdmin = async (params: {
    name: string;
    email: string;
    password: string;
  }): Promise<{ error?: string }> => {
    const cleanName = params.name.trim();
    const cleanEmail = params.email.trim().toLowerCase();
    const password = params.password;

    if (!cleanName || !cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { error: 'Please enter a valid full name and official email address.' };
    }
    if (password.length < 8) {
      return { error: 'Password must be at least 8 characters long.' };
    }

    const existingAdmin = allUsers.find(
      (u) => u.role === 'punong_barangay' || (u.email || '').toLowerCase() === cleanEmail
    );
    const targetUserId = existingAdmin?.id || 'usr-captain-1';

    try {
      const res = await fetch('/api/auth/set-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: targetUserId,
          email: cleanEmail,
          role: 'punong_barangay',
          password,
          name: cleanName,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        bootstrapToken?: string;
        bootstrapUser?: { userId: string; email: string; role: string };
      };

      if (!res.ok) {
        if (res.status === 401) {
          setNeedsInitialAdminSetup(false);
        }
        return { error: data.error || 'Unable to create initial administrator account.' };
      }

      const adminAccount: UserAccount = existingAdmin
        ? {
            ...existingAdmin,
            name: cleanName,
            email: cleanEmail,
            role: 'punong_barangay',
            designation: existingAdmin.designation || 'Punong Barangay',
            hasPassword: true,
          }
        : {
            id: targetUserId,
            tenantId: currentTenantId,
            name: cleanName,
            email: cleanEmail,
            role: 'punong_barangay',
            designation: 'Punong Barangay',
            hasPassword: true,
          };

      setAllUsers((prev) => {
        const exists = prev.some((u) => u.id === targetUserId);
        return exists
          ? prev.map((u) => (u.id === targetUserId ? adminAccount : u))
          : [adminAccount, ...prev];
      });
      setCurrentUserId(targetUserId);
      setNeedsInitialAdminSetup(false);

      if (!isMobileCloudOnly) {
        const { hasPassword: _hp, ...dbRow } = adminAccount;
        void safeUpsertRows('user_accounts', [recordToSnake(dbRow)]);
      }

      if (data.bootstrapToken && data.bootstrapUser) {
        setServerSession({
          token: data.bootstrapToken,
          userId: data.bootstrapUser.userId,
          email: data.bootstrapUser.email,
          role: data.bootstrapUser.role,
        });
      } else {
        const fallbackSignIn = await signInWithEmail(cleanEmail, password);
        if (fallbackSignIn.error) {
          return fallbackSignIn;
        }
      }

      logAudit(
        'INITIAL_ADMIN_BOOTSTRAPPED',
        'Authentication',
        cleanEmail,
        `Configured initial Punong Barangay administrator credentials (${cleanName} · ${cleanEmail})`,
        'SUCCESS',
        { category: 'Governance & Security' }
      );
      return {};
    } catch {
      return { error: 'Unable to reach the authentication server. Please check your connection.' };
    }
  };

  const signOut = async (reason: 'manual' | 'screensaver' = 'manual'): Promise<void> => {
    const signedOutEmail = serverSession?.email || currentUser.email;
    setServerSession(null);
    logAudit(
      reason === 'screensaver' ? 'SESSION_LOCKED_SCREENSAVER' : 'OFFICIAL_SIGNED_OUT',
      'Authentication',
      signedOutEmail,
      reason === 'screensaver'
        ? `Locked official session and activated idle screensaver due to inactivity (${signedOutEmail})`
        : `Signed out official session (${signedOutEmail})`,
      'SUCCESS',
      { category: 'Governance & Security' }
    );
  };

  // Keep active official user aligned with the authenticated session as users hydrate from cloud/local DB
  useEffect(() => {
    if (!serverSession || allUsers.length === 0) return;
    const sessionEmail = (serverSession.email || '').toLowerCase();
    const matched = allUsers.find(
      (u) =>
        u.id === serverSession.userId ||
        (sessionEmail.length > 0 && (u.email || '').toLowerCase() === sessionEmail)
    );
    if (matched && matched.id !== currentUserId) {
      setCurrentUserId(matched.id);
    }
  }, [serverSession, allUsers, currentUserId]);

  const hasTenantProfile = tenants.length > 0;
  const rawCurrentTenant = tenants.find((t) => t.id === currentTenantId) || tenants[0] || EMPTY_TENANT_SHELL;

  // Save the barangay logo into device internal storage the first time it loads (and update if changed)
  useEffect(() => {
    let active = true;
    const rawLogo = (rawCurrentTenant.logoUrl || '').trim();
    if (rawLogo) {
      if (
        cachedBarangayLogo &&
        (cachedBarangayLogo.dataUrl === rawLogo ||
          cachedBarangayLogo.fingerprint === computeLogoFingerprint(rawLogo))
      ) {
        return;
      }
      void cacheBarangayLogoInDeviceStorage(rawLogo).then((saved) => {
        if (active && saved) {
          setCachedBarangayLogo(saved);
        }
      });
    } else if (hasTenantProfile && cachedBarangayLogo) {
      clearCachedBarangayLogo();
      setCachedBarangayLogo(null);
    }
    return () => {
      active = false;
    };
  }, [rawCurrentTenant.logoUrl, hasTenantProfile, cachedBarangayLogo]);

  const currentTenant = useMemo<TenantBarangay>(() => {
    const rawLogo = (rawCurrentTenant.logoUrl || '').trim();
    const resolvedLogo =
      cachedBarangayLogo?.dataUrl &&
      (!rawLogo ||
        cachedBarangayLogo.dataUrl === rawLogo ||
        cachedBarangayLogo.fingerprint === computeLogoFingerprint(rawLogo))
        ? cachedBarangayLogo.dataUrl
        : rawLogo || cachedBarangayLogo?.dataUrl || '';
    if (resolvedLogo === rawCurrentTenant.logoUrl) return rawCurrentTenant;
    return {
      ...rawCurrentTenant,
      logoUrl: resolvedLogo,
    };
  }, [rawCurrentTenant, cachedBarangayLogo]);

  const currentUser = allUsers.find((u) => u.id === currentUserId) || allUsers[0] || DEFAULT_ADMIN_USER;

  useEffect(() => {
    if (typeof document !== 'undefined' && hasTenantProfile && currentTenant.name) {
      document.title = `${currentTenant.name} — BPMS`;
    }
  }, [hasTenantProfile, currentTenant.name]);

  const canAccessModule = (moduleId: string, role?: UserRole): boolean => {
    const targetRole = role || currentUser.role;
    const normalizedMod = moduleId === 'business' ? 'businesses' : moduleId;
    if (DISABLED_MODULES.includes(normalizedMod)) return false;
    if (targetRole === 'punong_barangay') return true;
    const allowed = rolePermissions[targetRole] || DEFAULT_ROLE_PERMISSIONS[targetRole] || ['dashboard'];
    return allowed.includes(normalizedMod);
  };

  const inferAuditCategory = (moduleName: string): AuditLog['category'] => {
    const m = moduleName.toLowerCase();
    if (m.includes('budget') || m.includes('aip') || m.includes('plan')) return 'Budget & AIP';
    if (m.includes('procurement') || m.includes('bac') || m.includes('rfq') || m.includes('project')) return 'Procurement & BAC';
    if (m.includes('treasury') || m.includes('accounting') || m.includes('voucher')) return 'Treasury & Disbursement';
    if (m.includes('user') || m.includes('role') || m.includes('setting') || m.includes('auth') || m.includes('database')) return 'Governance & Security';
    if (m.includes('resident') || m.includes('household') || m.includes('census') || m.includes('frontline') || m.includes('business')) return 'Core Administration';
    if (m.includes('blotter') || m.includes('katarungang') || m.includes('lupon') || m.includes('peace') || m.includes('tanod') || m.includes('disaster') || m.includes('drrm') || m.includes('relief')) return 'Justice & Public Order';
    if (m.includes('health') || m.includes('ayuda') || m.includes('social') || m.includes('calendar') || m.includes('document') || m.includes('record') || m.includes('report')) return 'Community & Operations';
    return 'Core Administration';
  };

  const logAudit = (
    action: string,
    module: string,
    recordReference: string,
    details: string,
    status: 'SUCCESS' | 'BLOCKED' | 'WARNING' = 'SUCCESS',
    meta?: {
      previousState?: string;
      newState?: string;
      financialImpact?: number;
      category?: AuditLog['category'];
    }
  ) => {
    const newLog: AuditLog = {
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      tenantId: currentTenantId,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      userName: currentUser.name,
      userRole: currentUser.role,
      action,
      module,
      recordReference,
      details,
      status,
      previousState: meta?.previousState,
      newState: meta?.newState,
      financialImpact: meta?.financialImpact,
      category: meta?.category || inferAuditCategory(module),
    };
    setAuditLogs((prev) => [newLog, ...prev]);
    void safeUpsertRows('audit_logs', [recordToSnake(newLog)]);
  };

  const getAuthHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (serverSession?.token) {
      headers.Authorization = `Bearer ${serverSession.token}`;
    }
    return headers;
  };

  const persistPasswordOnServer = async (
    userId: string,
    email: string,
    role: UserRole,
    password: string,
    name?: string
  ): Promise<{ error?: string }> => {
    try {
      const res = await fetch('/api/auth/set-password', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ userId, email, role, password, name }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        bootstrapToken?: string;
        bootstrapUser?: { userId: string; email: string; role: string };
      };
      if (!res.ok) {
        return { error: data.error || 'Failed to save password on server.' };
      }
      if (data.bootstrapToken && data.bootstrapUser) {
        setServerSession({
          token: data.bootstrapToken,
          userId: data.bootstrapUser.userId,
          email: data.bootstrapUser.email,
          role: data.bootstrapUser.role,
        });
      }
      return {};
    } catch {
      return { error: 'Unable to reach authentication server to save password.' };
    }
  };

  const addUserAccount = async (
    user: Omit<UserAccount, 'id' | 'tenantId' | 'hasPassword'>,
    password?: string
  ): Promise<{ user?: UserAccount; error?: string }> => {
    if (isMobileCloudOnly) {
      return { error: 'Adding new user accounts is disabled on mobile devices.' };
    }
    const cleanName = (user.name || '').trim();
    const cleanEmail = (user.email || '').trim().toLowerCase();
    const cleanDesignation = (user.designation || '').trim();

    if (!cleanName || !cleanEmail || !cleanDesignation) {
      return { error: 'Official Name, Email Address, and Designation are required.' };
    }

    const emailTaken = allUsers.some((u) => (u.email || '').toLowerCase() === cleanEmail);
    if (emailTaken) {
      return { error: `An official account with email "${cleanEmail}" already exists.` };
    }

    if (password && password.length < 8) {
      return { error: 'Password must be at least 8 characters long.' };
    }

    const newUserId = `usr-${Date.now()}`;
    let passwordSaved = false;

    if (password) {
      const pwResult = await persistPasswordOnServer(
        newUserId,
        cleanEmail,
        user.role,
        password,
        cleanName
      );
      if (pwResult.error) {
        return { error: pwResult.error };
      }
      passwordSaved = true;
    }

    const newUser: UserAccount = {
      ...user,
      id: newUserId,
      tenantId: currentTenantId,
      name: cleanName,
      email: cleanEmail,
      designation: cleanDesignation,
      committee: user.committee?.trim() || undefined,
      hasPassword: passwordSaved,
    };

    setAllUsers((prev) => [...prev, newUser]);

    const { hasPassword: _omitPwFlag, ...dbRow } = newUser;
    void safeUpsertRows('user_accounts', [recordToSnake(dbRow)]);

    logAudit(
      'USER_ACCOUNT_CREATED',
      'User Management',
      newUserId,
      `Created official account for ${cleanName} (${cleanEmail}) with role '${user.role}'${passwordSaved ? ' and login password configured' : ''}`,
      'SUCCESS',
      {
        previousState: 'No Account',
        newState: `${cleanName} | Role: ${user.role} | Password: ${passwordSaved ? 'Configured' : 'Not Set'}`,
        category: 'Governance & Security',
      }
    );

    return { user: newUser };
  };

  const updateUserAccount = async (
    userId: string,
    updates: Partial<Omit<UserAccount, 'id' | 'tenantId' | 'hasPassword'>>,
    newPassword?: string
  ): Promise<{ error?: string }> => {
    const existing = allUsers.find((u) => u.id === userId);
    if (!existing) {
      return { error: 'Official account not found.' };
    }

    const nextEmail = (updates.email ?? existing.email ?? '').trim().toLowerCase();
    const nextName = (updates.name ?? existing.name ?? '').trim();
    const nextDesignation = (updates.designation ?? existing.designation ?? '').trim();
    const nextRole = updates.role ?? existing.role;

    if (!nextName || !nextEmail || !nextDesignation) {
      return { error: 'Official Name, Email Address, and Designation cannot be empty.' };
    }

    const emailConflict = allUsers.some(
      (u) => u.id !== userId && (u.email || '').toLowerCase() === nextEmail
    );
    if (emailConflict) {
      return { error: `Another official account is already using "${nextEmail}".` };
    }

    if (newPassword && newPassword.length < 8) {
      return { error: 'New password must be at least 8 characters long.' };
    }

    let nextHasPassword = Boolean(existing.hasPassword);
    if (newPassword) {
      const pwResult = await persistPasswordOnServer(
        userId,
        nextEmail,
        nextRole,
        newPassword,
        nextName
      );
      if (pwResult.error) {
        return { error: pwResult.error };
      }
      nextHasPassword = true;
    } else if (
      nextEmail !== (existing.email || '').toLowerCase() ||
      nextRole !== existing.role
    ) {
      try {
        const res = await fetch('/api/auth/update-credential', {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({ userId, email: nextEmail, role: nextRole }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          return {
            error:
              data.error ||
              'Failed to update official sign-in credentials on the server.',
          };
        }
      } catch {
        return {
          error: 'Unable to reach authentication server to sync account updates.',
        };
      }
    }

    const sanitizedUpdates: Partial<UserAccount> = {
      ...updates,
      name: nextName,
      email: nextEmail,
      designation: nextDesignation,
      role: nextRole,
      committee: updates.committee !== undefined ? updates.committee.trim() || undefined : existing.committee,
      hasPassword: nextHasPassword,
    };

    setAllUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, ...sanitizedUpdates } : u))
    );

    const { hasPassword: _omitPw, ...dbUpdates } = sanitizedUpdates;
    void safeUpdateRow('user_accounts', userId, recordToSnake(dbUpdates));

    logAudit(
      'USER_ACCOUNT_UPDATED',
      'User Management',
      userId,
      `Updated official account ${nextName} (${nextEmail}), role: '${nextRole}'${newPassword ? ' (password updated)' : ''}`,
      'SUCCESS',
      {
        previousState: `${existing.name} | ${existing.email} | Role: ${existing.role}`,
        newState: `${nextName} | ${nextEmail} | Role: ${nextRole}${newPassword ? ' | Password Updated' : ''}`,
        category: 'Governance & Security',
      }
    );

    return {};
  };

  const setUserPassword = async (
    userId: string,
    password: string
  ): Promise<{ error?: string }> => {
    const existing = allUsers.find((u) => u.id === userId);
    if (!existing) return { error: 'Official account not found.' };
    if (!password || password.length < 8) {
      return { error: 'Password must be at least 8 characters long.' };
    }

    const res = await persistPasswordOnServer(
      existing.id,
      existing.email,
      existing.role,
      password,
      existing.name
    );
    if (res.error) return res;

    setAllUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, hasPassword: true } : u))
    );

    logAudit(
      'USER_PASSWORD_UPDATED',
      'User Management',
      existing.id,
      `Set or updated login password for ${existing.name} (${existing.email})`,
      'SUCCESS',
      {
        previousState: existing.hasPassword ? 'Password Configured' : 'No Password',
        newState: 'Password Configured (Salted Hash)',
        category: 'Governance & Security',
      }
    );
    return {};
  };

  const deleteUserAccount = async (userId: string): Promise<{ error?: string }> => {
    if (isMobileCloudOnly) {
      return { error: 'Deleting user accounts is disabled on mobile devices.' };
    }
    const target = allUsers.find((u) => u.id === userId);
    if (!target) return { error: 'Official account not found.' };

    if (target.id === currentUser.id) {
      return { error: 'You cannot delete the currently active official session.' };
    }

    if (target.role === 'punong_barangay') {
      const captainCount = allUsers.filter((u) => u.role === 'punong_barangay').length;
      if (captainCount <= 1) {
        return { error: 'At least one Punong Barangay account must remain in the system.' };
      }
    }

    setAllUsers((prev) => prev.filter((u) => u.id !== userId));
    void safeDeleteRow('user_accounts', userId);

    try {
      await fetch('/api/auth/delete-credentials', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ userId: target.id, email: target.email }),
      });
    } catch {
      // Ignore network cleanup error
    }

    logAudit(
      'USER_ACCOUNT_DELETED',
      'User Management',
      target.id,
      `Deleted official account ${target.name} (${target.email}, role: ${target.role})`,
      'WARNING',
      {
        previousState: `${target.name} | Role: ${target.role}`,
        newState: 'Account Removed',
        category: 'Governance & Security',
      }
    );
    return {};
  };

  const addUserRole = (roleDef: {
    shortLabel: string;
    title: string;
    description?: string;
    modules: string[];
  }): { role?: RoleDefinition; error?: string } => {
    if (isMobileCloudOnly) {
      return { error: 'Adding or editing roles and settings is disabled on mobile devices.' };
    }
    const cleanTitle = roleDef.title.trim();
    const cleanShort = (roleDef.shortLabel || cleanTitle).trim();
    if (!cleanTitle || !cleanShort) {
      return { error: 'Role Title and Short Label are required.' };
    }

    const slug = cleanTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 32);

    if (!slug) {
      return { error: 'Please enter a valid alphanumeric role title.' };
    }

    if (roleDefinitions.some((r) => r.role === slug)) {
      return { error: `A role with key "${slug}" already exists.` };
    }

    const sanitizedModules = Array.from(
      new Set(['dashboard', ...roleDef.modules.filter((m) => !DISABLED_MODULES.includes(m))])
    );

    const created: RoleDefinition = {
      role: slug,
      shortLabel: cleanShort.slice(0, 18),
      title: cleanTitle,
      description: roleDef.description?.trim() || undefined,
      isBuiltIn: false,
    };

    const nextDefs = [...roleDefinitions, created];
    const nextPerms = { ...rolePermissions, [slug]: sanitizedModules };

    setRoleDefinitions(nextDefs);
    setRolePermissions(nextPerms);
    syncRbacSettings(nextPerms, strictPositionAccess, hideUnauthorizedModules, nextDefs);

    logAudit(
      'USER_ROLE_CREATED',
      'User Management',
      slug,
      `Created custom user role "${cleanTitle}" (${slug}) with ${sanitizedModules.length} enabled module(s)`,
      'SUCCESS',
      {
        previousState: 'Unregistered Role',
        newState: `${cleanTitle} (${slug}) | Modules: ${sanitizedModules.join(', ')}`,
        category: 'Governance & Security',
      }
    );

    return { role: created };
  };

  const updateUserRole = (
    roleKey: UserRole,
    updates: {
      shortLabel?: string;
      title?: string;
      description?: string;
      modules?: string[];
    }
  ) => {
    if (isMobileCloudOnly) {
      showSyncToast('Editing role settings is disabled on mobile devices.');
      return;
    }
    const existingDef = roleDefinitions.find((r) => r.role === roleKey);
    if (!existingDef) return;

    const nextDefs = roleDefinitions.map((r) =>
      r.role === roleKey
        ? {
            ...r,
            shortLabel: updates.shortLabel?.trim() || r.shortLabel,
            title: updates.title?.trim() || r.title,
            description:
              updates.description !== undefined
                ? updates.description.trim() || undefined
                : r.description,
          }
        : r
    );

    let nextPerms = rolePermissions;
    if (updates.modules && roleKey !== 'punong_barangay') {
      const sanitizedModules = Array.from(
        new Set(['dashboard', ...updates.modules.filter((m) => !DISABLED_MODULES.includes(m))])
      );
      nextPerms = {
        ...rolePermissions,
        [roleKey]: sanitizedModules,
      };
      setRolePermissions(nextPerms);
    }

    setRoleDefinitions(nextDefs);
    syncRbacSettings(nextPerms, strictPositionAccess, hideUnauthorizedModules, nextDefs);

    logAudit(
      'USER_ROLE_UPDATED',
      'User Management',
      roleKey,
      `Updated user role "${updates.title?.trim() || existingDef.title}" (${roleKey})`,
      'SUCCESS',
      {
        previousState: `${existingDef.title} (${(rolePermissions[roleKey] || []).length} modules)`,
        newState: `${updates.title?.trim() || existingDef.title} (${(nextPerms[roleKey] || []).length} modules)`,
        category: 'Governance & Security',
      }
    );
  };

  const deleteUserRole = (roleKey: UserRole): { error?: string } => {
    if (isMobileCloudOnly) {
      return { error: 'Deleting roles is disabled on mobile devices.' };
    }
    if (roleKey === 'punong_barangay') {
      return { error: 'The statutory Punong Barangay role cannot be deleted.' };
    }

    const assignedUsers = allUsers.filter((u) => u.role === roleKey);
    if (assignedUsers.length > 0) {
      return {
        error: `Cannot delete role "${roleKey}" because ${assignedUsers.length} official account(s) are currently assigned to it. Reassign those users first.`,
      };
    }

    const targetDef = roleDefinitions.find((r) => r.role === roleKey);
    const nextDefs = roleDefinitions.filter((r) => r.role !== roleKey);
    const nextPerms = { ...rolePermissions };
    delete nextPerms[roleKey];

    setRoleDefinitions(nextDefs);
    setRolePermissions(nextPerms);
    syncRbacSettings(nextPerms, strictPositionAccess, hideUnauthorizedModules, nextDefs);

    logAudit(
      'USER_ROLE_DELETED',
      'User Management',
      roleKey,
      `Deleted user role "${targetDef?.title || roleKey}" (${roleKey})`,
      'WARNING',
      {
        previousState: targetDef ? `${targetDef.title} (${roleKey})` : roleKey,
        newState: 'Role Removed',
        category: 'Governance & Security',
      }
    );

    return {};
  };

  const toggleRoleModulePermission = (role: UserRole, moduleId: string) => {
    if (isMobileCloudOnly) {
      showSyncToast('Editing role permissions is disabled on mobile devices.');
      return;
    }
    if (role === 'punong_barangay' || DISABLED_MODULES.includes(moduleId)) return;
    setRolePermissions((prev) => {
      const currentList = prev[role] || DEFAULT_ROLE_PERMISSIONS[role] || ['dashboard'];
      const exists = currentList.includes(moduleId);
      const updatedList = exists
        ? currentList.filter((m) => m !== moduleId)
        : [...currentList, moduleId];
      const nextPerms = {
        ...prev,
        [role]: updatedList,
      };
      syncRbacSettings(nextPerms, strictPositionAccess, hideUnauthorizedModules);
      return nextPerms;
    });
    logAudit(
      'RBAC_PERMISSION_UPDATED',
      'User Management',
      role,
      `Toggled module access '${moduleId}' for position '${role}'`
    );
  };

  const resetRolePermissionsToDefault = () => {
    if (isMobileCloudOnly) {
      showSyncToast('Editing role settings is disabled on mobile devices.');
      return;
    }
    setRoleDefinitions(DEFAULT_ROLE_DEFINITIONS);
    setRolePermissions(DEFAULT_ROLE_PERMISSIONS);
    setStrictPositionAccessState(true);
    syncRbacSettings(DEFAULT_ROLE_PERMISSIONS, true, hideUnauthorizedModules, DEFAULT_ROLE_DEFINITIONS);
    logAudit(
      'RBAC_MATRIX_RESET',
      'User Management',
      currentTenantId,
      'Restored statutory RA 7160 position-based access control permissions for all barangay officials'
    );
  };

  // Filter collections by current tenant
  const tenantResidents = residents.filter((r) => r.tenantId === currentTenantId);
  const tenantHouseholds = households.filter((h) => h.tenantId === currentTenantId);
  const tenantRequests = serviceRequests.filter((s) => s.tenantId === currentTenantId);
  const tenantBusinesses = businesses.filter((b) => b.tenantId === currentTenantId);
  const tenantBlotter = blotter.filter((b) => b.tenantId === currentTenantId);
  const tenantLupon = luponCases.filter((l) => l.tenantId === currentTenantId);
  const tenantLegislation = legislation.filter((l) => l.tenantId === currentTenantId);
  const tenantPpas = ppas.filter((p) => p.tenantId === currentTenantId);
  const tenantPrs = purchaseRequests.filter((p) => p.tenantId === currentTenantId);
  const tenantRfqs = rfqs.filter((r) => r.tenantId === currentTenantId);
  const tenantBacResolutions = bacResolutions.filter((b) => b.tenantId === currentTenantId);
  const tenantVouchers = vouchers.filter((v) => v.tenantId === currentTenantId);
  const tenantProjects = projects.filter((p) => p.tenantId === currentTenantId);
  const tenantDispatches = dispatches.filter((d) => d.tenantId === currentTenantId);
  const tenantEvac = evacuationCenters.filter((e) => e.tenantId === currentTenantId);
  const tenantRelief = reliefDistributions.filter((r) => r.tenantId === currentTenantId);
  const tenantCalendar = calendarEvents.filter((c) => c.tenantId === currentTenantId);
  const tenantAudit = auditLogs.filter((a) => a.tenantId === currentTenantId);
  const tenantHealth = healthPrograms.filter((h) => h.tenantId === currentTenantId);
  const tenantHealthConsultations = healthConsultations.filter((c) => c.tenantId === currentTenantId);
  const tenantSocial = socialPrograms.filter((s) => s.tenantId === currentTenantId);
  const tenantAyudaBeneficiaries = ayudaBeneficiaries.filter((a) => a.tenantId === currentTenantId);

  // Dynamic notifications for action center
  const notifications: NotificationItem[] = [];
  const pendingApprovalsCount = tenantRequests.filter((r) => r.status === 'pending_approval').length;
  if (pendingApprovalsCount > 0) {
    notifications.push({
      id: 'notif-clearances',
      title: 'Clearances Awaiting Signature',
      message: `${pendingApprovalsCount} frontline certificate(s) ready for Punong Barangay approval.`,
      type: 'approval',
      timestamp: 'Just now',
      targetModule: 'frontline',
    });
  }

  const pendingPrCount = tenantPrs.filter((p) => p.status === 'funds_certified' && !p.captainApproved).length;
  if (pendingPrCount > 0) {
    notifications.push({
      id: 'notif-pr',
      title: 'Procurement Requests Pending Approval',
      message: `${pendingPrCount} certified Purchase Request(s) awaiting executive sign-off.`,
      type: 'approval',
      timestamp: 'Today',
      targetModule: 'procurement',
    });
  }

  const activeLuponCount = tenantLupon.filter((l) => l.stage === 'mediation').length;
  if (activeLuponCount > 0) {
    notifications.push({
      id: 'notif-lupon',
      title: 'Katarungang Pambarangay Hearing',
      message: `${activeLuponCount} mediation case(s) within active 15-day statutory window.`,
      type: 'deadline',
      timestamp: 'Upcoming',
      targetModule: 'lupon',
    });
  }

  const pendingAyudaCount = tenantAyudaBeneficiaries.filter((a) => a.status === 'Pending Verification').length;
  if (pendingAyudaCount > 0) {
    notifications.push({
      id: 'notif-ayuda',
      title: 'Ayuda Beneficiaries Awaiting Approval',
      message: `${pendingAyudaCount} social assistance applicant(s) pending Punong Barangay verification.`,
      type: 'approval',
      timestamp: 'Today',
      targetModule: 'ayuda',
    });
  }

  // Mutators (Optimistic React State + Local IndexedDB Persistence)
  const updateTenant = (_tenantId: string, updates: Partial<TenantBarangay>) => {
    if (isMobileCloudOnly) {
      showSyncToast('Editing Barangay Settings is disabled on mobile devices.');
      return;
    }
    const resolvedTenantId = DEFAULT_TENANT_ID;
    const existingTenant = tenants.find((t) => t.id === resolvedTenantId) || tenants[0];
    setTenants((prev) => {
      if (prev.some((t) => t.id === resolvedTenantId)) {
        return prev.map((t) => (t.id === resolvedTenantId ? { ...t, ...updates, id: resolvedTenantId } : t));
      }
      return [{ ...currentTenant, ...updates, id: resolvedTenantId }];
    });
    setCurrentTenantId(resolvedTenantId);

    // Sync official names in RBAC accounts
    if (updates.captainName) {
      setAllUsers((prev) =>
        prev.map((u) => {
          if (u.role === 'punong_barangay') {
            void safeUpdateRow('user_accounts', u.id, { name: updates.captainName! });
            return { ...u, name: updates.captainName! };
          }
          return u;
        })
      );
    }
    if (updates.secretaryName) {
      setAllUsers((prev) =>
        prev.map((u) => {
          if (u.role === 'barangay_secretary') {
            void safeUpdateRow('user_accounts', u.id, { name: updates.secretaryName! });
            return { ...u, name: updates.secretaryName! };
          }
          return u;
        })
      );
    }
    if (updates.treasurerName) {
      setAllUsers((prev) =>
        prev.map((u) => {
          if (u.role === 'barangay_treasurer') {
            void safeUpdateRow('user_accounts', u.id, { name: updates.treasurerName! });
            return { ...u, name: updates.treasurerName! };
          }
          return u;
        })
      );
    }

    // Persist Barangay Profile & Seal immediately to local IndexedDB under brgy-lagao (and prune any stale duplicate profile rows)
    void (async () => {
      const mergedTenant = { ...(existingTenant || currentTenant), ...updates, id: resolvedTenantId };
      await safeUpsertRows('barangay_profile', [recordToSnake(mergedTenant)]);
      const storedProfiles = await localFetchStoredRows('barangay_profile');
      for (const row of storedProfiles) {
        if (row.id !== resolvedTenantId) {
          await safeDeleteRow('barangay_profile', row.id);
        }
      }
    })();

    if (
      existingTenant &&
      ((updates.annualBudget !== undefined && updates.annualBudget !== existingTenant.annualBudget) ||
        (updates.supplementalBudget !== undefined && updates.supplementalBudget !== existingTenant.supplementalBudget))
    ) {
      const prevAnnual = existingTenant.annualBudget || 0;
      const nextAnnual = updates.annualBudget ?? prevAnnual;
      const prevSupp = existingTenant.supplementalBudget || 0;
      const nextSupp = updates.supplementalBudget ?? prevSupp;
      const prevTotal = prevAnnual + prevSupp;
      const nextTotal = nextAnnual + nextSupp;
      logAudit(
        'SOVEREIGN_BUDGET_ADJUSTED',
        'Plans & Budget',
        `FY-${updates.budgetYear || existingTenant.budgetYear || new Date().getFullYear()}`,
        `Modified sovereign Barangay Appropriation ceiling from ₱${prevTotal.toLocaleString()} to ₱${nextTotal.toLocaleString()}`,
        'SUCCESS',
        {
          previousState: `Annual: ₱${prevAnnual.toLocaleString()} | Supplemental: ₱${prevSupp.toLocaleString()}`,
          newState: `Annual: ₱${nextAnnual.toLocaleString()} | Supplemental: ₱${nextSupp.toLocaleString()}`,
          financialImpact: nextTotal,
          category: 'Budget & AIP',
        }
      );
    } else {
      logAudit(
        'BARANGAY_PROFILE_UPDATED',
        'Barangay Settings',
        resolvedTenantId,
        `Updated sovereign configuration for ${updates.name || existingTenant?.name || resolvedTenantId}${updates.logoUrl ? ' (Updated Official Barangay Seal)' : ''}${updates.secondaryLogoUrl !== undefined ? ' (Updated Right Header / Province Logo)' : ''}`,
        'SUCCESS',
        {
          previousState: existingTenant ? `${existingTenant.name} (${existingTenant.captainName})` : 'Previous Profile',
          newState: `${updates.name || existingTenant?.name} (${updates.captainName || existingTenant?.captainName})`,
          category: 'Governance & Security',
        }
      );
    }
  };

  const updateUserAvatar = (userId: string, avatarUrl: string) => {
    setAllUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, avatar: avatarUrl } : u)));
    void (async () => {
      const compactAvatar = await compressDataUrlForCloud(avatarUrl, 280, 0.78);
      if (compactAvatar !== avatarUrl) {
        setAllUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, avatar: compactAvatar } : u)));
      }
      await safeUpdateRow('user_accounts', userId, { avatar: compactAvatar });
    })();
    logAudit('USER_AVATAR_UPDATED', 'User Management', userId, `Updated profile picture for official ID ${userId}`);
  };

  const exportDatabaseBackup = (): string => {
    const backupData = {
      format: 'BPMS_STANDALONE_BACKUP_V1',
      exportedAt: new Date().toISOString(),
      barangay: currentTenant,
      users: allUsers,
      rbacSettings: {
        roleDefinitions,
        rolePermissions,
        strictPositionAccess,
        hideUnauthorizedModules,
      },
      residents: tenantResidents,
      households: tenantHouseholds,
      serviceRequests: tenantRequests,
      businesses: tenantBusinesses,
      blotter: tenantBlotter,
      luponCases: tenantLupon,
      legislation: tenantLegislation,
      ppas: tenantPpas,
      purchaseRequests: tenantPrs,
      rfqs: tenantRfqs,
      bacResolutions: tenantBacResolutions,
      vouchers: tenantVouchers,
      projects: tenantProjects,
      dispatches: tenantDispatches,
      evacuationCenters: tenantEvac,
      reliefDistributions: tenantRelief,
      calendarEvents: tenantCalendar,
      auditLogs: tenantAudit,
      healthPrograms: tenantHealth,
      healthConsultations: tenantHealthConsultations,
      socialPrograms: tenantSocial,
      ayudaBeneficiaries: tenantAyudaBeneficiaries,
      uploadedDocuments,
    };
    return JSON.stringify(backupData, null, 2);
  };

  const importDatabaseBackup = (jsonString: string): boolean => {
    if (isMobileCloudOnly) {
      showSyncToast('Restoring or modifying settings is disabled on mobile devices.');
      return false;
    }
    if (currentUser.role !== 'punong_barangay' && currentUser.role !== 'system_admin') {
      showSyncToast('Only the Punong Barangay or System Administrator can restore a database backup.');
      return false;
    }
    try {
      const parsed = JSON.parse(jsonString);
      if (!parsed || typeof parsed !== 'object') return false;
      if (parsed.format !== 'BPMS_STANDALONE_BACKUP_V1') return false;
      if (!parsed.barangay || typeof parsed.barangay !== 'object' || !parsed.barangay.name) return false;

      const stripUnsafeKeys = <T extends Record<string, unknown>>(obj: T): T => {
        const clean: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(obj)) {
          if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
          if (
            (k === 'logoUrl' ||
              k === 'secondaryLogoUrl' ||
              k === 'photoUrl' ||
              k === 'respondentPhotoUrl' ||
              k === 'avatar' ||
              k === 'fileUrl' ||
              k === 'fileDataUrl') &&
            typeof v === 'string' &&
            v
          ) {
            const lower = v.trim().toLowerCase();
            if (
              lower.startsWith('javascript:') ||
              lower.startsWith('vbscript:') ||
              lower.startsWith('data:text/html') ||
              lower.startsWith('data:application/xhtml') ||
              lower.startsWith('data:image/svg') ||
              lower.startsWith('data:text/javascript') ||
              lower.startsWith('data:application/javascript')
            ) {
              continue;
            }
            const isSafeMedia =
              k === 'fileDataUrl'
                ? lower.startsWith('data:application/pdf') ||
                  lower.startsWith('data:image/png') ||
                  lower.startsWith('data:image/jpeg') ||
                  lower.startsWith('data:image/webp') ||
                  lower.startsWith('data:image/gif') ||
                  lower.startsWith('data:text/plain') ||
                  lower.startsWith('data:text/csv') ||
                  lower.startsWith('data:application/msword') ||
                  lower.startsWith('data:application/vnd.')
                : lower.startsWith('https://') ||
                  lower.startsWith('http://') ||
                  (k !== 'fileUrl' &&
                    lower.startsWith('data:image/') &&
                    !lower.startsWith('data:image/svg'));
            if (!isSafeMedia) continue;
          }
          clean[k] = v;
        }
        return clean as T;
      };

      updateTenant(currentTenantId, {
        ...stripUnsafeKeys(parsed.barangay as Record<string, unknown>),
        id: currentTenantId,
      });

      const sanitizeCollection = <T extends { id?: string; tenantId?: string }>(arr: unknown): T[] => {
        if (!Array.isArray(arr)) return [];
        return arr
          .filter((item): item is T => Boolean(item && typeof item === 'object' && !Array.isArray(item) && (item as T).id))
          .map((item) => ({
            ...stripUnsafeKeys(item as unknown as Record<string, unknown>),
            tenantId: currentTenantId,
          })) as T[];
      };

      const replaceTable = async <T extends { id?: string; tenantId?: string }>(
        table: string,
        rows: T[]
      ) => {
        await safeClearTable(table);
        if (rows.length > 0) {
          await safeUpsertRows(table, rows.map((r) => recordToSnake(r)));
        }
      };

      const syncTasks: Promise<unknown>[] = [];

      if (Array.isArray(parsed.users) && parsed.users.length > 0) {
        const restoredUsers = sanitizeCollection<UserAccount>(parsed.users).filter(
          (u) => Boolean(u.name && u.email && u.role)
        );
        if (restoredUsers.length > 0) {
          setAllUsers(restoredUsers);
          syncTasks.push(
            replaceTable(
              'user_accounts',
              restoredUsers.map(({ hasPassword: _hp, ...dbUser }) => dbUser)
            )
          );
          const sessionEmail = (serverSession?.email || '').toLowerCase();
          const matchedUser =
            restoredUsers.find(
              (u) =>
                (serverSession?.userId && u.id === serverSession.userId) ||
                (sessionEmail && (u.email || '').toLowerCase() === sessionEmail)
            ) ||
            restoredUsers.find((u) => u.role === 'punong_barangay') ||
            restoredUsers[0];
          if (matchedUser) {
            setCurrentUserId(matchedUser.id);
          }
        }
      }

      if (parsed.rbacSettings && typeof parsed.rbacSettings === 'object' && !Array.isArray(parsed.rbacSettings)) {
        const rawRbac = parsed.rbacSettings as {
          roleDefinitions?: unknown;
          rolePermissions?: unknown;
          strictPositionAccess?: unknown;
          hideUnauthorizedModules?: unknown;
        };
        const nextDefs =
          Array.isArray(rawRbac.roleDefinitions) && rawRbac.roleDefinitions.length > 0
            ? (rawRbac.roleDefinitions
                .filter(
                  (d): d is RoleDefinition =>
                    Boolean(d && typeof d === 'object' && !Array.isArray(d) && (d as RoleDefinition).role && (d as RoleDefinition).title)
                )
                .map((d) => stripUnsafeKeys(d as unknown as Record<string, unknown>)) as unknown as RoleDefinition[])
            : roleDefinitions;
        const nextPerms: Record<string, string[]> =
          rawRbac.rolePermissions && typeof rawRbac.rolePermissions === 'object' && !Array.isArray(rawRbac.rolePermissions)
            ? Object.fromEntries(
                Object.entries(rawRbac.rolePermissions as Record<string, unknown>)
                  .filter(([k, v]) => k !== '__proto__' && k !== 'constructor' && k !== 'prototype' && Array.isArray(v))
                  .map(([k, v]) => [k, (v as unknown[]).filter((m): m is string => typeof m === 'string')])
              )
            : rolePermissions;
        const nextStrict =
          typeof rawRbac.strictPositionAccess === 'boolean'
            ? rawRbac.strictPositionAccess
            : strictPositionAccess;
        const nextHide =
          typeof rawRbac.hideUnauthorizedModules === 'boolean'
            ? rawRbac.hideUnauthorizedModules
            : hideUnauthorizedModules;

        setRoleDefinitions(nextDefs);
        setRolePermissions(nextPerms);
        setStrictPositionAccessState(nextStrict);
        setHideUnauthorizedModulesState(nextHide);
        syncTasks.push(
          safeUpsertRows('rbac_settings', [
            recordToSnake({
              id: 'default',
              tenantId: currentTenantId,
              rolePermissions: nextPerms,
              roleDefinitions: nextDefs,
              strictPositionAccess: nextStrict,
              hideUnauthorizedModules: nextHide,
            }),
          ])
        );
      }

      if (Array.isArray(parsed.residents)) {
        const rows = sanitizeCollection<Resident>(parsed.residents);
        setResidents(rows);
        syncTasks.push(replaceTable('residents', rows));
      }
      if (Array.isArray(parsed.households)) {
        const rows = sanitizeCollection<Household>(parsed.households);
        setHouseholds(rows);
        syncTasks.push(replaceTable('households', rows));
      }
      if (Array.isArray(parsed.serviceRequests)) {
        const rows = sanitizeCollection<ServiceRequest>(parsed.serviceRequests);
        setServiceRequests(rows);
        syncTasks.push(replaceTable('service_requests', rows));
      }
      if (Array.isArray(parsed.businesses)) {
        const rows = sanitizeCollection<BusinessRecord>(parsed.businesses);
        setBusinesses(rows);
        syncTasks.push(replaceTable('business_records', rows));
      }
      if (Array.isArray(parsed.blotter)) {
        const rows = sanitizeCollection<BlotterIncident>(parsed.blotter);
        setBlotter(rows);
        syncTasks.push(replaceTable('blotter_incidents', rows));
      }
      if (Array.isArray(parsed.luponCases)) {
        const rows = sanitizeCollection<LuponCase>(parsed.luponCases);
        setLuponCases(rows);
        syncTasks.push(replaceTable('lupon_cases', rows));
      }
      if (Array.isArray(parsed.legislation)) {
        const rows = sanitizeCollection<LegislativeMeasure>(parsed.legislation);
        setLegislation(rows);
        syncTasks.push(replaceTable('legislative_measures', rows));
      }
      if (Array.isArray(parsed.ppas)) {
        const rows = sanitizeCollection<BudgetPPA>(parsed.ppas);
        setPpas(rows);
        syncTasks.push(replaceTable('budget_ppas', rows));
      }
      if (Array.isArray(parsed.purchaseRequests)) {
        const rows = sanitizeCollection<PurchaseRequest>(parsed.purchaseRequests);
        setPurchaseRequests(rows);
        syncTasks.push(replaceTable('purchase_requests', rows));
      }
      if (Array.isArray(parsed.rfqs)) {
        const rows = sanitizeCollection<RequestForQuotation>(parsed.rfqs);
        setRfqs(rows);
        syncTasks.push(replaceTable('request_for_quotations', rows));
      }
      if (Array.isArray(parsed.bacResolutions)) {
        const rows = sanitizeCollection<BacResolution>(parsed.bacResolutions);
        setBacResolutions(rows);
        syncTasks.push(replaceTable('bac_resolutions', rows));
      }
      if (Array.isArray(parsed.vouchers)) {
        const rows = sanitizeCollection<DisbursementVoucher>(parsed.vouchers);
        setVouchers(rows);
        syncTasks.push(replaceTable('disbursement_vouchers', rows));
      }
      if (Array.isArray(parsed.projects)) {
        const rows = sanitizeCollection<ProjectRecord>(parsed.projects);
        setProjects(rows);
        syncTasks.push(replaceTable('project_records', rows));
      }
      if (Array.isArray(parsed.dispatches)) {
        const rows = sanitizeCollection<TanodDispatch>(parsed.dispatches);
        setDispatches(rows);
        syncTasks.push(replaceTable('tanod_dispatches', rows));
      }
      if (Array.isArray(parsed.evacuationCenters)) {
        const rows = sanitizeCollection<EvacuationCenter>(parsed.evacuationCenters);
        setEvacuationCenters(rows);
        syncTasks.push(replaceTable('evacuation_centers', rows));
      }
      if (Array.isArray(parsed.reliefDistributions)) {
        const rows = sanitizeCollection<ReliefDistribution>(parsed.reliefDistributions);
        setReliefDistributions(rows);
        syncTasks.push(replaceTable('relief_distributions', rows));
      }
      if (Array.isArray(parsed.calendarEvents)) {
        const rows = sanitizeCollection<CalendarEvent>(parsed.calendarEvents);
        setCalendarEvents(rows);
        syncTasks.push(replaceTable('calendar_events', rows));
      }
      if (Array.isArray(parsed.healthPrograms)) {
        const rows = sanitizeCollection<HealthProgram>(parsed.healthPrograms);
        setHealthPrograms(rows);
        syncTasks.push(replaceTable('health_programs', rows));
      }
      if (Array.isArray(parsed.healthConsultations)) {
        const rows = sanitizeCollection<HealthConsultation>(parsed.healthConsultations);
        setHealthConsultations(rows);
        syncTasks.push(replaceTable('health_consultations', rows));
      }
      if (Array.isArray(parsed.socialPrograms)) {
        const rows = sanitizeCollection<SocialProgram>(parsed.socialPrograms);
        setSocialPrograms(rows);
        syncTasks.push(replaceTable('social_programs', rows));
      }
      if (Array.isArray(parsed.ayudaBeneficiaries)) {
        const rows = sanitizeCollection<AyudaBeneficiary>(parsed.ayudaBeneficiaries);
        setAyudaBeneficiaries(rows);
        syncTasks.push(replaceTable('ayuda_beneficiaries', rows));
      }
      if (Array.isArray(parsed.auditLogs)) {
        const rows = sanitizeCollection<AuditLog>(parsed.auditLogs);
        setAuditLogs(rows);
        syncTasks.push(replaceTable('audit_logs', rows));
      }
      if (Array.isArray(parsed.uploadedDocuments)) {
        const rows = sanitizeCollection<UploadedDocumentRecord>(parsed.uploadedDocuments);
        setUploadedDocuments(rows);
        syncTasks.push(replaceTable('uploaded_documents', rows));
      }

      void Promise.all(syncTasks).then(() => {
        logAudit(
          'DATABASE_RESTORED',
          'Database Admin',
          currentTenantId,
          `Restored complete database snapshot for ${parsed.barangay.name}`
        );
      });
      return true;
    } catch (e) {
      console.error('Import failed', e);
      return false;
    }
  };

  const generateSqlDump = (): string => {
    const now = new Date().toISOString();
    const nowMs = Date.now();
    const esc = (v: string | undefined) => String(v || '').replace(/'/g, "''");
    const profileJson = esc(JSON.stringify(currentTenant));
    return `-- ====================================================================
-- SINGLE-TENANT BARANGAY DATABASE SCHEMA & PROFILE SEED (SQLITE)
-- Target Engine: SQLite 3
-- Generated on: ${now}
-- Dedicated LGU: ${currentTenant.name} (${currentTenant.municipalityOrCity}, ${currentTenant.province})
-- ====================================================================

CREATE TABLE IF NOT EXISTS bpms_records (
  collection TEXT NOT NULL,
  id TEXT NOT NULL,
  payload TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  PRIMARY KEY (collection, id)
);

CREATE INDEX IF NOT EXISTS idx_bpms_records_updated_at ON bpms_records (updated_at);
CREATE INDEX IF NOT EXISTS idx_bpms_records_collection ON bpms_records (collection);

CREATE TABLE IF NOT EXISTS bpms_auth_credentials (
  user_id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

INSERT INTO bpms_records (collection, id, payload, updated_at, deleted_at)
VALUES ('barangay_profile', '${esc(currentTenant.id)}', '${profileJson}', ${nowMs}, NULL)
ON CONFLICT(collection, id) DO UPDATE SET
  payload = excluded.payload,
  updated_at = excluded.updated_at,
  deleted_at = NULL;
`;
  };

  const getNextSequence = (codes: string[], prefix: string, pad: number, minNext = 1): string => {
    let maxNum = minNext - 1;
    for (const code of codes) {
      if (!code) continue;
      const match = code.match(/(\d+)$/);
      if (match) {
        const parsed = parseInt(match[1], 10);
        if (!Number.isNaN(parsed) && parsed > maxNum) {
          maxNum = parsed;
        }
      }
    }
    return `${prefix}${String(maxNum + 1).padStart(pad, '0')}`;
  };

  const normalizePersonName = (val?: string): string =>
    String(val || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const getResidentOpenCases = (residentId?: string, residentName?: string): ResidentOpenCaseSummary => {
    const resident = residentId ? tenantResidents.find((r) => r.id === residentId) : undefined;
    const candidateNames = new Set<string>();
    if (residentName) {
      const cleaned = normalizePersonName(residentName.replace(/\([^)]*\)/g, ' '));
      if (cleaned) candidateNames.add(cleaned);
    }
    if (resident) {
      const firstLast = normalizePersonName(`${resident.firstName} ${resident.lastName}`);
      const full = normalizePersonName(`${resident.firstName} ${resident.middleName || ''} ${resident.lastName}`);
      const lastFirst = normalizePersonName(`${resident.lastName} ${resident.firstName}`);
      if (firstLast) candidateNames.add(firstLast);
      if (full) candidateNames.add(full);
      if (lastFirst) candidateNames.add(lastFirst);
    }

    const matchesParty = (partyResidentId?: string, partyName?: string): boolean => {
      if (residentId && partyResidentId && partyResidentId === residentId) return true;
      if (candidateNames.size === 0 || !partyName) return false;
      const normParty = normalizePersonName(partyName);
      if (!normParty) return false;
      if (candidateNames.has(normParty)) return true;
      if (resident) {
        const first = normalizePersonName(resident.firstName);
        const last = normalizePersonName(resident.lastName);
        if (first && last) {
          const tokens = normParty.split(' ');
          if (tokens.includes(first) && tokens.includes(last)) return true;
        }
      }
      return false;
    };

    const openLuponCases = tenantLupon.filter((kp) => {
      const isOpen = kp.stage !== 'settled' && kp.stage !== 'dismissed';
      if (!isOpen) return false;
      return (
        matchesParty(kp.complainantResidentId, kp.complainantName) ||
        matchesParty(kp.respondentResidentId, kp.respondentName)
      );
    });

    const openBlotters = tenantBlotter.filter((blt) => {
      if (blt.status === 'settled' || blt.status === 'dismissed') return false;
      if (blt.status === 'referred_to_lupon') {
        const linkedKp = tenantLupon.find(
          (kp) => kp.id === blt.linkedLuponCaseId || kp.blotterId === blt.id
        );
        if (linkedKp && (linkedKp.stage === 'settled' || linkedKp.stage === 'dismissed')) {
          return false;
        }
      }
      return (
        matchesParty(blt.complainantResidentId, blt.complainantName) ||
        matchesParty(blt.respondentResidentId, blt.respondentName)
      );
    });

    return {
      openBlotters,
      openLuponCases,
      hasOpenCase: openBlotters.length > 0 || openLuponCases.length > 0,
    };
  };

  const findDuplicateServiceRequest = (
    residentId: string,
    certificateType: CertificateType,
    businessName?: string
  ): ServiceRequest | null => {
    const cleanBiz = (businessName || '').trim().toLowerCase();
    return (
      tenantRequests.find((req) => {
        if (req.status === 'rejected' || req.status === 'cancelled') return false;
        if (req.residentId !== residentId) return false;
        if (req.certificateType !== certificateType) return false;
        if (certificateType === 'business_clearance' && cleanBiz) {
          return (
            (req.applicantName || '').toLowerCase().includes(cleanBiz) ||
            (req.purpose || '').toLowerCase().includes(cleanBiz)
          );
        }
        return true;
      }) || null
    );
  };

  const checkServiceRequestEligibility = (
    residentId: string,
    certificateType: CertificateType,
    applicantName?: string,
    businessName?: string
  ): ValidationResult => {
    const openCases = getResidentOpenCases(residentId, applicantName);
    if (openCases.hasOpenCase) {
      const refs = [
        ...openCases.openBlotters.map((b) => `${b.entryNumber} (${b.status.replace(/_/g, ' ')})`),
        ...openCases.openLuponCases.map((k) => `${k.docketNumber} (${k.stage.replace(/_/g, ' ')})`),
      ];
      return {
        valid: false,
        title: 'Statutory Hold: Open Blotter / Lupon Case',
        message: `Clearance and permit requests are blocked while this resident has unresolved Blotter or Lupon records: ${refs.join(', ')}.`,
        suggestedAction:
          'Resolve, settle, mediate, or dismiss the open case(s) in Blotter & Lupon before issuing any clearance or permit.',
      };
    }

    const duplicate = findDuplicateServiceRequest(residentId, certificateType, businessName);
    if (duplicate) {
      return {
        valid: false,
        title: 'Duplicate Request Blocked (One-Time Issuance)',
        message: `A ${certificateType.replace(/_/g, ' ')} request already exists for this resident (${duplicate.referenceNumber}, status: ${duplicate.status.replace(/_/g, ' ')}). Multiple requests of the same type are not permitted.`,
        suggestedAction: `Open existing request ${duplicate.referenceNumber} instead of creating a duplicate entry.`,
      };
    }

    return { valid: true };
  };

  const addResident = (
    r: Omit<Resident, 'id' | 'tenantId' | 'dateRegistered' | 'updatedAt' | 'recordNumber'>
  ): Resident => {
    if (isMobileCloudOnly) {
      showSyncToast('Adding new records is disabled on mobile devices.');
      const today = new Date().toISOString().split('T')[0];
      return {
        ...r,
        id: 'blocked-mobile',
        tenantId: currentTenantId,
        recordNumber: '',
        dateRegistered: today,
        updatedAt: today,
      };
    }
    const newId = `res-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const newRecordNumber = getNextSequence(
      tenantResidents.map((item) => item.recordNumber),
      `RBI-${new Date().getFullYear()}-`,
      3,
      1
    );
    const today = new Date().toISOString().split('T')[0];
    const cleanHouseholdId = (r.householdId || '').trim();
    const isHead = Boolean(r.isHouseholdHead || r.relationshipToHead === 'Head');
    const rawIncome = Number(r.monthlyIncome ?? 0);
    const newResident: Resident = {
      ...r,
      firstName: r.firstName.trim(),
      middleName: r.middleName?.trim() || '',
      lastName: r.lastName.trim(),
      suffix: r.suffix?.trim() || '',
      alias: r.alias?.trim() || undefined,
      birthDate: r.birthDate?.trim() || '',
      gender: r.gender || 'Male',
      civilStatus: r.civilStatus || 'Single',
      citizenship: r.citizenship?.trim() || 'Filipino',
      occupation: r.occupation?.trim() || '',
      monthlyIncome: Number.isFinite(rawIncome) && rawIncome >= 0 ? rawIncome : 0,
      contactNumber: r.contactNumber?.trim() || '',
      email: r.email?.trim() || '',
      purok: r.purok?.trim() || currentTenant.puroks[0] || '',
      streetAddress: r.streetAddress?.trim() || '',
      photoUrl: r.photoUrl || '',
      householdId: cleanHouseholdId,
      isHouseholdHead: isHead,
      relationshipToHead: r.relationshipToHead?.trim() || (isHead ? 'Head' : 'Member'),
      residencyStatus: r.residencyStatus || 'Permanent',
      residencyDate: r.residencyDate?.trim() || today,
      isRegisteredVoter: Boolean(r.isRegisteredVoter),
      voterPrecinct: r.voterPrecinct?.trim() || '',
      isSeniorCitizen: Boolean(r.isSeniorCitizen),
      isPWD: Boolean(r.isPWD),
      is4PsBeneficiary: Boolean(r.is4PsBeneficiary),
      isSoloParent: Boolean(r.isSoloParent),
      isFirstTimeJobseeker: Boolean(r.isFirstTimeJobseeker),
      emergencyContactName: r.emergencyContactName?.trim() || '',
      emergencyContactPhone: r.emergencyContactPhone?.trim() || '',
      verifiedBy: r.verifiedBy?.trim() || currentUser.name,
      id: newId,
      tenantId: currentTenantId,
      recordNumber: newRecordNumber,
      dateRegistered: today,
      updatedAt: today,
    };
    setResidents((prev) => [newResident, ...prev]);

    if (cleanHouseholdId) {
      setHouseholds((prev) =>
        prev.map((h) => {
          if (h.id !== cleanHouseholdId) return h;
          const nextIds = Array.from(new Set([...(h.memberResidentIds || []), newId]));
          const nextCount = Math.max(nextIds.length, (h.memberCount || 0) + 1);
          void safeUpdateRow(
            'households',
            h.id,
            recordToSnake({ memberResidentIds: nextIds, memberCount: nextCount })
          );
          return { ...h, memberResidentIds: nextIds, memberCount: nextCount };
        })
      );
    }

    void (async () => {
      let compactPhoto = newResident.photoUrl;
      if (newResident.photoUrl && newResident.photoUrl.startsWith('data:image/')) {
        try {
          compactPhoto = await compressDataUrlForCloud(newResident.photoUrl, 360, 0.78);
        } catch {
          compactPhoto = newResident.photoUrl;
        }
      }
      const persisted =
        compactPhoto !== newResident.photoUrl ? { ...newResident, photoUrl: compactPhoto } : newResident;
      if (compactPhoto !== newResident.photoUrl) {
        setResidents((prev) => prev.map((item) => (item.id === newId ? persisted : item)));
      }
      await safeUpsertRows('residents', [recordToSnake(persisted)]);
    })();

    logAudit(
      'RESIDENT_REGISTERED',
      'Resident Profiling',
      newRecordNumber,
      `Registered resident ${newResident.firstName} ${newResident.lastName} in ${newResident.purok}`
    );
    return newResident;
  };

  const updateResident = (id: string, updates: Partial<Resident>) => {
    const existing = residents.find((r) => r.id === id);
    const today = new Date().toISOString().split('T')[0];
    const cleanUpdates: Partial<Resident> = {
      ...updates,
      ...(updates.firstName !== undefined ? { firstName: updates.firstName.trim() } : {}),
      ...(updates.middleName !== undefined ? { middleName: updates.middleName.trim() } : {}),
      ...(updates.lastName !== undefined ? { lastName: updates.lastName.trim() } : {}),
      ...(updates.suffix !== undefined ? { suffix: updates.suffix.trim() } : {}),
      ...(updates.citizenship !== undefined ? { citizenship: updates.citizenship.trim() || 'Filipino' } : {}),
      ...(updates.streetAddress !== undefined ? { streetAddress: updates.streetAddress.trim() } : {}),
      ...(updates.occupation !== undefined ? { occupation: updates.occupation.trim() } : {}),
      ...(updates.monthlyIncome !== undefined
        ? {
            monthlyIncome:
              Number.isFinite(Number(updates.monthlyIncome)) && Number(updates.monthlyIncome) >= 0
                ? Number(updates.monthlyIncome)
                : 0,
          }
        : {}),
      ...(updates.contactNumber !== undefined ? { contactNumber: updates.contactNumber.trim() } : {}),
      ...(updates.email !== undefined ? { email: updates.email.trim() } : {}),
      ...(updates.purok !== undefined ? { purok: updates.purok.trim() } : {}),
      ...(updates.householdId !== undefined ? { householdId: updates.householdId.trim() } : {}),
      ...(updates.voterPrecinct !== undefined ? { voterPrecinct: updates.voterPrecinct.trim() } : {}),
      ...(updates.emergencyContactName !== undefined
        ? { emergencyContactName: updates.emergencyContactName.trim() }
        : {}),
      ...(updates.emergencyContactPhone !== undefined
        ? { emergencyContactPhone: updates.emergencyContactPhone.trim() }
        : {}),
      updatedAt: today,
    };

    const mergedResident: Resident | null = existing
      ? normalizeResidentRecord({ ...existing, ...cleanUpdates, id }, currentTenantId)
      : null;

    setResidents((prev) =>
      prev.map((r) => (r.id === id ? (mergedResident || { ...r, ...cleanUpdates, updatedAt: today }) : r))
    );

    if (cleanUpdates.firstName || cleanUpdates.lastName) {
      const nextHeadName = `${cleanUpdates.firstName ?? existing?.firstName ?? ''} ${cleanUpdates.lastName ?? existing?.lastName ?? ''}`.trim();
      setHouseholds((prev) =>
        prev.map((h) => {
          if (h.headResidentId === id) {
            void safeUpdateRow('households', h.id, recordToSnake({ headName: nextHeadName }));
            return { ...h, headName: nextHeadName };
          }
          return h;
        })
      );
    }

    if (cleanUpdates.householdId !== undefined && existing && cleanUpdates.householdId !== existing.householdId) {
      const oldHhId = existing.householdId;
      const nextHhId = cleanUpdates.householdId;
      setHouseholds((prev) =>
        prev.map((h) => {
          if (oldHhId && h.id === oldHhId) {
            const nextIds = (h.memberResidentIds || []).filter((mid) => mid !== id);
            const nextCount = Math.max(0, nextIds.length);
            void safeUpdateRow(
              'households',
              h.id,
              recordToSnake({ memberResidentIds: nextIds, memberCount: nextCount })
            );
            return { ...h, memberResidentIds: nextIds, memberCount: nextCount };
          }
          if (nextHhId && h.id === nextHhId) {
            const nextIds = Array.from(new Set([...(h.memberResidentIds || []), id]));
            const nextCount = Math.max(nextIds.length, (h.memberCount || 0) + 1);
            void safeUpdateRow(
              'households',
              h.id,
              recordToSnake({ memberResidentIds: nextIds, memberCount: nextCount })
            );
            return { ...h, memberResidentIds: nextIds, memberCount: nextCount };
          }
          return h;
        })
      );
    }

    void (async () => {
      let compactPhoto = cleanUpdates.photoUrl;
      if (cleanUpdates.photoUrl && cleanUpdates.photoUrl.startsWith('data:image/')) {
        try {
          compactPhoto = await compressDataUrlForCloud(cleanUpdates.photoUrl, 360, 0.78);
        } catch {
          compactPhoto = cleanUpdates.photoUrl;
        }
      }
      const finalUpdates: Partial<Resident> = {
        ...cleanUpdates,
        ...(compactPhoto !== undefined ? { photoUrl: compactPhoto } : {}),
        updatedAt: today,
      };
      if (compactPhoto && compactPhoto !== cleanUpdates.photoUrl) {
        setResidents((prev) => prev.map((r) => (r.id === id ? { ...r, photoUrl: compactPhoto } : r)));
      }
      if (mergedResident) {
        const fullPersisted: Resident = {
          ...mergedResident,
          ...(compactPhoto !== undefined ? { photoUrl: compactPhoto } : {}),
          updatedAt: today,
        };
        await safeUpsertRows('residents', [recordToSnake(fullPersisted)]);
      } else {
        await safeUpdateRow('residents', id, recordToSnake(finalUpdates));
      }
    })();

    logAudit('RESIDENT_UPDATED', 'Resident Profiling', existing?.recordNumber || id, `Updated profile details for resident ID ${id}`);
  };

  const deleteResident = (id: string) => {
    if (isMobileCloudOnly) {
      showSyncToast('Deleting records is disabled on mobile devices.');
      return;
    }
    const existing = residents.find((r) => r.id === id);
    if (!existing) return;

    setResidents((prev) => prev.filter((r) => r.id !== id));

    if (existing.householdId) {
      setHouseholds((prev) =>
        prev.map((h) => {
          if (h.id === existing.householdId) {
            const nextIds = (h.memberResidentIds || []).filter((mid) => mid !== id);
            const nextCount = Math.max(0, nextIds.length || (h.memberCount || 1) - 1);
            void safeUpdateRow(
              'households',
              h.id,
              recordToSnake({ memberResidentIds: nextIds, memberCount: nextCount })
            );
            return { ...h, memberResidentIds: nextIds, memberCount: nextCount };
          }
          return h;
        })
      );
    }

    void safeDeleteRow('residents', id);
    logAudit(
      'RESIDENT_DELETED',
      'Resident Profiling',
      existing.recordNumber || id,
      `Deleted resident record ${existing.firstName} ${existing.lastName} (${existing.recordNumber})`
    );
  };

  const addHousehold = (
    hh: Omit<Household, 'id' | 'tenantId' | 'lastSurveyDate' | 'householdNumber'>,
    extraMembers: Array<{ residentId: string; relationship: string }> = []
  ): Household => {
    if (isMobileCloudOnly) {
      showSyncToast('Adding new records is disabled on mobile devices.');
      return {
        ...hh,
        id: 'blocked-mobile',
        tenantId: currentTenantId,
        householdNumber: '',
        lastSurveyDate: new Date().toISOString().split('T')[0],
      };
    }
    const newId = `hh-${Date.now()}`;
    const nextNum =
      tenantHouseholds.reduce((max, item) => {
        const match = item.householdNumber?.match(/(\d+)$/);
        return Math.max(max, match ? parseInt(match[1], 10) : 0);
      }, 0) + 1;
    const newHhNumber = `HH-01-${String(nextNum).padStart(3, '0')}`;
    const extraRelMap = new Map<string, string>();
    for (const m of extraMembers) {
      const rid = (m.residentId || '').trim();
      if (!rid || rid === hh.headResidentId) continue;
      extraRelMap.set(rid, (m.relationship || '').trim() || 'Member');
    }
    const initialMemberIds = Array.from(
      new Set([hh.headResidentId, ...(hh.memberResidentIds || []), ...extraRelMap.keys()].filter(Boolean))
    );
    const today = new Date().toISOString().split('T')[0];
    const newHousehold: Household = {
      ...hh,
      id: newId,
      tenantId: currentTenantId,
      householdNumber: newHhNumber,
      memberResidentIds: initialMemberIds,
      memberCount: Math.max(1, initialMemberIds.length),
      lastSurveyDate: today,
    };

    const linkedIdsSet = new Set(initialMemberIds);
    const displacedFromHouseholds = new Map<string, Set<string>>();
    for (const r of residents) {
      if (linkedIdsSet.has(r.id) && r.householdId && r.householdId !== newId) {
        const set = displacedFromHouseholds.get(r.householdId) || new Set<string>();
        set.add(r.id);
        displacedFromHouseholds.set(r.householdId, set);
      }
    }

    setHouseholds((prev) => {
      const cleanedPrev = prev.map((existingHh) => {
        const removed = displacedFromHouseholds.get(existingHh.id);
        if (!removed) return existingHh;
        const remainingIds = (existingHh.memberResidentIds || []).filter((id) => !removed.has(id));
        return { ...existingHh, memberResidentIds: remainingIds, memberCount: remainingIds.length };
      });
      return [newHousehold, ...cleanedPrev];
    });

    const updatedResidentsToPersist: Array<{
      id: string;
      patch: Partial<Resident>;
      full?: Resident;
    }> = [];

    if (linkedIdsSet.size > 0) {
      setResidents((prev) =>
        prev.map((r) => {
          if (!linkedIdsSet.has(r.id)) return r;
          const isHead = r.id === hh.headResidentId;
          const nextRel = isHead ? 'Head' : extraRelMap.get(r.id) || r.relationshipToHead || 'Member';
          const patch: Partial<Resident> = {
            householdId: newId,
            isHouseholdHead: isHead,
            relationshipToHead: nextRel,
            updatedAt: today,
          };
          const full: Resident = { ...r, ...patch };
          updatedResidentsToPersist.push({ id: r.id, patch, full });
          return full;
        })
      );
    }

    void (async () => {
      await safeUpsertRows('households', [recordToSnake(newHousehold)]);
      for (const [oldHhId, removedSet] of displacedFromHouseholds.entries()) {
        const oldHh = households.find((h) => h.id === oldHhId);
        if (oldHh) {
          const remainingIds = (oldHh.memberResidentIds || []).filter((id) => !removedSet.has(id));
          await safeUpdateRow(
            'households',
            oldHhId,
            recordToSnake({ memberResidentIds: remainingIds, memberCount: remainingIds.length })
          );
        }
      }
      for (const entry of updatedResidentsToPersist) {
        const ok = await safeUpdateRow('residents', entry.id, recordToSnake(entry.patch));
        if (!ok && entry.full) {
          await safeUpsertRows('residents', [recordToSnake(entry.full)]);
        }
      }
    })();

    logAudit(
      'HOUSEHOLD_CREATED',
      'Household & Census',
      newHhNumber,
      `Added household headed by ${newHousehold.headName} in ${newHousehold.purok} (${newHousehold.memberCount} member${newHousehold.memberCount === 1 ? '' : 's'})`
    );
    return newHousehold;
  };

  const addHouseholdMember = (householdId: string, residentId: string, relationshipToHead: string) => {
    const targetHh = households.find((h) => h.id === householdId);
    const targetRes = residents.find((r) => r.id === residentId);
    if (!targetHh || !targetRes) return;

    const today = new Date().toISOString().split('T')[0];
    const cleanRel = relationshipToHead.trim() || 'Member';
    const isHead = targetHh.headResidentId === residentId;
    const prevHhId = targetRes.householdId;

    const updatedResident: Resident = {
      ...targetRes,
      householdId,
      isHouseholdHead: isHead,
      relationshipToHead: isHead ? 'Head' : cleanRel,
      updatedAt: today,
    };

    setResidents((prev) => prev.map((r) => (r.id === residentId ? updatedResident : r)));

    const currentLinkedIds = residents
      .filter((r) => r.householdId === householdId)
      .map((r) => r.id);
    const nextMemberIds = Array.from(
      new Set([...(targetHh.memberResidentIds || []), ...currentLinkedIds, residentId])
    );

    setHouseholds((prev) =>
      prev.map((h) => {
        if (h.id === householdId) {
          return { ...h, memberResidentIds: nextMemberIds, memberCount: nextMemberIds.length };
        }
        if (prevHhId && prevHhId !== householdId && h.id === prevHhId) {
          const remainingIds = (h.memberResidentIds || []).filter((id) => id !== residentId);
          return { ...h, memberResidentIds: remainingIds, memberCount: remainingIds.length };
        }
        return h;
      })
    );

    void (async () => {
      const resOk = await safeUpdateRow(
        'residents',
        residentId,
        recordToSnake({
          householdId,
          isHouseholdHead: isHead,
          relationshipToHead: isHead ? 'Head' : cleanRel,
          updatedAt: today,
        })
      );
      if (!resOk) {
        await safeUpsertRows('residents', [recordToSnake(updatedResident)]);
      }

      const hhOk = await safeUpdateRow(
        'households',
        householdId,
        recordToSnake({ memberResidentIds: nextMemberIds, memberCount: nextMemberIds.length })
      );
      if (!hhOk) {
        await safeUpsertRows('households', [
          recordToSnake({ ...targetHh, memberResidentIds: nextMemberIds, memberCount: nextMemberIds.length }),
        ]);
      }

      if (prevHhId && prevHhId !== householdId) {
        const oldHh = households.find((h) => h.id === prevHhId);
        if (oldHh) {
          const remainingIds = (oldHh.memberResidentIds || []).filter((id) => id !== residentId);
          await safeUpdateRow(
            'households',
            prevHhId,
            recordToSnake({ memberResidentIds: remainingIds, memberCount: remainingIds.length })
          );
        }
      }
    })();

    logAudit(
      'HOUSEHOLD_MEMBER_ADDED',
      'Household & Census',
      targetHh.householdNumber,
      `Added ${targetRes.firstName} ${targetRes.lastName} (${cleanRel}) to household ${targetHh.householdNumber}`
    );
  };

  const removeHouseholdMember = (householdId: string, residentId: string) => {
    const targetHh = households.find((h) => h.id === householdId);
    const targetRes = residents.find((r) => r.id === residentId);
    if (!targetHh || !targetRes) return;
    if (targetHh.headResidentId === residentId) return;

    const today = new Date().toISOString().split('T')[0];

    setResidents((prev) =>
      prev.map((r) =>
        r.id === residentId
          ? { ...r, householdId: '', isHouseholdHead: false, relationshipToHead: 'Unassigned', updatedAt: today }
          : r
      )
    );

    const remainingIds = Array.from(
      new Set([
        ...(targetHh.memberResidentIds || []),
        ...residents.filter((r) => r.householdId === householdId).map((r) => r.id),
      ])
    ).filter((id) => id !== residentId);

    setHouseholds((prev) =>
      prev.map((h) =>
        h.id === householdId
          ? { ...h, memberResidentIds: remainingIds, memberCount: Math.max(1, remainingIds.length) }
          : h
      )
    );

    void Promise.all([
      safeUpdateRow(
        'residents',
        residentId,
        recordToSnake({
          householdId: '',
          isHouseholdHead: false,
          relationshipToHead: 'Unassigned',
          updatedAt: today,
        })
      ),
      safeUpdateRow(
        'households',
        householdId,
        recordToSnake({
          memberResidentIds: remainingIds,
          memberCount: Math.max(1, remainingIds.length),
        })
      ),
    ]);

    logAudit(
      'HOUSEHOLD_MEMBER_REMOVED',
      'Household & Census',
      targetHh.householdNumber,
      `Removed ${targetRes.firstName} ${targetRes.lastName} from household ${targetHh.householdNumber}`
    );
  };

  const updateHousehold = (id: string, updates: Partial<Household>) => {
    setHouseholds((prev) => prev.map((h) => (h.id === id ? { ...h, ...updates } : h)));
    void safeUpdateRow('households', id, recordToSnake(updates));
    logAudit('HOUSEHOLD_UPDATED', 'Household & Census', id, `Updated household details for ${id}`);
  };

  const deleteHousehold = (id: string) => {
    if (isMobileCloudOnly) {
      showSyncToast('Deleting records is disabled on mobile devices.');
      return;
    }
    const existing = households.find((h) => h.id === id);
    if (!existing) return;
    setHouseholds((prev) => prev.filter((h) => h.id !== id));
    const affectedResidents = residents.filter((r) => r.householdId === id);
    if (affectedResidents.length > 0) {
      setResidents((prev) =>
        prev.map((r) =>
          r.householdId === id ? { ...r, householdId: '', isHouseholdHead: false } : r
        )
      );
      affectedResidents.forEach((r) => {
        void safeUpdateRow('residents', r.id, recordToSnake({ householdId: '', isHouseholdHead: false }));
      });
    }
    void safeDeleteRow('households', id);
    logAudit(
      'HOUSEHOLD_DELETED',
      'Household & Census',
      existing.householdNumber || id,
      `Deleted household unit ${existing.householdNumber} headed by ${existing.headName}`
    );
  };

  const createServiceRequest = (
    req: Omit<ServiceRequest, 'id' | 'tenantId' | 'dateRequested' | 'status' | 'referenceNumber'>
  ): ServiceRequest | null => {
    if (isMobileCloudOnly) {
      showSyncToast('Adding new records is disabled on mobile devices.');
      return null;
    }
    const bizMatch = req.applicantName.match(/\(([^)]+)\)$/);
    const businessNameHint = req.certificateType === 'business_clearance' ? bizMatch?.[1] : undefined;
    const eligibility = checkServiceRequestEligibility(
      req.residentId,
      req.certificateType,
      req.applicantName,
      businessNameHint
    );
    if (!eligibility.valid) {
      logAudit(
        'SERVICE_REQUEST_BLOCKED',
        'Frontline Services',
        req.applicantName,
        `${eligibility.title}: ${eligibility.message}`,
        'BLOCKED'
      );
      return null;
    }

    const newId = `req-${Date.now()}`;
    const refNum = getNextSequence(
      tenantRequests.map((item) => item.referenceNumber),
      `REQ-${new Date().getFullYear()}-`,
      4,
      1
    );
    const initialStatus = req.isExempted ? 'pending_approval' : 'pending_payment';
    const newRequest: ServiceRequest = {
      ...req,
      id: newId,
      tenantId: currentTenantId,
      referenceNumber: refNum,
      status: initialStatus,
      dateRequested: new Date().toISOString().split('T')[0],
    };
    setServiceRequests((prev) => [newRequest, ...prev]);
    void safeUpsertRows('service_requests', [recordToSnake(newRequest)]);
    logAudit(
      'SERVICE_REQUEST_CREATED',
      'Frontline Services',
      refNum,
      `Filed request for ${req.certificateType} for ${req.applicantName}. Exemption: ${req.isExempted ? 'YES' : 'NO'}`
    );
    return newRequest;
  };

  const processPayment = (
    requestId: string,
    paymentMethod: 'Cash' | 'Digital LGU Pay',
    cashierName: string
  ) => {
    const orNumber = getNextSequence(
      tenantRequests.map((item) => item.receiptNumber || ''),
      `OR-${new Date().getFullYear()}-`,
      4,
      1
    );
    const paymentDate = new Date().toISOString().split('T')[0];
    const updates: Partial<ServiceRequest> = {
      status: 'pending_approval',
      receiptNumber: orNumber,
      paymentDate,
      paymentMethod,
      cashierName,
    };
    setServiceRequests((prev) =>
      prev.map((r) => (r.id === requestId ? { ...r, ...updates } : r))
    );
    void safeUpdateRow('service_requests', requestId, recordToSnake(updates));
    const req = serviceRequests.find((r) => r.id === requestId);
    logAudit(
      'PAYMENT_COLLECTED',
      'Frontline Services',
      orNumber,
      `Collected payment of ₱${req?.feeAmount} for request ${req?.referenceNumber} (${req?.applicantName}) via ${paymentMethod}`,
      'SUCCESS',
      { category: 'Core Administration' }
    );
  };

  const generateSecureHexToken = (byteLength: number): string => {
    const bytes = new Uint8Array(byteLength);
    if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
      globalThis.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < byteLength; i += 1) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  };

  const approveServiceRequest = (requestId: string, approverName: string) => {
    const hash = `SHA256-${generateSecureHexToken(8)}`;
    const qrCode = `VERIF-SI-${generateSecureHexToken(4)}`;
    const today = new Date().toISOString().split('T')[0];
    const expiry = new Date();
    expiry.setDate(expiry.getDate() + 30);
    const validUntil = expiry.toISOString().split('T')[0];

    const updates: Partial<ServiceRequest> = {
      status: 'issued',
      approvedBy: approverName,
      approvalDate: today,
      dateIssued: today,
      validUntil,
      documentHash: hash,
      qrVerificationCode: qrCode,
    };

    setServiceRequests((prev) =>
      prev.map((r) => (r.id === requestId ? { ...r, ...updates } : r))
    );
    void safeUpdateRow('service_requests', requestId, recordToSnake(updates));
    const req = serviceRequests.find((r) => r.id === requestId);
    logAudit(
      'CERTIFICATE_APPROVED',
      'Frontline Services',
      req?.referenceNumber || requestId,
      `Approved and issued official ${req?.certificateType} with QR verification ${qrCode}`
    );
  };

  const rejectServiceRequest = (requestId: string, reason: string) => {
    const updates: Partial<ServiceRequest> = {
      status: 'rejected',
      rejectionReason: reason,
    };
    setServiceRequests((prev) =>
      prev.map((r) => (r.id === requestId ? { ...r, ...updates } : r))
    );
    void safeUpdateRow('service_requests', requestId, recordToSnake(updates));
    logAudit('CERTIFICATE_REJECTED', 'Frontline Services', requestId, `Disapproved request. Reason: ${reason}`, 'WARNING');
  };

  const updateServiceRequest = (id: string, updates: Partial<ServiceRequest>) => {
    const existing = serviceRequests.find((r) => r.id === id);
    setServiceRequests((prev) => prev.map((r) => (r.id === id ? { ...r, ...updates } : r)));
    void safeUpdateRow('service_requests', id, recordToSnake(updates));
    logAudit(
      'SERVICE_REQUEST_UPDATED',
      'Frontline Services',
      existing?.referenceNumber || id,
      `Updated service request details for ${updates.applicantName || existing?.applicantName || id}`
    );
  };

  const deleteServiceRequest = (id: string) => {
    if (isMobileCloudOnly) {
      showSyncToast('Deleting records is disabled on mobile devices.');
      return;
    }
    const existing = serviceRequests.find((r) => r.id === id);
    if (!existing) return;
    setServiceRequests((prev) => prev.filter((r) => r.id !== id));
    void safeDeleteRow('service_requests', id);
    logAudit(
      'SERVICE_REQUEST_DELETED',
      'Frontline Services',
      existing.referenceNumber || id,
      `Deleted service request ${existing.referenceNumber} (${existing.applicantName})`
    );
  };

  const addBusiness = (biz: Omit<BusinessRecord, 'id' | 'tenantId' | 'businessId'>): BusinessRecord => {
    if (isMobileCloudOnly) {
      showSyncToast('Adding new records is disabled on mobile devices.');
      return {
        ...biz,
        id: 'blocked-mobile',
        tenantId: currentTenantId,
        businessId: '',
      };
    }
    const newId = `biz-${Date.now()}`;
    const newBizId = getNextSequence(
      tenantBusinesses.map((item) => item.businessId),
      `BIZ-${new Date().getFullYear()}-`,
      3,
      1
    );
    const newRecord: BusinessRecord = {
      ...biz,
      id: newId,
      tenantId: currentTenantId,
      businessId: newBizId,
    };
    setBusinesses((prev) => [newRecord, ...prev]);
    void safeUpsertRows('business_records', [recordToSnake(newRecord)]);
    logAudit(
      'BUSINESS_REGISTERED',
      'Business Permits',
      newBizId,
      `Registered business ${newRecord.businessName} owned by ${newRecord.ownerName}`
    );
    return newRecord;
  };

  const updateBusiness = (id: string, updates: Partial<BusinessRecord>) => {
    setBusinesses((prev) => prev.map((b) => (b.id === id ? { ...b, ...updates } : b)));
    void safeUpdateRow('business_records', id, recordToSnake(updates));
    logAudit('BUSINESS_UPDATED', 'Business Permits', id, `Updated business details for ${id}`);
  };

  const updateBusinessStatus = (id: string, status: BusinessRecord['permitStatus']) => {
    setBusinesses((prev) => prev.map((b) => (b.id === id ? { ...b, permitStatus: status } : b)));
    void safeUpdateRow('business_records', id, recordToSnake({ permitStatus: status }));
    logAudit('BUSINESS_STATUS_UPDATED', 'Business Permits', id, `Updated business permit status to ${status}`);
  };

  const deleteBusiness = (id: string) => {
    if (isMobileCloudOnly) {
      showSyncToast('Deleting records is disabled on mobile devices.');
      return;
    }
    const existing = businesses.find((b) => b.id === id);
    if (!existing) return;
    setBusinesses((prev) => prev.filter((b) => b.id !== id));
    void safeDeleteRow('business_records', id);
    logAudit(
      'BUSINESS_DELETED',
      'Business Permits',
      existing.businessId || id,
      `Deleted business record ${existing.businessName} (${existing.businessId})`
    );
  };

  const addBlotter = (
    blt: Omit<BlotterIncident, 'id' | 'tenantId' | 'createdAt' | 'updatedAt' | 'status'>
  ): BlotterIncident => {
    if (isMobileCloudOnly) {
      showSyncToast('Adding new records is disabled on mobile devices.');
      const today = new Date().toISOString().split('T')[0];
      return {
        ...blt,
        id: 'blocked-mobile',
        tenantId: currentTenantId,
        status: 'intake',
        createdAt: today,
        updatedAt: today,
      };
    }
    const newId = `blt-${Date.now()}`;
    const entryNum = getNextSequence(
      tenantBlotter.map((item) => item.entryNumber),
      `BLT-${new Date().getFullYear()}-`,
      4,
      1
    );
    const today = new Date().toISOString().split('T')[0];
    const newBlotter: BlotterIncident = {
      ...blt,
      id: newId,
      tenantId: currentTenantId,
      entryNumber: entryNum,
      status: 'intake',
      createdAt: today,
      updatedAt: today,
    };
    setBlotter((prev) => [newBlotter, ...prev]);
    void safeUpsertRows('blotter_incidents', [recordToSnake(newBlotter)]);
    logAudit(
      'BLOTTER_ENTRY_CREATED',
      'Blotter & Incident',
      entryNum,
      `Blotter intake: Complainant ${blt.complainantName} vs ${blt.respondentName} (${blt.incidentType})`
    );
    return newBlotter;
  };

  const updateBlotter = (id: string, updates: Partial<BlotterIncident>) => {
    const updatedAt = new Date().toISOString().split('T')[0];
    const target = blotter.find((b) => b.id === id);
    setBlotter((prev) =>
      prev.map((b) => (b.id === id ? { ...b, ...updates, updatedAt } : b))
    );
    if (target) {
      void safeUpsertRows('blotter_incidents', [
        recordToSnake({ ...target, ...updates, id, tenantId: target.tenantId || currentTenantId, updatedAt }),
      ]);
    } else {
      void safeUpdateRow('blotter_incidents', id, recordToSnake({ ...updates, updatedAt }));
    }
    logAudit(
      'BLOTTER_UPDATED',
      'Blotter & Incident',
      target?.entryNumber || id,
      updates.status
        ? `Updated blotter ${target?.entryNumber || id} status to ${updates.status.replace(/_/g, ' ')}`
        : `Updated incident details for blotter ${target?.entryNumber || id}`
    );
  };

  const deleteBlotter = (id: string) => {
    if (isMobileCloudOnly) {
      showSyncToast('Deleting records is disabled on mobile devices.');
      return;
    }
    const existing = blotter.find((b) => b.id === id);
    if (!existing) return;
    setBlotter((prev) => prev.filter((b) => b.id !== id));
    void safeDeleteRow('blotter_incidents', id);
    logAudit(
      'BLOTTER_DELETED',
      'Blotter & Incident',
      existing.entryNumber || id,
      `Deleted blotter entry ${existing.entryNumber} (${existing.complainantName} vs ${existing.respondentName})`
    );
  };

  const elevateBlotterToLupon = (blotterId: string): LuponCase => {
    const sourceBlotter = blotter.find((b) => b.id === blotterId);
    if (isMobileCloudOnly) {
      showSyncToast('Creating new Lupon cases is disabled on mobile devices.');
      const todayStr = new Date().toISOString().split('T')[0];
      return {
        id: 'blocked-mobile',
        tenantId: currentTenantId,
        docketNumber: '',
        blotterId,
        complainantName: sourceBlotter?.complainantName || '',
        respondentName: sourceBlotter?.respondentName || '',
        disputeSubject: sourceBlotter?.incidentType || '',
        disputeNature: sourceBlotter?.narrative || '',
        dateFiled: todayStr,
        mediatorName: currentTenant.captainName,
        stage: 'mediation',
        mediationDeadline: todayStr,
        hearingVenue: '',
        certificateToFileActionIssued: false,
        notes: '',
      };
    }
    if (!sourceBlotter) throw new Error('Blotter record not found');

    const docket = getNextSequence(
      tenantLupon.map((item) => item.docketNumber),
      `KP-${new Date().getFullYear()}-`,
      3,
      1
    );
    const today = new Date();
    const deadline = new Date(today);
    deadline.setDate(deadline.getDate() + 15);

    const newCase: LuponCase = {
      id: `kp-${Date.now()}`,
      tenantId: currentTenantId,
      docketNumber: docket,
      blotterId: sourceBlotter.id,
      complainantName: sourceBlotter.complainantName,
      complainantResidentId: sourceBlotter.complainantResidentId,
      respondentName: sourceBlotter.respondentName,
      respondentResidentId: sourceBlotter.respondentResidentId,
      disputeSubject: `Elevated from Blotter ${sourceBlotter.entryNumber}: ${sourceBlotter.incidentType}`,
      disputeNature: sourceBlotter.narrative,
      dateFiled: today.toISOString().split('T')[0],
      mediatorName: currentTenant.captainName,
      stage: 'mediation',
      mediationDeadline: deadline.toISOString().split('T')[0],
      hearingVenue: 'Barangay Lupon Mediation Hall',
      certificateToFileActionIssued: false,
      notes: `Elevated on ${today.toISOString().split('T')[0]}. 15-day statutory mediation period commenced under RA 7160 Sec. 410.`,
    };

    const updatedAt = today.toISOString().split('T')[0];
    setLuponCases((prev) => [newCase, ...prev]);
    setBlotter((prev) =>
      prev.map((b) =>
        b.id === blotterId
          ? { ...b, status: 'referred_to_lupon', linkedLuponCaseId: newCase.id, updatedAt }
          : b
      )
    );

    void Promise.all([
      safeUpsertRows('lupon_cases', [recordToSnake(newCase)]),
      safeUpdateRow(
        'blotter_incidents',
        blotterId,
        recordToSnake({ status: 'referred_to_lupon', linkedLuponCaseId: newCase.id, updatedAt })
      ),
    ]);

    logAudit(
      'LUPON_CASE_DOCKETED',
      'Katarungang Pambarangay',
      docket,
      `Elevated blotter ${sourceBlotter.entryNumber} into KP Docket ${docket}. Mediation deadline: ${newCase.mediationDeadline}`,
      'SUCCESS',
      {
        previousState: `Blotter ${sourceBlotter.entryNumber} (${sourceBlotter.status})`,
        newState: `Docket ${docket} (Stage: mediation)`,
        category: 'Justice & Public Order',
      }
    );
    return newCase;
  };

  const updateLuponStage = (caseId: string, stage: LuponCase['stage'], terms?: string) => {
    const existing = luponCases.find((c) => c.id === caseId);
    const today = new Date().toISOString().split('T')[0];
    const repDeadline = new Date();
    repDeadline.setDate(repDeadline.getDate() + 10);
    const repDeadlineStr = repDeadline.toISOString().split('T')[0];

    const updates: Partial<LuponCase> = {
      stage,
      ...(terms ? { settlementTerms: terms } : {}),
      ...(stage === 'settled' ? { settlementDate: today, repudiationDeadline: repDeadlineStr } : {}),
    };

    setLuponCases((prev) => prev.map((c) => (c.id === caseId ? { ...c, ...updates } : c)));
    if (existing) {
      void safeUpsertRows('lupon_cases', [
        recordToSnake({ ...existing, ...updates, id: caseId, tenantId: existing.tenantId || currentTenantId }),
      ]);
    } else {
      void safeUpdateRow('lupon_cases', caseId, recordToSnake(updates));
    }

    logAudit(
      'LUPON_STAGE_UPDATED',
      'Katarungang Pambarangay',
      existing?.docketNumber || caseId,
      `Updated Lupon stage for ${existing?.docketNumber || caseId} to ${stage}.${terms ? ` Terms: ${terms}` : ''}`,
      'SUCCESS',
      {
        previousState: existing ? `Stage: ${existing.stage}` : 'Previous Stage',
        newState: `Stage: ${stage}`,
        category: 'Justice & Public Order',
      }
    );
  };

  const addLuponCase = (
    kp: Omit<LuponCase, 'id' | 'tenantId' | 'docketNumber' | 'dateFiled' | 'mediationDeadline' | 'certificateToFileActionIssued'>
  ): LuponCase => {
    if (isMobileCloudOnly) {
      showSyncToast('Adding new records is disabled on mobile devices.');
      const todayStr = new Date().toISOString().split('T')[0];
      return {
        ...kp,
        id: 'blocked-mobile',
        tenantId: currentTenantId,
        docketNumber: '',
        dateFiled: todayStr,
        mediationDeadline: todayStr,
        certificateToFileActionIssued: false,
      };
    }
    const docket = getNextSequence(
      tenantLupon.map((item) => item.docketNumber),
      `KP-${new Date().getFullYear()}-`,
      3,
      1
    );
    const today = new Date();
    const deadline = new Date(today);
    deadline.setDate(deadline.getDate() + 15);

    const scheduleResolution = resolveLuponHearingDate(tenantLupon, kp.hearingDate);
    const effectiveHearingDate = scheduleResolution.resolvedDate || kp.hearingDate;

    const newCase: LuponCase = {
      ...kp,
      hearingDate: effectiveHearingDate,
      id: `kp-${Date.now()}`,
      tenantId: currentTenantId,
      docketNumber: docket,
      dateFiled: today.toISOString().split('T')[0],
      mediationDeadline: deadline.toISOString().split('T')[0],
      certificateToFileActionIssued: false,
    };

    setLuponCases((prev) => [newCase, ...prev]);
    void safeUpsertRows('lupon_cases', [recordToSnake(newCase)]);

    if (scheduleResolution.wasMoved) {
      showSyncToast(
        `Hearing date ${scheduleResolution.requestedDate} already has ${MAX_CASES_PER_HEARING_DATE} cases. ${docket} was moved to ${scheduleResolution.resolvedDate}.`
      );
    }

    logAudit(
      'LUPON_CASE_DOCKETED',
      'Katarungang Pambarangay',
      docket,
      `Filed KP Docket ${docket}: ${kp.complainantName} vs ${kp.respondentName} (${kp.disputeSubject})${
        scheduleResolution.wasMoved
          ? ` — hearing date auto-moved from ${scheduleResolution.requestedDate} to ${scheduleResolution.resolvedDate} (max ${MAX_CASES_PER_HEARING_DATE} cases/date).`
          : ''
      }`,
      scheduleResolution.wasMoved ? 'WARNING' : 'SUCCESS',
      {
        previousState: 'Unfiled Dispute',
        newState: `Docket ${docket} | Stage: ${kp.stage}${effectiveHearingDate ? ` | Hearing: ${effectiveHearingDate}` : ''}`,
        category: 'Justice & Public Order',
      }
    );
    return newCase;
  };

  const deleteLuponCase = (id: string) => {
    if (isMobileCloudOnly) {
      showSyncToast('Deleting records is disabled on mobile devices.');
      return;
    }
    const target = luponCases.find((c) => c.id === id);
    setLuponCases((prev) => prev.filter((c) => c.id !== id));
    void safeDeleteRow('lupon_cases', id);
    logAudit(
      'LUPON_CASE_DELETED',
      'Katarungang Pambarangay',
      target?.docketNumber || id,
      `Deleted Lupon case record (${target ? `${target.complainantName} vs ${target.respondentName}` : id})`,
      'WARNING',
      {
        previousState: target ? `${target.docketNumber} (Stage: ${target.stage})` : 'Active Record',
        newState: 'Removed from Registry',
        category: 'Justice & Public Order',
      }
    );
  };

  const updateLuponCase = (id: string, updates: Partial<LuponCase>) => {
    const existing = luponCases.find((c) => c.id === id);
    const scheduleResolution = updates.hearingDate
      ? resolveLuponHearingDate(tenantLupon, updates.hearingDate, id)
      : null;
    const finalUpdates: Partial<LuponCase> =
      scheduleResolution && scheduleResolution.resolvedDate
        ? { ...updates, hearingDate: scheduleResolution.resolvedDate }
        : updates;

    setLuponCases((prev) => prev.map((c) => (c.id === id ? { ...c, ...finalUpdates } : c)));
    if (existing) {
      void safeUpsertRows('lupon_cases', [
        recordToSnake({ ...existing, ...finalUpdates, id, tenantId: existing.tenantId || currentTenantId }),
      ]);
    } else {
      void safeUpdateRow('lupon_cases', id, recordToSnake(finalUpdates));
    }
    if (scheduleResolution?.wasMoved) {
      showSyncToast(
        `Hearing date ${scheduleResolution.requestedDate} already has ${MAX_CASES_PER_HEARING_DATE} cases. ${existing?.docketNumber || 'Case'} was moved to ${scheduleResolution.resolvedDate}.`
      );
    }
    const prevSummary = existing
      ? `Stage: ${existing.stage} | Subject: ${existing.disputeSubject} | Mediator: ${existing.mediatorName}`
      : 'Previous Case Record';
    const nextSummary = `Stage: ${finalUpdates.stage || existing?.stage} | Subject: ${finalUpdates.disputeSubject || existing?.disputeSubject} | Mediator: ${finalUpdates.mediatorName || existing?.mediatorName}`;
    logAudit(
      'LUPON_CASE_UPDATED',
      'Katarungang Pambarangay',
      existing?.docketNumber || id,
      `Updated Lupon case ${existing?.docketNumber || id} (${finalUpdates.complainantName || existing?.complainantName} vs ${finalUpdates.respondentName || existing?.respondentName})${
        scheduleResolution?.wasMoved
          ? ` — hearing date auto-moved from ${scheduleResolution.requestedDate} to ${scheduleResolution.resolvedDate} (max ${MAX_CASES_PER_HEARING_DATE} cases/date).`
          : ''
      }`,
      scheduleResolution?.wasMoved ? 'WARNING' : 'SUCCESS',
      {
        previousState: prevSummary,
        newState: nextSummary,
        category: 'Justice & Public Order',
      }
    );
  };

  // HARD-STOP: Issue Certificate to File Action (KP Form 20)
  const issueCertificateToFileAction = (caseId: string): ValidationResult => {
    const kCase = luponCases.find((c) => c.id === caseId);
    if (!kCase) return { valid: false, message: 'Case not found' };

    const today = new Date().toISOString().split('T')[0];
    const isMediationExpired = kCase.mediationDeadline && today >= kCase.mediationDeadline;

    if (kCase.stage === 'mediation' && !isMediationExpired) {
      logAudit(
        'HARD_STOP_PREMATURE_KP_CERT',
        'Katarungang Pambarangay',
        kCase.docketNumber,
        'Attempted premature issuance of KP Form 20 before 15-day mediation expired',
        'BLOCKED',
        {
          previousState: `Stage: ${kCase.stage} (Deadline: ${kCase.mediationDeadline})`,
          newState: 'BLOCKED: Statutory 15-Day Window Active',
          category: 'Justice & Public Order',
        }
      );
      return {
        valid: false,
        title: 'Hard Stop: Premature Certificate to File Action',
        message: `Under RA 7160 Section 410(b) and KP procedural rules, the Punong Barangay cannot issue a Certificate to File Action (KP Form 20) while the mandatory 15-day conciliation window is still active. Deadline is ${kCase.mediationDeadline}.`,
        suggestedAction: 'Wait until the 15-day mediation deadline lapses, convene the Pangkat Tagapagkasundo, or record formal repudiation before certifying the case to court.',
      };
    }

    const updates: Partial<LuponCase> = {
      stage: 'certified_to_court',
      certificateToFileActionIssued: true,
      certificateToFileActionDate: today,
    };

    setLuponCases((prev) => prev.map((c) => (c.id === caseId ? { ...c, ...updates } : c)));
    void safeUpdateRow('lupon_cases', caseId, recordToSnake(updates));

    logAudit(
      'KP_FORM_20_ISSUED',
      'Katarungang Pambarangay',
      kCase.docketNumber,
      'Issued Certificate to File Action (KP Form 20) following procedural compliance',
      'SUCCESS',
      {
        previousState: `Stage: ${kCase.stage} | CFA: Not Issued`,
        newState: `Stage: certified_to_court | CFA Issued (${today})`,
        category: 'Justice & Public Order',
      }
    );
    return { valid: true };
  };

  const addPPA = (p: Omit<BudgetPPA, 'id' | 'tenantId'>): BudgetPPA => {
    if (isMobileCloudOnly) {
      showSyncToast('Adding new records is disabled on mobile devices.');
      return { ...p, id: 'blocked-mobile', tenantId: currentTenantId };
    }
    const newPpa: BudgetPPA = {
      ...p,
      id: `ppa-${Date.now()}`,
      tenantId: currentTenantId,
    };
    setPpas((prev) => [newPpa, ...prev]);
    void safeUpsertRows('budget_ppas', [recordToSnake(newPpa)]);
    logAudit(
      'PPA_CREATED',
      'Plans & Budget',
      p.ppaCode,
      `Enrolled AIP Line Item: ${p.title} under ${p.fundSource} (Approved Budget: ₱${p.approvedBudget.toLocaleString()})`,
      'SUCCESS',
      {
        previousState: 'Unallocated AIP Line Item',
        newState: `${p.ppaCode} | ${p.fundSource} | Budget: ₱${p.approvedBudget.toLocaleString()} | Status: ${p.status}`,
        financialImpact: p.approvedBudget,
        category: 'Budget & AIP',
      }
    );
    return newPpa;
  };

  const updatePPA = (id: string, updates: Partial<BudgetPPA>) => {
    const existing = ppas.find((p) => p.id === id);
    setPpas((prev) => prev.map((p) => (p.id === id ? { ...p, ...updates } : p)));
    void safeUpdateRow('budget_ppas', id, recordToSnake(updates));

    const code = updates.ppaCode || existing?.ppaCode || id;
    const prevBudget = existing?.approvedBudget ?? 0;
    const nextBudget = updates.approvedBudget ?? prevBudget;
    const prevFund = existing?.fundSource || 'N/A';
    const nextFund = updates.fundSource || prevFund;
    const prevStatus = existing?.status || 'Proposed';
    const nextStatus = updates.status || prevStatus;

    const changedParts: string[] = [];
    if (existing && nextBudget !== prevBudget) {
      changedParts.push(`Approved Budget: ₱${prevBudget.toLocaleString()} → ₱${nextBudget.toLocaleString()}`);
    }
    if (existing && nextFund !== prevFund) {
      changedParts.push(`Fund Source: ${prevFund} → ${nextFund}`);
    }
    if (existing && updates.title && updates.title !== existing.title) {
      changedParts.push(`Title: "${existing.title}" → "${updates.title}"`);
    }
    if (existing && nextStatus !== prevStatus) {
      changedParts.push(`Status: ${prevStatus} → ${nextStatus}`);
    }

    logAudit(
      'PPA_STATE_MODIFIED',
      'Plans & Budget',
      code,
      changedParts.length > 0
        ? `Modified AIP Line Item ${code} (${updates.title || existing?.title}): ${changedParts.join(' | ')}`
        : `Updated AIP Line Item ${code} (${updates.title || existing?.title})`,
      'SUCCESS',
      {
        previousState: existing
          ? `Budget: ₱${prevBudget.toLocaleString()} | Fund: ${prevFund} | Status: ${prevStatus}`
          : 'Previous AIP State',
        newState: `Budget: ₱${nextBudget.toLocaleString()} | Fund: ${nextFund} | Status: ${nextStatus}`,
        financialImpact: nextBudget,
        category: 'Budget & AIP',
      }
    );
  };

  const deletePPA = (id: string) => {
    if (isMobileCloudOnly) {
      showSyncToast('Deleting records is disabled on mobile devices.');
      return;
    }
    const ppaToDelete = ppas.find((p) => p.id === id);
    setPpas((prev) => prev.filter((p) => p.id !== id));
    void safeDeleteRow('budget_ppas', id);
    logAudit(
      'PPA_DELETED',
      'Plans & Budget',
      ppaToDelete?.ppaCode || id,
      `Deleted AIP Line Item: ${ppaToDelete?.title || id} (Approved Budget: ₱${(ppaToDelete?.approvedBudget || 0).toLocaleString()})`,
      'WARNING',
      {
        previousState: ppaToDelete
          ? `${ppaToDelete.ppaCode} | Budget: ₱${ppaToDelete.approvedBudget.toLocaleString()} | Obligated: ₱${ppaToDelete.obligatedAmount.toLocaleString()}`
          : 'Active AIP Item',
        newState: 'Removed from Annual Investment Program',
        financialImpact: ppaToDelete?.approvedBudget || 0,
        category: 'Budget & AIP',
      }
    );
  };

  // HARD-STOP: Insufficient Funds on Purchase Request
  const addPurchaseRequest = (
    pr: Omit<PurchaseRequest, 'id' | 'tenantId' | 'dateCreated' | 'status' | 'fundCertifiedByTreasurer' | 'captainApproved'>
  ): ValidationResult => {
    if (isMobileCloudOnly) {
      return {
        valid: false,
        title: 'Mobile View/Update Mode',
        message: 'Creating new records is disabled on mobile devices.',
      };
    }
    const ppa = ppas.find((p) => p.id === pr.linkedPpaId);
    if (!ppa) return { valid: false, message: 'Selected PPA not found' };

    const uncommittedBalance = ppa.approvedBudget - ppa.obligatedAmount;
    if (pr.estimatedCost > uncommittedBalance) {
      logAudit(
        'HARD_STOP_INSUFFICIENT_FUNDS',
        'Procurement & BAC',
        pr.prNumber,
        `Blocked PR ${pr.prNumber}: Estimated cost ₱${pr.estimatedCost.toLocaleString()} exceeds uncommitted balance ₱${uncommittedBalance.toLocaleString()} of PPA ${ppa.ppaCode}`,
        'BLOCKED',
        {
          previousState: `PPA ${ppa.ppaCode} Uncommitted: ₱${uncommittedBalance.toLocaleString()}`,
          newState: `BLOCKED: Requested ₱${pr.estimatedCost.toLocaleString()} (Deficit: ₱${(pr.estimatedCost - uncommittedBalance).toLocaleString()})`,
          financialImpact: pr.estimatedCost,
          category: 'Procurement & BAC',
        }
      );
      return {
        valid: false,
        title: 'Hard Stop: Insufficient Uncommitted Funds',
        message: `Cannot submit Purchase Request ${pr.prNumber}. The selected Annual Investment Program item (${ppa.title}) has an uncommitted balance of only ₱${uncommittedBalance.toLocaleString('en-PH', { minimumFractionDigits: 2 })}, which is insufficient for the requested amount of ₱${pr.estimatedCost.toLocaleString('en-PH', { minimumFractionDigits: 2 })}.`,
        suggestedAction: 'Review the remaining balance, adjust the purchase quantity/specifications, or enact a supplemental budget ordinance in the Sanggunian.',
      };
    }

    const newId = `pr-${Date.now()}`;
    const newPr: PurchaseRequest = {
      ...pr,
      id: newId,
      tenantId: currentTenantId,
      status: 'pr_submitted',
      fundCertifiedByTreasurer: false,
      captainApproved: false,
      dateCreated: new Date().toISOString().split('T')[0],
    };

    const prevObligated = ppa.obligatedAmount;
    const nextObligated = ppa.obligatedAmount + pr.estimatedCost;
    const nextUncommitted = ppa.approvedBudget - nextObligated;

    setPurchaseRequests((prev) => [newPr, ...prev]);
    setPpas((prev) =>
      prev.map((p) => (p.id === pr.linkedPpaId ? { ...p, obligatedAmount: nextObligated } : p))
    );

    void Promise.all([
      safeUpsertRows('purchase_requests', [recordToSnake(newPr)]),
      safeUpdateRow('budget_ppas', pr.linkedPpaId, recordToSnake({ obligatedAmount: nextObligated })),
    ]);

    logAudit(
      'PURCHASE_REQUEST_SUBMITTED',
      'Procurement & BAC',
      pr.prNumber,
      `Submitted PR ${pr.prNumber} for "${pr.itemDescription}" (${pr.procurementMethod}) amounting to ₱${pr.estimatedCost.toLocaleString()}. Linked to PPA ${ppa.ppaCode}.`,
      'SUCCESS',
      {
        previousState: 'Draft Requisition',
        newState: `Status: pr_submitted | Mode: ${pr.procurementMethod} | Est: ₱${pr.estimatedCost.toLocaleString()}`,
        financialImpact: pr.estimatedCost,
        category: 'Procurement & BAC',
      }
    );

    logAudit(
      'BUDGET_OBLIGATION_COMMITTED',
      'Plans & Budget',
      ppa.ppaCode,
      `Automatic budget obligation of ₱${pr.estimatedCost.toLocaleString()} committed against ${ppa.ppaCode} (${ppa.title}) by Purchase Request ${pr.prNumber}.`,
      'SUCCESS',
      {
        previousState: `Obligated: ₱${prevObligated.toLocaleString()} | Uncommitted: ₱${uncommittedBalance.toLocaleString()}`,
        newState: `Obligated: ₱${nextObligated.toLocaleString()} | Uncommitted: ₱${nextUncommitted.toLocaleString()}`,
        financialImpact: pr.estimatedCost,
        category: 'Budget & AIP',
      }
    );

    return { valid: true };
  };

  const certifyPrFunds = (prId: string) => {
    const pr = purchaseRequests.find((p) => p.id === prId);
    const updates: Partial<PurchaseRequest> = {
      status: 'funds_certified',
      fundCertifiedByTreasurer: true,
    };
    setPurchaseRequests((prev) => prev.map((p) => (p.id === prId ? { ...p, ...updates } : p)));
    void safeUpdateRow('purchase_requests', prId, recordToSnake(updates));
    logAudit(
      'PR_FUNDS_CERTIFIED',
      'Procurement & BAC',
      pr?.prNumber || prId,
      `Barangay Treasurer certified CAF / fund availability for PR ${pr?.prNumber || prId} (${pr?.itemDescription || ''}) amounting to ₱${(pr?.estimatedCost || 0).toLocaleString()}`,
      'SUCCESS',
      {
        previousState: `Status: ${pr?.status || 'pr_submitted'} | Treasurer CAF: Pending`,
        newState: 'Status: funds_certified | Treasurer CAF: Certified',
        financialImpact: pr?.estimatedCost,
        category: 'Procurement & BAC',
      }
    );
  };

  const approvePrCaptain = (prId: string) => {
    const pr = purchaseRequests.find((p) => p.id === prId);
    const updates: Partial<PurchaseRequest> = {
      status: 'captain_approved',
      captainApproved: true,
    };
    setPurchaseRequests((prev) => prev.map((p) => (p.id === prId ? { ...p, ...updates } : p)));
    void safeUpdateRow('purchase_requests', prId, recordToSnake(updates));
    logAudit(
      'PR_CAPTAIN_APPROVED',
      'Procurement & BAC',
      pr?.prNumber || prId,
      `Punong Barangay approved Purchase Request ${pr?.prNumber || prId} (₱${(pr?.estimatedCost || 0).toLocaleString()}). Authorized for BAC Canvass / RFQ Solicitation.`,
      'SUCCESS',
      {
        previousState: `Status: ${pr?.status || 'funds_certified'} | Executive Approval: Pending`,
        newState: 'Status: captain_approved | Executive Approval: Signed',
        financialImpact: pr?.estimatedCost,
        category: 'Procurement & BAC',
      }
    );
  };

  const issuePurchaseOrder = (prId: string, supplier: string, amount: number, poNumber: string) => {
    const targetPr = purchaseRequests.find((p) => p.id === prId);
    const oldEstimated = targetPr?.awardedAmount || targetPr?.estimatedCost || amount;
    const targetPpaId = targetPr?.linkedPpaId || '';

    const prUpdates: Partial<PurchaseRequest> = {
      status: 'po_issued',
      supplierAwarded: supplier,
      awardedAmount: amount,
      poNumber,
    };

    setPurchaseRequests((prev) => prev.map((p) => (p.id === prId ? { ...p, ...prUpdates } : p)));
    void safeUpdateRow('purchase_requests', prId, recordToSnake(prUpdates));

    logAudit(
      'PURCHASE_ORDER_ISSUED',
      'Procurement & BAC',
      poNumber,
      `Awarded Purchase Order ${poNumber} (from ${targetPr?.prNumber || prId}) to ${supplier} for ₱${amount.toLocaleString()}.`,
      'SUCCESS',
      {
        previousState: `PR ${targetPr?.prNumber || prId} | Status: ${targetPr?.status || 'captain_approved'} | ABC: ₱${oldEstimated.toLocaleString()}`,
        newState: `PO ${poNumber} | Status: po_issued | Supplier: ${supplier} | Awarded: ₱${amount.toLocaleString()}`,
        financialImpact: amount,
        category: 'Procurement & BAC',
      }
    );

    if (targetPpaId) {
      const linkedPpa = ppas.find((p) => p.id === targetPpaId);
      const diff = amount - oldEstimated;
      if (diff !== 0 && linkedPpa) {
        const prevOb = linkedPpa.obligatedAmount;
        const nextOb = Math.max(0, prevOb + diff);
        setPpas((prev) => prev.map((p) => (p.id === targetPpaId ? { ...p, obligatedAmount: nextOb } : p)));
        void safeUpdateRow('budget_ppas', targetPpaId, recordToSnake({ obligatedAmount: nextOb }));
        logAudit(
          'BUDGET_OBLIGATION_ADJUSTED',
          'Plans & Budget',
          linkedPpa.ppaCode,
          `Adjusted obligated balance on PPA ${linkedPpa.ppaCode} following PO ${poNumber} award variance (${diff > 0 ? '+' : ''}₱${diff.toLocaleString()}).`,
          'SUCCESS',
          {
            previousState: `Obligated: ₱${prevOb.toLocaleString()} (Est PR: ₱${oldEstimated.toLocaleString()})`,
            newState: `Obligated: ₱${nextOb.toLocaleString()} (Awarded PO: ₱${amount.toLocaleString()})`,
            financialImpact: Math.abs(diff),
            category: 'Budget & AIP',
          }
        );
      }
    }
  };

  const addRfq = (rfq: Omit<RequestForQuotation, 'id' | 'tenantId' | 'datePosted'>): RequestForQuotation => {
    if (isMobileCloudOnly) {
      showSyncToast('Adding new records is disabled on mobile devices.');
      return {
        ...rfq,
        id: 'blocked-mobile',
        tenantId: currentTenantId,
        datePosted: new Date().toISOString().split('T')[0],
      };
    }
    const newRfq: RequestForQuotation = {
      ...rfq,
      id: `rfq-${Date.now()}`,
      tenantId: currentTenantId,
      datePosted: new Date().toISOString().split('T')[0],
    };
    setRfqs((prev) => [newRfq, ...prev]);
    void safeUpsertRows('request_for_quotations', [recordToSnake(newRfq)]);
    logAudit(
      'RFQ_POSTED',
      'Procurement & BAC',
      newRfq.rfqNumber,
      `Posted Request for Quotation ${newRfq.rfqNumber}: "${newRfq.title}" (${newRfq.procurementMode}, ABC: ₱${newRfq.abc.toLocaleString()})`,
      'SUCCESS',
      {
        previousState: `PR ${newRfq.prNumber} Approved for Solicitation`,
        newState: `${newRfq.rfqNumber} | Status: ${newRfq.status} | Suppliers Quoted: ${newRfq.suppliersCount}`,
        financialImpact: newRfq.abc,
        category: 'Procurement & BAC',
      }
    );
    return newRfq;
  };

  const updateRfq = (id: string, updates: Partial<RequestForQuotation>) => {
    const existing = rfqs.find((r) => r.id === id);
    setRfqs((prev) => prev.map((r) => (r.id === id ? { ...r, ...updates } : r)));
    void safeUpdateRow('request_for_quotations', id, recordToSnake(updates));
    const rfqCode = updates.rfqNumber || existing?.rfqNumber || id;
    logAudit(
      'RFQ_STATE_UPDATED',
      'Procurement & BAC',
      rfqCode,
      `Updated RFQ ${rfqCode} (${updates.title || existing?.title || ''}): Status ${existing?.status || 'N/A'} → ${updates.status || existing?.status || 'N/A'}`,
      'SUCCESS',
      {
        previousState: existing
          ? `Status: ${existing.status} | Suppliers: ${existing.suppliersCount} | ABC: ₱${existing.abc.toLocaleString()}`
          : 'Previous RFQ State',
        newState: `Status: ${updates.status ?? existing?.status} | Suppliers: ${updates.suppliersCount ?? existing?.suppliersCount} | ABC: ₱${(updates.abc ?? existing?.abc ?? 0).toLocaleString()}`,
        financialImpact: updates.abc ?? existing?.abc,
        category: 'Procurement & BAC',
      }
    );
  };

  const deleteRfq = (id: string) => {
    if (isMobileCloudOnly) {
      showSyncToast('Deleting records is disabled on mobile devices.');
      return;
    }
    const r = rfqs.find((item) => item.id === id);
    setRfqs((prev) => prev.filter((item) => item.id !== id));
    void safeDeleteRow('request_for_quotations', id);
    logAudit(
      'RFQ_DELETED',
      'Procurement & BAC',
      r?.rfqNumber || id,
      `Deleted Request for Quotation ${r?.rfqNumber || id}: ${r?.title || id}`,
      'WARNING',
      {
        previousState: r ? `${r.rfqNumber} | Status: ${r.status} | ABC: ₱${r.abc.toLocaleString()}` : 'Active RFQ',
        newState: 'Removed from BAC Solicitation Registry',
        financialImpact: r?.abc,
        category: 'Procurement & BAC',
      }
    );
  };

  const addBacResolution = (reso: Omit<BacResolution, 'id' | 'tenantId'>) => {
    if (isMobileCloudOnly) {
      showSyncToast('Adding new records is disabled on mobile devices.');
      return;
    }
    const newReso: BacResolution = {
      ...reso,
      id: `bac-${Date.now()}`,
      tenantId: currentTenantId,
    };
    setBacResolutions((prev) => [newReso, ...prev]);
    void safeUpsertRows('bac_resolutions', [recordToSnake(newReso)]);
    logAudit(
      'BAC_RESOLUTION_ADOPTED',
      'Procurement & BAC',
      newReso.resolutionNumber,
      `Adopted BAC Resolution ${newReso.resolutionNumber} for "${newReso.projectName}" awarding to ${newReso.supplierAwarded} (₱${newReso.approvedBudget.toLocaleString()})`,
      'SUCCESS',
      {
        previousState: 'BAC Bid Evaluation / Abstract of Quotations',
        newState: `${newReso.resolutionNumber} | Status: ${newReso.status} | Awarded: ${newReso.supplierAwarded}`,
        financialImpact: newReso.approvedBudget,
        category: 'Procurement & BAC',
      }
    );
  };

  const deleteBacResolution = (id: string) => {
    if (isMobileCloudOnly) {
      showSyncToast('Deleting records is disabled on mobile devices.');
      return;
    }
    const target = bacResolutions.find((b) => b.id === id);
    setBacResolutions((prev) => prev.filter((b) => b.id !== id));
    void safeDeleteRow('bac_resolutions', id);
    logAudit(
      'BAC_RESOLUTION_DELETED',
      'Procurement & BAC',
      target?.resolutionNumber || id,
      `Deleted BAC Resolution ${target?.resolutionNumber || id} (${target?.projectName || ''})`,
      'WARNING',
      {
        previousState: target ? `${target.resolutionNumber} | ${target.status} | ₱${target.approvedBudget.toLocaleString()}` : 'Active BAC Resolution',
        newState: 'Removed from BAC Registry',
        financialImpact: target?.approvedBudget,
        category: 'Procurement & BAC',
      }
    );
  };

  const approveVoucher = (voucherId: string) => {
    const v = vouchers.find((item) => item.id === voucherId);
    const today = new Date().toISOString().split('T')[0];
    const updates: Partial<DisbursementVoucher> = {
      captainApproved: true,
      status: 'Approved',
      dateApproved: today,
    };
    setVouchers((prev) => prev.map((item) => (item.id === voucherId ? { ...item, ...updates } : item)));
    void safeUpdateRow('disbursement_vouchers', voucherId, recordToSnake(updates));
    logAudit(
      'VOUCHER_APPROVED',
      'Treasury & Accounting',
      v?.dvNumber || voucherId,
      `Punong Barangay approved Disbursement Voucher ${v?.dvNumber || voucherId} for ${v?.payee} (₱${(v?.amount || 0).toLocaleString()})`,
      'SUCCESS',
      {
        previousState: `Status: ${v?.status || 'Pending Review'} | Captain Approved: No`,
        newState: `Status: Approved | Captain Approved: Yes (${today})`,
        financialImpact: v?.amount,
        category: 'Treasury & Disbursement',
      }
    );
  };

  const releaseVoucherCheck = (voucherId: string, checkNumber: string) => {
    const v = vouchers.find((item) => item.id === voucherId);
    const today = new Date().toISOString().split('T')[0];
    const updates: Partial<DisbursementVoucher> = {
      checkNumber,
      status: 'Released',
      dateReleased: today,
    };
    setVouchers((prev) => prev.map((item) => (item.id === voucherId ? { ...item, ...updates } : item)));
    void safeUpdateRow('disbursement_vouchers', voucherId, recordToSnake(updates));

    logAudit(
      'CHECK_RELEASED',
      'Treasury & Accounting',
      checkNumber,
      `Released check ${checkNumber} for Disbursement Voucher ${v?.dvNumber} to ${v?.payee} (₱${v?.amount.toLocaleString() || ''})`,
      'SUCCESS',
      {
        previousState: `DV ${v?.dvNumber} | Status: ${v?.status || 'Approved'} | Check: Unissued`,
        newState: `DV ${v?.dvNumber} | Status: Released | Check: ${checkNumber}`,
        financialImpact: v?.amount,
        category: 'Treasury & Disbursement',
      }
    );

    if (v?.linkedPrId) {
      const pr = purchaseRequests.find((p) => p.id === v.linkedPrId);
      const targetPpa = pr ? ppas.find((p) => p.id === pr.linkedPpaId) : undefined;
      if (pr && targetPpa) {
        const prevDisbursed = targetPpa.disbursedAmount;
        const nextDisbursed = prevDisbursed + v.amount;
        setPpas((prev) =>
          prev.map((p) => (p.id === pr.linkedPpaId ? { ...p, disbursedAmount: nextDisbursed } : p))
        );
        void safeUpdateRow('budget_ppas', pr.linkedPpaId, recordToSnake({ disbursedAmount: nextDisbursed }));
        logAudit(
          'BUDGET_DISBURSEMENT_POSTED',
          'Plans & Budget',
          targetPpa.ppaCode,
          `Posted ₱${v.amount.toLocaleString()} actual disbursement against PPA ${targetPpa.ppaCode} (${targetPpa.title}) via Check ${checkNumber} / DV ${v.dvNumber}.`,
          'SUCCESS',
          {
            previousState: `Disbursed: ₱${prevDisbursed.toLocaleString()} of ₱${targetPpa.obligatedAmount.toLocaleString()} Obligated`,
            newState: `Disbursed: ₱${nextDisbursed.toLocaleString()} of ₱${targetPpa.obligatedAmount.toLocaleString()} Obligated`,
            financialImpact: v.amount,
            category: 'Budget & AIP',
          }
        );
      }
    } else if (v?.fundSource) {
      const matchedPpa = ppas.find((p) => p.tenantId === currentTenantId && p.fundSource === v.fundSource);
      if (matchedPpa) {
        const prevDisbursed = matchedPpa.disbursedAmount;
        const nextDisbursed = prevDisbursed + v.amount;
        setPpas((prev) =>
          prev.map((p) => (p.id === matchedPpa.id ? { ...p, disbursedAmount: nextDisbursed } : p))
        );
        void safeUpdateRow('budget_ppas', matchedPpa.id, recordToSnake({ disbursedAmount: nextDisbursed }));
        logAudit(
          'BUDGET_DISBURSEMENT_POSTED',
          'Plans & Budget',
          matchedPpa.ppaCode,
          `Posted ₱${v.amount.toLocaleString()} actual disbursement against ${v.fundSource} (${matchedPpa.ppaCode}) via Check ${checkNumber} / DV ${v.dvNumber}.`,
          'SUCCESS',
          {
            previousState: `Disbursed: ₱${prevDisbursed.toLocaleString()}`,
            newState: `Disbursed: ₱${nextDisbursed.toLocaleString()}`,
            financialImpact: v.amount,
            category: 'Budget & AIP',
          }
        );
      }
    }
  };

  const addVoucher = (voucher: Omit<DisbursementVoucher, 'id' | 'tenantId' | 'datePrepared'>): DisbursementVoucher => {
    if (isMobileCloudOnly) {
      showSyncToast('Adding new records is disabled on mobile devices.');
      return {
        ...voucher,
        id: 'blocked-mobile',
        tenantId: currentTenantId,
        datePrepared: new Date().toISOString().split('T')[0],
      };
    }
    const newId = `dv-${Date.now()}`;
    const newVoucher: DisbursementVoucher = {
      ...voucher,
      id: newId,
      tenantId: currentTenantId,
      datePrepared: new Date().toISOString().split('T')[0],
    };
    setVouchers((prev) => [newVoucher, ...prev]);
    void safeUpsertRows('disbursement_vouchers', [recordToSnake(newVoucher)]);
    logAudit(
      'VOUCHER_PREPARED',
      'Treasury & Accounting',
      voucher.dvNumber,
      `Prepared Disbursement Voucher ${voucher.dvNumber} for ${voucher.payee} (₱${voucher.amount.toLocaleString()}) charged to ${voucher.fundSource}`,
      'SUCCESS',
      {
        previousState: 'Unvouchered Claim / Obligation',
        newState: `${voucher.dvNumber} | Status: ${voucher.status} | Payee: ${voucher.payee}`,
        financialImpact: voucher.amount,
        category: 'Treasury & Disbursement',
      }
    );
    return newVoucher;
  };

  const addProject = (prj: Omit<ProjectRecord, 'id' | 'tenantId'>): ProjectRecord => {
    if (isMobileCloudOnly) {
      showSyncToast('Adding new records is disabled on mobile devices.');
      return { ...prj, id: 'blocked-mobile', tenantId: currentTenantId };
    }
    const newId = `prj-${Date.now()}`;
    const newPrj: ProjectRecord = {
      ...prj,
      id: newId,
      tenantId: currentTenantId,
    };
    setProjects((prev) => [newPrj, ...prev]);
    void safeUpsertRows('project_records', [recordToSnake(newPrj)]);
    logAudit(
      'PROJECT_CREATED',
      'Projects & Infra',
      prj.projectCode,
      `Enrolled infrastructure project ${prj.projectCode}: ${prj.title} (Contract: ₱${prj.contractAmount.toLocaleString()})`,
      'SUCCESS',
      {
        previousState: 'Unregistered Infrastructure Contract',
        newState: `${prj.projectCode} | Status: ${prj.status} | Progress: ${prj.progressPercent}%`,
        financialImpact: prj.contractAmount,
        category: 'Procurement & BAC',
      }
    );
    return newPrj;
  };

  const updateProject = (id: string, updates: Partial<ProjectRecord>) => {
    const existing = projects.find((p) => p.id === id);
    setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, ...updates } : p)));
    void safeUpdateRow('project_records', id, recordToSnake(updates));
    const code = updates.projectCode || existing?.projectCode || id;
    logAudit(
      'PROJECT_STATE_UPDATED',
      'Projects & Infra',
      code,
      `Updated infrastructure project ${code} (${updates.title || existing?.title || ''})`,
      'SUCCESS',
      {
        previousState: existing
          ? `Status: ${existing.status} | Progress: ${existing.progressPercent}% | Contract: ₱${existing.contractAmount.toLocaleString()}`
          : 'Previous Project State',
        newState: `Status: ${updates.status ?? existing?.status} | Progress: ${updates.progressPercent ?? existing?.progressPercent}% | Contract: ₱${(updates.contractAmount ?? existing?.contractAmount ?? 0).toLocaleString()}`,
        financialImpact: updates.contractAmount ?? existing?.contractAmount,
        category: 'Procurement & BAC',
      }
    );
  };

  const addDispatch = (dsp: Omit<TanodDispatch, 'id' | 'tenantId' | 'dateTime'>): TanodDispatch => {
    if (isMobileCloudOnly) {
      showSyncToast('Adding new records is disabled on mobile devices.');
      return {
        ...dsp,
        id: 'blocked-mobile',
        tenantId: currentTenantId,
        dateTime: new Date().toISOString().replace('T', ' ').substring(0, 16),
      };
    }
    const newId = `dsp-${Date.now()}`;
    const newDsp: TanodDispatch = {
      ...dsp,
      id: newId,
      tenantId: currentTenantId,
      dateTime: new Date().toISOString().replace('T', ' ').substring(0, 16),
    };
    setDispatches((prev) => [newDsp, ...prev]);
    void safeUpsertRows('tanod_dispatches', [recordToSnake(newDsp)]);
    logAudit('DISPATCH_LOGGED', 'Peace & Order', dsp.dispatchNumber, `Logged Tanod patrol dispatch to ${dsp.purok}`);
    return newDsp;
  };

  const updateDispatch = (id: string, updates: Partial<TanodDispatch>) => {
    const target = dispatches.find((d) => d.id === id);
    setDispatches((prev) => prev.map((d) => (d.id === id ? { ...d, ...updates } : d)));
    if (target) {
      void safeUpsertRows('tanod_dispatches', [
        recordToSnake({ ...target, ...updates, id, tenantId: target.tenantId || currentTenantId }),
      ]);
    } else {
      void safeUpdateRow('tanod_dispatches', id, recordToSnake(updates));
    }
    logAudit(
      'DISPATCH_UPDATED',
      'Peace & Order',
      target?.dispatchNumber || id,
      `Updated Tanod dispatch record ${target?.dispatchNumber || id}`
    );
  };

  const updateDispatchStatus = (id: string, status: TanodDispatch['status']) => {
    const target = dispatches.find((d) => d.id === id);
    setDispatches((prev) => prev.map((d) => (d.id === id ? { ...d, status } : d)));
    if (target) {
      void safeUpsertRows('tanod_dispatches', [
        recordToSnake({ ...target, status, id, tenantId: target.tenantId || currentTenantId }),
      ]);
    } else {
      void safeUpdateRow('tanod_dispatches', id, recordToSnake({ status }));
    }
    logAudit(
      'DISPATCH_STATUS_UPDATED',
      'Peace & Order',
      target?.dispatchNumber || id,
      `Updated dispatch ${target?.dispatchNumber || id} status to ${status}`
    );
  };

  const deleteDispatch = (id: string) => {
    if (isMobileCloudOnly) {
      showSyncToast('Deleting records is disabled on mobile devices.');
      return;
    }
    const target = dispatches.find((d) => d.id === id);
    setDispatches((prev) => prev.filter((d) => d.id !== id));
    void safeDeleteRow('tanod_dispatches', id);
    logAudit('DISPATCH_DELETED', 'Peace & Order', target?.dispatchNumber || id, `Deleted dispatch record`);
  };

  const addEvacuationCenter = (
    center: Omit<EvacuationCenter, 'id' | 'tenantId'>
  ): EvacuationCenter => {
    const newCenter: EvacuationCenter = {
      ...center,
      id: `evac-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenantId: currentTenantId,
      name: center.name.trim(),
      location: center.location.trim(),
      contactPerson: center.contactPerson.trim(),
      capacityPersons: Math.max(0, Number(center.capacityPersons) || 0),
      currentOccupancy: Math.max(0, Number(center.currentOccupancy) || 0),
      status: center.status || 'Standby',
    };
    if (isMobileCloudOnly) {
      showSyncToast('Adding new evacuation centers is disabled on mobile devices.');
      return newCenter;
    }
    setEvacuationCenters((prev) => [newCenter, ...prev]);
    void safeUpsertRows('evacuation_centers', [recordToSnake(newCenter)]);
    logAudit(
      'EVAC_CENTER_ADDED',
      'Disaster DRRM',
      newCenter.id,
      `Registered evacuation center: ${newCenter.name} (${newCenter.location}, capacity ${newCenter.capacityPersons})`
    );
    return newCenter;
  };

  const updateEvacuationCenter = (id: string, updates: Partial<EvacuationCenter>) => {
    const target = evacuationCenters.find((e) => e.id === id);
    setEvacuationCenters((prev) => prev.map((e) => (e.id === id ? { ...e, ...updates } : e)));
    if (target) {
      void safeUpsertRows('evacuation_centers', [
        recordToSnake({ ...target, ...updates, id, tenantId: target.tenantId || currentTenantId }),
      ]);
    } else {
      void safeUpdateRow('evacuation_centers', id, recordToSnake(updates));
    }
    logAudit(
      'EVAC_CENTER_UPDATED',
      'Disaster DRRM',
      target?.name || id,
      `Updated evacuation center ${target?.name || id}`
    );
  };

  const deleteEvacuationCenter = (id: string) => {
    if (isMobileCloudOnly) {
      showSyncToast('Deleting records is disabled on mobile devices.');
      return;
    }
    const target = evacuationCenters.find((e) => e.id === id);
    setEvacuationCenters((prev) => prev.filter((e) => e.id !== id));
    void safeDeleteRow('evacuation_centers', id);
    logAudit(
      'EVAC_CENTER_DELETED',
      'Disaster DRRM',
      target?.name || id,
      `Deleted evacuation center ${target?.name || id}`
    );
  };

  // HARD-STOP: Duplicate Relief Assistance
  const recordReliefDistribution = (
    dist: Omit<ReliefDistribution, 'id' | 'tenantId' | 'distributedAt'>
  ): ValidationResult => {
    if (isMobileCloudOnly) {
      return {
        valid: false,
        title: 'Mobile View/Update Mode',
        message: 'Recording new relief distributions is disabled on mobile devices.',
      };
    }
    const existing = reliefDistributions.find(
      (r) => r.tenantId === currentTenantId && r.eventName === dist.eventName && r.householdId === dist.householdId
    );

    if (existing) {
      logAudit(
        'HARD_STOP_DUPLICATE_AYUDA',
        'Disaster & Relief',
        dist.householdId,
        `Blocked duplicate relief release to household ${dist.householdId} (${dist.recipientName}) for event ${dist.eventName}`,
        'BLOCKED'
      );
      return {
        valid: false,
        title: 'Hard Stop: Duplicate Relief Assistance Detected',
        message: `Household ${dist.householdId} (${dist.recipientName}) has ALREADY received assistance for "${dist.eventName}" on ${existing.distributedAt}. Anti-duplicate distribution policy prohibits double-issuance of identical relief packages.`,
        suggestedAction: 'Verify household composition or check if a different authorized supplemental assistance category applies.',
      };
    }

    const newDist: ReliefDistribution = {
      ...dist,
      id: `dist-${Date.now()}`,
      tenantId: currentTenantId,
      distributedAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
    };
    setReliefDistributions((prev) => [newDist, ...prev]);
    void safeUpsertRows('relief_distributions', [recordToSnake(newDist)]);
    logAudit(
      'RELIEF_DISTRIBUTED',
      'Disaster & Relief',
      dist.householdId,
      `Issued ${dist.packageType} to ${dist.recipientName} (${dist.purok})`
    );
    return { valid: true };
  };

  const updateReliefDistribution = (id: string, updates: Partial<ReliefDistribution>) => {
    const existing = reliefDistributions.find((r) => r.id === id);
    setReliefDistributions((prev) => prev.map((r) => (r.id === id ? { ...r, ...updates } : r)));
    void safeUpdateRow('relief_distributions', id, recordToSnake(updates));
    logAudit(
      'RELIEF_UPDATED',
      'Disaster & Relief',
      existing?.householdId || id,
      `Updated relief distribution record for ${updates.recipientName || existing?.recipientName || id}`
    );
  };

  const deleteReliefDistribution = (id: string) => {
    if (isMobileCloudOnly) {
      showSyncToast('Deleting records is disabled on mobile devices.');
      return;
    }
    const existing = reliefDistributions.find((r) => r.id === id);
    if (!existing) return;
    setReliefDistributions((prev) => prev.filter((r) => r.id !== id));
    void safeDeleteRow('relief_distributions', id);
    logAudit(
      'RELIEF_DELETED',
      'Disaster & Relief',
      existing.householdId || id,
      `Deleted relief distribution record for ${existing.recipientName} (${existing.eventName})`
    );
  };

  // =========================================================================
  // AYUDA & SOCIAL ASSISTANCE MANAGEMENT (DSWD / DILG / COA-COMPLIANT)
  // =========================================================================
  const addSocialProgram = (
    program: Omit<SocialProgram, 'id' | 'tenantId' | 'registeredBeneficiaries'>
  ): SocialProgram => {
    if (isMobileCloudOnly) {
      showSyncToast('Adding new records is disabled on mobile devices.');
      return {
        ...program,
        id: 'blocked-mobile',
        tenantId: currentTenantId,
        registeredBeneficiaries: 0,
      };
    }
    const newProgram: SocialProgram = {
      ...program,
      id: `soc-${Date.now()}`,
      tenantId: currentTenantId,
      registeredBeneficiaries: 0,
    };
    setSocialPrograms((prev) => [newProgram, ...prev]);
    void safeUpsertRows('social_programs', [recordToSnake(newProgram)]);
    logAudit(
      'SOCIAL_PROGRAM_CREATED',
      'Ayuda & Social Assistance',
      newProgram.id,
      `Created social welfare program "${newProgram.title}" sponsored by ${newProgram.sponsor} (${newProgram.grantAmount})`,
      'SUCCESS',
      {
        previousState: 'Unregistered Program',
        newState: `${newProgram.title} | Status: ${newProgram.status} | Grant: ${newProgram.grantAmount}`,
        financialImpact: newProgram.defaultAmount,
        category: 'Community & Operations',
      }
    );
    return newProgram;
  };

  const enrollAyudaBeneficiary = (
    payload: Omit<AyudaBeneficiary, 'id' | 'tenantId' | 'referenceNumber' | 'status' | 'dateApplied'>
  ): ValidationResult & { record?: AyudaBeneficiary } => {
    if (isMobileCloudOnly) {
      return {
        valid: false,
        title: 'Mobile View/Update Mode',
        message: 'Enrolling new beneficiaries is disabled on mobile devices.',
      };
    }
    const resident = residents.find(
      (r) => r.tenantId === currentTenantId && r.id === payload.residentId
    );
    if (!resident) {
      return {
        valid: false,
        title: 'RBI Resident Not Found',
        message: 'The selected applicant does not exist in the Registry of Barangay Inhabitants (RBI).',
        suggestedAction: 'Select a registered resident from the RBI or register the resident first.',
      };
    }

    // Hard-Stop 1: Residency Status Check (Block Deceased or Transferred)
    if (resident.residencyStatus === 'Deceased' || resident.residencyStatus === 'Transferred') {
      logAudit(
        'HARD_STOP_AYUDA_INELIGIBLE_RESIDENT',
        'Ayuda & Social Assistance',
        resident.recordNumber,
        `Blocked Ayuda enrollment for ${resident.firstName} ${resident.lastName} (${resident.recordNumber}) into "${payload.programTitle}": Residency status is "${resident.residencyStatus}".`,
        'BLOCKED',
        {
          previousState: `RBI Status: ${resident.residencyStatus}`,
          newState: 'BLOCKED: Statutory Residency Requirement Failed',
          financialImpact: payload.amountOrValue,
          category: 'Community & Operations',
        }
      );
      return {
        valid: false,
        title: `Hard Stop: Ineligible Residency Status (${resident.residencyStatus})`,
        message: `${resident.firstName} ${resident.lastName} (${resident.recordNumber}) is tagged as "${resident.residencyStatus}" in the Registry of Barangay Inhabitants (RBI). DSWD/DILG rules strictly prohibit enrolling deceased or transferred individuals into barangay social assistance payrolls.`,
        suggestedAction: 'Verify the resident profile in the RBI or enroll an eligible surviving household member instead.',
      };
    }

    // Hard-Stop 2: Duplicate Enrollment Check (Same residentId + same programId, non-Disqualified)
    const duplicate = ayudaBeneficiaries.find(
      (b) =>
        b.tenantId === currentTenantId &&
        b.residentId === payload.residentId &&
        b.programId === payload.programId &&
        b.status !== 'Disqualified'
    );

    if (duplicate) {
      logAudit(
        'HARD_STOP_AYUDA_DUPLICATE_ENROLLMENT',
        'Ayuda & Social Assistance',
        duplicate.referenceNumber,
        `Blocked duplicate Ayuda enrollment for ${payload.residentName} in "${payload.programTitle}" (existing active record: ${duplicate.referenceNumber}, Status: ${duplicate.status}).`,
        'BLOCKED',
        {
          previousState: `Existing Enrollment: ${duplicate.referenceNumber} (${duplicate.status})`,
          newState: 'BLOCKED: Duplicate Program Beneficiary',
          financialImpact: payload.amountOrValue,
          category: 'Community & Operations',
        }
      );
      return {
        valid: false,
        title: 'Hard Stop: Duplicate Beneficiary Enrollment',
        message: `${payload.residentName} is ALREADY enrolled in "${payload.programTitle}" under Reference ${duplicate.referenceNumber} (Status: ${duplicate.status}). COA anti-duplication guidelines prohibit double-listing the same beneficiary in the same grant program.`,
        suggestedAction: 'Review the existing beneficiary record in the Masterlist or select a different social assistance program.',
      };
    }

    const refNumber = getNextSequence(
      tenantAyudaBeneficiaries.map((item) => item.referenceNumber || ''),
      `AYD-${new Date().getFullYear()}-`,
      4,
      1
    );
    const today = new Date().toISOString().split('T')[0];

    const newRecord: AyudaBeneficiary = {
      ...payload,
      id: `ayd-${Date.now()}`,
      tenantId: currentTenantId,
      referenceNumber: refNumber,
      status: 'Pending Verification',
      dateApplied: today,
    };

    setAyudaBeneficiaries((prev) => [newRecord, ...prev]);
    void safeUpsertRows('ayuda_beneficiaries', [recordToSnake(newRecord)]);

    // Increment registeredBeneficiaries counter on the linked social program
    const linkedProgram = socialPrograms.find((p) => p.id === payload.programId);
    if (linkedProgram) {
      const nextCount = (linkedProgram.registeredBeneficiaries || 0) + 1;
      setSocialPrograms((prev) =>
        prev.map((p) =>
          p.id === payload.programId ? { ...p, registeredBeneficiaries: nextCount } : p
        )
      );
      void safeUpdateRow(
        'social_programs',
        payload.programId,
        recordToSnake({ registeredBeneficiaries: nextCount })
      );
    }

    logAudit(
      'AYUDA_BENEFICIARY_ENROLLED',
      'Ayuda & Social Assistance',
      refNumber,
      `Enrolled ${newRecord.residentName} (${resident.recordNumber}, ${newRecord.purok}) into "${newRecord.programTitle}" for ₱${newRecord.amountOrValue.toLocaleString()} (${newRecord.sectorCategory}).${newRecord.indigencyCertRef ? ` Indigency Cert: ${newRecord.indigencyCertRef}.` : ''}`,
      'SUCCESS',
      {
        previousState: 'Unenrolled Applicant',
        newState: `${refNumber} | Status: Pending Verification | Grant: ₱${newRecord.amountOrValue.toLocaleString()}`,
        financialImpact: newRecord.amountOrValue,
        category: 'Community & Operations',
      }
    );

    return { valid: true, record: newRecord };
  };

  const approveAyudaBeneficiary = (id: string) => {
    const target = ayudaBeneficiaries.find((b) => b.id === id);
    if (!target || target.status !== 'Pending Verification') return;

    const updates: Partial<AyudaBeneficiary> = {
      status: 'Approved',
      approvedBy: currentUser.name,
    };

    setAyudaBeneficiaries((prev) =>
      prev.map((b) => (b.id === id ? { ...b, ...updates } : b))
    );
    void safeUpdateRow('ayuda_beneficiaries', id, recordToSnake(updates));

    logAudit(
      'AYUDA_BENEFICIARY_APPROVED',
      'Ayuda & Social Assistance',
      target.referenceNumber,
      `Approved Ayuda beneficiary ${target.residentName} (${target.referenceNumber}) for "${target.programTitle}" amounting to ₱${target.amountOrValue.toLocaleString()}. Authorized by ${currentUser.name}.`,
      'SUCCESS',
      {
        previousState: `Status: ${target.status}`,
        newState: `Status: Approved | Approved By: ${currentUser.name}`,
        financialImpact: target.amountOrValue,
        category: 'Community & Operations',
      }
    );
  };

  const releaseAyudaBeneficiary = (id: string) => {
    const target = ayudaBeneficiaries.find((b) => b.id === id);
    if (!target || target.status !== 'Approved') return;

    const releaseTimestamp = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const claimRef = getNextSequence(
      tenantAyudaBeneficiaries.map((item) => item.claimReference || ''),
      `CLM-${new Date().getFullYear()}-`,
      4,
      1
    );
    const updates: Partial<AyudaBeneficiary> = {
      status: 'Released',
      dateReleased: releaseTimestamp,
      releasedBy: currentUser.name,
      claimReference: claimRef,
    };

    setAyudaBeneficiaries((prev) =>
      prev.map((b) => (b.id === id ? { ...b, ...updates } : b))
    );
    void safeUpdateRow('ayuda_beneficiaries', id, recordToSnake(updates));

    logAudit(
      'AYUDA_GRANT_RELEASED',
      'Ayuda & Social Assistance',
      claimRef,
      `Released ₱${target.amountOrValue.toLocaleString()} (${target.assistanceType}) to ${target.residentName} (${target.referenceNumber}) under "${target.programTitle}". Voucher/Claim Ref: ${claimRef}.`,
      'SUCCESS',
      {
        previousState: `Status: ${target.status} | Unclaimed`,
        newState: `Status: Released | Claim Ref: ${claimRef} | Released By: ${currentUser.name}`,
        financialImpact: target.amountOrValue,
        category: 'Community & Operations',
      }
    );
  };

  const disqualifyAyudaBeneficiary = (id: string, reason: string) => {
    const target = ayudaBeneficiaries.find((b) => b.id === id);
    if (!target || target.status === 'Released' || target.status === 'Disqualified') return;

    const cleanReason = reason.trim() || 'Failed eligibility verification';
    const nextRemarks = target.remarks
      ? `${target.remarks} | Disqualified: ${cleanReason}`
      : `Disqualified: ${cleanReason}`;
    const updates: Partial<AyudaBeneficiary> = {
      status: 'Disqualified',
      remarks: nextRemarks,
    };

    setAyudaBeneficiaries((prev) =>
      prev.map((b) => (b.id === id ? { ...b, ...updates } : b))
    );
    void safeUpdateRow('ayuda_beneficiaries', id, recordToSnake(updates));

    // Decrement registeredBeneficiaries on linked program
    const linkedProgram = socialPrograms.find((p) => p.id === target.programId);
    if (linkedProgram && linkedProgram.registeredBeneficiaries > 0) {
      const nextCount = Math.max(0, linkedProgram.registeredBeneficiaries - 1);
      setSocialPrograms((prev) =>
        prev.map((p) =>
          p.id === target.programId ? { ...p, registeredBeneficiaries: nextCount } : p
        )
      );
      void safeUpdateRow(
        'social_programs',
        target.programId,
        recordToSnake({ registeredBeneficiaries: nextCount })
      );
    }

    logAudit(
      'AYUDA_BENEFICIARY_DISQUALIFIED',
      'Ayuda & Social Assistance',
      target.referenceNumber,
      `Disqualified ${target.residentName} (${target.referenceNumber}) from "${target.programTitle}". Reason: ${cleanReason}`,
      'WARNING',
      {
        previousState: `Status: ${target.status}`,
        newState: `Status: Disqualified (${cleanReason})`,
        financialImpact: target.amountOrValue,
        category: 'Community & Operations',
      }
    );
  };

  const addConsultation = (consultation: Omit<HealthConsultation, 'id' | 'tenantId'>): HealthConsultation => {
    if (isMobileCloudOnly) {
      showSyncToast('Adding new records is disabled on mobile devices.');
      return { ...consultation, id: 'blocked-mobile', tenantId: currentTenantId };
    }
    const newConsultation: HealthConsultation = {
      ...consultation,
      id: `con-${Date.now()}`,
      tenantId: currentTenantId,
    };
    setHealthConsultations((prev) => [newConsultation, ...prev]);
    void safeUpsertRows('health_consultations', [recordToSnake(newConsultation)]);
    logAudit(
      'HEALTH_CONSULTATION_LOGGED',
      'Health Services',
      newConsultation.residentName,
      `Logged ${newConsultation.serviceType} for ${newConsultation.residentName}`
    );
    return newConsultation;
  };

  const updateConsultation = (id: string, updates: Partial<HealthConsultation>) => {
    const target = healthConsultations.find((c) => c.id === id);
    setHealthConsultations((prev) => prev.map((c) => (c.id === id ? { ...c, ...updates } : c)));
    void safeUpdateRow('health_consultations', id, recordToSnake(updates));
    logAudit(
      'HEALTH_CONSULTATION_UPDATED',
      'Health Services',
      updates.residentName || target?.residentName || id,
      `Updated health consultation for ${updates.residentName || target?.residentName || id}`
    );
  };

  const deleteConsultation = (id: string) => {
    if (isMobileCloudOnly) {
      showSyncToast('Deleting records is disabled on mobile devices.');
      return;
    }
    const target = healthConsultations.find((c) => c.id === id);
    setHealthConsultations((prev) => prev.filter((c) => c.id !== id));
    void safeDeleteRow('health_consultations', id);
    logAudit(
      'HEALTH_CONSULTATION_DELETED',
      'Health Services',
      target?.residentName || id,
      `Deleted health consultation record`
    );
  };

  const addHealthProgram = (program: Omit<HealthProgram, 'id' | 'tenantId'>): HealthProgram => {
    if (isMobileCloudOnly) {
      showSyncToast('Adding new records is disabled on mobile devices.');
      return { ...program, id: 'blocked-mobile', tenantId: currentTenantId };
    }
    const newProgram: HealthProgram = {
      ...program,
      id: `hp-${Date.now()}`,
      tenantId: currentTenantId,
    };
    setHealthPrograms((prev) => [newProgram, ...prev]);
    void safeUpsertRows('health_programs', [recordToSnake(newProgram)]);
    logAudit(
      'HEALTH_PROGRAM_CREATED',
      'Health Services',
      newProgram.title,
      `Created health program "${newProgram.title}" (Target: ${newProgram.targetCount} residents)`
    );
    return newProgram;
  };

  const updateHealthProgram = (id: string, updates: Partial<HealthProgram>) => {
    const target = healthPrograms.find((p) => p.id === id);
    setHealthPrograms((prev) => prev.map((p) => (p.id === id ? { ...p, ...updates } : p)));
    void safeUpdateRow('health_programs', id, recordToSnake(updates));
    logAudit(
      'HEALTH_PROGRAM_UPDATED',
      'Health Services',
      updates.title || target?.title || id,
      `Updated health program "${updates.title || target?.title || id}"`
    );
  };

  const deleteHealthProgram = (id: string) => {
    if (isMobileCloudOnly) {
      showSyncToast('Deleting records is disabled on mobile devices.');
      return;
    }
    const target = healthPrograms.find((p) => p.id === id);
    setHealthPrograms((prev) => prev.filter((p) => p.id !== id));
    void safeDeleteRow('health_programs', id);
    logAudit(
      'HEALTH_PROGRAM_DELETED',
      'Health Services',
      target?.title || id,
      `Deleted health program "${target?.title || id}"`
    );
  };

  const addCalendarEvent = (evt: Omit<CalendarEvent, 'id' | 'tenantId'>) => {
    if (isMobileCloudOnly) {
      showSyncToast('Adding new records is disabled on mobile devices.');
      return;
    }
    const newEvt: CalendarEvent = {
      ...evt,
      id: `cal-${Date.now()}`,
      tenantId: currentTenantId,
    };
    setCalendarEvents((prev) => [...prev, newEvt]);
    void safeUpsertRows('calendar_events', [recordToSnake(newEvt)]);
    logAudit(
      'CALENDAR_EVENT_ADDED',
      'Calendar & Scheduling',
      newEvt.title,
      `Scheduled ${evt.category}: ${evt.title} on ${evt.dateTime}`
    );
  };

  const updateCalendarEvent = (id: string, updates: Partial<CalendarEvent>) => {
    const existing = calendarEvents.find((e) => e.id === id);
    setCalendarEvents((prev) => prev.map((e) => (e.id === id ? { ...e, ...updates } : e)));
    void safeUpdateRow('calendar_events', id, recordToSnake(updates));
    logAudit(
      'CALENDAR_EVENT_UPDATED',
      'Calendar & Scheduling',
      updates.title || existing?.title || id,
      `Updated scheduled calendar entry "${updates.title || existing?.title || id}"`
    );
  };

  const deleteCalendarEvent = (id: string) => {
    if (isMobileCloudOnly) {
      showSyncToast('Deleting records is disabled on mobile devices.');
      return;
    }
    const existing = calendarEvents.find((e) => e.id === id);
    if (!existing) return;
    setCalendarEvents((prev) => prev.filter((e) => e.id !== id));
    void safeDeleteRow('calendar_events', id);
    logAudit(
      'CALENDAR_EVENT_DELETED',
      'Calendar & Scheduling',
      existing.title || id,
      `Deleted calendar entry "${existing.title}" (${existing.dateTime})`,
      'WARNING'
    );
  };

  const addLegislativeMeasure = (m: Omit<LegislativeMeasure, 'id' | 'tenantId'>) => {
    if (isMobileCloudOnly) {
      showSyncToast('Adding new records is disabled on mobile devices.');
      return;
    }
    const newMeasure: LegislativeMeasure = {
      ...m,
      id: `leg-${Date.now()}`,
      tenantId: currentTenantId,
    };
    setLegislation((prev) => [newMeasure, ...prev]);
    void safeUpsertRows('legislative_measures', [recordToSnake(newMeasure)]);
    logAudit('LEGISLATIVE_MEASURE_FILED', 'Sanggunian & Legislative', m.referenceNumber, `Filed ${m.type}: ${m.title}`);
  };

  const updateLegislativeStatus = (id: string, status: LegislativeMeasure['status']) => {
    const today = new Date().toISOString().split('T')[0];
    setLegislation((prev) =>
      prev.map((l) =>
        l.id === id ? { ...l, status, dateEnacted: status === 'Enacted' ? today : l.dateEnacted } : l
      )
    );
    void safeUpdateRow(
      'legislative_measures',
      id,
      recordToSnake({
        status,
        ...(status === 'Enacted' ? { dateEnacted: today } : {}),
      })
    );
    logAudit('LEGISLATIVE_STATUS_UPDATED', 'Sanggunian & Legislative', id, `Updated legislative measure status to ${status}`);
  };

  const goBack = useCallback(() => {
    setModuleHistory((prev) => {
      const next = [...prev];
      while (next.length > 0) {
        const candidate = next.pop()!;
        const normalized = candidate === 'business' ? 'businesses' : candidate;
        if (candidate !== activeModule && canAccessModule(normalized)) {
          setActiveModuleState(candidate);
          return next;
        }
      }
      if (activeModule !== 'dashboard' && canAccessModule('dashboard')) {
        setActiveModuleState('dashboard');
      }
      return [];
    });
  }, [activeModule, canAccessModule]);

  const previousModule = useMemo(() => {
    for (let i = moduleHistory.length - 1; i >= 0; i -= 1) {
      const candidate = moduleHistory[i];
      const normalized = candidate === 'business' ? 'businesses' : candidate;
      if (candidate !== activeModule && canAccessModule(normalized)) {
        return candidate;
      }
    }
    if (activeModule !== 'dashboard' && canAccessModule('dashboard')) {
      return 'dashboard';
    }
    return null;
  }, [moduleHistory, activeModule, canAccessModule]);

  const canGoBack = previousModule !== null;

  const setCurrentUserRole = (role: UserRole) => {
    const target = allUsers.find((u) => u.role === role);
    if (target) {
      setCurrentUserId(target.id);
      setModuleHistory((prev) => prev.filter((m) => canAccessModule(m === 'business' ? 'businesses' : m, target.role)));
      if (!canAccessModule(activeModule, target.role)) {
        const allowed = rolePermissions[target.role] || DEFAULT_ROLE_PERMISSIONS[target.role] || ['dashboard'];
        const primaryMod = allowed.find((m) => m !== 'dashboard' && !DISABLED_MODULES.includes(m)) || 'dashboard';
        setActiveModuleState(allowed.includes('dashboard') ? 'dashboard' : primaryMod);
      }
    }
  };

  const switchUser = (userId: string) => {
    const target = allUsers.find((u) => u.id === userId);
    if (target) {
      setCurrentUserId(target.id);
      setModuleHistory((prev) => prev.filter((m) => canAccessModule(m === 'business' ? 'businesses' : m, target.role)));
      if (!canAccessModule(activeModule, target.role)) {
        const allowed = rolePermissions[target.role] || DEFAULT_ROLE_PERMISSIONS[target.role] || ['dashboard'];
        const primaryMod = allowed.find((m) => m !== 'dashboard' && !DISABLED_MODULES.includes(m)) || 'dashboard';
        setActiveModuleState(allowed.includes('dashboard') ? 'dashboard' : primaryMod);
      }
    }
  };

  const resetOperationalData = () => {
    if (isMobileCloudOnly) {
      showSyncToast('Deleting or resetting data is disabled on mobile devices.');
      return;
    }
    if (currentUser.role !== 'punong_barangay' && currentUser.role !== 'system_admin') {
      showSyncToast('Only the Punong Barangay or System Administrator can reset operational data.');
      return;
    }
    setPpas([]);
    setResidents([]);
    setHouseholds([]);
    setServiceRequests([]);
    setBusinesses([]);
    setBlotter([]);
    setLuponCases([]);
    setLegislation([]);
    setPurchaseRequests([]);
    setRfqs([]);
    setBacResolutions([]);
    setVouchers([]);
    setProjects([]);
    setDispatches([]);
    setEvacuationCenters([]);
    setReliefDistributions([]);
    setCalendarEvents([]);
    setHealthPrograms([]);
    setHealthConsultations([]);
    setSocialPrograms([]);
    setAyudaBeneficiaries([]);
    setUploadedDocuments([]);
    setAuditLogs([]);

    void (async () => {
      await safeClearTables([
        'budget_ppas',
        'residents',
        'households',
        'service_requests',
        'business_records',
        'blotter_incidents',
        'lupon_cases',
        'legislative_measures',
        'purchase_requests',
        'request_for_quotations',
        'bac_resolutions',
        'disbursement_vouchers',
        'project_records',
        'tanod_dispatches',
        'evacuation_centers',
        'relief_distributions',
        'calendar_events',
        'health_programs',
        'health_consultations',
        'social_programs',
        'ayuda_beneficiaries',
        'uploaded_documents',
        'audit_logs',
      ]);

      // Prune any stale duplicate barangay_profile rows (e.g. default template) so only the active barangay remains
      const storedProfiles = await localFetchStoredRows('barangay_profile');
      for (const row of storedProfiles) {
        if (row.id !== currentTenantId) {
          await safeDeleteRow('barangay_profile', row.id);
        }
      }

      logAudit(
        'SYSTEM_DATA_RESET',
        'Database Admin',
        currentTenantId,
        'Erased all operational records and synced deletions to the cloud database. Barangay identity, official seal, puroks, and user accounts preserved.'
      );

      if (typeof navigator !== 'undefined' && navigator.onLine) {
        await executeTursoSync({ manual: false });
      }
    })();
  };

  return (
    <BPMSContext.Provider
      value={{
        isLoading,
        localDbReady,
        isOnline,
        isAuthenticated: Boolean(serverSession),
        authenticatedEmail: serverSession?.email || null,
        sessionToken: serverSession?.token || null,
        needsInitialAdminSetup,
        signInWithEmail,
        bootstrapInitialAdmin,
        signOut,
        screensaverPreviewOpen,
        setScreensaverPreviewOpen,
        isMobileCloudOnly,
        canAddRecords,
        canDeleteRecords,
        canPrintRecords,
        canEditSettings,
        deviceId,
        deviceLabel,
        setDeviceLabel,
        cloudConfigured,
        cloudConnected,
        cloudRecordCount,
        cloudSyncStatus,
        cloudSyncError,
        cloudAuthRequired,
        lastSyncedAt,
        lastPulledAt,
        pendingChanges,
        conflictHistory,
        syncToast,
        dismissSyncToast,
        localStorageStats,
        refreshLocalStorageStats,
        isSyncModalOpen,
        setIsSyncModalOpen,
        syncNow,
        forcePushAllLocalToCloud,
        forcePullFullFromCloud,
        uploadedDocuments,
        addUploadedDocument,
        updateUploadedDocument,
        deleteUploadedDocument,
        getDocumentViewUrl,
        hasTenantProfile,
        tenants,
        currentTenant,
        setTenantId: setCurrentTenantId,
        currentUser,
        allUsers,
        setCurrentUserRole,
        switchUser,
        updateUserAvatar,
        addUserAccount,
        updateUserAccount,
        setUserPassword,
        deleteUserAccount,
        activeModule,
        setActiveModule,
        moduleHistory,
        canGoBack,
        previousModule,
        goBack,
        strictPositionAccess,
        setStrictPositionAccess,
        hideUnauthorizedModules,
        setHideUnauthorizedModules,
        roleDefinitions,
        rolePermissions,
        canAccessModule,
        toggleRoleModulePermission,
        addUserRole,
        updateUserRole,
        deleteUserRole,
        resetRolePermissionsToDefault,
        residents: tenantResidents,
        households: tenantHouseholds,
        serviceRequests: tenantRequests,
        businesses: tenantBusinesses,
        blotter: tenantBlotter,
        luponCases: tenantLupon,
        legislation: tenantLegislation,
        ppas: tenantPpas,
        purchaseRequests: tenantPrs,
        rfqs: tenantRfqs,
        bacResolutions: tenantBacResolutions,
        vouchers: tenantVouchers,
        projects: tenantProjects,
        dispatches: tenantDispatches,
        evacuationCenters: tenantEvac,
        reliefDistributions: tenantRelief,
        calendarEvents: tenantCalendar,
        auditLogs: tenantAudit,
        healthPrograms: tenantHealth,
        healthConsultations: tenantHealthConsultations,
        socialPrograms: tenantSocial,
        ayudaBeneficiaries: tenantAyudaBeneficiaries,
        notifications: notifications.filter((n) => canAccessModule(n.targetModule)),
        updateTenant,
        addResident,
        updateResident,
        deleteResident,
        addHousehold,
        updateHousehold,
        deleteHousehold,
        addHouseholdMember,
        removeHouseholdMember,
        getResidentOpenCases,
        findDuplicateServiceRequest,
        checkServiceRequestEligibility,
        createServiceRequest,
        updateServiceRequest,
        deleteServiceRequest,
        processPayment,
        approveServiceRequest,
        rejectServiceRequest,
        addBusiness,
        updateBusiness,
        updateBusinessStatus,
        deleteBusiness,
        addBlotter,
        updateBlotter,
        deleteBlotter,
        elevateBlotterToLupon,
        updateLuponStage,
        addLuponCase,
        updateLuponCase,
        deleteLuponCase,
        issueCertificateToFileAction,
        addPPA,
        updatePPA,
        deletePPA,
        addPurchaseRequest,
        certifyPrFunds,
        approvePrCaptain,
        issuePurchaseOrder,
        addRfq,
        updateRfq,
        deleteRfq,
        addBacResolution,
        deleteBacResolution,
        addConsultation,
        updateConsultation,
        deleteConsultation,
        addHealthProgram,
        updateHealthProgram,
        deleteHealthProgram,
        addVoucher,
        approveVoucher,
        releaseVoucherCheck,
        addProject,
        updateProject,
        addDispatch,
        updateDispatch,
        updateDispatchStatus,
        deleteDispatch,
        addEvacuationCenter,
        updateEvacuationCenter,
        deleteEvacuationCenter,
        recordReliefDistribution,
        updateReliefDistribution,
        deleteReliefDistribution,
        addSocialProgram,
        enrollAyudaBeneficiary,
        approveAyudaBeneficiary,
        releaseAyudaBeneficiary,
        disqualifyAyudaBeneficiary,
        addCalendarEvent,
        updateCalendarEvent,
        deleteCalendarEvent,
        addLegislativeMeasure,
        updateLegislativeStatus,
        searchQuery,
        setSearchQuery,
        isSearchOpen,
        setIsSearchOpen,
        isAssistantOpen,
        setIsAssistantOpen,
        verificationCode,
        setVerificationCode,
        resetOperationalData,
        exportDatabaseBackup,
        importDatabaseBackup,
        generateSqlDump,
        printPreviewConfig,
        openPrintPreview,
        closePrintPreview,
      }}
    >
      {children}
    </BPMSContext.Provider>
  );
};

export const useBPMS = () => {
  const context = useContext(BPMSContext);
  if (!context) throw new Error('useBPMS must be used within a BPMSProvider');
  return context;
};
