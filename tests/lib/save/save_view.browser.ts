// Tests the save view in Chrome against a fake API.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { BrowserPage } from '../../browser.ts';
import type { Scenario } from './api_fake.ts';
import { PAGE, popup_start } from './popup.ts';

const LISTS = ['Spoon carving', 'Mushrooms of Europe', 'Shoemaking', 'Skiing', 'Recipes', 'Tech blogs', 'Films'];
const TIME_MS = 7000;

let popup: Awaited<ReturnType<typeof popup_start>>;
before(async () => (popup = await popup_start()));
after(() => popup?.stop());

/** Opens the popup, runs the test, and checks that the popup had no exception. */
async function run(scenario: Partial<Scenario>, body: (page: BrowserPage) => Promise<void>, options = {}) {
    const page = await popup.open({ lists: LISTS, inbox: [], ...scenario }, options);
    await body(page);
    assert.deepEqual(page.errors, []);
    await page.close();
}

const find = (selector: string, text: string) =>
    `[...document.querySelectorAll('${selector}')].find((element) => element.innerText.includes('${text}'))`;
const row = (name: string) => find('ul[aria-label="Lists"] > li', name);
const row_name = (name: string) => `${row(name)}.querySelector('span')`;
const undo = find('button', 'Undo');
const message = `${undo}.closest('.group')`;
const bar = `${message}.querySelector('.time-bar')`;
const inbox_button = `document.querySelector('button[aria-label$=" inbox"]')`;
const field = `document.querySelector('input')`;

const message_is = (page: BrowserPage, text: string) => page.wait_for(`${message}.innerText.includes('${text}')`);
const message_is_gone = (page: BrowserPage) => page.wait_for(`!${undo}`);
/** Moves the time of the message, so that no test waits for it. */
const time_set = (page: BrowserPage, ms: number) =>
    page.evaluate(`void (${bar}.getAnimations()[0].currentTime = ${ms})`);
const time_state = (page: BrowserPage) => page.evaluate(`${bar}.getAnimations()[0].playState`);
const places = () => popup.api.places(PAGE.url);

// The name is far from the word "Add", so this shows that the row is one button.
test('a click on the name of a list adds the link', () =>
    run({}, async (page) => {
        await page.press(row_name('Shoemaking'));
        await message_is(page, 'Added to Shoemaking');
        assert.deepEqual(places(), ['Shoemaking']);
        assert.match(await page.evaluate(`${row('Shoemaking')}.innerText`), /Added\s+Remove/);
    }));

// The second click must not press "Remove" or "Undo", which can be below the pointer after the first click.
test('a double click adds the link one time', () =>
    run({}, async (page) => {
        await page.press(row('Skiing'), 2);
        await message_is(page, 'Added to Skiing');
        assert.deepEqual(places(), ['Skiing']);
    }));

// A row shows its number and "Add" only when the user is there, and nothing moves for them.
test('hover and focus show the details of a row', () =>
    run({}, async (page) => {
        const [count, details] = [1, 2].map(
            (index) => `${row('Shoemaking')}.querySelector('button > span:last-child > span:nth-child(${index})')`
        );
        const is_shown = () => page.evaluate(`${details}.checkVisibility({ visibilityProperty: true })`);
        const place = () => page.evaluate(`JSON.stringify(${row_name('Shoemaking')}.getBoundingClientRect())`);
        const place_before = await place();
        assert.equal(await is_shown(), false);

        await page.hover(row_name('Shoemaking'));
        assert.equal(await is_shown(), true);
        assert.equal(await page.evaluate(`${details}.innerText`), 'Add');
        assert.equal(await page.evaluate(`getComputedStyle(${count}).visibility`), 'hidden');
        assert.equal(await place(), place_before);

        await page.pointer_move(5, 5);
        assert.equal(await is_shown(), false);
        assert.equal(await page.evaluate(`${count}.innerText`), '3 links');
        assert.equal(await page.evaluate(`getComputedStyle(${count}).visibility`), 'visible');
        await page.evaluate(`${field}.focus()`);
        for (let index = 0; index < 3; index++) await page.key('ArrowDown');
        assert.equal(await is_shown(), true);
        assert.equal(await place(), place_before);
    }));

