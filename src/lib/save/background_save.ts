// The result of a save without the popup (shortcut, right-click menu), for the popup that opens next.
import { is_object } from '../start/stored.ts';
import type { PageSaved } from './page_save';

const KEY = 'background_save';
const KEY_SAVE_VIEW = 'save_view_wanted';

export async function background_save_set(saved: PageSaved) {
    await chrome.storage.session.set({ [KEY]: saved });
}

/** False if a popup took the result already. */
export async function background_save_is_waiting(): Promise<boolean> {
    const { [KEY]: saved } = await chrome.storage.session.get<{ [KEY]?: unknown }>(KEY);
    return saved !== undefined;
}

/** The next popup must show the page to save, and not the last list. */
export const save_view_want = () => chrome.storage.session.set({ [KEY_SAVE_VIEW]: true });

/** Gives the answer one time only. */
export async function save_view_wanted_take(): Promise<boolean> {
    const { [KEY_SAVE_VIEW]: is_wanted } = await chrome.storage.session.get<{ [KEY_SAVE_VIEW]?: boolean }>(
        KEY_SAVE_VIEW
    );
    chrome.storage.session.remove(KEY_SAVE_VIEW).catch((error) => console.warn(error));
    return is_wanted === true;
}

export async function background_save_clear() {
    await chrome.storage.session.remove(KEY);
    await chrome.action.setBadgeText({ text: '' });
}

const is_page_saved = (value: unknown): value is PageSaved =>
    is_object(value) &&
    is_object(value.page) &&
    typeof value.page.url === 'string' &&
    is_object(value.link) &&
    typeof value.link.id === 'string' &&
    is_object(value.list) &&
    typeof value.list.id === 'string';

/** Gives the result one time only. */
export async function background_save_take(): Promise<PageSaved | null> {
    const { [KEY]: saved } = await chrome.storage.session.get<{ [KEY]?: unknown }>(KEY);
    // The popup shows the result also if the badge stays.
    background_save_clear().catch((error) => console.warn(error));
    return is_page_saved(saved) ? saved : null;
}
