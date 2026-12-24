<!-- The first view: saves the page, then offers a list for it in the same place. -->
<script lang="ts">
    import { onMount, tick, untrack } from 'svelte';
    import { account_check } from '$lib/account/account_check.svelte';
    import { LiliService, type LiliOutput, type ListTarget, type Suggestion } from '$lib/api/openapi';
    import { error_text, with_time_limit } from '$lib/api_request';
    import { WEBSITE_NAME, WEBSITE_URL } from '$lib/constants';
    import ButtonSpinner from '$lib/dialog/ButtonSpinner.svelte';
    import ErrorText from '$lib/dialog/ErrorText.svelte';
    import { inbox_get, links_move, type MoveTarget } from './inbox_api';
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
    }

    /** What the user can take back: the list where the link was, and the list that the move made. */
    interface Undo {
        /** Null is the inbox. */
        list_id: string | null;
        list_new_id: string | null;
    }

    type SaveState =
        | { step: 'ready' }
        | { step: 'saving' }
        | { step: 'failed'; error: string }
        | {
              step: 'saved';
              link_id: string;
              list: ListTarget;
              is_old: boolean;
              suggestion: Suggestion | null;
              undo: Undo | null;
          };

    let { page_current, pages_of_window, pages_failed, background_save }: Props = $props();

    const state_after_save = ({ link, list, suggestion, link_is_new }: PageSaved): SaveState => ({
        step: 'saved',
        link_id: link.id,
        list,
        is_old: !link_is_new,
        suggestion: list.is_inbox ? suggestion : null,
        undo: list.is_inbox ? null : { list_id: null, list_new_id: null }
    });

    // The view shows one page from its start to its end, so later changes of the props do not matter.
    const page = untrack(() => background_save?.page ?? page_current);
    const can_be_saved = page_can_be_saved(page);
    let save_state = $state.raw<SaveState>(
        untrack(() => {
            if (background_save) return state_after_save(background_save);
            const has_failed = pages_failed.some(({ url }) => url === page.url);
            return has_failed ? { step: 'failed', error: 'The last save of this page failed.' } : { step: 'ready' };
        })
    );
    const pages_failed_others = $derived(pages_failed.filter(({ url }) => url !== page.url));
    let is_picking = $state(false);
    let is_moving = $state(false);
    let move_error = $state('');
    let action_main = $state<HTMLButtonElement>();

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
            .catch((error) => {
                inbox_request = null;
                throw error;
            });
        return inbox_request;
    }

    async function focus_main() {
        await tick();
        action_main?.focus();
    }

    onMount(async () => {
        focus_main();
        try {
            const { id, name, links } = await inbox_load();
            const link = links.find(({ url }) => url === page.url);
            if (!link || save_state.step === 'saving' || save_state.step === 'saved') return;
            await saves_failed_remove(page);
            const list = { id, name, is_inbox: true };
            save_state = { step: 'saved', link_id: link.id, list, is_old: true, suggestion: null, undo: null };
            focus_main();
        } catch (error) {
            if (save_state.step === 'ready' || save_state.step === 'failed')
                save_state = { step: 'failed', error: error_text(error) };
            focus_main();
        }
    });

    async function save() {
        if (save_state.step === 'saving') return;
        save_state = { step: 'saving' };
        try {
            const saved = await page_save(page, account_check);
            if (saved.list.is_inbox) inbox_id = saved.list.id;
            save_state = state_after_save(saved);
        } catch (error) {
            save_state = { step: 'failed', error: error_text(error) };
        }
        await focus_main();
    }

    async function move(target: MoveTarget) {
        if (save_state.step !== 'saved' || is_moving) return;
        const before = save_state;
        is_moving = true;
        move_error = '';
        try {
            const { list, list_is_new } = await links_move([before.link_id], target);
            const undo = { list_id: before.list.id, list_new_id: list_is_new ? list.id : null };
            save_state = { ...before, list, is_old: false, suggestion: null, undo };
            is_picking = false;
        } catch (error) {
            move_error = error_text(error);
        } finally {
            is_moving = false;
        }
        await focus_main();
    }

    async function undo_move() {
        if (save_state.step !== 'saved' || save_state.undo === null || is_moving) return;
        const before = save_state;
        const { list_id, list_new_id } = save_state.undo;
        is_moving = true;
        move_error = '';
        try {
            const { list } = await links_move([before.link_id], { lili_id: list_id ?? (await inbox_load()).id });
            save_state = { ...before, list, undo: null };
            if (list_new_id) await list_delete_if_empty(list_new_id);
        } catch (error) {
            move_error = error_text(error);
        } finally {
            is_moving = false;
        }
        await focus_main();
    }

    async function list_delete_if_empty(id: string) {
        const list = await with_time_limit(LiliService.liliIdGet({ id }));
        if (list.links.length === 0) await with_time_limit(LiliService.liliIdDelete({ id }));
    }

    function suggestion_refuse() {
        if (save_state.step !== 'saved') return;
        save_state = { ...save_state, suggestion: null };
        focus_main();
    }

    function picker_open() {
        move_error = '';
        is_picking = true;
    }

    function picker_close() {
        is_picking = false;
        focus_main();
    }
