import React, { useEffect, useState } from 'react';
import {
  X,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  ShieldCheck,
  Search,
} from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';

export const DocumentVerificationModal: React.FC = () => {
  const { verificationCode, setVerificationCode, serviceRequests, currentTenant } = useBPMS();
  const [inputCode, setInputCode] = useState(verificationCode || '');

  useEffect(() => {
    setInputCode(verificationCode || '');
  }, [verificationCode]);

  if (!verificationCode) return null;

  const lookupCode = (inputCode || verificationCode).trim().toUpperCase();
  const currentYear = new Date().getFullYear();

  // Search across service requests with normalized case-insensitive matching
  const matchedDoc = lookupCode
    ? serviceRequests.find(
        (r) =>
          (r.qrVerificationCode || '').trim().toUpperCase() === lookupCode ||
          (r.referenceNumber || '').trim().toUpperCase() === lookupCode
      )
    : undefined;

  const todayIso = new Date().toISOString().split('T')[0];
  const isIssued = matchedDoc?.status === 'issued';
  const isExpired = Boolean(
    isIssued && matchedDoc?.validUntil && matchedDoc.validUntil < todayIso
  );
  const isRejected = matchedDoc?.status === 'rejected';

  return (
    <div
      onClick={() => setVerificationCode(null)}
      className="fixed inset-0 z-[85] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="p-4 bg-gradient-to-r from-teal-50 to-emerald-50 border-b border-emerald-100 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-800 truncate">Public Document Verification Portal</h3>
              <p className="text-[11px] text-slate-500 truncate">Republic of the Philippines · Barangay Registry</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setVerificationCode(null)}
            aria-label="Close document verification"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 md:p-1 bg-white md:bg-transparent border border-emerald-200 md:border-transparent text-slate-700 md:text-slate-400 hover:text-slate-600 rounded-xl md:rounded-lg hover:bg-white/80 text-xs font-bold shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4 md:w-5 md:h-5" />
            <span className="md:hidden">Close</span>
          </button>
        </div>

        {/* Search bar */}
        <div className="p-4 bg-slate-50 border-b border-slate-100 flex items-center gap-2 shrink-0">
          <div className="relative flex-1">
            <input
              type="text"
              value={inputCode}
              onChange={(e) => setInputCode(e.target.value)}
              placeholder={`Enter Verification Code or Ref # (e.g. VERIF-SI-${currentYear}0040)`}
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-blue-500 font-mono"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          </div>
        </div>

        {/* Verification Result */}
        <div className="p-5 overflow-y-auto flex-1">
          {matchedDoc ? (
            <div className="space-y-4">
              {isIssued && !isExpired ? (
                <div className="flex items-center gap-3 p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-emerald-900 uppercase tracking-wide">
                      Authentic &amp; Valid Official Record
                    </div>
                    <div className="text-[11px] text-emerald-700 mt-0.5">
                      This document was officially signed and registered in the Barangay Operating System.
                    </div>
                  </div>
                </div>
              ) : isIssued && isExpired ? (
                <div className="flex items-center gap-3 p-3 bg-amber-50 border border-amber-300 rounded-xl">
                  <AlertTriangle className="w-8 h-8 text-amber-600 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-amber-900 uppercase tracking-wide">
                      Expired Official Certificate
                    </div>
                    <div className="text-[11px] text-amber-800 mt-0.5">
                      This certificate was issued by the barangay, but its validity period ended on {matchedDoc.validUntil}.
                    </div>
                  </div>
                </div>
              ) : isRejected ? (
                <div className="flex items-center gap-3 p-3 bg-rose-50 border border-rose-200 rounded-xl">
                  <AlertCircle className="w-8 h-8 text-rose-600 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-rose-900 uppercase tracking-wide">
                      Invalid / Rejected Application
                    </div>
                    <div className="text-[11px] text-rose-700 mt-0.5">
                      This request was rejected and is not a valid issued barangay certificate.
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3 p-3 bg-amber-50 border border-amber-200 rounded-xl">
                  <AlertTriangle className="w-8 h-8 text-amber-600 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-amber-900 uppercase tracking-wide">
                      Not Yet Issued ({matchedDoc.status.replace(/_/g, ' ')})
                    </div>
                    <div className="text-[11px] text-amber-800 mt-0.5">
                      This application is still being processed and has not been officially signed or released.
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Document Type:</span>
                  <span className="font-bold text-slate-800 capitalize">
                    {matchedDoc.certificateType.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Reference Number:</span>
                  <span className="font-mono font-semibold text-slate-800">{matchedDoc.referenceNumber}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100 items-center">
                  <span className="text-slate-500">Issuing LGU:</span>
                  <span className="font-bold text-[#233B63] flex items-center gap-1.5">
                    {currentTenant.logoUrl && (
                      <img src={currentTenant.logoUrl} alt={currentTenant.name} className="w-5 h-5 object-contain rounded" />
                    )}
                    <span>{currentTenant.name}, {currentTenant.municipalityOrCity}</span>
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Applicant:</span>
                  <span className="font-semibold text-slate-800">
                    {matchedDoc.applicantName}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">{isIssued ? 'Issue Date:' : 'Request Date:'}</span>
                  <span className="font-medium text-slate-800">{matchedDoc.dateIssued || matchedDoc.dateRequested}</span>
                </div>
                {isIssued && (
                  <>
                    <div className="flex justify-between py-1.5 border-b border-slate-100">
                      <span className="text-slate-500">Validity Period:</span>
                      <span className={`font-medium ${isExpired ? 'text-amber-700' : 'text-emerald-700'}`}>
                        {isExpired
                          ? `Expired on ${matchedDoc.validUntil}`
                          : `Valid until ${matchedDoc.validUntil || 'Indefinite'}`}
                      </span>
                    </div>
                    <div className="flex justify-between py-1.5 border-b border-slate-100">
                      <span className="text-slate-500">Signatory:</span>
                      <span className="font-medium text-slate-800">{matchedDoc.approvedBy || currentTenant.captainName}</span>
                    </div>
                    <div className="flex justify-between py-1.5 border-b border-slate-100">
                      <span className="text-slate-500">Cryptographic Hash:</span>
                      <span className="font-mono text-[10px] text-slate-600 truncate max-w-[200px]">
                        {matchedDoc.documentHash || 'SHA256-AUTHENTICATED'}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="text-center py-6 space-y-2">
              <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
              <div className="text-sm font-bold text-slate-800">No Matching Record Found</div>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                No active certificate was found for code &ldquo;{inputCode.trim()}&rdquo;. Ensure the QR code was scanned accurately.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
          <span>Protected under RA 10173</span>
          <button
            onClick={() => setVerificationCode(null)}
            className="px-3 py-1 bg-slate-200 text-slate-700 font-medium rounded-lg hover:bg-slate-300 transition-colors"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
};
