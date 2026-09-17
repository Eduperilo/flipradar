export function canonicalizeLocalOrigin(origin: string): string {
  const url = new URL(origin);
  if (url.hostname === "localhost") url.hostname = "127.0.0.1";
  return url.origin;
}

export function getAuthCallbackUrl(origin: string): string {
  const callback = new URL("/auth/callback", canonicalizeLocalOrigin(origin));
  callback.search = "";
  callback.hash = "";
  return callback.toString();
}

export function getPasswordRecoveryUrl(origin: string): string {
  const callback = new URL(getAuthCallbackUrl(origin));
  callback.searchParams.set("next", "/redefinir-senha");
  return callback.toString();
}

export function authCallbackDestination(next: string | null): string {
  return next === "/redefinir-senha" ? next : "/dashboard";
}

export function hasAuthError(parameters: { error?: string; error_code?: string }): boolean {
  return Boolean(parameters.error || parameters.error_code);
}
