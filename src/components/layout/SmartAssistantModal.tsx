import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  X,
  Send,
  Square,
  RotateCcw,
  Loader2,
  ExternalLink,
  WifiOff,
  Check,
  AlertCircle,
  ClipboardCheck,
  Calendar,
  ShieldAlert,
} from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import {
  detectPromptLanguage,
  formatFriendlyAssistantError,
  runOfflineAssistantQuery,
} from '../../lib/assistantOffline.ts';

type PersonaMode = 'official' | 'visitor' | 'investor';

interface SourceLink {
  title: string;
  uri: string;
}

interface PendingAssistantAction {
  id: string;
  kind: 'blotter' | 'calendar';
  titleOrSubject: string;
  partyOne: string;
  partyTwo?: string;
  dateTime: string;
  venueOrLocation: string;
  narrative?: string;
  status: 'pending' | 'confirmed' | 'cancelled';
  createdRef?: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolBadges?: string[];
  sources?: SourceLink[];
  isError?: boolean;
  retryPrompt?: string;
  offlineLocal?: boolean;
  pendingActions?: PendingAssistantAction[];
}

interface ToolCallItem {
  id?: string;
  name: string;
  args: Record<string, unknown>;
}

interface AssistantApiResponse {
  status?: 'completed' | 'tool_calls';
  provider?: 'gemini' | 'groq';
  modelUsed?: string;
  reply?: string;
  text?: string;
  toolCalls?: ToolCallItem[];
  geminiContents?: unknown[];
  groqMessages?: Array<Record<string, unknown>>;
  sources?: SourceLink[];
  error?: string;
  errorCode?: string;
}

const CLIENT_REQUEST_TIMEOUT_MS = 25_000;

const ALL_MODULE_IDS = [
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
];

