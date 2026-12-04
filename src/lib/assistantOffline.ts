import type {
  Resident,
  Household,
  ServiceRequest,
  BusinessRecord,
  BlotterIncident,
  LuponCase,
} from '../types/bpms.ts';

export type AssistantLang = 'english' | 'tagalog' | 'bisaya';

export interface OfflineLookupDataset {
  barangayName: string;
  isOfficialMode: boolean;
  canAccessResidents: boolean;
  canAccessBlotter: boolean;
  canAccessLupon: boolean;
  canAccessBusinesses: boolean;
  canAccessFrontline: boolean;
  residents: Resident[];
  households: Household[];
  serviceRequests: ServiceRequest[];
  businesses: BusinessRecord[];
  blotter: BlotterIncident[];
  luponCases: LuponCase[];
}

export interface OfflineQueryResult {
  matched: boolean;
  reply: string;
  badge?: string;
}

const BISAYA_MARKERS =
  /\b(unsa|kinsa|asa|pila|palihug|palihog|maayong|maayo|kumusta|naa|wala|gyud|jud|kaayo|bai|nimo|nako|niya|diri|didto|kanus|ngano|daghan|gamay|dali|sakto|karon|ganina|ugma|kagahapon|tanan|purok|tiguwang|kabus|salamat kaayo)\b/i;

const TAGALOG_MARKERS =
  /\b(ano|sino|saan|ilan|magkano|paano|bakit|kailan|po|naman|meron|mayroon|pwede|puwede|paki|salamat|kamusta|magandang|tulungan|hingi|kumuha|tignan|tingnan|hanapin|ilang|lahat|ngayon|kahapon|bukas|nakatatanda|mahirap|trabaho|rekord)\b/i;

export function detectPromptLanguage(text: string): AssistantLang {
  const sample = String(text || '').toLowerCase();
  if (!sample.trim()) return 'english';

  // Count Bisaya vs Tagalog cues when mixed
  const bisayaMatches = sample.match(new RegExp(BISAYA_MARKERS.source, 'gi')) || [];
  const tagalogMatches = sample.match(new RegExp(TAGALOG_MARKERS.source, 'gi')) || [];

  if (bisayaMatches.length > 0 && bisayaMatches.length >= tagalogMatches.length) {
    return 'bisaya';
  }
  if (tagalogMatches.length > 0) {
    return 'tagalog';
  }
  return 'english';
}

export function formatFriendlyAssistantError(opts: {
  errorCode?: string;
  isOffline?: boolean;
  isTimeout?: boolean;
  lang: AssistantLang;
}): string {
  const { errorCode, isOffline, isTimeout, lang } = opts;

  if (isOffline) {
    if (lang === 'bisaya') {
      return 'Offline karon ang internet, pero maka-check gihapon ko sa lokal nga RBI, blotter, Lupon, negosyo, o clearances. I-type lang ang pangalan o pangutana bahin sa records.';
    }
    if (lang === 'tagalog') {
      return 'Offline po ang internet ngayon, pero kaya ko pa ring mag-check ng lokal na RBI, blotter, Lupon, negosyo, o clearances. I-type lang ang pangalan o tanong sa records.';
    }
    return 'You appear to be offline—no worries, I can still answer local RBI, blotter, Lupon, business, and clearance lookups right here.';
  }

  if (isTimeout || errorCode === 'TIMEOUT') {
    if (lang === 'bisaya') {
      return 'Medyo hinay ang tubag karon sa linya. Pindota lang ang Retry para sulayan nato pag-usab.';
    }
    if (lang === 'tagalog') {
      return 'Medyo nagtagal ang sagot ng server ngayon. Pindutin lang ang Retry para subukan ulit.';
    }
    return 'That took a bit too long to come back. Hit Retry and let us give it another quick shot.';
  }

  if (errorCode === 'RATE_LIMITED') {
    if (lang === 'bisaya') {
      return 'Daghan kaayo ang naga-request karon. Hulat lang ug pipila ka segundo dayon pindota ang Retry.';
    }
    if (lang === 'tagalog') {
      return 'Medyo abala ang linya ngayon. Maghintay lang po ng ilang segundo tapos pindutin ang Retry.';
    }
    return 'Things are a little busy on the line right now. Give it a few seconds and tap Retry.';
  }

  if (lang === 'bisaya') {
    return 'Dili makakonekta sa AI karon. Pindota ang Retry o pangutana bahin sa lokal nga records sa barangay.';
  }
  if (lang === 'tagalog') {
    return 'Hindi makakonekta sa AI ngayon. Pindutin ang Retry o magtanong muna tungkol sa lokal na barangay records.';
  }
  return 'Couldn’t reach the cloud right now. Tap Retry, or ask me for a local barangay record lookup.';
}

