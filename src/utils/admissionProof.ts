export type AdmissionProofMimeType =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'application/pdf';

export const ALLOWED_PROOF_MIME_TYPES: readonly AdmissionProofMimeType[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
];

export const MAX_PROOF_FILE_NAME_LENGTH = 120;
export const MAX_PROOF_PDF_RAW_BYTES = 600 * 1024; // 600 KB -> ~800 KB base64 (< 1 MB Firestore limit)
export const MAX_PROOF_IMAGE_RAW_BYTES = 10 * 1024 * 1024; // 10 MB before client-side canvas compression
export const MAX_PROOF_DATA_URL_LENGTH = 880_000; // Strictly under 900,000 rule limit & 1 MB doc cap
export const MAX_PROOF_STORED_BYTES = 750_000;

const SAFE_PROOF_DATA_URL_PATTERN =
  /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/;

export interface PreparedProofFile {
  fileName: string;
  mimeType: AdmissionProofMimeType;
  sizeBytes: number;
  dataUrl: string;
}

export function isAllowedProofMimeType(mime: string | null | undefined): mime is AdmissionProofMimeType {
  if (!mime) return false;
  return (ALLOWED_PROOF_MIME_TYPES as readonly string[]).includes(mime);
}

export function sanitizeProofFileName(raw: string, fallbackMime?: AdmissionProofMimeType): string {
  const stripped = raw
    .replace(/[\u0000-\u001F\u007F/\\:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  if (stripped.length > 0) {
    return stripped.slice(0, MAX_PROOF_FILE_NAME_LENGTH);
  }
  return fallbackMime === 'application/pdf' ? 'exam-proof.pdf' : 'exam-proof.jpg';
}

export function isSafeProofDataUrl(
  dataUrl: string | null | undefined,
  expectedMime?: AdmissionProofMimeType
): boolean {
  if (!dataUrl || typeof dataUrl !== 'string') return false;
  if (dataUrl.length > MAX_PROOF_DATA_URL_LENGTH) return false;
  const match = SAFE_PROOF_DATA_URL_PATTERN.exec(dataUrl);
  if (!match) return false;
  if (expectedMime && match[1] !== expectedMime) return false;
  return true;
}

export function estimateBase64ByteLength(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const b64 = dataUrl.slice(commaIdx + 1);
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

export function formatProofSize(bytes: number | null | undefined): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function proofDataUrlToBlob(dataUrl: string): Blob | null {
  if (!isSafeProofDataUrl(dataUrl)) return null;
  const commaIdx = dataUrl.indexOf(',');
  const header = dataUrl.slice(5, commaIdx);
  const mime = header.split(';')[0] as AdmissionProofMimeType;
  const b64 = dataUrl.slice(commaIdx + 1);
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the selected image.'));
    img.src = src;
  });
}

async function compressImageForProof(file: File): Promise<PreparedProofFile> {
  const rawUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawUrl);

  const maxDims = [1600, 1280, 1024, 800];
  const qualities = [0.84, 0.72, 0.6, 0.48];
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image compression is not available in this browser.');
  }

  for (const maxDim of maxDims) {
    const longest = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height, 1);
    const scale = Math.min(1, maxDim / longest);
    const width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
    canvas.width = width;
    canvas.height = height;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    for (const q of qualities) {
      const candidate = canvas.toDataURL('image/jpeg', q);
      const sizeBytes = estimateBase64ByteLength(candidate);
      if (
        isSafeProofDataUrl(candidate, 'image/jpeg') &&
        sizeBytes > 0 &&
        sizeBytes <= MAX_PROOF_STORED_BYTES
      ) {
        const baseName = sanitizeProofFileName(file.name, 'image/jpeg').replace(/\.[^.]+$/, '');
        return {
          fileName: `${baseName || 'exam-proof'}.jpg`.slice(0, MAX_PROOF_FILE_NAME_LENGTH),
          mimeType: 'image/jpeg',
          sizeBytes,
          dataUrl: candidate,
        };
      }
    }
  }

  throw new Error('This image is too large even after compression. Please choose a smaller image.');
}

/**
 * Validates and prepares an admission exam proof (PDF or JPG/PNG/WebP image).
 * Images are automatically compressed to stay safely within Firestore document limits.
 */
export async function prepareAdmissionProofFile(file: File): Promise<PreparedProofFile> {
  if (!isAllowedProofMimeType(file.type)) {
    throw new Error('Only JPG, PNG, WebP images or PDF files are supported as exam proof.');
  }

  if (file.type === 'application/pdf') {
    if (file.size <= 0) {
      throw new Error('The selected PDF file appears to be empty.');
    }
    if (file.size > MAX_PROOF_PDF_RAW_BYTES) {
      throw new Error(
        `PDF must be ${Math.round(MAX_PROOF_PDF_RAW_BYTES / 1024)} KB or smaller. Please compress the PDF or upload a photo/screenshot of the result.`
      );
    }
    const dataUrl = await readFileAsDataUrl(file);
    const sizeBytes = estimateBase64ByteLength(dataUrl);
    if (!isSafeProofDataUrl(dataUrl, 'application/pdf') || sizeBytes <= 0 || sizeBytes > MAX_PROOF_STORED_BYTES) {
      throw new Error('This PDF file could not be validated or exceeds the size limit.');
    }
    return {
      fileName: sanitizeProofFileName(file.name, 'application/pdf'),
      mimeType: 'application/pdf',
      sizeBytes,
      dataUrl,
    };
  }

  if (file.size <= 0) {
    throw new Error('The selected image file appears to be empty.');
  }
  if (file.size > MAX_PROOF_IMAGE_RAW_BYTES) {
    throw new Error('Please choose an image smaller than 10 MB.');
  }

  // Keep already-small raster images crisp; compress larger ones cleanly
  if (file.size <= 350 * 1024) {
    const rawUrl = await readFileAsDataUrl(file);
    const sizeBytes = estimateBase64ByteLength(rawUrl);
    if (isSafeProofDataUrl(rawUrl, file.type) && sizeBytes > 0 && sizeBytes <= MAX_PROOF_STORED_BYTES) {
      return {
        fileName: sanitizeProofFileName(file.name, file.type),
        mimeType: file.type,
        sizeBytes,
        dataUrl: rawUrl,
      };
    }
  }

  return compressImageForProof(file);
}
