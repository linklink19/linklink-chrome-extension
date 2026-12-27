import type { InboxTarget, LiliOutput } from '$lib/api/openapi';
import { error_text } from '$lib/api_request';
import { account_has_pins, pinned_ids, pins_read } from '$lib/lists/pins.svelte';
import { inbox_store } from '$lib/stores.svelte';
import { inbox_get, inbox_targets_get } from './inbox_api';

export interface ListOption extends InboxTarget {
    /** False for a pinned list of someone else that the user can only read. */
    can_edit: boolean;
}

const option_of_target = (target: InboxTarget): ListOption => ({ ...target, can_edit: true });
const option_of_list = ({ id, name, n_links, permissions }: LiliOutput): ListOption => ({
    id,
    name,
    n_links,
    can_edit: permissions.includes('edit')
});

/** The lists of the popup. While the view is open, only a pin or a new list changes their sequence. */
export class ListTargets {
    /** The own lists, last edited first, then the pinned ones of other users. Null until the API answers. */
    #options = $state.raw<ListOption[] | null>(null);
    /** The pinned lists of other users, with their links. */
    #lists_foreign: LiliOutput[] = [];
    error = $state('');
    /** Runs after the lists show. If it fails, the user can try it again in the same way as the lists. */
    #onload?: (lists_foreign: LiliOutput[]) => Promise<void>;

    constructor(onload?: (lists_foreign: LiliOutput[]) => Promise<void>) {
        this.#onload = onload;
    }

    /** The pinned lists come first. Null until the API answers. */
    all = $derived.by(() => {
        if (this.#options === null) return null;
        const options = this.#options;
        const ids = pinned_ids();
        const pinned = ids.flatMap((id) => options.find((list) => list.id === id) ?? []);
        return [...pinned, ...options.filter(({ id }) => !ids.includes(id))];
    });

    async load() {
        this.error = '';
        try {
            if (this.#options === null) {
                // Together, because pins that come later would move the rows.
                const [targets, pinned] = await Promise.all([inbox_targets_get(), pinned_lists_get()]);
                const ids = targets.map(({ id }) => id);
                this.#lists_foreign = pinned.filter(({ id }) => !ids.includes(id));
                this.#options = [...targets.map(option_of_target), ...this.#lists_foreign.map(option_of_list)];
            }
            await this.#onload?.(this.#lists_foreign);
        } catch (reason) {
            this.error = error_text(reason);
        }
    }

    /** Also adds the list if it is new. */
    links_count_change({ id, name }: { id: string; name: string }, change: number) {
        if (this.#options === null) return;
        const is_known = this.#options.some((list) => list.id === id);
        this.#options = is_known
            ? this.#options.map((list) => (list.id === id ? { ...list, n_links: list.n_links + change } : list))
            : [{ id, name, n_links: change, can_edit: true }, ...this.#options];
    }

    remove(id: string) {
        this.#options = this.#options?.filter((list) => list.id !== id) ?? null;
    }
}

/** Never fails: without an answer, the last known pins stay, and the user can save the website. */
async function pinned_lists_get(): Promise<LiliOutput[]> {
    try {
        // The inbox says if the API has pins. The stored one can come from an older version of the extension.
        if (!account_has_pins()) inbox_store.value = await inbox_get();
        return account_has_pins() ? await pins_read() : [];
    } catch (reason) {
        console.warn(reason);
        return [];
    }
}
