import { browser } from '$app/environment';
import { get_current_tab } from '$lib/chrome_utils';
import { current_tab, current_tabs } from '$lib/stores.svelte';
import type { LayoutLoad } from './$types';

export const prerender = true;

export const load: LayoutLoad = async ({ url }) => {
    // The build prerenders the pages, and there is no `chrome` in Node.
    if (browser) {
        try {
            current_tab.value = await get_current_tab();
        } catch (error) {
            console.error(error);
        }
        try {
            current_tabs.value = await chrome.tabs.query({ currentWindow: true });
        } catch (error) {
            console.error(error);
        }
    }

    return { url: url.pathname };
};
