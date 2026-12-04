import React, { useMemo, useState } from 'react';
import {
  Search,
  ShieldAlert,
  ArrowRight,
  Users,
  Scale,
  Printer,
  Eye,
  X,
  Activity,
  ExternalLink,
} from 'lucide-react';
import { DISABLED_MODULES, useBPMS } from '../../context/BPMSContext.tsx';
import { ActiveAuditDomain, AuditLog } from '../../types/bpms.ts';
import {
  formatPesoAmount,
  formatPrintDate,
  resolveOfficialSignatories,
} from '../../lib/printHelpers.ts';

const CATEGORY_FILTERS: readonly ('All Modules' | ActiveAuditDomain)[] = [
  'All Modules',
  'Core Administration',
  'Justice & Public Order',
  'Community & Operations',
  'Governance & Security',
];

const DISABLED_MODULE_KEYWORDS = [
  'plans & budget',
  'budget',
  'aip',
  'procurement',
  'bac',
  'rfq',
  'treasury',
  'accounting',
  'projects & infra',
  'sanggunian',
  'legislative',
];

const DISABLED_ACTION_PREFIXES = [
  'PPA_',
  'BUDGET_',
  'SOVEREIGN_BUDGET_',
  'PR_',
  'PURCHASE_',
  'RFQ_',
  'BAC_',
  'VOUCHER_',
  'CHECK_RELEASED',
  'PROJECT_',
  'LEGISLATIVE_',
  'HARD_STOP_INSUFFICIENT_FUNDS',
];

const isRelevantAuditLog = (log: AuditLog): boolean => {
  const mod = (log.module || '').toLowerCase();
  const act = (log.action || '').toUpperCase();

  // Keep Frontline Services Official Receipt payment logs visible (including historical records)
  if (act === 'PAYMENT_COLLECTED') {
    return true;
  }

  if (DISABLED_MODULE_KEYWORDS.some((kw) => mod.includes(kw))) {
    return false;
  }
  if (DISABLED_ACTION_PREFIXES.some((prefix) => act.startsWith(prefix))) {
    return false;
  }
  return true;
};

const inferActiveDomain = (log: AuditLog): ActiveAuditDomain => {
  const m = (log.module || '').toLowerCase();
  const act = (log.action || '').toUpperCase();
  if (act === 'PAYMENT_COLLECTED') {
    return 'Core Administration';
  }
  if (
    m.includes('user') ||
    m.includes('role') ||
    m.includes('setting') ||
    m.includes('auth') ||
    m.includes('database') ||
    m.includes('security')
  ) {
    return 'Governance & Security';
  }
  if (
    m.includes('blotter') ||
    m.includes('katarungang') ||
    m.includes('lupon') ||
    m.includes('peace') ||
    m.includes('tanod') ||
    m.includes('disaster') ||
    m.includes('drrm') ||
    m.includes('relief')
  ) {
    return 'Justice & Public Order';
  }
  if (
    m.includes('health') ||
    m.includes('ayuda') ||
    m.includes('social') ||
    m.includes('calendar') ||
    m.includes('document') ||
    m.includes('record') ||
    m.includes('report')
  ) {
    return 'Community & Operations';
  }
  if (
    m.includes('resident') ||
    m.includes('rbi') ||
    m.includes('household') ||
    m.includes('census') ||
    m.includes('frontline') ||
    m.includes('collections') ||
    m.includes('business')
  ) {
    return 'Core Administration';
  }

  if (
    log.category === 'Core Administration' ||
    log.category === 'Justice & Public Order' ||
    log.category === 'Community & Operations' ||
    log.category === 'Governance & Security'
  ) {
    return log.category;
  }

  return 'Core Administration';
};

