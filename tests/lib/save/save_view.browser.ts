// Tests the save view in Chrome against a fake API.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { BrowserPage } from '../../browser.ts';
import type { Scenario } from './api_fake.ts';
import { find, message, message_is, message_is_gone, PAGE, popup_start, row, row_press, undo } from './popup.ts';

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

const row_name = (name: string) => `${row(name)}.querySelector('a')`;
const bar = `${message}.querySelector('.time-bar')`;
const list_id = (name: string) => popup.api.lists.find((list) => list.name === name)!.id;
const inbox_button = `document.querySelector('button[aria-label$=" inbox"]')`;
const field = `document.querySelector('input')`;

/** Moves the time of the message, so that no test waits for it. */
const time_set = (page: BrowserPage, ms: number) =>
    page.evaluate(`void (${bar}.getAnimations()[0].currentTime = ${ms})`);
const time_state = (page: BrowserPage) => page.evaluate(`${bar}.getAnimations()[0].playState`);
/** The popup shows each change before the API has it, so a test waits for the API. */
const places_are = (names: string[]) => popup.api.places_wait(PAGE.url, names);

test('the button of a row adds the link', () =>
    run({}, async (page) => {
        await row_press(page, 'Shoemaking');
        await message_is(page, 'Added to Shoemaking');
        await places_are(['Shoemaking']);
        assert.match(await page.evaluate(`${row('Shoemaking')}.innerText`), /Added\s+Remove/);
    }));

// The second click must not press "Remove" or "Undo", which can be below the pointer after the first click.
test('a double click adds the link one time', () =>
    run({}, async (page) => {
        await row_press(page, 'Skiing', 2);
        await message_is(page, 'Added to Skiing');
        await places_are(['Skiing']);
    }));

// A row shows its button and its pin only when the user is there, and nothing moves for them.
test('hover and focus show the button and the pin of a row', () =>
    run({}, async (page) => {
        const button = `${row('Shoemaking')}.querySelector('button.btn-row')`;
        const pin = `${row('Shoemaking')}.querySelector('.fa-thumbtack')`;
        const count = `${button}.previousElementSibling`;
        const is_shown = async () => [
            await page.evaluate(`getComputedStyle(${button}).opacity === '1'`),
            await page.evaluate(`getComputedStyle(${pin}).visibility === 'visible'`),
            await page.evaluate(`getComputedStyle(${count}).visibility === 'hidden'`)
        ];
        const place = () => page.evaluate(`JSON.stringify(${row_name('Shoemaking')}.getBoundingClientRect())`);
        const place_before = await place();
        assert.deepEqual(await is_shown(), [false, false, false]);
        assert.equal(await page.evaluate(`${count}.innerText`), '3 links');

        await page.hover(row_name('Shoemaking'));
        assert.deepEqual(await is_shown(), [true, true, true]);
        assert.equal(await place(), place_before);

        await page.pointer_move(5, 5);
        assert.deepEqual(await is_shown(), [false, false, false]);
        await page.evaluate(`${field}.focus()`);
        for (let index = 0; index < 3; index++) await page.key('ArrowDown');
        assert.deepEqual(await is_shown(), [true, true, true]);
        assert.equal(await place(), place_before);
    }));

// The button is for the link, so the rest of the row can open the list, also at the number.
test('a click on a row opens the list and adds nothing', () =>
    run({}, async (page) => {
        const list_open = `document.elementFromPoint(400, ${row('Shoemaking')}.getBoundingClientRect().y + 24)`;
        assert.equal(await page.evaluate(`${list_open}.getAttribute('href')`), `/lili?id=${list_id('Shoemaking')}`);
        await page.press(row_name('Shoemaking'));
        await page.wait_for(`document.querySelector('h1').innerText === 'Shoemaking'`);
        await places_are([]);
        // The lists are still there, so the way back shows them at once.
        popup.api.operations = [];
        await page.press(find('header a', 'Back'));
        await page.wait_for(`Boolean(${row('Shoemaking')})`);
        assert.equal(popup.api.operations.includes('GET /inbox/targets'), false);
    }));

