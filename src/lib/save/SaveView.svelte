<!-- The first view: the page with its button for the inbox, and all lists. Each place shows its own state. -->
<script lang="ts">
    import { onMount, tick, untrack } from 'svelte';
    import { type LiliOutput, type Link, type LinksMoved, type ListTarget, type Suggestion } from '$lib/api/openapi';
    import { error_text } from '$lib/api_request';
    import { inbox_store } from '$lib/stores.svelte';
    import {
        inbox_get,
        inbox_link_restore,
        links_delete,
        links_move,
        list_delete,
        list_get,
        type MoveTarget
    } from './inbox_api';
    import InboxButton from './InboxButton.svelte';
    import { ListTargets } from './list_targets.svelte';
    import ListPicker from './ListPicker.svelte';
    import { type Page, page_can_be_saved } from './page';
    import { page_save, type PageSaved } from './page_save';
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

    /** Where the link of this page is. */
    interface Place {
        link_id: string;
        list: ListTarget;
        /** The user made the list here, so it goes away again with its only link. */
        list_is_new: boolean;
        /** LinkLink selected the list by itself. */
        is_automatic: boolean;
    }

    /** An action that the user can take back for some seconds. */
    interface Added {
        text: string;
        undo: () => Promise<void>;
    }

    let { page_current, pages_of_window, pages_failed, background_save, has_error }: Props = $props();

    const place_after_save = ({ link, list }: PageSaved): Place => ({
        link_id: link.id,
        list,
        list_is_new: false,
        is_automatic: !list.is_inbox
    });

    // The view shows one page from its start to its end, so later changes of the props do not matter.
    const page = untrack(() => background_save?.page ?? page_current);
    const can_be_saved = page_can_be_saved(page);
    const pages_failed_others = $derived(pages_failed.filter(({ url }) => url !== page.url));
    const lists = new ListTargets();

    let place = $state.raw<Place | null>(null);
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

    const is_in_inbox = $derived(place?.list.is_inbox === true);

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
        place = place_after_save(saved);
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
        if (place) focus_next();
        else if (can_be_saved) inbox_button?.focus_quietly();
        else picker?.focus();
        try {
            const { id, name, links } = await inbox_load();
            const link = links.find(({ url }) => url === page.url);
            if (!link || place || has_changed) return;
            place = { link_id: link.id, list: { id, name, is_inbox: true }, list_is_new: false, is_automatic: false };
            error_start = '';
            await saves_failed_remove(page);
            focus_next();
        } catch (reason) {
            // No message: the user can add the page without this answer, and the lists show a lost connection.
            console.warn(reason);
        }
    });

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
        const [link] = await inbox_link_restore(id, removed.link);
        stored_inbox_change([link], id);
        const list = { id, name, is_inbox: true };
        return { page, link, link_is_new: true, list, suggestion: removed.suggestion };
    }

    async function page_move(link_id: string, target: MoveTarget): Promise<LinksMoved> {
        const moved = await links_move([link_id], target);
        stored_inbox_change(moved.links, moved.list.id);
        return moved;
    }

    /** Takes the page out of its list and out of the inbox. It does not go back to the place before. */
    async function page_remove({ link_id, list, list_is_new }: Place) {
        // Asks again, because the inbox can have the page two times, and a different window can change the link.
        const [inbox, list_now] = await Promise.all([inbox_get(), list.is_inbox ? null : list_get(list.id)]);
        const links = [
            ...(list_now?.links ?? []).filter(({ id }) => id === link_id),
            ...inbox.links.filter(({ id, url }) => id === link_id || url === page.url)
        ];
        if (links.length > 0) {
            await links_delete(links.map(({ id }) => id));
            stored_inbox_change(links, null);
            // One is enough: a second copy in the inbox has no use.
            removed = { link: links[0], suggestion };
        }
        place = null;
        added = null;
        suggestion = null;
        status = 'The website is not saved any more';
        if (list.is_inbox) return;
        lists.links_count_change(list, -1);
        const has_others = list_now?.links.some(({ id }) => id !== link_id);
        if (list_is_new && !has_others) await list_new_delete(list);
    }

    async function list_new_delete({ id }: ListTarget) {
        await list_delete(id);
        lists.remove(id);
    }

    async function place_remove() {
        if (place === null) return;
        const place_now = place;
        await attempt(place.list.is_inbox ? 'inbox' : { lili_id: place.list.id }, () => page_remove(place_now));
        await focus_after_row();
    }

    /** `before` and `suggestion_before` are the state that an undo brings back. */
    function added_show(before: Place | null, suggestion_before: Suggestion | null) {
        const now = place!;
        const name = now.list.is_inbox ? 'your inbox' : now.list.name;
        const is_move = before !== null && (now.list.is_inbox || !before.list.is_inbox);
        const verb = is_move ? 'Moved' : now.list.is_inbox ? 'Saved' : 'Added';
        added = {
            text: `${verb} to ${name}`,
            undo: async () => {
                if (before === null) {
                    await page_remove(now);
                    return;
                }
                await page_move(now.link_id, { lili_id: before.list.id });
                if (!before.list.is_inbox) lists.links_count_change(before.list, 1);
                place = before;
                added = null;
                suggestion = suggestion_before;
                if (now.list.is_inbox) return;
                lists.links_count_change(now.list, -1);
                const is_list_unused = now.list_is_new && (await list_get(now.list.id)).links.length === 0;
                if (is_list_unused) await list_new_delete(now.list);
            }
        };
    }

    async function undo() {
        if (added === null) return;
        await attempt('undo', added.undo);
        await focus_after_row();
    }

    async function inbox_add() {
        await attempt('inbox', async () => {
            if (place === null) {
                const saved = await page_add();
                saved_show(saved);
                // An undo must not remove a link that was there before.
                if (saved.link_is_new) added_show(null, null);
                else added = null;
                // The connection works again.
                if (lists.error) lists.load();
                if (!saved.list.is_inbox) lists.links_count_change(saved.list, 1);
                return;
            }
            const before = place;
            const { list } = await page_move(before.link_id, { lili_id: (await inbox_load()).id });
            lists.links_count_change(before.list, -1);
            place = { link_id: before.link_id, list, list_is_new: false, is_automatic: false };
            added_show(before, null);
        });
        if (place) focus_next();
    }

    async function list_add(target: MoveTarget) {
        await attempt(target, async () => {
            let before = place;
            // The save comes first, so that the page is not lost if the move fails.
            const saved = before ? null : await page_add();
            const from = before ?? place_after_save(saved!);
            const is_there = 'lili_id' in target && target.lili_id === from.list.id;
            if (is_there) {
                // The automatic mode selected the same list.
                lists.links_count_change(from.list, 1);
                place = { ...from, is_automatic: false };
                added_show(before, null);
                return;
            }
            const { list, list_is_new } = await page_move(from.link_id, target).catch((reason) => {
                if (before === null) {
                    place = from;
                    const name = from.list.is_inbox ? 'your inbox' : `“${from.list.name}”`;
                    error = `The link is in ${name}, but not in the list that you selected. Try again.`;
                }
                throw reason;
            });
            if (before && !before.list.is_inbox) lists.links_count_change(before.list, -1);
            lists.links_count_change(list, 1);
            place = { link_id: from.link_id, list, list_is_new, is_automatic: false };
            // The link was in the inbox before this popup knew it, so an undo brings it back there.
            if (saved && !saved.link_is_new) before = from;
            added_show(before, suggestion);
            suggestion = null;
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
        if (place?.is_automatic) {
            inbox_add();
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
                    is_in_list={place !== null && !is_in_inbox}
                    is_busy={target_busy === 'inbox'}
                    onadd={inbox_add}
                    onremove={place_remove}
                />
            {/if}
        {/snippet}
    </PageSummary>
    <p class="sr-only" role="status">
        {place ? `The link is in ${place.list.is_inbox ? 'your inbox' : place.list.name}` : status}
    </p>

    <!-- Always here, because a suggestion comes after the save and must not move the lists. -->
    <div class="flex h-15 shrink-0 flex-col justify-center">
        {#if suggestion}
            {@const { lili_id, list_name } = suggestion}
            {@const target = lili_id === null ? { list_name } : { lili_id }}
            <SuggestionRow
                bind:this={suggestion_row}
                {list_name}
                list_is_new={lili_id === null}
                onselect={() => list_add(target)}
                is_busy={target_is_busy(target)}
                onrefuse={suggestion_refuse}
            />
        {:else if place?.is_automatic}
            <SuggestionRow
                list_name={place.list.name}
                is_automatic
                onselect={place_remove}
                is_busy={target_is_busy({ lili_id: place.list.id })}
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
            list_added={place && !is_in_inbox ? place.list : null}
            onselect={list_add}
            onremove={place_remove}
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