const mapAuditModuleToRoute = (moduleName: string): string | null => {
  const m = (moduleName || '').toLowerCase();
  if (m.includes('resident') || m.includes('rbi')) return 'residents';
  if (m.includes('household') || m.includes('census')) return 'households';
  if (
    m.includes('frontline') ||
    m.includes('certificate') ||
    m.includes('clearance') ||
    m.includes('collections')
  ) {
    return 'frontline';
  }
  if (m.includes('business')) return 'businesses';
  if (m.includes('blotter')) return 'blotter';
  if (m.includes('katarungang') || m.includes('lupon')) return 'lupon';
  if (m.includes('peace') || m.includes('tanod')) return 'tanod';
  if (m.includes('disaster') || m.includes('drrm') || m.includes('relief')) return 'drrm';
  if (m.includes('health')) return 'health';
  if (m.includes('ayuda') || m.includes('social')) return 'ayuda';
  if (m.includes('calendar') || m.includes('schedul')) return 'calendar';
  if (m.includes('document') || m.includes('record')) return 'documents';
  if (m.includes('report')) return 'reports';
  if (m.includes('user') || m.includes('role') || m.includes('auth')) return 'users';
  if (m.includes('setting') || m.includes('database')) return 'settings';
  return null;
};

const getDomainBadgeClass = (domain: ActiveAuditDomain): string => {
  switch (domain) {
    case 'Core Administration':
      return 'bg-blue-50 text-blue-700 border border-blue-200';
    case 'Justice & Public Order':
      return 'bg-purple-50 text-purple-700 border border-purple-200';
    case 'Community & Operations':
      return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
    case 'Governance & Security':
      return 'bg-slate-100 text-slate-700 border border-slate-200';
  }
};

