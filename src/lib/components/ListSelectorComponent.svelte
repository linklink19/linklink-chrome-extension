<script lang="ts">
    import { WEBSITE_URL } from '$lib/constants';
    import { client_settings, client_status, current_lili } from '$lib/stores.svelte';
    import { slide } from 'svelte/transition';
    import { quintOut } from 'svelte/easing';
    import { SearchService, type NameRecord, LiliService } from '$lib/api/openapi';
    import { onMount, tick } from 'svelte';
    import LinkComponent from '$lib/components/LinkComponent.svelte';

    const SEARCH_DELAY_MS = 120;

    let search_field = $state<HTMLInputElement>();
    let search_string = $state('');
    let search_results = $state.raw<NameRecord[]>([]);
    let search_timer: ReturnType<typeof setTimeout>;

    const target_lili = $derived(client_settings.value.target_lili);
    const target_url = $derived(target_lili ? `${WEBSITE_URL}/lili/${target_lili.id}` : WEBSITE_URL);
    // A deep state, because `LinkComponent` edits the fields of a link.
    const links = $derived.by(() => {
        const links_editable = $state(current_lili.value?.links ?? []);
        return links_editable;
    });

    const can_edit = $derived(current_lili.value?.permissions?.includes('edit') === true);

    const toggle_list_selection = async () => {
        const show_list_selection = !client_status.value.show_list_selection;
        client_status.value = { ...client_status.value, show_list_selection };
        if (show_list_selection) {
            await update_search_results();
            await tick();
            search_field?.focus();
        }
    };

    const toggle_current_list = () => {
        const show_current_list = !client_settings.value.show_current_list;
        client_settings.value = { ...client_settings.value, show_current_list };
    };

    const update_search_results = async () => {
        search_results = await SearchService.searchOwnLiliNamesGet({ searchTerm: search_string });
    };
    const process_change = () => {
        clearTimeout(search_timer);
        search_timer = setTimeout(update_search_results, SEARCH_DELAY_MS);
    };
    const select_list = (name_record: NameRecord) => {
        client_settings.value = { ...client_settings.value, target_lili: name_record };
    };
    const update_current_lili = async (id: string) => {
        current_lili.value = await LiliService.liliIdGet({ id });
    };

    const remove_link = (link_id: string) => {
        if (!current_lili.value) return;
        const links = current_lili.value.links.filter((link) => link.id !== link_id);
        current_lili.value = { ...current_lili.value, links };
    };

    // Runs on each change of the settings, also when the selected list stays the same.
    $effect(() => {
        const settings = client_settings.value;
        if (settings.target_lili) update_current_lili(settings.target_lili.id);
    });

    onMount(async () => {
        if (client_settings.value.target_lili) return;

        const new_lili = await LiliService.liliGet({
            includePrivate: true,
            includeNonUserPublic: false,
            limit: 1
        });
        // Empty if the user has not created any LinkLinks
        if (new_lili.length > 0) select_list({ id: new_lili[0].id, name: new_lili[0].name });
    });
</script>

<div class="flex flex-col">
    <div class="flex h-12 w-full grow items-center justify-between rounded ghost">
        <button
            class="btn h-full border-r border-gray-500 p-2 hover:bg-white/5"
            onclick={toggle_current_list}
            title="Show the links"
        >
            <i class={['fas w-8', client_settings.value.show_current_list ? 'fa-eye' : 'fa-eye-slash']}></i>
        </button>
        <a
            class="flex h-full w-full grow items-center justify-center border-r border-gray-500 align-middle hover:bg-white/5"
            href={target_url}
            target="_blank"
        >
            <span class="pl-2">
                {target_lili?.name ?? 'Workspace'}
            </span>
            <i class="fas fa-up-right-from-square w-8 p-1 px-4"></i>
        </a>
        <button class="btn h-full p-2 hover:bg-white/5" onclick={toggle_list_selection} title="Select a list">
            <i class={['fas w-8', client_status.value.show_list_selection ? 'fa-caret-up' : 'fa-caret-down']}></i>
        </button>
    </div>
    <!-- List Selection Selection -->
    {#if client_status.value.show_list_selection && search_results.length > 0}
        <div class="flex flex-col gap-2 py-2" transition:slide={{ duration: 100, easing: quintOut, axis: 'y' }}>
            <input
                type="text"
                class="input h-12"
                placeholder="Search"
                bind:value={search_string}
                bind:this={search_field}
                onkeydown={process_change}
            />
            <div class="flex flex-col gap-2">
                {#each search_results as name_record (name_record.id)}
                    <button
                        class={[
                            'btn h-12 p-2 text-wrap',
                            name_record.id === target_lili?.id ? 'inset-ring inset-ring-success' : 'bg-neutral/20'
                        ]}
                        onclick={() => select_list(name_record)}
                    >
                        {name_record.name}
                    </button>
                {/each}
            </div>
        </div>
    {/if}
    {#if client_settings.value.show_current_list && !client_status.value.show_list_selection}
        <div class="flex flex-col gap-2" transition:slide={{ duration: 100, easing: quintOut, axis: 'y' }}>
            {#each links as link, index (link.id)}
                <LinkComponent bind:link={links[index]} {can_edit} ondelete={() => remove_link(link.id)} />
            {/each}
        </div>
    {/if}
</div>
