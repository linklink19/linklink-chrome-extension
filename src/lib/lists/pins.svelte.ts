// The pinned lists. They belong to the account, so the start page of the website shows the same ones.
import { ApiError, type LiliOutput, PinService } from '$lib/api/openapi';
import { api_request, RefusedError } from '$lib/api_request';
import { inbox_store, pinned_lili_ids, pinned_lili_ids_account } from '$lib/stores.svelte';

/** The API refuses more pins than this. */
const PINS_COUNT_MAX = 100;

interface PinChange {
    lili_id: string;
    is_pinned: boolean;
}

/** The changes that the API did not answer yet. Without its change, a pin is again as before. */
let changes = $state.raw<PinChange[]>([]);

/** An API without pins does not send this field. Then the pins stay in the browser. */
export const account_has_pins = () => inbox_store.value?.pinned !== undefined;

/** The pins to show, in their sequence. The ones that are only in this browser come last. */
export function pinned_ids(): string[] {
    const ids_account = pinned_lili_ids_account.value;
    let ids = [...ids_account, ...ids_without(pinned_lili_ids.value, ids_account)];
    for (const { lili_id, is_pinned } of changes) {
        ids = ids_without(ids, [lili_id]);
        if (is_pinned) ids.push(lili_id);
    }
    return ids;
}

export async function pin_set(lili_id: string, is_pinned: boolean) {
    if (!account_has_pins()) {
        const others = ids_without(pinned_lili_ids.value, [lili_id]);
        pinned_lili_ids.value = is_pinned ? [...others, lili_id] : others;
        return;
    }
    const change = { lili_id, is_pinned };
    changes = [...changes, change];
    try {
        await in_sequence(async () => {
            pinned_lili_ids_account.value = is_pinned
                ? await pins_add([lili_id])
                : await api_request(() => PinService.pinLiliIdDelete({ liliId: lili_id }));
            pinned_lili_ids.value = ids_without(pinned_lili_ids.value, [lili_id]);
        });
    } finally {
        changes = changes.filter((other) => other !== change);
    }
    // The API leaves out such a list without an error.
    const guard_list_absent = is_pinned && !pinned_lili_ids_account.value.includes(lili_id);
    if (guard_list_absent) throw new RefusedError('This list does not exist any more, or you cannot open it.');
}

/** Gets the pinned lists of the account. Before, moves the pins of this browser to the account. */
export const pins_read = (): Promise<LiliOutput[]> =>
    in_sequence(async () => {
        const lists = await pinned_lists_get();
        return (await pins_move()) ? await pinned_lists_get() : lists;
    });

async function pinned_lists_get(): Promise<LiliOutput[]> {
    const lists = await api_request(() => PinService.pinGet({}));
    pinned_lili_ids_account.value = lists.map(({ id }) => id);
    return lists;
}

/** True if the account has new pins. If it fails, the pins stay in the browser and the next opening tries again. */
async function pins_move(): Promise<boolean> {
    const ids_account = pinned_lili_ids_account.value;
    pinned_lili_ids.value = ids_without(pinned_lili_ids.value, ids_account);
    // The API accepts all of them or none. The ones without a place stay in the browser.
    const ids = pinned_lili_ids.value.slice(0, PINS_COUNT_MAX - ids_account.length);
    if (ids.length === 0) return false;
    try {
        pinned_lili_ids_account.value = await pins_add(ids);
    } catch (error) {
        console.warn(error);
        return false;
    }
    // Also the lists that the API left out, because the user cannot open them any more.
    pinned_lili_ids.value = ids_without(pinned_lili_ids.value, ids);
    return true;
}

async function pins_add(lili_ids: string[]): Promise<string[]> {
    try {
        return await api_request(() => PinService.pinPost({ requestBody: { lili_ids } }));
    } catch (error) {
        // The API says how many pins are possible.
        if (error instanceof ApiError && error.status === 400) throw new RefusedError(error.body.detail);
        throw error;
    }
}

let request_last: Promise<unknown> = Promise.resolve();

/** One request at a time, so that no old answer replaces a newer one. */
function in_sequence<T>(request: () => Promise<T>): Promise<T> {
    const answer = request_last.then(request);
    request_last = answer.catch(() => {});
    return answer;
}

const ids_without = (ids: string[], ids_removed: string[]) => ids.filter((id) => !ids_removed.includes(id));
