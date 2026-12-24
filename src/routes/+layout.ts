import { browser } from '$app/environment';
import { PAGE_NONE, type PopupData, popup_data_read } from '$lib/start/popup_data';
import { lili_id_open } from '$lib/stores.svelte';
import type { LayoutLoad } from './$types';

export const prerender = true;

/** Runs one time for each opening of the popup, because it reads nothing from the URL. */
export const load: LayoutLoad = async (): Promise<PopupData> => {
    if (browser) return popup_data_read(lili_id_open.value);
    // The build prerenders the pages, and there is no `chrome` in Node.
    return {
        page_current: PAGE_NONE,
        pages_of_window: [],
        pages_failed: [],
        background_save: null,
        lili_id_reopen: null,
        has_error: false
    };
};
