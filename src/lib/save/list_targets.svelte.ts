import type { InboxTarget, LiliOutput } from '$lib/api/openapi';
import { error_text } from '$lib/api_request';
import { id_is_new } from '$lib/background/task';
import { id_real, tasks_settled } from '$lib/background/task_send.svelte';
import { account_has_pins, pinned_ids, pins_read } from '$lib/lists/pins.svelte';
import { inbox_store, lists_store } from '$lib/stores.svelte';
import { inbox_get, inbox_targets_get } from './inbox_api';

export interface ListOption {
    id: string;
    name: string;
    n_links: number;
    /** False for a pinned list of someone else that the user can only read. */
    can_edit: boolean;
}

const option_of_target = ({ id, name, n_links }: InboxTarget): ListOption => ({ id, name, n_links, can_edit: true });
const option_of_list = ({ id, name, n_links, permissions }: LiliOutput): ListOption => ({
    id,
    name,
    n_links,
    can_edit: permissions.includes('edit')
});

const LOAD_TRIES_MAX = 3;

class ListTargets {
    /**
     * The own lists, last edited first, then the pinned ones of other users. They are from the last opening until the API
     * answers. Null at the first opening.
     */
    #options = $state.raw(lists_store.value);
    /** The lists that the user changed since the answer of the API, the last one first. */
    #ids_edited: string[] = [];
    /** Counts the changes. An answer of the API is too old if this is different from the time of its request. */
    #version = 0;
    /** The pinned lists of other users, with their links. */
    lists_foreign: LiliOutput[] = [];
    error = $state('');
    #loading: Promise<void> | null = null;

    /** The pinned lists come first. Null if there is no answer of the API yet, also not from an earlier opening. */
    all = $derived.by(() => {
        if (this.#options === null) return null;
        const options = this.#options.map((option) => ({ ...option, id: id_real(option.id) }));
        const ids = pinned_ids();
        const pinned = ids.flatMap((id) => options.find((list) => list.id === id) ?? []);
        return [...pinned, ...options.filter(({ id }) => !ids.includes(id))];
    });

    constructor() {
        // Also when the API gives the real id of a new list.
        $effect.root(() => {
            $effect(() => {
                lists_store.value = this.#options_next();
            });
        });
    }

    /** What the API gives at the next opening, so that the rows do not move then: it has the last edited list first. */
    #options_next(): ListOption[] | null {
        if (this.#options === null) return null;
        const options = this.#options
            .map((option) => ({ ...option, id: id_real(option.id) }))
            .filter(({ id }) => !id_is_new(id));
        const ids = this.#ids_edited.map(id_real);
        const edited = ids.flatMap((id) => options.find((option) => option.id === id) ?? []);
        return [...edited, ...options.filter(({ id }) => !ids.includes(id))];
    }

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
        for (let tries = 0; tries < LOAD_TRIES_MAX; tries++) {
            await tasks_settled();
            const version = this.#version;
            // Together, because pins that come later would move the rows.
            const [targets, pinned] = await Promise.all([inbox_targets_get(), pinned_lists_get()]);
            const ids = targets.map(({ id }) => id);
            this.lists_foreign = pinned.filter(({ id }) => !ids.includes(id));
            // The user changed a list in this time, so the answer is too old. But an old one is better than none.
            if (version !== this.#version && this.#options !== null) continue;
            this.#ids_edited = [];
            this.#options = [...targets.map(option_of_target), ...this.lists_foreign.map(option_of_list)];
            return;
        }
    }

    /** For a different account. */
    forget() {
        if (this.#options === null) return;
        this.#version += 1;
        this.#ids_edited = [];
        this.lists_foreign = [];
        this.#loading = null;
        this.#options = null;
    }

    /** Also adds the list if it is new. */
    links_count_change({ id, name }: { id: string; name: string }, change: number) {
        if (this.#options === null) return;
        this.#version += 1;
        this.#ids_edited = [id, ...this.#ids_edited.filter((other) => id_real(other) !== id_real(id))];
        const is_known = this.#options.some((list) => id_real(list.id) === id_real(id));
        this.#options = is_known
            ? this.#options.map((list) =>
                  id_real(list.id) === id_real(id) ? { ...list, n_links: list.n_links + change } : list
              )
            : [{ id, name, n_links: change, can_edit: true }, ...this.#options];
    }

    remove(id: string) {
        this.#version += 1;
        this.#options = this.#options?.filter((list) => id_real(list.id) !== id_real(id)) ?? null;
    }
}

/**
 * The lists of the popup. All views use the same ones, so that no view loads them again. After the answer of the API, only
 * a pin or a new list changes their sequence.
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
