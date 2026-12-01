// The community's phone and website on its home page (Seb, 1 Dec 2026).

/** "tel:" wants the digits (and a leading +); people write spaces. */
export function telUrl(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

/** The website as people say it: no https://, no www., no trailing slash. */
export function siteLabel(website: string): string {
  return website
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/$/, '');
}
