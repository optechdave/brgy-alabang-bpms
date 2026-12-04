import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, Printer, ShieldCheck, QrCode, FileDown, Check, Building2 } from 'lucide-react';
import type { ServiceRequest, TenantBarangay, UserAccount } from '../../types/bpms.ts';
import {
  formatBarangayHeaderLines,
  formatPesoAmount,
  formatPrintDate,
  resolveOfficialSignatories,
  sanitizePrintFilename,
} from '../../lib/printHelpers.ts';
import { isMobileClientDevice } from '../../lib/localDb.ts';

interface PrintDocumentModalProps {
  request: ServiceRequest;
  tenant: TenantBarangay;
  allUsers?: UserAccount[];
  onClose: () => void;
}

export const PrintDocumentModal: React.FC<PrintDocumentModalProps> = ({
  request,
  tenant,
  allUsers = [],
  onClose,
}) => {
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const isMobileBlocked = isMobileClientDevice();

  // Hide main #root app shell during window.print() so ONLY this certificate prints
  useEffect(() => {
    if (isMobileBlocked || typeof document === 'undefined') return;
    document.body.classList.add('bpms-print-modal-open');
    return () => {
      document.body.classList.remove('bpms-print-modal-open');
    };
  }, [isMobileBlocked]);

  const header = useMemo(() => formatBarangayHeaderLines(tenant), [tenant]);
  const signatories = useMemo(
    () => resolveOfficialSignatories(tenant, allUsers),
    [tenant, allUsers]
  );

  if (isMobileBlocked) return null;

  const getDocumentTitle = () => {
    switch (request.certificateType) {
      case 'barangay_clearance':
        return 'BARANGAY CLEARANCE';
      case 'certificate_of_indigency':
        return 'CERTIFICATE OF INDIGENCY';
      case 'certificate_of_residency':
        return 'CERTIFICATE OF RESIDENCY';
      case 'first_time_jobseeker':
        return 'FIRST TIME JOBSEEKER CERTIFICATION';
      case 'business_clearance':
        return 'BARANGAY BUSINESS CLEARANCE';
      case 'barangay_endorsement':
        return 'BARANGAY ENDORSEMENT';
      case 'good_moral':
        return 'CERTIFICATE OF GOOD MORAL CHARACTER';
      default:
        return 'BARANGAY CERTIFICATION';
    }
  };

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

  const handleSendToPrinter = () => {
    applyOrientationStyle(orientation);
    const prevTitle = document.title;
    document.title = `${header.barangayName} - ${getDocumentTitle()} (${request.referenceNumber})`;
    window.print();
    setTimeout(() => {
      document.title = prevTitle;
    }, 1000);
  };

  const handleSavePdf = () => {
    applyOrientationStyle(orientation);
    const sanitizedTitle = `${sanitizePrintFilename(header.barangayName)}_${sanitizePrintFilename(getDocumentTitle())}_${sanitizePrintFilename(request.referenceNumber)}`;
    const originalTitle = document.title;
    document.title = sanitizedTitle;
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.title = originalTitle;
      }, 1500);
    }, 100);
  };

  const issuedDateRaw = request.dateIssued || request.dateRequested;
  const issuedDateFormatted = formatPrintDate(issuedDateRaw);
  const fullJurisdiction = [header.barangayName, header.lguLine, tenant.province]
    .filter(Boolean)
    .join(', ');

  // Always show the live configured Punong Barangay under "Punong Barangay" so outdated
  // names or non-captain processors are never mislabeled as Punong Barangay.
  const punongBarangayName = signatories.punongBarangay.name;
  const secretaryName = signatories.barangaySecretary.name;
  const cashierDisplay = request.cashierName?.trim() || signatories.barangayTreasurer.name;

  // If approvedBy was recorded as a distinct official (e.g. Secretary/OIC), note them accurately
  const recordedApprover = request.approvedBy?.trim();
  const normalizedCaptain = punongBarangayName.trim().toLowerCase();
  const showDistinctVerifier =
    Boolean(recordedApprover) &&
    recordedApprover!.toLowerCase() !== normalizedCaptain &&
    recordedApprover!.toLowerCase() !== secretaryName.trim().toLowerCase();

  const modalContent = (
    <div className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto print-modal-backdrop">
      <div
        className={`bg-white rounded-2xl shadow-2xl border border-slate-200 w-full transition-all duration-200 max-h-[94dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 print-modal-shell ${
          orientation === 'landscape' ? 'max-w-5xl' : 'max-w-3xl'
        }`}
      >
        {/* Actions bar (hidden in print) */}
        <div className="p-3 border-b border-slate-200 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 no-print shrink-0 shadow-xs">
          <div className="flex items-center justify-between gap-2.5 w-full md:w-auto">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-400 shrink-0">
                <Printer className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-white uppercase tracking-wider block truncate">Official Document Print Preview</span>
                <span className="text-[10px] text-slate-400 font-mono">{request.referenceNumber}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close print preview"
              className="md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold border border-slate-600 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </div>

          {/* Center: Orientation Selection */}
          <div className="flex items-center bg-slate-800 p-1 rounded-xl border border-slate-700 text-xs">
            <span className="text-[10px] text-slate-400 uppercase font-bold px-2 hidden sm:inline">
              Orientation:
            </span>
            <button
              type="button"
              onClick={() => setOrientation('portrait')}
              className={`px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                orientation === 'portrait'
                  ? 'bg-blue-600 text-white shadow-xs font-bold'
                  : 'text-slate-300 hover:text-white hover:bg-slate-700'
              }`}
              title="Portrait layout (Vertical)"
            >
              <div className="w-2.5 h-3.5 border border-current rounded-2xs"></div>
              <span>Portrait</span>
              {orientation === 'portrait' && <Check className="w-3 h-3" />}
            </button>

            <button
              type="button"
              onClick={() => setOrientation('landscape')}
              className={`px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                orientation === 'landscape'
                  ? 'bg-blue-600 text-white shadow-xs font-bold'
                  : 'text-slate-300 hover:text-white hover:bg-slate-700'
              }`}
              title="Landscape layout (Horizontal)"
            >
              <div className="w-3.5 h-2.5 border border-current rounded-2xs"></div>
              <span>Landscape</span>
              {orientation === 'landscape' && <Check className="w-3 h-3" />}
            </button>
          </div>

          {/* Right Action Buttons: Cancel, Save as PDF, Send to Printer */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-semibold border border-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5 text-slate-400" />
              <span>Cancel</span>
            </button>

            <button
              type="button"
              onClick={handleSavePdf}
              className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
              title="Save this certificate as PDF file"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Save as PDF</span>
            </button>

            <button
              type="button"
              onClick={handleSendToPrinter}
              className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
              title="Send directly to printer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Send to Printer</span>
            </button>
          </div>
        </div>

        {/* Printable Document Sheet */}
        <div className="flex-1 overflow-y-auto p-8 sm:p-12 bg-white print-document text-slate-900 select-text">
          {/* Header & Seals */}
          <div className="flex items-center justify-between border-b-2 border-slate-900 pb-5 gap-4 sm:gap-6">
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
                  <span>SEAL</span>
                </div>
              )}
            </div>

            <div className="flex-1 text-center">
              <div className="text-[11px] uppercase font-serif tracking-widest text-slate-700 font-bold">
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
              <div className="text-base sm:text-lg font-serif font-black uppercase tracking-wider text-[#233B63] mt-0.5">
                {header.barangayName}
              </div>
              <h1 className="text-xs sm:text-sm font-serif font-extrabold uppercase tracking-wider text-slate-900 mt-0.5">
                OFFICE OF THE PUNONG BARANGAY
              </h1>
              {header.contactLine && (
                <div className="text-[10px] text-slate-600 font-sans mt-0.5">
                  {header.contactLine}
                </div>
              )}
            </div>

            <div className="w-28 h-28 sm:w-32 sm:h-32 shrink-0 flex items-center justify-center">
              {tenant.secondaryLogoUrl ? (
                <img
                  src={tenant.secondaryLogoUrl}
                  alt={`${tenant.province || 'Provincial / City'} Official Seal`}
                  className="w-28 h-28 sm:w-32 sm:h-32 object-contain"
                />
              ) : (
                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full border-2 border-slate-300 flex flex-col items-center justify-center p-2 bg-slate-50/50 text-slate-600">
                  <ShieldCheck className="w-9 h-9 text-blue-700" />
                  <span className="text-[10px] font-bold uppercase tracking-tighter mt-1">OFFICIAL</span>
                </div>
              )}
            </div>
          </div>

          {/* Reference & Date */}
          <div className="flex justify-between items-center mt-6 text-xs font-sans">
            <div>
              <span className="text-slate-500">Document Ref No: </span>
              <strong className="font-mono text-slate-900">{request.referenceNumber}</strong>
            </div>
            <div>
              <span className="text-slate-500">Date Issued: </span>
              <strong className="text-slate-900">{issuedDateFormatted}</strong>
            </div>
          </div>

          {/* Document Title */}
          <div className="text-center my-8">
            <h2 className="text-xl sm:text-2xl font-serif font-extrabold uppercase tracking-widest text-slate-900 underline decoration-2 underline-offset-8">
              {getDocumentTitle()}
            </h2>
          </div>

          {/* Body Content */}
          <div className="space-y-4 text-justify font-serif text-sm leading-relaxed text-slate-800 px-2 sm:px-6">
            <p className="font-bold">TO WHOM IT MAY CONCERN:</p>

            {request.certificateType === 'first_time_jobseeker' ? (
              <>
                <p>
                  THIS IS TO CERTIFY that <strong className="uppercase underline">{request.applicantName}</strong>, residing at {request.applicantAddress}, is a bonafide resident of {fullJurisdiction}, and is an officially qualified <strong>FIRST TIME JOBSEEKER</strong> pursuant to <strong>Republic Act No. 11261</strong> (First Time Jobseekers Assistance Act).
                </p>
                <p>
                  This certification is issued upon the request of the interested party in connection with their application for <strong>{request.purpose}</strong>, and exempts the applicant from payment of fees and charges pursuant to Section 4 of the said Act.
                </p>
                <p className="italic text-xs text-slate-600 bg-slate-50 p-2.5 border border-slate-200 rounded">
                  &ldquo;I hereby declare under oath that I am a first time jobseeker, actively looking for employment, and have not previously availed of the benefits under RA 11261.&rdquo;
                </p>
              </>
            ) : request.certificateType === 'certificate_of_indigency' ? (
              <>
                <p>
                  THIS IS TO CERTIFY that <strong className="uppercase underline">{request.applicantName}</strong>, of legal age, Filipino, is a bonafide resident of {request.applicantAddress}, {fullJurisdiction}.
                </p>
                <p>
                  FURTHER CERTIFIES that based on the records of the Registry of Barangay Inhabitants (RBI) and community assessment, the applicant belongs to an <strong>INDIGENT FAMILY</strong> with low income, earning barely enough to cover daily subsistence.
                </p>
                <p>
                  This certification is issued upon the request of the bearer for the purpose of: <strong>{request.purpose}</strong>.
                </p>
              </>
            ) : request.certificateType === 'certificate_of_residency' ? (
              <>
                <p>
                  THIS IS TO CERTIFY that <strong className="uppercase underline">{request.applicantName}</strong>, of legal age, Filipino, is a bonafide resident of {request.applicantAddress}, {fullJurisdiction}, and is duly listed in the Registry of Barangay Inhabitants (RBI) of this Barangay.
                </p>
                <p>
                  FURTHER CERTIFIES that the above-named person is known to be a resident of good standing within the territorial jurisdiction of {header.barangayName}.
                </p>
                <p>
                  This certification is issued upon the request of the named applicant for the official purpose of: <strong>{request.purpose}</strong>.
                </p>
              </>
            ) : request.certificateType === 'business_clearance' ? (
              <>
                <p>
                  THIS IS TO CERTIFY that <strong className="uppercase underline">{request.applicantName}</strong>, with business/operating address at {request.applicantAddress}, {fullJurisdiction}, is hereby granted this <strong>BARANGAY BUSINESS CLEARANCE</strong> pursuant to Section 152(c) of Republic Act No. 7160 (Local Government Code of 1991).
                </p>
                <p>
                  This clearance confirms that the proposed business activity (<strong>{request.purpose}</strong>) conforms with Barangay ordinances, zoning rules, and community peace and sanitation standards, subject to periodic compliance inspection.
                </p>
              </>
            ) : request.certificateType === 'barangay_endorsement' ? (
              <>
                <p>
                  THIS IS TO CERTIFY that the Office of the Punong Barangay of {fullJurisdiction} hereby respectfully endorses <strong className="uppercase underline">{request.applicantName}</strong>, a bonafide resident of {request.applicantAddress}, to the concerned government agency or institution.
                </p>
                <p>
                  This official endorsement is issued upon the request of the named party in support of: <strong>{request.purpose}</strong>.
                </p>
              </>
            ) : request.certificateType === 'good_moral' ? (
              <>
                <p>
                  THIS IS TO CERTIFY that <strong className="uppercase underline">{request.applicantName}</strong>, of legal age, Filipino, residing at {request.applicantAddress}, {fullJurisdiction}, is personally known to be a person of <strong>GOOD MORAL CHARACTER</strong> and reputable standing in the community.
                </p>
                <p>
                  Based on official Barangay and Katarungang Pambarangay records, the aforementioned individual has <strong>NO DEROGATORY RECORD</strong> or pending complaint filed against them in this office.
                </p>
                <p>
                  This certification is issued upon the request of the named applicant for the official purpose of: <strong>{request.purpose}</strong>.
                </p>
              </>
            ) : (
              <>
                <p>
                  THIS IS TO CERTIFY that <strong className="uppercase underline">{request.applicantName}</strong>, of legal age, Filipino, is a bonafide resident of {request.applicantAddress}, {fullJurisdiction}.
                </p>
                <p>
                  RECORD VERIFICATION shows that the aforementioned individual has good moral character, is a law-abiding citizen, and has <strong>NO DEROGATORY RECORD OR PENDING CONVICTION</strong> on file with this office or the Katarungang Pambarangay mediation desk.
                </p>
                <p>
                  This certification is issued upon the request of the named applicant for the official purpose of: <strong>{request.purpose}</strong>.
                </p>
              </>
            )}

            <p className="pt-2">
              ISSUED this <strong>{issuedDateFormatted}</strong> at the Barangay Hall of {fullJurisdiction}, Philippines.
            </p>
          </div>

          {/* Signatures & Security Seals */}
          <div className="mt-12 pt-6 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-6 items-end px-2 sm:px-6 page-break-inside-avoid">
            {/* Column 1: Applicant Signature & QR Verification */}
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 border border-slate-300 rounded-lg bg-white shadow-2xs shrink-0">
                  <QrCode className="w-12 h-12 text-slate-800" />
                </div>
                <div className="text-[10px] font-sans text-slate-500 min-w-0">
                  <div className="font-bold text-slate-800">SCAN TO VERIFY</div>
                  <div className="truncate">
                    Code: <span className="font-mono font-semibold text-slate-900">{request.qrVerificationCode || request.referenceNumber}</span>
                  </div>
                  <div className="truncate">
                    Hash: <span className="font-mono text-[9px] text-slate-600">{request.documentHash || 'SHA256-VALIDATED'}</span>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-dashed border-slate-300 text-center">
                <div className="text-xs font-bold uppercase text-slate-900">{request.applicantName}</div>
                <div className="text-[10px] text-slate-500">Signature of Applicant / Bearer</div>
              </div>
            </div>

            {/* Column 2: Attested By (Barangay Secretary) */}
            <div className="text-center space-y-1">
              <div className="text-[10px] uppercase tracking-wide text-slate-500 font-sans font-semibold mb-7">
                Attested / Verified by:
              </div>
              <div className="font-serif font-bold text-xs uppercase text-slate-900 border-b border-slate-700 pb-0.5">
                {secretaryName}
              </div>
              <div className="text-[11px] font-sans font-semibold text-slate-700">Barangay Secretary</div>
              <div className="text-[10px] text-slate-500 font-sans">{header.barangayName}</div>
              {showDistinctVerifier && (
                <div className="text-[9px] text-slate-500 font-sans pt-0.5">
                  Processed by: {recordedApprover}
                </div>
              )}
            </div>

            {/* Column 3: Official Signatory (Punong Barangay) */}
            <div className="text-center space-y-1">
              <div className="text-[10px] italic text-emerald-800 font-sans flex items-center justify-center gap-1 mb-6">
                <ShieldCheck className="w-3.5 h-3.5" /> Approved &amp; Authenticated
              </div>
              <div className="font-serif font-black text-sm uppercase text-[#233B63] border-b border-slate-800 pb-0.5">
                {punongBarangayName}
              </div>
              <div className="text-xs font-sans font-bold text-slate-800">Punong Barangay</div>
              <div className="text-[10px] text-slate-500 font-sans">{header.barangayName}</div>
            </div>
          </div>

          {/* Official Receipt Footer */}
          <div className="mt-8 pt-3 border-t border-slate-200 text-[10px] text-slate-500 font-sans flex flex-wrap items-center justify-between gap-2">
            <div>
              {request.isExempted ? (
                <span className="font-semibold text-emerald-800">
                  FEE EXEMPTED pursuant to {request.exemptionLegalBasis || 'Statutory Exemption'}
                </span>
              ) : (
                <span>
                  Official Receipt: <strong>{request.receiptNumber || 'PAID'}</strong> · Amount: <strong>{formatPesoAmount(request.feeAmount)}</strong> · Cashier: <strong>{cashierDisplay}</strong>
                </span>
              )}
            </div>
            <div>
              Valid until: <strong>{request.validUntil ? formatPrintDate(request.validUntil) : '30 days from date of issue'}</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
