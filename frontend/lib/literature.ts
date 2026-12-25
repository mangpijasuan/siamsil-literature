/** Public discovery routes use the website shell, not the personal app rail. */
export const PUBLIC_WEBSITE_ROUTES = ["/literature", "/signin", "/signup", "/products", "/resources", "/about", "/help", "/zomi-language", "/publisher", "/bookstore", "/pricing", "/privacy", "/terms", "/invite"] as const;

export function isWebsiteRoute(path: string): boolean {
  return PUBLIC_WEBSITE_ROUTES.some((route) => route === path);
}

/**
 * The tools, in one place. The header's Products menu, the phone menu and the tool rail on tool pages are all built from
 * this list, so the same tool has the same name and group everywhere. `plain` marks a static page outside the Next.js app.
 */
export const TOOL_GROUPS = [
  { title: "Language tools", items: [
    { label: "Dictionary", href: "/zomidictionary" },
    { label: "Translate", href: "/zomitranslate" },
    { label: "SI Chat", href: "/chat" },
  ] },
  { title: "Scripture & worship", items: [
    { label: "Bible", href: "/bible" },
    { label: "Songs & Hymns", href: "/songs" },
    { label: "Church Hub", href: "/church-manager/index.html", plain: true },
  ] },
  { title: "Library & learning", items: [
    { label: "Library", href: "/library" },
    { label: "Learn", href: "/learning" },
  ] },
] as const;

export type ToolLink = { label: string; href: string; plain?: boolean };

/** Every tool, flat, in menu order. */
export const PRODUCT_LINKS: readonly ToolLink[] = TOOL_GROUPS.flatMap((group): readonly ToolLink[] => group.items);

/** The site pages that sit beside the tools in the header (and at the end of the phone menu). */
export const SITE_LINKS = [
  { label: "Bookstore", href: "/bookstore" },
  { label: "Publisher", href: "/publisher" },
] as const;

/**
 * The phone tab bar (components/BottomNav.tsx): the five places people go most. Each tab also lights up for the pages
 * under it (`match`). Everything else is in the header's Menu.
 */
export const TAB_BAR = [
  { label: "Dictionary", href: "/zomidictionary", match: ["/zomidictionary"] },
  { label: "Translate", href: "/zomitranslate", match: ["/zomitranslate"] },
  // Bible in the middle, the easiest place to reach with a thumb (owner's choice).
  { label: "Bible", href: "/bible", match: ["/bible"] },
  { label: "Library", href: "/library", match: ["/library", "/songs", "/learning"] },
  { label: "Workspace", href: "/workspace", match: ["/workspace", "/profile"] },
] as const;

/** The tab for a page, or null (the home page, About, a 404 and the like light up no tab). */
export function activeTab(path: string): string | null {
  const tab = TAB_BAR.find(({ match }) => match.some((href) => path === href || path.startsWith(`${href}/`)));
  return tab ? tab.href : null;
}

/** Pages with their own controls pinned to the bottom of the screen have no tab bar: SI Chat's message box. */
export function hidesTabBar(path: string): boolean {
  return path === "/chat" || path.startsWith("/chat/");
}

/** Whether a path belongs to one of the tools (the Products menu shows it as the current section). */
export function isToolPath(path: string): boolean {
  return PRODUCT_LINKS.some(({ href, plain }) => !plain && (path === href || path.startsWith(`${href}/`)));
}

export const RESOURCE_LINKS = [
  { label: "Resources & sources", href: "/resources" },
  { label: "About Zomi", href: "/zomi-language" },
  { label: "Services", href: "/#services" },
  { label: "Plans & pricing", href: "/pricing" },
  { label: "Help", href: "/help" },
  { label: "Invite a friend", href: "/invite" },
] as const;

/** Informational roadmap only; never a checkout offer or entitlement source. */
export const LITERATURE_PLANS = [
  { name: "Free", monthly: "$0", annual: "$0", status: "Available today", features: ["Dictionary and Bible", "Songs & Hymns reader (authorized catalog when available)", "Stored translation lookup", "Reviewed learning phrases", "Browser-local workspace"] },
  { name: "Starter", monthly: "$4.99", annual: "$49.99", status: "Planned", features: ["Everything in Free", "Expanded AI assistance", "Writing and learning tools", "Basic research tools"] },
  { name: "Pro", monthly: "$19.99", annual: "$199.99", status: "Planned", features: ["Everything in Starter", "Advanced AI and research", "Professional publishing tools", "Higher planned usage limits"] },
] as const;
