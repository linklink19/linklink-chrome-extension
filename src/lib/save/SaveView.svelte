<!-- The first view: the page with its button for the inbox, and all lists. Each place shows its own state. -->
<script lang="ts">
    import { onMount, tick, untrack } from 'svelte';
    import type { LiliOutput, Link, LinksMoved, ListTarget, Suggestion } from '$lib/api/openapi';
    import { error_text } from '$lib/api_request';
    import { list_make } from '$lib/lists/lists';
    import { inbox_store } from '$lib/stores.svelte';
    import {
        inbox_get,
        link_copy,
        links_delete,
        links_move,
        list_delete,
        list_get,
        lists_get,
        type MoveTarget
    } from './inbox_api';
    import InboxButton from './InboxButton.svelte';
    import { ListTargets } from './list_targets.svelte';
    import ListPicker from './ListPicker.svelte';
    import { type Page, page_can_be_saved } from './page';
    import { page_save, type PageSaved } from './page_save';
    import { PagePlaces, type Place } from './page_places.svelte';
    import PageSummary from './PageSummary.svelte';
    import { saves_failed_remove } from './saves_failed';
    import SaveMessage from './SaveMessage.svelte';
    import SavesFailedRow from './SavesFailedRow.svelte';
    import { stored_inbox_change } from './stored_inbox';
    import SuggestionRow from './SuggestionRow.svelte';

    interface Props {
        page_current: Page;
        pages_of_window: Page[];
        pages_failed: Page[];
        background_save: PageSaved | null;
        has_error: boolean;
    }

    /** An action that the user can take back for some seconds. */
    interface Added {
        text: string;
        undo: () => Promise<void>;
    }

    let { page_current, pages_of_window, pages_failed, background_save, has_error }: Props = $props();

    /** The API gives this many lists with their links in one answer. */
    const LISTS_COUNT_STEP = 100;
    const LISTS_COUNT_MAX = 10_000;

    const place_after_save = ({ link, list }: PageSaved): Place => ({
        list,
        links: [link],
        origin: list.is_inbox ? 'popup' : 'automatic',
        list_is_new: false,
        can_edit: true
    });

    // The view shows one page from its start to its end, so later changes of the props do not matter.
    const page = untrack(() => background_save?.page ?? page_current);
    const can_be_saved = page_can_be_saved(page);
    const pages_failed_others = $derived(pages_failed.filter(({ url }) => url !== page.url));
    const lists = new ListTargets(places_load);
    const places = new PagePlaces();

    let suggestion = $state.raw<Suggestion | null>(null);
    /** The link that the user removed here, with the name and the description of the user. */
    let removed: { link: Link; suggestion: Suggestion | null } | null = null;
    /** The user did something here, so an answer about the time before is too old. */
    let has_changed = false;
    let status = $state('');
    let target_busy = $state.raw<MoveTarget | 'inbox' | 'undo' | null>(null);
    let added = $state.raw<Added | null>(null);
    /** Why the last action failed. */
    let error = $state('');
    let error_start = $state(
        untrack(() => {
            if (has_error) return 'Your browser did not answer. Close this window, then open it again.';
            // Also true while a save by the shortcut runs.
            return pages_failed.some(({ url }) => url === page.url) ? 'This website is not saved yet.' : '';
        })
    );
    let inbox_button = $state<InboxButton>();
    let picker = $state<ListPicker>();
    let suggestion_row = $state<SuggestionRow>();

    const is_in_inbox = $derived(places.inbox !== null);
    const place_automatic = $derived(places.all.find(({ origin }) => origin === 'automatic') ?? null);
    /** The list that the user selected here by mistake, maybe. A list from before does not lose its link to the inbox. */
    const place_popup = $derived(!is_in_inbox && places.source?.origin !== 'earlier' ? places.source : null);
    const suggestion_shown = $derived(suggestion && !places.has_list(suggestion.lili_id) ? suggestion : null);
    const lists_added = $derived(places.all.map(({ list }) => list).filter(({ is_inbox }) => !is_inbox));
    const copy_hint = $derived.by(() => {
        if (is_in_inbox) return 'It stays in your inbox';
        const lists_count = places.editable.length;
        if (lists_count === 0) return null;
        return lists_count === 1 ? 'It stays in the other list' : 'It stays in the other lists';
    });
    const status_places = $derived(
        places.all.map(({ list }) => (list.is_inbox ? 'your inbox' : list.name)).join(' and ')
    );

    let inbox_request: Promise<LiliOutput> | null = null;

    function inbox_load(): Promise<LiliOutput> {
        inbox_request ??= inbox_get()
            .then((inbox) => {
                if (!has_changed) inbox_store.value = inbox;
                return inbox;
            })
            .catch((reason) => {
                inbox_request = null;
                throw reason;
            });
        return inbox_request;
    }

    function saved_show(saved: PageSaved) {
        places.put(place_after_save(saved));
        if (saved.list.is_inbox) suggestion = saved.suggestion;
    }

    untrack(() => background_save && saved_show(background_save));

    /** Goes to the suggestion if there is one, so that Enter accepts it. */
    function focus_lists() {
        if (!suggestion_row?.focus()) picker?.focus();
    }

    /** Moves the focus only if the user is not at a different place already. */
    async function focus_next() {
        const is_free =
            inbox_button?.has_focus() || [document.body, null].includes(document.activeElement as HTMLElement);
        await tick();
        if (is_free || document.activeElement === document.body) focus_lists();
    }

    onMount(async () => {
        if (places.all.length > 0) focus_next();
        else if (can_be_saved) inbox_button?.focus_quietly();
        else picker?.focus();
        try {
            const inbox = await inbox_load();
            if (is_in_inbox) return;
            places.find([inbox], page.url, true);
            if (!is_in_inbox) return;
            error_start = '';
            await saves_failed_remove(page);
            focus_next();
        } catch (reason) {
            // No message: the user can add the page without this answer, and the lists show a lost connection.
            console.warn(reason);
        }
    });

    /** Finds the lists that have the page. The lists stay only in memory, because they can be too large for the storage. */
    async function places_load(lists_foreign: LiliOutput[]) {
        if (!can_be_saved) return;
        await places_find(lists_foreign);
        for (let offset = 0; offset < LISTS_COUNT_MAX; offset += LISTS_COUNT_STEP) {
            const lists_found = await lists_get(offset, LISTS_COUNT_STEP);
            await places_find(lists_found);
            if (lists_found.length < LISTS_COUNT_STEP) return;
        }
    }

    async function places_find(lists_found: LiliOutput[]) {
        const focus = document.activeElement;
        // A list that came after the rows would move them.
        const lists_shown = lists_found.filter(({ id }) => lists.all?.some((list) => list.id === id));
        places.find(lists_shown, page.url, false);
        await tick();
        // A row with a new state has a new button.
        const guard_focus_kept = focus === document.body || document.activeElement !== document.body;
        if (guard_focus_kept) return;
        if (focus?.id) document.getElementById(focus.id)?.focus();
        await focus_after_row();
    }

    function target_is_busy(target: MoveTarget): boolean {
        if (target_busy === null || typeof target_busy === 'string') return false;
        if ('lili_id' in target) return 'lili_id' in target_busy && target_busy.lili_id === target.lili_id;
        return 'list_name' in target_busy && target_busy.list_name === target.list_name;
    }

    async function attempt(target: MoveTarget | 'inbox' | 'undo', action: () => Promise<void>) {
        if (target_busy) return;
        target_busy = target;
        has_changed = true;
        error = '';
        error_start = '';
        status = '';
        try {
            await action();
        } catch (reason) {
            error ||= error_text(reason);
            // Only an undo that failed can be tried again.
            if (target !== 'undo') added = null;
        } finally {
            target_busy = null;
        }
    }

    /** Brings back a link that the user removed here, or saves the page. */
    async function page_add(): Promise<PageSaved> {
        if (removed === null) {
            const saved = await page_save(page);
            stored_inbox_change([saved.link], saved.list.id);
            return saved;
        }
        const { id, name } = await inbox_load();
        const [link] = await link_copy(id, removed.link);
        stored_inbox_change([link], id);
        const list = { id, name, is_inbox: true };
        return { page, link, link_is_new: true, list, suggestion: removed.suggestion };
    }

    async function page_move(links: Link[], target: MoveTarget): Promise<LinksMoved> {
        const moved = await links_move(
            links.map(({ id }) => id),
            target
        );
        stored_inbox_change(moved.links, moved.list.id);
        return moved;
    }

    /** Takes the page out of one place. An undo leaves the links there that the list had before. */
    async function page_remove({ list, links, list_is_new }: Place, is_undo = false) {
        // Asks again, because the list can have the page two times, and a different window can change the link.
        const list_now = await (list.is_inbox ? inbox_get() : list_get(list.id));
        const ids = links.map(({ id }) => id);
        const links_now = list_now.links.filter(({ id, url }) => ids.includes(id) || (!is_undo && url === page.url));
        if (links_now.length > 0) {
            await links_delete(links_now.map(({ id }) => id));
            stored_inbox_change(links_now, null);
            // One is enough: a second copy has no use.
            removed = { link: links_now[0], suggestion: list.is_inbox ? suggestion : null };
        }
        places.take([...links, ...links_now]);
        added = null;
        status = 'The website is not saved any more';
        if (list.is_inbox) {
            suggestion = null;
            return;
        }
        lists.links_count_change(list, -links_now.length);
        if (list_is_new) await list_unused_delete(list);
    }

    async function list_unused_delete({ id }: ListTarget) {
        if ((await list_get(id)).links.length > 0) return;
        await list_delete(id);
        lists.remove(id);
    }

    async function place_remove(list_id: string) {
        const place = places.all.find(({ list }) => list.id === list_id);
        if (place === undefined) return;
        await attempt(place.list.is_inbox ? 'inbox' : { lili_id: list_id }, () => page_remove(place));
        await focus_after_row();
    }

    /** `before` is the place that lost the link. An undo brings it back, with `suggestion_before`. */
    function added_show(before: Place | null, now: Place, suggestion_before: Suggestion | null) {
        const name = now.list.is_inbox ? 'your inbox' : now.list.name;
        const is_move = before !== null && (now.list.is_inbox || !before.list.is_inbox);
        const verb = is_move ? 'Moved' : now.list.is_inbox ? 'Saved' : 'Added';
        added = {
            text: `${verb} to ${name}`,
            undo: async () => {
                if (before === null) {
                    await page_remove(now, true);
                    return;
                }
                const { links } = await page_move(now.links, { lili_id: before.list.id });
                if (!before.list.is_inbox) lists.links_count_change(before.list, links.length);
                places.take(links);
                places.put({ ...before, links });
                added = null;
                suggestion = suggestion_before;
                if (now.list.is_inbox) return;
                lists.links_count_change(now.list, -links.length);
                if (now.list_is_new) await list_unused_delete(now.list);
            }
        };
    }

    async function undo() {
        if (added === null) return;
        await attempt('undo', added.undo);
        await focus_after_row();
    }

    /** `before` is the list that loses the link. */
    async function inbox_add(before: Place | null) {
        await attempt('inbox', async () => {
            if (before === null) {
                const saved = await page_add();
                saved_show(saved);
                // An undo must not remove a link that was there before.
                if (saved.link_is_new) added_show(null, place_after_save(saved), null);
                else added = null;
                // The connection works again.
                if (lists.error) lists.load();
                if (!saved.list.is_inbox) lists.links_count_change(saved.list, 1);
                return;
            }
            const { list, links } = await page_move(before.links, { lili_id: (await inbox_load()).id });
            lists.links_count_change(before.list, -links.length);
            const now: Place = { list, links, origin: 'popup', list_is_new: false, can_edit: true };
            places.take(links);
            places.put(now);
            added_show(before, now, null);
        });
        if (places.all.length > 0) focus_next();
    }

    async function list_add(target: MoveTarget) {
        await attempt(target, async () => {
            let before = places.source;
            // The save comes first, so that the page is not lost if the move fails.
            const saved = before ? null : await page_add();
            const from = before ?? place_after_save(saved!);
            const is_there = 'lili_id' in target && target.lili_id === from.list.id;
            if (is_there) {
                // The automatic mode selected the same list.
                lists.links_count_change(from.list, 1);
                const now: Place = { ...from, origin: 'popup' };
                places.put(now);
                added_show(before, now, null);
                return;
            }
            const { list, links, list_is_new } = await page_move(from.links, target).catch((reason) => {
                if (before === null) {
                    places.put(from);
                    const name = from.list.is_inbox ? 'your inbox' : `“${from.list.name}”`;
                    error = `The link is in ${name}, but not in the list that you selected. Try again.`;
                }
                throw reason;
            });
            if (before && !before.list.is_inbox) lists.links_count_change(before.list, -links.length);
            lists.links_count_change(list, links.length);
            const now: Place = { list, links, origin: 'popup', list_is_new, can_edit: true };
            places.take(links);
            places.put(now);
            // The link was in the inbox before this popup knew it, so an undo brings it back there.
            if (saved && !saved.link_is_new) before = from;
            added_show(before, now, suggestion);
            suggestion = null;
        });
        await focus_after_row();
    }

    /** Adds the page to one more list, and leaves it in all others. */
    async function list_copy(target: MoveTarget) {
        await attempt(target, async () => {
            // With the name and the description of the user.
            const link = (places.source ?? places.editable[0]).links[0];
            const now = await list_copy_place(target, link);
            lists.links_count_change(now.list, 1);
            places.put(now);
            added_show(null, now, null);
        });
        await focus_after_row();
    }

    async function list_copy_place(target: MoveTarget, link: Link): Promise<Place> {
        const place = { origin: 'popup' as const, can_edit: true };
        if ('list_name' in target) {
            const { id, name, links } = await list_make(target.list_name, [link]);
            return { ...place, list: { id, name, is_inbox: false }, links, list_is_new: true };
        }
        const links = await link_copy(target.lili_id, link);
        const name = lists.all?.find(({ id }) => id === target.lili_id)?.name ?? '';
        return { ...place, list: { id: target.lili_id, name, is_inbox: false }, links, list_is_new: false };
    }

    async function list_empty_make(list_name: string) {
        await attempt({ list_name }, async () => {
            const { id, name } = await list_make(list_name, []);
            const list = { id, name, is_inbox: false };
            lists.links_count_change(list, 0);
            added = {
                text: `Made the empty list ${name}`,
                undo: async () => {
                    await list_unused_delete(list);
                    added = null;
                }
            };
        });
        await focus_after_row();
    }

    /** The buttons of a suggestion go away after a click, so the focus needs a new place. */
    async function focus_after_row() {
        await tick();
        if (document.activeElement === document.body) focus_lists();
    }

    function pin_error_show(text: string) {
        // The message has one place. "Undo" does not belong to a pin.
        if (text) added = null;
        error = text;
    }

    /** "No" to a list that LinkLink selected: the page stays in the inbox, or goes there. */
    function suggestion_refuse() {
        if (target_busy) return;
        if (place_automatic) {
            inbox_add(place_automatic);
            return;
        }
        suggestion = null;
        focus_after_row();
    }
