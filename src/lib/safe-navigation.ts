const PRIVATE_PATHS = ["/dashboard", "/analises", "/comparar"] as const;

export function safeWorkspaceDestination(value: string | null | undefined): string {
  if (!value?.startsWith("/") || value.startsWith("//")) return "/dashboard";
  try {
    const url = new URL(value, "http://flipradar.local");
    const allowed = PRIVATE_PATHS.some(
      (path) => url.pathname === path || url.pathname.startsWith(`${path}/`),
    );
    return allowed && url.origin === "http://flipradar.local"
      ? `${url.pathname}${url.search}${url.hash}`
      : "/dashboard";
  } catch {
    return "/dashboard";
  }
}

export function sessionExpiredLoginUrl(currentPath: string): string {
  const next = safeWorkspaceDestination(currentPath);
  return `/login?session=expired&next=${encodeURIComponent(next)}`;
}