// Screen readers and the keyboard use the same button as the mouse.
test('the keyboard adds the link and reaches Undo', () =>
    run({}, async (page) => {
        assert.equal(await page.evaluate(`document.querySelectorAll('button button').length`), 0);
        await page.evaluate(`${field}.focus()`);
        await page.key('Tab');
        const label = `document.activeElement.getAttribute('aria-label')`;
        assert.equal(await page.evaluate(label), 'Add to Spoon carving, 1 link');
        await page.key('ArrowDown');
        assert.equal(await page.evaluate(label), 'Add to Mushrooms of Europe, 2 links');
        await page.key('Enter');
        await message_is(page, 'Added to Mushrooms of Europe');
        await page.wait_for(`document.activeElement === ${field}`);

        // The row, its menu, then the message.
        for (let index = 0; index < 3; index++) await page.key('Tab');
        assert.equal(await page.evaluate(`document.activeElement === ${undo}`), true);
        await page.key('Enter');
        await message_is_gone(page);
        assert.deepEqual(places(), []);
    }));

// The field selects the best match, so that a part of a name and Enter are enough.
test('a part of a name and Enter', () =>
    run({}, async (page) => {
        await page.evaluate(`${field}.focus()`);
        await page.type('mush');
        await page.key('Enter');
        await message_is(page, 'Added to Mushrooms of Europe');
        assert.deepEqual(places(), ['Mushrooms of Europe']);
    }));

test('undo removes the link', () =>
    run({}, async (page) => {
        await page.press(row('Recipes'));
        await message_is(page, 'Added to Recipes');
        await page.press(undo);
        await message_is_gone(page);
        assert.deepEqual(places(), []);
        // The number is the same as before.
        await page.wait_for(`${row('Recipes')}.querySelector('button').ariaLabel === 'Add to Recipes, 1 link'`);
    }));

// The link was safe in the inbox before, so an undo must not delete it.
test('undo brings a link of the inbox back to the inbox', () =>
    run({ inbox: [PAGE.url] }, async (page) => {
        await page.wait_for(`${inbox_button}.innerText.includes('In your inbox')`);
        await page.press(row('Recipes'));
        await message_is(page, 'Added to Recipes');
        assert.deepEqual(places(), ['Recipes']);
        await page.press(undo);
        await message_is_gone(page);
        assert.deepEqual(places(), ['Inbox']);
    }));

for (const inbox of [[], [PAGE.url]]) {
    // The list has no use without its link, also if the link goes back to the inbox.
    test(`undo removes a new list, ${inbox.length} links in the inbox before`, () =>
        run({ inbox }, async (page) => {
            const is_known = `${inbox_button}.innerText.includes('In your inbox')`;
            if (inbox.length > 0) await page.wait_for(is_known);
            await page.evaluate(`${field}.focus()`);
            await page.type('Pottery');
            await page.key('Enter');
            await message_is(page, 'Added to Pottery');
            await page.press(undo);
            await message_is_gone(page);
            // The list goes away after the message. Then the name in the field is free again.
            await page.wait_for(`document.querySelector('main ul').innerText.includes('New list')`);
            assert.deepEqual(places(), inbox.length > 0 ? ['Inbox'] : []);
            assert.deepEqual(
                popup.api.lists.map(({ name }) => name),
                LISTS
            );
        }));
}

test('save to the inbox and undo', () =>
    run({}, async (page) => {
        assert.equal(await page.evaluate(`${inbox_button}.innerText.trim()`), 'Save to inbox');
        const width = await page.evaluate(`${inbox_button}.offsetWidth`);
        await page.press(inbox_button);
        await message_is(page, 'Saved to your inbox');
        assert.deepEqual(places(), ['Inbox']);
        assert.equal(await page.evaluate(`${inbox_button}.offsetWidth`), width);
        await page.press(undo);
        await message_is_gone(page);
        assert.deepEqual(places(), []);
        await page.wait_for(`${inbox_button}.innerText.trim() === 'Save to inbox'`);
    }));

