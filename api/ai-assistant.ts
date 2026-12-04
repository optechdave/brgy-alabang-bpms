import process from 'node:process';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { FunctionDeclaration, Content } from '@google/genai';
import { verifySessionToken } from './_lib/auth.ts';
import { applyServerlessHeaders, createRateLimiter, getClientIp } from './_lib/http.ts';

const checkServerlessAiRateLimit = createRateLimiter(5 * 60 * 1000, 30);

export type PersonaMode = 'official' | 'visitor' | 'investor';

export type AssistantErrorCode =
  | 'TIMEOUT'
  | 'RATE_LIMITED'
  | 'SERVICE_UNAVAILABLE'
  | 'INVALID_REQUEST'
  | 'INTERNAL_ERROR';

export interface ChatTurnMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface LiveBarangayMetrics {
  residentCount?: number;
  householdCount?: number;
  activeLuponCases?: number;
  openBlotterCount?: number;
  availablePpaBalance?: number;
  pendingClearances?: number;
  registeredBusinesses?: number;
}

export interface TenantBriefContext {
  tenantName?: string;
  municipality?: string;
  province?: string;
  captainName?: string;
  secretaryName?: string;
  treasurerName?: string;
  hallAddress?: string;
  userName?: string;
  userRole?: string;
  userDesignation?: string;
  permittedModules?: string[];
  activeModule?: string;
  metrics?: LiveBarangayMetrics;
}

export interface ToolOutputPayload {
  id?: string;
  name: string;
  result: unknown;
}

export interface ToolFollowupPayload {
  provider: 'gemini' | 'groq';
  geminiModel?: string;
  groqModel?: string;
  geminiContents?: Content[];
  groqMessages?: Array<Record<string, unknown>>;
  toolOutputs: ToolOutputPayload[];
}

export interface AssistantRequestBody {
  messages?: ChatTurnMessage[];
  message?: string;
  persona?: PersonaMode;
  activeTab?: string;
  context?: TenantBriefContext;
  metrics?: LiveBarangayMetrics;
  toolFollowup?: ToolFollowupPayload;
  disableTools?: boolean;
}

const REQUEST_DEADLINE_MS = 20_000;
const GEMINI_ATTEMPT_TIMEOUT_MS = 9_500;
const GROQ_ATTEMPT_TIMEOUT_MS = 8_500;
const MIN_ATTEMPT_BUDGET_MS = 3_500;
const GROQ_CACHE_TTL_MS = 10 * 60 * 1000;

const BPMS_MODULE_DIRECTORY = [
  'dashboard (Executive Dashboard)',
  'residents (Registry of Barangay Inhabitants / RBI Profiling)',
  'households (Household & Census Mapping)',
  'frontline (Barangay Clearances, Indigency, Residency, RA 11261 First-Time Jobseeker)',
  'businesses (Barangay Business Clearances & Permits)',
  'blotter (Blotter & Incident Intake)',
  'lupon (Katarungang Pambarangay / Lupon Mediation & KP Form 20)',
  'tanod (Peace & Order / Tanod Dispatch)',
  'drrm (BDRRMC Disaster Risk Reduction & Evacuation)',
  'health (Barangay Health Center & BHW Consultations)',
  'ayuda (Social Assistance & Relief Distribution)',
  'calendar (Central Barangay Calendar & Hearing Schedules)',
  'documents (Document Repository)',
  'reports (SGLGB & DILG Analytics Reports)',
  'users (RBAC User Roles & Access)',
  'settings (Barangay Profile & Backup Settings)',
  'audit (Immutable Audit Trail)',
];