</script>

<div class="flex h-full flex-col p-6 pt-4 pb-3">
    <h1 class="sr-only">Save this website</h1>
    <PageSummary {page} error={error_start}>
        {#snippet action()}
            {#if can_be_saved}
                <InboxButton
                    bind:this={inbox_button}
                    {is_in_inbox}
                    is_in_list={place_popup !== null}
                    is_busy={target_busy === 'inbox'}
                    onadd={() => inbox_add(place_popup)}
                    onremove={() => place_remove(places.inbox!.list.id)}
                />
            {/if}
        {/snippet}
    </PageSummary>
    <p class="sr-only" role="status">
        {status_places ? `The link is in ${status_places}` : status}
    </p>

    <!-- Always here, because a suggestion comes after the save and must not move the lists. -->
    <div class="flex h-15 shrink-0 flex-col justify-center">
        {#if suggestion_shown}
            {@const { lili_id, list_name } = suggestion_shown}
            {@const target = lili_id === null ? { list_name } : { lili_id }}
            <SuggestionRow
                bind:this={suggestion_row}
                {list_name}
                list_is_new={lili_id === null}
                onselect={() => list_add(target)}
                is_busy={target_is_busy(target)}
                onrefuse={suggestion_refuse}
            />
        {:else if place_automatic}
            <SuggestionRow
                list_name={place_automatic.list.name}
                is_automatic
                onselect={() => place_remove(place_automatic.list.id)}
                is_busy={target_is_busy({ lili_id: place_automatic.list.id })}
                onrefuse={suggestion_refuse}
            />
        {:else if !can_be_saved && page.url !== ''}
            <p class="text-sm text-base-content/70">
                This tab belongs to your browser or your computer, so a link to it is not useful.
            </p>
        {/if}
    </div>

    <div class="flex min-h-0 grow flex-col pt-2">
        <ListPicker
            bind:this={picker}
            {lists}
            can_add={can_be_saved}
            target_busy={target_busy === 'inbox' || target_busy === 'undo' ? null : target_busy}
            is_busy={target_busy !== null}
            is_move={places.source !== null && !is_in_inbox}
            {lists_added}
            onselect={list_add}
            onremove={place_remove}
            oncopy={list_copy}
            {copy_hint}
            onlistmake={list_empty_make}
            onpinerror={pin_error_show}
        >
            {#snippet message()}
                {#if added || error}
                    <!-- A new action starts the time again. -->
                    {#key added}
                        <SaveMessage
                            text={added?.text}
                            {error}
                            is_busy={target_busy === 'undo'}
                            onundo={added ? undo : undefined}
                            onend={() => (added = null)}
                        />
                    {/key}
                {/if}
            {/snippet}
        </ListPicker>
    </div>

    {#if pages_failed_others.length > 0 || pages_of_window.length > 1}
        <div class="flex shrink-0 flex-col border-t pt-2">
            {#if pages_failed_others.length > 0}
                <SavesFailedRow pages={pages_failed_others} ondone={focus_after_row} />
            {/if}
            {#if pages_of_window.length > 1}
                <a class="row-action" href="/tabs">
                    <i class="fa-solid fa-layer-group w-5 text-center" aria-hidden="true"></i>
                    Save all {pages_of_window.length} tabs…
                </a>
            {/if}
        </div>
    {/if}
</div>