// The popup did not know the link, because the first request failed. An undo would delete an old link.
test('no undo for a link that was in the inbox before', () =>
    run({}, async (page) => {
        popup.api.scenario_set({ lists: LISTS, inbox: [PAGE.url] });
        await page.press(inbox_button);
        await page.wait_for(`${inbox_button}.ariaLabel === 'Remove from inbox'`);
        assert.equal(await page.evaluate(`Boolean(${undo})`), false);
        assert.deepEqual(places(), ['Inbox']);
    }));

// The message belongs to the last action, with its own time.
test('a second add while the message shows', () =>
    run({}, async (page) => {
        await page.press(row('Shoemaking'));
        await message_is(page, 'Added to Shoemaking');
        await time_set(page, TIME_MS / 2);
        await page.press(row('Spoon carving'));
        await message_is(page, 'Moved to Spoon carving');
        assert.ok((await page.evaluate<number>(`${bar}.getAnimations()[0].currentTime`)) < TIME_MS / 2);
        assert.deepEqual(places(), ['Spoon carving']);
        await page.press(undo);
        await message_is_gone(page);
        assert.deepEqual(places(), ['Shoemaking']);
    }));

test('the message goes away and the link stays', () =>
    run({}, async (page) => {
        await page.press(row('Shoemaking'));
        await message_is(page, 'Added to Shoemaking');
        assert.equal(await page.evaluate(`${bar}.getAnimations()[0].effect.getTiming().duration`), TIME_MS);
        await page.pointer_move(5, 5);
        await time_set(page, TIME_MS - 1);
        await message_is_gone(page);
        assert.deepEqual(places(), ['Shoemaking']);
    }));

test('the time stops while the pointer or the focus is on the message', () =>
    run({}, async (page) => {
        await page.press(row('Shoemaking'));
        await message_is(page, 'Added to Shoemaking');
        await page.pointer_move(5, 5);
        assert.equal(await time_state(page), 'running');

        await page.hover(`${message}.querySelector('p')`);
        assert.equal(await time_state(page), 'paused');
        await page.pointer_move(5, 5);
        assert.equal(await time_state(page), 'running');

        await page.evaluate(`${undo}.focus()`);
        assert.equal(await time_state(page), 'paused');
        await page.evaluate(`${undo}.blur()`);
        assert.equal(await time_state(page), 'running');
        await time_set(page, TIME_MS - 1);
        await message_is_gone(page);
    }));

// The link is still in the list, so the user must see that and must be able to try again.
test('an undo that fails', () =>
    run({}, async (page) => {
        await page.press(row('Shoemaking'));
        await message_is(page, 'Added to Shoemaking');
        popup.api.failures.add('DELETE /link/');
        await page.press(undo);
        await message_is(page, 'LinkLink has a problem');
        await page.pointer_move(5, 5);
        // Without a bar, the message has no end.
        assert.equal(await page.evaluate(`${bar}`), null);
        assert.deepEqual(places(), ['Shoemaking']);
        assert.match(await page.evaluate(`${row('Shoemaking')}.innerText`), /Added/);

        popup.api.failures.clear();
        await page.press(undo);
        await message_is_gone(page);
        assert.deepEqual(places(), []);
    }));

test('an add that fails', () =>
    run({}, async (page) => {
        popup.api.failures.add('POST /link/move');
        await page.press(row('Shoemaking'));
        await page.wait_for(`document.querySelector('[role=alert]')?.innerText.includes('The link is in your inbox')`);
        assert.equal(await page.evaluate(`Boolean(${undo})`), false);
        assert.deepEqual(places(), ['Inbox']);
    }));

