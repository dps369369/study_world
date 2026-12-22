import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchAdmissionProof } from '../services/studyWorldStore';
import type { AdmissionExamProofPayload } from '../types/studyWorld';
import { formatProofSize, proofDataUrlToBlob } from '../utils/admissionProof';

interface AdmissionProofModalProps {
  isOpen: boolean;
  ownerUserId: string | null;
  recordId: string | null;
  scope: 'private' | 'public';
  title: string;
  subtitle?: string;
  canManage?: boolean;
  onClose: () => void;
  onRemoveProof?: () => Promise<void>;
  onReplaceProof?: (file: File) => Promise<void>;
}

export function AdmissionProofModal({
  isOpen,
  ownerUserId,
  recordId,
  scope,
  title,
  subtitle,
  canManage = false,
  onClose,
  onRemoveProof,
  onReplaceProof,
}: AdmissionProofModalProps) {
  const [loading, setLoading] = useState(false);
  const [proof, setProof] = useState<AdmissionExamProofPayload | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen || !ownerUserId || !recordId) {
      setProof(null);
      setErrorMsg(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    setProof(null);

    void fetchAdmissionProof({ ownerUserId, recordId, scope })
      .then((res) => {
        if (cancelled) return;
        if (!res) {
          setErrorMsg('No proof file is available for this exam record.');
        } else {
          setProof(res);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setErrorMsg('Could not load the proof file right now. Please try again.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, ownerUserId, recordId, scope]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const blobUrl = useMemo(() => {
    if (!proof) return null;
    const blob = proofDataUrlToBlob(proof.dataUrl);
    if (!blob) return null;
    return URL.createObjectURL(blob);
  }, [proof]);

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  if (!isOpen) return null;

  const isPdf = proof?.mimeType === 'application/pdf';

  const handleReplaceChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onReplaceProof) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await onReplaceProof(file);
      // Reload proof after replacing
      if (ownerUserId && recordId) {
        const refreshed = await fetchAdmissionProof({ ownerUserId, recordId, scope });
        setProof(refreshed);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update proof file.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    if (!onRemoveProof) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await onRemoveProof();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not remove proof file.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Exam proof: ${title}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] bg-m3-surface border border-m3-outline rounded-command shadow-command overflow-hidden flex flex-col animate-m3-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-m3-outline flex items-center justify-between gap-3 shrink-0 bg-m3-surface">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold text-m3-onSurface truncate">
              {title}
            </h3>
            <p className="text-[11px] sm:text-xs font-medium text-m3-onSurfaceVariant truncate mt-0.5">
              {subtitle || 'Attached admission exam proof'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close proof viewer"
            className="cta-press w-9 h-9 min-h-[36px] rounded-full bg-m3-bg hover:bg-slate-200/80 border border-m3-outline flex items-center justify-center text-m3-onSurface shrink-0 cursor-pointer"
          >
            <span className="material-symbols-rounded text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Viewer Body */}
        <div className="flex-1 overflow-y-auto bg-slate-100/80 p-3 sm:p-5 flex flex-col items-center justify-center min-h-[260px]">
          {loading && (
            <div className="flex flex-col items-center gap-2.5 text-m3-onSurfaceVariant py-12">
              <span className="material-symbols-rounded text-[28px] text-m3-primary animate-spin" aria-hidden="true">
                progress_activity
              </span>
              <span className="text-xs sm:text-sm font-semibold">Loading exam proof...</span>
            </div>
          )}

          {!loading && errorMsg && (
            <div
              role="alert"
              className="w-full max-w-md rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-700 text-center"
            >
              {errorMsg}
            </div>
          )}

          {!loading && !errorMsg && proof && !isPdf && (
            <img
              src={proof.dataUrl}
              alt={proof.fileName}
              className="max-w-full max-h-[62vh] rounded-xl border border-m3-outline shadow-sm bg-white object-contain"
            />
          )}

          {!loading && !errorMsg && proof && isPdf && (
            <div className="w-full flex flex-col items-center gap-3">
              {blobUrl ? (
                <iframe
                  src={blobUrl}
                  title={proof.fileName}
                  className="w-full h-[58vh] min-h-[320px] rounded-xl border border-m3-outline bg-white shadow-sm"
                />
              ) : null}
              <p className="text-[11px] sm:text-xs font-medium text-m3-onSurfaceVariant text-center">
                If the PDF preview does not display on your device, use the Download button below.
              </p>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 py-3 border-t border-m3-outline bg-m3-surface flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2 min-w-0 text-xs text-m3-onSurfaceVariant">
            <span className="material-symbols-rounded text-[18px] text-m3-primary shrink-0" aria-hidden="true">
              {isPdf ? 'picture_as_pdf' : 'image'}
            </span>
            <span className="font-semibold text-m3-onSurface truncate">
              {proof?.fileName || 'No file loaded'}
            </span>
            {proof?.sizeBytes ? (
              <span className="text-[11px] font-semibold text-m3-onSurfaceVariant shrink-0 tabular-nums">
                · {formatProofSize(proof.sizeBytes)}
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2 flex-wrap justify-end">
            {canManage && onReplaceProof && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="hidden"
                  onChange={(e) => void handleReplaceChange(e)}
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => fileInputRef.current?.click()}
                  className="cta-press inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] sm:min-h-0 rounded-xl bg-m3-bg hover:bg-slate-200/80 border border-m3-outline text-xs font-bold text-m3-onSurface disabled:opacity-50 cursor-pointer"
                >
                  <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                    upload
                  </span>
                  <span>Replace</span>
                </button>
              </>
            )}

            {canManage && onRemoveProof && proof && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRemove()}
                className="cta-press inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] sm:min-h-0 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-xs font-bold text-rose-700 disabled:opacity-50 cursor-pointer"
              >
                <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                  delete
                </span>
                <span>Remove</span>
              </button>
            )}

            {blobUrl && proof && (
              <a
                href={blobUrl}
                download={proof.fileName}
                className="cta-press inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] sm:min-h-0 rounded-xl bg-m3-onSurface hover:bg-slate-800 text-white text-xs font-bold shadow-sm cursor-pointer"
              >
                <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                  download
                </span>
                <span>Download</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
