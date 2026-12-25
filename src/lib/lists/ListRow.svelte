<script lang="ts">
    import type { LiliOutput } from '$lib/api/openapi';
    import { error_text } from '$lib/api_request';
    import { type Page, page_can_be_saved } from '$lib/save/page';
    import { inbox_store, pinned_lili_ids } from '$lib/stores.svelte';
    import { list_has_page, pages_add } from './lists';
    import { stored_links_move } from './stored_lists';

    interface Props {
        list: LiliOutput;
        /** The page that "Save this website here" adds. */
        page: Page;
        onerror: (text: string) => void;
    }

    let { list, page, onerror }: Props = $props();

    const has_page = $derived(list_has_page(list, page));
    const is_inbox = $derived(list.id === inbox_store.value?.id);
    const is_pinned = $derived(pinned_lili_ids.value.includes(list.id));
    const can_add = $derived(page_can_be_saved(page) && list.permissions.includes('edit'));
    let is_busy = $state(false);

    function pin_toggle() {
        const others = pinned_lili_ids.value.filter((id) => id !== list.id);
        pinned_lili_ids.value = is_pinned ? others : [...others, list.id];
    }

    async function add() {
        if (is_busy || has_page) return;
        is_busy = true;
        onerror('');
        try {
            stored_links_move(await pages_add(list.id, [page]), list.id);
        } catch (reason) {
            onerror(error_text(reason));
        } finally {
            is_busy = false;
        }
    }
</script>

<li class="flex min-h-14 items-center rounded-box pr-2 hover:bg-base-200">
    <a class="flex min-w-0 grow flex-col rounded-field px-2 py-2" href="/lili?id={list.id}">
        <span class="truncate" title={list.name}>{list.name}</span>
        <span class="flex items-center gap-2 text-sm text-base-content/70">
            <i
                class={['fa-solid text-xs', is_inbox ? 'fa-inbox' : list.public_access ? 'fa-globe' : 'fa-lock']}
                title={list.public_access ? 'Public' : 'Private'}
                aria-hidden="true"
            ></i>
            {list.n_links === 1 ? '1 link' : `${list.n_links} links`}
        </span>
    </a>
    <!-- The inbox is always at the top. -->
    <button
        type="button"
        class={['size-10 shrink-0 rounded-selector hover:bg-base-300', is_inbox && 'invisible']}
        aria-label="Pin {list.name}"
        aria-pressed={is_pinned}
        title={is_pinned ? 'Unpin' : 'Pin to the top'}
        onclick={pin_toggle}
    >
        <i class={['fa-solid fa-thumbtack', !is_pinned && '-rotate-45 text-base-content/50']} aria-hidden="true"></i>
    </button>
    <button
        type="button"
        class={['size-10 shrink-0 rounded-selector', !has_page && 'hover:bg-base-300', !can_add && 'invisible']}
        aria-label={has_page ? `This website is in ${list.name}` : `Save this website in ${list.name}`}
        aria-disabled={has_page}
        title={has_page ? 'This website is in the list' : 'Save this website here'}
        onclick={add}
    >
        {#if is_busy}
            <span class="loading loading-sm loading-spinner" aria-hidden="true"></span>
        {:else}
            <i class={['fa-solid', has_page ? 'fa-check text-success' : 'fa-plus']} aria-hidden="true"></i>
        {/if}
    </button>
</li>
