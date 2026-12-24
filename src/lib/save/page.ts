/** What the user saves. Without a name, the API gets the title of the page. */
export interface Page {
    url: string;
    name: string | null;
}

export function page_of_tab(tab: chrome.tabs.Tab): Page {
    return { url: tab.url ?? '', name: tab.title || null };
}

/** `chrome://` pages and local files do not open on a different computer. */
export const page_can_be_saved = (page: Page) => /^https?:\/\//.test(page.url);
