<!-- The inbox and all lists of the user. The pinned ones are first, in the sequence of the account. -->
<script lang="ts">
    import { onMount } from 'svelte';
    import { error_text } from '$lib/api_request';
    import ErrorText from '$lib/dialog/ErrorText.svelte';
    import ListRow from '$lib/lists/ListRow.svelte';
    import { LISTS_MAX, lists_refresh } from '$lib/lists/lists';
    import { pinned_ids } from '$lib/lists/pins.svelte';
    import { lists_match } from '$lib/save/list_match';
    import { inbox_store, user_lilis } from '$lib/stores.svelte';
    import type { PageProps } from './$types';

    let { data }: PageProps = $props();

    let query = $state('');
    let error = $state('');
    let is_loaded = $state(false);
    let has_more = $state(false);
    let input: HTMLInputElement;

    const lists = $derived.by(() => {
        const ids = pinned_ids();
        const matches = lists_match(user_lilis.value, query);
        const inbox = inbox_store.value ? lists_match([inbox_store.value], query) : [];
        const pinned = ids.flatMap((id) => matches.find((list) => list.id === id) ?? []);
        return [...inbox, ...pinned, ...matches.filter(({ id }) => !ids.includes(id))];
    });
    /** Keeps the place of the inbox until the API answers for the first time. */
    const has_inbox_space = $derived(inbox_store.value === null && !is_loaded && query.trim() === '');

    onMount(async () => {
        input.focus();
        try {
            has_more = await lists_refresh();
        } catch (reason) {
            error = error_text(reason);
        }
        is_loaded = true;
    });
</script>

<div class="flex h-full flex-col gap-2 p-6 pb-0">
    <div class="flex h-7 items-center justify-between">
        <h1 class="text-xl font-bold">Your lists</h1>
        <a class="btn" href="/lists/new">
            <i class="fa-solid fa-plus" aria-hidden="true"></i>
            New list
        </a>
    </div>
    <label class="flex flex-col gap-2 pt-4 text-sm">
        List name
        <input
            bind:this={input}
            bind:value={query}
            class="input"
            type="search"
            autocomplete="off"
            spellcheck="false"
            placeholder="Type a part of the name"
        />
    </label>
    <ErrorText text={error} />
    <div class="relative -mx-2 min-h-0 grow overflow-y-scroll pb-4">
        {#if lists.length > 0}
            <ul class={[has_inbox_space && 'pt-14']}>
                {#each lists as list (list.id)}
                    <ListRow {list} page={data.page_current} onerror={(text) => (error = text)} />
                {/each}
            </ul>
            {#if has_more}
                <p class="px-2 py-2 text-sm text-base-content/70">
                    These are {LISTS_MAX} of your lists. See all of them on linklink.ink.
                </p>
            {/if}
        {:else if query.trim() !== ''}
            <div class="flex flex-col items-start gap-3 px-2">
                <p class="text-sm text-base-content/70">No list has this name.</p>
                <button type="button" class="btn" onclick={() => (query = '')}>Show all lists</button>
            </div>
        {/if}
        {#if user_lilis.value.length === 0 && query.trim() === '' && is_loaded && !error}
            <p class="p-2 text-sm text-base-content/70">
                You have no lists yet. Make one to sort the links of your inbox.
            </p>
        {/if}
    </div>
</div>
