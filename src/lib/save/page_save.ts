import type { LiliOutput, LinkSaved } from '$lib/api/openapi';
import { inbox_link_save } from './inbox_api';
import type { Page } from './page';
import { saves_failed_add, saves_failed_remove } from './saves_failed';

export interface PageSaved extends LinkSaved {
    page: Page;
    inbox_id: string;
    /** The page was in the inbox before this save. */
    is_old: boolean;
}

/** Saves the page to the inbox. If that fails, the extension keeps the page for a new try. */
export async function page_save(page: Page, inbox_load: () => Promise<LiliOutput>): Promise<PageSaved> {
    // First, so that the page is not lost if the user closes the popup during the save.
    await saves_failed_add(page);
    const inbox_before = await inbox_load();
    const saved = await inbox_link_save(page);
    await saves_failed_remove(page);
    const is_old = inbox_before.links.some((link) => link.id === saved.link.id);
    const page_named = { url: page.url, name: page.name ?? saved.link.name };
    return { ...saved, page: page_named, inbox_id: inbox_before.id, is_old };
}