test('the keyboard reaches the pin, the list, the button and Undo', () =>
    run({}, async (page) => {
        await page.evaluate(`${field}.focus()`);
        const label = `document.activeElement.getAttribute('aria-label')`;
        await page.key('ArrowDown');
        assert.equal(await page.evaluate(label), 'Open Spoon carving, 1 link');
        await page.key('ArrowDown');
        assert.equal(await page.evaluate(label), 'Open Mushrooms of Europe, 2 links');
        await page.key('Tab');
        assert.equal(await page.evaluate(label), 'Add to Mushrooms of Europe');
        await page.key('Enter');
        await message_is(page, 'Added to Mushrooms of Europe');
        // The same button takes the link out again, so the focus is still there.
        assert.equal(await page.evaluate(label), 'Remove from Mushrooms of Europe');

        // The menu of the row, then the message.
        for (let index = 0; index < 2; index++) await page.key('Tab');
        assert.equal(await page.evaluate(`document.activeElement === ${undo}`), true);
        await page.key('Enter');
        await message_is_gone(page);
        await places_are([]);
    }));

// The field is below the last row, so the arrow keys go around.
test('the arrow keys go from the field to both ends of the rows', () =>
    run({}, async (page) => {
        const label = `document.activeElement.getAttribute('aria-label')`;
        const [field_y, row_y] = await page.evaluate<number[]>(
            `[${field}, ${row('Films')}].map((element) => element.getBoundingClientRect().y)`
        );
        assert.ok(field_y > row_y);
        await page.evaluate(`${field}.focus()`);
        await page.key('ArrowUp');
        assert.match(await page.evaluate(label), /^Open Films/);
        await page.key('ArrowDown');
        assert.equal(await page.evaluate(`document.activeElement === ${field}`), true);
        await page.key('ArrowDown');
        assert.match(await page.evaluate(label), /^Open Spoon carving/);
    }));

// The field selects the best match, so that a part of a name and Enter are enough.
test('a part of a name and Enter', () =>
    run({}, async (page) => {
        await page.evaluate(`${field}.focus()`);
        await page.type('mush');
        await page.key('Enter');
        await message_is(page, 'Added to Mushrooms of Europe');
        await places_are(['Mushrooms of Europe']);
    }));

test('undo removes the link', () =>
    run({}, async (page) => {
        await row_press(page, 'Recipes');
        await message_is(page, 'Added to Recipes');
        await page.press(undo);
        await message_is_gone(page);
        await places_are([]);
        // The number is the same as before.
        await page.wait_for(`${row('Recipes')}.querySelector('a').ariaLabel === 'Open Recipes, 1 link'`);
    }));

// The link was safe in the inbox before, so an undo must not delete it.
test('undo brings a link of the inbox back to the inbox', () =>
    run({ inbox: [PAGE.url] }, async (page) => {
        await page.wait_for(`${inbox_button}.innerText.includes('Saved')`);
        await row_press(page, 'Recipes');
        await message_is(page, 'Added to Recipes');
        await places_are(['Recipes']);
        await page.press(undo);
        await message_is_gone(page);
        await places_are(['Inbox']);
    }));

for (const inbox of [[], [PAGE.url]]) {
    // The list has no use without its link, also if the link goes back to the inbox.
    test(`undo removes a new list, ${inbox.length} links in the inbox before`, () =>
        run({ inbox }, async (page) => {
            const is_known = `${inbox_button}.innerText.includes('Saved')`;
            if (inbox.length > 0) await page.wait_for(is_known);
            await page.evaluate(`${field}.focus()`);
            await page.type('Pottery');
            await page.key('Enter');
            await message_is(page, 'Added to Pottery');
            await page.press(undo);
            await message_is_gone(page);
            // The list goes away after the message. Then the name in the field is free again.
            await page.wait_for(`document.querySelector('main ul').innerText.includes('New list')`);
            await places_are(inbox.length > 0 ? ['Inbox'] : []);
            await popup.api.wait(() => popup.api.lists.length === LISTS.length);
        }));
}

test('save to the inbox and undo', () =>
    run({}, async (page) => {
        assert.equal(await page.evaluate(`${inbox_button}.innerText.trim()`), 'Save');
        const width = await page.evaluate(`${inbox_button}.offsetWidth`);
        await page.press(inbox_button);
        await message_is(page, 'Saved to your inbox');
        await places_are(['Inbox']);
        assert.equal(await page.evaluate(`${inbox_button}.offsetWidth`), width);
        await page.press(undo);
        await message_is_gone(page);
        await places_are([]);
        await page.wait_for(`${inbox_button}.innerText.trim() === 'Save'`);
    }));

