<!-- One list: its links, and the actions for all of them. -->
<script lang="ts">
    import { goto } from '$app/navigation';
    import { onMount, untrack } from 'svelte';
    import { ApiError, BookmarkService, type LiliOutput, LiliService } from '$lib/api/openapi';
    import { api_request, error_text } from '$lib/api_request';
    import { WEBSITE_NAME, WEBSITE_URL } from '$lib/constants';
    import ButtonSpinner from '$lib/dialog/ButtonSpinner.svelte';
    import ConfirmDialog from '$lib/dialog/ConfirmDialog.svelte';
    import ErrorText from '$lib/dialog/ErrorText.svelte';
    import LinkRow from '$lib/lists/LinkRow.svelte';
    import { list_has_page, pages_add } from '$lib/lists/lists';
    import Menu from '$lib/menu/Menu.svelte';
    import type { MenuGroup } from '$lib/menu/menu';
    import { type Page, page_can_be_saved } from '$lib/save/page';
    import { stored_inbox_change } from '$lib/save/stored_inbox';
    import { inbox_store, lili_id_open } from '$lib/stores.svelte';
    import type { PageProps } from './$types';

    let { data }: PageProps = $props();

    // The inbox is stored, so it shows at once. `onMount` gets the current state.
    let list = $state<LiliOutput | undefined>(
        untrack(() => (inbox_store.value?.id === data.lili_id ? inbox_store.value : undefined))
    );
    let error = $state('');
    let is_adding = $state(false);
    let is_deleting = $state(false);

    const is_inbox = $derived(data.lili_id === inbox_store.value?.id);
    const list_text = $derived(is_inbox ? 'your inbox' : 'the list');
    const can_edit = $derived(list?.permissions.includes('edit') === true);
    const has_page = $derived(list !== undefined && list_has_page(list, data.page_current));
    const pages_missing = $derived(data.pages_of_window.filter((page) => list && !list_has_page(list, page)));

    async function attempt(action: () => Promise<void>) {
        error = '';
        try {
            await action();
        } catch (reason) {
            error = error_text(reason);
        }
    }

    onMount(() => {
        lili_id_open.value = data.lili_id;
        attempt(async () => {
            try {
                const list_now = await api_request(() => LiliService.liliIdGet({ id: data.lili_id }));
                list = list_now;
                if (is_inbox) inbox_store.value = list_now;
            } catch (reason) {
                const is_gone = reason instanceof ApiError && [403, 404].includes(reason.status);
                if (is_gone) lili_id_open.value = null;
                throw reason;
            }
        });
        // Runs when the user goes to a different view, but not when the popup closes.
        return () => (lili_id_open.value = null);
    });

    async function add(list: LiliOutput, pages: Page[]) {
        if (is_adding) return;
        is_adding = true;
        await attempt(async () => {
            const links = await pages_add(list.id, pages);
            list.links = [...links, ...list.links];
            stored_inbox_change(links, list.id);
        });
        is_adding = false;
    }

    const bookmark_toggle = (list: LiliOutput) =>
        attempt(async () => {
            const bookmark = !list.bookmarked;
            list.n_bookmarks = await api_request(() => BookmarkService.bookmarkPost({ liliId: list.id, bookmark }));
            list.bookmarked = bookmark;
        });

    async function links_open(list: LiliOutput) {
        const urls = list.links.flatMap(({ is_section, url }) => (is_section || !url ? [] : [url]));
        if (urls.length > 0) await chrome.windows.create({ url: urls });
    }

    async function list_delete(list: LiliOutput) {
        await api_request(() => LiliService.liliIdDelete({ id: list.id }));
        await goto('/');
    }

    function groups_of(list: LiliOutput): MenuGroup[] {
        const groups: MenuGroup[] = [
            {
                items: [
                    {
                        label: `Open on ${WEBSITE_NAME}`,
                        icon: 'fa-solid fa-arrow-up-right-from-square',
                        onselect: () =>
                            chrome.tabs.create({
                                url: is_inbox ? `${WEBSITE_URL}/inbox` : `${WEBSITE_URL}/lili/${list.id}`
                            })
                    },
                    {
                        label: 'Open all links in tabs',
                        icon: 'fa-solid fa-window-restore',
                        onselect: () => links_open(list)
                    }
                ]
            }
        ];
        // The API refuses a bookmark for the inbox, and also its deletion.
        if (!is_inbox) {
            groups[0].items.push({
                label: list.bookmarked ? 'Remove bookmark' : 'Bookmark',
                icon: list.bookmarked ? 'fa-solid fa-bookmark' : 'fa-regular fa-bookmark',
                onselect: () => bookmark_toggle(list)
            });
        }
        if (can_edit) {
            const is_disabled = pages_missing.length === 0;
            groups[0].items.push({
                label: 'Save all tabs here',
                icon: 'fa-solid fa-layer-group',
                hint: is_disabled ? `All tabs are in ${list_text}` : `${pages_missing.length} are not in ${list_text}`,
                is_disabled,
                onselect: () => add(list, pages_missing)
            });
        }
        // The API lets only the owner delete a list.
        if (list.permissions.includes('owner') && !is_inbox) {
            groups.push({
                items: [
                    {
                        label: 'Delete list…',
                        icon: 'fa-solid fa-trash',
                        is_destructive: true,
                        onselect: () => (is_deleting = true)
                    }
                ]
            });
        }
        return groups;
    }
