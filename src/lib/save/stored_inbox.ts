import type { Link } from '$lib/api/openapi';
import { inbox_store } from '$lib/stores.svelte';

/**
 * Changes the stored inbox in the same way as the API did, so that its number in the header is correct at once.
 * `list_id` is the list where the links are now. Null: they are in no list.
 */
export function stored_inbox_change(links: Link[], list_id: string | null) {
    const inbox = inbox_store.value;
    if (inbox === null) return;
    const ids = links.map(({ id }) => id);
    const others = inbox.links.filter(({ id }) => !ids.includes(id));
    const links_new = inbox.id === list_id ? [...links, ...others] : others;
    inbox_store.value = { ...inbox, links: links_new, n_links: inbox.n_links + links_new.length - inbox.links.length };
}