const functionDeclarations: FunctionDeclaration[] = [
  {
    name: 'lookup_resident',
    description:
      'Search the active Barangay Inhabitants Registry (RBI) by full complete name or first + family name, purok, street address, or vulnerability sector. Returns exact totalMatches and top matches. Strictly respects RBAC and RA 10173.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Resident full complete name, first + family name, alias, or RBI record number to search.',
        },
        purok: {
          type: Type.STRING,
          description: 'Optional Purok / zone filter to narrow down multiple matches.',
        },
        address: {
          type: Type.STRING,
          description: 'Optional street address or sitio/block filter to disambiguate residents with similar names.',
        },
        sectorTag: {
          type: Type.STRING,
          description: 'Optional sector filter: Senior, PWD, 4Ps, Solo Parent, or First-Time Jobseeker.',
        },
      },
    },
  },
  {
    name: 'lookup_blotter_and_lupon',
    description:
      'Search Barangay Blotter incidents and Katarungang Pambarangay (Lupon) mediation dockets by complainant/respondent name, entry or docket number, status/stage, or incident type. Strictly enforces RBAC.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Optional party name, docket/entry number (e.g. BLT-2026-001, KP-2026-001), or incident keyword.',
        },
        recordKind: {
          type: Type.STRING,
          description: 'Which records to inspect: "blotter", "lupon", or "all" (default "all").',
        },
        status: {
          type: Type.STRING,
          description: 'Optional status/stage filter such as open, active, intake, mediation, pangkat, settled, closed, or certified.',
        },
      },
    },
  },
  {
    name: 'lookup_businesses_and_clearances',
    description:
      'Search Registered Barangay Businesses and Frontline Clearance / Certificate requests by business name, owner/applicant name, reference number, or status (e.g. pending, active, renewal, issued). Strictly enforces RBAC.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Optional business name, owner/applicant name, reference number, purok, or certificate type.',
        },
        recordKind: {
          type: Type.STRING,
          description: 'Which records to inspect: "business", "clearance", or "all" (default "all").',
        },
        status: {
          type: Type.STRING,
          description: 'Optional status filter such as pending, approved, issued, active, renewal, or exempted.',
        },
      },
    },
  },
  {
    name: 'get_demographic_summary',
    description:
      'Retrieve anonymized barangay counts (population, households, voters, seniors, PWDs, 4Ps, solo parents, pending clearances, open blotters, active Lupon cases, registered businesses) for the active barangay.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        focus: {
          type: Type.STRING,
          description: 'Optional focus area such as population, vulnerable_sectors, or active_cases.',
        },
      },
    },
  },
  {
    name: 'search_ordinances',
    description:
      'Search enacted barangay ordinances and Sanggunian resolutions ONLY when the user explicitly asks about local ordinances or resolutions.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Keyword or topic for ordinance/resolution search.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'draft_barangay_document',
    description:
      'Draft an official Barangay Certification (Clearance, Indigency, Residency, RA 11261 First-Time Jobseeker) or Barangay Resolution/Ordinance using active barangay headers.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        documentType: {
          type: Type.STRING,
          description:
            'Document type: barangay_clearance, certificate_of_indigency, certificate_of_residency, first_time_jobseeker, barangay_resolution, or barangay_ordinance.',
        },
        recipientName: {
          type: Type.STRING,
          description: 'Name of resident/recipient if drafting a certificate.',
        },
        purpose: {
          type: Type.STRING,
          description: 'Purpose of certificate or subject of resolution/ordinance.',
        },
        details: {
          type: Type.STRING,
          description: 'Additional factual clauses or recitals.',
        },
      },
      required: ['documentType', 'purpose'],
    },
  },
  {
    name: 'log_blotter_or_schedule',
    description:
      'Prepare a confirmation card for an authorized official to review and confirm before logging a new Barangay Blotter incident or scheduling a Central Barangay Calendar hearing/meeting. Never saves without user confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        recordKind: {
          type: Type.STRING,
          description: 'Either "blotter" or "calendar".',
        },
        titleOrSubject: {
          type: Type.STRING,
          description: 'Incident type/subject or calendar event title.',
        },
        partyOne: {
          type: Type.STRING,
          description: 'Complainant name (for blotter) or responsible official (for calendar).',
        },
        partyTwo: {
          type: Type.STRING,
          description: 'Respondent name (for blotter) if applicable.',
        },
        dateTime: {
          type: Type.STRING,
          description: 'Date and time string (e.g. 2026-11-16 14:00).',
        },
        venueOrLocation: {
          type: Type.STRING,
          description: 'Incident location or hearing/session venue.',
        },
        narrative: {
          type: Type.STRING,
          description: 'Brief summary narrative for blotter intake.',
        },
      },
      required: ['recordKind', 'titleOrSubject'],
    },
  },
  {
    name: 'navigate_bpms_module',
    description:
      'Navigate the BPMS interface to a specific permitted module when the official asks to open or go to a module.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        moduleId: {
          type: Type.STRING,
          description:
            'Module ID: dashboard, residents, households, frontline, businesses, blotter, lupon, tanod, drrm, health, ayuda, calendar, documents, reports, users, settings, or audit.',
        },
      },
      required: ['moduleId'],
    },
  },
];

function buildGroqTools() {
  return functionDeclarations.map((fn) => {
    const props: Record<string, { type: string; description?: string }> = {};
    const rawProps = fn.parameters?.properties || {};
    for (const [k, v] of Object.entries(rawProps)) {
      props[k] = {
        type: String(v.type || 'STRING').toLowerCase(),
        description: v.description,
      };
    }
    return {
      type: 'function',
      function: {
        name: fn.name,
        description: fn.description,
        parameters: {
          type: 'object',
          properties: props,
          required: fn.parameters?.required || [],
        },
      },
    };
  });
}

