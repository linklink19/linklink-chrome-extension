<!--
    All lists, with a field below them that filters them or makes a new one. A click on a row opens its list, and the button
    of the row adds the link. The arrow keys go from the field to the rows and back.
-->
<script lang="ts">
    import { goto } from '$app/navigation';
    import { onMount, type Snippet, tick } from 'svelte';
    import { flip } from 'svelte/animate';
    import type { ListTarget } from '$lib/api/openapi';
    import { error_text } from '$lib/api_request';
    import { id_is_new } from '$lib/background/task';
    import { WEBSITE_URL } from '$lib/constants';
    import ErrorText from '$lib/dialog/ErrorText.svelte';
    import ListColor from '$lib/lists/ListColor.svelte';
    import { pin_set, pinned_ids } from '$lib/lists/pins.svelte';
    import Menu from '$lib/menu/Menu.svelte';
    import type { MenuGroup, MenuItem } from '$lib/menu/menu';
    import type { MoveTarget } from './inbox_api';
    import { lists_match, name_is_same } from './list_match';
    import { lists } from './list_targets.svelte';

    interface Props {
        /** False if there is no link to add. Then a click on a new name makes an empty list. */
        can_add?: boolean;
        /** Each row shows its button, because the view has no other use for the rows. */
        has_buttons?: boolean;
        /** Loads what the view needs, also again after an error. */
        onload: () => void;
        /** The button of a row. */
        onselect: (target: MoveTarget) => void;
        /** The button takes the link out of the place where it is now. */
        is_move?: boolean;
        /** The lists where the link is. */
        lists_added?: ListTarget[];
        onremove?: (list_id: string) => void;
        /** Adds the link and leaves it in the other places too. */
        oncopy?: (target: MoveTarget) => void;
        /** What stays as it is after `oncopy`. Null if the link is in no place, so that a copy is the same as the button. */
        copy_hint?: string | null;
        /** Makes a list without a link. */
        onlistmake?: (name: string) => void;
        /** Why a pin did not work. Empty when a new try starts. */
        onpinerror: (text: string) => void;
        /** Lies over the end of the rows. They can scroll out from below it. */
        message?: Snippet;
    }

    let {
        can_add = true,
        has_buttons = false,
        onload,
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
        color: string | null;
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
     * A pin, a new list or the answer of the API moves the rows so that the eye can follow. This is the query at that
     * time. A filter shows its result at once, and the rows can change before `oninput` runs.
     */
    let query_of_move: string | null = '';
    /** The view set the focus in the field, and the user did nothing there. */
    let is_field_quiet = false;
    let remove_from_ms = 0;

    const name_new = $derived(query.trim());
    const matches = $derived.by(() => {
        const known: Option[] = (lists.all ?? []).map(({ id, name, n_links, can_edit, color }) => ({
            id,
            name,
            links_count: n_links,
            can_edit,
            color
        }));
        // The link can be in a list before the lists are loaded.
        const missing = lists_added.filter(({ id }) => !known.some((option) => option.id === id));
        known.unshift(...missing.map(({ id, name }) => ({ id, name, links_count: null, can_edit: true, color: null })));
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
        ...(can_make_new ? [{ id: null, name: name_new, links_count: null, can_edit: true, color: null }] : []),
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
        onload();
    });

    /** A text, so that an answer of the API without a change does not start the time again. */
    const ids_added = $derived(lists_added.map(({ id }) => id).join());
    $effect.pre(() => {
        if (ids_added !== '') remove_from_ms = performance.now() + REMOVE_GUARD_MS;
    });

    export function focus() {
        input.focus();
        is_field_quiet = true;
    }

    /** The view can take the focus away without a surprise for the user. */
    export const is_field_free = () => is_field_quiet && document.activeElement === input && query === '';

    const list_open = (list_id: string) => goto(`/lili?id=${list_id}`);

    function select(option: Option) {
        const { id, name } = option;
        query_of_move = query;
        if (id === null && !can_add) onlistmake?.(name);
        else if (id !== null && !is_addable(option)) list_open(id);
        else if (id !== null && is_added(id)) {
            if (performance.now() > remove_from_ms) onremove?.(id);
        } else onselect(target_of(option));
    }

    function copy(option: Option) {
        query_of_move = query;
        oncopy?.(target_of(option));
    }

    async function pin_toggle(list_id: string, is_pinned: boolean) {
        // The API makes the list at this moment.
        if (id_is_new(list_id)) return;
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
            const onselect = () => onlistmake?.(name);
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
                        icon: null,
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

    /** The field is below the last row, and the arrow keys go around. */
    function focus_index(index: number) {
        if (index < 0 || index >= options.length) input.focus();
        else document.getElementById(`${id}-${index}`)?.focus();
    }

    function onkeydown_field(event: KeyboardEvent) {
        is_field_quiet = false;
        if (event.key === 'ArrowDown') focus_index((index_enter + 1) % options.length);
        else if (event.key === 'ArrowUp') focus_index((index_enter <= 0 ? options.length : index_enter) - 1);
        else if (event.key === 'Enter' && !event.repeat && index_enter >= 0) select(options[index_enter]);
        // Without `preventDefault`, Chrome closes the popup.
        else if (event.key === 'Escape' && query !== '') {
            query = '';
            query_changed();
        } else return;
        event.preventDefault();
    }

    function onkeydown_row(event: KeyboardEvent, index: number) {
        // The menu of the row has its own keys.
        if (event.defaultPrevented || (event.target as HTMLElement).closest('[role=menu]')) return;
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
    {@const { id: list_id, name } = option}
    {@const has_link = is_added(list_id)}
    {@const can_remove = has_link && is_addable(option)}
    {@const is_enter = index === index_enter}
    {@const is_pinned = list_id !== null && pinned_ids().includes(list_id)}
    {@const count =
        option.links_count === null ? '' : option.links_count === 1 ? '1 link' : `${option.links_count} links`}
    {@const action = can_remove ? 'Remove' : list_id === null ? 'New list' : is_move ? 'Move' : 'Add'}
    {@const action_label =
        list_id === null
            ? can_add
                ? `Add to the new list ${name}`
                : `Make the empty list ${name}`
            : `${action} ${can_remove ? 'from' : 'to'} ${name}`}
    {@const tabindex = index === index_tab ? 0 : -1}
    {@const name_class =
        'min-w-0 grow truncate py-3 text-left outline-none after:absolute after:inset-0 after:rounded-box'}
    <!-- The name goes over the full row, and the other buttons lie on top of it. -->
    {#if list_id === null}
        <i class="fa-solid fa-plus w-5 shrink-0 text-center" aria-hidden="true"></i>
        <button
            id="{id}-{index}"
            type="button"
            class={[name_class, 'cursor-pointer']}
            {tabindex}
            aria-label={action_label}
            onclick={({ detail }) => detail < 2 && select(option)}>{name}</button
        >
    {:else}
        <button
            type="button"
            class="relative z-1 -mx-1 flex size-7 shrink-0 items-center justify-center rounded-selector hover:bg-neutral"
            style:color={option.color}
            {tabindex}
            aria-label="Pin {name}"
            aria-pressed={is_pinned}
            title={is_pinned ? 'Unpin' : 'Pin to the top'}
            onclick={({ detail }) => detail < 2 && pin_toggle(list_id, is_pinned)}
        >
            {#if !is_pinned}
                <span class="absolute group-hover/row:invisible group-has-focus-visible/row:invisible">
                    <ListColor color={option.color} />
                </span>
            {/if}
            <i
                class={[
                    'fa-solid fa-thumbtack',
                    !is_pinned && 'invisible rotate-45 group-hover/row:visible group-has-focus-visible/row:visible'
                ]}
                aria-hidden="true"
            ></i>
        </button>
        <a
            id="{id}-{index}"
            class={name_class}
            href="/lili?id={list_id}"
            {tabindex}
            title={name}
            aria-label="Open {name}{is_pinned ? ', pinned' : ''}{has_link ? ', has the link' : ''}{count &&
                `, ${count}`}">{name}</a
        >
    {/if}
    {#if has_link}
        <span class="shrink-0 text-sm">
            <i class="fa-solid fa-circle-check pr-1 text-success" aria-hidden="true"></i>
            Added
        </span>
    {/if}
    {#if is_addable(option) || (list_id === null && onlistmake)}
        <!-- The button takes the place of the number, so that nothing moves. A touch screen has no hover. -->
        {@const is_shown = is_enter || has_buttons || can_remove || list_id === null}
        <span class="pointer-events-none relative flex h-8 w-24 shrink-0 items-center justify-end text-sm">
            {#if !is_shown}
                <span
                    class="text-base-content/70 group-hover/row:invisible group-has-focus-visible/row:invisible [@media(hover:none)]:invisible"
                    >{count}</span
                >
            {/if}
            <button
                type="button"
                class={[
                    'pointer-events-auto btn-row absolute right-0 z-1 hover:bg-neutral',
                    can_remove ? 'w-22' : list_id === null ? 'w-24' : 'w-18',
                    is_enter ? 'bg-neutral' : 'bg-base-300',
                    !is_shown &&
                        'opacity-0 group-hover/row:opacity-100 group-has-focus-visible/row:opacity-100 [@media(hover:none)]:opacity-100'
                ]}
                {tabindex}
                aria-label={action_label}
                onclick={({ detail }) => detail < 2 && select(option)}>{action}</button
            >
        </span>
    {:else}
        <span class="shrink-0 text-sm text-base-content/70">{count}</span>
    {/if}
    {#if list_id !== null || onlistmake}
        <span class="relative z-1 shrink-0">
            <Menu
                label="Actions for {name}"
                groups={groups_of(option, is_pinned)}
                class="btn-ghost size-8 min-h-0 rounded-selector px-0 py-0 text-base-content/70 hover:text-base-content"
                {tabindex}
            />
        </span>
    {/if}
{/snippet}

<div class="flex min-h-0 grow flex-col gap-3">
    <p class="sr-only" role="status">{enter_text}</p>
    <div class="relative -mx-2 flex min-h-0 grow flex-col">
        <!-- Not a stop for the Tab key: the arrow keys scroll it. -->
        <div class={['min-h-0 grow overflow-y-scroll', message && 'scroll-pb-18 pb-18']} tabindex="-1">
            <ul aria-label="Lists">
                {#each options as option, index (option_key(option))}
                    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
                    <li
                        class={[
                            'group/row relative row-inset bg-base-100 has-[[id]:focus-visible]:outline-2 has-[[id]:focus-visible]:-outline-offset-2',
                            index === index_enter
                                ? 'bg-base-300'
                                : 'hover:bg-base-200 has-focus-visible:bg-base-200 has-[[aria-expanded=true]]:bg-base-200',
                            option.id !== null && option.id === id_moving && 'z-1'
                        ]}
                        animate:flip={{ duration: move_ms }}
                        onfocusin={() => (key_tab = option_key(option))}
                        onkeydown={(event) => onkeydown_row(event, index)}
                    >
                        {@render row(option, index)}
                    </li>
                {/each}
            </ul>
            {#if lists.error}
                <!-- Stays in view below the stored lists, also over the space for the message. -->
                <div
                    class={[
                        'sticky z-1 flex flex-col items-start gap-2 bg-base-100 px-2 py-2',
                        message ? '-bottom-18' : 'bottom-0'
                    ]}
                >
                    <ErrorText text={lists.error} />
                    <button type="button" class="btn-row bg-base-200 px-4" onclick={onload}>Load lists again</button>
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
            onpointerdown={() => (is_field_quiet = false)}
            class="input pl-11"
            type="text"
            autocomplete="off"
            spellcheck="false"
            placeholder="Find a list, or type a new name"
            aria-label={can_add ? 'Add to a list' : 'Find a list'}
        />
    </div>
</div>
