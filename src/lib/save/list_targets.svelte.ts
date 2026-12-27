import type { InboxTarget, LiliOutput } from '$lib/api/openapi';
import { error_text } from '$lib/api_request';
import { id_real } from '$lib/background/task_send.svelte';
import { account_has_pins, pinned_ids, pins_read } from '$lib/lists/pins.svelte';
import { inbox_store } from '$lib/stores.svelte';
import { inbox_get, inbox_targets_get } from './inbox_api';

export interface ListOption extends InboxTarget {
    /** False for a pinned list of someone else that the user can only read. */
    can_edit: boolean;
}

const option_of_target = (target: InboxTarget): ListOption => ({ ...target, can_edit: true });
const option_of_list = ({ id, name, n_links, color, permissions }: LiliOutput): ListOption => ({
    id,
    name,
    n_links,
    color,
    can_edit: permissions.includes('edit')
});

class ListTargets {
    /** The own lists, last edited first, then the pinned ones of other users. Null until the API answers. */
    #options = $state.raw<ListOption[] | null>(null);
    /** The pinned lists of other users, with their links. */
    lists_foreign: LiliOutput[] = [];
    error = $state('');
    #loading: Promise<void> | null = null;

    /** The pinned lists come first. Null until the API answers. */
    all = $derived.by(() => {
        if (this.#options === null) return null;
        const options = this.#options.map((option) => ({ ...option, id: id_real(option.id) }));
        const ids = pinned_ids();
        const pinned = ids.flatMap((id) => options.find((list) => list.id === id) ?? []);
        return [...pinned, ...options.filter(({ id }) => !ids.includes(id))];
    });

    /** Asks the API one time. After an error, the next call asks again. */
    async load() {
        this.error = '';
        this.#loading ??= this.#load();
        try {
            await this.#loading;
        } catch (reason) {
            this.#loading = null;
            this.error = error_text(reason);
        }
    }

    async #load() {
        // Together, because pins that come later would move the rows.
        const [targets, pinned] = await Promise.all([inbox_targets_get(), pinned_lists_get()]);
        const ids = targets.map(({ id }) => id);
        this.lists_foreign = pinned.filter(({ id }) => !ids.includes(id));
        this.#options = [...targets.map(option_of_target), ...this.lists_foreign.map(option_of_list)];
    }

    /** Also adds the list if it is new. */
    links_count_change({ id, name }: { id: string; name: string }, change: number) {
        if (this.#options === null) return;
        const is_known = this.#options.some((list) => id_real(list.id) === id_real(id));
        this.#options = is_known
            ? this.#options.map((list) =>
                  id_real(list.id) === id_real(id) ? { ...list, n_links: list.n_links + change } : list
              )
            : [{ id, name, n_links: change, color: null, can_edit: true }, ...this.#options];
    }

    remove(id: string) {
        this.#options = this.#options?.filter((list) => id_real(list.id) !== id_real(id)) ?? null;
    }
}

/**
 * The lists of the popup. All views use the same ones, so that no view loads them again. While the popup is open, only a
 * pin or a new list changes their sequence.
 */
export const lists = new ListTargets();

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