// The popup did not know the link, because the first request failed. An undo would delete an old link.
test('no undo for a link that was in the inbox before', () =>
    run({}, async (page) => {
        popup.api.scenario_set({ lists: LISTS, inbox: [PAGE.url] });
        await page.press(inbox_button);
        await message_is(page, 'Already in your inbox');
        assert.equal(await page.evaluate(`Boolean(${undo})`), false);
        await places_are(['Inbox']);
    }));

// The message belongs to the last action, with its own time.
test('a second add while the message shows', () =>
    run({}, async (page) => {
        await row_press(page, 'Shoemaking');
        await message_is(page, 'Added to Shoemaking');
        await time_set(page, TIME_MS / 2);
        await row_press(page, 'Spoon carving');
        await message_is(page, 'Moved to Spoon carving');
        assert.ok((await page.evaluate<number>(`${bar}.getAnimations()[0].currentTime`)) < TIME_MS / 2);
        await places_are(['Spoon carving']);
        await page.press(undo);
        await message_is_gone(page);
        await places_are(['Shoemaking']);
    }));

test('the message goes away and the link stays', () =>
    run({}, async (page) => {
        await row_press(page, 'Shoemaking');
        await message_is(page, 'Added to Shoemaking');
        assert.equal(await page.evaluate(`${bar}.getAnimations()[0].effect.getTiming().duration`), TIME_MS);
        await page.pointer_move(5, 5);
        await time_set(page, TIME_MS - 1);
        await message_is_gone(page);
        await places_are(['Shoemaking']);
    }));

test('the time stops while the pointer or the focus is on the message', () =>
    run({}, async (page) => {
        await row_press(page, 'Shoemaking');
        await message_is(page, 'Added to Shoemaking');
        await page.pointer_move(5, 5);
        assert.equal(await time_state(page), 'running');

        await page.hover(`${message}.querySelector('span')`);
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
        await row_press(page, 'Shoemaking');
        await message_is(page, 'Added to Shoemaking');
        popup.api.failures.add('DELETE /link/');
        await page.press(undo);
        await message_is(page, 'LinkLink has a problem');
        await page.pointer_move(5, 5);
        // Without a bar, the message has no end.
        assert.equal(await page.evaluate(`${bar}`), null);
        await places_are(['Shoemaking']);
        assert.match(await page.evaluate(`${row('Shoemaking')}.innerText`), /Added/);

        popup.api.failures.clear();
        await page.press(undo);
        await message_is_gone(page);
        await places_are([]);
    }));

test('an add that fails', () =>
    run({}, async (page) => {
        popup.api.failures.add('POST /link/');
        await row_press(page, 'Shoemaking');
        await message_is(page, 'Not added to Shoemaking. LinkLink has a problem');
        assert.equal(await page.evaluate(`Boolean(${undo})`), false);
        assert.equal(await page.evaluate(`${row_name('Shoemaking')}.ariaLabel`), 'Open Shoemaking, 3 links');
        await places_are([]);
    }));

// Without motion there is no bar to see, but the time is the same.
test('a user who prefers less motion', () =>
    run(
        {},
        async (page) => {
            await row_press(page, 'Shoemaking');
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
            page.evaluate(`JSON.stringify([...document.querySelectorAll('main li, main a, main input')]
                .map((element) => element.getBoundingClientRect()).map(({ x, y, height }) => [x, y, height]))`);
        const places_before = await places_read();
        await row_press(page, 'Spoon carving');
        await message_is(page, 'Added to Spoon carving');
        assert.equal(await places_read(), places_before);
        // `hover` fails if something covers the element.
        await page.hover(link);
        await page.evaluate(`${last}.closest('[tabindex]').scrollTo(0, 10_000)`);
        await row_press(page, LISTS.at(-1)!);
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
            await places_are([answer === 'OK' ? 'Skiing' : 'Inbox']);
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
        await row_press(page, 'Shoemaking');
        await number_is(1);
        await message_is(page, 'Added to Shoemaking');
        await page.press(undo);
        await number_is(2);
        await page.press(`document.querySelector('a[aria-label^="Inbox"]')`);
        await page.wait_for(`document.querySelector('h1').innerText === 'Inbox'`);
        assert.equal(await page.evaluate(`document.querySelectorAll('main li a[target="_blank"]').length`), 2);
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
