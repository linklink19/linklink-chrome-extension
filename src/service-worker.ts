// Saves without the popup: a keyboard shortcut, and an entry in the right-click menu of a page or a link.
import { account_load } from '$lib/account/account';
import { api_configure } from '$lib/api_configure';
import { background_save_clear, background_save_set } from '$lib/save/background_save';
import { inbox_get } from '$lib/save/inbox_api';
import { type Page, page_can_be_saved, page_of_tab } from '$lib/save/page';
import { page_save } from '$lib/save/page_save';
import { saves_failed_add } from '$lib/save/saves_failed';

const BADGE_SECONDS = 6;
const WEB_PAGES = ['http://*/*', 'https://*/*'];

api_configure();

chrome.runtime.onInstalled.addListener(async () => {
    await chrome.contextMenus.removeAll();
    // Two entries, but Chrome shows one: a click on a link is not a click on the page.
    chrome.contextMenus.create({
        id: 'save_page',
        title: 'Save page to your LinkLink inbox',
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

/** The badge shows the result. The popup opens only if the user must decide something or cannot see the badge. */
async function save(page: Page) {
    const guard_not_a_web_page = !page_can_be_saved(page);
    if (guard_not_a_web_page) {
        await popup_open();
        return;
    }
    await badge_set('…', '#627182');
    try {
        const account = await account_load();
        if (account === null) throw new Error('Not logged in');
        const saved = await page_save(page, inbox_get);
        await background_save_set(saved);
        await badge_set('✓', '#57de1e');
        const { isOnToolbar: is_badge_visible } = await chrome.action.getUserSettings();
        if (saved.suggestion || !is_badge_visible) await popup_open();
        else setTimeout(background_save_clear, BADGE_SECONDS * 1000);
    } catch (error) {
        console.warn(error);
        await saves_failed_add(page);
        await badge_set('!', '#e15e83');
        await popup_open();
    }
}

async function badge_set(text: string, color: string) {
    await chrome.action.setBadgeBackgroundColor({ color });
    await chrome.action.setBadgeText({ text });
}

async function popup_open() {
    // Chrome before 127 does not permit this. The badge then stays until the user opens the popup.
    await chrome.action.openPopup().catch((error) => console.warn(error));
}
