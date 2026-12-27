<!--
    All lists, with a field that filters them or makes a new one. A click on a row adds the link to its list, and the menu of
    the row has the other actions. The arrow keys go from the field to the rows and back.
-->
<script lang="ts">
    import { goto } from '$app/navigation';
    import { onMount, type Snippet, tick } from 'svelte';
    import { flip } from 'svelte/animate';
    import type { ListTarget } from '$lib/api/openapi';
    import { error_text } from '$lib/api_request';
    import { WEBSITE_URL } from '$lib/constants';
    import ButtonSpinner from '$lib/dialog/ButtonSpinner.svelte';
    import ErrorText from '$lib/dialog/ErrorText.svelte';
    import { pin_set, pinned_ids } from '$lib/lists/pins.svelte';
    import Menu from '$lib/menu/Menu.svelte';
    import type { MenuGroup, MenuItem } from '$lib/menu/menu';
    import type { MoveTarget } from './inbox_api';
    import { lists_match, name_is_same } from './list_match';
    import type { ListTargets } from './list_targets.svelte';

    interface Props {
        lists: ListTargets;
        /** False if there is no link to add. Then a click on a row opens the list, or makes an empty one. */
        can_add?: boolean;
        /** The request that runs. No other row reacts until it ends. */
        target_busy: MoveTarget | null;
        is_busy: boolean;
        onselect: (target: MoveTarget) => void;
        /** A click takes the link out of the place where it is now. */
        is_move?: boolean;
        /** The lists where the link is. */
        lists_added?: ListTarget[];
        onremove?: (list_id: string) => void;
        /** Adds the link and leaves it in the other places too. */
        oncopy?: (target: MoveTarget) => void;
        /** What stays as it is after `oncopy`. Null if the link is in no place, so that a copy is the same as a click. */
        copy_hint?: string | null;
        /** Makes a list without a link. */
        onlistmake?: (name: string) => void;
        /** Why a pin did not work. Empty when a new try starts. */
        onpinerror: (text: string) => void;
        /** Lies over the end of the rows. They can scroll out from below it. */
        message?: Snippet;
    }

    let {
        lists,
        can_add = true,
        target_busy,
        is_busy,
        onselect,
        is_move = false,
        lists_added = [],
        onremove,
        oncopy,
        copy_hint = null,
        onlistmake,
        onpinerror,
        message
    }: Props = $props();

    interface Option {
        /** Null is a new list. */
        id: string | null;
        name: string;
        links_count: number | null;
        can_edit: boolean;
    }

    const OPTIONS_MAX = 500;
    const MOVE_MS = 250;
    /** A click that was on its way when a row changed removes nothing. */
    const REMOVE_GUARD_MS = 500;
    const is_addable = (option: Option) => can_add && option.can_edit;
    const is_added = (list_id: string | null) => lists_added.some(({ id }) => id === list_id);
    const target_of = ({ id, name }: Option): MoveTarget => (id === null ? { list_name: name } : { lili_id: id });
    const option_key = ({ id }: Option) => id ?? 'new';
    const id = $props.id();

    let query = $state('');
    /** The row that had the focus last. Only this one is a stop for the Tab key, because there can be many rows. */
    let key_tab = $state<string | null>(null);
    let input: HTMLInputElement;
    /** The row that the user pins. It moves over the others. */
    let id_moving = $state<string | null>(null);
    /**
     * A pin or a new list moves the rows so that the eye can follow. This is the query at that time. A filter shows its
     * result at once, and the rows can change before `oninput` runs.
     */
    let query_of_move: string | null = null;
    /** The request that runs comes from the menu, so the row must not say "Move". */
    let is_copy = $state(false);
    let remove_from_ms = 0;

    const name_new = $derived(query.trim());
    const matches = $derived.by(() => {
        const known: Option[] = (lists.all ?? []).map(({ id, name, n_links, can_edit }) => ({
            id,
            name,
            links_count: n_links,
            can_edit
        }));
        // The link can be in a list before the lists are loaded.
        const missing = lists_added.filter(({ id }) => !known.some((option) => option.id === id));
        known.unshift(...missing.map(({ id, name }) => ({ id, name, links_count: null, can_edit: true })));
        return name_new === '' ? known : lists_match(known, query);
    });
    // Also with matches, because the user can want "Rust" next to "Rust tools".
    const can_make_new = $derived(
        (can_add || onlistmake !== undefined) &&
            lists.all !== null &&
            name_new !== '' &&
            !lists.all.some(({ name }) => name_is_same(name, name_new))
    );
    const options = $derived<Option[]>([
        ...(can_make_new ? [{ id: null, name: name_new, links_count: null, can_edit: true }] : []),
        ...matches.slice(0, OPTIONS_MAX)
    ]);
    const index_tab = $derived(
        Math.max(
            0,
            options.findIndex((option) => option_key(option) === key_tab)
        )
    );
    /** The row that Enter in the field uses. Without a query it is none, so that a second Enter adds nothing by mistake. */
    const index_enter = $derived.by(() => {
        if (name_new === '' || options.length === 0) return -1;
        // The best match, so that a part of a name and Enter do not make a new list by mistake.
        return can_make_new && matches.length > 0 ? 1 : 0;
    });
    const enter_text = $derived.by(() => {
        if (index_enter < 0) return '';
        const { id, name } = options[index_enter];
        if (id === null) return can_add ? `Enter makes the list ${name}` : `Enter makes the empty list ${name}`;
        if (!is_addable(options[index_enter])) return `Enter opens ${name}`;
        return is_added(id) ? `Enter removes the link from ${name}` : `Enter adds the link to ${name}`;
    });

    onMount(() => {
        lists.load();
    });

    $effect.pre(() => {
        if (lists_added.length > 0) remove_from_ms = performance.now() + REMOVE_GUARD_MS;
    });

    export const focus = () => input.focus();

    const list_open = (list_id: string) => goto(`/lili?id=${list_id}`);

    function select(option: Option) {
        const { id, name } = option;
        if (is_busy) return;
        query_of_move = query;
        is_copy = false;
        if (id === null && !can_add) onlistmake?.(name);
        else if (id !== null && !is_addable(option)) list_open(id);
        else if (id !== null && is_added(id)) {
            if (performance.now() > remove_from_ms) onremove?.(id);
        } else onselect(target_of(option));
    }

    function copy(option: Option) {
        if (is_busy) return;
        query_of_move = query;
        is_copy = true;
        oncopy?.(target_of(option));
    }

    async function pin_toggle(list_id: string, is_pinned: boolean) {
        // The browser takes the focus away from a row that moves.
        const button = document.activeElement as HTMLElement | null;
        async function focus_keep() {
            await tick();
            if (document.activeElement === document.body) button?.focus({ preventScroll: true });
        }
        onpinerror('');
        query_of_move = query;
        id_moving = list_id;
        const request = pin_set(list_id, !is_pinned);
        focus_keep();
        try {
            await request;
        } catch (reason) {
            // The row goes back.
            query_of_move = query;
            id_moving = list_id;
            onpinerror(error_text(reason));
            await focus_keep();
        }
    }

    function groups_of(option: Option, is_pinned: boolean): MenuGroup[] {
        const { id: list_id, name } = option;
        const items_copy: MenuItem[] =
            copy_hint !== null && is_addable(option) && !is_added(list_id)
                ? [{ label: 'Add here too', icon: 'fa-solid fa-plus', hint: copy_hint, onselect: () => copy(option) }]
                : [];
        if (list_id === null) {
            const onselect = () => !is_busy && onlistmake?.(name);
            return [{ items: [...items_copy, { label: 'Make an empty list', icon: 'fa-solid fa-list', onselect }] }];
        }
        return [
            {
                items: [
                    ...items_copy,
                    { label: 'Open list', icon: 'fa-solid fa-folder-open', onselect: () => list_open(list_id) },
                    {
                        label: is_pinned ? 'Unpin' : 'Pin to the top',
                        icon: 'fa-solid fa-thumbtack',
                        onselect: () => pin_toggle(list_id, is_pinned)
                    },
                    {
                        label: 'Open on website',
                        icon: 'fa-solid fa-arrow-up-right-from-square',
                        onselect: () => chrome.tabs.create({ url: `${WEBSITE_URL}/lili/${list_id}` })
                    }
                ]
            }
        ];
    }

    /** People with less motion see the new sequence at once. */
    function move_ms(): number {
        const is_motion_reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
        return query_of_move === query && !is_motion_reduced ? MOVE_MS : 0;
    }

    function query_changed() {
        key_tab = null;
        query_of_move = null;
    }

    /** Above the first row is the field. */
    function focus_index(index: number) {
        if (index < 0) input.focus();
        else document.getElementById(`${id}-${Math.min(index, options.length - 1)}`)?.focus();
    }

    function onkeydown_field(event: KeyboardEvent) {
        if (event.key === 'ArrowDown') focus_index(index_enter + 1);
        else if (event.key === 'ArrowUp') focus_index(index_enter - 1);
        else if (event.key === 'Enter' && !event.repeat && index_enter >= 0) select(options[index_enter]);
        // Without `preventDefault`, Chrome closes the popup.
        else if (event.key === 'Escape' && query !== '') {
            query = '';
            query_changed();
        } else return;
        event.preventDefault();
    }

    function onkeydown_row(event: KeyboardEvent, index: number) {
        const guard_text = event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey;
        if (guard_text) {
            // The field gets the character, because it has the focus before Chrome writes it.
            input.focus();
            return;
        }
        if (event.key === 'ArrowDown') focus_index(index + 1);
        else if (event.key === 'ArrowUp') focus_index(index - 1);
        else if (event.key === 'Escape' && query !== '') {
            query = '';
            query_changed();
            input.focus();
        } else if (event.key !== 'Enter' || !event.repeat) return;
        event.preventDefault();
    }
