import type { Link } from '$lib/api/openapi';
import { id_real } from '$lib/background/task_send.svelte';
import { inbox_store } from '$lib/stores.svelte';

/** Puts the links into the stored inbox or takes them out, so that its number in the header is correct at once. */
export function stored_inbox_change(links: Link[], is_in_inbox: boolean) {
    const inbox = inbox_store.value;
    if (inbox === null) return;
    const ids = links.map(({ id }) => id_real(id));
    const others = inbox.links.filter(({ id }) => !ids.includes(id_real(id)));
    const links_new = is_in_inbox ? [...links, ...others] : others;
    inbox_store.value = { ...inbox, links: links_new, n_links: inbox.n_links + links_new.length - inbox.links.length };
}
