<!-- Saves all tabs of the window in one list. -->
<script lang="ts">
    import { onMount, tick } from 'svelte';
    import { error_text } from '$lib/api_request';
    import { WEBSITE_URL } from '$lib/constants';
    import ErrorText from '$lib/dialog/ErrorText.svelte';
    import { list_make, pages_add } from '$lib/lists/lists';
    import type { MoveTarget } from '$lib/save/inbox_api';
    import { ListTargets } from '$lib/save/list_targets.svelte';
    import ListPicker from '$lib/save/ListPicker.svelte';
    import type { PageProps } from './$types';

    let { data }: PageProps = $props();

    const lists = new ListTargets();
    let picker = $state<ListPicker>();
    let target_busy = $state.raw<MoveTarget | null>(null);
    let list_id_saved = $state<string | null>(null);
    let error = $state('');
    let link_open = $state<HTMLAnchorElement>();

    onMount(() => picker?.focus());

    async function save(target: MoveTarget) {
        target_busy = target;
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
            target_busy = null;
        }
        await tick();
        link_open?.focus();
    }
</script>

<div class="flex h-full flex-col gap-6 p-6 pb-3">
    <h1 class="text-xl font-bold">Save all {data.pages_of_window.length} tabs</h1>
    {#if list_id_saved}
        <p class="flex items-center gap-2" role="status">
            <i class="fa-solid fa-circle-check text-success" aria-hidden="true"></i>
            {data.pages_of_window.length} tabs saved
        </p>
        <div class="flex gap-2">
            <a bind:this={link_open} class="btn" href="{WEBSITE_URL}/lili/{list_id_saved}" target="_blank"
                >Open the list</a
            >
            <a class="btn btn-ghost" href="/">Back to this website</a>
        </div>
    {:else}
        <div class="flex min-h-0 grow flex-col gap-2">
            <ListPicker
                bind:this={picker}
                {lists}
                {target_busy}
                is_busy={target_busy !== null}
                onselect={save}
                onpinerror={(text) => (error = text)}
            />
            <ErrorText text={error} />
        </div>
    {/if}
</div>
