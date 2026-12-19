'use strict';

// Only these museum-designed emblems are ever serialized or stored for new signatures.
// Account IDs are assigned by the database layer; no text, drawing or incoming URL is used.
const marks = ['folio', 'orbit', 'index'];
function archiveSeal(accountId) {
  const suffix = String(accountId || '').slice(-6);
  const number = /^[a-f0-9]{6}$/i.test(suffix) ? parseInt(suffix, 16) : 0;
  return '/museum-seal-' + marks[number % marks.length] + '.svg';
}
function reviewView(review) {
  const data = typeof review.toObject === 'function' ? review.toObject() : review;
  return { ...data, signatureData: archiveSeal(data.userId) };
}
function signedBody(body) {
  return !!body && body.sealAccepted === true;
}

function normalizeReview(body, template) {
  if (!Array.isArray(template) || !Array.isArray(body.criteria) || body.criteria.length !== template.length) return null;
  const comment = body.comment ?? '';
  if (typeof comment !== 'string' || comment.length > 6000) return null;
  const criteria = [];
  for (let i = 0; i < template.length; i++) {
    const score = body.criteria[i]?.score;
    if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 10) return null;
    criteria.push({ name: template[i].name, multiplier: template[i].multiplier, score });
  }
  return { criteria, comment: comment.trim() };
}

module.exports = { archiveSeal, reviewView, signedBody, normalizeReview };
