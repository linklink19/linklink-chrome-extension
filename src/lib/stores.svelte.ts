import { browser } from '$app/environment';
import type { AccountInfo, LiliOutput } from '$lib/api/openapi';

/** Keeps the value as JSON in `localStorage`, also when a different page of the extension changes it. */
class LocalStorageStore<T> {
    #key: string;
    // Raw, because only `set value` writes to `localStorage`: a change inside of an object would be lost.
    #value: T = $state.raw()!;

    constructor(key: string, value_initial: T) {
        this.#key = key;
        this.#value = value_initial;
        if (!browser) return;

        const json = localStorage.getItem(key);
        if (json) this.#value = JSON.parse(json);
        window.addEventListener('storage', (event) => {
            if (event.key === key) this.#value = event.newValue ? JSON.parse(event.newValue) : value_initial;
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
export const account_info_store = new LocalStorageStore<AccountInfo | null>('account_info', null);
export const user_lilis = new LocalStorageStore<LiliOutput[]>('user_lilis', []);
/** The list that is open. If the popup closes with it, the next popup opens it again. */
export const lili_id_open = new LocalStorageStore<string | null>('lili_id_open', null);
export const pinned_lili_ids = new LocalStorageStore<string[]>('pinned_lili_ids', []);