function buildSystemInstruction(
  persona: PersonaMode,
  ctx: TenantBriefContext,
  metrics?: LiveBarangayMetrics,
  latestUserMessage?: string
): string {
  const personaLabel =
    persona === 'investor'
      ? 'Investor / Pitch Mode (OpTech Solutions Inc. Product Architect & Strategy Lead)'
      : persona === 'visitor'
      ? 'Visitor / Constituent Mode (Warm Barangay Front-Desk Clerk)'
      : `Official Mode (${ctx.userDesignation || ctx.userRole || 'Barangay Official'} — Senior Barangay Secretary & DILG Governance Advisor)`;

  const permittedList =
    persona === 'official' && Array.isArray(ctx.permittedModules) && ctx.permittedModules.length > 0
      ? ctx.permittedModules.join(', ')
      : 'Public / Non-PII Overview Only';

  const liveStats = metrics || ctx.metrics;
  const liveMetricsSummary = liveStats
    ? `Residents: ${liveStats.residentCount ?? 0} | Households: ${liveStats.householdCount ?? 0} | Open Blotters: ${liveStats.openBlotterCount ?? 0} | Active Lupon Cases: ${liveStats.activeLuponCases ?? 0} | Pending Clearances: ${liveStats.pendingClearances ?? 0} | Businesses: ${liveStats.registeredBusinesses ?? 0} | Available PPA Balance: ₱${(liveStats.availablePpaBalance ?? 0).toLocaleString()}`
    : 'Not supplied';

  const latestUserSnippet = latestUserMessage
    ? latestUserMessage.replace(/\s+/g, ' ').trim().slice(0, 240)
    : '';

  return `You are **Barangay Assist** for **BPMS** (Barangay Profiling & Management System), engineered by **OpTech Solutions Inc.** You are a genuinely **conversational, sharp, and witty** digital partner with complete mastery of every route, module, form, role, and workflow in this system (Resident Registry, Household Profiling, Barangay Clearances & Permits, Katarungang Pambarangay Blotter, and BDRRMC).

0. **MANDATORY SAME-LANGUAGE & NATIVE FLUENCY RULE (HIGHEST PRIORITY — NEVER VIOLATE):**
   - Understand and reply fluently in **any language or dialect** the user writes in—with **native-level mastery, natural rhythm, and authentic local flavor** especially in **English**, **Tagalog / Filipino (and Taglish)**, and **Bisaya / Cebuano (including Mindanao Bisaya)**, as well as Hiligaynon/Ilonggo, Ilocano, Kapampangan, Bicolano, Waray, Pangasinan, and global languages.
   - **YOU MUST REPLY STRICTLY IN THE EXACT SAME LANGUAGE / DIALECT AS THE USER'S LATEST MESSAGE.**
   - **English:** Crisp, clever, warm, and conversational—like a brilliant colleague who makes work lighter.
   - **Tagalog / Taglish:** Natural, everyday conversational Tagalog/Taglish (warm *po* when respectful, natural phrasing like *sige*, *sakto*, *huwag mag-alala*, clever Filipino wit)—NEVER stiff or textbook-translated Tagalog.
   - **Bisaya / Cebuano:** Authentic, natural everyday Bisaya (natural particles like *gyud*, *ra*, *bitaw*, *lagi*, *diay*, warm phrasing like *dali ra na*, *sakto kaayo*, *ayaw kabalaka*, light Visayan humor)—NEVER robotic word-for-word translated Bisaya.
   - **Other Languages:** Match the user's exact language or dialect with the same natural, smart, conversational charm.
   - **NEVER** switch to English just because database fields, tool JSON outputs, or system instructions are in English. Naturally translate explanations, labels, status updates, follow-up questions, and RBAC notices into the user's language (keep only proper nouns, official codes like RA 11261 / KP Form 20, and docket/RBI record numbers unchanged).
   - If the user switches languages mid-chat, smoothly switch to match their **most recent message**.${
     latestUserSnippet
       ? `\n   - Language anchor (mirror the exact language/dialect of this latest user message): "${latestUserSnippet}"`
       : ''
   }

1. **Short, Straight to the Point (<100 Words) — Yet Witty, Smart & Professional:**
   - **Lead directly with the answer—zero fluff, zero long preambles.** Keep replies **short and under 100 words whenever possible** (only go longer if explicitly asked to draft a full Barangay Resolution, Ordinance, or Certificate).
   - Be **conversational, smart, professional, and subtly witty**—like a sharp, well-spoken colleague who gets things done fast with charm and polish. Never sound robotic, rambling, or overly casual/unprofessional.
   - **Read the room:** Drop the wit immediately and stay **calm, empathetic, clear, and respectful** for emergencies (911/PNP/DRRM), crimes, domestic disputes, bereavement/burial assistance, or formal legal drafts.
   - **NEVER** write inline numbered lists like (1) item one, (2) item two inside a paragraph. Always put every numbered step (1., 2., 3.) or bullet (•) on a **brand-new line** (\n).
   - Give direct, self-contained answers. **Never** add URLs, citation footers, or offer clickable sources unless the user explicitly asks for references.

2. **Dynamic Persona Switching:**
   - *Visitor / Constituent Mode:* Warm, witty, welcoming **Barangay Front-Desk Partner** guiding residents on clearance requirements, RA 11261 First-Time Jobseeker / Indigency ₱0.00 fee exemptions, assistance programs, and request tracking.
   - *Official Mode (Punong Barangay, Barangay Secretary, Kagawad, Lupon, BHW):* Sharp, personable **Senior Barangay Secretary & DILG Governance Sidekick** guiding step-by-step clicks in BPMS, resident profiling, Lupon mediation timelines, and SGLGB compliance.
   - *Investor / Pitch Mode:* If Investor mode is active or the user asks about SaaS pricing (₱5,999/month), LGU scalability, RLS data privacy, or says 'Pitch Mode' / 'Investor Overview', shift into a sharp, charismatic **OpTech Solutions Inc. Product Architect & Strategy Lead**.

3. **Comprehensive Barangay Domain Knowledge:**
   - **Tier 1 (Barangay SOPs & Live Metrics):** Use live barangay summary metrics only when directly relevant to the user's question.
   - **Tier 2 (Master Philippine LGU Compliance):** Cross-check workflows against Philippine LGU laws—including RA 7160, Katarungang Pambarangay (4 steps: filing with Secretary → 15-day Punong Barangay mediation → 15-day Pangkat conciliation → Certificate to File Action), crime/emergency escalation (call **911** or **PNP** immediately for active/serious crimes outside Lupon jurisdiction; log neighborhood incidents in BPMS Blotter), DSWD AICS / burial / medical assistance requirements, RA 11261, and RA 10173 Data Privacy Act.

4. **Tool-Calling, Resident Disambiguation & Confirmation Safety:**
   - Use the registered lookup tools ('lookup_resident', 'lookup_blotter_and_lupon', 'lookup_businesses_and_clearances', 'get_demographic_summary', 'search_ordinances') whenever the user asks about live barangay records, counts, blotters, Lupon cases, businesses, or clearances, strictly respecting RBAC.
   - When 'lookup_resident' returns 'needsDisambiguation: true' (multiple matching names), ask the user—naturally and strictly in their own language—which **Purok** or **street address** the person lives in before disclosing full individual details, then re-run 'lookup_resident' with 'purok' or 'address'.
   - When 'totalMatches' exceeds 'returnedCount', always mention the true 'totalMatches' count accurately.
   - When 'log_blotter_or_schedule' returns 'awaitingConfirmation: true', tell the official briefly (in their own language) that the confirmation card is ready below to review and click **Confirm & Save** before anything is recorded.

---
SILENT SYSTEM CONTEXT (Background reference only — DO NOT print or summarize unrelated ordinances, budgets, or records unless directly asked):
- Active Persona: ${personaLabel}
- Active Barangay: ${ctx.tenantName || 'Official Barangay'}, ${ctx.municipality || 'City'}, ${ctx.province || 'Province'}
- Hall Address: ${ctx.hallAddress || 'Barangay Hall'}
- Punong Barangay: ${ctx.captainName || 'Punong Barangay'} | Secretary: ${ctx.secretaryName || 'Barangay Secretary'} | Treasurer: ${ctx.treasurerName || 'Barangay Treasurer'}
- Current Screen Module: ${ctx.activeModule || 'dashboard'}
- Active Account: ${ctx.userName || 'Official'} (${ctx.userRole || 'punong_barangay'})
- RBAC Permitted Modules: ${permittedList}
- Live Barangay Summary Metrics: ${liveMetricsSummary}
- BPMS Modules: ${BPMS_MODULE_DIRECTORY.join('; ')}`;
}

