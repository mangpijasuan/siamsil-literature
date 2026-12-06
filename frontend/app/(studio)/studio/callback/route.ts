import { NextResponse } from "next/server";

import { FLOW_COOKIE, SESSION_COOKIE, studioConfig } from "@/lib/studio/config";
import { SESSION_COOKIE_OPTIONS } from "@/lib/studio/guard";
import { applyPrivacyHeaders } from "@/lib/studio/headers";
import { completeSignIn, logSignInFailure } from "@/lib/studio/oidc";
import { flowIds, withoutFlowId } from "@/lib/studio/session";
import { sessionStore, studioLimiter } from "@/lib/studio/store";

export const dynamic = "force-dynamic";

const FLOW_COOKIE_OPTIONS = { path: "/", secure: true, httpOnly: true, sameSite: "lax" as const };

function refuse(remaining: string, status = 403) {
  const response = new NextResponse("Sign-in was not completed.", { status, headers: applyPrivacyHeaders(new Headers({ "content-type": "text/plain" })) });
  // Only the flow that was tried is forgotten; another tab's flow in the same browser stays valid.
  if (remaining) response.cookies.set(FLOW_COOKIE, remaining, { ...FLOW_COOKIE_OPTIONS, maxAge: 600 });
  else response.cookies.set(FLOW_COOKIE, "", { ...FLOW_COOKIE_OPTIONS, maxAge: 0 });
  return response;
}

// The provider's redirect. The reason for a refusal is never shown, since it could reveal what is configured.
export async function GET(request: Request) {
  const config = studioConfig();
  if (!config.enabled) return new NextResponse(null, { status: 404 });
  const verdict = studioLimiter().hit("signin", "anonymous");
  if (!verdict.allowed) {
    return new NextResponse("Too many sign-in attempts. Wait a moment and try again.", {
      status: 429, headers: applyPrivacyHeaders(new Headers({ "content-type": "text/plain", "Retry-After": String(verdict.retryAfterSeconds) })),
    });
  }
  const url = new URL(request.url);
  const cookie = request.headers.get("cookie")?.split(/;\s*/).find((part) => part.startsWith(`${FLOW_COOKIE}=`))?.slice(FLOW_COOKIE.length + 1);
  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  const taken = sessionStore().takeFlowForState(flowIds(cookie), state); // single use, and only the flow this state belongs to
  // Only well-formed flow identifiers are ever written back to the cookie, never the raw request value.
  if (!taken || !code || url.searchParams.has("error")) return refuse(flowIds(cookie).join("."));
  const { flow, id: flowId } = taken;
  const remaining = withoutFlowId(cookie, flowId);
  try {
    const identity = await completeSignIn(config, { code, verifier: flow.verifier, nonce: flow.nonce });
    const session = sessionStore().create(identity);
    const response = NextResponse.redirect(new URL("/studio", config.redirectUri!), 302);
    applyPrivacyHeaders(response.headers);
    response.cookies.set(SESSION_COOKIE, session.id, SESSION_COOKIE_OPTIONS);
    if (remaining) response.cookies.set(FLOW_COOKIE, remaining, { ...FLOW_COOKIE_OPTIONS, maxAge: 600 });
    else response.cookies.set(FLOW_COOKIE, "", { ...FLOW_COOKIE_OPTIONS, maxAge: 0 });
    return response;
  } catch (failure) {
    logSignInFailure("callback", failure);
    return refuse(remaining);
  }
}
