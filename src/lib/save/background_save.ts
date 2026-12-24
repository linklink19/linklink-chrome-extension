// The result of a save without the popup (shortcut, right-click menu), for the popup that opens next.
import type { PageSaved } from './page_save';

const KEY = 'background_save';

export async function background_save_set(saved: PageSaved) {
    await chrome.storage.session.set({ [KEY]: saved });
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
