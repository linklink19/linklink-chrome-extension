import { browser } from '$app/environment';
import type { AccountInfo, LiliOutput, NameRecord } from '$lib/api/openapi';

/** A value that components and modules share. Read and write `value`. */
class Store<T> {
    value: T = $state.raw()!;

    constructor(value_initial: T) {
        this.value = value_initial;
    }
}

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

// Auth / Account
export const account_info_store = new LocalStorageStore<AccountInfo | null>('account_info', null);

export enum AuthStatus {
    unknown,
    logged_out,
    refreshing,
    logged_in
}
export const auth_status = new Store<AuthStatus>(AuthStatus.unknown);

export type ClientStatus = {
    saving_all_tabs: boolean;
    show_list_selection: boolean;
};
export const client_status = new Store<ClientStatus>({ saving_all_tabs: false, show_list_selection: false });

export type ClientSettings = {
    target_lili?: NameRecord | null;
    show_current_list: boolean;
};
export const client_settings = new LocalStorageStore<ClientSettings>('extension_client_settings', {
    target_lili: undefined,
    show_current_list: false
});

export const current_lili = new LocalStorageStore<LiliOutput | null>('current_lili', null);
export const user_lilis = new LocalStorageStore<LiliOutput[]>('user_lilis', []);

export const current_tab = new Store<chrome.tabs.Tab | null>(null);
export const current_tabs = new Store<chrome.tabs.Tab[]>([]);

export const pinned_extension_page = new LocalStorageStore<string | null>('pinned_extension_page', null);
export const pinned_lili_ids = new LocalStorageStore<string[]>('pinned_lili_ids', []);
