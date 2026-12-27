<!-- Saves all tabs of the window in one list. -->
<script lang="ts">
    import { onMount, tick } from 'svelte';
    import { error_text } from '$lib/api_request';
    import { id_new, type Task } from '$lib/background/task';
    import { id_real, tasks_send, tasks_settled } from '$lib/background/task_send.svelte';
    import WebsiteIcon from '$lib/components/WebsiteIcon.svelte';
    import { WEBSITE_URL } from '$lib/constants';
    import ErrorText from '$lib/dialog/ErrorText.svelte';
    import { link_of_page } from '$lib/lists/lists';
    import type { MoveTarget } from '$lib/save/inbox_api';
    import { links_shift } from '$lib/save/links_shift';
    import { lists } from '$lib/save/list_targets.svelte';
    import ListPicker from '$lib/save/ListPicker.svelte';
    import type { PageProps } from './$types';

    let { data }: PageProps = $props();

    let picker = $state<ListPicker>();
    let list_saved = $state.raw<{ id: string; name: string } | null>(null);
    let error = $state('');
    let button_open = $state<HTMLButtonElement>();

    const tabs_count = $derived(data.pages_of_window.length);

    onMount(() => picker?.focus());

    /** Shows the result at once. If the API refuses it, the lists come back with the reason. */
    async function save(target: MoveTarget) {
        const links = data.pages_of_window.map((page) => ({ ...link_of_page(page), id: id_new() }));
        const list_is_new = 'list_name' in target;
        const id = list_is_new ? id_new() : target.lili_id;
        const name = list_is_new ? target.list_name : (lists.all?.find((list) => list.id === id)?.name ?? '');
        const list = { id, name, is_inbox: false };
        const task: Task = list_is_new
            ? { kind: 'list_make', list_id: id, name, links }
            : { kind: 'links_add', list_id: id, links };
        error = '';
        list_saved = list;
        links_shift(links, { from: null, to: list });
        const request = tasks_send([task]);
        await tick();
        button_open?.focus();
        try {
            await request;
        } catch (reason) {
            links_shift(links, { from: list, to: null });
            if (list_is_new) lists.remove(id);
            list_saved = null;
            error = `The tabs are not saved. ${error_text(reason)}`;
        }
    }

    async function list_open(id: string) {
        await tasks_settled();
        await chrome.tabs.create({ url: `${WEBSITE_URL}/lili/${id_real(id)}` });
    }
</script>

<div class="flex h-full flex-col gap-3 px-6 pt-4 pb-4">
    <h1 class="flex h-10 shrink-0 items-center text-xl font-bold">Save all {tabs_count} tabs</h1>
    {#if list_saved}
        {@const { id, name } = list_saved}
        <p class="flex items-center gap-2" role="status">
            <i class="fa-solid fa-circle-check text-success" aria-hidden="true"></i>
            <span class="min-w-0 truncate" title={name}>{tabs_count} tabs saved in {name}</span>
        </p>
        <div class="flex gap-2 pt-3">
            <button bind:this={button_open} type="button" class="btn" onclick={() => list_open(id)}>
                Open the list <WebsiteIcon />
            </button>
            <a class="btn btn-ghost" href="/">Back to this website</a>
        </div>
    {:else}
        {#if error}<ErrorText text={error} />{/if}
        <ListPicker
            bind:this={picker}
            has_buttons
            onload={() => lists.load()}
            onselect={save}
            onpinerror={(text) => (error = text)}
        />
    {/if}
</div>