export const SmartAssistantModal: React.FC = () => {
  const {
    isAssistantOpen,
    setIsAssistantOpen,
    isOnline,
    sessionToken,
    canAddRecords,
    isMobileCloudOnly,
    currentTenant,
    currentUser,
    activeModule,
    setActiveModule,
    canAccessModule,
    residents,
    households,
    serviceRequests,
    businesses,
    blotter,
    luponCases,
    ppas,
    legislation,
    addBlotter,
    addCalendarEvent,
    getResidentOpenCases,
  } = useBPMS();

  const derivePersonaFromUser = (): PersonaMode => {
    const roleStr = String(currentUser.role || '').toLowerCase();
    if (roleStr.includes('visitor') || roleStr.includes('resident') || roleStr.includes('public')) {
      return 'visitor';
    }
    if (roleStr.includes('investor')) {
      return 'investor';
    }
    return 'official';
  };

  const [persona, setPersona] = useState<PersonaMode>(derivePersonaFromUser);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStage, setLoadingStage] = useState<'thinking' | 'lookup'>('thinking');

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const userCancelledRef = useRef<boolean>(false);
  const lastSubmittedPromptRef = useRef<string>('');

  useEffect(() => {
    setPersona(derivePersonaFromUser());
  }, [currentUser.id, currentUser.role]);

  useEffect(() => {
    if (isAssistantOpen) {
      setTimeout(() => {
        scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    }
  }, [messages, isAssistantOpen, isLoading]);

  // Abort any in-flight request if component unmounts
  useEffect(() => {
    return () => {
      activeAbortRef.current?.abort();
    };
  }, []);

  const permittedModules = ALL_MODULE_IDS.filter((mod) => canAccessModule(mod));

  const normalize = (val?: string) =>
    String(val || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const buildOfflineDataset = (activePersona: PersonaMode) => ({
    barangayName: currentTenant.name,
    isOfficialMode: activePersona === 'official',
    canAccessResidents: canAccessModule('residents'),
    canAccessBlotter: canAccessModule('blotter'),
    canAccessLupon: canAccessModule('lupon'),
    canAccessBusinesses: canAccessModule('businesses'),
    canAccessFrontline: canAccessModule('frontline'),
    residents,
    households,
    serviceRequests,
    businesses,
    blotter,
    luponCases,
  });

  const executeToolCall = (
    call: ToolCallItem,
    activePersona: PersonaMode,
    queuedActions: PendingAssistantAction[]
  ): { result: unknown; badge: string } => {
    const args = call.args || {};

    switch (call.name) {
      case 'lookup_resident': {
        if (activePersona !== 'official' || !canAccessModule('residents')) {
          return {
            badge: 'RBAC Privacy Guard',
            result: {
              authorized: false,
              reason:
                'RA 10173 Data Privacy & RBAC Guard: Resident PII lookup is only available to authorized Barangay Officials in Official mode.',
            },
          };
        }

        const q = normalize(String(args.query || ''));
        const purokFilter = normalize(String(args.purok || ''));
        const addressFilter = normalize(String(args.address || ''));
        const sectorFilter = normalize(String(args.sectorTag || ''));
        const queryTokens = q ? q.split(' ').filter(Boolean) : [];

        const allMatches = residents.filter((r) => {
          const first = normalize(r.firstName);
          const middle = normalize(r.middleName);
          const last = normalize(r.lastName);
          const suffix = normalize(r.suffix);
          const alias = normalize(r.alias);
          const recNo = normalize(r.recordNumber);

          const variants = [
            normalize(`${r.firstName} ${r.lastName}`),
            normalize(`${r.firstName} ${r.middleName || ''} ${r.lastName} ${r.suffix || ''}`),
            normalize(`${r.lastName} ${r.firstName} ${r.middleName || ''}`),
            middle ? normalize(`${r.firstName} ${middle[0]} ${r.lastName}`) : '',
            alias,
            recNo,
          ].filter(Boolean);

          const nameTokens = [
            ...first.split(' '),
            ...middle.split(' '),
            ...last.split(' '),
            ...suffix.split(' '),
            ...alias.split(' '),
            recNo,
          ].filter(Boolean);

          const matchQ =
            !q ||
            variants.some((v) => v.includes(q)) ||
            (queryTokens.length > 0 &&
              queryTokens.every((qt) =>
                nameTokens.some((nt) => nt === qt || nt.startsWith(qt))
              ));

          const fullLocation = normalize(`${r.purok} ${r.streetAddress}`);
          const matchPurok = !purokFilter || fullLocation.includes(purokFilter);
          const matchAddress = !addressFilter || fullLocation.includes(addressFilter);
          const matchSector =
            !sectorFilter ||
            ((sectorFilter.includes('senior') ||
              sectorFilter.includes('nakatatanda') ||
              sectorFilter.includes('matanda') ||
              sectorFilter.includes('tiguwang') ||
              sectorFilter.includes('elder')) &&
              r.isSeniorCitizen) ||
            ((sectorFilter.includes('pwd') ||
              sectorFilter.includes('kapansanan') ||
              sectorFilter.includes('disab') ||
              sectorFilter.includes('kakulian')) &&
              r.isPWD) ||
            ((sectorFilter.includes('4ps') ||
              sectorFilter.includes('indigent') ||
              sectorFilter.includes('mahirap') ||
              sectorFilter.includes('kabus') ||
              sectorFilter.includes('pantawid')) &&
              r.is4PsBeneficiary) ||
            ((sectorFilter.includes('solo') ||
              sectorFilter.includes('nag iisa') ||
              sectorFilter.includes('single parent')) &&
              r.isSoloParent) ||
            ((sectorFilter.includes('jobseeker') ||
              sectorFilter.includes('job') ||
              sectorFilter.includes('trabaho') ||
              sectorFilter.includes('11261')) &&
              r.isFirstTimeJobseeker);

          return matchQ && matchPurok && matchAddress && matchSector;
        });

        const totalMatches = allMatches.length;
        const matches = allMatches.slice(0, 10).map((r) => {
          const openCases = getResidentOpenCases(r.id, `${r.firstName} ${r.lastName}`);
          return {
            recordNumber: r.recordNumber,
            fullName: [r.firstName, r.middleName, r.lastName, r.suffix].filter(Boolean).join(' '),
            purok: r.purok,
            streetAddress: r.streetAddress,
            residencyStatus: r.residencyStatus,
            hasOpenCaseHold: openCases.hasOpenCase,
            openCaseRefs: [
              ...openCases.openBlotters.map((b) => b.entryNumber),
              ...openCases.openLuponCases.map((k) => k.docketNumber),
            ],
            sectors: [
              r.isSeniorCitizen ? 'Senior Citizen' : null,
              r.isPWD ? 'PWD' : null,
              r.is4PsBeneficiary ? '4Ps' : null,
              r.isSoloParent ? 'Solo Parent' : null,
              r.isFirstTimeJobseeker ? 'First-Time Jobseeker (RA 11261)' : null,
            ].filter(Boolean),
          };
        });

        const needsDisambiguation = Boolean(q) && totalMatches > 1;

        return {
          badge: `RBI Lookup (${totalMatches})`,
          result: {
            authorized: true,
            totalMatches,
            returnedCount: matches.length,
            truncated: totalMatches > matches.length,
            needsDisambiguation,
            ...(needsDisambiguation
              ? {
                  instruction:
                    "Multiple residents match this name. Strictly in the exact same language as the user's latest message, ask which Purok or street address the person lives in before giving full individual details or proceeding.",
                }
              : {}),
            residents: matches,
          },
        };
      }

      case 'lookup_blotter_and_lupon': {
        const kind = normalize(String(args.recordKind || 'all')) || 'all';
        const q = normalize(String(args.query || ''));
        const statusFilter = normalize(String(args.status || ''));
        const tokens = q ? q.split(' ').filter(Boolean) : [];

        const wantsBlotter = kind === 'all' || kind.includes('blotter');
        const wantsLupon = kind === 'all' || kind.includes('lupon') || kind.includes('kp');

        const canBlotter = activePersona === 'official' && canAccessModule('blotter');
        const canLupon = activePersona === 'official' && canAccessModule('lupon');

        if ((wantsBlotter && !canBlotter) && (wantsLupon && !canLupon)) {
          return {
            badge: 'RBAC Privacy Guard',
            result: {
              authorized: false,
              reason:
                'Blotter and Katarungang Pambarangay records are accessible only to authorized Barangay Officials.',
            },
          };
        }

        const matchedBlotters =
          wantsBlotter && canBlotter
            ? blotter.filter((b) => {
                const hay = normalize(
                  `${b.entryNumber} ${b.complainantName} ${b.respondentName} ${b.incidentType} ${b.incidentLocation} ${b.status} ${b.narrative}`
                );
                const matchQ = tokens.length === 0 || tokens.every((t) => hay.includes(t));
                const isOpen =
                  b.status === 'intake' || b.status === 'in_investigation' || b.status === 'referred_to_lupon';
                const matchStatus =
                  !statusFilter ||
                  (statusFilter.includes('open') || statusFilter.includes('active')
                    ? isOpen
                    : normalize(b.status).includes(statusFilter));
                return matchQ && matchStatus;
              })
            : [];

        const matchedLupon =
          wantsLupon && canLupon
            ? luponCases.filter((l) => {
                const hay = normalize(
                  `${l.docketNumber} ${l.complainantName} ${l.respondentName} ${l.disputeSubject} ${l.stage} ${l.mediatorName}`
                );
                const matchQ = tokens.length === 0 || tokens.every((t) => hay.includes(t));
                const isActive = l.stage === 'mediation' || l.stage === 'pangkat_conciliation';
                const matchStatus =
                  !statusFilter ||
                  (statusFilter.includes('open') || statusFilter.includes('active')
                    ? isActive
                    : normalize(l.stage).includes(statusFilter));
                return matchQ && matchStatus;
              })
            : [];

        return {
          badge: `Justice Lookup (${matchedBlotters.length + matchedLupon.length})`,
          result: {
            authorized: true,
            blotters: wantsBlotter
              ? canBlotter
                ? {
                    totalMatches: matchedBlotters.length,
                    totalOpenInBarangay: blotter.filter(
                      (b) =>
                        b.status === 'intake' ||
                        b.status === 'in_investigation' ||
                        b.status === 'referred_to_lupon'
                    ).length,
                    records: matchedBlotters.slice(0, 6).map((b) => ({
                      entryNumber: b.entryNumber,
                      complainant: b.complainantName,
                      respondent: b.respondentName,
                      incidentType: b.incidentType,
                      status: b.status,
                      dateReported: b.dateTimeReported,
                    })),
                  }
                : { authorized: false }
              : undefined,
            luponCases: wantsLupon
              ? canLupon
                ? {
                    totalMatches: matchedLupon.length,
                    totalActiveInBarangay: luponCases.filter(
                      (l) => l.stage === 'mediation' || l.stage === 'pangkat_conciliation'
                    ).length,
                    records: matchedLupon.slice(0, 6).map((l) => ({
                      docketNumber: l.docketNumber,
                      complainant: l.complainantName,
                      respondent: l.respondentName,
                      subject: l.disputeSubject,
                      stage: l.stage,
                      hearingDate: l.hearingDate || null,
                      mediationDeadline: l.mediationDeadline,
                    })),
                  }
                : { authorized: false }
              : undefined,
          },
        };
      }

      case 'lookup_businesses_and_clearances': {
        const kind = normalize(String(args.recordKind || 'all')) || 'all';
        const q = normalize(String(args.query || ''));
        const statusFilter = normalize(String(args.status || ''));
        const tokens = q ? q.split(' ').filter(Boolean) : [];

        const wantsBiz = kind === 'all' || kind.includes('business');
        const wantsClearance =
          kind === 'all' || kind.includes('clearance') || kind.includes('certificate') || kind.includes('request');

        const canBiz = activePersona === 'official' && canAccessModule('businesses');
        const canClearance = activePersona === 'official' && canAccessModule('frontline');

        if ((wantsBiz && !canBiz) && (wantsClearance && !canClearance)) {
          return {
            badge: 'RBAC Privacy Guard',
            result: {
              authorized: false,
              summaryCountsOnly: {
                registeredBusinesses: businesses.length,
                pendingClearances: serviceRequests.filter(
                  (s) => s.status === 'pending_payment' || s.status === 'pending_approval'
                ).length,
              },
              reason: 'Individual business and clearance records require authorized Official access.',
            },
          };
        }

        const matchedBiz =
          wantsBiz && canBiz
            ? businesses.filter((b) => {
                const hay = normalize(
                  `${b.businessId} ${b.businessName} ${b.tradeName || ''} ${b.ownerName} ${b.purok} ${b.lineOfBusiness} ${b.permitStatus}`
                );
                const matchQ = tokens.length === 0 || tokens.every((t) => hay.includes(t));
                const matchStatus = !statusFilter || normalize(b.permitStatus).includes(statusFilter);
                return matchQ && matchStatus;
              })
            : [];

        const matchedClearances =
          wantsClearance && canClearance
            ? serviceRequests.filter((s) => {
                const hay = normalize(
                  `${s.referenceNumber} ${s.applicantName} ${s.certificateType} ${s.purpose} ${s.status} ${s.exemptionLegalBasis || ''}`
                );
                const matchQ = tokens.length === 0 || tokens.every((t) => hay.includes(t));
                const isPending = s.status === 'pending_payment' || s.status === 'pending_approval';
                const matchStatus =
                  !statusFilter ||
                  (statusFilter.includes('pending')
                    ? isPending
                    : statusFilter.includes('exempt')
                    ? s.isExempted
                    : normalize(s.status).includes(statusFilter));
                return matchQ && matchStatus;
              })
            : [];

        return {
          badge: `Frontline Lookup (${matchedBiz.length + matchedClearances.length})`,
          result: {
            authorized: true,
            businesses: wantsBiz
              ? canBiz
                ? {
                    totalMatches: matchedBiz.length,
                    totalActiveInBarangay: businesses.filter((b) => b.permitStatus === 'Active').length,
                    records: matchedBiz.slice(0, 6).map((b) => ({
                      businessId: b.businessId,
                      businessName: b.businessName,
                      ownerName: b.ownerName,
                      purok: b.purok,
                      permitStatus: b.permitStatus,
                      expiryDate: b.expiryDate,
                    })),
                  }
                : { authorized: false }
              : undefined,
            clearances: wantsClearance
              ? canClearance
                ? {
                    totalMatches: matchedClearances.length,
                    totalPendingInBarangay: serviceRequests.filter(
                      (s) => s.status === 'pending_payment' || s.status === 'pending_approval'
                    ).length,
                    records: matchedClearances.slice(0, 6).map((s) => ({
                      referenceNumber: s.referenceNumber,
                      applicantName: s.applicantName,
                      certificateType: s.certificateType,
                      status: s.status,
                      feeAmount: s.feeAmount,
                      isExempted: s.isExempted,
                      dateRequested: s.dateRequested,
                    })),
                  }
                : { authorized: false }
              : undefined,
          },
        };
      }

      case 'get_demographic_summary': {
        return {
          badge: 'Demographics Summary',
          result: {
            barangay: currentTenant.name,
            totalResidents: residents.length,
            totalHouseholds: households.length,
            registeredVoters: residents.filter((r) => r.isRegisteredVoter).length,
            seniorCitizens: residents.filter((r) => r.isSeniorCitizen).length,
            pwdCount: residents.filter((r) => r.isPWD).length,
            fourPsBeneficiaries: residents.filter((r) => r.is4PsBeneficiary).length,
            soloParents: residents.filter((r) => r.isSoloParent).length,
            firstTimeJobseekers: residents.filter((r) => r.isFirstTimeJobseeker).length,
            registeredBusinesses: businesses.length,
            pendingServiceRequests: serviceRequests.filter(
              (s) => s.status === 'pending_payment' || s.status === 'pending_approval'
            ).length,
            openBlotterIncidents: blotter.filter(
              (b) => b.status === 'intake' || b.status === 'in_investigation' || b.status === 'referred_to_lupon'
            ).length,
            activeLuponCases: luponCases.filter(
              (l) => l.stage === 'mediation' || l.stage === 'pangkat_conciliation'
            ).length,
          },
        };
      }

      case 'search_ordinances': {
        if (!canAccessModule('legislation')) {
          return {
            badge: 'Module Unavailable',
            result: {
              authorized: false,
              reason: 'Legislation & Finance modules are currently disabled.',
            },
          };
        }
        const q = String(args.query || '').trim().toLowerCase();
        const matches = legislation
          .filter(
            (m) =>
              !q ||
              (m.title || '').toLowerCase().includes(q) ||
              (m.referenceNumber || '').toLowerCase().includes(q) ||
              (m.committee || '').toLowerCase().includes(q) ||
              (m.summary || '').toLowerCase().includes(q)
          )
          .slice(0, 5)
          .map((m) => ({
            referenceNumber: m.referenceNumber,
            type: m.type,
            title: m.title,
            committee: m.committee,
            status: m.status,
            summary: m.summary,
          }));

        return {
          badge: `Legislation Search (${matches.length})`,
          result: { count: matches.length, measures: matches },
        };
      }

      case 'draft_barangay_document': {
        const docType = String(args.documentType || 'barangay_clearance');
        const recipient = String(args.recipientName || '[Resident Full Name]');
        const purpose = String(args.purpose || '[Official Purpose]');
        const details = String(args.details || '');
        return {
          badge: `Drafted ${docType.replace(/_/g, ' ')}`,
          result: {
            header: `Republic of the Philippines | ${currentTenant.province} | ${currentTenant.municipalityOrCity} | ${currentTenant.name}`,
            documentType: docType,
            recipientName: recipient,
            purpose,
            details,
            signatories: {
              punongBarangay: currentTenant.captainName,
              secretary: currentTenant.secretaryName || 'Barangay Secretary',
            },
            instruction:
              "Present a crisp, complete official draft formatted cleanly with newlines, replying strictly in the exact same language as the user's latest message.",
          },
        };
      }

      case 'log_blotter_or_schedule': {
        const kind = String(args.recordKind || 'calendar').toLowerCase() === 'blotter' ? 'blotter' : 'calendar';
        const titleOrSubject = String(args.titleOrSubject || 'Barangay Entry').trim();
        const partyOne = String(args.partyOne || currentUser.name).trim();
        const partyTwo = String(args.partyTwo || 'To Be Identified').trim();
        const dateTime = String(args.dateTime || new Date().toISOString().slice(0, 16).replace('T', ' ')).trim();
        const venueOrLocation = String(args.venueOrLocation || currentTenant.hallAddress || 'Barangay Hall').trim();
        const narrative = String(args.narrative || titleOrSubject).trim();

        if (isMobileCloudOnly || !canAddRecords) {
          return {
            badge: 'View-Only Device',
            result: {
              logged: false,
              awaitingConfirmation: false,
              reason:
                'Creating new blotters or calendar events is only available on desktop Barangay Hall workstations; mobile devices are view-only.',
            },
          };
        }

        if (kind === 'blotter') {
          if (activePersona !== 'official' || !canAccessModule('blotter')) {
            return {
              badge: 'Blotter Guidance (RBAC)',
              result: {
                logged: false,
                awaitingConfirmation: false,
                reason:
                  'Direct blotter creation requires an authorized Barangay Official. Constituents should visit the Barangay Desk Officer or call 911 / PNP for active emergencies.',
              },
            };
          }

          queuedActions.push({
            id: `act-${Date.now()}-${queuedActions.length}`,
            kind: 'blotter',
            titleOrSubject,
            partyOne,
            partyTwo,
            dateTime,
            venueOrLocation,
            narrative,
            status: 'pending',
          });

          return {
            badge: 'Awaiting Confirmation',
            result: {
              logged: false,
              awaitingConfirmation: true,
              recordKind: 'blotter',
              summary: { titleOrSubject, partyOne, partyTwo, dateTime, venueOrLocation },
              instruction:
                'Tell the official briefly in their language that the blotter draft card is ready below—nothing is saved until they click Confirm & Save.',
            },
          };
        }

        if (activePersona !== 'official' || !canAccessModule('calendar')) {
          return {
            badge: 'Schedule Restricted (RBAC)',
            result: {
              logged: false,
              awaitingConfirmation: false,
              reason: 'Calendar scheduling requires Official mode with Calendar access.',
            },
          };
        }

        queuedActions.push({
          id: `act-${Date.now()}-${queuedActions.length}`,
          kind: 'calendar',
          titleOrSubject,
          partyOne,
          dateTime,
          venueOrLocation,
          status: 'pending',
        });

        return {
          badge: 'Awaiting Confirmation',
          result: {
            logged: false,
            awaitingConfirmation: true,
            recordKind: 'calendar',
            summary: { titleOrSubject, partyOne, dateTime, venueOrLocation },
            instruction:
              'Tell the official briefly in their language that the calendar event confirmation card is ready below—nothing is saved until they click Confirm & Save.',
          },
        };
      }

      case 'navigate_bpms_module': {
        const mod = String(args.moduleId || '').trim().toLowerCase();
        if (activePersona !== 'official' || !canAccessModule(mod)) {
          return {
            badge: 'Navigation Restricted',
            result: {
              navigated: false,
              reason: `Module "${mod}" is not accessible in ${activePersona} mode or for role ${currentUser.role}.`,
            },
          };
        }
        setActiveModule(mod);
        return {
          badge: `Opened ${mod}`,
          result: { navigated: true, activeModule: mod },
        };
      }

      default:
        return {
          badge: call.name,
          result: { error: `Unknown tool: ${call.name}` },
        };
    }
  };

  const handleConfirmPendingAction = (messageId: string, actionId: string) => {
    const targetMsg = messages.find((m) => m.id === messageId);
    const action = targetMsg?.pendingActions?.find((a) => a.id === actionId);
    if (!action || action.status !== 'pending') return;

    let createdRef = '';
    if (action.kind === 'blotter') {
      if (!canAddRecords || !canAccessModule('blotter')) return;
      const created = addBlotter({
        entryNumber: `BLT-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
        dateTimeReported: action.dateTime,
        complainantName: action.partyOne,
        complainantContact: 'Walk-in / Logged via Barangay Assist',
        respondentName: action.partyTwo || 'To Be Identified',
        respondentAddress: currentTenant.name,
        incidentType: 'Neighborhood Dispute',
        incidentLocation: action.venueOrLocation,
        incidentDateTime: action.dateTime,
        narrative: action.narrative || action.titleOrSubject,
        recordedBy: currentUser.name,
        actionTaken: 'Intake logged via Barangay Assist (confirmed by official)',
      });
      createdRef = created.entryNumber;
    } else {
      if (!canAddRecords || !canAccessModule('calendar')) return;
      addCalendarEvent({
        title: action.titleOrSubject,
        category: 'Hearing',
        dateTime: action.dateTime,
        venue: action.venueOrLocation,
        responsiblePerson: action.partyOne,
        linkedModule: 'Calendar & Scheduling',
      });
      createdRef = action.dateTime;
    }

    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId || !m.pendingActions) return m;
        return {
          ...m,
          pendingActions: m.pendingActions.map((a) =>
            a.id === actionId ? { ...a, status: 'confirmed', createdRef } : a
          ),
        };
      })
    );
  };

  const handleCancelPendingAction = (messageId: string, actionId: string) => {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId || !m.pendingActions) return m;
        return {
          ...m,
          pendingActions: m.pendingActions.map((a) =>
            a.id === actionId ? { ...a, status: 'cancelled' } : a
          ),
        };
      })
    );
  };

  const parseApiResponse = async (
    res: Response
  ): Promise<{ ok: boolean; data: AssistantApiResponse; errorCode?: string }> => {
    const raw = await res.text();
    let data: AssistantApiResponse;
    try {
      data = JSON.parse(raw) as AssistantApiResponse;
    } catch {
      return {
        ok: false,
        data: {},
        errorCode: res.status === 504 ? 'TIMEOUT' : 'SERVICE_UNAVAILABLE',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        data,
        errorCode:
          data.errorCode ||
          (res.status === 429
            ? 'RATE_LIMITED'
            : res.status === 504
            ? 'TIMEOUT'
            : 'SERVICE_UNAVAILABLE'),
      };
    }
    return { ok: true, data };
  };

  const fetchWithTimeout = async (
    payload: Record<string, unknown>,
    parentController: AbortController
  ): Promise<Response> => {
    const timer = setTimeout(() => {
      if (!parentController.signal.aborted) {
        parentController.abort();
      }
    }, CLIENT_REQUEST_TIMEOUT_MS);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (sessionToken) {
        headers.Authorization = `Bearer ${sessionToken}`;
      }
      return await fetch('/api/ai-assistant', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: parentController.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  const cancelActiveRequest = () => {
    if (!isLoading) return;
    userCancelledRef.current = true;
    activeAbortRef.current?.abort();
    activeAbortRef.current = null;
    setIsLoading(false);
    setLoadingStage('thinking');
    if (lastSubmittedPromptRef.current && !input.trim()) {
      setInput(lastSubmittedPromptRef.current);
    }
    setTimeout(() => inputRef.current?.focus(), 40);
  };

  const sendMessage = async (
    rawPrompt: string,
    options?: { retryErrorId?: string }
  ) => {
    const text = rawPrompt.trim();
    if (!text || isLoading) return;

    const effectivePersona = persona;
    const promptLang = detectPromptLanguage(text);
    lastSubmittedPromptRef.current = text;
    userCancelledRef.current = false;

    // Build clean history: strip previous error messages so failed turns never pollute future prompts
    const baseHistory = options?.retryErrorId
      ? messages.filter((m) => m.id !== options.retryErrorId)
      : messages;

    const isDuplicateTrailingUser =
      Boolean(options?.retryErrorId) &&
      baseHistory.length > 0 &&
      baseHistory[baseHistory.length - 1].role === 'user' &&
      baseHistory[baseHistory.length - 1].content.trim() === text;

    const userMessage: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: text,
    };

    const nextMessages = isDuplicateTrailingUser ? baseHistory : [...baseHistory, userMessage];
    setMessages(nextMessages);
    if (!options?.retryErrorId) {
      setInput('');
    }

    // OFFLINE FAST-PATH: Answer local RBI, stats, blotter, Lupon, business, and clearance queries directly
    const browserOffline = !isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false);
    if (browserOffline) {
      const offlineRes = runOfflineAssistantQuery(text, buildOfflineDataset(effectivePersona));
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-a-${Date.now()}`,
          role: 'assistant',
          content: offlineRes.reply,
          toolBadges: offlineRes.badge ? [offlineRes.badge] : undefined,
          offlineLocal: true,
        },
      ]);
      return;
    }

    setIsLoading(true);
    setLoadingStage('thinking');

    const controller = new AbortController();
    activeAbortRef.current = controller;

    // Compute live Barangay summary metrics
    const activeLuponCasesCount = luponCases.filter(
      (l) => l.stage === 'mediation' || l.stage === 'pangkat_conciliation'
    ).length;
    const openBlotterCount = blotter.filter(
      (b) => b.status === 'intake' || b.status === 'in_investigation' || b.status === 'referred_to_lupon'
    ).length;
    const pendingClearancesCount = serviceRequests.filter(
      (s) => s.status === 'pending_payment' || s.status === 'pending_approval'
    ).length;
    const availablePpaBalance = ppas.reduce(
      (sum, p) => sum + Math.max(0, (p.approvedBudget || 0) - (p.obligatedAmount || 0)),
      0
    );

    const liveMetrics = {
      residentCount: residents.length,
      householdCount: households.length,
      openBlotterCount,
      activeLuponCases: activeLuponCasesCount,
      availablePpaBalance,
      pendingClearances: pendingClearancesCount,
      registeredBusinesses: businesses.length,
    };

    const requestContext = {
      tenantName: currentTenant.name,
      municipality: currentTenant.municipalityOrCity,
      province: currentTenant.province,
      captainName: currentTenant.captainName,
      secretaryName: currentTenant.secretaryName,
      treasurerName: currentTenant.treasurerName,
      hallAddress: currentTenant.hallAddress,
      userName: currentUser.name,
      userRole: currentUser.role,
      userDesignation: currentUser.designation,
      permittedModules,
      activeModule,
      metrics: liveMetrics,
    };

    // Exclude error bubbles from the history sent to the AI
    const apiMessages = nextMessages
      .filter((m) => !m.isError)
      .slice(-24)
      .map((m) => ({
        role: m.role,
        content: m.content,
      }));

    const collectedBadges: string[] = [];
    const queuedActions: PendingAssistantAction[] = [];

    try {
      let res = await fetchWithTimeout(
        {
          message: text,
          messages: apiMessages,
          persona: effectivePersona,
          activeTab: effectivePersona,
          metrics: liveMetrics,
          context: requestContext,
        },
        controller
      );

      let parsed = await parseApiResponse(res);
      if (!parsed.ok) {
        const err = new Error(parsed.data.error || 'Request failed') as Error & { errorCode?: string };
        err.errorCode = parsed.errorCode;
        throw err;
      }

      let data = parsed.data;
      let safetyLoop = 0;

      while (
        data.status === 'tool_calls' &&
        Array.isArray(data.toolCalls) &&
        data.toolCalls.length > 0 &&
        safetyLoop < 3
      ) {
        safetyLoop += 1;
        setLoadingStage('lookup');

        const toolOutputs = data.toolCalls.map((call) => {
          const executed = executeToolCall(call, effectivePersona, queuedActions);
          if (executed.badge) collectedBadges.push(executed.badge);
          return {
            id: call.id,
            name: call.name,
            result: executed.result,
          };
        });

        const isFinalPass = safetyLoop >= 3;

        res = await fetchWithTimeout(
          {
            message: text,
            messages: apiMessages,
            persona: effectivePersona,
            activeTab: effectivePersona,
            metrics: liveMetrics,
            context: requestContext,
            disableTools: isFinalPass,
            toolFollowup: {
              provider: data.provider || 'gemini',
              geminiModel: data.modelUsed,
              groqModel: data.modelUsed,
              geminiContents: data.geminiContents,
              groqMessages: data.groqMessages,
              toolOutputs,
            },
          },
          controller
        );

        parsed = await parseApiResponse(res);
        if (!parsed.ok) {
          const err = new Error(parsed.data.error || 'Follow-up failed') as Error & { errorCode?: string };
          err.errorCode = parsed.errorCode;
          throw err;
        }
        data = parsed.data;
      }

      let replyContent = (data.reply || data.text || '').trim();
      if (!replyContent && queuedActions.length > 0) {
        replyContent =
          promptLang === 'bisaya'
            ? 'Andam na ang detalye sa ubos. Palihug i-review ug pindota ang Confirm & Save kung sakto na.'
            : promptLang === 'tagalog'
            ? 'Handa na po ang detalye sa ibaba. Paki-review at pindutin ang Confirm & Save kung tama na.'
            : 'Please review the entry details below and click Confirm & Save when ready.';
      }
      if (!replyContent) {
        const err = new Error('Empty reply') as Error & { errorCode?: string };
        err.errorCode = 'SERVICE_UNAVAILABLE';
        throw err;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `msg-a-${Date.now()}`,
          role: 'assistant',
          content: replyContent,
          toolBadges: collectedBadges.length > 0 ? collectedBadges : undefined,
          sources: data.sources && data.sources.length > 0 ? data.sources : undefined,
          pendingActions: queuedActions.length > 0 ? queuedActions : undefined,
        },
      ]);
    } catch (err: any) {
      // If the user explicitly clicked Stop, don't append an error bubble
      if (userCancelledRef.current) {
        return;
      }

      const isTimeout = err?.name === 'AbortError' || err?.errorCode === 'TIMEOUT';
      const errorCode: string | undefined = isTimeout ? 'TIMEOUT' : err?.errorCode;

      // Graceful local fallback if cloud AI is unreachable/timed out and the prompt matches local barangay data
      if (errorCode !== 'RATE_LIMITED') {
        const localFallback = runOfflineAssistantQuery(text, buildOfflineDataset(effectivePersona));
        if (localFallback.matched) {
          setMessages((prev) => [
            ...prev,
            {
              id: `msg-a-${Date.now()}`,
              role: 'assistant',
              content: localFallback.reply,
              toolBadges: localFallback.badge ? [localFallback.badge] : undefined,
              offlineLocal: true,
            },
          ]);
          return;
        }
      }

      const friendlyMessage = formatFriendlyAssistantError({
        errorCode,
        isTimeout,
        isOffline: typeof navigator !== 'undefined' && navigator.onLine === false,
        lang: promptLang,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `msg-e-${Date.now()}`,
          role: 'assistant',
          content: friendlyMessage,
          isError: true,
          retryPrompt: text,
        },
      ]);
    } finally {
      if (activeAbortRef.current === controller) {
        activeAbortRef.current = null;
      }
      setIsLoading(false);
      setLoadingStage('thinking');
    }
  };

  const renderInlineFormatting = (text: string): React.ReactNode[] => {
    const tokenRegex = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\n]+\*)/g;
    const parts = text.split(tokenRegex);
    return parts.map((part, i) => {
      if (
        (part.startsWith('**') && part.endsWith('**') && part.length > 4) ||
        (part.startsWith('__') && part.endsWith('__') && part.length > 4)
      ) {
        return (
          <strong key={i} className="font-bold">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        return (
          <code
            key={i}
            className="px-1 py-0.5 rounded bg-slate-100/80 text-current font-mono text-[11px]"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
        return (
          <em key={i} className="italic">
            {part.slice(1, -1)}
          </em>
        );
      }
      return <React.Fragment key={i}>{part}</React.Fragment>;
    });
  };

  const renderMessageContent = (content: string) => {
    const lines = content.split('\n');
    return (
      <div className="space-y-1.5 leading-relaxed">
        {lines.map((rawLine, idx) => {
          const trimmed = rawLine.trim();
          if (trimmed === '') {
            return <div key={idx} className="h-1" />;
          }

          const headingMatch = rawLine.match(/^\s*#{1,4}\s+(.+)$/);
          if (headingMatch) {
            return (
              <div key={idx} className="font-bold">
                {renderInlineFormatting(headingMatch[1])}
              </div>
            );
          }

          const bulletMatch = rawLine.match(/^\s*[-*•]\s+(.+)$/);
          if (bulletMatch) {
            return (
              <div key={idx} className="flex items-start gap-1.5">
                <span className="shrink-0">•</span>
                <span className="min-w-0 flex-1">{renderInlineFormatting(bulletMatch[1])}</span>
              </div>
            );
          }

          return <div key={idx}>{renderInlineFormatting(rawLine)}</div>;
        })}
      </div>
    );
  };

  if (!isAssistantOpen) {
    return (
      <button
        type="button"
        onClick={() => {
          setIsAssistantOpen(true);
          setTimeout(() => inputRef.current?.focus(), 100);
        }}
        aria-label="Open Barangay Assist"
        style={{ fontFamily: "'Outfit', sans-serif" }}
        className="no-print fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+76px)] md:bottom-6 md:right-6 z-40 inline-flex items-center gap-2 pl-2.5 pr-4 py-2 rounded-full bg-white/95 backdrop-blur-md border border-[#C7DCF8] text-[#233B63] shadow-lg hover:shadow-xl hover:border-blue-400 hover:bg-[#F4F7FB] transition-all cursor-pointer"
      >
        <span className="w-7 h-7 rounded-full bg-[#E5EFFB] border border-[#C7DCF8] flex items-center justify-center text-[#233B63] shrink-0">
          <Sparkles className="w-3.5 h-3.5 text-blue-700" />
        </span>
        <span className="text-xs font-semibold tracking-tight whitespace-nowrap">Barangay Assist</span>
      </button>
    );
  }

  return (
    <>
      <div
        className="no-print md:hidden fixed inset-0 z-[84] bg-slate-900/45 backdrop-blur-xs"
        onClick={() => setIsAssistantOpen(false)}
      />
      <div
        style={{ fontFamily: "'Outfit', sans-serif" }}
        className="no-print fixed inset-x-3 top-3 bottom-3 md:inset-auto md:bottom-6 md:right-6 z-[85] md:w-[410px] md:max-h-[76vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-[#C7DCF8] overflow-hidden animate-in fade-in slide-in-from-bottom-3 duration-150"
      >
        {/* Header */}
        <div className="px-4 py-3 bg-gradient-to-r from-[#E5EFFB] via-[#F4F7FB] to-[#DDF3EC]/60 border-b border-slate-200/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-white border border-[#C7DCF8] flex items-center justify-center text-blue-700 shrink-0 shadow-2xs">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#233B63] leading-tight truncate">
                Barangay Assist
              </h3>
              <p className="text-[11px] text-[#697586] truncate">
                {currentTenant.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (isLoading) cancelActiveRequest();
                  setMessages([]);
                }}
                className="p-1.5 text-slate-500 hover:text-[#233B63] hover:bg-white/80 rounded-lg transition-colors cursor-pointer"
                title="Clear conversation"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsAssistantOpen(false)}
              aria-label="Close Barangay Assist"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 md:p-1.5 bg-white md:bg-transparent border border-slate-200 md:border-transparent text-slate-700 md:text-slate-500 hover:text-[#233B63] hover:bg-white/80 rounded-xl md:rounded-lg text-xs font-bold transition-colors cursor-pointer"
              title="Minimize Barangay Assist"
            >
              <X className="w-4 h-4" />
              <span className="md:hidden">Close</span>
            </button>
          </div>
        </div>

        {/* Hairline Offline Mode Notice */}
        {!isOnline && (
          <div className="px-4 py-2 bg-amber-50/90 border-b border-amber-200/80 flex items-center gap-2 text-[11px] text-amber-900 shrink-0">
            <WifiOff className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <span className="truncate">
              Offline mode <span aria-hidden="true">·</span> Answering local records only
            </span>
          </div>
        )}

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#F4F7FB]/50 min-h-[220px]">
          {messages.length === 0 ? (
            <div className="bg-white border border-[#C7DCF8]/80 rounded-2xl p-3.5 text-xs text-slate-600 shadow-2xs space-y-1.5">
              <div className="font-bold text-[#233B63]">
                {`${currentUser.designation.split('(')[0].trim()} Workspace Ready`}
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Chat with me naturally in English, Tagalog, Bisaya, or any language—for RBI, blotters, Lupon cases, businesses, clearances, or quick barangay guidance.
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col gap-2 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs shadow-2xs ${
                    msg.role === 'user'
                      ? 'bg-[#233B63] text-white rounded-br-sm'
                      : msg.isError
                      ? 'bg-rose-50/90 border border-rose-200 text-rose-950 rounded-bl-sm'
                      : 'bg-white border border-slate-200/90 text-[#253247] rounded-bl-sm'
                  }`}
                >
                  {msg.isError && (
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-700 mb-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Response Interrupted</span>
                    </div>
                  )}

                  {renderMessageContent(msg.content)}

                  {msg.isError && msg.retryPrompt && (
                    <div className="mt-2.5 pt-2 border-t border-rose-200/70 flex items-center justify-end">
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() => void sendMessage(msg.retryPrompt!, { retryErrorId: msg.id })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-rose-300 text-rose-800 hover:bg-rose-100 disabled:opacity-50 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Retry</span>
                      </button>
                    </div>
                  )}

                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-slate-100 space-y-1">
                      {msg.sources
                        .filter((src) => typeof src.uri === 'string' && /^https?:\/\//i.test(src.uri.trim()))
                        .map((src, i) => (
                          <a
                            key={i}
                            href={src.uri.trim()}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1 text-[11px] text-blue-700 hover:underline truncate"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            <span className="truncate">{src.title}</span>
                          </a>
                        ))}
                    </div>
                  )}
                </div>

                {/* Inline Confirmation Cards for Blotter / Calendar Writes */}
                {msg.pendingActions &&
                  msg.pendingActions.map((act) => (
                    <div
                      key={act.id}
                      className="w-full max-w-[92%] bg-white border border-slate-200 rounded-xl p-3 text-xs text-slate-700 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                        <div className="flex items-center gap-1.5 font-bold text-[#233B63] min-w-0">
                          {act.kind === 'blotter' ? (
                            <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          ) : (
                            <Calendar className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                          )}
                          <span className="truncate">
                            {act.kind === 'blotter' ? 'Confirm Blotter Entry' : 'Confirm Calendar Event'}
                          </span>
                        </div>
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            act.status === 'confirmed'
                              ? 'text-emerald-700'
                              : act.status === 'cancelled'
                              ? 'text-slate-400'
                              : 'text-amber-700'
                          }`}
                        >
                          {act.status === 'confirmed'
                            ? 'Saved'
                            : act.status === 'cancelled'
                            ? 'Cancelled'
                            : 'Needs Review'}
                        </span>
                      </div>

                      <div className="space-y-1 text-[11px]">
                        <div>
                          <span className="text-slate-500">Subject: </span>
                          <span className="font-semibold text-slate-900">{act.titleOrSubject}</span>
                        </div>
                        <div>
                          <span className="text-slate-500">
                            {act.kind === 'blotter' ? 'Complainant: ' : 'Official: '}
                          </span>
                          <span className="font-medium text-slate-800">{act.partyOne}</span>
                          {act.kind === 'blotter' && act.partyTwo && (
                            <>
                              <span className="text-slate-400"> · </span>
                              <span className="text-slate-500">Respondent: </span>
                              <span className="font-medium text-slate-800">{act.partyTwo}</span>
                            </>
                          )}
                        </div>
                        <div className="font-mono tabular-nums text-slate-600">
                          {act.dateTime}
                          <span className="font-sans text-slate-400"> · </span>
                          <span className="font-sans text-slate-700">{act.venueOrLocation}</span>
                        </div>
                        {act.kind === 'blotter' && act.narrative && act.narrative !== act.titleOrSubject && (
                          <div className="text-slate-600 pt-0.5 line-clamp-2">{act.narrative}</div>
                        )}
                      </div>

                      {act.status === 'pending' ? (
                        <div className="flex items-center justify-end gap-2 pt-1.5 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => handleCancelPendingAction(msg.id, act.id)}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleConfirmPendingAction(msg.id, act.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#233B63] hover:bg-[#1a2d4c] text-white text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Confirm &amp; Save</span>
                          </button>
                        </div>
                      ) : act.status === 'confirmed' ? (
                        <div className="pt-1.5 border-t border-slate-100 flex items-center gap-1.5 text-[11px] text-emerald-700 font-medium">
                          <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Recorded successfully
                            {act.createdRef ? (
                              <>
                                {' '}
                                (<span className="font-mono tabular-nums">{act.createdRef}</span>)
                              </>
                            ) : null}
                            .
                          </span>
                        </div>
                      ) : (
                        <div className="pt-1.5 border-t border-slate-100 text-[11px] text-slate-500">
                          Entry cancelled — no record was saved.
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            ))
          )}

          {isLoading && (
            <div className="flex items-start">
              <div className="bg-white border border-slate-200/90 rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-xs text-slate-500 flex items-center gap-2 shadow-2xs">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-700" />
                <span>{loadingStage === 'lookup' ? 'Checking barangay records...' : 'Thinking...'}</span>
              </div>
            </div>
          )}
          <div ref={scrollEndRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (isLoading) {
              cancelActiveRequest();
            } else {
              void sendMessage(input);
            }
          }}
          className="p-2.5 bg-white border-t border-slate-200/80 flex items-center gap-2 shrink-0"
        >
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isOnline
                ? 'Ask Barangay Assist or run a lookup...'
                : 'Search local RBI, blotter, Lupon, or stats...'
            }
            className="flex-1 px-3 py-2 text-xs bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500 text-[#253247]"
            disabled={isLoading}
          />
          {isLoading ? (
            <button
              type="button"
              onClick={cancelActiveRequest}
              aria-label="Stop response"
              title="Stop generating"
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-600 text-white hover:bg-rose-700 text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label="Send message"
              className="p-2 rounded-xl bg-[#233B63] text-white hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          )}
        </form>
      </div>
    </>
  );
};
