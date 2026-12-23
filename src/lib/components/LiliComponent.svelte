<script lang="ts">
    import { current_tab, pinned_lili_ids } from '$lib/stores.svelte';
    import type { LiliOutput } from '$lib/api/openapi';
    import { WEBSITE_URL } from '$lib/constants';
    import { zero_uuid } from '$lib/uuid';
    import { add_link_to_lili } from '$lib/api_helpers';

    interface Props {
        lili: LiliOutput;
    }

    let { lili }: Props = $props();

    const is_already_added = $derived(lili.links.some((link) => link.url === current_tab.value?.url));
    const is_pinned = $derived(pinned_lili_ids.value.includes(lili.id));

    async function add_single_tab_to_lili() {
        await add_link_to_lili(
            [
                {
                    id: zero_uuid,
                    lili_id: lili.id,
                    order_in_list: 0,
                    url: current_tab.value?.url ?? '',
                    name: current_tab.value?.title ?? '',
                    description: ''
                }
            ],
            lili
        );
    }

    const toggle_pin = () => {
        if (is_pinned) {
            pinned_lili_ids.value = pinned_lili_ids.value.filter((id) => id !== lili.id);
        } else {
            pinned_lili_ids.value = [...pinned_lili_ids.value, lili.id];
        }
    };
</script>

<div class="group flex h-full max-h-14 min-h-14 w-full justify-between rounded border border-gray-500">
    <button
        class="group/nested btn-row rounded-l border-r px-2 hover:text-lg"
        onclick={toggle_pin}
        title={is_pinned ? 'Unpin' : 'Pin'}
    >
        <i
            class={[
                'fas fa-thumbtack',
                is_pinned ? 'text-[#08FAF5]' : '-rotate-45 text-gray-400 group-hover/nested:text-white'
            ]}
        ></i>
    </button>
    <a class="flex h-full w-full flex-col truncate p-2 pt-1 backdrop-blur-xl" href={`/lili/?id=${lili.id}`}>
        <h1 class="h-6 text-base text-white group-hover:underline">{lili.name}</h1>
        <span class="flex h-4 truncate text-xs">
            <i class={['fas translate-y-0.5 pr-1.5 italic', lili.public_access ? 'fa-globe' : 'fa-lock']}></i>
            <i class="fas fa-link translate-y-0.5 pr-0.5"></i>
            {lili.n_links}
            {lili.description !== '' ? `-` : ``}
            {lili.description}
        </span>
    </a>

    <div class="flex min-h-full">
        <button
            onclick={() => chrome.tabs.create({ url: `${WEBSITE_URL}/lili/${lili.id}` })}
            class="fas fa-up-right-from-square btn-row border-l text-lg"
            title="Open on linklink.ink"
        ></button>

        {#if is_already_added}
            <div class="tooltip tooltip-left" data-tip="Already added">
                <div class="btn-row flex items-center justify-center border-l text-xl text-green-500">
                    <i class="fas fa-check"></i>
                </div>
            </div>
        {:else}
            <div class="tooltip tooltip-left" data-tip="Add current tab">
                <button
                    class="relative min-h-full w-12 rounded-r border-l border-gray-500 text-xl text-[#7DE95E] hover:bg-success/20 hover:inset-ring hover:inset-ring-success"
                    onclick={add_single_tab_to_lili}
                    aria-label="Add current tab"
                >
                    <i class="fas fa-square-plus"></i>
                </button>
            </div>
        {/if}
    </div>
</div>
