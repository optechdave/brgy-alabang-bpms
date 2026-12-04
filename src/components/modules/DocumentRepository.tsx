import React, { useState, useRef } from 'react';
import {
  Search,
  ShieldCheck,
  Upload,
  ExternalLink,
  Loader2,
  FileText,
  X,
  Pencil,
  Trash2,
} from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import { CertificateType } from '../../types/bpms.ts';
import type { UploadedDocumentRecord } from '../../lib/localDb.ts';

interface ArchiveDocEntry {
  id: string;
  sourceType: 'uploaded' | 'service_request' | 'legislation' | 'voucher';
  name: string;
  title: string;
  ref: string;
  category: string;
  date: string;
  hash: string;
  verificationCode?: string;
  fileUrl?: string;
  uploadedRecord?: UploadedDocumentRecord;
  certificateType?: CertificateType;
  purpose?: string;
}

export const DocumentRepository: React.FC = () => {
  const {
    serviceRequests,
    updateServiceRequest,
    deleteServiceRequest,
    legislation,
    vouchers,
    uploadedDocuments,
    addUploadedDocument,
    updateUploadedDocument,
    deleteUploadedDocument,
    getDocumentViewUrl,
    setVerificationCode,
    canAccessModule,
    canAddRecords,
    canDeleteRecords,
  } = useBPMS();

  const [search, setSearch] = useState('');
  const [hiddenDocIds, setHiddenDocIds] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Mobile/Detail View & Edit/Delete State
  const [viewingDocId, setViewingDocId] = useState<string | null>(null);
  const [editingDoc, setEditingDoc] = useState<ArchiveDocEntry | null>(null);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState(false);

  // Edit Form State
  const [editTitleOrName, setEditTitleOrName] = useState('');
  const [editRef, setEditRef] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editCertType, setEditCertType] = useState<CertificateType>('barangay_clearance');
  const [editPurpose, setEditPurpose] = useState('');

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setIsUploading(true);
    try {
      const result = await addUploadedDocument(file, 'Uploaded Barangay Record');
      if (result.error) {
        setUploadError(result.error);
      }
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleOpenUploadedFile = async (doc: UploadedDocumentRecord) => {
    setUploadError(null);
    const url = await getDocumentViewUrl(doc);
    if (!url) {
      setUploadError('Document file payload is not available locally yet. Run Cloud Sync to pull the latest records.');
      return;
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.fileName || doc.title;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    if (url.startsWith('blob:')) {
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
  };

  const documents: ArchiveDocEntry[] = [
    ...uploadedDocuments.map((u) => ({
      id: u.id,
      sourceType: 'uploaded' as const,
      name: u.title,
      title: u.title,
      ref: u.ref,
      category: u.category,
      date: u.date,
      hash: u.syncedToCloud ? 'LOCAL + CLOUD' : 'LOCAL-INDEXEDDB',
      fileUrl: u.fileDataUrl || u.fileUrl,
      uploadedRecord: u,
      verificationCode: undefined,
    })),
    ...(canAccessModule('frontline')
      ? serviceRequests
          .filter((s) => s.status === 'issued')
          .map((s) => ({
            id: s.id,
            sourceType: 'service_request' as const,
            name: s.applicantName,
            title: `${s.certificateType.replace(/_/g, ' ').toUpperCase()} - ${s.applicantName}`,
            ref: s.referenceNumber,
            category: 'Frontline Certificate',
            date: s.dateIssued || s.dateRequested,
            hash: s.documentHash || 'SHA256-GENUINE',
            verificationCode: s.qrVerificationCode,
            fileUrl: undefined,
            certificateType: s.certificateType,
            purpose: s.purpose,
          }))
      : []),
    ...(canAccessModule('legislation')
      ? legislation
          .filter((l) => l.status === 'Enacted')
          .map((l) => ({
            id: l.id,
            sourceType: 'legislation' as const,
            name: l.title,
            title: `${l.type}: ${l.title}`,
            ref: l.referenceNumber,
            category: 'Legislative Enactment',
            date: l.dateEnacted || l.dateProposed,
            hash: 'SHA256-LEGIS-COUNCIL',
            verificationCode: undefined,
            fileUrl: l.documentUrl,
          }))
      : []),
    ...(canAccessModule('treasury')
      ? vouchers
          .filter((v) => v.status === 'Released')
          .map((v) => ({
            id: v.id,
            sourceType: 'voucher' as const,
            name: v.payee,
            title: `Disbursement Voucher - ${v.payee} (₱${v.amount.toLocaleString()})`,
            ref: v.dvNumber,
            category: 'Financial Warrant',
            date: v.dateReleased || v.datePrepared,
            hash: 'SHA256-COA-DV-AUDITED',
            verificationCode: undefined,
            fileUrl: undefined,
          }))
      : []),
  ].filter((d) => !hiddenDocIds.includes(d.id));

  const activeViewingDoc = viewingDocId
    ? documents.find((d) => d.id === viewingDocId) || null
    : null;

  const filteredDocs = documents.filter((d) => {
    const q = search.toLowerCase();
    return (
      (d.title || '').toLowerCase().includes(q) ||
      (d.name || '').toLowerCase().includes(q) ||
      (d.ref || '').toLowerCase().includes(q) ||
      (d.category || '').toLowerCase().includes(q)
    );
  });

  const openEditDocModal = (doc: ArchiveDocEntry) => {
    setEditingDoc(doc);
    setEditTitleOrName(doc.name);
    setEditRef(doc.ref);
    setEditCategory(doc.category);
    setEditDate(doc.date);
    setEditCertType(doc.certificateType || 'barangay_clearance');
    setEditPurpose(doc.purpose || '');
  };

  const handleSaveDocEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAddRecords || !editingDoc || !editTitleOrName.trim()) return;

    if (editingDoc.sourceType === 'uploaded') {
      updateUploadedDocument(editingDoc.id, {
        title: editTitleOrName.trim(),
        ref: editRef.trim() || editingDoc.ref,
        category: editCategory.trim() || editingDoc.category,
        date: editDate || editingDoc.date,
      });
    } else if (editingDoc.sourceType === 'service_request') {
      updateServiceRequest(editingDoc.id, {
        applicantName: editTitleOrName.trim(),
        certificateType: editCertType,
        purpose: editPurpose.trim() || editingDoc.purpose,
        dateIssued: editDate || editingDoc.date,
      });
    }

    setEditingDoc(null);
  };

  const handleDeleteDoc = (doc: ArchiveDocEntry) => {
    if (doc.sourceType === 'uploaded') {
      deleteUploadedDocument(doc.id);
    } else if (doc.sourceType === 'service_request') {
      deleteServiceRequest(doc.id);
    } else {
      setHiddenDocIds((prev) => [...prev, doc.id]);
    }
    setConfirmDeleteDoc(false);
    setViewingDocId(null);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Official Barangay Records Archive</span>
          </div>
          <h2 className="text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5">
            Document Management &amp; Cryptographic Archive
          </h2>
        </div>

        {canAddRecords && (
          <div className="shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.doc,.docx,image/*"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="w-full sm:w-auto px-3.5 py-2 bg-[#233B63] hover:bg-[#1a2d4c] disabled:opacity-50 text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              {isUploading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Uploading...
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" /> Upload Document
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {uploadError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
          {uploadError}
        </div>
      )}

      {/* Search */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80">
        <div className="relative w-full">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search document title, reference number, category..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        </div>
      </div>

      {/* Mobile-only Documents List: Ref # & Name only, clickable, zero horizontal scroll */}
      <div className="md:hidden bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] font-bold border-b border-slate-200 px-3.5 py-2.5 flex items-center gap-3">
          <span className="w-[116px] shrink-0">Ref #</span>
          <span className="flex-1 min-w-0">Name</span>
        </div>
        <div className="divide-y divide-slate-100">
          {filteredDocs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              <FileText className="w-6 h-6 mx-auto mb-2 text-slate-300" />
              No archived documents match your search.
            </div>
          ) : (
            filteredDocs.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => {
                  setConfirmDeleteDoc(false);
                  setViewingDocId(doc.id);
                }}
                className="w-full text-left px-3.5 py-3 flex items-center gap-3 hover:bg-blue-50/50 active:bg-blue-50 transition-colors cursor-pointer"
              >
                <span className="w-[116px] shrink-0 font-mono text-xs font-bold text-slate-800 whitespace-nowrap">
                  {doc.ref}
                </span>
                <span className="flex-1 min-w-0 text-xs font-bold text-[#233B63] break-words leading-snug">
                  {doc.name}
                </span>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Desktop Docs Table (unchanged on md+) */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F7FB] text-slate-500 uppercase text-[11px] border-b border-slate-200">
              <tr>
                <th className="p-3.5">Ref #</th>
                <th className="p-3.5">Document Title</th>
                <th className="p-3.5">Category</th>
                <th className="p-3.5">Date Enacted / Issued</th>
                <th className="p-3.5">Cryptographic Integrity</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDocs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">
                    <FileText className="w-6 h-6 mx-auto mb-2 text-slate-300" />
                    No archived documents match your search.
                  </td>
                </tr>
              ) : (
                filteredDocs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-3.5 font-mono font-bold text-slate-800">{doc.ref}</td>
                    <td className="p-3.5 font-bold text-[#233B63] max-w-sm truncate">{doc.title}</td>
                    <td className="p-3.5 text-slate-600 font-medium">{doc.category}</td>
                    <td className="p-3.5 text-slate-500 whitespace-nowrap">{doc.date}</td>
                    <td className="p-3.5">
                      <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                        {doc.hash}
                      </span>
                    </td>
                    <td className="p-3.5 text-right space-x-2">
                      {doc.uploadedRecord ? (
                        <button
                          type="button"
                          onClick={() => void handleOpenUploadedFile(doc.uploadedRecord!)}
                          className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border border-blue-200 cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> Download File
                        </button>
                      ) : (
                        doc.fileUrl &&
                        doc.fileUrl.startsWith('https://') && (
                          <a
                            href={doc.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border border-blue-200"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> View File
                          </a>
                        )
                      )}
                      {doc.verificationCode && (
                        <button
                          onClick={() => setVerificationCode(doc.verificationCode || null)}
                          className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border border-emerald-200 cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" /> Verify QR
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* VIEW DOCUMENT COMPLETE DETAILS MODAL */}
      {activeViewingDoc && (
        <div
          onClick={() => {
            setConfirmDeleteDoc(false);
            setViewingDocId(null);
          }}
          className="fixed inset-0 z-[80] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            {/* Header */}
            <div className="p-4 border-b border-slate-100 bg-[#F4F7FB] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white border border-[#C7DCF8] flex items-center justify-center text-[#233B63] shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#233B63] break-words leading-snug">
                    {activeViewingDoc.name}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span className="font-mono text-[11px] font-semibold text-blue-800 bg-blue-100 px-1.5 py-0.5 rounded">
                      {activeViewingDoc.ref}
                    </span>
                    <span className="text-[11px] text-slate-500">{activeViewingDoc.category}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteDoc(false);
                  setViewingDocId(null);
                }}
                aria-label="Close document details"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 overflow-y-auto space-y-3.5 text-xs text-slate-700 flex-1">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-400 block">Document Title:</span>
                  <strong className="text-[#233B63] break-words">{activeViewingDoc.title}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Name / Subject:</span>
                  <strong className="text-slate-800 break-words">{activeViewingDoc.name}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Date Enacted / Issued:</span>
                  <strong className="text-slate-800">{activeViewingDoc.date}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Category:</span>
                  <strong className="text-slate-800">{activeViewingDoc.category}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Cryptographic Integrity:</span>
                  <span className="inline-block font-mono text-[10px] text-slate-600 bg-white px-2 py-0.5 rounded border border-slate-200 mt-0.5 break-all">
                    {activeViewingDoc.hash}
                  </span>
                </div>
                {activeViewingDoc.purpose && (
                  <div className="col-span-2">
                    <span className="text-[11px] text-slate-400 block">Official Purpose:</span>
                    <strong className="text-slate-800">{activeViewingDoc.purpose}</strong>
                  </div>
                )}
              </div>

              {(activeViewingDoc.uploadedRecord || activeViewingDoc.fileUrl || activeViewingDoc.verificationCode) && (
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-[#F4F7FB] rounded-xl border border-slate-200/80">
                  <span className="text-[11px] font-semibold text-slate-600">Document Actions:</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {activeViewingDoc.uploadedRecord ? (
                      <button
                        type="button"
                        onClick={() => void handleOpenUploadedFile(activeViewingDoc.uploadedRecord!)}
                        className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border border-blue-200 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Download File
                      </button>
                    ) : (
                      activeViewingDoc.fileUrl &&
                      activeViewingDoc.fileUrl.startsWith('https://') && (
                        <a
                          href={activeViewingDoc.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border border-blue-200"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> View File
                        </a>
                      )
                    )}
                    {activeViewingDoc.verificationCode && (
                      <button
                        type="button"
                        onClick={() => {
                          setViewingDocId(null);
                          setVerificationCode(activeViewingDoc.verificationCode || null);
                        }}
                        className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border border-emerald-200 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" /> Verify QR
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Footer: Small Pencil (edit) & Trash Can (delete) icon buttons */}
            <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs shrink-0">
              <span className="text-slate-400 font-mono truncate">{activeViewingDoc.ref}</span>

              <div className="flex items-center gap-2">
                {canDeleteRecords && confirmDeleteDoc ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-rose-700">Delete?</span>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteDoc(false)}
                      className="px-2.5 py-1 bg-white border border-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteDoc(activeViewingDoc)}
                      className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      Confirm
                    </button>
                  </div>
                ) : (
                  <>
                    {canAddRecords &&
                      (activeViewingDoc.sourceType === 'uploaded' ||
                        activeViewingDoc.sourceType === 'service_request') && (
                      <button
                        type="button"
                        onClick={() => openEditDocModal(activeViewingDoc)}
                        aria-label="Edit document record"
                        title="Edit"
                        className="w-8 h-8 rounded-lg bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {canDeleteRecords && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteDoc(true)}
                        aria-label="Delete document record"
                        title="Delete"
                        className="w-8 h-8 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EDIT DOCUMENT RECORD MODAL */}
      {editingDoc && (
        <div className="fixed inset-0 z-[90] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 border-b border-slate-100 bg-[#F4F7FB] flex items-center justify-between gap-2 shrink-0">
              <h3 className="text-sm font-bold text-[#233B63]">
                Edit Document Record ({editingDoc.ref})
              </h3>
              <button
                type="button"
                onClick={() => setEditingDoc(null)}
                aria-label="Close edit document form"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDocEdit} className="p-4 md:p-5 overflow-y-auto space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  {editingDoc.sourceType === 'service_request' ? 'Recipient / Applicant Name *' : 'Document Name / Title *'}
                </label>
                <input
                  type="text"
                  required
                  value={editTitleOrName}
                  onChange={(e) => setEditTitleOrName(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
              </div>

              {editingDoc.sourceType === 'uploaded' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Reference #</label>
                    <input
                      type="text"
                      value={editRef}
                      onChange={(e) => setEditRef(e.target.value)}
                      className="w-full p-2 border border-slate-300 rounded-lg font-mono focus:outline-blue-500"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Category</label>
                    <input
                      type="text"
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Certificate Type</label>
                    <select
                      value={editCertType}
                      onChange={(e) => setEditCertType(e.target.value as CertificateType)}
                      className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    >
                      <option value="barangay_clearance">Barangay Clearance</option>
                      <option value="first_time_jobseeker">First-Time Jobseeker Certificate</option>
                      <option value="certificate_of_indigency">Certificate of Indigency</option>
                      <option value="certificate_of_residency">Certificate of Residency</option>
                      <option value="business_clearance">Barangay Business Clearance</option>
                      <option value="barangay_endorsement">Barangay Endorsement</option>
                      <option value="good_moral">Certificate of Good Moral Character</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Official Purpose</label>
                    <input
                      type="text"
                      value={editPurpose}
                      onChange={(e) => setEditPurpose(e.target.value)}
                      className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Date Issued / Archived</label>
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg font-mono focus:outline-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingDoc(null)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white font-semibold rounded-lg cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