export const AuditTrail: React.FC = () => {
  const {
    auditLogs,
    currentTenant,
    currentUser,
    allUsers,
    openPrintPreview,
    setActiveModule,
    canAccessModule,
    canPrintRecords,
  } = useBPMS();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<'All Modules' | ActiveAuditDomain>('All Modules');
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

  // Only include audit logs belonging to currently active modules
  const relevantLogs = useMemo(() => auditLogs.filter(isRelevantAuditLog), [auditLogs]);

  const domainCounts = useMemo(() => {
    const counts: Record<ActiveAuditDomain, number> = {
      'Core Administration': 0,
      'Justice & Public Order': 0,
      'Community & Operations': 0,
      'Governance & Security': 0,
    };
    relevantLogs.forEach((log) => {
      counts[inferActiveDomain(log)] += 1;
    });
    return counts;
  }, [relevantLogs]);

  const coreAdminCount = domainCounts['Core Administration'];
  const justiceCount = domainCounts['Justice & Public Order'];
  const communityCount = domainCounts['Community & Operations'];
  const blockedLogsCount = useMemo(
    () => relevantLogs.filter((l) => l.status === 'BLOCKED').length,
    [relevantLogs]
  );

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return relevantLogs.filter((log) => {
      const domain = inferActiveDomain(log);
      const matchQ =
        !q ||
        (log.action || '').toLowerCase().includes(q) ||
        (log.module || '').toLowerCase().includes(q) ||
        (log.userName || '').toLowerCase().includes(q) ||
        (log.details || '').toLowerCase().includes(q) ||
        (log.recordReference || '').toLowerCase().includes(q) ||
        Boolean(log.previousState && log.previousState.toLowerCase().includes(q)) ||
        Boolean(log.newState && log.newState.toLowerCase().includes(q));

      const matchS = statusFilter === 'all' || log.status === statusFilter;
      const matchC = categoryFilter === 'All Modules' || domain === categoryFilter;
      return matchQ && matchS && matchC;
    });
  }, [relevantLogs, search, statusFilter, categoryFilter]);

  const resolveAccessibleRoute = (moduleName: string): string | null => {
    const route = mapAuditModuleToRoute(moduleName);
    if (!route || DISABLED_MODULES.includes(route)) return null;
    if (!canAccessModule(route)) return null;
    return route;
  };

  const handleNavigateToModule = (moduleName: string) => {
    const route = resolveAccessibleRoute(moduleName);
    if (!route) return;
    setSelectedLog(null);
    setActiveModule(route);
  };

  const handlePrintAuditReport = () => {
    const signatories = resolveOfficialSignatories(currentTenant, allUsers, currentUser);
    const fy = currentTenant.budgetYear || new Date().getFullYear();

    openPrintPreview({
      title: 'System Accountability & State-Change Audit Ledger',
      subtitle: `Domain Filter: ${categoryFilter} | Status Filter: ${statusFilter.toUpperCase()}`,
      reportCode: `DILG-BPMS-AUDIT-${fy}`,
      period: `As of ${formatPrintDate(new Date())}`,
      orientation: 'landscape',
      preparedBy: signatories.preparedByCurrent,
      certifiedBy: signatories.barangaySecretary,
      approvedBy: signatories.punongBarangay,
      content: (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-4 gap-3">
            <div className="p-2.5 border border-slate-300 rounded">
              <div className="text-[10px] uppercase text-slate-500 font-bold">Events in View</div>
              <div className="text-sm font-extrabold text-slate-900">{filteredLogs.length} Records</div>
            </div>
            <div className="p-2.5 border border-slate-300 rounded">
              <div className="text-[10px] uppercase text-slate-500 font-bold">Core Administration</div>
              <div className="text-sm font-extrabold text-slate-900">{coreAdminCount} Logged</div>
            </div>
            <div className="p-2.5 border border-slate-300 rounded">
              <div className="text-[10px] uppercase text-slate-500 font-bold">Justice &amp; Community Ops</div>
              <div className="text-sm font-extrabold text-slate-900">{justiceCount + communityCount} Logged</div>
            </div>
            <div className="p-2.5 border border-slate-300 rounded">
              <div className="text-[10px] uppercase text-slate-500 font-bold">Statutory Hard-Stops</div>
              <div className="text-sm font-extrabold text-slate-900">{blockedLogsCount} Blocked</div>
            </div>
          </div>
          <table className="w-full border-collapse border border-slate-300 text-[11px]">
            <thead className="bg-slate-100">
              <tr>
                <th className="border border-slate-300 p-2 text-left">Timestamp</th>
                <th className="border border-slate-300 p-2 text-left">Action &amp; Ref #</th>
                <th className="border border-slate-300 p-2 text-left">Module / Domain</th>
                <th className="border border-slate-300 p-2 text-left">Official</th>
                <th className="border border-slate-300 p-2 text-left">State Transition (Before &rarr; After)</th>
                <th className="border border-slate-300 p-2 text-right">Amount</th>
                <th className="border border-slate-300 p-2 text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="border border-slate-300 p-5 text-center text-slate-500 italic">
                    No audit trail records matching the selected filters.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="border border-slate-300 p-1.5 font-mono">{l.timestamp}</td>
                    <td className="border border-slate-300 p-1.5 font-mono font-bold">
                      {l.action} ({l.recordReference})
                    </td>
                    <td className="border border-slate-300 p-1.5">
                      {l.module} [{inferActiveDomain(l)}]
                    </td>
                    <td className="border border-slate-300 p-1.5">
                      {l.userName} ({l.userRole.replace(/_/g, ' ')})
                    </td>
                    <td className="border border-slate-300 p-1.5">
                      {l.previousState || l.newState
                        ? `${l.previousState || 'Initial'} → ${l.newState || 'Updated'}`
                        : l.details}
                    </td>
                    <td className="border border-slate-300 p-1.5 text-right font-mono">
                      {l.financialImpact !== undefined && l.financialImpact > 0
                        ? formatPesoAmount(l.financialImpact)
                        : '—'}
                    </td>
                    <td className="border border-slate-300 p-1.5 text-center font-bold">{l.status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ),
    });
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Immutable Compliance &amp; System State-Change Forensics</span>
          </div>
          <h2 className="text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5">
            Audit Trail &amp; Automatic State-Change Ledger
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Automatically records resident, frontline service, justice, community operations, governance changes, and statutory hard-stops across all active modules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
          {canPrintRecords && (
            <button
              type="button"
              onClick={handlePrintAuditReport}
              className="flex items-center gap-1.5 px-3 py-2 bg-[#F4F7FB] hover:bg-slate-200/70 text-[#233B63] border border-slate-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Audit Ledger
            </button>
          )}
          <span className="px-3 py-2 bg-[#233B63] text-white rounded-xl text-xs font-semibold">
            {relevantLogs.length} Logged Events
          </span>
        </div>
      </div>

      {/* Accountability KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => {
            setCategoryFilter('All Modules');
            setStatusFilter('all');
          }}
          className={`text-left p-4 rounded-2xl border transition-all cursor-pointer ${
            categoryFilter === 'All Modules' && statusFilter === 'all'
              ? 'bg-[#233B63] text-white border-[#233B63] shadow-sm'
              : 'bg-white text-slate-800 border-slate-200/80 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`text-[11px] font-bold uppercase tracking-wider ${
                categoryFilter === 'All Modules' && statusFilter === 'all' ? 'text-blue-200' : 'text-slate-400'
              }`}
            >
              Total Tracked Mutations
            </span>
            <Activity
              className={`w-4 h-4 ${
                categoryFilter === 'All Modules' && statusFilter === 'all' ? 'text-blue-200' : 'text-[#233B63]'
              }`}
            />
          </div>
          <div className="text-2xl font-extrabold mt-1">{relevantLogs.length}</div>
          <div
            className={`text-[11px] mt-0.5 ${
              categoryFilter === 'All Modules' && statusFilter === 'all' ? 'text-blue-100' : 'text-slate-500'
            }`}
          >
            All active module state changes
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setCategoryFilter(categoryFilter === 'Core Administration' ? 'All Modules' : 'Core Administration')
          }
          className={`text-left p-4 rounded-2xl border transition-all cursor-pointer ${
            categoryFilter === 'Core Administration'
              ? 'bg-blue-700 text-white border-blue-700 shadow-sm'
              : 'bg-white text-slate-800 border-slate-200/80 hover:border-blue-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`text-[11px] font-bold uppercase tracking-wider ${
                categoryFilter === 'Core Administration' ? 'text-blue-100' : 'text-blue-700'
              }`}
            >
              Core Administration
            </span>
            <Users
              className={`w-4 h-4 ${
                categoryFilter === 'Core Administration' ? 'text-blue-100' : 'text-blue-600'
              }`}
            />
          </div>
          <div className="text-2xl font-extrabold mt-1">{coreAdminCount}</div>
          <div
            className={`text-[11px] mt-0.5 ${
              categoryFilter === 'Core Administration' ? 'text-blue-100' : 'text-slate-500'
            }`}
          >
            RBI, households, clearances &amp; permits
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setCategoryFilter(
              categoryFilter === 'Justice & Public Order' ? 'All Modules' : 'Justice & Public Order'
            )
          }
          className={`text-left p-4 rounded-2xl border transition-all cursor-pointer ${
            categoryFilter === 'Justice & Public Order'
              ? 'bg-purple-700 text-white border-purple-700 shadow-sm'
              : 'bg-white text-slate-800 border-slate-200/80 hover:border-purple-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`text-[11px] font-bold uppercase tracking-wider ${
                categoryFilter === 'Justice & Public Order' ? 'text-purple-100' : 'text-purple-700'
              }`}
            >
              Justice &amp; Public Order
            </span>
            <Scale
              className={`w-4 h-4 ${
                categoryFilter === 'Justice & Public Order' ? 'text-purple-100' : 'text-purple-600'
              }`}
            />
          </div>
          <div className="text-2xl font-extrabold mt-1">{justiceCount}</div>
          <div
            className={`text-[11px] mt-0.5 ${
              categoryFilter === 'Justice & Public Order' ? 'text-purple-100' : 'text-slate-500'
            }`}
          >
            Blotter, Lupon, Tanod &amp; DRRM logs
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'BLOCKED' ? 'all' : 'BLOCKED')}
          className={`text-left p-4 rounded-2xl border transition-all cursor-pointer ${
            statusFilter === 'BLOCKED'
              ? 'bg-rose-700 text-white border-rose-700 shadow-sm'
              : 'bg-white text-slate-800 border-slate-200/80 hover:border-rose-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`text-[11px] font-bold uppercase tracking-wider ${
                statusFilter === 'BLOCKED' ? 'text-rose-100' : 'text-rose-700'
              }`}
            >
              Statutory Hard-Stops
            </span>
            <ShieldAlert
              className={`w-4 h-4 ${statusFilter === 'BLOCKED' ? 'text-rose-100' : 'text-rose-600'}`}
            />
          </div>
          <div className="text-2xl font-extrabold mt-1">{blockedLogsCount}</div>
          <div
            className={`text-[11px] mt-0.5 ${
              statusFilter === 'BLOCKED' ? 'text-rose-100' : 'text-slate-500'
            }`}
          >
            Duplicate claims &amp; premature actions blocked
          </div>
        </button>
      </div>

      {/* Filter and Search */}
      <div className="flex flex-col gap-3 bg-white p-3.5 rounded-2xl border border-slate-200/80">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 w-full">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search action type, official name, RBI/REQ/KP/AYD ref #, before/after state..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {['all', 'SUCCESS', 'BLOCKED', 'WARNING'].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === s
                    ? 'bg-[#233B63] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {s === 'all' ? 'All Status' : s}
              </button>
            ))}
          </div>
        </div>

        {/* Active Domain Filter Bar (wraps cleanly on mobile with zero horizontal scroll) */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">
            Domain Filter:
          </span>
          {CATEGORY_FILTERS.map((cat) => {
            const count = cat === 'All Modules' ? relevantLogs.length : domainCounts[cat];
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile-only Compact Clickable Audit List (zero horizontal scroll) */}
      <div className="md:hidden bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] font-bold border-b border-slate-200 px-3.5 py-2.5 flex items-center gap-3">
          <span className="w-[104px] shrink-0">Ref # / Date</span>
          <span className="flex-1 min-w-0">Action &amp; Module</span>
        </div>
        <div className="divide-y divide-slate-100">
          {filteredLogs.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs">
              No audit records match the current search or domain filter.
            </div>
          ) : (
            filteredLogs.map((log) => (
              <button
                key={log.id}
                type="button"
                onClick={() => setSelectedLog(log)}
                className="w-full text-left px-3.5 py-3 flex items-start gap-3 hover:bg-blue-50/40 active:bg-blue-50 transition-colors cursor-pointer"
              >
                <div className="w-[104px] shrink-0 space-y-0.5">
                  <div className="font-mono text-[11px] font-bold text-blue-700 break-words leading-tight">
                    {log.recordReference}
                  </div>
                  <div className="font-mono text-[10px] text-slate-400">
                    {log.timestamp.split(' ')[0]}
                  </div>
                </div>
                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="font-mono text-[11px] font-bold text-[#233B63] break-words leading-snug">
                    {log.action}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{log.module}</div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Desktop Logs Table */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="p-3.5">Timestamp</th>
                <th className="p-3.5">Event Action &amp; Domain</th>
                <th className="p-3.5">Responsible Official</th>
                <th className="p-3.5">Module &amp; Ref #</th>
                <th className="p-3.5">State Transition &amp; Operational Details</th>
                <th className="p-3.5 text-right">Amount</th>
                <th className="p-3.5 text-center">Status</th>
                <th className="p-3.5 text-center">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-400 text-xs">
                    No audit records match the current search or domain filter.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const domain = inferActiveDomain(log);
                  const targetRoute = resolveAccessibleRoute(log.module);
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3.5 font-mono text-slate-500 whitespace-nowrap text-[11px]">
                        {log.timestamp}
                      </td>
                      <td className="p-3.5">
                        <div className="font-mono font-bold text-[#233B63]">{log.action}</div>
                        <span
                          className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-semibold ${getDomainBadgeClass(domain)}`}
                        >
                          {domain}
                        </span>
                      </td>
                      <td className="p-3.5">
                        <div className="font-semibold text-slate-800">{log.userName}</div>
                        <div className="text-[10px] text-slate-400 font-mono uppercase">
                          {log.userRole.replace(/_/g, ' ')}
                        </div>
                      </td>
                      <td className="p-3.5">
                        {targetRoute ? (
                          <button
                            type="button"
                            onClick={() => handleNavigateToModule(log.module)}
                            className="font-medium text-slate-700 hover:text-blue-700 hover:underline inline-flex items-center gap-1 text-left cursor-pointer"
                            title={`Open ${log.module}`}
                          >
                            <span>{log.module}</span>
                            <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
                          </button>
                        ) : (
                          <div className="font-medium text-slate-700">{log.module}</div>
                        )}
                        <div className="font-mono text-[11px] font-bold text-blue-700">{log.recordReference}</div>
                      </td>
                      <td className="p-3.5 text-slate-600 max-w-md leading-relaxed">
                        <div>{log.details}</div>
                        {(log.previousState || log.newState) && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 bg-slate-50 border border-slate-200/80 rounded-lg p-1.5 text-[11px] font-mono">
                            {log.previousState && (
                              <span className="px-1.5 py-0.5 bg-slate-200/70 text-slate-600 rounded">
                                {log.previousState}
                              </span>
                            )}
                            {log.previousState && log.newState && (
                              <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                            )}
                            {log.newState && (
                              <span
                                className={`px-1.5 py-0.5 rounded font-semibold ${
                                  log.status === 'BLOCKED'
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {log.newState}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="p-3.5 text-right font-mono whitespace-nowrap">
                        {log.financialImpact !== undefined && log.financialImpact > 0 ? (
                          <span className="font-bold text-slate-800">
                            ₱{log.financialImpact.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="p-3.5 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            log.status === 'SUCCESS'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : log.status === 'BLOCKED'
                              ? 'bg-rose-100 text-rose-800 border border-rose-200'
                              : 'bg-amber-100 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="p-3.5 text-center">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          className="p-1.5 text-slate-500 hover:text-[#233B63] hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                          title="Inspect Forensic State Record"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Forensic State Transition Inspector Modal */}
      {selectedLog && (
        <div
          onClick={() => setSelectedLog(null)}
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-[80] p-3 md:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-xl border border-slate-200"
          >
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-start justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
                  Forensic State-Change Record
                </span>
                <h3 className="text-sm sm:text-base font-extrabold text-[#233B63] font-mono mt-0.5 break-words">
                  {selectedLog.action}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                aria-label="Close inspector"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#F4F7FB] p-3.5 rounded-xl border border-slate-200/60">
                <div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Timestamp</div>
                  <div className="font-mono font-semibold text-slate-800 mt-0.5">{selectedLog.timestamp}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Reference ID / Code</div>
                  <div className="font-mono font-bold text-blue-700 mt-0.5 break-words">{selectedLog.recordReference}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Acting Official</div>
                  <div className="font-semibold text-slate-800 mt-0.5">{selectedLog.userName}</div>
                  <div className="text-[10px] font-mono text-slate-500 uppercase">
                    {selectedLog.userRole.replace(/_/g, ' ')}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Module &amp; Domain</div>
                  <div className="font-semibold text-slate-800 mt-0.5">{selectedLog.module}</div>
                  <div className="text-[10px] text-slate-500">{inferActiveDomain(selectedLog)}</div>
                </div>
              </div>

              {(selectedLog.previousState || selectedLog.newState) && (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                    State Transition Snapshot
                  </div>
                  <div className="grid grid-cols-1 gap-2 text-xs font-mono">
                    <div className="p-2.5 bg-slate-100 border border-slate-200 rounded-xl break-words">
                      <div className="text-[10px] font-sans font-bold text-slate-400 uppercase mb-0.5">
                        Previous State (Before Mutation)
                      </div>
                      <div className="text-slate-700">{selectedLog.previousState || 'Initial / None'}</div>
                    </div>
                    <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl break-words">
                      <div className="text-[10px] font-sans font-bold text-emerald-700 uppercase mb-0.5">
                        New State (After Mutation)
                      </div>
                      <div className="text-emerald-950 font-semibold">{selectedLog.newState || 'Updated State'}</div>
                    </div>
                  </div>
                </div>
              )}

              {selectedLog.financialImpact !== undefined && selectedLog.financialImpact > 0 && (
                <div className="flex items-center justify-between p-3 bg-blue-50/70 border border-blue-200 rounded-xl text-xs">
                  <span className="font-bold text-[#233B63] uppercase">Amount Involved</span>
                  <span className="font-mono text-sm font-extrabold text-[#233B63]">
                    ₱{selectedLog.financialImpact.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              )}

              <div>
                <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Audit Narrative
                </div>
                <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200/70 leading-relaxed break-words">
                  {selectedLog.details}
                </p>
              </div>
            </div>

            <div className="p-3.5 sm:p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2 shrink-0">
              {resolveAccessibleRoute(selectedLog.module) ? (
                <button
                  type="button"
                  onClick={() => handleNavigateToModule(selectedLog.module)}
                  className="px-3.5 py-2 bg-white hover:bg-blue-50 text-[#233B63] border border-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open {selectedLog.module}
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
