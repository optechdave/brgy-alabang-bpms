import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Printer,
  FileDown,
  Check,
  ShieldCheck,
  QrCode,
  FileText,
  Building2,
  Loader2,
  ImagePlus,
  RotateCcw,
} from 'lucide-react';
import type { TenantBarangay, UserAccount } from '../../types/bpms.ts';
import { useBPMS } from '../../context/BPMSContext.tsx';
import {
  formatBarangayHeaderLines,
  formatPrintDate,
  resolveOfficialSignatories,
  sanitizePrintFilename,
} from '../../lib/printHelpers.ts';
import { isMobileClientDevice } from '../../lib/localDb.ts';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

const compressReportLogo = (file: File, maxWidth = 280, maxHeight = 280): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(e.target?.result as string);
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/png', 0.92));
      };
      img.onerror = reject;
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

const MODERN_COLOR_FN_REGEX = /(?:oklch|oklab|lab|lch|color-mix|color)\(/gi;

const createColorToRgbaConverter = () => {
  const cache = new Map<string, string>();
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const probe = document.createElement('span');
  probe.style.position = 'fixed';
  probe.style.left = '-9999px';
  probe.style.top = '-9999px';
  probe.style.visibility = 'hidden';
  probe.style.pointerEvents = 'none';
  document.body.appendChild(probe);

  const convert = (rawColor: string, fallback = 'rgba(0, 0, 0, 0)'): string => {
    const key = rawColor.trim();
    if (!key) return fallback;
    if (key === 'transparent') return 'rgba(0, 0, 0, 0)';
    if (/^(?:rgb|rgba|hsl|hsla)\(/i.test(key) && !MODERN_COLOR_FN_REGEX.test(key)) {
      MODERN_COLOR_FN_REGEX.lastIndex = 0;
      return key;
    }
    MODERN_COLOR_FN_REGEX.lastIndex = 0;
    const cached = cache.get(key);
    if (cached) return cached;

    try {
      probe.style.color = '';
      probe.style.color = key;
      const resolved = probe.style.color ? window.getComputedStyle(probe).color : '';
      const candidate = resolved || key;

      if (ctx) {
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = 'rgba(0, 0, 0, 0)';
        ctx.fillStyle = candidate;
        ctx.fillRect(0, 0, 1, 1);
        const pixel = ctx.getImageData(0, 0, 1, 1).data;
        const alpha = Number((pixel[3] / 255).toFixed(4));
        const rgba = `rgba(${pixel[0]}, ${pixel[1]}, ${pixel[2]}, ${alpha})`;
        cache.set(key, rgba);
        return rgba;
      }
    } catch {
      // Fall through to safe fallback
    }

    cache.set(key, fallback);
    return fallback;
  };

  const replaceModernColorFunctions = (cssText: string): string => {
    if (!MODERN_COLOR_FN_REGEX.test(cssText)) {
      MODERN_COLOR_FN_REGEX.lastIndex = 0;
      return cssText;
    }
    MODERN_COLOR_FN_REGEX.lastIndex = 0;

    let result = '';
    let cursor = 0;
    let match: RegExpExecArray | null;

    while ((match = MODERN_COLOR_FN_REGEX.exec(cssText)) !== null) {
      const startIdx = match.index;
      if (startIdx < cursor) continue;

      let depth = 0;
      let endIdx = -1;
      for (let i = startIdx + match[0].length - 1; i < cssText.length; i++) {
        const ch = cssText[i];
        if (ch === '(') depth++;
        else if (ch === ')') {
          depth--;
          if (depth === 0) {
            endIdx = i + 1;
            break;
          }
        }
      }

      if (endIdx === -1) break;

      result += cssText.slice(cursor, startIdx);
      const expr = cssText.slice(startIdx, endIdx);
      // Skip unresolved CSS custom properties inside raw stylesheet rules; inline computed colors already cover rendered nodes
      const replacement = expr.includes('var(') ? 'rgba(15, 23, 42, 0)' : convert(expr);
      result += replacement;
      cursor = endIdx;
      MODERN_COLOR_FN_REGEX.lastIndex = cursor;
    }

    result += cssText.slice(cursor);
    return result;
  };

  const cleanup = () => {
    if (probe.parentNode) {
      probe.parentNode.removeChild(probe);
    }
  };

  return { convert, replaceModernColorFunctions, cleanup };
};

const bakeSafePdfColorsForHtml2Canvas = (
  sourceRoot: HTMLElement,
  clonedDoc: Document,
  clonedRoot: HTMLElement
): void => {
  const { convert, replaceModernColorFunctions, cleanup } = createColorToRgbaConverter();
  try {
    // 1. Collect & sanitize all readable same-origin stylesheets (covers both dev <style> and prod Vite <link> bundles)
    const sanitizedCssBlocks: string[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        const rules = sheet.cssRules;
        if (!rules) continue;
        const sheetText = Array.from(rules)
          .map((rule) => rule.cssText)
          .join('\n');
        sanitizedCssBlocks.push(replaceModernColorFunctions(sheetText));
      } catch {
        // Cross-origin stylesheet (e.g. Google Fonts) — keep untouched
      }
    }

    if (sanitizedCssBlocks.length > 0) {
      clonedDoc.querySelectorAll('style').forEach((node) => node.remove());
      clonedDoc.querySelectorAll('link[rel="stylesheet"]').forEach((linkEl) => {
        const href = linkEl.getAttribute('href') || '';
        const isExternalFont = /^https?:\/\/fonts\.googleapis\.com/i.test(href);
        if (!isExternalFont) {
          linkEl.remove();
        }
      });

      const safeStyle = clonedDoc.createElement('style');
      safeStyle.textContent = sanitizedCssBlocks.join('\n');
      clonedDoc.head.appendChild(safeStyle);
    }

    // 2. Bake exact computed rgba() colors onto every rendered element inside the printable sheet
    const origElements: Element[] = [sourceRoot, ...Array.from(sourceRoot.querySelectorAll('*'))];
    const clonedElements: Element[] = [clonedRoot, ...Array.from(clonedRoot.querySelectorAll('*'))];
    const count = Math.min(origElements.length, clonedElements.length);

    for (let i = 0; i < count; i++) {
      const orig = origElements[i];
      const clone = clonedElements[i] as HTMLElement | SVGElement;
      const computed = window.getComputedStyle(orig);
      const style = clone.style;
      if (!style) continue;

      style.color = convert(computed.color, 'rgb(15, 23, 42)');
      style.backgroundColor = convert(computed.backgroundColor, 'rgba(0, 0, 0, 0)');
      style.borderTopColor = convert(computed.borderTopColor, 'rgba(0, 0, 0, 0)');
      style.borderRightColor = convert(computed.borderRightColor, 'rgba(0, 0, 0, 0)');
      style.borderBottomColor = convert(computed.borderBottomColor, 'rgba(0, 0, 0, 0)');
      style.borderLeftColor = convert(computed.borderLeftColor, 'rgba(0, 0, 0, 0)');
      style.outlineColor = convert(computed.outlineColor, 'rgba(0, 0, 0, 0)');
      style.textDecorationColor = convert(computed.textDecorationColor, 'rgb(15, 23, 42)');
      style.boxShadow = 'none';

      if (computed.backgroundImage && computed.backgroundImage !== 'none' && MODERN_COLOR_FN_REGEX.test(computed.backgroundImage)) {
        MODERN_COLOR_FN_REGEX.lastIndex = 0;
        style.backgroundImage = replaceModernColorFunctions(computed.backgroundImage);
      } else {
        MODERN_COLOR_FN_REGEX.lastIndex = 0;
      }

      if (orig instanceof SVGElement) {
        if (computed.fill && computed.fill !== 'none') {
          style.fill = convert(computed.fill, 'rgb(15, 23, 42)');
        }
        if (computed.stroke && computed.stroke !== 'none') {
          style.stroke = convert(computed.stroke, 'rgb(15, 23, 42)');
        }
      }
    }
  } finally {
    cleanup();
  }
};

export interface SignatoryInfo {
  name: string;
  designation: string;
}

export interface ReportPrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  reportCode?: string;
  period?: string;
  tenant: TenantBarangay;
  allUsers?: UserAccount[];
  currentUser?: UserAccount;
  initialOrientation?: 'portrait' | 'landscape';
  preparedBy?: SignatoryInfo;
  certifiedBy?: SignatoryInfo;
  approvedBy?: SignatoryInfo;
  children: React.ReactNode;
  verificationToken?: string;
}

