import type { Request, Response, NextFunction } from 'express';
import { eq, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users, tenants, roles, branches, auditLogs } from '../db/schema.ts';
import { ensureBaseSeed } from '../db/seed.ts';

export interface AuthUserContext {
  id: number;
  uid: string;
  email: string;
  name: string;
  tenantId: number | null;
  branchId: number | null;
  roleId: number | null;
  roleCode: string;
  isSuperAdmin: boolean;
}

export interface AuthRequest extends Request {
  authUser?: AuthUserContext;
  activeTenantId?: number;
}

const INITIAL_SUPER_ADMIN_EMAIL = 'iteceofficial@gmail.com';

export async function syncFirebaseUser(uid: string, email: string, name?: string): Promise<AuthUserContext> {
  await ensureBaseSeed();

  const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  if (existing[0]) {
    const [updated] = await db
      .update(users)
      .set({
        email: email || existing[0].email,
        name: name || existing[0].name || email.split('@')[0] || 'Pengguna',
        lastLoginAt: new Date(),
      })
      .where(eq(users.id, existing[0].id))
      .returning();

    let roleCode = 'owner';
    if (updated.roleId) {
      const rRows = await db.select({ code: roles.code }).from(roles).where(eq(roles.id, updated.roleId)).limit(1);
      if (rRows[0]) roleCode = rRows[0].code;
    }

    return {
      id: updated.id,
      uid: updated.uid,
      email: updated.email,
      name: updated.name,
      tenantId: updated.tenantId,
      branchId: updated.branchId,
      roleId: updated.roleId,
      roleCode: updated.isSuperAdmin ? 'super_admin' : roleCode,
      isSuperAdmin: updated.isSuperAdmin,
    };
  }

  // First user or matching owner email becomes Super Admin & Pink Outdoor Owner
  const countRes = await db.select({ count: sql<number>`count(*)::int` }).from(users);
  const isFirst = (countRes[0]?.count ?? 0) === 0;
  const isSuper = isFirst || email.toLowerCase() === INITIAL_SUPER_ADMIN_EMAIL.toLowerCase();

  const flagshipRows = await db
    .select()
    .from(tenants)
    .where(eq(tenants.slug, 'pink-outdoor'))
    .limit(1);
  const flagship = flagshipRows[0] ?? null;

  const ownerRoleRows = await db
    .select()
    .from(roles)
    .where(eq(roles.code, isSuper ? 'super_admin' : 'owner'))
    .limit(1);
  const roleRow = ownerRoleRows[0] ?? null;

  let branchId: number | null = null;
  if (flagship) {
    const brRows = await db.select().from(branches).where(eq(branches.tenantId, flagship.id)).limit(1);
    branchId = brRows[0]?.id ?? null;
  }

  const [created] = await db
    .insert(users)
    .values({
      uid,
      email,
      name: name || email.split('@')[0] || 'Owner',
      tenantId: flagship ? flagship.id : null,
      branchId,
      roleId: roleRow?.id ?? null,
      isSuperAdmin: isSuper,
      isActive: true,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: { email, lastLoginAt: new Date() },
    })
    .returning();

  return {
    id: created.id,
    uid: created.uid,
    email: created.email,
    name: created.name,
    tenantId: created.tenantId,
    branchId: created.branchId,
    roleId: created.roleId,
    roleCode: created.isSuperAdmin ? 'super_admin' : roleRow?.code ?? 'owner',
    isSuperAdmin: created.isSuperAdmin,
  };
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan masuk terlebih dahulu.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Token autentikasi kosong.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const userCtx = await syncFirebaseUser(decoded.uid, decoded.email ?? '', decoded.name);
    req.authUser = userCtx;

    // Server-side tenant isolation: normal users are ALWAYS pinned to their own tenantId.
    // Only verified Super Admins may explicitly switch workspace context via x-tenant-id header.
    let resolvedTenantId = userCtx.tenantId;
    const requestedTenantHeader = req.headers['x-tenant-id'];
    if (userCtx.isSuperAdmin && typeof requestedTenantHeader === 'string' && /^\d+$/.test(requestedTenantHeader)) {
      const targetId = Number(requestedTenantHeader);
      const exists = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.id, targetId)).limit(1);
      if (exists[0]) resolvedTenantId = targetId;
    }

    req.activeTenantId = resolvedTenantId ?? undefined;
    next();
  } catch (error) {
    console.error('Auth verification failed:', error);
    res.status(401).json({ error: 'Token tidak valid atau sesi telah berakhir.' });
  }
};

export const requireTenant = (req: AuthRequest, res: Response, next: NextFunction): void => {
  if (!req.activeTenantId) {
    res.status(403).json({ error: 'Akun belum terhubung dengan workspace bisnis rental.' });
    return;
  }
  next();
};

export const requireSuperAdmin = (req: AuthRequest, res: Response, next: NextFunction): void => {
  if (!req.authUser?.isSuperAdmin) {
    res.status(403).json({ error: 'Akses ditolak. Hanya Super Admin yang diizinkan.' });
    return;
  }
  next();
};

export async function recordAudit(
  req: AuthRequest,
  action: string,
  entityType: string,
  entityId: string | number,
  details: Record<string, unknown> = {},
) {
  try {
    await db.insert(auditLogs).values({
      tenantId: req.activeTenantId ?? req.authUser?.tenantId ?? null,
      userId: req.authUser?.id ?? null,
      userEmail: req.authUser?.email ?? '',
      action,
      entityType,
      entityId: String(entityId),
      details,
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}
