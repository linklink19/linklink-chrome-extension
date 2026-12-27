import type { InboxTarget } from '$lib/api/openapi';
import { error_text } from '$lib/api_request';
import { account_has_pins, pinned_ids, pins_read } from '$lib/lists/pins.svelte';
import { inbox_store } from '$lib/stores.svelte';
import { inbox_get, inbox_targets_get } from './inbox_api';

/** The lists that a link can go to. They keep their order while the view is open, so that no row moves. */
export class ListTargets {
    /** The pinned lists come first. Null until the API answers. */
    all = $state.raw<InboxTarget[] | null>(null);
    pinned_ids = $state.raw<string[]>([]);
    error = $state('');

    async load() {
        this.error = '';
        try {
            // Together, because pins that come later would move the rows.
            const [targets] = await Promise.all([inbox_targets_get(), pins_refresh()]);
            const ids = pinned_ids();
            const pinned = ids.flatMap((id) => targets.find((list) => list.id === id) ?? []);
            this.pinned_ids = ids;
            this.all = [...pinned, ...targets.filter(({ id }) => !ids.includes(id))];
        } catch (reason) {
            this.error = error_text(reason);
        }
    }

    /** Also adds the list if it is new. */
    links_count_change({ id, name }: { id: string; name: string }, change: number) {
        if (this.all === null) return;
        const is_known = this.all.some((list) => list.id === id);
        this.all = is_known
            ? this.all.map((list) => (list.id === id ? { ...list, n_links: list.n_links + change } : list))
            : [{ id, name, n_links: change }, ...this.all];
    }

    remove(id: string) {
        this.all = this.all?.filter((list) => list.id !== id) ?? null;
    }
}

/** Never fails: without an answer, the last known pins stay, and the user can save the website. */
async function pins_refresh() {
    try {
        // The inbox says if the API has pins.
        if (inbox_store.value === null) {
            const inbox = await inbox_get();
            inbox_store.value ??= inbox;
        }
        if (account_has_pins()) await pins_read();
    } catch (reason) {
        console.warn(reason);
    }
}
