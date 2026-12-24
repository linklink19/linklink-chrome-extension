<!-- Finds a list by a part of its name, or makes a new one: the ARIA pattern "combobox" with a list that is always open. -->
<script lang="ts">
    import { onMount } from 'svelte';
    import type { InboxTarget } from '$lib/api/openapi';
    import { error_text } from '$lib/api_request';
    import ErrorText from '$lib/dialog/ErrorText.svelte';
    import { inbox_targets_get, type MoveTarget } from './inbox_api';
    import { lists_match, name_is_same } from './list_match';

    interface Props {
        /** Leaves out the list where the link is already. */
        list_id_current?: string;
        is_busy: boolean;
        /** Why the last selection failed. */
        error: string;
        onselect: (target: MoveTarget) => void;
        oncancel: () => void;
    }

    let { list_id_current, is_busy, error, onselect, oncancel }: Props = $props();

    const OPTIONS_MAX = 50;
    const id = $props.id();

    let targets = $state.raw<InboxTarget[] | null>(null);
    let load_error = $state('');
    let query = $state('');
    let index_active = $state(0);
    let input: HTMLInputElement;

    const name_new = $derived(query.trim());
    const matches = $derived(
        lists_match(
            (targets ?? []).filter((target) => target.id !== list_id_current),
            query
        )
    );
    const matches_shown = $derived(matches.slice(0, OPTIONS_MAX));
    // Also with matches, because the user can want "Rust" next to "Rust tools".
    const can_make_new = $derived(
        targets !== null && name_new !== '' && !targets.some(({ name }) => name_is_same(name, name_new))
    );
    const options_count = $derived(matches_shown.length + (can_make_new ? 1 : 0));

    async function load() {
        load_error = '';
        targets = await inbox_targets_get().catch((reason) => {
            load_error = error_text(reason);
            return null;
        });
        input.focus();
    }

    onMount(load);

    function select(index: number) {
        if (is_busy || index >= options_count) return;
        const match = matches_shown.at(index);
        onselect(match ? { lili_id: match.id } : { list_name: name_new });
    }

    function onkeydown(event: KeyboardEvent) {
        if (event.key === 'ArrowDown') index_active = Math.min(index_active + 1, options_count - 1);
        else if (event.key === 'ArrowUp') index_active = Math.max(index_active - 1, 0);
        else if (event.key === 'Enter' && !event.repeat) select(index_active);
        else return;
        event.preventDefault();
        document.getElementById(`${id}-${index_active}`)?.scrollIntoView({ block: 'nearest' });
    }

    // Without `preventDefault`, Chrome closes the popup.
    function on_escape(event: KeyboardEvent) {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        oncancel();
    }
</script>

<svelte:window onkeydown={on_escape} />

{#snippet option(index: number, text: string, count: number | null)}
    <!-- `pointerdown` keeps the focus in the field. The keyboard works through the field. -->
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <li
        id="{id}-{index}"
        role="option"
        aria-selected={index === index_active}
        class={[
            'flex min-h-11 cursor-pointer items-center gap-3 rounded-field px-3',
            index === index_active ? 'bg-base-300' : 'hover:bg-base-200'
        ]}
        onpointerdown={(event) => event.preventDefault()}
        onmousedown={(event) => event.preventDefault()}
        onclick={() => select(index)}
    >
        <i class={['fa-solid w-5 text-center', count === null ? 'fa-plus' : 'fa-list']} aria-hidden="true"></i>
        <span class="min-w-0 grow truncate" title={text}>{text}</span>
        <span class="shrink-0 text-sm text-base-content/70">
            {count === null ? 'New list' : count === 1 ? '1 link' : `${count} links`}
        </span>
    </li>
{/snippet}

<div class="flex min-h-0 grow flex-col gap-3">
    <label class="flex flex-col gap-2 text-sm">
        List name
        <input
            bind:this={input}
            bind:value={query}
            oninput={() => (index_active = 0)}
            {onkeydown}
            class="input"
            type="text"
            role="combobox"
            autocomplete="off"
            spellcheck="false"
            placeholder="Type a part of the name"
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls="{id}-list"
            aria-activedescendant={options_count > 0 ? `${id}-${index_active}` : undefined}
            aria-describedby="{id}-error"
        />
    </label>
    <div class="min-h-0 grow overflow-y-auto">
        {#if load_error}
            <div class="flex flex-col items-start gap-3 py-2">
                <ErrorText text={load_error} />
                <button type="button" class="btn" onclick={load}>Try again</button>
            </div>
        {:else if targets === null}
            <div class="appear-late flex h-full items-center justify-center">
                <span class="loading loading-spinner" role="status" aria-label="Loading your lists"></span>
            </div>
        {:else if options_count === 0}
            <p class="px-3 py-2 text-sm text-base-content/70">
                {targets.length === 0
                    ? 'You have no lists yet. Type a name to make the first one.'
                    : 'You have no other list. Type a name to make a new one.'}
            </p>
        {/if}
        <ul id="{id}-list" role="listbox" aria-label="Lists" aria-busy={is_busy} class={[is_busy && 'opacity-50']}>
            {#each matches_shown as { id: list_id, name, n_links }, index (list_id)}
                {@render option(index, name, n_links)}
            {/each}
            {#if can_make_new}{@render option(matches_shown.length, name_new, null)}{/if}
        </ul>
        {#if matches.length > OPTIONS_MAX}
            <p class="px-3 py-2 text-sm text-base-content/70">
                {OPTIONS_MAX} of {matches.length} lists. Type more of the name to find the others.
            </p>
        {/if}
    </div>
    <div class="flex items-center justify-between gap-3">
        <div class="min-w-0 grow" id="{id}-error"><ErrorText text={error} /></div>
        <button type="button" class="btn btn-ghost" onclick={oncancel}>Cancel</button>
    </div>
</div>
