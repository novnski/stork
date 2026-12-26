const DEFAULT_PROJECT_SITE_URL = "https://github.com/novnski/acvila";

function resolveProjectSiteUrl(override: string | undefined): URL {
  try {
    const url = new URL(override?.trim() || DEFAULT_PROJECT_SITE_URL);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return new URL(DEFAULT_PROJECT_SITE_URL);
    }

    url.search = "";
    url.hash = "";
    url.pathname = `${url.pathname.replace(/\/+$/, "")}/`;
    return url;
  } catch {
    return new URL(DEFAULT_PROJECT_SITE_URL);
  }
}

const PROJECT_SITE_URL = resolveProjectSiteUrl(process.env.EXPO_PUBLIC_MARKETING_SITE_URL);

function projectDocumentUrl(path: string): string {
  return new URL(path, PROJECT_SITE_URL).toString();
}

const LICENSE_URL = projectDocumentUrl("blob/main/LICENSE");
const SECURITY_POLICY_URL = projectDocumentUrl("blob/main/SECURITY.md");
export const LEGAL_URL = projectDocumentUrl("");

const ALLOWED_LEGAL_DOCUMENT_URLS = [LEGAL_URL, LICENSE_URL, SECURITY_POLICY_URL] as const;

function webDocumentIdentity(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;

    const pathname = url.pathname.replace(/\/+$/, "") || "/";
    return `${url.origin}${pathname}`;
  } catch {
    return null;
  }
}

const ALLOWED_LEGAL_DOCUMENT_IDENTITIES = new Set(
  ALLOWED_LEGAL_DOCUMENT_URLS.map(webDocumentIdentity).filter(
    (value): value is string => value !== null,
  ),
);

export function isLegalDocumentUrl(value: string): boolean {
  const identity = webDocumentIdentity(value);
  return identity !== null && ALLOWED_LEGAL_DOCUMENT_IDENTITIES.has(identity);
}
