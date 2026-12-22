import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_PROOF_DATA_URL_LENGTH,
  estimateBase64ByteLength,
  formatProofSize,
  isAllowedProofMimeType,
  isSafeProofDataUrl,
  sanitizeProofFileName,
} from './admissionProof.ts';

test('isAllowedProofMimeType allows only jpeg, png, webp, and pdf', () => {
  assert.equal(isAllowedProofMimeType('image/jpeg'), true);
  assert.equal(isAllowedProofMimeType('image/png'), true);
  assert.equal(isAllowedProofMimeType('image/webp'), true);
  assert.equal(isAllowedProofMimeType('application/pdf'), true);
  assert.equal(isAllowedProofMimeType('image/svg+xml'), false);
  assert.equal(isAllowedProofMimeType('text/html'), false);
  assert.equal(isAllowedProofMimeType('application/javascript'), false);
  assert.equal(isAllowedProofMimeType(''), false);
});

test('isSafeProofDataUrl validates strict base64 payloads and rejects SVG/scripts/oversize', () => {
  assert.equal(isSafeProofDataUrl('data:image/jpeg;base64,/9j/4AAQ', 'image/jpeg'), true);
  assert.equal(isSafeProofDataUrl('data:application/pdf;base64,JVBERi0xLjQK', 'application/pdf'), true);
  assert.equal(isSafeProofDataUrl('data:image/png;base64,iVBORw0KGgo=', 'image/jpeg'), false);
  assert.equal(isSafeProofDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeProofDataUrl('javascript:alert(1)'), false);
  assert.equal(
    isSafeProofDataUrl(`data:application/pdf;base64,${'A'.repeat(MAX_PROOF_DATA_URL_LENGTH)}`),
    false
  );
});

test('sanitizeProofFileName strips path characters and caps length', () => {
  assert.equal(sanitizeProofFileName('  ../../mock:result?.pdf  '), '.._.._mock_result_.pdf');
  assert.equal(sanitizeProofFileName('   ', 'application/pdf'), 'exam-proof.pdf');
  assert.equal(sanitizeProofFileName('a'.repeat(160)).length, 120);
});

test('estimateBase64ByteLength and formatProofSize return accurate values', () => {
  assert.equal(estimateBase64ByteLength('data:application/pdf;base64,YWJj'), 3); // "abc"
  assert.equal(estimateBase64ByteLength('data:application/pdf;base64,YWI='), 2); // "ab"
  assert.equal(formatProofSize(512), '512 B');
  assert.equal(formatProofSize(2048), '2 KB');
  assert.equal(formatProofSize(1_572_864), '1.5 MB');
  assert.equal(formatProofSize(null), '');
});
