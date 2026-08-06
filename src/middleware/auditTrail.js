const { AuditLog } = require('../models');

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Complements the model-level afterCreate/Update/Destroy hooks (which record
 * *data* changes) with a record of the *HTTP request* that caused them -
 * method, path, status code, actor, IP. Fires after the response is sent so
 * it never adds latency to the user-facing request, and never blocks the
 * response if logging fails.
 */
function auditTrail(req, res, next) {
  if (!MUTATING_METHODS.has(req.method)) return next();

  res.on('finish', () => {
    AuditLog.create({
      user_id: req.user ? req.user.id : null,
      action: req.method,
      entity_type: inferEntityType(req.baseUrl || req.originalUrl),
      entity_id: req.params && req.params.id ? String(req.params.id) : null,
      old_value: null,
      new_value: safeBody(req.body),
      ip_address: req.ip,
      method: req.method,
      path: req.originalUrl,
      status_code: res.statusCode
    }).catch((e) => console.error('[Audit] request-level log failed:', e.message));
  });

  next();
}

function inferEntityType(baseUrl) {
  const parts = (baseUrl || '').split('/').filter(Boolean);
  return parts[parts.length - 1] || 'unknown';
}

function safeBody(body) {
  if (!body) return null;
  const clone = { ...body };
  delete clone.password;
  delete clone.password_hash;
  return clone;
}

module.exports = auditTrail;