export const ReportPrintPreviewModal: React.FC<ReportPrintPreviewModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  reportCode,
  period,
  tenant,
  allUsers = [],
  currentUser,
  initialOrientation = 'portrait',
  preparedBy,
  certifiedBy,
  approvedBy,
  children,
  verificationToken,
}) => {
  const { updateTenant, canEditSettings, currentTenant } = useBPMS();
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(initialOrientation);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const rightLogoInputRef = useRef<HTMLInputElement>(null);
  const isMobileBlocked = isMobileClientDevice();

  const activeSecondaryLogo =
    currentTenant?.id === tenant.id
      ? currentTenant.secondaryLogoUrl || ''
      : tenant.secondaryLogoUrl || '';

  const handleRightLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canEditSettings) return;
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressReportLogo(file, 280, 280);
      updateTenant(tenant.id, { secondaryLogoUrl: compressed });
    } catch (err) {
      console.error('Failed to process right header logo:', err);
    }
  };

  const handleResetRightLogo = () => {
    if (!canEditSettings) return;
    updateTenant(tenant.id, { secondaryLogoUrl: '' });
  };

  // Sync orientation whenever initialOrientation changes
  useEffect(() => {
    if (initialOrientation) {
      setOrientation(initialOrientation);
    }
  }, [initialOrientation, isOpen]);

  // Hide main #root app shell during window.print() so ONLY this official sheet prints
  useEffect(() => {
    if (!isOpen || isMobileBlocked || typeof document === 'undefined') return;
    document.body.classList.add('bpms-print-modal-open');
    return () => {
      document.body.classList.remove('bpms-print-modal-open');
    };
  }, [isOpen, isMobileBlocked]);

  const header = useMemo(() => formatBarangayHeaderLines(tenant), [tenant]);
  const resolvedSignatories = useMemo(
    () => resolveOfficialSignatories(tenant, allUsers, currentUser),
    [tenant, allUsers, currentUser]
  );

  // Stable tracking token for the lifetime of this preview session
  const token = useMemo(() => {
    if (verificationToken?.trim()) return verificationToken.trim();
    const postal = (tenant.postalCode || String(header.fiscalYear)).replace(/\s+/g, '');
    const suffix = Math.floor(100000 + Math.random() * 900000);
    return `BPMS-${postal}-${suffix}`;
  }, [verificationToken, tenant.postalCode, header.fiscalYear, isOpen]);

  if (!isOpen || isMobileBlocked) return null;

  const finalPreparedBy: SignatoryInfo = {
    name: preparedBy?.name?.trim() || resolvedSignatories.barangaySecretary.name,
    designation: preparedBy?.designation?.trim() || 'Barangay Secretary / Records Custodian',
  };

  const finalCertifiedBy: SignatoryInfo = {
    name: certifiedBy?.name?.trim() || resolvedSignatories.barangayTreasurer.name,
    designation: certifiedBy?.designation?.trim() || 'Barangay Treasurer / Disbursing Officer',
  };

  const finalApprovedBy: SignatoryInfo = {
    name: approvedBy?.name?.trim() || resolvedSignatories.punongBarangay.name,
    designation: approvedBy?.designation?.trim() || 'Punong Barangay / LGU Chief Executive',
  };

  const currentDateFormatted = formatPrintDate(new Date());
  const effectiveReportCode = reportCode?.trim() || `REPORT-ST-${header.fiscalYear}`;
  const effectivePeriod = period?.trim() || `Annual FY ${header.fiscalYear}`;

  // Universal dynamic print style injection for exact orientation
  const applyOrientationStyle = (targetOrientation: 'portrait' | 'landscape') => {
    const safeOrientation = targetOrientation === 'landscape' ? 'landscape' : 'portrait';
    let styleTag = document.getElementById('bpms-print-page-orientation') as HTMLStyleElement | null;
    if (!styleTag) {
      styleTag = document.createElement('style');
      styleTag.id = 'bpms-print-page-orientation';
      document.head.appendChild(styleTag);
    }
    styleTag.textContent = `@media print { @page { size: A4 ${safeOrientation}; margin: 0.5in; } }`;
  };

  // Action: Send to Printer
  const handleSendToPrinter = () => {
    applyOrientationStyle(orientation);
    const prevTitle = document.title;
    document.title = `${header.barangayName} - ${title}`;
    window.print();
    setTimeout(() => {
      document.title = prevTitle;
    }, 1000);
  };

  // Action: Save as PDF (Direct download with clean fallback to browser Save-as-PDF)
  const handleSavePdf = async () => {
    const printElement = document.getElementById('printable-report-sheet');
    if (!printElement) return;

    const sanitizedTitle = `${sanitizePrintFilename(header.barangayName)}_${sanitizePrintFilename(title)}_${new Date().toISOString().split('T')[0]}.pdf`;

    try {
      setIsGeneratingPdf(true);
      const canvas = await html2canvas(printElement, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
        onclone: (clonedDoc, clonedEl) => {
          bakeSafePdfColorsForHtml2Canvas(printElement, clonedDoc, clonedEl);
        },
      });

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: orientation === 'landscape' ? 'l' : 'p',
        unit: 'in',
        format: 'a4',
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      const margin = 0.5;
      const usableWidth = pdfWidth - margin * 2;
      const imgWidth = usableWidth;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;

      let heightLeft = imgHeight;
      let position = margin;

      pdf.addImage(imgData, 'PNG', margin, position, imgWidth, imgHeight);
      heightLeft -= pdfHeight - margin * 2;

      while (heightLeft > 0.05) {
        position = heightLeft - imgHeight + margin;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', margin, position, imgWidth, imgHeight);
        heightLeft -= pdfHeight - margin * 2;
      }

      pdf.save(sanitizedTitle);
    } catch (error) {
      console.error('Direct PDF export failed, falling back to browser print dialog:', error);
      handleSendToPrinter();
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const modalContent = (
    <div className="fixed inset-0 z-[90] bg-slate-950/80 backdrop-blur-xs flex flex-col justify-between overflow-hidden animate-in fade-in duration-200 print-modal-backdrop">
      {/* TOP STUDIO TOOLBAR (Never printed) */}
      <header className="bg-slate-900 border-b border-slate-800 text-white px-4 py-3 shrink-0 flex flex-wrap items-center justify-between gap-3 no-print z-10 shadow-lg">
        {/* Left: Document Info + Mobile-only top-right Close button */}
        <div className="flex items-center justify-between gap-3 w-full md:w-auto">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-600/30 border border-blue-500/40 flex items-center justify-center text-blue-400 shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-white uppercase tracking-wider truncate">Official Print Preview</span>
                <span className="text-slate-500 hidden sm:inline">·</span>
                <span className="text-[11px] text-blue-400 font-mono font-medium hidden sm:inline">{effectiveReportCode}</span>
              </div>
              <h2 className="text-xs sm:text-sm font-semibold text-slate-200 line-clamp-1">
                {title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close print preview"
            className="md:hidden inline-flex items-center gap-1 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold border border-slate-600 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Close</span>
          </button>
        </div>

        {/* Center: Orientation Selection (Portrait / Landscape) */}
        <div className="flex items-center bg-slate-800/90 p-1 rounded-xl border border-slate-700/80 text-xs">
          <span className="text-[10px] text-slate-400 uppercase font-bold px-2 hidden sm:inline">
            Orientation:
          </span>
          <button
            type="button"
            onClick={() => setOrientation('portrait')}
            className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              orientation === 'portrait'
                ? 'bg-blue-600 text-white shadow-xs font-bold'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
            }`}
            title="Portrait layout (Vertical A4)"
          >
            <div className="w-3 h-4 border-2 border-current rounded-2xs"></div>
            <span>Portrait</span>
            {orientation === 'portrait' && <Check className="w-3 h-3 ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={() => setOrientation('landscape')}
            className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              orientation === 'landscape'
                ? 'bg-blue-600 text-white shadow-xs font-bold'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
            }`}
            title="Landscape layout (Horizontal A4)"
          >
            <div className="w-4 h-3 border-2 border-current rounded-2xs"></div>
            <span>Landscape</span>
            {orientation === 'landscape' && <Check className="w-3 h-3 ml-0.5" />}
          </button>
        </div>

        {/* Right Action Buttons: Right Logo, Cancel, Save as PDF, Send to Printer */}
        <div className="flex items-center gap-2 flex-wrap justify-end">
          {canEditSettings && (
            <div className="flex items-center gap-1">
              <input
                ref={rightLogoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={(e) => void handleRightLogoUpload(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => rightLogoInputRef.current?.click()}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-semibold border border-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                title="Replace right report header logo (e.g., Province or City seal)"
              >
                <ImagePlus className="w-3.5 h-3.5 text-blue-400" />
                <span>{activeSecondaryLogo ? 'Change Right Logo' : 'Set Right Logo'}</span>
              </button>
              {activeSecondaryLogo && (
                <button
                  type="button"
                  onClick={handleResetRightLogo}
                  className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl border border-slate-700 transition-colors cursor-pointer"
                  title="Reset right logo to default Official shield"
                  aria-label="Reset right logo to default Official shield"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-semibold border border-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5 text-slate-400" />
            <span>Cancel</span>
          </button>

          <button
            type="button"
            disabled={isGeneratingPdf}
            onClick={handleSavePdf}
            className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
            title="Download this document as a clean PDF file"
          >
            {isGeneratingPdf ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileDown className="w-3.5 h-3.5" />
            )}
            <span>{isGeneratingPdf ? 'Generating PDF...' : 'Save as PDF'}</span>
          </button>

          <button
            type="button"
            onClick={handleSendToPrinter}
            className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
            title="Send document directly to your connected printer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Send to Printer</span>
          </button>
        </div>
      </header>

      {/* DOCUMENT PREVIEW WORKSPACE */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-8 flex justify-center bg-slate-900/60 print-modal-workspace">
        {/* PHYSICAL PAPER SHEET CONTAINER */}
        <div
          id="printable-report-sheet"
          className={`bg-white text-slate-900 shadow-2xl rounded-xs transition-all duration-200 print-paper-sheet flex flex-col justify-between ${
            orientation === 'landscape'
              ? 'w-full max-w-[1120px] min-h-[794px] p-8 sm:p-12'
              : 'w-full max-w-[816px] min-h-[1056px] p-8 sm:p-12'
          }`}
          style={{ boxSizing: 'border-box' }}
        >
          <div>
            {/* SHEET HEADER: Official Philippine Barangay Letterhead */}
            <div className="border-b-2 border-slate-900 pb-5 mb-6">
              <div className="flex items-center justify-between gap-4 sm:gap-6">
                {/* Left Seal: Barangay Official Seal */}
                <div className="w-28 h-28 sm:w-32 sm:h-32 shrink-0 flex items-center justify-center">
                  {tenant.logoUrl ? (
                    <img
                      src={tenant.logoUrl}
                      alt={`${header.barangayName} Official Seal`}
                      className="w-28 h-28 sm:w-32 sm:h-32 object-contain"
                    />
                  ) : (
                    <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full border-2 border-[#233B63] flex flex-col items-center justify-center font-bold text-xs text-[#233B63] p-2 text-center">
                      <Building2 className="w-8 h-8 mb-1" />
                      <span>LGU SEAL</span>
                    </div>
                  )}
                </div>

                {/* Center Official Letterhead Text */}
                <div className="flex-1 text-center">
                  <div className="text-[11px] uppercase font-serif tracking-widest text-slate-600 font-bold">
                    {header.republicLine}
                  </div>
                  {header.locationLine && (
                    <div className="text-[11px] uppercase font-serif text-slate-700 font-semibold">
                      {header.locationLine}
                    </div>
                  )}
                  {header.lguLine && (
                    <div className="text-[12px] uppercase font-serif text-slate-800 font-bold">
                      {header.lguLine}
                    </div>
                  )}
                  <h1 className="text-base sm:text-lg font-serif font-black uppercase tracking-wider text-[#233B63] mt-0.5">
                    {header.barangayName}
                  </h1>
                  <div className="text-[11px] font-serif font-bold uppercase tracking-wide text-slate-700">
                    Office of the Punong Barangay
                  </div>
                  {header.contactLine && (
                    <div className="text-[10px] font-sans font-medium text-slate-600 mt-0.5">
                      {header.contactLine}
                    </div>
                  )}
                </div>

                {/* Right Seal: Provincial / City Official Seal (or Default Verification Emblem) */}
                <div
                  onClick={() => {
                    if (canEditSettings) {
                      rightLogoInputRef.current?.click();
                    }
                  }}
                  title={
                    canEditSettings
                      ? 'Click to replace right header logo (e.g., Province or City seal)'
                      : undefined
                  }
                  className={`w-28 h-28 sm:w-32 sm:h-32 shrink-0 flex items-center justify-center rounded-xl transition-opacity ${
                    canEditSettings ? 'cursor-pointer hover:opacity-80' : ''
                  }`}
                >
                  {activeSecondaryLogo ? (
                    <img
                      src={activeSecondaryLogo}
                      alt={`${tenant.province || 'Provincial / City'} Official Seal`}
                      className="w-28 h-28 sm:w-32 sm:h-32 object-contain"
                    />
                  ) : (
                    <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full border-2 border-slate-300 flex flex-col items-center justify-center p-2 bg-slate-50/60 text-slate-600">
                      <ShieldCheck className="w-9 h-9 text-blue-700" />
                      <span className="text-[10px] font-bold uppercase tracking-tighter mt-1">OFFICIAL</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Formal Report Title Banner */}
              <div className="mt-5 pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider block font-mono">
                    {reportCode ? `STATUTORY RETURN REF: ${effectiveReportCode}` : 'OFFICIAL STATUTORY RECORD'}
                  </span>
                  <h2 className="text-base sm:text-lg font-serif font-black uppercase text-slate-900 mt-0.5 tracking-tight">
                    {title}
                  </h2>
                  {subtitle && (
                    <p className="text-xs text-slate-600 font-medium mt-0.5">
                      {subtitle}
                    </p>
                  )}
                </div>

                <div className="text-left sm:text-right text-[11px] text-slate-600 shrink-0 font-mono">
                  <div><strong>Coverage / Period:</strong> {effectivePeriod}</div>
                  <div><strong>Date Generated:</strong> {currentDateFormatted}</div>
                </div>
              </div>
            </div>

            {/* SHEET BODY CONTENT (Passed by caller) */}
            <div className="flex-1 text-xs text-slate-800 space-y-4 print-document-body">
              {children}
            </div>
          </div>

          {/* SHEET FOOTER: Official Signatory Block & Verification Stamp */}
          <div className="mt-8 pt-6 border-t-2 border-slate-900 page-break-inside-avoid">
            {/* 3-Column Signatory Block (stays 3 columns in print) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-6 text-xs text-slate-800 pt-2">
              {/* Prepared By */}
              <div>
                <span className="text-[10px] text-slate-500 uppercase font-semibold block mb-8">
                  Prepared &amp; Consolidated by:
                </span>
                <div className="font-bold text-slate-900 uppercase border-t border-slate-400 pt-1">
                  {finalPreparedBy.name}
                </div>
                <div className="text-[11px] text-slate-600">
                  {finalPreparedBy.designation}
                </div>
              </div>

              {/* Certified By */}
              <div>
                <span className="text-[10px] text-slate-500 uppercase font-semibold block mb-8">
                  Certified Correct / Audited by:
                </span>
                <div className="font-bold text-slate-900 uppercase border-t border-slate-400 pt-1">
                  {finalCertifiedBy.name}
                </div>
                <div className="text-[11px] text-slate-600">
                  {finalCertifiedBy.designation}
                </div>
              </div>

              {/* Approved By */}
              <div>
                <span className="text-[10px] text-slate-500 uppercase font-semibold block mb-8">
                  Approved &amp; Attested by:
                </span>
                <div className="font-bold text-[#233B63] uppercase border-t border-slate-400 pt-1">
                  {finalApprovedBy.name}
                </div>
                <div className="text-[11px] text-slate-700 font-semibold">
                  {finalApprovedBy.designation}
                </div>
              </div>
            </div>

            {/* Bottom Meta & Security Validation Token */}
            <div className="mt-6 pt-3 border-t border-slate-200 flex flex-col sm:flex-row print:flex-row items-center justify-between gap-3 text-[10px] text-slate-500">
              <div className="flex items-center gap-2">
                <QrCode className="w-4 h-4 text-slate-600 shrink-0" />
                <span>
                  Doc Tracking Token: <strong className="font-mono text-slate-700">{token}</strong> · Official Barangay Record
                </span>
              </div>
              <div className="text-center sm:text-right font-mono">
                {header.barangayName}
                {header.lguLine ? ` · ${header.lguLine}` : ''}
                {tenant.province ? `, ${tenant.province}` : ''}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
