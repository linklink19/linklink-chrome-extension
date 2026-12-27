// The pages that are not saved yet, for example because there was no connection. The popup offers to save them again.
import { is_object } from '../start/stored.ts';
import type { Page } from './page';

const KEY = 'saves_failed';
const PAGES_MAX = 50;

export async function saves_failed_get(): Promise<Page[]> {
    const { [KEY]: pages } = await chrome.storage.local.get<{ [KEY]?: unknown }>(KEY);
    return Array.isArray(pages) ? pages.filter((page) => is_object(page) && typeof page.url === 'string') : [];
}

const others_get = async (pages: Page[]) =>
    (await saves_failed_get()).filter(({ url }) => !pages.some((page) => page.url === url));

export async function saves_failed_add(pages: Page[]) {
    await chrome.storage.local.set({ [KEY]: [...(await others_get(pages)), ...pages].slice(-PAGES_MAX) });
}

export async function saves_failed_remove(pages: Page[]) {
    await chrome.storage.local.set({ [KEY]: await others_get(pages) });
}

export async function saves_failed_clear() {
    await chrome.storage.local.remove(KEY);
}
