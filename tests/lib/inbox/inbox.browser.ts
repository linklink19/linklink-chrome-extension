// Tests the sorting of the inbox in the popup.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { BrowserPage } from '../../browser.ts';
import type { Scenario } from '../save/api_fake.ts';
import { popup_start } from '../save/popup.ts';

const LISTS = ['Spoon carving', 'Shoemaking', 'Skiing', 'Recipes'];
const INBOX = ['https://example.com/a', 'https://example.com/b', 'https://example.com/c'];

let popup: Awaited<ReturnType<typeof popup_start>>;
before(async () => (popup = await popup_start()));
after(() => popup?.stop());

async function run(scenario: Partial<Scenario>, body: (page: BrowserPage) => Promise<void>, prepare = () => {}) {
    popup.api.scenario_set({ lists: LISTS, inbox: INBOX, ...scenario });
    prepare();
    const page = await popup.open_stored({});
    await page.wait_for(`document.querySelector('a[aria-label="Inbox, 3 links"]') !== null`);
    await page.press(`document.querySelector('a[aria-label="Inbox, 3 links"]')`);
    await page.wait_for(`document.querySelectorAll('ul[aria-label="Links"] > li').length === 3`);
    await body(page);
    assert.deepEqual(page.errors, []);
    await page.close();
}

const row = (index: number) => `document.querySelectorAll('ul[aria-label="Links"] > li')[${index}]`;
const button = (index: number, text: string) =>
    `[...${row(index)}.querySelectorAll('button')].find(({ innerText }) => innerText.trim() === '${text}')`;
const row_has = (page: BrowserPage, index: number, text: string) =>
    page.wait_for(`${row(index)}.innerText.includes('${text}')`);
const inbox_count_is = (page: BrowserPage, count: number) =>
    page.wait_for(`document.querySelector('a[aria-label^="Inbox"] span').innerText === '${count}'`);
const places_are = (url: string, names: string[]) => popup.api.places_wait(url, names);
const ROWS_PLACES = `JSON.stringify([...document.querySelectorAll('ul[aria-label="Links"] > li')]
    .map((element) => [element.getBoundingClientRect().y, element.offsetHeight]))`;

let suggestions_answer = () => {};
test('the suggestion moves nothing, and "Move" moves the link with a slow server', () =>
    run(
        { suggestion: 'Skiing' },
        async (page) => {
            await row_has(page, 0, 'Looking for a list…');
            const places_before = await page.evaluate(ROWS_PLACES);
            suggestions_answer();
            await row_has(page, 0, 'Skiing');
            assert.equal(await page.evaluate(ROWS_PLACES), places_before);

            const answer = popup.api.hold('POST /link/move');
            await page.press(button(0, 'Move'));
            await row_has(page, 0, 'moved to Skiing');
            await inbox_count_is(page, 2);
            assert.equal(await page.evaluate(ROWS_PLACES), places_before);
            answer();
            await places_are(INBOX[0], ['Skiing']);
        },
        () => (suggestions_answer = popup.api.hold('GET /inbox/suggestions'))
    ));
test('undo brings the link back, also before the answer', () =>
    run({ suggestion: 'Skiing' }, async (page) => {
        await row_has(page, 0, 'Skiing');
        const answer = popup.api.hold('POST /link/move');
        await page.press(button(0, 'Move'));
        await row_has(page, 0, 'moved to Skiing');
        await page.press(button(0, 'Undo'));
        await page.wait_for(`${button(0, 'Move')} !== undefined`);
        await inbox_count_is(page, 3);
        answer();
        await popup.api.wait(
            () => popup.api.operations.filter((operation) => operation === 'POST /link/move').length === 2
        );
        await places_are(INBOX[0], ['Inbox']);
    }));

test('No refuses the suggestion, and a second click takes it back', () =>
    run({ suggestion: 'Skiing' }, async (page) => {
        await row_has(page, 1, 'Skiing');
        await page.press(button(1, 'No'));
        await page.wait_for(`${button(1, 'Move')} === undefined`);
        assert.equal(await page.evaluate(`${button(1, 'No')}.ariaPressed`), 'true');
        await page.press(button(1, 'No'));
        await page.wait_for(`${button(1, 'Move')} !== undefined`);
        await places_are(INBOX[1], ['Inbox']);
    }));

test('another list, found by a part of its name', () =>
    run({ suggestion: 'Skiing' }, async (page) => {
        await row_has(page, 1, 'Skiing');
        await page.press(button(1, 'Other list…'));
        await page.wait_for(`document.activeElement.role === 'combobox'`);
        await page.type('shoe');
        await page.key('Enter');
        await row_has(page, 1, 'moved to Shoemaking');
        await places_are(INBOX[1], ['Shoemaking']);
    }));

test('a new list, and undo deletes it again', () =>
    run({}, async (page) => {
        await row_has(page, 2, 'No matching list found');
        await page.press(button(2, 'Choose list…'));
        await page.wait_for(`document.activeElement.role === 'combobox'`);
        await page.type('Pottery');
        await page.key('Enter');
        await row_has(page, 2, 'moved to Pottery');
        await places_are(INBOX[2], ['Pottery']);
        await page.press(button(2, 'Undo'));
        await popup.api.wait(() => popup.api.lists.length === LISTS.length);
        await places_are(INBOX[2], ['Inbox']);
    }));

test('a move that fails brings the row back with the reason', () =>
    run({ suggestion: 'Skiing' }, async (page) => {
        popup.api.failures.add('POST /link/move');
        await row_has(page, 0, 'Skiing');
        await page.press(button(0, 'Move'));
        await row_has(page, 0, 'Not moved. LinkLink has a problem');
        await inbox_count_is(page, 3);
        popup.api.failures.clear();
        await page.press(button(0, 'Move'));
        await row_has(page, 0, 'moved to Skiing');
        await places_are(INBOX[0], ['Skiing']);
        popup.api.failures.add('POST /link/move');
        await page.press(button(0, 'Undo'));
        await row_has(page, 0, 'Not undone. LinkLink has a problem');
        await inbox_count_is(page, 2);
    }));

test('the keyboard sorts one link after the other', () =>
    run({ suggestion: 'Skiing' }, async (page) => {
        await row_has(page, 0, 'Skiing');
        await page.evaluate(`${button(0, 'Move')}.focus()`);
        for (const index of [0, 1, 2]) {
            await page.wait_for(`document.activeElement === ${button(index, 'Move')}`);
            await page.key('Enter');
            await row_has(page, index, 'moved to Skiing');
        }
        for (const url of INBOX) await places_are(url, ['Skiing']);
        await inbox_count_is(page, 0);
    }));

// The user can still choose a list.
test('the suggestions do not load', () =>
    run(
        {},
        async (page) => {
            await page.wait_for(`${button(0, 'Choose list…')} !== undefined`);
            await page.wait_for(`!document.querySelector('main').innerText.includes('Looking for a list…')`);
        },
        () => popup.api.failures.add('GET /inbox/suggestions')
    ));

test('the inbox has no button for this website', () =>
    run({}, async (page) => {
        await row_has(page, 0, 'No matching list found');
        assert.equal(await page.evaluate(`document.querySelector('button[aria-label="Save this tab here"]')`), null);
        const links = `document.querySelector('main a[aria-label^="Open on"]')`;
        assert.match(await page.evaluate(`${links}.href`), /\/inbox$/);
    }));