const normalize = (val?: string) =>
  String(val || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const STOP_WORDS = new Set([
  'who', 'is', 'are', 'find', 'search', 'lookup', 'look', 'up', 'check', 'show', 'list',
  'how', 'many', 'total', 'count', 'resident', 'residents', 'rbi', 'record', 'records',
  'blotter', 'blotters', 'lupon', 'case', 'cases', 'business', 'businesses', 'permit',
  'permits', 'clearance', 'clearances', 'certificate', 'pending', 'active', 'open', 'status',
  'for', 'of', 'in', 'the', 'a', 'an', 'me', 'our', 'my', 'barangay', 'please', 'can', 'you',
  'pila', 'kinsa', 'unsa', 'asa', 'ang', 'sa', 'ni', 'ug', 'nga', 'ba', 'si', 'mga', 'naa',
  'ilan', 'ilang', 'sino', 'ano', 'saan', 'ng', 'po', 'ba', 'hanapin', 'tingnan', 'tignan',
  'may', 'meron', 'today', 'karon', 'ngayon', 'all', 'tanan', 'lahat', 'details', 'info',
]);

function extractSearchTerms(prompt: string): string[] {
  return normalize(prompt)
    .split(' ')
    .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok));
}

export function runOfflineAssistantQuery(
  prompt: string,
  data: OfflineLookupDataset
): OfflineQueryResult {
  const lang = detectPromptLanguage(prompt);
  const lower = normalize(prompt);
  const terms = extractSearchTerms(prompt);

  const openBlotters = data.blotter.filter(
    (b) => b.status === 'intake' || b.status === 'in_investigation' || b.status === 'referred_to_lupon'
  );
  const activeLupon = data.luponCases.filter(
    (l) => l.stage === 'mediation' || l.stage === 'pangkat_conciliation'
  );
  const pendingClearances = data.serviceRequests.filter(
    (s) => s.status === 'pending_payment' || s.status === 'pending_approval'
  );
  const activeBusinesses = data.businesses.filter((b) => b.permitStatus === 'Active');

  // 1) Greeting while offline
  if (/^(hi|hello|hey|good morning|good afternoon|good evening|kumusta|kamusta|maayong|magandang)\b/i.test(lower) && terms.length <= 2) {
    if (lang === 'bisaya') {
      return {
        matched: true,
        badge: 'Offline Local Mode',
        reply: `Maayong adlaw! Offline karon ang internet, pero andam gihapon ko mo-check sa lokal nga records sa ${data.barangayName}—pangutana lang bahin sa residente, stats, blotter, Lupon, negosyo, o clearances.`,
      };
    }
    if (lang === 'tagalog') {
      return {
        matched: true,
        badge: 'Offline Local Mode',
        reply: `Magandang araw po! Offline ang internet ngayon, pero kaya ko pa ring i-check ang lokal na records ng ${data.barangayName}—magtanong lang tungkol sa residente, stats, blotter, Lupon, negosyo, o clearances.`,
      };
    }
    return {
      matched: true,
      badge: 'Offline Local Mode',
      reply: `Hello! We’re offline at the moment, so I’m running directly on local ${data.barangayName} records—ask me about residents, barangay counts, blotters, Lupon cases, businesses, or clearances.`,
    };
  }

  // 2) Blotter or Lupon queries
  const asksBlotter = /\b(blotter|incident|reklamo|sumbong)\b/i.test(lower);
  const asksLupon = /\b(lupon|kp|katarungan|mediation|pangkat|hearing|docket)\b/i.test(lower);
  if (asksBlotter || asksLupon) {
    const canSeeBlotter = data.isOfficialMode && data.canAccessBlotter;
    const canSeeLupon = data.isOfficialMode && data.canAccessLupon;
    if ((asksBlotter && !canSeeBlotter) || (asksLupon && !canSeeLupon)) {
      return {
        matched: true,
        badge: 'RBAC Privacy Guard',
        reply:
          lang === 'bisaya'
            ? 'Ang detalye sa blotter ug Lupon para lang sa awtorisadong opisyal sa barangay.'
            : lang === 'tagalog'
            ? 'Ang detalye ng blotter at Lupon ay para lamang po sa awtorisadong opisyal ng barangay.'
            : 'Blotter and Lupon records are restricted to authorized Barangay Officials under RA 10173.',
      };
    }

    const matchedBlotters = asksBlotter
      ? data.blotter.filter((b) => {
          if (terms.length === 0) return true;
          const hay = normalize(`${b.entryNumber} ${b.complainantName} ${b.respondentName} ${b.incidentType} ${b.status}`);
          return terms.every((t) => hay.includes(t));
        })
      : [];

    const matchedLupon = asksLupon
      ? data.luponCases.filter((l) => {
          if (terms.length === 0) return true;
          const hay = normalize(`${l.docketNumber} ${l.complainantName} ${l.respondentName} ${l.disputeSubject} ${l.stage}`);
          return terms.every((t) => hay.includes(t));
        })
      : [];

    const lines: string[] = [];
    if (asksBlotter) {
      const heading =
        lang === 'bisaya'
          ? `Blotter (Offline): ${matchedBlotters.length} nakit-an (${openBlotters.length} open sa ${data.blotter.length} tanan).`
          : lang === 'tagalog'
          ? `Blotter (Offline): ${matchedBlotters.length} tugma (${openBlotters.length} bukas sa ${data.blotter.length} kabuuan).`
          : `Blotter (Offline): ${matchedBlotters.length} match(es) (${openBlotters.length} open out of ${data.blotter.length} total).`;
      lines.push(heading);
      matchedBlotters.slice(0, 3).forEach((b) => {
        lines.push(`• ${b.entryNumber}: ${b.complainantName} vs ${b.respondentName} (${b.status.replace(/_/g, ' ')})`);
      });
    }
    if (asksLupon) {
      const heading =
        lang === 'bisaya'
          ? `Lupon / KP (Offline): ${matchedLupon.length} nakit-an (${activeLupon.length} aktibo sa ${data.luponCases.length} tanan).`
          : lang === 'tagalog'
          ? `Lupon / KP (Offline): ${matchedLupon.length} tugma (${activeLupon.length} aktibo sa ${data.luponCases.length} kabuuan).`
          : `Lupon / KP (Offline): ${matchedLupon.length} match(es) (${activeLupon.length} active out of ${data.luponCases.length} total).`;
      lines.push(heading);
      matchedLupon.slice(0, 3).forEach((l) => {
        lines.push(`• ${l.docketNumber}: ${l.complainantName} vs ${l.respondentName} (${l.stage.replace(/_/g, ' ')})`);
      });
    }

    return {
      matched: true,
      badge: 'Offline Justice Lookup',
      reply: lines.join('\n'),
    };
  }

  // 3) Businesses or Clearances queries
  const asksBusiness = /\b(business|businesses|negosyo|permit|tindahan|store)\b/i.test(lower);
  const asksClearance = /\b(clearance|clearances|certificate|indigency|residency|jobseeker|request|requests|pending)\b/i.test(lower);
  if (asksBusiness || asksClearance) {
    const lines: string[] = [];

    if (asksBusiness) {
      if (!data.isOfficialMode || !data.canAccessBusinesses) {
        lines.push(
          lang === 'bisaya'
            ? `Naay ${data.businesses.length} nakarehistro nga negosyo (${activeBusinesses.length} aktibo).`
            : lang === 'tagalog'
            ? `May ${data.businesses.length} nakarehistrong negosyo (${activeBusinesses.length} aktibo).`
            : `There are ${data.businesses.length} registered businesses (${activeBusinesses.length} active).`
        );
      } else {
        const matches = data.businesses.filter((b) => {
          if (terms.length === 0) return true;
          const hay = normalize(`${b.businessId} ${b.businessName} ${b.ownerName} ${b.purok} ${b.permitStatus}`);
          return terms.every((t) => hay.includes(t));
        });
        lines.push(
          lang === 'bisaya'
            ? `Negosyo (Offline): ${matches.length} nakit-an (${activeBusinesses.length} aktibo sa ${data.businesses.length} tanan).`
            : lang === 'tagalog'
            ? `Negosyo (Offline): ${matches.length} tugma (${activeBusinesses.length} aktibo sa ${data.businesses.length} kabuuan).`
            : `Businesses (Offline): ${matches.length} match(es) (${activeBusinesses.length} active of ${data.businesses.length} total).`
        );
        matches.slice(0, 3).forEach((b) => {
          lines.push(`• ${b.businessName} (${b.ownerName}) — ${b.permitStatus}`);
        });
      }
    }

    if (asksClearance) {
      if (!data.isOfficialMode || !data.canAccessFrontline) {
        lines.push(
          lang === 'bisaya'
            ? `Naay ${pendingClearances.length} pending nga clearance/certificate request karon.`
            : lang === 'tagalog'
            ? `May ${pendingClearances.length} pending na clearance/certificate request ngayon.`
            : `There are ${pendingClearances.length} pending clearance/certificate requests right now.`
        );
      } else {
        const matches = data.serviceRequests.filter((s) => {
          if (terms.length === 0) return s.status === 'pending_payment' || s.status === 'pending_approval';
          const hay = normalize(`${s.referenceNumber} ${s.applicantName} ${s.certificateType} ${s.status}`);
          return terms.every((t) => hay.includes(t));
        });
        lines.push(
          lang === 'bisaya'
            ? `Clearances (Offline): ${pendingClearances.length} pending sa ${data.serviceRequests.length} tanan.`
            : lang === 'tagalog'
            ? `Clearances (Offline): ${pendingClearances.length} pending sa ${data.serviceRequests.length} kabuuan.`
            : `Clearances (Offline): ${pendingClearances.length} pending out of ${data.serviceRequests.length} total requests.`
        );
        matches.slice(0, 3).forEach((s) => {
          lines.push(`• ${s.referenceNumber}: ${s.applicantName} — ${s.certificateType.replace(/_/g, ' ')} (${s.status.replace(/_/g, ' ')})`);
        });
      }
    }

    return {
      matched: true,
      badge: 'Offline Frontline Lookup',
      reply: lines.join('\n'),
    };
  }

  // 4) Demographics / Summary counts
  const asksStats =
    /\b(how many|total|count|summary|stats|statistics|population|demographics|households|voters|seniors|senior|pwd|4ps|solo parent|pila|ilan|ilang|kabuuan|tanan)\b/i.test(
      lower
    );
  if (asksStats) {
    const voters = data.residents.filter((r) => r.isRegisteredVoter).length;
    const seniors = data.residents.filter((r) => r.isSeniorCitizen).length;
    const pwds = data.residents.filter((r) => r.isPWD).length;
    const fourPs = data.residents.filter((r) => r.is4PsBeneficiary).length;

    if (lang === 'bisaya') {
      return {
        matched: true,
        badge: 'Offline Stats',
        reply:
          `Lokal nga summary sa ${data.barangayName} (Offline):\n` +
          `• Residente (RBI): ${data.residents.length} (${voters} botante)\n` +
          `• Panimalay: ${data.households.length}\n` +
          `• Senior: ${seniors} | PWD: ${pwds} | 4Ps: ${fourPs}\n` +
          `• Pending Clearances: ${pendingClearances.length} | Aktibong Lupon: ${activeLupon.length}`,
      };
    }
    if (lang === 'tagalog') {
      return {
        matched: true,
        badge: 'Offline Stats',
        reply:
          `Lokal na buod ng ${data.barangayName} (Offline):\n` +
          `• Residente (RBI): ${data.residents.length} (${voters} botante)\n` +
          `• Sambahayan: ${data.households.length}\n` +
          `• Senior: ${seniors} | PWD: ${pwds} | 4Ps: ${fourPs}\n` +
          `• Pending Clearances: ${pendingClearances.length} | Aktibong Lupon: ${activeLupon.length}`,
      };
    }
    return {
      matched: true,
      badge: 'Offline Stats',
      reply:
        `Local ${data.barangayName} snapshot (Offline):\n` +
        `• Residents (RBI): ${data.residents.length} (${voters} voters)\n` +
        `• Households: ${data.households.length}\n` +
        `• Seniors: ${seniors} | PWDs: ${pwds} | 4Ps: ${fourPs}\n` +
        `• Pending Clearances: ${pendingClearances.length} | Active Lupon: ${activeLupon.length}`,
    };
  }

  // 5) Resident (RBI) lookup by name / RBI number / purok
  if (terms.length > 0 && data.isOfficialMode && data.canAccessResidents) {
    const matches = data.residents.filter((r) => {
      const hay = normalize(
        `${r.firstName} ${r.middleName || ''} ${r.lastName} ${r.suffix || ''} ${r.alias || ''} ${r.recordNumber} ${r.purok} ${r.streetAddress}`
      );
      return terms.every((t) => hay.includes(t));
    });

    if (matches.length > 0) {
      if (matches.length > 1) {
        const preview = matches
          .slice(0, 4)
          .map((r) => `• ${r.firstName} ${r.lastName} (${r.recordNumber}) — ${r.purok}`)
          .join('\n');
        const header =
          lang === 'bisaya'
            ? `Nakit-an ang ${matches.length} ka residente (Offline). Hain nga Purok ang imong gipangita?`
            : lang === 'tagalog'
            ? `May ${matches.length} residenteng tumugma (Offline). Saang Purok po ang hinahanap ninyo?`
            : `Found ${matches.length} matching residents locally (Offline). Which Purok are you looking for?`;
        return {
          matched: true,
          badge: `Offline RBI (${matches.length})`,
          reply: `${header}\n${preview}`,
        };
      }

      const r = matches[0];
      const fullName = [r.firstName, r.middleName, r.lastName, r.suffix].filter(Boolean).join(' ');
      const sectors = [
        r.isSeniorCitizen ? 'Senior' : null,
        r.isPWD ? 'PWD' : null,
        r.is4PsBeneficiary ? '4Ps' : null,
        r.isSoloParent ? 'Solo Parent' : null,
        r.isFirstTimeJobseeker ? 'RA 11261' : null,
      ]
        .filter(Boolean)
        .join(', ');

      return {
        matched: true,
        badge: 'Offline RBI (1)',
        reply:
          `**${fullName}** (${r.recordNumber})\n` +
          `• ${r.purok}${r.streetAddress ? `, ${r.streetAddress}` : ''}\n` +
          `• Status: ${r.residencyStatus}${sectors ? ` | ${sectors}` : ''}`,
      };
    }
  }

  // 6) Unmatched offline prompt
  return {
    matched: false,
    badge: 'Offline Local Mode',
    reply: formatFriendlyAssistantError({ isOffline: true, lang }),
  };
}
