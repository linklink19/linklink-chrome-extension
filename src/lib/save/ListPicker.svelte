<!--
    All lists, with a field that filters them or makes a new one. Each row is a button that adds the link to its list. The
    row of the list with the link says so, in the same place. The arrow keys go from the field to the rows and back.
-->
<script lang="ts">
    import { onMount, type Snippet } from 'svelte';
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
        /** Lies over the end of the rows. They can scroll out from below it. */
        message?: Snippet;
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
        onrefuse,
        message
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
    /** The row that had the focus last. Only this one is a stop for the Tab key, because there can be many rows. */
    let key_tab = $state<string | null>(null);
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
    const index_tab = $derived(
        Math.max(
            0,
            options.findIndex((option) => option_key(option) === key_tab)
        )
    );
    /** The row that Enter in the field uses. Without a query it is none, so that a second Enter adds nothing by mistake. */
    const index_enter = $derived.by(() => {
        if (name_new === '' || options.length === 0) return -1;
        // The best match, so that a part of a name and Enter do not make a new list by mistake.
        return can_make_new && matches.length > 0 ? 1 : 0;
    });
    const enter_text = $derived.by(() => {
        if (index_enter < 0) return '';
        const { id, name } = options[index_enter];
        if (id === null) return `Enter makes the list ${name}`;
        return id === list_added?.id ? `Enter removes the link from ${name}` : `Enter adds the link to ${name}`;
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

    /** Above the first row is the field. */
    function focus_index(index: number) {
        if (index < 0) input.focus();
        else document.getElementById(`${id}-${Math.min(index, options.length - 1)}`)?.focus();
    }

    function onkeydown_field(event: KeyboardEvent) {
        if (event.key === 'ArrowDown') focus_index(index_enter + 1);
        else if (event.key === 'ArrowUp') focus_index(index_enter - 1);
        else if (event.key === 'Enter' && !event.repeat && index_enter >= 0) select(options[index_enter]);
        // Without `preventDefault`, Chrome closes the popup.
        else if (event.key === 'Escape' && query !== '') query = '';
        else return;
        event.preventDefault();
    }

    function onkeydown_row(event: KeyboardEvent, index: number) {
        const guard_text = event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey;
        if (guard_text) {
            // The field gets the character, because it has the focus before Chrome writes it.
            input.focus();
            return;
        }
        if (event.key === 'ArrowDown') focus_index(index + 1);
        else if (event.key === 'ArrowUp') focus_index(index - 1);
        else if (event.key === 'Escape' && query !== '') {
            query = '';
            input.focus();
        } else if (event.key !== 'Enter' || !event.repeat) return;
        event.preventDefault();
    }
</script>

{#snippet remove_icon()}
    <i class="fa-solid fa-circle-minus pr-2" aria-hidden="true"></i>
{/snippet}

{#snippet row(option: Option, index: number)}
    {@const is_added = option.id !== null && option.id === list_added?.id}
    {@const is_enter = index === index_enter}
    {@const is_target =
        target_busy !== null && ('lili_id' in target_busy ? target_busy.lili_id === option.id : option.id === null)}
    {@const is_pinned = option.id !== null && lists.pinned_ids.includes(option.id)}
    {@const count =
        option.links_count === null ? '' : option.links_count === 1 ? '1 link' : `${option.links_count} links`}
    {@const button = {
        id: `${id}-${index}`,
        type: 'button' as const,
        tabindex: index === index_tab ? 0 : -1,
        onfocus: () => (key_tab = option_key(option)),
        onkeydown: (event: KeyboardEvent) => onkeydown_row(event, index),
        // The second click of a double click must not undo the first one, or add to the row that is there now.
        onclick: ({ detail }: MouseEvent) => detail < 2 && select(option)
    }}
    {#snippet name(icon: string)}
        <i class={['fa-solid w-5 shrink-0 text-center', icon]} aria-hidden="true"></i>
        <span class="mr-3 min-w-0 grow truncate" title={option.name}>{option.name}</span>
    {/snippet}
    <li>
        {#if is_added}
            <!-- Only the button takes the link out again. A click on the name can be a mistake. -->
            <div class={['row-inset', is_enter && 'bg-base-300']}>
                {@render name('fa-circle-check text-success')}
                <span class="shrink-0 text-sm">Added</span>
                <button
                    {...button}
                    class={['btn-row w-28', is_enter ? 'bg-neutral' : 'bg-base-200']}
                    aria-label="Remove from {option.name}"
                >
                    {@render remove_icon()}
                    Remove
                    {#if is_target}<ButtonSpinner />{/if}
                </button>
            </div>
        {:else}
            <button
                {...button}
                class={[
                    'group row-inset w-full text-left',
                    is_enter ? 'bg-base-300' : 'hover:bg-base-200 focus-visible:bg-base-200'
                ]}
                aria-label={option.id === null
                    ? `Add to the new list ${option.name}`
                    : `${list_added ? 'Move' : 'Add'} to ${option.name}${is_pinned ? ', pinned' : ''}${count && `, ${count}`}`}
            >
                {@render name(option.id === null ? 'fa-plus' : is_pinned ? 'fa-thumbtack' : 'fa-list')}
                {#if option.id === null}
                    <span class="shrink-0 text-sm text-base-content/70">New list</span>
                {/if}
                <!-- Keeps its space, so that nothing moves. Always visible on a screen without hover. -->
                <span
                    class={[
                        'flex shrink-0 items-center gap-3 text-sm group-hover:visible group-focus-visible:visible [@media(hover:none)]:visible',
                        !is_enter && !is_target && 'invisible'
                    ]}
                >
                    <span class="text-base-content/70">{count}</span>
                    <span class="relative flex h-8 w-28 items-center justify-center">
                        {list_added ? 'Move' : 'Add'}
                        {#if is_target}<ButtonSpinner />{/if}
                    </span>
                </span>
            </button>
        {/if}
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
                oninput={() => (key_tab = null)}
                onkeydown={onkeydown_field}
                class="input pl-11"
                type="text"
                autocomplete="off"
                spellcheck="false"
                placeholder="Find a list, or type a new name"
                aria-label="Add to a list"
            />
        </span>
    </label>
    <p class="sr-only" role="status">{enter_text}</p>
    <div class="relative -mx-2 flex min-h-0 grow flex-col">
        <!-- Not a stop for the Tab key: the arrow keys scroll it. -->
        <div class={['min-h-0 grow overflow-y-scroll', message && 'scroll-pb-16 pb-16']} tabindex="-1">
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
            <ul aria-label="Lists" aria-busy={is_busy}>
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
        {@render message?.()}
    </div>
</div>
