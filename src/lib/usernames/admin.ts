import { createServerFn } from '@tanstack/react-start';
import { adminMiddleware } from '@/lib/auth/middleware';
import { getSql } from '@/lib/db';
import { PublicError } from '../errors/public-error';

async function action(fn: () => Promise<unknown>) {
  try { await fn(); } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.includes('username_taken') || message.includes('duplicate key')) throw new PublicError("That one's taken");
    if (message.includes('username_') || message.includes('invalid_settings')) throw new PublicError("Can't use that one");
    throw error;
  }
  return { ok: true as const };
}
const text = (value: unknown) => value instanceof Date ? value.toISOString() : value == null ? null : String(value);
export const getUsernameAdmin = createServerFn({ method: 'GET' }).middleware([adminMiddleware]).handler(async () => {
  const sql = await getSql();
  const [settings] = await sql<{ hold_days: 30 | 90 | 365 | null; cooldown_days: number }>`select hold_days,cooldown_days from username_settings where id='default'`;
  const reserved = await sql<{name:string;locked:boolean}>`select name,locked from username_reserved order by name`;
  const redirects = await sql<{old_handle:string;user_id:string|null;expires_at:unknown}>`select old_handle,user_id,expires_at from username_redirects where expires_at is null or expires_at > now() order by old_handle`;
  const log = await sql<{id:number;action:string;old_handle:string|null;new_handle:string|null;user_id:string|null;actor_id:string|null;reason:string|null;created_at:unknown;expires_at:unknown}>`select id,action,old_handle,new_handle,user_id,actor_id,reason,created_at,expires_at from username_audit order by id desc`;
  return { settings: { holdDays: settings!.hold_days, cooldownDays: settings!.cooldown_days }, reserved, redirects: redirects.map(r => ({oldHandle:r.old_handle,userId:r.user_id,expiresAt:text(r.expires_at)})), log: log.map(r => ({id:Number(r.id),action:r.action,oldHandle:r.old_handle,newHandle:r.new_handle,userId:r.user_id,actorId:r.actor_id,reason:r.reason,createdAt:text(r.created_at)!,expiresAt:text(r.expires_at)})) };
});
export const updateUsernameSettings = createServerFn({method:'POST'}).middleware([adminMiddleware]).validator((input:{holdDays:30|90|365|null;cooldownDays:number}) => input).handler(async ({data,context}) => {
  if (![30,90,365,null].includes(data.holdDays) || !Number.isInteger(data.cooldownDays) || data.cooldownDays < 0 || data.cooldownDays > 90) throw new PublicError('Invalid settings');
  const sql=await getSql(); return action(() => sql`select username_admin_settings(${context.userId},${data.holdDays},${data.cooldownDays})`);
});
export const addReservedUsername = createServerFn({method:'POST'}).middleware([adminMiddleware]).validator((input:{name:string}) => input).handler(async ({data,context}) => { const sql=await getSql(); return action(() => sql`select username_admin_reserve(${context.userId},${typeof data.name === 'string' ? data.name.trim() : ''},true)`); });
export const removeReservedUsername = createServerFn({method:'POST'}).middleware([adminMiddleware]).validator((input:{name:string}) => input).handler(async ({data,context}) => { const sql=await getSql(); return action(() => sql`select username_admin_reserve(${context.userId},${typeof data.name === 'string' ? data.name.trim() : ''},false)`); });
export const releaseUsername = createServerFn({method:'POST'}).middleware([adminMiddleware]).validator((input:{name:string}) => input).handler(async ({data,context}) => { const sql=await getSql(); return action(() => sql`select username_admin_release(${context.userId},${typeof data.name === 'string' ? data.name.trim() : ''})`); });
export const forceRenameUsername = createServerFn({method:'POST'}).middleware([adminMiddleware]).validator((input:{userId:string}) => input).handler(async ({data,context}) => { const sql=await getSql(); return action(() => sql`select username_force_rename(${data.userId},${context.userId})`); });
