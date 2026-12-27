// Tests a page that is in one or more lists already, and lists without a page.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { BrowserPage } from '../../browser.ts';
import type { Scenario } from './api_fake.ts';
import {
    find,
    menu_button,
    menu_item,
    menu_open,
    menu_press,
    message_is,
    message_is_gone,
    PAGE,
    popup_start,
    row,
    rows_rest,
    undo
} from './popup.ts';

const LISTS = ['Spoon carving', 'Mushrooms of Europe', 'Shoemaking', 'Skiing', 'Recipes', 'Tech blogs', 'Films'];
const REMOVE_GUARD_MS = 500;
const LISTS_COUNT_STEP = 100;

let popup: Awaited<ReturnType<typeof popup_start>>;
before(async () => (popup = await popup_start()));
after(() => popup?.stop());

interface Start extends Partial<Scenario> {
    /** The lists that have the page before the popup opens. */
    lists_earlier?: string[];
}

async function run({ lists_earlier = [], ...scenario }: Start, body: (page: BrowserPage) => Promise<void>) {
    const earlier = { url: PAGE.url, lists: lists_earlier };
    const page = await popup.open({ lists: LISTS, inbox: [], earlier, ...scenario });
    await body(page);
    assert.deepEqual(page.errors, []);
    await page.close();
}

const field = `document.querySelector('input')`;
const inbox_button = `document.querySelector('button[aria-label$=" inbox"]')`;
const places = () => popup.api.places(PAGE.url).sort();
const list_names = () => popup.api.lists.map(({ name }) => name);
const link_in = (name: string) => popup.api.lists.find((list) => list.name === name)!.links[0];
const label_active = `document.activeElement.getAttribute('aria-label')`;
/** The names of the rows with a check mark, from the top. */
const MARKS = `[...document.querySelectorAll('ul[aria-label="Lists"] > li')]
    .filter((row) => row.querySelector('.fa-circle-check')).map((row) => row.querySelector('span[title]').title)`;
const marks_are = (page: BrowserPage, names: string[]) =>
    page.wait_for(`JSON.stringify(${MARKS}) === '${JSON.stringify(names)}'`);
const inbox_is_known = (page: BrowserPage) => page.wait_for(`${inbox_button}.ariaLabel === 'Remove from inbox'`);
const row_label_is = (page: BrowserPage, name: string, label: string) =>
    page.wait_for(`${row(name)}.querySelector('button').ariaLabel === '${label}'`);
async function remove(page: BrowserPage, name: string) {
    await new Promise((resolve) => setTimeout(resolve, REMOVE_GUARD_MS));
    await page.press(`document.querySelector('ul button[aria-label="Remove from ${name}"]')`);
}
async function name_type(page: BrowserPage, name: string) {
    await page.evaluate(`${field}.focus()`);
    await page.type(name);
    await page.wait_for(`${menu_button(name)} !== null`);
}

// marks

test('each list with the website has a mark, and the marks move nothing', async () => {
    const earlier = { url: PAGE.url, lists: ['Shoemaking', 'Films'] };
    popup.api.scenario_set({ lists: LISTS, inbox: [], earlier });
    const answer = popup.api.hold('GET /lili/');
    const page = await popup.open_stored({});
    await page.wait_for(`Boolean(${row('Films')})`);
    const PLACES = `JSON.stringify([...document.querySelectorAll('main input, ul[aria-label="Lists"] > li, ul > li i.w-5, ul button[aria-haspopup]')]
            .map((element) => element.getBoundingClientRect()))`;
    const places_before = await page.evaluate(PLACES);
    await page.evaluate(`${field}.focus()`);
    for (let index = 0; index < 3; index++) await page.key('ArrowDown');
    assert.equal(await page.evaluate(label_active), 'Add to Shoemaking, 4 links');
    answer();
    await marks_are(page, ['Shoemaking', 'Films']);
    // The row has a new button, and the keyboard is still there.
    await page.wait_for(`${label_active} === 'Remove from Shoemaking'`);
    // No row has another height or place. The names and icons of the marked rows are where they were.
    assert.equal(await page.evaluate(PLACES), places_before);
    // Nothing large may be in the storage of the browser.
    assert.equal(await page.evaluate(`JSON.stringify(localStorage).includes('spoons.example')`), false);
    assert.deepEqual(page.errors, []);
    await page.close();
});

// A click that was on its way to "Add" must not remove the link.
test('a click in the moment of the mark removes nothing', () =>
    run({ lists_earlier: ['Skiing'] }, async (page) => {
        await page.wait_for(`${MARKS}.length === 1`);
        await page.evaluate(`document.querySelector('ul button[aria-label="Remove from Skiing"]').click()`);
        assert.deepEqual(places(), ['Skiing']);
        await remove(page, 'Skiing');
        await marks_are(page, []);
        assert.deepEqual(places(), []);
    }));