// Without motion there is no bar to see, but the time is the same.
test('a user who prefers less motion', () =>
    run(
        {},
        async (page) => {
            await page.press(row('Shoemaking'));
            await message_is(page, 'Added to Shoemaking');
            assert.equal(await page.evaluate(`getComputedStyle(${bar}).visibility`), 'hidden');
            await page.pointer_move(5, 5);
            await time_set(page, TIME_MS - 1);
            await message_is_gone(page);
        },
        { is_motion_reduced: true }
    ));

// The message lies over the rows. The last row can scroll out from below it, and the header stays free.
test('the message moves nothing and covers no control completely', () =>
    run({}, async (page) => {
        const last = row(LISTS.at(-1)!);
        const link = `document.querySelector('a[aria-label^="Inbox"]')`;
        const places_read = () =>
            page.evaluate(`JSON.stringify([...document.querySelectorAll('main li, main a, main input, main h1 + div')]
                .map((element) => element.getBoundingClientRect()))`);
        const places_before = await places_read();
        await page.press(row('Spoon carving'));
        await message_is(page, 'Added to Spoon carving');
        assert.equal(await places_read(), places_before);
        // `hover` fails if something covers the element.
        await page.hover(link);
        await page.evaluate(`${last}.closest('[tabindex]').scrollTo(0, 10_000)`);
        await page.press(last);
        await message_is(page, `Moved to ${LISTS.at(-1)}`);
    }));

/** The place of the field and of each row. */
const PLACES = `JSON.stringify([...document.querySelectorAll('main input, ul[aria-label="Lists"] > li')]
    .map((element) => [element.innerText?.split('\\n')[0], element.getBoundingClientRect().y]))`;

// The suggestion comes after the save, when the pointer can be on a row already.
for (const answer of ['OK', 'No']) {
    test(`a suggestion moves nothing, and ${answer} works`, () =>
        run({ suggestion: 'Skiing' }, async (page) => {
            const places_before = await page.evaluate(PLACES);
            await page.press(inbox_button);
            await page.wait_for(`${find('main', 'Suggested')} !== undefined`);
            await message_is(page, 'Saved to your inbox');
            assert.equal(await page.evaluate(PLACES), places_before);

            await page.press(
                `[...document.querySelectorAll('button')].find(({ innerText }) => innerText.trim() === '${answer}')`
            );
            await page.wait_for(`${find('main', 'Suggested')} === undefined`);
            if (answer === 'OK') await message_is(page, 'Added to Skiing');
            assert.equal(await page.evaluate(PLACES), places_before);
            assert.deepEqual(places(), [answer === 'OK' ? 'Skiing' : 'Inbox']);
        }));
}

// The number belongs to the inbox, so it follows each change here.
test('the header shows the number of links in the inbox', () =>
    run({ inbox: ['https://example.com/a'] }, async (page) => {
        const number_is = (number: number) =>
            page.wait_for(
                `document.querySelector('a[aria-label^="Inbox"]').innerText.replace(/\\s+/g, ' ').trim() === 'Inbox ${number}'`
            );
        await number_is(1);
        await page.press(inbox_button);
        await number_is(2);
        await page.press(row('Shoemaking'));
        await number_is(1);
        await message_is(page, 'Added to Shoemaking');
        await page.press(undo);
        await number_is(2);
        await page.press(`document.querySelector('a[aria-label^="Inbox"]')`);
        await page.wait_for(`document.querySelector('h1').innerText === 'Inbox'`);
        assert.equal(await page.evaluate(`document.querySelectorAll('main a[target="_blank"]').length`), 2);
    }));

// The old view with the lists is gone, so the lists must also open from a tab without a website.
test('a tab that cannot be saved still shows the lists', async () => {
    popup.api.scenario_set({ lists: LISTS, inbox: [] });
    const page = await popup.open_stored({}, { url: 'chrome://settings', title: 'Settings' });
    await page.wait_for(`Boolean(${row('Skiing')})`);
    assert.equal(await page.evaluate(`${inbox_button}`), null);
    await page.press(row_name('Skiing'));
    await page.wait_for(`document.querySelector('h1').innerText === 'Skiing'`);
    assert.deepEqual(page.errors, []);
    await page.close();
});
