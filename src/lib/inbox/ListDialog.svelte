<!-- Finds a list by its name, and can also make a new one: the ARIA pattern "editable combobox with list autocomplete". -->
<script lang="ts">
    import type { Suggestion } from '$lib/api/openapi';
    import ListColor from '$lib/lists/ListColor.svelte';
    import { lists_match, name_is_same } from '$lib/save/list_match';
    import { lists } from '$lib/save/list_targets.svelte';

    const id = $props.id();
    let dialog: HTMLDialogElement;
    let list: HTMLUListElement;
    let title = $state('');
    let query = $state('');
    let index_active = $state(0);
    let onselect: (target: Suggestion) => void;

    const name_new = $derived(query.trim());
    const targets = $derived((lists.all ?? []).filter(({ can_edit }) => can_edit));
    const options = $derived.by(() => {
        const found = (name_new === '' ? targets : lists_match(targets, query)).map((target) => ({
            lili_id: target.id as string | null,
            list_name: target.name,
            links_count: target.n_links,
            color: target.color
        }));
        const has_new = name_new !== '' && !targets.some(({ name }) => name_is_same(name, name_new));
        return has_new ? [...found, { lili_id: null, list_name: name_new, links_count: 0, color: null }] : found;
    });

    export function open(title_new: string, callback: (target: Suggestion) => void) {
        title = title_new;
        query = '';
        index_active = 0;
        onselect = callback;
        dialog.showModal();
        list.scrollTop = 0;
    }

    function select(index: number) {
        const option = options[index];
        if (!option) return;
        dialog.close();
        onselect({ lili_id: option.lili_id, list_name: option.list_name });
    }

    function onkeydown(event: KeyboardEvent) {
        if (event.isComposing) return;
        if (event.key === 'Enter') {
            if (!event.repeat) select(index_active);
        } else if (event.key === 'ArrowDown') index_active = Math.min(index_active + 1, options.length - 1);
        else if (event.key === 'ArrowUp') index_active = Math.max(index_active - 1, 0);
        else return;
        event.preventDefault();
        list.children[index_active]?.scrollIntoView({ block: 'nearest' });
    }
</script>

<dialog
    bind:this={dialog}
    class="modal"
    aria-labelledby="{id}-title"
    onpointerdown={(event) => {
        if (event.target === dialog) dialog.close();
    }}
>
    <div class="modal-box flex h-[440px] w-[420px] flex-col gap-3 bg-base-100 p-4">
        <label class="flex flex-col gap-2 text-sm">
            <span id="{id}-title" class="truncate px-2" {title}>{title}</span>
            <!-- svelte-ignore a11y_autofocus -->
            <input
                class="input"
                type="text"
                role="combobox"
                autofocus
                autocomplete="off"
                spellcheck="false"
                maxlength="128"
                placeholder="Find a list, or type a new name"
                aria-autocomplete="list"
                aria-expanded="true"
                aria-controls="{id}-list"
                aria-activedescendant={options.length > 0 ? `${id}-${index_active}` : undefined}
                bind:value={query}
                oninput={() => {
                    index_active = 0;
                    list.scrollTop = 0;
                }}
                {onkeydown}
            />
        </label>
        <ul bind:this={list} id="{id}-list" role="listbox" aria-label="Lists" class="min-h-0 grow overflow-y-auto">
            {#each options as { lili_id, list_name, links_count, color }, index (lili_id)}
                <!-- `mousedown` keeps the focus in the field. The keyboard works through the field. -->
                <!-- svelte-ignore a11y_click_events_have_key_events -->
                <li
                    id="{id}-{index}"
                    role="option"
                    aria-selected={index === index_active}
                    class={[
                        'flex min-h-11 cursor-pointer items-center gap-3 rounded-field px-3 hover:bg-base-200',
                        index === index_active && 'bg-base-300 hover:bg-base-300'
                    ]}
                    onmousedown={(event) => event.preventDefault()}
                    onclick={() => select(index)}
                >
                    {#if lili_id === null}
                        <i class="fa-solid fa-plus w-4 text-center text-sm" aria-hidden="true"></i>
                        <span class="truncate">New list “{list_name}”</span>
                    {:else}
                        <ListColor {color} />
                        <span class="min-w-0 grow truncate">{list_name}</span>
                        <span class="text-sm text-base-content/70"
                            >{links_count}<span class="sr-only"> links</span></span
                        >
                    {/if}
                </li>
            {:else}
                <li class="px-3 py-2 text-sm text-base-content/70">You have no lists. Enter a name to make one.</li>
            {/each}
        </ul>
    </div>
</dialog>
