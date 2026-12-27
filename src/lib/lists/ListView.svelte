<!-- One list or the inbox: its links, and the actions for all of them. Each list needs a new view (`{#key}`). -->
<script lang="ts">
    import { goto } from '$app/navigation';
    import { onMount, untrack } from 'svelte';
    import { ApiError, BookmarkService, type LiliOutput, LiliService, type Link } from '$lib/api/openapi';
    import { api_request, error_text } from '$lib/api_request';
    import { id_is_new, id_new } from '$lib/background/task';
    import { id_real, tasks_send, tasks_settled } from '$lib/background/task_send.svelte';
    import WebsiteIcon from '$lib/components/WebsiteIcon.svelte';
    import { WEBSITE_NAME, WEBSITE_URL } from '$lib/constants';
    import ConfirmDialog from '$lib/dialog/ConfirmDialog.svelte';
    import ErrorText from '$lib/dialog/ErrorText.svelte';
    import InboxView from '$lib/inbox/InboxView.svelte';
    import LinkRow from '$lib/lists/LinkRow.svelte';
    import { link_of_page, list_has_page } from '$lib/lists/lists';
    import Menu from '$lib/menu/Menu.svelte';
    import type { MenuGroup } from '$lib/menu/menu';
    import { type Page, page_can_be_saved } from '$lib/save/page';
    import { links_shift } from '$lib/save/links_shift';
    import { lists } from '$lib/save/list_targets.svelte';
    import { inbox_store, lili_id_open } from '$lib/stores.svelte';

    interface Props {
        /** From the address. The id of a new list can be temporary. */
        lili_id: string;
        page_current: Page;
        pages_of_window: Page[];
    }

    let { lili_id: lili_id_address, page_current, pages_of_window }: Props = $props();

    // A constant, because the property already has the id of the next list when this view closes.
    const lili_id_first = untrack(() => lili_id_address);
    let is_closed = false;

    // The inbox is stored, so it shows at once. `onMount` gets the current state.
    let list = $state<LiliOutput | undefined>(
        untrack(() => (inbox_store.value?.id === lili_id_first ? inbox_store.value : undefined))
    );
    /** The stored links of the inbox show at once, but the user can sort only the current ones. */
    let is_loaded = $state(false);
    let error = $state('');
    let is_deleting = $state(false);

    const lili_id = $derived(id_real(lili_id_first));
    const is_inbox = $derived(lili_id === inbox_store.value?.id);
    const list_text = $derived(is_inbox ? 'your inbox' : 'the list');
    const can_edit = $derived(list?.permissions.includes('edit') === true);
    const has_page = $derived(list !== undefined && list_has_page(list, page_current));
    const pages_missing = $derived(pages_of_window.filter((page) => list && !list_has_page(list, page)));

    async function attempt(action: () => Promise<void>) {
        error = '';
        try {
            await action();
        } catch (reason) {
            error = error_text(reason);
        }
    }

    onMount(() => {
        attempt(async () => {
            // The list can be new, or get the page at this moment.
            await tasks_settled();
            if (is_closed) return;
            lili_id_open.value = lili_id;
            try {
                const list_now = await api_request(() => LiliService.liliIdGet({ id: lili_id }));
                // A late answer must not change the view that the user sees now.
                if (is_closed) return;
                list = list_now;
                is_loaded = true;
                if (is_inbox) inbox_store.value = list_now;
            } catch (reason) {
                if (is_closed) return;
                const is_gone = reason instanceof ApiError && [403, 404].includes(reason.status);
                if (is_gone) lili_id_open.value = null;
                throw reason;
            }
        });
        // Runs when the user goes to a different view, but not when the popup closes.
        return () => {
            is_closed = true;
            lili_id_open.value = null;
        };
    });

    // Not with `is_inbox`, because an action can end after the view closes.
    const target_of = ({ id, name }: LiliOutput) => ({ id, name, is_inbox: id === inbox_store.value?.id });

    /** Shows the links at once. If the API refuses them, they go away again. */
    async function add(list: LiliOutput, pages: Page[]) {
        const links = pages.map((page) => ({ ...link_of_page(page), id: id_new() }));
        list.links = [...links, ...list.links];
        links_shift(links, { from: null, to: target_of(list) });
        await attempt(async () => {
            try {
                await tasks_send([{ kind: 'links_add', list_id: list.id, links }]);
                list.links = list.links.map((link) => ({ ...link, id: id_real(link.id) }));
            } catch (reason) {
                links_shift(links, { from: target_of(list), to: null });
                list.links = list.links.filter(({ id }) => !links.some((link) => link.id === id));
                throw reason;
            }
        });
    }

    function link_deleted(list: LiliOutput, link: Link) {
        links_shift([link], { from: target_of(list), to: null });
        list.links = list.links.filter(({ id }) => id !== link.id);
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
        lists.remove(list.id);
        // The user can already be in a different view.
        if (!is_closed) await goto('/');
    }

    function groups_of(list: LiliOutput): MenuGroup[] {
        const groups: MenuGroup[] = [
            {
                items: [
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

<div class="flex h-full flex-col gap-2 px-6 pt-4">
    {#if list}
        {@const shown = list}
        <ConfirmDialog
            bind:is_open={is_deleting}
            title="Delete the list “{shown.name}”?"
            text="This also deletes its links ({shown.links.length}). You cannot undo it."
            action="Delete list"
            onconfirm={() => list_delete(shown)}
        />
        <div class="flex h-10 shrink-0 items-center gap-1">
            <h1 class="min-w-0 grow truncate text-xl font-bold" title={shown.name}>{shown.name}</h1>
            {#if can_edit && !is_inbox && page_can_be_saved(page_current)}
                {@const label = has_page ? 'This tab is in the list' : 'Save this tab here'}
                <button
                    type="button"
                    class="btn btn-square size-10 btn-ghost aria-disabled:cursor-default aria-disabled:bg-transparent"
                    aria-disabled={has_page}
                    aria-label={label}
                    title={label}
                    onclick={() => !has_page && add(shown, [page_current])}
                >
                    <i class={['fa-solid', has_page ? 'fa-check text-success' : 'fa-angles-down']} aria-hidden="true"
                    ></i>
                </button>
            {/if}
            <a
                class="btn btn-square size-10 btn-ghost"
                href={is_inbox ? `${WEBSITE_URL}/inbox` : `${WEBSITE_URL}/lili/${shown.id}`}
                target="_blank"
                aria-label="Open on {WEBSITE_NAME}"
                title="Open on {WEBSITE_NAME}"
            >
                <WebsiteIcon />
            </a>
            <Menu
                label="Actions for this list"
                groups={groups_of(shown)}
                icon="fa-bars"
                class="size-10 btn-ghost text-lg aria-expanded:bg-base-300"
            />
        </div>
        <p class="line-clamp-2 shrink-0 text-sm text-base-content/70 empty:hidden" title={shown.description}>
            {shown.description}
        </p>
        {#if error}<ErrorText text={error} />{/if}
        <div class="relative -mx-2 min-h-0 grow overflow-y-scroll pb-4">
            {#if is_inbox}
                <InboxView
                    inbox_id={shown.id}
                    links={shown.links}
                    {is_loaded}
                    onsave={(changed) =>
                        (shown.links = shown.links.map((link) => (link.id === changed.id ? changed : link)))}
                    ondelete={(link) => link_deleted(shown, link)}
                />
            {:else}
                {#each shown.links as link, index (link.id)}
                    {#if link.is_section}
                        <h2 class="px-2 pt-4 pb-1 font-bold wrap-anywhere">{link.name}</h2>
                    {:else}
                        <LinkRow
                            {link}
                            can_edit={can_edit && !id_is_new(link.id)}
                            onsave={(changed) => (shown.links[index] = changed)}
                            ondelete={() => link_deleted(shown, link)}
                        />
                    {/if}
                {:else}
                    <p class="px-2 text-sm text-base-content/70">This list has no links yet.</p>
                {/each}
            {/if}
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