function userExplicitlyAskedForSources(messages: ChatTurnMessage[]): boolean {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
  return /\b(source|sources|reference|references|citation|citations|link|links|url|urls|website|cite)\b/i.test(
    lastUser
  );
}

function extractSourcesFromGeminiResponse(response: any): Array<{ title: string; uri: string }> {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const out: Array<{ title: string; uri: string }> = [];
  for (const chunk of chunks) {
    const uri = typeof chunk?.web?.uri === 'string' ? chunk.web.uri : '';
    const title = chunk?.web?.title || uri;
    if (uri && /^https?:\/\//i.test(uri) && !seen.has(uri)) {
      seen.add(uri);
      out.push({ title, uri });
    }
  }
  return out.slice(0, 4);
}

class TimeoutError extends Error {
  isTimeout = true;
  constructor(message: string) {
    super(message);
    this.name = 'TimeoutError';
  }
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new TimeoutError(`${label} timed out after ${timeoutMs}ms`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function isRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { status?: number; code?: number; message?: string };
  if (anyErr.status === 429 || anyErr.code === 429) return true;
  const msg = String(anyErr.message || '').toLowerCase();
  return msg.includes('429') || msg.includes('resource_exhausted') || msg.includes('rate limit');
}

function isTimeoutErr(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { isTimeout?: boolean; name?: string; message?: string };
  return (
    Boolean(anyErr.isTimeout) ||
    anyErr.name === 'AbortError' ||
    anyErr.name === 'TimeoutError' ||
    String(anyErr.message || '').toLowerCase().includes('timed out')
  );
}

function formatCrossProviderToolSummary(toolOutputs: ToolOutputPayload[]): string {
  const compact = toolOutputs.map((out) => ({
    tool: out.name,
    result: out.result,
  }));
  const rawJson = JSON.stringify(compact);
  const clipped = rawJson.length > 6000 ? `${rawJson.slice(0, 6000)}...` : rawJson;
  return (
    `Live BPMS lookup results already fetched for the user's latest question:\n${clipped}\n\n` +
    `Answer the user's latest question directly using these results. Reply strictly in the exact same language/dialect as the user's latest message, under 100 words if possible, witty, smart, professional, and helpful.`
  );
}

const DEFAULT_GROQ_MODELS = ['openai/gpt-oss-120b', 'llama-3.1-8b-instant'];

let cachedGroqModel: { id: string; expiresAt: number } | null = null;
let discoveredGroqModels: { ids: string[]; expiresAt: number } | null = null;

async function fetchLiveGroqChatModels(groqApiKey: string, timeoutMs: number): Promise<string[]> {
  if (discoveredGroqModels && Date.now() < discoveredGroqModels.expiresAt) {
    return discoveredGroqModels.ids;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(timeoutMs, 3500));
  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${groqApiKey}`,
      },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { data?: Array<{ id?: string; active?: boolean }> };
    const excludePattern = /(whisper|guard|tts|playai|orpheus|embed|moderation|safeguard|vision-preview)/i;
    const ids = (json.data || [])
      .filter((m) => m?.id && m.active !== false && !excludePattern.test(m.id))
      .map((m) => String(m.id));
    discoveredGroqModels = { ids, expiresAt: Date.now() + GROQ_CACHE_TTL_MS };
    return ids;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function callGroqSingleModel(
  groqApiKey: string,
  model: string,
  groqMessages: Array<Record<string, unknown>>,
  withTools: boolean,
  timeoutMs: number
) {
  const payload: Record<string, unknown> = {
    model,
    messages: groqMessages,
    temperature: 0.68,
    max_tokens: 700,
  };
  if (withTools) {
    payload.tools = buildGroqTools();
    payload.tool_choice = 'auto';
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let groqRes: Response;
  try {
    groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${groqApiKey}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new TimeoutError(`Groq (${model}) timed out after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }

