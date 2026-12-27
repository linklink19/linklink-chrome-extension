<!--
    Sorts the links of the inbox. Each link keeps its place, also when its suggestion comes or when it moves, so that no
    row moves under the pointer.
-->
<script lang="ts">
    import { onMount, untrack } from 'svelte';
    import type { Link } from '$lib/api/openapi';
    import { id_is_new } from '$lib/background/task';
    import { lists } from '$lib/save/list_targets.svelte';
    import { InboxSorter } from './inbox_sorter.svelte';
    import InboxRow from './InboxRow.svelte';
    import ListDialog from './ListDialog.svelte';

    interface Props {
        inbox_id: string;
        links: Link[];
        /** False for the stored links. The user can sort only the current ones. */
        is_loaded: boolean;
        onsave: (link: Link) => void;
        ondelete: (link: Link) => void;
    }

    let { inbox_id, links, is_loaded, onsave, ondelete }: Props = $props();

    const sorter = new InboxSorter(untrack(() => inbox_id));
    let dialog: ListDialog;
    const rows: Record<string, InboxRow | undefined> = $state({});

    onMount(() => {
        lists.load();
    });
    $effect(() => {
        if (is_loaded) untrack(() => sorter.load());
    });

    function pick(link: Link) {
        dialog.open(`Move “${link.name || link.url || ''}” to`, (target) => sorter.move(link, target));
    }

    /** The next link that is not sorted yet, else the one before. */
    function focus_next(link: Link) {
        const index = links.findIndex(({ id }) => id === link.id);
        const others = [...links.slice(index + 1), ...links.slice(0, index).toReversed()];
        others.some(({ id }) => rows[id]?.focus());
    }
</script>

<ListDialog bind:this={dialog} />
{#if lists.error}
    <p class="px-2 pb-2 text-sm" role="alert">{lists.error}</p>
{/if}
<ul class="flex flex-col" aria-label="Links">
    {#each links as link (link.id)}
        {#if link.is_section}
            <li><h2 class="px-2 pt-4 pb-1 font-bold wrap-anywhere">{link.name}</h2></li>
        {:else}
            <InboxRow
                bind:this={rows[link.id]}
                {link}
                {sorter}
                can_sort={is_loaded && !id_is_new(link.id)}
                {onsave}
                ondelete={() => ondelete(link)}
                onpick={() => pick(link)}
                onnext={() => focus_next(link)}
            />
        {/if}
    {:else}
        <li class="px-2 text-sm text-base-content/70">
            Your inbox is empty. Links that you save wait here until you move them to a list.
        </li>
    {/each}
</ul>
