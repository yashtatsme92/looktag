import { createServerFn } from '@tanstack/react-start';
import { authMiddleware } from '@/lib/auth/middleware';
import { getSql } from '@/lib/db';
import { parseHandle, makeHandle } from '../looks/handle';

export const checkUsername = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .validator((input: { username: string }) => input)
  .handler(async ({ data, context }) => {
    const raw = typeof data.username === 'string' ? data.username : '';
    const parsed = parseHandle(raw);
    const username = raw.trim().replace(/^@/, '').toLowerCase();
    const sql = await getSql();
    async function available(name: string) {
      if (!parseHandle(name).ok) return false;
      const rows = await sql<{ taken: boolean }>`select exists(select 1 from username_reserved where key=username_key(${name})) or exists(select 1 from username_namespace where key=username_key(${name}) and not (kind='profile' and owner_id=${context.userId}) and (kind <> 'hold' or expires_at is null or expires_at > now())) as taken`;
      return !rows[0]?.taken;
    }
    const isAvailable = parsed.ok && await available(username);
    const suggestions: string[] = [];
    if (!isAvailable) {
      const base = makeHandle(username, '').slice(0, 20);
      for (let i = 2; i < 102 && suggestions.length < 3; i++) {
        const candidate = `${base}${i}`;
        if (await available(candidate)) suggestions.push(candidate);
      }
    }
    return { available: isAvailable, username, error: isAvailable ? null : parsed.ok ? "That one's taken" : "Can't use that one", suggestions };
  });

export const getUsernameNotice = createServerFn({ method: 'GET' }).middleware([authMiddleware]).handler(async ({ context }) => {
  const sql = await getSql();
  const rows = await sql<{ handle: string }>`select handle from profiles where user_id=${context.userId} and username_notice=true`;
  return rows[0] ? { username: rows[0].handle } : null;
});
export const dismissUsernameNotice = createServerFn({ method: 'POST' }).middleware([authMiddleware]).handler(async ({ context }) => {
  const sql = await getSql();
  await sql`update profiles set username_notice=false where user_id=${context.userId}`;
  return { ok: true as const };
});
export const getUsernamePrompt = createServerFn({ method: 'GET' }).middleware([authMiddleware]).handler(async ({ context }) => {
  const sql = await getSql();
  const rows = await sql<{ handle: string; username_prompt_done: boolean }>`select handle, username_prompt_done from profiles where user_id=${context.userId}`;
  return { needed: rows[0] ? !rows[0].username_prompt_done : false, username: rows[0]?.handle ?? '' };
});
export const dismissUsernamePrompt = createServerFn({ method: 'POST' }).middleware([authMiddleware]).handler(async ({ context }) => {
  const sql = await getSql();
  await sql`update profiles set username_prompt_done=true where user_id=${context.userId}`;
  return { ok: true as const };
});
