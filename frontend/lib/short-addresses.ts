/**
 * Short addresses for posters and sharing: laisiangtho.siamsil.org opens siamsil.org/bible. They only redirect. Every page has
 * one home on siamsil.org, so search engines see one site, and saved words, notes and church records (kept per address by the
 * browser) stay together. Each name also needs a DNS record and a domain in Coolify (docs/DEPLOY_COOLIFY.md, "Short addresses").
 */
export const SHORT_ADDRESSES = {
  dictionary: "/zomidictionary",
  translate: "/zomitranslate",
  laisiangtho: "/bible",
  library: "/library",
  learn: "/learning",
  church: "/church-manager/index.html",
} as const;

const SITE = "https://siamsil.org";

/** The front of a short address opens its page (a search such as ?q=water comes along); any other path opens on the main site. */
export function shortAddressRedirects() {
  return Object.entries(SHORT_ADDRESSES).flatMap(([name, page]) => {
    const has = [{ type: "host" as const, value: `${name}\\.siamsil\\.org` }];
    return [
      { source: "/", has, destination: `${SITE}${page}`, permanent: true },
      { source: "/:path+", has, destination: `${SITE}/:path+`, permanent: true },
    ];
  });
}