</script>

{#snippet other_list(is_main: boolean)}
    {#if is_main}
        <button bind:this={action_main} type="button" class="btn" onclick={picker_open}>Other list…</button>
    {:else}
        <button type="button" class="btn btn-ghost" onclick={picker_open}>Other list…</button>
    {/if}
{/snippet}

<div class="flex h-full flex-col gap-4 p-6 pb-4">
    {#if is_picking && save_state.step === 'saved'}
        <h1 class="text-xl font-bold">Choose a list</h1>
        <ListPicker
            list_id_current={save_state.list.id}
            is_busy={is_moving}
            error={move_error}
            onselect={move}
            oncancel={picker_close}
        />
    {:else}
        <h1 class="shrink-0 text-xl font-bold">Save this page</h1>
        <PageSummary {page} />

        <!-- All steps use this area, so nothing around it moves. -->
        <div class="flex min-h-0 grow flex-col gap-3">
            {#if !can_be_saved}
                <p class="leading-relaxed text-base-content/70">
                    This page belongs to your browser or your computer, so a link to it is not useful. Open a website,
                    then save it here.
                </p>
            {:else if save_state.step === 'saved'}
                {@const { list, suggestion, undo, is_old } = save_state}
                <p class="flex min-w-0 items-center gap-2" role="status">
                    <i class="fa-solid fa-circle-check text-success" aria-hidden="true"></i>
                    <span class="shrink-0">{is_old && list.is_inbox ? 'Already in' : 'Saved in'}</span>
                    <a
                        class="min-w-0 truncate rounded-sm font-bold underline-offset-4 hover:underline"
                        href="{WEBSITE_URL}/lili/{list.id}"
                        target="_blank"
                        title="Open {list.is_inbox ? 'your inbox' : list.name} on {WEBSITE_NAME}"
                    >
                        {list.is_inbox ? 'your inbox' : list.name}
                    </a>
                </p>
                {#if suggestion}
                    {@const is_new = suggestion.lili_id === null}
                    <div
                        class={[
                            'flex flex-col gap-1 rounded-box px-4 py-3',
                            is_new ? 'border border-dashed' : 'bg-base-200'
                        ]}
                    >
                        <p class="text-sm text-base-content/70">
                            {is_new ? 'No list fits. Make a new list for it?' : 'Put it in this list?'}
                        </p>
                        <p class="flex min-w-0 items-center gap-2">
                            <i class={['fa-solid', is_new ? 'fa-plus' : 'fa-list']} aria-hidden="true"></i>
                            <span class="truncate" title={suggestion.list_name}>{suggestion.list_name}</span>
                            {#if is_new}<span class="badge shrink-0 badge-outline badge-sm">New</span>{/if}
                        </p>
                    </div>
                {/if}
                <div class="flex gap-2">
                    {#if suggestion}
                        {@const { lili_id, list_name } = suggestion}
                        <!-- "OK" breaks SV-5 of UISTYLE. The question is directly above it, and the user chose the word. -->
                        <button
                            bind:this={action_main}
                            type="button"
                            class="btn btn-main"
                            onclick={() => move(lili_id === null ? { list_name } : { lili_id })}
                        >
                            {lili_id === null ? 'Make list' : 'OK'}
                            {#if is_moving}<ButtonSpinner />{/if}
                        </button>
                        <button type="button" class="btn" onclick={suggestion_refuse}>No</button>
                        {@render other_list(false)}
                    {:else if undo}
                        <button bind:this={action_main} type="button" class="btn" onclick={undo_move}>
                            Undo
                            {#if is_moving}<ButtonSpinner />{/if}
                        </button>
                        {@render other_list(false)}
                    {:else}
                        {@render other_list(true)}
                    {/if}
                </div>
                <ErrorText text={move_error} />
            {:else}
                <button bind:this={action_main} type="button" class="btn btn-main h-14 w-full" onclick={save}>
                    <i class="fa-solid fa-inbox" aria-hidden="true"></i>
                    {save_state.step === 'failed' ? 'Try again' : 'Save to inbox'}
                    {#if save_state.step === 'saving'}<ButtonSpinner />{/if}
                </button>
                <ErrorText text={save_state.step === 'failed' ? save_state.error : ''} />
            {/if}
        </div>

        <div class="flex shrink-0 flex-col border-t pt-2">
            {#if pages_failed_others.length > 0}
                <SavesFailedRow pages={pages_failed_others} ondone={focus_main} />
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
    {/if}
</div>