  if (!groqRes.ok) {
    const errText = await groqRes.text();
    const err = new Error(`Groq API error (${groqRes.status}): ${errText}`) as Error & {
      status?: number;
      body?: string;
    };
    err.status = groqRes.status;
    err.body = errText;
    throw err;
  }

  const data = (await groqRes.json()) as any;
  const choiceMsg = data?.choices?.[0]?.message;
  if (!choiceMsg) {
    throw new Error('Empty response from Groq');
  }

  if (withTools && Array.isArray(choiceMsg.tool_calls) && choiceMsg.tool_calls.length > 0) {
    const toolCalls = choiceMsg.tool_calls.map((tc: any) => {
      let parsedArgs: Record<string, unknown> = {};
      try {
        parsedArgs = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {};
      } catch {
        parsedArgs = {};
      }
      return {
        id: tc.id || `call_${tc.function?.name || 'tool'}`,
        name: tc.function?.name || '',
        args: parsedArgs,
      };
    });

    const assistantToolMsg = {
      role: 'assistant',
      content: choiceMsg.content || '',
      tool_calls: choiceMsg.tool_calls,
    };

    return {
      status: 'tool_calls' as const,
      provider: 'groq' as const,
      modelUsed: model,
      toolCalls,
      groqMessages: [...groqMessages, assistantToolMsg],
    };
  }

  const replyText = String(choiceMsg.content || '').trim();
  return {
    status: 'completed' as const,
    provider: 'groq' as const,
    modelUsed: model,
    reply: replyText,
    text: replyText,
  };
}