test('the marks of an account with many lists', () => {
    const lists = Array.from({ length: LISTS_COUNT_STEP + 5 }, (_, index) => `List ${index}.`);
    return run({ lists, lists_earlier: ['List 2.', 'List 104.'] }, async (page) => {
        await marks_are(page, ['List 2.', 'List 104.']);
        const requests = popup.api.operations.filter((operation) => operation === 'GET /lili/');
        assert.equal(requests.length, 2);
    });
});

// Without the marks, the user can still save. The end of the rows says that something is absent.
test('the marks do not load', async () => {
    popup.api.scenario_set({ lists: LISTS, inbox: [], earlier: { url: PAGE.url, lists: ['Skiing'] } });
    popup.api.failures.add('GET /lili/');
    const page = await popup.open_stored({});
    await page.wait_for(`Boolean(${find('button', 'Load lists again')})`);
    assert.equal(await page.evaluate(`document.querySelectorAll('ul[aria-label="Lists"] > li').length`), LISTS.length);
    popup.api.failures.clear();
    await page.press(find('button', 'Load lists again'));
    await marks_are(page, ['Skiing']);
    await page.wait_for(`!${find('button', 'Load lists again')}`);
    await page.close();
});

// The answer is older than the action, so it must not bring the old state back.
test('an action before the marks arrive', async () => {
    popup.api.scenario_set({ lists: LISTS, inbox: [PAGE.url], earlier: { url: PAGE.url, lists: ['Skiing'] } });
    const answer = popup.api.hold('GET /lili/');
    const page = await popup.open_stored({});
    await inbox_is_known(page);
    await page.wait_for(`Boolean(${row('Recipes')})`);
    await page.press(row('Recipes'));
    await message_is(page, 'Added to Recipes');
    answer();
    await marks_are(page, ['Skiing', 'Recipes']);
    await page.press(undo);
    await marks_are(page, ['Skiing']);
    assert.deepEqual(places(), ['Inbox', 'Skiing']);
    assert.deepEqual(page.errors, []);
    await page.close();
});

test('a pinned list of someone else has a mark, but no way to remove', async () => {
    popup.api.scenario_set({ lists: LISTS, inbox: [], earlier: { url: PAGE.url, lists: ['Skiing'] } });
    popup.api.list_foreign = 'Skiing';
    popup.api.pinned_ids = [popup.api.lists.find(({ name }) => name === 'Skiing')!.id];
    const page = await popup.open_stored({});
    await marks_are(page, ['Skiing']);
    await row_label_is(page, 'Skiing', 'Open Skiing, pinned, has the link, 5 links');
    // The user has no own copy, so a click adds and there is nothing to keep.
    await row_label_is(page, 'Recipes', 'Add to Recipes, 1 link');
    await menu_open(page, 'Recipes');
    assert.equal(await page.evaluate(`Boolean(${menu_item('Add here too')})`), false);
    await page.key('Escape');
    // Its menu has no "Add here too" also if the user has a copy.
    await page.press(row('Recipes'));
    await message_is(page, 'Added to Recipes');
    await menu_open(page, 'Skiing');
    assert.equal(await page.evaluate(`Boolean(${menu_item('Add here too')})`), false);
    assert.equal(await page.evaluate(`Boolean(${menu_item('Unpin')})`), true);
    assert.deepEqual(page.errors, []);
    await page.close();
});

// one more list

test('the menu adds the website to a second list, and undo removes only the new link', () =>
    run({ lists_earlier: ['Shoemaking'] }, async (page) => {
        await marks_are(page, ['Shoemaking']);
        await row_label_is(page, 'Recipes', 'Move to Recipes, 1 link');
        await menu_press(page, 'Recipes', 'Add here too');
        await message_is(page, 'Added to Recipes');
        await marks_are(page, ['Shoemaking', 'Recipes']);
        assert.deepEqual(places(), ['Recipes', 'Shoemaking']);
        // The text of the user goes with the link.
        assert.equal(link_in('Recipes').description, 'From Shoemaking');
        await page.press(undo);
        await message_is_gone(page);
        await marks_are(page, ['Shoemaking']);
        assert.deepEqual(places(), ['Shoemaking']);
        await row_label_is(page, 'Recipes', 'Move to Recipes, 1 link');
    }));

test('a click moves the website out of the only list, and undo brings it back', () =>
    run({ lists_earlier: ['Shoemaking'] }, async (page) => {
        await marks_are(page, ['Shoemaking']);
        await page.press(row('Recipes'));
        await message_is(page, 'Moved to Recipes');
        assert.deepEqual(places(), ['Recipes']);
        await page.press(undo);
        await marks_are(page, ['Shoemaking']);
        assert.deepEqual(places(), ['Shoemaking']);
    }));

