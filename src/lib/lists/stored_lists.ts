import type { LiliOutput, Link } from '$lib/api/openapi';
import { inbox_store, user_lilis } from '$lib/stores.svelte';

/** Changes the stored lists in the same way as the API did, so that the next view shows the correct state at once. */
export function stored_links_move(links: Link[], list_id: string | null) {
    const ids = links.map(({ id }) => id);
    function changed(list: LiliOutput): LiliOutput {
        const others = list.links.filter(({ id }) => !ids.includes(id));
        const links_new = list.id === list_id ? [...links, ...others] : others;
        return { ...list, links: links_new, n_links: list.n_links + links_new.length - list.links.length };
    }
    if (inbox_store.value) inbox_store.value = changed(inbox_store.value);
    user_lilis.value = user_lilis.value.map(changed);
}