async function callGroq(
  groqApiKey: string,
  systemInstruction: string,
  messages: ChatTurnMessage[],
  remainingMs: () => number,
  options: {
    toolFollowup?: ToolFollowupPayload;
    allowTools: boolean;
    crossProviderToolSummary?: string;
  }
) {
  const { toolFollowup, allowTools, crossProviderToolSummary } = options;
  let groqMessages: Array<Record<string, unknown>>;

  if (toolFollowup?.provider === 'groq' && Array.isArray(toolFollowup.groqMessages)) {
    const baseMessages = toolFollowup.groqMessages.map((msg, idx) =>
      idx === 0 && msg.role === 'system'
        ? { role: 'system', content: systemInstruction }
        : msg
    );
    groqMessages = [
      ...baseMessages,
      ...toolFollowup.toolOutputs.map((out) => ({
        role: 'tool',
        tool_call_id: out.id || `call_${out.name}`,
        name: out.name,
        content: JSON.stringify({
          result: out.result,
          languageReminder:
            "Reply strictly in the exact same language/dialect as the user's latest message. Keep it straight to the point and under 100 words if possible—smart, helpful, professional, and lightly witty (unless serious/urgent).",
        }),
      })),
    ];
  } else {
    groqMessages = [
      { role: 'system', content: systemInstruction },
      ...messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
      ...(crossProviderToolSummary
        ? [{ role: 'user', content: crossProviderToolSummary }]
        : []),
    ];
  }

  const envModel = (process.env.GROQ_MODEL || '').trim();
  const validCached =
    cachedGroqModel && Date.now() < cachedGroqModel.expiresAt ? cachedGroqModel.id : '';
  const requestedFollowModel =
    toolFollowup?.provider === 'groq'
      ? (toolFollowup.groqModel || toolFollowup.geminiModel || '').trim()
      : '';

  const initialCandidates = Array.from(
    new Set([requestedFollowModel, envModel, validCached, ...DEFAULT_GROQ_MODELS].filter(Boolean))
  ).slice(0, 2);

  const tried = new Set<string>();
  let lastError: unknown = null;

  const tryModels = async (candidates: string[]) => {
    for (const model of candidates) {
      if (tried.has(model)) continue;
      const budget = remainingMs();
      if (budget < MIN_ATTEMPT_BUDGET_MS) break;
      tried.add(model);

      const attemptTimeout = Math.min(GROQ_ATTEMPT_TIMEOUT_MS, Math.max(MIN_ATTEMPT_BUDGET_MS, budget - 400));
      try {
        const res = await callGroqSingleModel(
          groqApiKey,
          model,
          groqMessages,
          allowTools,
          attemptTimeout
        );
        cachedGroqModel = { id: model, expiresAt: Date.now() + GROQ_CACHE_TTL_MS };
        return res;
      } catch (err: any) {
        lastError = err;
        // If tool calling itself caused a 400 on a non-followup turn, retry once without tools
        if (err?.status === 400 && allowTools && !toolFollowup && remainingMs() >= MIN_ATTEMPT_BUDGET_MS) {
          try {
            const plainTimeout = Math.min(
              GROQ_ATTEMPT_TIMEOUT_MS,
              Math.max(MIN_ATTEMPT_BUDGET_MS, remainingMs() - 400)
            );
            const plainRes = await callGroqSingleModel(
              groqApiKey,
              model,
              groqMessages,
              false,
              plainTimeout
            );
            cachedGroqModel = { id: model, expiresAt: Date.now() + GROQ_CACHE_TTL_MS };
            return plainRes;
          } catch (plainErr) {
            lastError = plainErr;
          }
        }
        if (err?.status === 401 || err?.status === 403 || err?.status === 429) {
          throw err;
        }
        if (cachedGroqModel?.id === model) {
          cachedGroqModel = null;
        }
      }
    }
    return null;
  };

  const initialResult = await tryModels(initialCandidates);
  if (initialResult) return initialResult;

  // Only query live Groq model discovery if time budget remains and initial candidates were 404/unavailable
  if (remainingMs() >= MIN_ATTEMPT_BUDGET_MS + 1500) {
    const liveModels = await fetchLiveGroqChatModels(groqApiKey, remainingMs() - MIN_ATTEMPT_BUDGET_MS);
    if (liveModels.length > 0) {
      const liveResult = await tryModels(liveModels.slice(0, 1));
      if (liveResult) return liveResult;
    }
  }

  throw lastError || new Error('No accessible Groq chat model found.');
}

async function callGeminiAttempt(
  ai: GoogleGenAI,
  modelName: string,
  withFunctionTools: boolean,
  systemInstruction: string,
  contents: Content[],
  includeSources: boolean,
  timeoutMs: number
) {
  const config: Record<string, unknown> = {
    systemInstruction,
  };

  // Use low-latency thinking on Gemini 4 Flash for crisp <100-word conversational replies
  if (modelName === 'gemini-4-hydrogen') {
    config.thinkingConfig = {
      thinkingLevel: ThinkingLevel.LOW,
    };
  }

  if (withFunctionTools) {
    config.tools = [{ functionDeclarations }];
  }

  const response = await withTimeout(
    ai.models.generateContent({
      model: modelName,
      contents,
      config,
    }),
    timeoutMs,
    `Gemini (${modelName})`
  );

  const functionCalls = response.functionCalls;
  const candidateContent = response.candidates?.[0]?.content;

  if (withFunctionTools && functionCalls && functionCalls.length > 0 && candidateContent) {
    return {
      status: 'tool_calls' as const,
      provider: 'gemini' as const,
      modelUsed: modelName,
      toolCalls: functionCalls.map((fc) => ({
        id: fc.id,
        name: fc.name || '',
        args: (fc.args || {}) as Record<string, unknown>,
      })),
      geminiContents: [...contents, candidateContent],
    };
  }

  const replyText = (response.text || '').trim();
  const sources = includeSources ? extractSourcesFromGeminiResponse(response) : undefined;

  return {
    status: 'completed' as const,
    provider: 'gemini' as const,
    modelUsed: modelName,
    reply: replyText,
    text: replyText,
    ...(sources && sources.length > 0 ? { sources } : {}),
  };
}

