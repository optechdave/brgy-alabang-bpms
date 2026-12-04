import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Search, X, ChevronDown, Check } from 'lucide-react';
import { Resident } from '../../types/bpms.ts';

interface ResidentSearchSelectProps {
  residents: Resident[];
  value: string;
  onChange: (residentId: string) => void;
  placeholder?: string;
  required?: boolean;
  maxVisibleResults?: number;
  className?: string;
}

const formatResidentLabel = (r: Resident) =>
  `${r.lastName}, ${r.firstName} (${r.recordNumber}) · ${r.purok}`;

export const ResidentSearchSelect: React.FC<ResidentSearchSelectProps> = ({
  residents,
  value,
  onChange,
  placeholder = 'Type resident name, RBI #, or purok to search...',
  required = false,
  maxVisibleResults = 50,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selectedResident = useMemo(
    () => residents.find((r) => r.id === value) || null,
    [residents, value]
  );

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  // Precompute normalized search strings once per residents update for instant filtering even with 1,000+ records
  const indexedResidents = useMemo(
    () =>
      residents.map((r) => ({
        resident: r,
        lastLower: (r.lastName || '').toLowerCase(),
        firstLower: (r.firstName || '').toLowerCase(),
        recLower: (r.recordNumber || '').toLowerCase(),
        searchText: `${r.lastName || ''} ${r.firstName || ''} ${r.middleName || ''} ${r.firstName || ''} ${r.lastName || ''} ${r.recordNumber || ''} ${r.purok || ''} ${r.streetAddress || ''}`.toLowerCase(),
      })),
    [residents]
  );

  const { visibleMatches, totalMatches } = useMemo(() => {
    const trimmed = isTyping ? query.trim().toLowerCase() : '';
    if (!trimmed) {
      return {
        visibleMatches: residents.slice(0, maxVisibleResults),
        totalMatches: residents.length,
      };
    }

    const tokens = trimmed.split(/\s+/).filter(Boolean);
    const exactPrefix: Resident[] = [];
    const partial: Resident[] = [];

    for (let i = 0; i < indexedResidents.length; i++) {
      const item = indexedResidents[i];
      let allMatch = true;
      for (let t = 0; t < tokens.length; t++) {
        if (!item.searchText.includes(tokens[t])) {
          allMatch = false;
          break;
        }
      }
      if (!allMatch) continue;

      if (
        item.lastLower.startsWith(tokens[0]) ||
        item.firstLower.startsWith(tokens[0]) ||
        item.recLower.includes(trimmed)
      ) {
        exactPrefix.push(item.resident);
      } else {
        partial.push(item.resident);
      }
    }

    const combined = exactPrefix.concat(partial);
    return {
      visibleMatches: combined.slice(0, maxVisibleResults),
      totalMatches: combined.length,
    };
  }, [indexedResidents, residents, isTyping, query, maxVisibleResults]);

  // Close dropdown on outside click/tap
  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setIsTyping(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [isOpen]);

  // Reset highlighted index when filtered list changes
  useEffect(() => {
    setHighlightedIndex(0);
  }, [query, isOpen]);

  // Keep keyboard-highlighted item scrolled into view
  useEffect(() => {
    if (!isOpen || !listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(`[data-option-idx="${highlightedIndex}"]`);
    if (el) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightedIndex, isOpen]);

  const handleSelect = (r: Resident) => {
    onChange(r.id);
    setQuery('');
    setIsTyping(false);
    setIsOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
    setQuery('');
    setIsTyping(true);
    setIsOpen(true);
    inputRef.current?.focus();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextVal = e.target.value;
    setQuery(nextVal);
    setIsTyping(true);
    setIsOpen(true);
    if (value) {
      onChange('');
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsOpen(true);
    if (selectedResident && !isTyping) {
      e.currentTarget.select();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      setIsOpen(true);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (visibleMatches.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % visibleMatches.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (visibleMatches.length > 0) {
        setHighlightedIndex((prev) => (prev - 1 + visibleMatches.length) % visibleMatches.length);
      }
    } else if (e.key === 'Enter' && isOpen) {
      e.preventDefault();
      if (visibleMatches[highlightedIndex]) {
        handleSelect(visibleMatches[highlightedIndex]);
      }
    } else if (e.key === 'Escape') {
      if (isOpen) {
        e.preventDefault();
        setIsOpen(false);
        setIsTyping(false);
        setQuery('');
      }
    }
  };

  const displayValue = isTyping
    ? query
    : selectedResident
    ? formatResidentLabel(selectedResident)
    : '';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Hidden input to participate cleanly in native HTML required form validation */}
      {required && (
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value}
          onChange={() => {}}
          className="sr-only"
        />
      )}

      <div className="relative flex items-center">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          autoComplete="off"
          value={displayValue}
          onChange={handleInputChange}
          onFocus={handleFocus}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full pl-8 pr-14 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 transition-colors"
        />
        <div className="absolute right-2 flex items-center gap-0.5">
          {(value || query) && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleClear}
              aria-label="Clear resident search"
              className="p-1 text-slate-400 hover:text-slate-600 rounded-md cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (isOpen) {
                setIsOpen(false);
                setIsTyping(false);
                setQuery('');
              } else {
                setIsOpen(true);
                inputRef.current?.focus();
              }
            }}
            aria-label="Toggle resident list"
            className="p-1 text-slate-400 hover:text-slate-600 rounded-md cursor-pointer"
          >
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      </div>

      {/* Live Searchable Dropdown */}
      {isOpen && (
        <div className="absolute left-0 right-0 mt-1 z-40 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden animate-in fade-in slide-in-from-top-1 duration-100">
          <div className="px-3 py-1.5 bg-[#F4F7FB] border-b border-slate-100 flex items-center justify-between text-[10px] font-semibold text-slate-500">
            <span>
              {totalMatches === 0
                ? 'No matching residents'
                : totalMatches > maxVisibleResults
                ? `Showing ${visibleMatches.length} of ${totalMatches.toLocaleString()} matches — keep typing to narrow`
                : `${totalMatches.toLocaleString()} resident${totalMatches === 1 ? '' : 's'} available`}
            </span>
            <span className="hidden sm:inline text-slate-400">↑↓ navigate · Enter select</span>
          </div>

          <div ref={listRef} role="listbox" className="max-h-56 overflow-y-auto divide-y divide-slate-100">
            {visibleMatches.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                No resident matched &ldquo;{query}&rdquo;. Try searching by surname, first name, RBI #, or purok.
              </div>
            ) : (
              visibleMatches.map((r, idx) => {
                const isSelected = r.id === value;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <button
                    key={r.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-option-idx={idx}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => handleSelect(r)}
                    className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50 text-[#233B63]'
                        : isHighlighted
                        ? 'bg-slate-50 text-slate-900'
                        : 'bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-[#233B63] truncate">
                          {r.lastName}, {r.firstName}
                          {r.middleName ? ` ${r.middleName.charAt(0)}.` : ''}
                        </span>
                        <span className="font-mono text-[10px] font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">
                          {r.recordNumber}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {r.purok} · {r.streetAddress}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {r.isFirstTimeJobseeker && (
                        <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200 text-[9px] font-bold">
                          FTJS
                        </span>
                      )}
                      {r.is4PsBeneficiary && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[9px] font-bold">
                          4Ps
                        </span>
                      )}
                      {r.isSeniorCitizen && (
                        <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200 text-[9px] font-bold">
                          Senior
                        </span>
                      )}
                      {r.isPWD && (
                        <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[9px] font-bold">
                          PWD
                        </span>
                      )}
                      {isSelected && <Check className="w-4 h-4 text-blue-600 ml-0.5 shrink-0" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
