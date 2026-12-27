<!-- One link of the inbox. Its second line has the suggestion. The height is the same in all states. -->
<script lang="ts">
    import { tick } from 'svelte';
    import type { Link } from '$lib/api/openapi';
    import ListColor from '$lib/lists/ListColor.svelte';
    import LinkRow from '$lib/lists/LinkRow.svelte';
    import { lists } from '$lib/save/list_targets.svelte';
    import type { InboxSorter } from './inbox_sorter.svelte';

    interface Props {
        link: Link;
        sorter: InboxSorter;
        /** False until the API has the link. */
        can_sort: boolean;
        onsave: (link: Link) => void;
        ondelete: () => void;
        /** Opens the dialog with all lists. */
        onpick: () => void;
        /** The keyboard sorted this link, so the next one gets the focus. */
        onnext: () => void;
    }

    let { link, sorter, can_sort, onsave, ondelete, onpick, onnext }: Props = $props();

    let button_first = $state<HTMLButtonElement>();
    let button_undo = $state<HTMLButtonElement>();

    /** False if the link moved already. */
    export function focus(): boolean {
        button_first?.focus();
        return button_first !== undefined;
    }

    const name = $derived(link.name || (link.url ?? ''));
    const move = $derived(sorter.moves.get(link.id));
    const error = $derived(sorter.errors.get(link.id) ?? '');
    const answer = $derived(sorter.answer(link));
    const suggestion = $derived(answer?.suggestion ?? null);
    const is_refused = $derived(sorter.refused.has(link.id));
    const color = $derived(lists.all?.find(({ id }) => id === suggestion?.lili_id)?.color ?? null);
    const hint = $derived.by(() => {
        if (sorter.is_loading) return 'Looking for a list…';
        return answer ? 'No matching list found' : '';
    });
    const HOVER_ONLY =
        'opacity-0 group-hover/link:opacity-100 group-has-focus-visible/link:opacity-100 [@media(hover:none)]:opacity-100';

    async function accept({ detail: clicks_count }: MouseEvent) {
        if (clicks_count > 1 || suggestion === null) return;
        sorter.move(link, suggestion);
        await tick();
        // A key has no count of clicks.
        if (clicks_count === 0) onnext();
        else button_undo?.focus();
    }

    async function undo({ detail: clicks_count }: MouseEvent) {
        if (clicks_count > 1) return;
        sorter.undo(link);
        await tick();
        button_first?.focus();
    }
</script>

<li class="group/link relative rounded-box pt-1 pb-2 hover:bg-base-200 has-focus-visible:bg-base-200" aria-label={name}>
    <div class={[move && 'invisible']}>
        <LinkRow {link} can_edit={can_sort} {onsave} {ondelete} />
        <div class="-mt-1.5 flex h-9 items-center gap-2 pr-2 pl-10 text-sm">
            {#if error}
                <span class="line-clamp-2 min-w-0 grow text-xs" title={error} role="alert">
                    <i class="fa-solid fa-circle-exclamation text-error" aria-hidden="true"></i>
                    {error}
                </span>
            {:else if suggestion}
                <span
                    class={['flex min-w-0 grow items-center gap-2', is_refused && 'line-through opacity-50']}
                    title={suggestion.list_name}
                >
                    <i class="fa-solid fa-arrow-right w-4 shrink-0 text-base-content/70" aria-hidden="true"></i>
                    <span class="shrink-0"><ListColor {color} /></span>
                    <span class="truncate">
                        {suggestion.lili_id === null ? `New list “${suggestion.list_name}”` : suggestion.list_name}
                    </span>
                </span>
            {:else}
                <span class="min-w-0 grow truncate text-base-content/70">{hint}</span>
            {/if}
            {#if !move && can_sort}
                {#if suggestion}
                    <button type="button" class={['btn-row w-26', HOVER_ONLY]} onclick={onpick}>Other list…</button>
                    {#if !error}
                        <!-- The reason of a failed move needs the space. A "No" that the user pressed stays visible, so that the user can take it back. -->
                        <button
                            type="button"
                            class={['btn-row w-14', is_refused ? 'bg-base-300' : HOVER_ONLY]}
                            aria-label="No, not to {suggestion.list_name}"
                            aria-pressed={is_refused}
                            onclick={({ detail }) => detail < 2 && sorter.refuse(link)}>No</button
                        >
                    {/if}
                    <!-- "OK" breaks SV-5 of UISTYLE: the name of the list is next to it, as on the website. -->
                    {#if !is_refused}
                        <button
                            bind:this={button_first}
                            type="button"
                            class="btn-row w-14 bg-base-300"
                            aria-label="OK, move to {suggestion.list_name}"
                            onclick={accept}>OK</button
                        >
                    {/if}
                {:else}
                    <button bind:this={button_first} type="button" class="btn-row w-26" onclick={onpick}
                        >Choose list…</button
                    >
                {/if}
            {/if}
        </div>
    </div>
    {#if move}
        <!-- Lies over the row, so that the rows below keep their place. -->
        <div class="absolute inset-0 flex items-center gap-3 px-2">
            {#if move.error}
                <i class="fa-solid fa-circle-exclamation w-5 shrink-0 text-center text-error" aria-hidden="true"></i>
                <span class="min-w-0 grow text-sm" role="alert">{move.error}</span>
            {:else}
                <i class="fa-solid fa-check w-5 shrink-0 text-center text-base-content/70" aria-hidden="true"></i>
                <span class="flex min-w-0 grow flex-col text-base-content/70" role="status">
                    <span class="truncate">{name}</span>
                    <span class="truncate text-sm">moved to {move.list.name}</span>
                </span>
            {/if}
            <button bind:this={button_undo} type="button" class="btn-row w-24 gap-2" onclick={undo}>
                <i class="fa-solid fa-rotate-left" aria-hidden="true"></i> Undo
            </button>
        </div>
    {/if}
</li>
