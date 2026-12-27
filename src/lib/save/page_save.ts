import type { LinkSaved } from '$lib/api/openapi';
import { inbox_link_save } from './inbox_api';
import type { Page } from './page';
import { saves_failed_add, saves_failed_remove } from './saves_failed';

export interface PageSaved extends LinkSaved {
    page: Page;
}

/** Saves the page to the inbox. If that fails, the extension keeps the page for a new try. */
export async function page_save(page: Page): Promise<PageSaved> {
    // First, so that the page is not lost if the user closes the popup during the save.
    await saves_failed_add([page]);
    const saved = await inbox_link_save(page);
    await saves_failed_remove([page]);
    return { ...saved, page: { url: page.url, name: page.name ?? saved.link.name } };
}
