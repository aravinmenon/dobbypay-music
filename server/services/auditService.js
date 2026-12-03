import pool, { isDatabaseOnline } from '../db.js';

export async function writeAuditLog({
  actorUserId = null,
  actorName = null,
  actorRole = null,
  action,
  targetUserId = null,
  targetEmail = null,
  meta = null,
  ipAddress = null,
}) {
  if (!action) return;
  if (!isDatabaseOnline() || !pool) {
    console.log('📝 audit (offline):', action, actorName, targetEmail || targetUserId);
    return;
  }
  try {
    await pool.query(
      `INSERT INTO admin_audit_log
        (actor_user_id, actor_name, actor_role, action, target_user_id, target_email, meta_json, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        actorUserId,
        actorName,
        actorRole,
        action,
        targetUserId,
        targetEmail,
        meta ? JSON.stringify(meta) : null,
        ipAddress,
      ]
    );
  } catch (err) {
    console.warn('Audit log write failed:', err.message);
  }
}
