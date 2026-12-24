<script lang="ts">
    import { goto } from '$app/navigation';
    import { onMount } from 'svelte';
    import { error_text } from '$lib/api_request';
    import { WEBSITE_URL } from '$lib/constants';
    import ButtonSpinner from '$lib/dialog/ButtonSpinner.svelte';
    import ErrorText from '$lib/dialog/ErrorText.svelte';
    import { list_make } from '$lib/lists/lists';
    import type { PageProps } from './$types';

    let { data }: PageProps = $props();

    let name = $state('');
    let has_all_tabs = $state(false);
    let is_busy = $state(false);
    let error = $state('');
    let input: HTMLInputElement;

    onMount(() => input.focus());

    async function make(event: SubmitEvent) {
        event.preventDefault();
        if (is_busy) return;
        if (name.trim() === '') {
            error = 'Enter a name for the list.';
            input.focus();
            return;
        }
        is_busy = true;
        error = '';
        try {
            const { id } = await list_make(name.trim(), has_all_tabs ? data.pages_of_window : []);
            await chrome.tabs.create({ url: `${WEBSITE_URL}/lili/${id}` });
            await goto('/lists');
        } catch (reason) {
            error = error_text(reason);
        } finally {
            is_busy = false;
        }
    }
</script>

<form class="flex h-full flex-col gap-6 p-6" novalidate onsubmit={make}>
    <h1 class="text-xl font-bold">New list</h1>
    <div class="flex flex-col gap-2">
        <label class="flex flex-col gap-2 text-sm">
            Name
            <input
                bind:this={input}
                bind:value={name}
                oninput={() => (error = '')}
                class="input"
                type="text"
                aria-invalid={error !== ''}
                aria-describedby="name-error"
            />
        </label>
        <ErrorText id="name-error" text={error} />
    </div>
    <label class="flex min-h-11 items-center gap-3">
        <input type="checkbox" class="checkbox" bind:checked={has_all_tabs} />
        Add the tabs of this window ({data.pages_of_window.length})
    </label>
    <div class="flex gap-2">
        <button type="submit" class="btn btn-main">
            Make list
            {#if is_busy}<ButtonSpinner />{/if}
        </button>
        <a class="btn btn-ghost" href="/lists">Cancel</a>
    </div>
</form>