</script>

{#snippet row(option: Option, index: number)}
    {@const has_link = is_added(option.id)}
    {@const is_enter = index === index_enter}
    {@const is_pinned = option.id !== null && pinned_ids().includes(option.id)}
    {@const is_target =
        target_busy !== null && ('lili_id' in target_busy ? target_busy.lili_id === option.id : option.id === null)}
    {@const count =
        option.links_count === null ? '' : option.links_count === 1 ? '1 link' : `${option.links_count} links`}
    {@const action =
        option.id === null
            ? 'New list'
            : !is_addable(option)
              ? 'Open'
              : is_move && !(is_target && is_copy)
                ? 'Move'
                : 'Add'}
    {@const tabindex = index === index_tab ? 0 : -1}
    {@const button = {
        id: `${id}-${index}`,
        type: 'button' as const,
        tabindex,
        onkeydown: (event: KeyboardEvent) => onkeydown_row(event, index),
        // The second click of a double click must not undo the first one, or add to the row that is there now.
        onclick: ({ detail }: MouseEvent) => detail < 2 && select(option)
    }}
    {#snippet name(icon: string)}
        <i class={['fa-solid w-5 shrink-0 text-center', icon]} aria-hidden="true"></i>
        <span class="min-w-0 grow truncate" title={option.name}>{option.name}</span>
    {/snippet}
    {#if has_link && is_addable(option)}
        <!-- Only the button takes the link out again. A click on the name can be a mistake. -->
        {@render name('fa-circle-check text-success')}
        <span class="shrink-0 text-sm">Added</span>
        <button
            {...button}
            class={['btn-row w-28', is_enter ? 'bg-neutral' : 'bg-base-300']}
            aria-label="Remove from {option.name}"
        >
            <i class="fa-solid fa-circle-minus pr-2" aria-hidden="true"></i>
            Remove
            {#if is_target}<ButtonSpinner />{/if}
        </button>
    {:else}
        <button
            {...button}
            class="group -ml-2 flex min-h-12 min-w-0 grow items-center gap-3 rounded-box pl-2 text-left"
            aria-label={option.id === null
                ? can_add
                    ? `Add to the new list ${option.name}`
                    : `Make the empty list ${option.name}`
                : `${action}${action === 'Open' ? '' : ' to'} ${option.name}${is_pinned ? ', pinned' : ''}${has_link ? ', has the link' : ''}${count && `, ${count}`}`}
        >
            {@render name(
                has_link
                    ? 'fa-circle-check text-success'
                    : option.id === null
                      ? 'fa-plus'
                      : is_pinned
                        ? 'fa-thumbtack'
                        : 'fa-list'
            )}
            <!-- The action takes the place of the number, so that nothing moves. A touch screen has no hover. -->
            <span class="relative h-8 w-28 shrink-0 text-sm">
                <span
                    class={[
                        'absolute inset-0 flex items-center justify-end text-base-content/70 group-hover:invisible group-focus-visible:invisible [@media(hover:none)]:invisible',
                        (is_enter || is_target) && 'invisible'
                    ]}
                >
                    {count}
                </span>
                <span
                    class={[
                        'absolute inset-y-0 right-0 flex items-center justify-center rounded-selector group-hover:visible group-hover:bg-neutral group-focus-visible:visible group-focus-visible:bg-neutral [@media(hover:none)]:visible',
                        option.id === null ? 'w-24' : 'w-18',
                        is_enter || is_target ? 'bg-neutral' : option.id !== null && 'invisible'
                    ]}
                >
                    {action}
                    {#if is_target}<ButtonSpinner />{/if}
                </span>
            </span>
        </button>
    {/if}
    {#if option.id === null && !onlistmake}
        <span class="w-8 shrink-0"></span>
    {:else}
        <Menu
            label="Actions for {option.name}"
            groups={groups_of(option, is_pinned)}
            class="btn-ghost size-8 min-h-0 shrink-0 rounded-selector px-0 py-0 text-base-content/70 hover:text-base-content"
            {tabindex}
        />
    {/if}
{/snippet}

<div class="flex min-h-0 grow flex-col gap-2">
    <!-- No visible label (FM-1 of UISTYLE): the user chose the design without it. The icon and the placeholder say it. -->
    <div class="relative shrink-0">
        <i
            class="fa-solid fa-magnifying-glass pointer-events-none absolute top-1/2 left-3 z-1 w-5 -translate-y-1/2 text-center text-base-content/70"
            aria-hidden="true"
        ></i>
        <input
            bind:this={input}
            bind:value={query}
            oninput={query_changed}
            onkeydown={onkeydown_field}
            class="input pl-11"
            type="text"
            autocomplete="off"
            spellcheck="false"
            placeholder="Find a list, or type a new name"
            aria-label={can_add ? 'Add to a list' : 'Find a list'}
        />
    </div>
    <p class="sr-only" role="status">{enter_text}</p>
    <div class="relative -mx-2 flex min-h-0 grow flex-col">
        <!-- Not a stop for the Tab key: the arrow keys scroll it. -->
        <div class={['min-h-0 grow overflow-y-scroll', message && 'scroll-pb-16 pb-16']} tabindex="-1">
            <ul aria-label="Lists" aria-busy={is_busy}>
                {#each options as option, index (option_key(option))}
                    <li
                        class={[
                            'relative row-inset bg-base-100',
                            index === index_enter
                                ? 'bg-base-300'
                                : 'hover:bg-base-200 has-focus-visible:bg-base-200 has-[[aria-expanded=true]]:bg-base-200',
                            option.id !== null && option.id === id_moving && 'z-1'
                        ]}
                        animate:flip={{ duration: move_ms }}
                        onfocusin={() => (key_tab = option_key(option))}
                    >
                        {@render row(option, index)}
                    </li>
                {/each}
            </ul>
            {#if lists.error}
                <div class="flex flex-col items-start gap-2 px-2 py-2">
                    <ErrorText text={lists.error} />
                    <button type="button" class="btn-row bg-base-200 px-4" onclick={() => lists.load()}
                        >Load lists again</button
                    >
                </div>
            {:else if lists.all === null}
                <div class="appear-late flex justify-center py-3">
                    <span class="loading loading-spinner" role="status" aria-label="Loading your lists"></span>
                </div>
            {:else if lists.all.length === 0 && options.length === 0}
                <p class="px-2 py-2 text-sm text-base-content/70">
                    You have no lists yet. Type a name to make the first one.
                </p>
            {/if}
            {#if lists.all?.length && options.length === 0}
                <p class="px-2 py-2 text-sm text-base-content/70">No list has this name.</p>
            {/if}
            {#if matches.length > OPTIONS_MAX}
                <p class="px-2 py-2 text-sm text-base-content/70">
                    {OPTIONS_MAX} of {matches.length} lists. Type more of the name to find the others.
                </p>
            {/if}
        </div>
        {@render message?.()}
    </div>
</div>
