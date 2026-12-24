<!--
    All lists, with a field that filters them or makes a new one: the ARIA pattern "combobox" with a list that is always
    open. Each row adds the link to its list. The row of the list with the link says so, in the same place.
-->
<script lang="ts">
    import { onMount, tick } from 'svelte';
    import type { ListTarget, Suggestion } from '$lib/api/openapi';
    import ButtonSpinner from '$lib/dialog/ButtonSpinner.svelte';
    import ErrorText from '$lib/dialog/ErrorText.svelte';
    import type { MoveTarget } from './inbox_api';
    import { lists_match, name_is_same } from './list_match';
    import type { ListTargets } from './list_targets.svelte';

    interface Props {
        lists: ListTargets;
        /** The request that runs. No other row reacts until it ends. */
        target_busy: MoveTarget | null;
        is_busy: boolean;
        onselect: (target: MoveTarget) => void;
        /** The list where the link is. */
        list_added?: ListTarget | null;
        /** LinkLink selected `list_added` by itself. The user can refuse this list or remove the page completely. */
        is_added_automatic?: boolean;
        onremove?: () => void;
        /** A list that LinkLink selected. It is the first row, because the user did not look for it. */
        list_id_first?: string | null;
        suggestion?: Suggestion | null;
        onrefuse?: () => void;
    }

    let {
        lists,
        target_busy,
        is_busy,
        onselect,
        list_added = null,
        is_added_automatic = false,
        onremove,
        list_id_first = null,
        suggestion = null,
        onrefuse
    }: Props = $props();

    interface Option {
        /** Null is a new list. */
        id: string | null;
        name: string;
        links_count: number | null;
    }

    const OPTIONS_MAX = 500;
    const option_key = ({ id }: Option) => id ?? 'new';
    const id = $props.id();

    let query = $state('');
    /** The row that the arrow keys selected. */
    let key_active = $state<string | null>(null);
    let input: HTMLInputElement;
    let suggestion_button = $state<HTMLButtonElement>();

    const name_new = $derived(query.trim());
    const suggestion_shown = $derived(name_new === '' ? suggestion : null);
    const automatic_shown = $derived(name_new === '' && is_added_automatic ? list_added : null);
    const matches = $derived.by(() => {
        const known: Option[] = (lists.all ?? []).map(({ id, name, n_links }) => ({ id, name, links_count: n_links }));
        // The link can be in a list before the lists are loaded.
        const is_added_missing = list_added !== null && !known.some(({ id }) => id === list_added.id);
        if (is_added_missing) known.unshift({ id: list_added!.id, name: list_added!.name, links_count: null });
        if (name_new !== '') return lists_match(known, query);
        const is_first = (option: Option) => option.id === list_id_first;
        const ordered = [...known.filter(is_first), ...known.filter((option) => !is_first(option))];
        const id_above = suggestion_shown?.lili_id ?? automatic_shown?.id;
        return ordered.filter(({ id }) => id !== id_above);
    });
    // Also with matches, because the user can want "Rust" next to "Rust tools".
    const can_make_new = $derived(
        lists.all !== null && name_new !== '' && !lists.all.some(({ name }) => name_is_same(name, name_new))
    );
    const options = $derived<Option[]>([
        ...(can_make_new ? [{ id: null, name: name_new, links_count: null }] : []),
        ...matches.slice(0, OPTIONS_MAX)
    ]);
    // Without a query, no row is active until the user presses an arrow key. A second Enter then adds nothing by mistake.
    const index_active = $derived.by(() => {
        const index = options.findIndex((option) => option_key(option) === key_active);
        if (index >= 0) return index;
        if (name_new === '') return -1;
        // The best match, so that a part of a name and Enter do not make a new list by mistake.
        return can_make_new && matches.length > 0 ? 1 : 0;
    });

    onMount(() => {
        lists.load();
    });

    /** Goes to the suggestion if there is one, so that Enter accepts it. */
    export function focus() {
        (suggestion_button ?? input).focus();
    }

    function select({ id, name }: Option) {
        if (is_busy) return;
        if (id !== null && id === list_added?.id) onremove?.();
        else onselect(id === null ? { list_name: name } : { lili_id: id });
    }

    async function active_move(change: 1 | -1) {
        const index = Math.max(0, Math.min(index_active + change, options.length - 1));
        const option = options.at(index);
        if (!option) return;
        key_active = option_key(option);
        await tick();
        document.getElementById(`${id}-${index}`)?.scrollIntoView({ block: 'nearest' });
    }

    function onkeydown(event: KeyboardEvent) {
        if (event.key === 'ArrowDown') active_move(1);
        else if (event.key === 'ArrowUp') active_move(-1);
        else if (event.key === 'Enter' && !event.repeat && index_active >= 0) select(options[index_active]);
        // Without `preventDefault`, Chrome closes the popup.
        else if (event.key === 'Escape' && query !== '') query = '';
        else return;
        event.preventDefault();
    }
