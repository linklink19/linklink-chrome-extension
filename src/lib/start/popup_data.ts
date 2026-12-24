// What the popup needs before it can show something. A part that fails must not leave an empty popup.
import { background_save_take, save_view_wanted_take } from '../save/background_save.ts';
import { type Page, page_can_be_saved, page_of_tab } from '../save/page.ts';
import type { PageSaved } from '../save/page_save';
import { saves_failed_get } from '../save/saves_failed.ts';

export interface PopupData {
    /** The page of the active tab. */
    page_current: Page;
    /** The pages of all tabs of the window that can be saved. */
    pages_of_window: Page[];
    pages_failed: Page[];
    /** A save by the shortcut or the right-click menu that the user did not see yet. */
    background_save: PageSaved | null;
    /** The list that was open when the popup closed. Null if the save view has something to tell. */
    lili_id_reopen: string | null;
    /** Chrome did not give all parts. */
    has_error: boolean;
}

export const PAGE_NONE: Page = { url: '', name: null };
export const READ_MS_MAX = 2000;

export async function popup_data_read(lili_id_open: string | null, read_ms_max = READ_MS_MAX): Promise<PopupData> {
    let has_error = false;

    /** Never fails, and never waits longer than the limit. */
    async function read<T>(part: () => Promise<T>, value_default: T): Promise<T> {
        let timer: ReturnType<typeof setTimeout>;
        const limit = new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error(`No answer in ${read_ms_max} ms`)), read_ms_max);
        });
        try {
            return await Promise.race([part(), limit]);
        } catch (error) {
            console.warn(error);
            has_error = true;
            return value_default;
        } finally {
            clearTimeout(timer!);
        }
    }

    const [tabs, pages_failed, background_save, is_save_view_wanted] = await Promise.all([
        read(() => chrome.tabs.query({ lastFocusedWindow: true }), []),
        read(saves_failed_get, []),
        read(background_save_take, null),
        read(save_view_wanted_take, false)
    ]);
    const has_news = has_error || is_save_view_wanted || background_save !== null || pages_failed.length > 0;
    const tab_active = tabs.find((tab) => tab.active);
    return {
        page_current: tab_active ? page_of_tab(tab_active) : PAGE_NONE,
        pages_of_window: tabs.map(page_of_tab).filter(page_can_be_saved),
        pages_failed,
        background_save,
        lili_id_reopen: has_news ? null : lili_id_open,
        has_error
    };
}
