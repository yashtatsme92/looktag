import { createServerFn } from '@tanstack/react-start';
import { authMiddleware } from '@/lib/auth/middleware';
import { getSql } from '@/lib/db';
import { parseHandle, makeHandle } from '../looks/handle';
import { publicCheckLimiter } from './check-limit';
import { PublicError } from '../errors/public-error';
import { USERNAME_INVALID, usernameDbFailure } from './signup';
import { chooseFirstUsername, usernameOnboardingNeeded } from './signup.server';

async function usernameAvailability(rawInput: unknown, userId: string | null) {
    const raw = typeof rawInput === 'string' ? rawInput : '';
    const parsed = parseHandle(raw);
    const username = raw.trim().replace(/^@/, '').toLowerCase();
    const sql = await getSql();
    async function available(name: string) {
      if (!parseHandle(name).ok) return false;
      const rows = await sql<{ taken: boolean }>`select exists(select 1 from username_reserved where key=username_key(${name})) or exists(select 1 from username_namespace where key=username_key(${name}) and not (kind='profile' and owner_id=${userId ?? ''}) and (kind <> 'hold' or expires_at is null or expires_at > now())) as taken`;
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
}

export const checkUsername = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .validator((input: { username: string }) => input)
  .handler(async ({ data, context }) => usernameAvailability(data.username, context.userId));

/** Availability for the email sign-up form (signed out). Advisory only: sign-up re-checks atomically. */
export const checkSignupUsername = createServerFn({ method: 'POST' })
  .validator((input: { username: string }) => ({ username: typeof input?.username === 'string' ? input.username.slice(0, 40) : '' }))
  .handler(async ({ data }) => {
    const { requestClientIp } = await import('@/lib/auth/request-client-ip.server');
    if (!publicCheckLimiter.allow(requestClientIp() ?? 'unknown')) {
      throw new PublicError('Too many checks. Try again in a minute.', { status: 429 });
    }
    return usernameAvailability(data.username, null);
  });

/** One-time pick-a-username step for brand-new Google / Apple / X / native accounts. */
export const completeUsernameOnboarding = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .validator((input: { username: string }) => ({ username: typeof input?.username === 'string' ? input.username : '' }))
  .handler(async ({ data, context }) => {
    const parsed = parseHandle(data.username);
    if (!parsed.ok) throw new PublicError(USERNAME_INVALID);
    const sql = await getSql();
    try {
      return { username: await chooseFirstUsername(sql, context.userId, parsed.value) };
    } catch (error) {
      const failure = usernameDbFailure(error);
      if (failure) throw new PublicError(failure.message, { status: failure.code === 'USERNAME_TAKEN' ? 409 : 400 });
      throw error;
    }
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
  const rows = await sql<{ handle: string }>`select handle from profiles where user_id=${context.userId}`;
  const onboarding = !rows[0]?.handle && await usernameOnboardingNeeded(sql, context.userId);
  return { needed: !rows[0]?.handle, onboarding, username: rows[0]?.handle ?? '' };
});
export const dismissUsernamePrompt = createServerFn({ method: 'POST' }).middleware([authMiddleware]).handler(async ({ context }) => {
  const sql = await getSql();
  await sql`update profiles set username_prompt_done=true where user_id=${context.userId}`;
  return { ok: true as const };
});
