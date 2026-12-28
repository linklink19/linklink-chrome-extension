import type { AccountInfo } from '$lib/api/openapi';
import { lists } from '$lib/save/list_targets.svelte';
import { saves_failed_clear } from '$lib/save/saves_failed';
import { account_info_store, inbox_store, lili_id_open, pinned_lili_ids_account } from '$lib/stores.svelte';
import { login } from './account';

// Without an account, the layout shows the login view, also if the login ends while the popup is open.
login.onload = (account) => {
    const is_same = account?.username === account_info_store.value?.username;
    if (!is_same) lists.forget();
    account_info_store.value = account;
};

let check: Promise<AccountInfo | null> | null = null;
let is_done = $state(false);

export const account_status = {
    /** True after the first answer, also when it was an error. */
    get is_checked() {
        return is_done;
    }
};

/** Checks the login one time for each opening of the popup. After an error, the next call checks again. */
export function account_check(): Promise<AccountInfo | null> {
    check ??= login
        .load()
        .catch((error) => {
            check = null;
            throw error;
        })
        .finally(() => (is_done = true));
    return check;
}

/** Removes what belongs to the account. The website ends the session itself. */
export async function account_forget() {
    account_info_store.value = null;
    inbox_store.value = null;
    lists.forget();
    pinned_lili_ids_account.value = [];
    lili_id_open.value = null;
    await saves_failed_clear();
}