// Nothing says which of the two lists loses its link, so none does.
test('with two lists a click adds, and "Remove" works for one list', () =>
    run({ lists_earlier: ['Shoemaking', 'Films'] }, async (page) => {
        await marks_are(page, ['Shoemaking', 'Films']);
        await row_label_is(page, 'Recipes', 'Add to Recipes, 1 link');
        await page.press(row('Recipes'));
        await message_is(page, 'Added to Recipes');
        assert.deepEqual(places(), ['Films', 'Recipes', 'Shoemaking']);
        await remove(page, 'Shoemaking');
        await marks_are(page, ['Recipes', 'Films']);
        assert.deepEqual(places(), ['Films', 'Recipes']);
    }));

test('in the inbox and in a list', () =>
    run({ inbox: [PAGE.url], lists_earlier: ['Shoemaking'] }, async (page) => {
        await inbox_is_known(page);
        await marks_are(page, ['Shoemaking']);
        // The menu leaves the link in the inbox.
        await menu_press(page, 'Skiing', 'Add here too');
        await message_is(page, 'Added to Skiing');
        assert.deepEqual(places(), ['Inbox', 'Shoemaking', 'Skiing']);
        await inbox_is_known(page);
        // A click takes it out of the inbox, and out of no list.
        await page.press(row('Recipes'));
        await message_is(page, 'Added to Recipes');
        assert.deepEqual(places(), ['Recipes', 'Shoemaking', 'Skiing']);
        await page.press(undo);
        await inbox_is_known(page);
        assert.deepEqual(places(), ['Inbox', 'Shoemaking', 'Skiing']);
        await remove(page, 'Skiing');
        await marks_are(page, ['Shoemaking']);
        assert.deepEqual(places(), ['Inbox', 'Shoemaking']);
    }));

// The button of the inbox is not a move out of a list that the user chose another day.
test('the inbox button leaves the list from before as it is', () =>
    run({ lists_earlier: ['Shoemaking'] }, async (page) => {
        await marks_are(page, ['Shoemaking']);
        assert.equal(await page.evaluate(`${inbox_button}.ariaLabel`), 'Save to inbox');
        await page.press(inbox_button);
        await message_is(page, 'Saved to your inbox');
        assert.deepEqual(places(), ['Inbox', 'Shoemaking']);
        await page.wait_for(`${inbox_button}.ariaLabel === 'Remove from inbox'`);
        await new Promise((resolve) => setTimeout(resolve, REMOVE_GUARD_MS));
        await page.press(inbox_button);
        await page.wait_for(`${inbox_button}.ariaLabel === 'Save to inbox'`);
        assert.deepEqual(places(), ['Shoemaking']);
        await marks_are(page, ['Shoemaking']);
    }));

test('a suggestion stays open while the menu adds and pins', () =>
    run({ suggestion: 'Skiing', lists_earlier: ['Shoemaking'] }, async (page) => {
        await marks_are(page, ['Shoemaking']);
        await page.press(inbox_button);
        await page.wait_for(`${find('main', 'Suggested')} !== undefined`);
        await menu_press(page, 'Films', 'Pin to the top');
        await page.wait_for(`document.querySelector('ul[aria-label="Lists"] > li span[title]').title === 'Films'`);
        await menu_press(page, 'Films', 'Add here too');
        await message_is(page, 'Added to Films');
        await marks_are(page, ['Films', 'Shoemaking']);
        await rows_rest(page);
        await page.press(find('button', 'OK'));
        await message_is(page, 'Added to Skiing');
        assert.deepEqual(places(), ['Films', 'Shoemaking', 'Skiing']);
        // The pin is still there, and the menu can take it off.
        await menu_press(page, 'Films', 'Unpin');
        await marks_are(page, ['Shoemaking', 'Skiing', 'Films']);
    }));

// To say yes would make a second link in the same list.
test('no suggestion for a list that has the website', () =>
    run({ suggestion: 'Skiing', lists_earlier: ['Skiing'] }, async (page) => {
        await marks_are(page, ['Skiing']);
        await page.press(inbox_button);
        await message_is(page, 'Saved to your inbox');
        assert.equal(await page.evaluate(`${find('main', 'Suggested')} === undefined`), true);
    }));

test('one more list that does not work', () =>
    run({ lists_earlier: ['Shoemaking'] }, async (page) => {
        await marks_are(page, ['Shoemaking']);
        popup.api.failures.add('POST /link/');
        await menu_press(page, 'Recipes', 'Add here too');
        await page.wait_for(`Boolean(document.querySelector('[role=alert]'))`);
        await marks_are(page, ['Shoemaking']);
        assert.deepEqual(places(), ['Shoemaking']);
    }));

