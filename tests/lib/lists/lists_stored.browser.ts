// Tests that the lists of the last opening show at once, and that the answer of the API then updates them.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { Scenario } from '../save/api_fake.ts';
import { find, message_is, message_is_gone, PAGE, popup_start, row_press, undo } from '../save/popup.ts';

const LISTS = ['Spoon carving', 'Mushrooms of Europe', 'Shoemaking'];

let popup: Awaited<ReturnType<typeof popup_start>>;
before(async () => (popup = await popup_start()));
after(() => popup?.stop());

type ListsPage = Awaited<ReturnType<typeof popup.open_stored>>;

const NAMES_SHOWN = `[...document.querySelectorAll('ul[aria-label="Lists"] > li a')].map(({ title }) => title)`;
const names_are = (page: ListsPage, names: string[]) =>
    page.wait_for(`JSON.stringify(${NAMES_SHOWN}) === '${JSON.stringify(names)}'`);
const names_stored_are = (page: ListsPage, names: string[]) =>
    page.wait_for(
        `JSON.stringify(JSON.parse(localStorage.lists)?.map(({ name }) => name)) === '${JSON.stringify(names)}'`
    );
const spinner = `document.querySelector('[aria-label="Loading your lists"]')`;

/** Opens the popup one time, so that it stores the lists. */
async function run(scenario: Partial<Scenario>, body: (page: ListsPage) => Promise<void>) {
    popup.api.scenario_set({ lists: LISTS, inbox: [], ...scenario });
    const page = await popup.open_stored({});
    await names_are(page, LISTS);
    await names_stored_are(page, LISTS);
    popup.api.operations = [];
    await body(page);
    assert.deepEqual(page.errors, []);
    await page.close();
}

test('the stored lists show before the API answers, and then change to the current ones', () =>
    run({}, async (page) => {
        const answer = popup.api.hold('GET /inbox/targets');
        popup.api.lists[2].name = 'Shoes';
        popup.api.lists.reverse();
        await page.open_again();
        // The request is on its way, so this is the new popup.
        await popup.api.wait(() => popup.api.operations.includes('GET /inbox/targets'));
        await names_are(page, LISTS);
        assert.equal(await page.evaluate(spinner), null);
        answer();
        await names_are(page, ['Shoes', 'Mushrooms of Europe', 'Spoon carving']);
        await names_stored_are(page, ['Shoes', 'Mushrooms of Europe', 'Spoon carving']);
    }));

// The API gives the last edited list first. The rows must not move at the next opening because of that.
test('a changed list is the first one at the next opening, but does not move now', () =>
    run({}, async (page) => {
        await row_press(page, 'Shoemaking');
        await message_is(page, 'Added to Shoemaking');
        await names_stored_are(page, ['Shoemaking', 'Spoon carving', 'Mushrooms of Europe']);
        assert.deepEqual(await page.evaluate(NAMES_SHOWN), LISTS);
    }));

test('a new list is stored with its real id', () =>
    run({}, async (page) => {
        await page.evaluate(`document.querySelector('main input').focus()`);
        await page.type('Pottery');
        await page.key('Enter');
        await message_is(page, 'Added to Pottery');
        await names_stored_are(page, ['Pottery', ...LISTS]);
        const id = await page.evaluate(`JSON.parse(localStorage.lists)[0].id`);
        assert.equal(id, popup.api.lists[0].id);
    }));

// The answer is from before the change, so the row would show the old number.
test('a change during the wait stays after the answer', () =>
    run({}, async (page) => {
        const answer = popup.api.hold('GET /inbox/targets');
        await page.open_again();
        await popup.api.wait(() => popup.api.operations.includes('GET /inbox/targets'));
        await page.evaluate(`document.querySelector('main input').focus()`);
        await page.type('Pottery');
        await page.key('Enter');
        answer();
        await message_is(page, 'Added to Pottery');
        await popup.api.places_wait(PAGE.url, ['Pottery']);
        await names_stored_are(page, ['Pottery', ...LISTS]);
    }));

// The stored lists do not say which of them has the page.
test('an early "Add" does not add the page two times', () =>
    run({ earlier: { url: PAGE.url, lists: ['Shoemaking'] } }, async (page) => {
        const answer = popup.api.hold('GET /link/places');
        await page.open_again();
        await popup.api.wait(() => popup.api.operations.includes('GET /link/places'));
        await names_are(page, LISTS);
        await row_press(page, 'Shoemaking');
        await message_is(page, 'Added to Shoemaking');
        answer();
        // Two from the popup, because its first answer is too old, and one from the service worker.
        const requests_count = () => popup.api.operations.filter((name) => name === 'GET /link/places').length;
        await popup.api.wait(() => requests_count() === 3);
        assert.equal(popup.api.operations.includes('POST /link/'), false);
        // The link was there before, so the undo leaves it.
        await page.press(undo);
        await message_is_gone(page);
        await popup.api.wait(() => !popup.api.operations.includes('DELETE /link/'));
        assert.deepEqual(popup.api.places(PAGE.url), ['Shoemaking']);
    }));

test('the stored lists stay if the API gives an error', () =>
    run({}, async (page) => {
        popup.api.failures.add('GET /inbox/targets');
        await page.open_again();
        await page.wait_for(`Boolean(${find('button', 'Load lists again')})`);
        await names_are(page, LISTS);
        popup.api.failures.clear();
        await page.press(find('button', 'Load lists again'));
        await page.wait_for(`!${find('button', 'Load lists again')}`);
        await names_are(page, LISTS);
    }));

test('a different account does not see the stored lists', () =>
    run({}, async (page) => {
        const answer = popup.api.hold('GET /inbox/targets');
        await page.evaluate(
            `localStorage.account_info = JSON.stringify({ ...JSON.parse(localStorage.account_info), username: 'other' })`
        );
        await page.open_again();
        await page.wait_for(`Boolean(${spinner})`);
        assert.deepEqual(await page.evaluate(NAMES_SHOWN), []);
        answer();
        await names_are(page, LISTS);
    }));

test('no lists are stored after the login ended', () =>
    run({}, async (page) => {
        popup.api.is_logged_in = false;
        await page.open_again();
        await page.wait_for(`localStorage.lists === 'null'`);
    }));
