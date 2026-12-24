import { page_can_be_saved } from '$lib/save/page';

/** The icon of the site. Google gets only the host name, not the full address. */
export function favicon_src(url: string | null): string {
    const guard_no_site = url === null || !page_can_be_saved({ url, name: null }) || !URL.canParse(url);
    if (guard_no_site) return '/favicon.svg';
    return `https://www.google.com/s2/favicons?sz=32&domain=${new URL(url).hostname}`;
}
