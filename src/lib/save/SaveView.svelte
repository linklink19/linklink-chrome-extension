<!-- The first view: the page with its button for the inbox, and all lists. Each place shows its own state. -->
<script lang="ts">
    import { onMount, tick, untrack } from 'svelte';
    import { account_check } from '$lib/account/account_check.svelte';
    import { LiliService, type LiliOutput, type Link, type ListTarget, type Suggestion } from '$lib/api/openapi';
    import { error_text, with_time_limit } from '$lib/api_request';
    import { WEBSITE_URL } from '$lib/constants';
    import { inbox_get, inbox_links_restore, links_delete, links_move, type MoveTarget } from './inbox_api';
    import InboxButton from './InboxButton.svelte';
    import { ListTargets } from './list_targets.svelte';
    import ListPicker from './ListPicker.svelte';
    import { type Page, page_can_be_saved } from './page';
    import { page_save, type PageSaved } from './page_save';
    import PageSummary from './PageSummary.svelte';
    import { saves_failed_remove } from './saves_failed';
    import SavesFailedRow from './SavesFailedRow.svelte';

    interface Props {
        page_current: Page;
        pages_of_window: Page[];
        pages_failed: Page[];
        background_save: PageSaved | null;
        has_error: boolean;
    }

    interface Undo {
        /** Where the link goes back to: its last list, the inbox, or nowhere if this view made the link. */
        target: Place | 'inbox' | 'delete';
        /** The list that the move made. */
        list_new_id: string | null;
    }

    /** Where the link of this page is. */
    interface Place {
        link_id: string;
        list: ListTarget;
        /** Null if the link is in the inbox: there, the button deletes the link. */
        undo: Undo | null;
    }

    let { page_current, pages_of_window, pages_failed, background_save, has_error }: Props = $props();

    // An automatic save can go directly to a list. Its undo is the inbox.
    const place_after_save = ({ link, list }: PageSaved): Place => ({
        link_id: link.id,
        list,
        undo: list.is_inbox ? null : { target: 'inbox', list_new_id: null }
    });

    // The view shows one page from its start to its end, so later changes of the props do not matter.
    const page = untrack(() => background_save?.page ?? page_current);
    const can_be_saved = page_can_be_saved(page);
    const pages_failed_others = $derived(pages_failed.filter(({ url }) => url !== page.url));
    const lists = new ListTargets();

    let place = $state.raw<Place | null>(null);
    let suggestion = $state.raw<Suggestion | null>(null);
    /** The links that the user removed from the inbox, with the names and descriptions of the user. */
    let removed: { links: Link[]; suggestion: Suggestion | null } | null = null;
    /** The user did something here, so an answer about the time before is too old. */
    let has_changed = false;
    let status = $state('');
    let list_id_first = $state<string | null>(null);
    let target_busy = $state.raw<MoveTarget | 'inbox' | null>(null);
    let error = $state(
        untrack(() => {
            if (has_error) return 'Your browser did not answer. Close this window, then open it again.';
            // Also true while a save by the shortcut runs.
            return pages_failed.some(({ url }) => url === page.url) ? 'This page is not saved yet.' : '';
        })
    );
    let inbox_button = $state<InboxButton>();
    let picker = $state<ListPicker>();

    const is_in_inbox = $derived(place?.list.is_inbox === true);

    let inbox_request: Promise<LiliOutput> | null = null;
    let inbox_id = $state<string | null>(null);

    /** Checks the login first, because the request fails with tokens that are too old. */
    function inbox_load(): Promise<LiliOutput> {
        inbox_request ??= account_check()
            .then((account) => {
                if (account === null) throw new Error('Not logged in');
                return inbox_get();
            })
            .then((inbox) => {
                inbox_id = inbox.id;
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
        if (saved.list.is_inbox) {
            inbox_id = saved.list.id;
            suggestion = saved.suggestion;
        }
        list_id_first = saved.list.is_inbox ? (saved.suggestion?.lili_id ?? null) : saved.list.id;
    }

    untrack(() => background_save && saved_show(background_save));

    /** Moves the focus only if the user is not at a different place already. */
    async function focus_next() {
        const is_free =
            inbox_button?.has_focus() || [document.body, null].includes(document.activeElement as HTMLElement);
        await tick();
        if (is_free || document.activeElement === document.body) picker?.focus();
    }

    onMount(async () => {
        if (place) focus_next();
        else inbox_button?.focus_quietly();
        try {
            const { id, name, links } = await inbox_load();
            const link = links.find(({ url }) => url === page.url);
            if (!link || place || has_changed) return;
            place = { link_id: link.id, list: { id, name, is_inbox: true }, undo: null };
            error = '';
            await saves_failed_remove(page);
            focus_next();
        } catch (reason) {
            // No message: the user can add the page without this answer, and the lists show a lost connection.
            console.warn(reason);
        }
    });

    async function attempt(target: MoveTarget | 'inbox', action: () => Promise<void>) {
        if (target_busy) return;
        target_busy = target;
        has_changed = true;
        error = '';
        status = '';
        try {
            await action();
        } catch (reason) {
            error ||= error_text(reason);
        } finally {
            target_busy = null;
        }
    }

    /** Brings back a link that the user removed here, or saves the page. */
    async function page_add(): Promise<PageSaved> {
        if (removed === null) return page_save(page, account_check);
        const { id, name } = await inbox_load();
        const [link] = await inbox_links_restore(id, removed.links);
        return { page, link, link_is_new: true, list: { id, name, is_inbox: true }, suggestion: removed.suggestion };
    }

    async function inbox_remove() {
        await attempt('inbox', async () => {
            // Asks again, because the inbox can have the page two times, and a different window can change the link.
            const links = (await inbox_get()).links.filter(({ id, url }) => id === place?.link_id || url === page.url);
            if (links.length > 0) {
                await links_delete(links.map(({ id }) => id));
                removed = { links, suggestion };
            }
            place = null;
            suggestion = null;
            status = 'Removed from your inbox';
        });
    }

    async function inbox_add() {
        await attempt('inbox', async () => {
            if (place === null) {
                const saved = await page_add();
                saved_show(saved);
                // The connection works again.
                if (lists.error) lists.load();
                if (!saved.list.is_inbox) lists.links_count_change(saved.list, 1);
                return;
            }
            const before = place;
            const { list } = await links_move([before.link_id], { lili_id: (await inbox_load()).id });
            lists.links_count_change(before.list, -1);
            place = { ...before, list, undo: null };
        });
        if (place) focus_next();
    }

    async function list_add(target: MoveTarget) {
        await attempt(target, async () => {
            const before = place;
            let undo_target: Undo['target'];
            let from: Place;
            if (before) {
                from = before;
                undo_target = before.list.is_inbox ? 'inbox' : before;
            } else {
                // The save comes first, so that the page is not lost if the move fails.
                const saved = await page_add();
                from = place_after_save(saved);
                if (saved.list.is_inbox) inbox_id = saved.list.id;
                undo_target = saved.link_is_new ? 'delete' : 'inbox';
            }
            const is_there = 'lili_id' in target && target.lili_id === from.list.id;
            if (is_there) {
                // The automatic mode selected the same list.
                lists.links_count_change(from.list, 1);
                place = { ...from, undo: { target: undo_target, list_new_id: null } };
                return;
            }
            const { list, list_is_new } = await links_move([from.link_id], target).catch((reason) => {
                if (before === null) {
                    place = from;
                    const name = from.list.is_inbox ? 'your inbox' : `“${from.list.name}”`;
                    error = `The link is in ${name}, but not in the list that you selected. Try again.`;
                }
                throw reason;
            });
            if (before && !before.list.is_inbox) lists.links_count_change(before.list, -1);
            lists.links_count_change(list, 1);
            place = {
                link_id: from.link_id,
                list,
                undo: { target: undo_target, list_new_id: list_is_new ? list.id : null }
            };
            suggestion = null;
        });
        await focus_after_row();
    }

    async function list_undo() {
        const before = place;
        const undo = before?.undo;
        if (!before || !undo) return;
        const { target, list_new_id } = undo;
        await attempt({ lili_id: before.list.id }, async () => {
            if (target === 'delete') {
                await links_delete([before.link_id]);
                place = null;
            } else {
                const lili_id = target === 'inbox' ? (await inbox_load()).id : target.list.id;
                const { list } = await links_move([before.link_id], { lili_id });
                if (target === 'inbox') {
                    place = { ...before, list, undo: null };
                } else {
                    lists.links_count_change(list, 1);
                    place = target;
                }
            }
            lists.links_count_change(before.list, -1);
            if (list_new_id) await list_delete_if_empty(list_new_id);
        });
        await focus_after_row();
    }

    async function list_delete_if_empty(id: string) {
        const list = await with_time_limit(LiliService.liliIdGet({ id }));
        if (list.links.length > 0) return;
        await with_time_limit(LiliService.liliIdDelete({ id }));
        lists.remove(id);
    }

    /** The buttons of a suggestion go away after a click, so the focus needs a new place. */
    async function focus_after_row() {
        await tick();
        if (document.activeElement === document.body) picker?.focus();
    }

    function suggestion_refuse() {
        suggestion = null;
        focus_after_row();
    }
</script>

<div class="flex h-full flex-col p-6 pt-4 pb-3">
    <h1 class="sr-only">Save this page</h1>
    <PageSummary {page} {error}>
        {#snippet action()}
            {#if can_be_saved}
                <InboxButton
                    bind:this={inbox_button}
                    {is_in_inbox}
                    is_in_list={place !== null && !is_in_inbox}
                    is_busy={target_busy === 'inbox'}
                    onadd={inbox_add}
                    onremove={inbox_remove}
                />
            {/if}
        {/snippet}
    </PageSummary>
    <p class="sr-only" role="status">
        {place ? `The link is in ${place.list.is_inbox ? 'your inbox' : place.list.name}` : status}
    </p>

    <div class="flex min-h-0 grow flex-col pt-3">
        {#if can_be_saved}
            <ListPicker
                bind:this={picker}
                {lists}
                target_busy={target_busy === 'inbox' ? null : target_busy}
                is_busy={target_busy !== null}
                list_added={place && !is_in_inbox ? place.list : null}
                {list_id_first}
                {suggestion}
                onselect={list_add}
                onremove={list_undo}
                onrefuse={suggestion_refuse}
            />
        {:else if page.url !== ''}
            <p class="leading-relaxed text-base-content/70">
                This page belongs to your browser or your computer, so a link to it is not useful. Open a website, then
                save it here.
            </p>
        {/if}
    </div>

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
        <a class={['row-action', !inbox_id && 'invisible']} href="{WEBSITE_URL}/lili/{inbox_id}" target="_blank">
            <i class="fa-solid fa-inbox w-5 text-center" aria-hidden="true"></i>
            <span class="grow">Open your inbox</span>
            <i class="fa-solid fa-arrow-up-right-from-square text-base-content/70" aria-hidden="true"></i>
        </a>
    </div>
</div>
