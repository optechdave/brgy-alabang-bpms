import React, { useEffect, useState } from 'react';
import {
  Search,
  X,
  User,
  FileText,
  Scale,
  ShoppingBag,
  Store,
  ChevronRight,
  ShieldAlert,
} from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';

export const GlobalSearchModal: React.FC = () => {
  const {
    isSearchOpen,
    setIsSearchOpen,
    residents,
    serviceRequests,
    businesses,
    blotter,
    luponCases,
    purchaseRequests,
    currentTenant,
    setActiveModule,
    canAccessModule,
  } = useBPMS();

  const [query, setQuery] = useState('');

  // Handle ESC and Ctrl/Cmd+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsSearchOpen(!isSearchOpen);
      }
      if (e.key === 'Escape') {
        setIsSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSearchOpen, setIsSearchOpen]);

  if (!isSearchOpen) return null;

  const q = query.toLowerCase().trim();

  const canResidents = canAccessModule('residents');
  const canFrontline = canAccessModule('frontline');
  const canBusinesses = canAccessModule('businesses');
  const canLupon = canAccessModule('lupon');
  const canBlotter = canAccessModule('blotter');
  const canProcurement = canAccessModule('procurement');

  const matchedResidents =
    q && canResidents
      ? residents.filter(
          (r) =>
            (r.firstName || '').toLowerCase().includes(q) ||
            (r.lastName || '').toLowerCase().includes(q) ||
            (r.recordNumber || '').toLowerCase().includes(q) ||
            (r.purok || '').toLowerCase().includes(q)
        )
      : [];

  const matchedRequests =
    q && canFrontline
      ? serviceRequests.filter(
          (s) =>
            (s.referenceNumber || '').toLowerCase().includes(q) ||
            (s.applicantName || '').toLowerCase().includes(q) ||
            (s.purpose || '').toLowerCase().includes(q)
        )
      : [];

  const matchedBusinesses =
    q && canBusinesses
      ? businesses.filter(
          (b) =>
            (b.businessName || '').toLowerCase().includes(q) ||
            (b.businessId || '').toLowerCase().includes(q) ||
            (b.ownerName || '').toLowerCase().includes(q)
        )
      : [];

  const matchedLupon =
    q && canLupon
      ? luponCases.filter(
          (l) =>
            (l.docketNumber || '').toLowerCase().includes(q) ||
            (l.complainantName || '').toLowerCase().includes(q) ||
            (l.respondentName || '').toLowerCase().includes(q) ||
            (l.disputeSubject || '').toLowerCase().includes(q)
        )
      : [];

  const matchedBlotter =
    q && canBlotter
      ? blotter.filter(
          (b) =>
            (b.entryNumber || '').toLowerCase().includes(q) ||
            (b.complainantName || '').toLowerCase().includes(q) ||
            (b.respondentName || '').toLowerCase().includes(q)
        )
      : [];

  const matchedPrs =
    q && canProcurement
      ? purchaseRequests.filter(
          (p) =>
            (p.prNumber || '').toLowerCase().includes(q) ||
            (p.itemDescription || '').toLowerCase().includes(q)
        )
      : [];

  const searchableLabels = [
    canResidents && 'residents',
    canFrontline && 'clearances',
    canBlotter && 'blotter',
    canLupon && 'KP dockets',
    canBusinesses && 'businesses',
    canProcurement && 'PRs',
  ].filter(Boolean) as string[];
  const searchPlaceholder =
    searchableLabels.length > 0
      ? `Search ${searchableLabels.join(', ')}...`
      : 'Search accessible barangay records...';

  const totalResults =
    matchedResidents.length +
    matchedRequests.length +
    matchedBusinesses.length +
    matchedLupon.length +
    matchedBlotter.length +
    matchedPrs.length;

  return (
    <div
      onClick={() => setIsSearchOpen(false)}
      className="fixed inset-0 z-[85] bg-black/45 backdrop-blur-xs flex items-start justify-center pt-3 md:pt-16 px-3 md:px-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="p-3.5 md:p-4 border-b border-slate-100 flex items-center gap-2.5 md:gap-3 shrink-0">
          <Search className="w-5 h-5 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full text-sm text-slate-800 placeholder-slate-400 focus:outline-hidden"
          />
          <button
            type="button"
            onClick={() => setIsSearchOpen(false)}
            aria-label="Close global search"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 md:p-1 bg-slate-100 md:bg-transparent border border-slate-200 md:border-transparent text-slate-700 md:text-slate-400 hover:text-slate-600 rounded-xl md:rounded-lg hover:bg-slate-200/70 md:hover:bg-slate-100 text-xs font-bold shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4 md:w-5 md:h-5" />
            <span className="md:hidden">Close</span>
          </button>
        </div>

        <div className="flex-1 max-h-[60vh] overflow-y-auto p-4 space-y-4">
          {!q ? (
            <div className="text-center py-8 text-xs text-slate-400">
              Type at least 2 letters to search across all tenant records.
            </div>
          ) : totalResults === 0 ? (
            <div className="text-center py-8 text-xs text-slate-500">
              No records found matching &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <>
              {/* Residents */}
              {matchedResidents.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5" /> Residents ({matchedResidents.length})
                  </div>
                  <div className="space-y-1">
                    {matchedResidents.map((r) => (
                      <div
                        key={r.id}
                        onClick={() => {
                          setActiveModule('residents');
                          setIsSearchOpen(false);
                        }}
                        className="p-2.5 rounded-xl border border-slate-100 hover:border-blue-200 hover:bg-blue-50/40 cursor-pointer flex items-center justify-between transition-colors"
                      >
                        <div>
                          <div className="text-xs font-semibold text-[#233B63]">
                            {r.firstName} {r.lastName}
                            <span className="ml-2 font-mono text-[10px] text-slate-500">[{r.recordNumber}]</span>
                          </div>
                          <div className="text-[11px] text-slate-500">{r.purok} · {r.occupation}</div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Service Requests */}
              {matchedRequests.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" /> Clearances &amp; Certificates ({matchedRequests.length})
                  </div>
                  <div className="space-y-1">
                    {matchedRequests.map((req) => (
                      <div
                        key={req.id}
                        onClick={() => {
                          setActiveModule('frontline');
                          setIsSearchOpen(false);
                        }}
                        className="p-2.5 rounded-xl border border-slate-100 hover:border-blue-200 hover:bg-blue-50/40 cursor-pointer flex items-center justify-between transition-colors"
                      >
                        <div>
                          <div className="text-xs font-semibold text-[#233B63]">
                            {req.referenceNumber} · {req.applicantName}
                          </div>
                          <div className="text-[11px] text-slate-500">{req.purpose} · Status: {req.status}</div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Lupon Cases */}
              {matchedLupon.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Scale className="w-3.5 h-3.5" /> Lupon KP Cases ({matchedLupon.length})
                  </div>
                  <div className="space-y-1">
                    {matchedLupon.map((l) => (
                      <div
                        key={l.id}
                        onClick={() => {
                          setActiveModule('lupon');
                          setIsSearchOpen(false);
                        }}
                        className="p-2.5 rounded-xl border border-slate-100 hover:border-purple-200 hover:bg-purple-50/40 cursor-pointer flex items-center justify-between transition-colors"
                      >
                        <div>
                          <div className="text-xs font-semibold text-purple-950">
                            {l.docketNumber}: {l.complainantName} vs {l.respondentName}
                          </div>
                          <div className="text-[11px] text-slate-500">{l.disputeSubject} · Stage: {l.stage}</div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Blotter */}
              {matchedBlotter.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5" /> Blotter Incidents ({matchedBlotter.length})
                  </div>
                  <div className="space-y-1">
                    {matchedBlotter.map((b) => (
                      <div
                        key={b.id}
                        onClick={() => {
                          setActiveModule('blotter');
                          setIsSearchOpen(false);
                        }}
                        className="p-2.5 rounded-xl border border-slate-100 hover:border-rose-200 hover:bg-rose-50/40 cursor-pointer flex items-center justify-between transition-colors"
                      >
                        <div>
                          <div className="text-xs font-semibold text-rose-950">
                            {b.entryNumber}: {b.incidentType}
                          </div>
                          <div className="text-[11px] text-slate-500">{b.complainantName} vs {b.respondentName}</div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Businesses */}
              {matchedBusinesses.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Store className="w-3.5 h-3.5" /> Registered Businesses ({matchedBusinesses.length})
                  </div>
                  <div className="space-y-1">
                    {matchedBusinesses.map((biz) => (
                      <div
                        key={biz.id}
                        onClick={() => {
                          setActiveModule('businesses');
                          setIsSearchOpen(false);
                        }}
                        className="p-2.5 rounded-xl border border-slate-100 hover:border-teal-200 hover:bg-teal-50/40 cursor-pointer flex items-center justify-between transition-colors"
                      >
                        <div>
                          <div className="text-xs font-semibold text-[#233B63]">
                            {biz.businessName} [{biz.businessId}]
                          </div>
                          <div className="text-[11px] text-slate-500">{biz.ownerName} · {biz.lineOfBusiness}</div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Procurement */}
              {matchedPrs.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <ShoppingBag className="w-3.5 h-3.5" /> Purchase Requests ({matchedPrs.length})
                  </div>
                  <div className="space-y-1">
                    {matchedPrs.map((pr) => (
                      <div
                        key={pr.id}
                        onClick={() => {
                          setActiveModule('procurement');
                          setIsSearchOpen(false);
                        }}
                        className="p-2.5 rounded-xl border border-slate-100 hover:border-amber-200 hover:bg-amber-50/40 cursor-pointer flex items-center justify-between transition-colors"
                      >
                        <div>
                          <div className="text-xs font-semibold text-amber-950">
                            {pr.prNumber}: {pr.itemDescription}
                          </div>
                          <div className="text-[11px] text-slate-500">₱{pr.estimatedCost.toLocaleString()} · Status: {pr.status}</div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
          <span>Search scope: {currentTenant.name || 'Current Barangay'}</span>
          <span>Press ESC to close</span>
        </div>
      </div>
    </div>
  );
};
