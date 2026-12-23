<script lang="ts">
    // get from query param
    import LinkComponent from '$lib/components/LinkComponent.svelte';
    import { current_tab, pinned_extension_page } from '$lib/stores.svelte';
    import { BookmarkService, type LiliOutput, LiliService, LinkService } from '$lib/api/openapi';
    import { onMount, untrack } from 'svelte';
    import { WEBSITE_URL } from '$lib/constants';
    import DeleteLiliModal from '$lib/components/modals/DeleteLiliModal.svelte';
    import { zero_uuid } from '$lib/uuid';
    import { add_all_tabs, has_all_tabs } from '$lib/api_helpers';
    import { reset_to_home } from '$lib/api/navigation';
    import type { PageProps } from './$types';

    let { data }: PageProps = $props();

    // Starts with the stored list. `onMount` gets the current one.
    let lili = $state<LiliOutput | undefined>(untrack(() => data.lili));
    let show_delete_modal = $state(false);
    const is_already_added = $derived(lili?.links.some((link) => link.url === current_tab.value?.url) === true);

    const can_edit = $derived(lili?.permissions?.includes('edit') === true);

    onMount(async () => {
        if (lili === undefined) {
            // The pinned list does not exist any more. Without the reset, the home page leads back here.
            reset_to_home();
            return;
        }
        pinned_extension_page.value = `lili/?id=${lili.id}`;
        lili = await LiliService.liliIdGet({ id: lili.id }); // refresh
    });

    const toggle_bookmark = async (lili: LiliOutput) => {
        try {
            const n_bookmarks = await BookmarkService.bookmarkPost({ liliId: lili.id, bookmark: !lili.bookmarked });
            lili.bookmarked = !lili.bookmarked;
            lili.n_bookmarks = n_bookmarks;
        } catch (error) {
            console.error(error);
        }
    };

    const open_links_as_tabs = async (lili: LiliOutput) => {
        const urls = lili.links.filter((link) => !link.is_section).map((link) => link.url ?? '');
        await chrome.windows.create({ url: urls });
    };

    const remove_link = (link_id: string) => {
        if (lili) lili.links = lili.links.filter((link) => link.id !== link_id);
    };

    async function add_link_to_lili(lili: LiliOutput) {
        try {
            const new_links = await LinkService.linkPost({
                liliId: lili.id,
                requestBody: [
                    {
                        id: zero_uuid,
                        lili_id: lili.id,
                        order_in_list: 0,
                        url: current_tab.value?.url ?? '',
                        name: current_tab.value?.title ?? '',
                        description: ''
                    }
                ]
            });
            lili.links = [...new_links, ...lili.links]; // technically order is broken here.
        } catch {
            alert('Error saving link');
        }
    }
</script>

{#if lili !== undefined}
    <DeleteLiliModal bind:show={show_delete_modal} {lili} />
    <div class="flex max-h-[555px] flex-col gap-2 overflow-x-hidden overflow-y-auto pr-2 pl-4">
        <div class="grid grid-cols-6 gap-4 py-2.5">
            <div class="tooltip tooltip-bottom size-14" data-tip="Back">
                <a
                    class="btn-title text-3xl hover:text-4xl hover:text-[#08FAF5]"
                    href="/"
                    onclick={() => (pinned_extension_page.value = null)}
                    aria-label="Back"
                >
                    <i class="fas fa-caret-left"></i>
                </a>
            </div>
            <div class="tooltip tooltip-bottom size-14" data-tip="Delete LinkLink">
                <button
                    onclick={() => (show_delete_modal = true)}
                    class="btn-title hover:text-2xl hover:text-red-500"
                    aria-label="Delete LinkLink"
                >
                    <i class="fas fa-trash"></i>
                </button>
            </div>
            <div class="tooltip tooltip-bottom size-14" data-tip="Open LinkLink As Tabs">
                <button
                    onclick={() => open_links_as_tabs(lili!)}
                    class="btn-title hover:text-2xl hover:text-[#08FAF5]"
                    aria-label="Open LinkLink As Tabs"
                >
                    <i class="fa-regular fa-share-from-square"></i>
                </button>
            </div>
            <div class="tooltip tooltip-bottom size-14" data-tip="Toggle Bookmark">
                <button
                    onclick={() => toggle_bookmark(lili!)}
                    class={['btn-title hover:text-2xl hover:text-[#08FAF5]', lili.bookmarked && 'text-[#08FAF5]']}
                    aria-label="Toggle Bookmark"
                >
                    <i class={[lili.bookmarked ? 'fas' : 'far', 'fa-bookmark']}></i>
                </button>
            </div>
            {#if has_all_tabs(lili)}
                <div class="tooltip tooltip-bottom size-14" data-tip="Already Added Tabs">
                    <button class="btn-title text-[#7DE95E]" disabled aria-label="Already Added Tabs">
                        <i class="fas fa-check-double"></i>
                    </button>
                </div>
            {:else}
                <div class="tooltip tooltip-bottom size-14" data-tip="Add All Tabs">
                    <button
                        class="btn-title hover:text-[#08FAF5]"
                        onclick={() => add_all_tabs(lili!)}
                        aria-label="Add All Tabs"
                    >
                        <i class="fas fa-list-check"></i>
                    </button>
                </div>
            {/if}

            {#if !is_already_added}
                <div class="tooltip tooltip-bottom size-14" data-tip="Add Current Tab">
                    <button
                        onclick={() => add_link_to_lili(lili!)}
                        class="btn-title hover:text-2xl hover:text-[#08FAF5]"
                        aria-label="Add Current Tab"
                    >
                        <i class="fas fa-square-plus"></i>
                    </button>
                </div>
            {:else}
                <div class="tooltip tooltip-bottom size-14" data-tip="Already Added">
                    <button class="btn-title text-[#7DE95E]" disabled aria-label="Already Added">
                        <i class="fas fa-check"></i>
                    </button>
                </div>
            {/if}
        </div>
        <div class="group relative flex justify-center gap-4 rounded px-2 align-middle">
            <button
                onclick={() => chrome.tabs.create({ url: `${WEBSITE_URL}/lili/${lili!.id}` })}
                class="relative flex-1 overflow-hidden rounded-lg border border-transparent p-2.5 text-center hover:border-white"
            >
                <div
                    class="block content-center justify-items-center overflow-hidden text-3xl text-ellipsis whitespace-nowrap group-hover:underline"
                    title={lili.name}
                >
                    <span>{lili.name}</span>
                    <i class="fas fa-up-right-from-square -translate-y-1 pr-3 text-xl group-hover:scale-110"></i>
                </div>
            </button>
            <span class="absolute -bottom-6 hidden rounded bg-base-200 p-1 text-xs group-hover:block">
                linklink.ink/lili/{lili.id}
            </span>
        </div>
        {#if lili.description !== ''}
            <div class="px-2 py-2 text-center text-sm font-light">
                <span>{lili.description}</span>
            </div>
        {/if}
        <div class="flex flex-col gap-2 overflow-x-clip py-2.5">
            {#each lili.links as link, index (link.id)}
                {#if link.is_section}
                    <h1 class="pt-4 pb-2">{link.name}</h1>
                {:else}
                    <LinkComponent bind:link={lili.links[index]} {can_edit} ondelete={() => remove_link(link.id)} />
                {/if}
            {/each}
        </div>
    </div>
{/if}