// new names

test('an empty list from a new name, and undo', () =>
    run({ lists_earlier: ['Shoemaking'] }, async (page) => {
        await marks_are(page, ['Shoemaking']);
        await name_type(page, 'Pottery');
        await menu_press(page, 'Pottery', 'Make an empty list');
        await message_is(page, 'Made the empty list Pottery');
        await row_label_is(page, 'Pottery', 'Move to Pottery, 0 links');
        assert.deepEqual(places(), ['Shoemaking']);
        assert.deepEqual(list_names(), ['Pottery', ...LISTS]);
        await page.press(undo);
        await message_is_gone(page);
        await page.wait_for(`${row('Pottery')}.innerText.includes('New list')`);
        assert.deepEqual(list_names(), LISTS);
    }));

// The user made the list on purpose, so it stays without its link.
test('an empty list stays after the undo of an add', () =>
    run({}, async (page) => {
        await name_type(page, 'Pottery');
        await menu_press(page, 'Pottery', 'Make an empty list');
        await message_is(page, 'Made the empty list Pottery');
        await page.press(row('Pottery'));
        await message_is(page, 'Added to Pottery');
        await page.press(undo);
        await message_is_gone(page);
        await row_label_is(page, 'Pottery', 'Add to Pottery, 0 links');
        assert.deepEqual(list_names(), ['Pottery', ...LISTS]);
    }));

test('a new list as the second one, and undo', () =>
    run({ lists_earlier: ['Shoemaking'] }, async (page) => {
        await marks_are(page, ['Shoemaking']);
        await name_type(page, 'Pottery');
        await menu_press(page, 'Pottery', 'Add here too');
        await message_is(page, 'Added to Pottery');
        assert.deepEqual(places(), ['Pottery', 'Shoemaking']);
        assert.equal(link_in('Pottery').description, 'From Shoemaking');
        await page.press(undo);
        await page.wait_for(`${row('Pottery')}.innerText.includes('New list')`);
        assert.deepEqual(places(), ['Shoemaking']);
        assert.deepEqual(list_names(), LISTS);
    }));

for (const way of ['the menu', 'Enter'])
    test(`an empty list on a tab that cannot be saved, with ${way}`, async () => {
        popup.api.scenario_set({ lists: LISTS, inbox: [] });
        const page = await popup.open_stored({}, { url: 'chrome://settings', title: 'Settings' });
        await page.wait_for(`Boolean(${row('Skiing')})`);
        await name_type(page, 'Pottery');
        if (way === 'Enter') await page.key('Enter');
        else await menu_press(page, 'Pottery', 'Make an empty list');
        await message_is(page, 'Made the empty list Pottery');
        await row_label_is(page, 'Pottery', 'Open Pottery, 0 links');
        assert.deepEqual(list_names(), ['Pottery', ...LISTS]);
        assert.equal(popup.api.lists[0].links.length, 0);
        // No page to look for, so no large answer.
        assert.equal(popup.api.operations.includes('GET /lili/'), false);
        assert.deepEqual(page.errors, []);
        await page.close();
    });

test('the keyboard reaches all three', () =>
    run({ lists_earlier: ['Shoemaking'] }, async (page) => {
        await marks_are(page, ['Shoemaking']);
        // one more list
        await page.evaluate(`${field}.focus()`);
        await page.key('ArrowDown');
        await page.key('Tab');
        assert.equal(await page.evaluate(label_active), 'Actions for Spoon carving');
        await page.key('Enter');
        await page.wait_for(`document.activeElement.innerText.startsWith('Add here too')`);
        await page.key('Enter');
        await message_is(page, 'Added to Spoon carving');
        // The focus is still on the menu of the row.
        assert.equal(await page.evaluate(label_active), 'Actions for Spoon carving');

        // a mark, and out of one list
        await page.evaluate(`${field}.focus()`);
        for (let index = 0; index < 3; index++) await page.key('ArrowDown');
        assert.equal(await page.evaluate(label_active), 'Remove from Shoemaking');
        await new Promise((resolve) => setTimeout(resolve, REMOVE_GUARD_MS));
        await page.key('Enter');
        await marks_are(page, ['Spoon carving']);
        assert.deepEqual(places(), ['Spoon carving']);

        // an empty list
        await name_type(page, 'Pottery');
        await page.key('Tab');
        await page.key('Tab');
        assert.equal(await page.evaluate(label_active), 'Actions for Pottery');
        await page.key('ArrowDown');
        await page.wait_for(`document.activeElement.innerText.startsWith('Add here too')`);
        await page.key('ArrowDown');
        await page.key('Enter');
        await message_is(page, 'Made the empty list Pottery');
        await page.wait_for(`document.activeElement === ${field}`);
    }));