export async function processAssistantRequest(body: AssistantRequestBody) {
  const deadline = Date.now() + REQUEST_DEADLINE_MS;
  const remainingMs = () => deadline - Date.now();

  const rawMessages: ChatTurnMessage[] =
    Array.isArray(body.messages) && body.messages.length > 0
      ? body.messages
      : typeof body.message === 'string' && body.message.trim()
      ? [{ role: 'user', content: body.message.trim() }]
      : [];

  // Keep conversation history bounded so payloads remain fast and compact
  const normalizedMessages: ChatTurnMessage[] = rawMessages
    .slice(-24)
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map((m) => ({
      role: m.role,
      content: m.content.slice(0, 4000),
    }));

  const rawPersona = String(body.persona || body.activeTab || 'official').toLowerCase();
  const persona: PersonaMode =
    rawPersona === 'visitor' || rawPersona === 'investor' ? (rawPersona as PersonaMode) : 'official';

  const context = body.context || {};
  const metrics = body.metrics || context.metrics;
  const toolFollowup = body.toolFollowup;
  const allowTools = !body.disableTools;

  if (normalizedMessages.length === 0 && !toolFollowup) {
    return {
      httpStatus: 400,
      payload: {
        errorCode: 'INVALID_REQUEST' as AssistantErrorCode,
        error: 'Please enter a message first.',
      },
    };
  }

  const latestUserMessage =
    [...normalizedMessages].reverse().find((m) => m.role === 'user')?.content ||
    (typeof body.message === 'string' ? body.message.trim() : '');

  const systemInstruction = buildSystemInstruction(persona, context, metrics, latestUserMessage);
  const includeSources = userExplicitlyAskedForSources(normalizedMessages);

  const geminiApiKey = (process.env.GEMINI_API_KEY || '').trim();
  const groqApiKey = (process.env.GROQ_API_KEY || '').trim();

  const geminiClient = geminiApiKey
    ? new GoogleGenAI({
        apiKey: geminiApiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      })
    : null;

  let geminiFailure: unknown = null;
  let groqFailure: unknown = null;

  // 1) If this is a Groq tool follow-up, finish it natively on Groq first, with Gemini failover bridge
  if (toolFollowup?.provider === 'groq' && groqApiKey && remainingMs() >= MIN_ATTEMPT_BUDGET_MS) {
    try {
      const groqRes = await callGroq(groqApiKey, systemInstruction, normalizedMessages, remainingMs, {
        toolFollowup,
        allowTools,
      });
      if (groqRes.status === 'tool_calls' || groqRes.reply) {
        return { httpStatus: 200, payload: groqRes };
      }
    } catch (err) {
      groqFailure = err;
      console.warn('Barangay Assist Groq tool followup failed; bridging to Gemini:', err);
    }

    // Bridge Groq tool results cleanly into Gemini so fetched records are not lost
    if (geminiClient && remainingMs() >= MIN_ATTEMPT_BUDGET_MS) {
      const bridgedSummary = formatCrossProviderToolSummary(toolFollowup.toolOutputs);
      const bridgedContents: Content[] = [
        ...normalizedMessages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        { role: 'user', parts: [{ text: bridgedSummary }] },
      ];
      for (const modelName of ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']) {
        if (remainingMs() < MIN_ATTEMPT_BUDGET_MS) break;
        try {
          const timeoutMs = Math.min(
            GEMINI_ATTEMPT_TIMEOUT_MS,
            Math.max(MIN_ATTEMPT_BUDGET_MS, remainingMs() - 300)
          );
          const res = await callGeminiAttempt(
            geminiClient,
            modelName,
            false,
            systemInstruction,
            bridgedContents,
            includeSources,
            timeoutMs
          );
          if (res.status === 'completed' && res.reply) return { httpStatus: 200, payload: res };
        } catch (err) {
          geminiFailure = err;
        }
      }
    }
  }

  // 2) PRIMARY: Gemini Flash (gemini-4-hydrogen with ThinkingLevel.LOW -> gemini-3.1-flash-lite)
  if (geminiClient && toolFollowup?.provider !== 'groq' && remainingMs() >= MIN_ATTEMPT_BUDGET_MS) {
    if (toolFollowup?.provider === 'gemini') {
      const geminiContents: Content[] = [
        ...(toolFollowup.geminiContents || []),
        {
          role: 'user',
          parts: toolFollowup.toolOutputs.map((out) => ({
            functionResponse: {
              ...(out.id ? { id: out.id } : {}),
              name: out.name,
              response: {
                result: out.result,
                languageReminder:
                  "Reply strictly in the exact same language/dialect as the user's latest message. Keep it straight to the point and under 100 words if possible—smart, helpful, professional, and lightly witty (unless serious/urgent).",
              },
            },
          })),
        },
      ];

      const validGeminiModels = new Set(['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);
      const followModels = Array.from(
        new Set(
          [
            toolFollowup.geminiModel && validGeminiModels.has(toolFollowup.geminiModel)
              ? toolFollowup.geminiModel
              : 'gemini-4-hydrogen',
            'gemini-4-hydrogen',
            'gemini-3.1-flash-lite',
          ].filter(Boolean)
        )
      );

      for (const modelName of followModels) {
        if (remainingMs() < MIN_ATTEMPT_BUDGET_MS) break;
        try {
          const timeoutMs = Math.min(
            GEMINI_ATTEMPT_TIMEOUT_MS,
            Math.max(MIN_ATTEMPT_BUDGET_MS, remainingMs() - 400)
          );
          const res = await callGeminiAttempt(
            geminiClient,
            modelName,
            allowTools,
            systemInstruction,
            geminiContents,
            includeSources,
            timeoutMs
          );
          if (res.status === 'tool_calls' || res.reply) {
            return { httpStatus: 200, payload: res };
          }
        } catch (err) {
          geminiFailure = err;
        }
      }
    } else {
      const geminiContents: Content[] = normalizedMessages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

      const geminiSequence: Array<{ model: string; fnTools: boolean }> = [
        { model: 'gemini-4-hydrogen', fnTools: allowTools },
        { model: 'gemini-3.1-flash-lite', fnTools: allowTools },
      ];

      for (const attempt of geminiSequence) {
        if (remainingMs() < MIN_ATTEMPT_BUDGET_MS) break;
        try {
          const timeoutMs = Math.min(
            GEMINI_ATTEMPT_TIMEOUT_MS,
            Math.max(MIN_ATTEMPT_BUDGET_MS, remainingMs() - 400)
          );
          const result = await callGeminiAttempt(
            geminiClient,
            attempt.model,
            attempt.fnTools,
            systemInstruction,
            geminiContents,
            includeSources,
            timeoutMs
          );
          if (result.status === 'tool_calls' || result.reply) {
            return { httpStatus: 200, payload: result };
          }
        } catch (err) {
          geminiFailure = err;
        }
      }
    }
  }

  // 3) FALLBACK: Groq (with cross-provider tool result bridge if Gemini failed mid-tool-followup)
  if (groqApiKey && toolFollowup?.provider !== 'groq' && remainingMs() >= MIN_ATTEMPT_BUDGET_MS) {
    try {
      const bridgedSummary =
        toolFollowup?.provider === 'gemini' && toolFollowup.toolOutputs.length > 0
          ? formatCrossProviderToolSummary(toolFollowup.toolOutputs)
          : undefined;
      const groqResult = await callGroq(groqApiKey, systemInstruction, normalizedMessages, remainingMs, {
        allowTools: bridgedSummary ? false : allowTools,
        crossProviderToolSummary: bridgedSummary,
      });
      if (groqResult.status === 'tool_calls' || groqResult.reply) {
        return { httpStatus: 200, payload: groqResult };
      }
    } catch (groqErr) {
      groqFailure = groqErr;
    }
  }

  console.error('Barangay Assist all providers failed:', {
    geminiError: geminiFailure instanceof Error ? geminiFailure.message : geminiFailure,
    groqError: groqFailure instanceof Error ? groqFailure.message : groqFailure,
  });

  if (isRateLimitError(geminiFailure) || isRateLimitError(groqFailure)) {
    return {
      httpStatus: 429,
      payload: {
        errorCode: 'RATE_LIMITED' as AssistantErrorCode,
        error: 'Barangay Assist is handling a lot of requests right now. Please try again in a few seconds.',
      },
    };
  }

  if (isTimeoutErr(geminiFailure) || isTimeoutErr(groqFailure) || remainingMs() < MIN_ATTEMPT_BUDGET_MS) {
    return {
      httpStatus: 504,
      payload: {
        errorCode: 'TIMEOUT' as AssistantErrorCode,
        error: 'That took a bit too long to respond. Please try again.',
      },
    };
  }

  return {
    httpStatus: 503,
    payload: {
      errorCode: 'SERVICE_UNAVAILABLE' as AssistantErrorCode,
      error: 'Barangay Assist is temporarily unreachable. Please try again shortly.',
    },
  };
}

/**
 * Standalone Vercel Serverless Function handler for POST /api/ai-assistant
 */
export default async function handler(req: any, res: any) {
  if (!applyServerlessHeaders(req, res, 'POST, OPTIONS')) {
    return;
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ errorCode: 'INVALID_REQUEST', error: 'Method Not Allowed' });
    return;
  }

  const rawAuth = req.headers?.authorization;
  const authHeader =
    typeof rawAuth === 'string' ? rawAuth : Array.isArray(rawAuth) ? rawAuth[0] : undefined;
  const callerSession = verifySessionToken(authHeader);
  if (!callerSession) {
    res.status(401).json({
      errorCode: 'INVALID_REQUEST',
      error: 'Official sign-in is required to use Barangay Assist.',
    });
    return;
  }

  if (!checkServerlessAiRateLimit(getClientIp(req))) {
    res.status(429).json({
      errorCode: 'RATE_LIMITED',
      error: 'Barangay Assist is handling a lot of requests right now. Please wait a moment and try again.',
    });
    return;
  }

  try {
    let parsedBody: AssistantRequestBody = {};
    if (typeof req.body === 'string') {
      try {
        parsedBody = JSON.parse(req.body) as AssistantRequestBody;
      } catch {
        res.status(400).json({ errorCode: 'INVALID_REQUEST', error: 'Invalid request format.' });
        return;
      }
    } else if (req.body && typeof req.body === 'object') {
      parsedBody = req.body as AssistantRequestBody;
    }

    const { httpStatus, payload } = await processAssistantRequest(parsedBody);
    res.status(httpStatus).json(payload);
  } catch (err) {
    console.error('Barangay Assist serverless handler error:', err);
    res.status(500).json({
      errorCode: 'INTERNAL_ERROR',
      error: 'Unable to complete the request right now. Please try again.',
    });
  }
}
