// Saves without the popup: a keyboard shortcut, and an entry in the right-click menu of a page or a link.
import { api_configure } from '$lib/api_configure';
import { task_run } from '$lib/background/task_run';
import type { Task } from '$lib/background/task';
import { bookmarks_take, permission_added } from '$lib/bookmarks';
import {
    background_save_clear,
    background_save_set,
    background_save_is_waiting,
    save_view_want
} from '$lib/save/background_save';
import { link_sorted_get } from '$lib/save/inbox_api';
import { type Page, page_can_be_saved, page_of_tab } from '$lib/save/page';
import { page_save, type PageSaved } from '$lib/save/page_save';

const BADGE_SECONDS = 6;
const WEB_PAGES = ['http://*/*', 'https://*/*'];

api_configure();

chrome.runtime.onInstalled.addListener(async () => {
    await chrome.contextMenus.removeAll();
    // Two entries, but Chrome shows one: a click on a link is not a click on the page.
    chrome.contextMenus.create({
        id: 'save_page',
        title: 'Save website to your LinkLink inbox',
        contexts: ['page'],
        documentUrlPatterns: WEB_PAGES
    });
    chrome.contextMenus.create({
        id: 'save_link',
        title: 'Save link to your LinkLink inbox',
        contexts: ['link'],
        targetUrlPatterns: WEB_PAGES
    });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === 'save_link' && info.linkUrl) save({ url: info.linkUrl, name: null });
    else if (tab) save(page_of_tab(tab));
});

chrome.commands.onCommand.addListener((command, tab) => {
    if (command === 'save_page' && tab) save(page_of_tab(tab));
});

// The popup gives its changes to this worker, so that they finish also if it closes.
chrome.runtime.onMessage.addListener((task: Task, _sender, answer) => {
    task_run(task).then(answer);
    // The answer comes later.
    return true;
});

// The website asks if the extension is installed. Chrome lets only the sites in `externally_connectable` ask.
chrome.runtime.onMessageExternal.addListener((message, sender, answer) => {
    if (message !== 'bookmarks_get') {
        answer(true);
        return;
    }
    bookmarks_take(sender.origin).then(answer, (error) => {
        console.warn(error);
        answer(null);
    });
    // The answer comes later.
    return true;
});

chrome.permissions.onAdded.addListener(permission_added);

/** The badge shows the result. The popup opens only if the user must decide something or cannot see the badge. */
async function save(page: Page) {
    const guard_not_a_web_page = !page_can_be_saved(page);
    if (guard_not_a_web_page) {
        await popup_open();
        return;
    }
    await badge_set('…', '#627182');
    try {
        const saved = await page_save(page);
        await background_save_set(saved);
        await badge_set('✓', '#57de1e');
        const sorted = await page_sorted(saved);
        // The user opened the popup in the meantime, and it shows the result itself.
        if (!(await background_save_is_waiting())) return;
        await background_save_set(sorted);
        // Safari does not have this function.
        const { isOnToolbar: is_badge_visible } =
            __BROWSER_NAME__ === 'safari' ? { isOnToolbar: true } : await chrome.action.getUserSettings();
        if ((sorted.list.is_inbox && sorted.suggestion) || !is_badge_visible) await popup_open();
        else setTimeout(background_save_clear, BADGE_SECONDS * 1000);
    } catch (error) {
        console.warn(error);
        await badge_set('!', '#e15e83');
        await popup_open();
    }
}

/** With the suggestion, or the list where the server moved the link. Without an answer, the link is in the inbox. */
async function page_sorted(saved: PageSaved): Promise<PageSaved> {
    const guard_done = saved.suggestion !== null || !saved.list.is_inbox;
    if (guard_done) return saved;
    try {
        const { link, list, suggestion } = await link_sorted_get(saved.link.id);
        return { ...saved, link, list, suggestion };
    } catch (error) {
        console.warn(error);
        return saved;
    }
}

async function badge_set(text: string, color: string) {
    await chrome.action.setBadgeBackgroundColor({ color });
    await chrome.action.setBadgeText({ text });
}

async function popup_open() {
    await save_view_want();
    // Chrome before 127 does not permit this. The badge then stays until the user opens the popup.
    await chrome.action.openPopup().catch((error) => console.warn(error));
}
