import type { Link, ListTarget } from '$lib/api/openapi';
import { lists } from './list_targets.svelte';
import { stored_inbox_change } from './stored_inbox';

export interface LinksShift {
    /** Null: the links are new. */
    from: ListTarget | null;
    /** Null: the links are deleted. */
    to: ListTarget | null;
}

/** Changes the numbers of links in the header and in the rows, before the API answers. */
export function links_shift(links: Link[], { from, to }: LinksShift) {
    if (from?.is_inbox || to?.is_inbox) stored_inbox_change(links, to?.is_inbox === true);
    if (from && !from.is_inbox) lists.links_count_change(from, -links.length);
    if (to && !to.is_inbox) lists.links_count_change(to, links.length);
}
