// Tests that each change shows at once, with a slow server, with failed requests, and in the two modes of a save.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { BrowserPage } from '../../browser.ts';
import type { Scenario } from './api_fake.ts';
import { find, message, message_is, message_is_gone, PAGE, popup_start, row, row_press, undo } from './popup.ts';

const LISTS = ['Spoon carving', 'Mushrooms of Europe', 'Shoemaking', 'Skiing', 'Recipes'];
const TABS_OTHERS = [
    { url: 'https://example.com/a', title: 'A' },
    { url: 'https://example.com/b', title: 'B' }
];

let popup: Awaited<ReturnType<typeof popup_start>>;
before(async () => (popup = await popup_start()));
after(() => popup?.stop());

async function run(scenario: Partial<Scenario>, body: (page: BrowserPage) => Promise<void>) {
    popup.api.scenario_set({ lists: LISTS, inbox: [], ...scenario });
    const page = await popup.open_stored({}, undefined, TABS_OTHERS);
    await page.wait_for(`Boolean(${row(LISTS[0])})`);
    // The popup knows where the website is, so nothing else is on its way.
    await popup.api.wait(() => popup.api.operations.includes('GET /link/places'));
    await body(page);
    assert.deepEqual(page.errors, []);
    await page.close();
}

const inbox_button = `document.querySelector('button[aria-label$=" inbox"]')`;
const button_is = (page: BrowserPage, text: string) => page.wait_for(`${inbox_button}.innerText.trim() === '${text}'`);
const inbox_count = `document.querySelector('a[aria-label^="Inbox"] span').innerText`;
const button = (text: string) =>
    `[...document.querySelectorAll('button')].find(({ innerText }) => innerText.trim() === '${text}')`;
const places_are = (names: string[]) => popup.api.places_wait(PAGE.url, names);
const list_names = () => popup.api.lists.map(({ name }) => name);

// a slow server

test('a save shows before the server answers', () =>
    run({}, async (page) => {
        const answer = popup.api.hold('POST /inbox/links');
        await page.press(inbox_button);
        await message_is(page, 'Saved to your inbox');
        await button_is(page, 'Saved');
        assert.equal(await page.evaluate(inbox_count), '1');
        assert.deepEqual(popup.api.places(PAGE.url), []);
        answer();
        await places_are(['Inbox']);
    }));

test('an add shows before the server answers', () =>
    run({}, async (page) => {
        const answer = popup.api.hold('POST /link/');
        await row_press(page, 'Recipes');
        await message_is(page, 'Added to Recipes');
        await page.wait_for(`${row('Recipes')}.innerText.includes('Added')`);
        assert.deepEqual(popup.api.places(PAGE.url), []);
        answer();
        await places_are(['Recipes']);
    }));

// Each step needs the id of the link from the save, which is not there yet.
test('a save, a move and an undo before the first answer', () =>
    run({}, async (page) => {
        const answer = popup.api.hold('POST /inbox/links');
        await page.press(inbox_button);
        await message_is(page, 'Saved to your inbox');
        await row_press(page, 'Recipes');
        await message_is(page, 'Added to Recipes');
        await page.press(undo);
        await button_is(page, 'Saved');
        await row_press(page, 'Skiing');
        await message_is(page, 'Added to Skiing');
        answer();
        await places_are(['Skiing']);
        assert.equal(await page.evaluate(inbox_count), '0');
    }));

test('an undo before the answer of the save', () =>
    run({}, async (page) => {
        const answer = popup.api.hold('POST /inbox/links');
        await page.press(inbox_button);
        await message_is(page, 'Saved to your inbox');
        await page.press(undo);
        await button_is(page, 'Save');
        answer();
        await popup.api.wait(() => popup.api.operations.includes('DELETE /link/'));
        await places_are([]);
        await button_is(page, 'Save');
    }));

test('a new list opens before the server made it', () =>
    run({}, async (page) => {
        const answer = popup.api.hold('POST /lili/');
        await page.evaluate(`document.querySelector('main input').focus()`);
        await page.type('Pottery');
        await page.key('Enter');
        await message_is(page, 'Added to Pottery');
        await page.press(`${row('Pottery')}.querySelector('a')`);
        await page.wait_for(`location.pathname === '/lili'`);
        answer();
        await page.wait_for(`document.querySelector('h1')?.innerText === 'Pottery'`);
        await places_are(['Pottery']);
        await page.press(`document.querySelector('header a[href="/"]')`);
        await page.wait_for(`${row('Pottery')}?.innerText.includes('Added')`);
    }));

