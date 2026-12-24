// The result of a save without the popup (shortcut, right-click menu), for the popup that opens next.
import type { PageSaved } from './page_save';

const KEY = 'background_save';
const KEY_SAVE_VIEW = 'save_view_wanted';

export async function background_save_set(saved: PageSaved) {
    await chrome.storage.session.set({ [KEY]: saved });
}

/** The next popup must show the page to save, and not the last list. */
export const save_view_want = () => chrome.storage.session.set({ [KEY_SAVE_VIEW]: true });

/** Gives the answer one time only. */
export async function save_view_wanted_take(): Promise<boolean> {
    const { [KEY_SAVE_VIEW]: is_wanted } = await chrome.storage.session.get<{ [KEY_SAVE_VIEW]?: boolean }>(
        KEY_SAVE_VIEW
    );
    await chrome.storage.session.remove(KEY_SAVE_VIEW);
    return is_wanted === true;
}

export async function background_save_clear() {
    await chrome.storage.session.remove(KEY);
    await chrome.action.setBadgeText({ text: '' });
}

/** Gives the result one time only. */
export async function background_save_take(): Promise<PageSaved | null> {
    const { [KEY]: saved } = await chrome.storage.session.get<{ [KEY]?: PageSaved }>(KEY);
    await background_save_clear();
    return saved ?? null;
}
