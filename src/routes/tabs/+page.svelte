<!-- Saves all tabs of the window in one list. -->
<script lang="ts">
    import { goto } from '$app/navigation';
    import { tick } from 'svelte';
    import { error_text } from '$lib/api_request';
    import { WEBSITE_URL } from '$lib/constants';
    import { list_make, pages_add } from '$lib/lists/lists';
    import type { MoveTarget } from '$lib/save/inbox_api';
    import ListPicker from '$lib/save/ListPicker.svelte';
    import type { PageProps } from './$types';

    let { data }: PageProps = $props();

    let list_id_saved = $state<string | null>(null);
    let is_busy = $state(false);
    let error = $state('');
    let link_open = $state<HTMLAnchorElement>();

    async function save(target: MoveTarget) {
        is_busy = true;
        error = '';
        try {
            if ('lili_id' in target) {
                await pages_add(target.lili_id, data.pages_of_window);
                list_id_saved = target.lili_id;
            } else {
                list_id_saved = (await list_make(target.list_name, data.pages_of_window)).id;
            }
        } catch (reason) {
            error = error_text(reason);
        } finally {
            is_busy = false;
        }
        await tick();
        link_open?.focus();
    }
</script>

<div class="flex h-full flex-col gap-6 p-6">
    <h1 class="text-xl font-bold">Save all {data.pages_of_window.length} tabs</h1>
    {#if list_id_saved}
        <p role="status">
            <i class="fa-solid fa-circle-check pr-1 text-success" aria-hidden="true"></i>
            {data.pages_of_window.length} tabs saved
        </p>
        <div class="flex gap-2">
            <a bind:this={link_open} class="btn" href="{WEBSITE_URL}/lili/{list_id_saved}" target="_blank"
                >Open the list</a
            >
            <a class="btn btn-ghost" href="/">Back to this page</a>
        </div>
    {:else}
        <ListPicker {is_busy} {error} onselect={save} oncancel={() => goto('/')} />
    {/if}
</div>