// a failed request

test('a save that fails goes back, and the next one works', () =>
    run({}, async (page) => {
        popup.api.failures.add('POST /inbox/links');
        await page.press(inbox_button);
        await message_is(page, 'Not saved. LinkLink has a problem');
        await button_is(page, 'Save');
        assert.equal(await page.evaluate(inbox_count), '0');
        // The page is not lost if the user closes the popup now.
        const failed = await page.evaluate<object>(`chrome.storage.local.get('saves_failed')`);
        assert.deepEqual(failed, { saves_failed: [{ url: PAGE.url, name: PAGE.title }] });
        popup.api.failures.clear();
        await page.press(inbox_button);
        await message_is(page, 'Saved to your inbox');
        await places_are(['Inbox']);
        await page.wait_for(`chrome.storage.local.get('saves_failed').then((all) => all.saves_failed.length === 0)`);
    }));

test('a new list that fails goes away', () =>
    run({}, async (page) => {
        popup.api.failures.add('POST /lili/');
        await page.evaluate(`document.querySelector('main input').focus()`);
        await page.type('Pottery');
        await page.key('Enter');
        await message_is(page, 'Not added to Pottery.');
        await page.wait_for(`${row('Pottery')}.innerText.includes('New list')`);
        assert.deepEqual(list_names(), LISTS);
    }));

// The second step cannot work without the first one, and the popup must show the state of the server.
test('two steps that fail together', () =>
    run({}, async (page) => {
        popup.api.failures.add('POST /inbox/links');
        const answer = popup.api.hold('POST /inbox/links');
        await page.press(inbox_button);
        await message_is(page, 'Saved to your inbox');
        await row_press(page, 'Recipes');
        await message_is(page, 'Added to Recipes');
        answer();
        await message_is(page, 'Not added to Recipes.');
        await button_is(page, 'Save');
        assert.equal(await page.evaluate(inbox_count), '0');
        await page.wait_for(`${row('Recipes')}.querySelector('a').ariaLabel === 'Open Recipes, 1 link'`);
        await places_are([]);
    }));

// the setting is off

test('without a move, the suggestion comes later and OK moves the link', () =>
    run({ suggestion: 'Skiing' }, async (page) => {
        const answer = popup.api.hold('GET /inbox/links/{link_id}');
        await page.press(inbox_button);
        await message_is(page, 'Looking for a list…');
        const height = `${message}.offsetHeight`;
        const height_before = await page.evaluate(height);
        answer();
        await message_is(page, 'Suggested: Skiing');
        assert.equal(await page.evaluate(height), height_before);
        await places_are(['Inbox']);
        // A question has no time limit.
        assert.equal(await page.evaluate(`document.querySelector('.time-bar')`), null);
        await page.press(button('OK'));
        await message_is(page, 'Added to Skiing');
        await places_are(['Skiing']);
    }));

test('Enter saves, and Enter accepts the suggestion', () =>
    run({ suggestion: 'Skiing' }, async (page) => {
        await page.key('Enter');
        await message_is(page, 'Suggested: Skiing');
        await page.wait_for(`document.activeElement.innerText.trim() === 'OK'`);
        await page.key('Enter');
        await message_is(page, 'Added to Skiing');
        await places_are(['Skiing']);
    }));

test('no list matches', () =>
    run({}, async (page) => {
        await page.press(inbox_button);
        await message_is(page, 'No matching list found');
        assert.equal(await page.evaluate(`${undo}.checkVisibility()`), true);
    }));

// the setting is on