</script>

<div class="flex h-full flex-col gap-2 p-6 pb-0">
    {#if list}
        {@const shown = list}
        <ConfirmDialog
            bind:is_open={is_deleting}
            title="Delete the list “{shown.name}”?"
            text="This also deletes its links ({shown.links.length}). You cannot undo it."
            action="Delete list"
            onconfirm={() => list_delete(shown)}
        />
        <div class="flex h-7 items-center justify-between gap-3">
            <h1 class="truncate text-xl font-bold" title={shown.name}>{shown.name}</h1>
            <Menu label="Actions for this list" groups={groups_of(shown)} class="btn-ghost size-11" />
        </div>
        <p class="line-clamp-2 shrink-0 text-sm text-base-content/70 empty:hidden" title={shown.description}>
            {shown.description}
        </p>
        {#if can_edit && page_can_be_saved(data.page_current)}
            <button
                type="button"
                class="btn mt-2 w-full shrink-0 aria-disabled:bg-transparent aria-disabled:text-base-content"
                aria-disabled={has_page}
                onclick={() => !has_page && add(shown, [data.page_current])}
            >
                <i class={['fa-solid', has_page ? 'fa-check text-success' : 'fa-plus']} aria-hidden="true"></i>
                {has_page ? `This website is in ${list_text}` : 'Save this website here'}
                {#if is_adding}<ButtonSpinner />{/if}
            </button>
        {/if}
        <ErrorText text={error} />
        <div class="relative -mx-2 min-h-0 grow overflow-y-scroll pb-4">
            {#each shown.links as link, index (link.id)}
                {#if link.is_section}
                    <h2 class="px-2 pt-4 pb-1 font-bold wrap-anywhere">{link.name}</h2>
                {:else}
                    <LinkRow
                        {link}
                        {can_edit}
                        onsave={(changed) => (shown.links[index] = changed)}
                        ondelete={() => {
                            stored_inbox_change([$state.snapshot(link)], null);
                            shown.links = shown.links.filter(({ id }) => id !== link.id);
                        }}
                    />
                {/if}
            {:else}
                <p class="px-2 text-sm text-base-content/70">
                    {is_inbox ? 'Your inbox is empty.' : 'This list has no links yet.'}
                </p>
            {/each}
        </div>
    {:else if error}
        <h1 class="text-xl font-bold">List</h1>
        <ErrorText text={error} />
    {:else}
        <div class="appear-late flex h-full items-center justify-center">
            <span class="loading loading-lg loading-spinner" role="status" aria-label="Loading the list"></span>
        </div>
    {/if}
</div>
