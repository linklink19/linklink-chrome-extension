// Gives the bookmarks of the browser to the import on the website, one time for each click on "Import bookmarks".
import { WEBSITE_URL } from '$lib/constants';

/** The website reads the same shape. */
interface BookmarkFolder {
    name: string;
    /** A place of the browser, such as the bookmarks bar. */
    is_root: boolean;
    links: { name: string; url: string }[];
    folders: BookmarkFolder[];
}

const PERMISSION = { permissions: ['bookmarks' as const] };
const KEY = 'bookmarks_wanted';
/** The root itself, and in it the bookmarks bar and the other places. */
const ROOT_LEVELS_COUNT = 2;

/** After a click only, because the browser asks the user for the permission. */
export async function bookmarks_import() {
    // Firefox and Safari let no website talk to an extension, so the user takes a file there.
    if (__BROWSER_NAME__ !== 'chrome') await chrome.tabs.create({ url: `${WEBSITE_URL}/import` });
    else if (await chrome.permissions.contains(PERMISSION)) await import_open();
    // The service worker opens the page, because the question of the browser can close the popup.
    else await chrome.permissions.request(PERMISSION);
}

/** Only `bookmarks_import` asks for a permission. */
export async function permission_added({ permissions }: chrome.permissions.Permissions) {
    if (permissions?.includes('bookmarks')) await import_open();
}

async function import_open() {
    await chrome.storage.session.set({ [KEY]: true });
    await chrome.tabs.create({ url: `${WEBSITE_URL}/import#extension=${chrome.runtime.id}` });
}

/** `null` if the user did not click before. */
export async function bookmarks_take(origin: string | undefined): Promise<BookmarkFolder | null> {
    const { [KEY]: is_wanted } = await chrome.storage.session.get<{ [KEY]?: boolean }>(KEY);
    if (!is_wanted || origin !== new URL(WEBSITE_URL).origin) return null;
    await chrome.storage.session.remove(KEY);
    const [root] = await chrome.bookmarks.getTree();
    return folder_of(root, 0);
}

function folder_of({ title, children = [] }: chrome.bookmarks.BookmarkTreeNode, level: number): BookmarkFolder {
    return {
        name: title,
        is_root: level < ROOT_LEVELS_COUNT,
        links: children.flatMap(({ title, url }) => (url ? [{ name: title, url }] : [])),
        folders: children.filter(({ url }) => !url).map((child) => folder_of(child, level + 1))
    };
}