for (const [way_back, place] of [
    ['Move to inbox', 'Inbox'],
    ['Remove', null]
] as const) {
    test(`with a move, the message changes from the inbox to the list, then “${way_back}”`, () =>
        run({ suggestion: 'Skiing', is_automatic: true }, async (page) => {
            const answer = popup.api.hold('GET /inbox/links/{link_id}');
            await page.press(inbox_button);
            await message_is(page, 'Saved to your inbox');
            await button_is(page, 'Saved');
            answer();
            await message_is(page, 'Moved to Skiing');
            await page.wait_for(`${row('Skiing')}.innerText.includes('Added')`);
            assert.equal(await page.evaluate(inbox_count), '0');
            await places_are(['Skiing']);
            assert.notEqual(await page.evaluate(`document.querySelector('.time-bar')`), null);
            await page.press(`${message}.querySelector('button${place ? '' : '[aria-label^=Remove]'}')`);
            await places_are(place ? [place] : []);
            await page.wait_for(`!${row('Skiing')}.innerText.includes('Added')`);
            await button_is(page, place ? 'Saved' : 'Save');
        }));
}

// The answer about the move must not hide what the user did after the save.
test('the user selects a list before the server moves the link', () =>
    run({ suggestion: 'Skiing', is_automatic: true }, async (page) => {
        const answer = popup.api.hold('GET /inbox/links/{link_id}');
        await page.press(inbox_button);
        await message_is(page, 'Looking for a list…');
        await row_press(page, 'Recipes');
        await message_is(page, 'Added to Recipes');
        await places_are(['Recipes']);
        answer();
        await places_are(['Recipes']);
        await message_is(page, 'Added to Recipes');
        assert.equal(await page.evaluate(`${row('Skiing')}.innerText.includes('Added')`), false);
    }));

test('the setting changes the mode of the account', () =>
    run({}, async (page) => {
        await page.press(`document.querySelector('a[aria-label="Settings and account"]')`);
        await page.wait_for(`document.querySelector('.toggle:not(:disabled)') !== null`);
        await page.press(`document.querySelector('.toggle')`);
        await popup.api.wait(() => popup.api.is_automatic);
    }));

// all tabs

test('the view for all tabs shows the lists at once and loads nothing', () =>
    run({}, async (page) => {
        popup.api.operations = [];
        await page.evaluate(
            `void new MutationObserver(() => (window.has_flash ||= !document.querySelector('ul[aria-label="Lists"] > li')))
                .observe(document.querySelector('main'), { childList: true, subtree: true })`
        );
        await page.press(find('header a', 'Save all tabs'));
        await page.wait_for(`document.querySelector('h1').innerText === 'Save all 3 tabs'`);
        assert.equal(await page.evaluate(`Boolean(window.has_flash)`), false);
        assert.deepEqual(popup.api.operations, []);

        const answer = popup.api.hold('POST /link/');
        await row_press(page, 'Recipes');
        await page.wait_for(`${find('main p', '3 tabs saved in Recipes')} !== undefined`);
        answer();
        await places_are(['Recipes']);
    }));

test('all tabs that fail bring the lists back', () =>
    run({}, async (page) => {
        popup.api.failures.add('POST /link/');
        await page.press(find('header a', 'Save all tabs'));
        await page.wait_for(`document.querySelector('h1').innerText === 'Save all 3 tabs'`);
        await row_press(page, 'Recipes');
        await page.wait_for(`document.querySelector('[role=alert]')?.innerText.includes('The tabs are not saved.')`);
        await page.wait_for(`${row('Recipes')}.querySelector('a').ariaLabel === 'Open Recipes, 1 link'`);
        await places_are([]);
    }));

// the view of a list

test('the button of a list saves the tab, and goes back if it fails', () =>
    run({}, async (page) => {
        popup.api.failures.add('POST /link/');
        await page.press(`${row('Recipes')}.querySelector('a')`);
        const save = `document.querySelector('main button[aria-label="Save this tab here"]')`;
        const link = `document.querySelector('main a[href="${PAGE.url}"]')`;
        await page.wait_for(`${save} !== null`);
        await page.press(save);
        await page.wait_for(`document.querySelector('[role=alert]')?.innerText.includes('LinkLink has a problem')`);
        assert.equal(await page.evaluate(link), null);
        popup.api.failures.clear();
        const answer = popup.api.hold('POST /link/');
        await page.press(save);
        await page.wait_for(`${link} !== null`);
        assert.equal(await page.evaluate(save), null);
        answer();
        await places_are(['Recipes']);
        await page.press(find('header a', 'Back'));
        await page.wait_for(`${row('Recipes')}?.innerText.includes('Added')`);
        await message_is_gone(page);
    }));
