import { browser } from '$app/environment';
import { background_save_take } from '$lib/save/background_save';
import { type Page, page_can_be_saved, page_of_tab } from '$lib/save/page';
import type { PageSaved } from '$lib/save/page_save';
import { saves_failed_get } from '$lib/save/saves_failed';
import type { LayoutLoad } from './$types';

export const prerender = true;

interface PopupData {
    /** The page of the active tab. */
    page_current: Page;
    /** The pages of all tabs of the window that can be saved. */
    pages_of_window: Page[];
    pages_failed: Page[];
    /** A save by the shortcut or the right-click menu that the user did not see yet. */
    background_save: PageSaved | null;
}

/** Runs one time for each opening of the popup, because it reads nothing from the URL. */
export const load: LayoutLoad = async (): Promise<PopupData> => {
    // The build prerenders the pages, and there is no `chrome` in Node.
    const guard_build = !browser;
    if (guard_build) {
        return { page_current: { url: '', name: null }, pages_of_window: [], pages_failed: [], background_save: null };
    }

    const [tabs, pages_failed, background_save] = await Promise.all([
        chrome.tabs.query({ lastFocusedWindow: true }),
        saves_failed_get(),
        background_save_take()
    ]);
    const tab_active = tabs.find((tab) => tab.active);
    return {
        page_current: tab_active ? page_of_tab(tab_active) : { url: '', name: null },
        pages_of_window: tabs.map(page_of_tab).filter(page_can_be_saved),
        pages_failed,
        background_save
    };
};
