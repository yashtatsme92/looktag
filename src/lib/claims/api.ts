import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { PublicError } from "@/lib/errors/public-error";
import { requestClientIp } from "@/lib/auth/request-client-ip.server";
import { allowNativeNonceIssue } from "@/lib/auth/native-nonce";
import { startClaim, confirmClaim, readClaimPreview, resendClaimCode } from "@/server/services/claims";

export const getClaimPreview = createServerFn({ method: "GET" })
  .validator((token: string) => token.slice(0, 100))
  .handler(async ({ data: token }) => {
    if (!allowNativeNonceIssue(`claim-preview:${requestClientIp() ?? "unknown"}`)) {
      throw new PublicError("Too many requests. Try again shortly.", { status: 429 });
    }
    return readClaimPreview(await getSql(), token);
  });

export const beginClaim = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { token: string; email?: string }) => ({
    token: input.token.slice(0, 100),
    email: typeof input.email === "string" ? input.email.slice(0, 320) : undefined,
  }))
  .handler(async ({ context, data }) => startClaim(await getSql(), data.token, context.userId, {}, { email: data.email }));

export const verifyClaimCode = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { token: string; code: string }) => ({
    token: input.token.slice(0, 100),
    code: input.code.slice(0, 32),
  }))
  .handler(async ({ context, data }) => confirmClaim(await getSql(), data.token, context.userId, data.code));

export const resendClaimVerification = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { token: string; email?: string }) => ({
    token: input.token.slice(0, 100),
    email: typeof input.email === "string" ? input.email.slice(0, 320) : undefined,
  }))
  .handler(async ({ context, data }) => resendClaimCode(await getSql(), data.token, context.userId, {}, { email: data.email }));
