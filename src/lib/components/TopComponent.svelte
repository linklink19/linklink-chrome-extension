<script lang="ts">
    import { get_current_tab } from '$lib/chrome_utils';
    import { onMount } from 'svelte';
    import { current_lili } from '$lib/stores.svelte';
    import { LinkService } from '$lib/api/openapi';
    import { zero_uuid } from '$lib/uuid';

    let tab = $state.raw<chrome.tabs.Tab | null>(null);

    onMount(async () => {
        tab = await get_current_tab();
    });
    const favicon_url = $derived(tab?.favIconUrl ?? 'https://blank.page/');

    // Check that the tab's url is not contained in the current lili
    const tab_already_in_lili = $derived(current_lili.value?.links.some((link) => link.url === tab?.url) === true);
    const save_current_link = async () => {
        if (!tab || !current_lili.value) {
            return;
        }
        try {
            await LinkService.linkPost({
                liliId: current_lili.value.id,
                requestBody: [
                    {
                        id: zero_uuid,
                        lili_id: current_lili.value.id,
                        order_in_list: 0,
                        url: tab.url ?? '',
                        name: tab.title ?? '',
                        description: ''
                    }
                ]
            });
        } catch {
            alert('Error saving link');
        }
    };
</script>

<div class="flex flex-col">
    <div class="flex h-12 w-full grow items-center justify-between rounded ghost">
        <button class="btn h-full border-r border-gray-500 p-2 hover:bg-white/5" aria-label="Show">
            <i class="fas fa-eye w-8"></i>
        </button>
        <span class="flex items-center justify-center gap-2">
            <img class="h-5 w-5 justify-self-start select-none" src={favicon_url} alt="" />
            <span>{tab?.title}</span>
        </span>
        <button
            class="btn h-full min-w-24 border-x border-gray-500 p-2 hover:bg-white/5"
            onclick={save_current_link}
            disabled={tab_already_in_lili}
        >
            {tab_already_in_lili ? `Saved` : `Save`}
        </button>
    </div>
</div>