</script>

{#snippet remove_icon()}
    <i class="fa-solid fa-circle-minus pr-2" aria-hidden="true"></i>
{/snippet}

<!-- Looks like a button, but the complete row is the option that the keyboard and screen readers use. -->
{#snippet row_button(text: string, has_spinner: boolean, class_extra: string)}
    <span class={['btn-row w-28', class_extra]}>
        {#if text === 'Remove'}{@render remove_icon()}{/if}
        {text}
        {#if has_spinner}<ButtonSpinner />{/if}
    </span>
{/snippet}

{#snippet row(option: Option, index: number)}
    {@const is_added = option.id !== null && option.id === list_added?.id}
    {@const is_active = index === index_active}
    {@const is_target =
        target_busy !== null && ('lili_id' in target_busy ? target_busy.lili_id === option.id : option.id === null)}
    <!-- `pointerdown` keeps the focus in the field. The keyboard works through the field. -->
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <li
        id="{id}-{index}"
        role="option"
        aria-selected={is_active}
        class={['group row-inset cursor-pointer', is_active ? 'bg-base-300' : 'hover:bg-base-200']}
        onpointerdown={(event) => event.preventDefault()}
        onmousedown={(event) => event.preventDefault()}
        onclick={(event) => {
            // The second click of a double click must not undo the first one, or add to the row that is there now.
            if (event.detail > 1) return;
            // Only the button takes the link out again. A click on the name can be a mistake.
            if (is_added && !(event.target as Element).closest('.btn-row')) return;
            select(option);
        }}
    >
        <i
            class={[
                'fa-solid w-5 shrink-0 text-center',
                is_added ? 'fa-circle-check text-success' : option.id === null ? 'fa-plus' : 'fa-list'
            ]}
            aria-hidden="true"
        ></i>
        <span class="mr-3 min-w-0 grow truncate" title={option.name}>{option.name}</span>
        <span class={['shrink-0 text-sm', !is_added && 'text-base-content/70']}>
            {#if is_added}
                Added
            {:else if option.id === null}
                New list
            {:else if option.links_count !== null}
                {option.links_count === 1 ? '1 link' : `${option.links_count} links`}
            {/if}
        </span>
        {@render row_button(
            is_added ? 'Remove' : list_added ? 'Move' : 'Add',
            is_target,
            is_active ? 'bg-neutral' : 'bg-base-200 group-hover:bg-base-300'
        )}
    </li>
{/snippet}

<div class="flex min-h-0 grow flex-col gap-2">
    <label class="flex flex-col gap-2 text-sm">
        <span class="flex justify-between gap-3">
            Add to a list
            <!-- Says that there are more lists than the rows that fit. -->
            {#if lists.all?.length}
                <span class="text-base-content/70">
                    {lists.all.length === 1 ? '1 list' : `${lists.all.length} lists`}
                </span>
            {/if}
        </span>
        <span class="relative">
            <i
                class="fa-solid fa-magnifying-glass pointer-events-none absolute top-1/2 left-3 z-1 w-5 -translate-y-1/2 text-center text-base-content/70"
                aria-hidden="true"
            ></i>
            <input
                bind:this={input}
                bind:value={query}
                oninput={() => (key_active = null)}
                {onkeydown}
                class="input pl-11"
                type="text"
                role="combobox"
                autocomplete="off"
                spellcheck="false"
                placeholder="Find a list, or type a new name"
                aria-label="Add to a list"
                aria-autocomplete="list"
                aria-expanded="true"
                aria-controls="{id}-list"
                aria-activedescendant={index_active >= 0 ? `${id}-${index_active}` : undefined}
            />
        </span>
    </label>
    <!-- Not a stop for the Tab key: the arrow keys in the field scroll it. -->
    <div class="relative -mx-2 min-h-0 grow overflow-y-scroll" tabindex="-1">
        {#if suggestion_shown}
            {@const { lili_id, list_name } = suggestion_shown}
            <div
                class={[
                    'row-inset',
                    lili_id === null ? 'outline-1 -outline-offset-1 outline-neutral outline-dashed' : 'bg-base-200'
                ]}
            >
                <i
                    class={['fa-solid w-5 shrink-0 text-center', lili_id === null ? 'fa-plus' : 'fa-list']}
                    aria-hidden="true"
                ></i>
                <span class="mr-3 flex min-w-0 grow flex-col">
                    <span class="truncate leading-5" title={list_name}>{list_name}</span>
                    <span class="text-xs leading-4 text-base-content/70">
                        {lili_id === null ? 'Suggested new list' : 'Suggested'}
                    </span>
                </span>
                <span class="flex shrink-0 gap-2">
                    <!-- "OK" breaks SV-5 of UISTYLE: the user chose the word. -->
                    <button
                        bind:this={suggestion_button}
                        type="button"
                        class="btn-row w-14 bg-neutral"
                        aria-label="OK, add to {list_name}"
                        onclick={() => !is_busy && onselect(lili_id === null ? { list_name } : { lili_id })}
                    >
                        OK
                        {#if target_busy && ('lili_id' in target_busy ? target_busy.lili_id === lili_id : lili_id === null)}
                            <ButtonSpinner />
                        {/if}
                    </button>
                    <button
                        type="button"
                        class="btn-row w-14 bg-base-300"
                        aria-label="No, not {list_name}"
                        onclick={() => !is_busy && onrefuse?.()}>No</button
                    >
                </span>
            </div>
        {/if}
        {#if automatic_shown}
            {@const { id, name } = automatic_shown}
            <div class="row-inset bg-base-200">
                <i class="fa-solid fa-circle-check w-5 shrink-0 text-center text-success" aria-hidden="true"></i>
                <span class="mr-3 flex min-w-0 grow flex-col">
                    <span class="truncate leading-5" title={name}>{name}</span>
                    <span class="text-xs leading-4 text-base-content/70">Added automatically</span>
                </span>
                <span class="flex shrink-0 gap-2">
                    <button
                        type="button"
                        class="btn-row w-14 bg-base-300"
                        aria-label="No, move to inbox"
                        title="Move to inbox"
                        onclick={() => !is_busy && onrefuse?.()}>No</button
                    >
                    <button
                        type="button"
                        class="btn-row w-28 bg-base-300"
                        aria-label="Remove from {name}"
                        onclick={({ detail }) => detail < 2 && !is_busy && onremove?.()}
                    >
                        {@render remove_icon()}
                        Remove
                        {#if target_busy && 'lili_id' in target_busy && target_busy.lili_id === id}<ButtonSpinner
                            />{/if}
                    </button>
                </span>
            </div>
        {/if}
        <ul id="{id}-list" role="listbox" aria-label="Lists" aria-busy={is_busy}>
            {#each options as option, index (option_key(option))}{@render row(option, index)}{/each}
        </ul>
        {#if lists.error}
            <div class="flex flex-col items-start gap-2 px-2 py-2">
                <ErrorText text={lists.error} />
                <button type="button" class="btn-row bg-base-200 px-4" onclick={() => lists.load()}
                    >Load lists again</button
                >
            </div>
        {:else if lists.all === null}
            <div class="appear-late flex justify-center py-3">
                <span class="loading loading-spinner" role="status" aria-label="Loading your lists"></span>
            </div>
        {:else if lists.all.length === 0 && options.length === 0 && !suggestion_shown}
            <p class="px-2 py-2 text-sm text-base-content/70">
                You have no lists yet. Type a name to make the first one.
            </p>
        {/if}
        {#if matches.length > OPTIONS_MAX}
            <p class="px-2 py-2 text-sm text-base-content/70">
                {OPTIONS_MAX} of {matches.length} lists. Type more of the name to find the others.
            </p>
        {/if}
    </div>
</div>
