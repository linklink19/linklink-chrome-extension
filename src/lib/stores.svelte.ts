import { browser } from '$app/environment';
import type { AccountInfo, LiliOutput } from '$lib/api/openapi';
import type { ListOption } from '$lib/save/list_targets.svelte';
import { is_object, stored_parse } from '$lib/start/stored';

/** Keeps the value as JSON in `localStorage`, also when a different page of the extension changes it. */
class LocalStorageStore<T> {
    #key: string;
    // Raw, because only `set value` writes to `localStorage`: a change inside of an object would be lost.
    #value: T = $state.raw()!;

    constructor(key: string, value_initial: T, is_valid: (value: unknown) => boolean) {
        this.#key = key;
        this.#value = value_initial;
        if (!browser) return;

        this.#value = stored_parse(localStorage.getItem(key), is_valid, value_initial);
        window.addEventListener('storage', (event) => {
            if (event.key === key) this.#value = stored_parse(event.newValue, is_valid, value_initial);
        });
    }

    get value(): T {
        return this.#value;
    }

    set value(value: T) {
        this.#value = value;
        if (browser) localStorage.setItem(this.#key, JSON.stringify(value));
    }
}

/** The account of the last check. With it, the popup shows its content before the API answers. */
export const account_info_store = new LocalStorageStore<AccountInfo | null>(
    'account_info',
    null,
    (value) => is_object(value) && typeof value.name === 'string'
);
/** For its number in the header, and so that it opens at once. */
export const inbox_store = new LocalStorageStore<LiliOutput | null>(
    'inbox',
    null,
    (value) => is_object(value) && Array.isArray(value.links)
);
/** The lists of the last opening without their links, so that they show at once. */
export const lists_store = new LocalStorageStore<ListOption[] | null>(
    'lists',
    null,
    (value) =>
        Array.isArray(value) &&
        value.every((list) => is_object(list) && typeof list.id === 'string' && typeof list.name === 'string')
);
/** The list that is open. If the popup closes with it, the next popup opens it again. */
export const lili_id_open = new LocalStorageStore<string | null>(
    'lili_id_open',
    null,
    (value) => typeof value === 'string'
);
/** The pins that are only in this browser: from an older version of the extension, or because the API has no pins yet. */
export const pinned_lili_ids = new LocalStorageStore<string[]>('pinned_lili_ids', [], Array.isArray);
/** The pins of the account in their sequence, from the last answer of the API. */
export const pinned_lili_ids_account = new LocalStorageStore<string[]>('pinned_lili_ids_account', [], Array.isArray);
