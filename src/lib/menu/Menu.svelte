<!-- A button with a menu of actions. The popover is in the top layer, so that no row or dialog covers it. -->
<script lang="ts">
    import type { ClassValue } from 'svelte/elements';
    import { tick } from 'svelte';
    import WebsiteIcon from '$lib/components/WebsiteIcon.svelte';
    import type { MenuGroup, MenuItem } from './menu';

    interface Props {
        label: string;
        groups: MenuGroup[];
        class?: ClassValue;
        tabindex?: number;
        /** The icon of the button. */
        icon?: string;
    }

    let { label, groups, class: class_extra, tabindex, icon = 'fa-ellipsis-vertical' }: Props = $props();

    const GAP_PX = 4;
    const menu_id = $props.id();
    let trigger: HTMLButtonElement;
    let menu: HTMLUListElement;
    let is_open = $state(false);
    /** The items at the opening. They do not change after that, so that no click hits a different one. */
    let groups_open = $state.raw<MenuGroup[]>([]);
    let position = $state('');

    const buttons = () => [...menu.querySelectorAll<HTMLButtonElement>('[role=menuitem]')];

    function position_set() {
        const { top, bottom, right } = trigger.getBoundingClientRect();
        const top_below = bottom + GAP_PX;
        const top_above = top - GAP_PX - menu.offsetHeight;
        const top_lowest = window.innerHeight - GAP_PX - menu.offsetHeight;
        // On a low screen with no space on either side, the menu covers its button.
        const top_free = top_below <= top_lowest ? top_below : top_above >= GAP_PX ? top_above : top_lowest;
        const vertical = `top: ${Math.max(top_free, GAP_PX)}px`;
        position = `${vertical}; right: ${document.documentElement.clientWidth - right}px`;
    }

    async function ontoggle(event: ToggleEvent) {
        is_open = event.newState === 'open';
        groups_open = groups;
        position = '';
        if (!is_open) return;
        await tick();
        position_set();
        // The menu is invisible until it has its position, and the browser does not focus invisible elements.
        await tick();
        buttons()[0]?.focus({ preventScroll: true });
    }

    function onkeydown(event: KeyboardEvent) {
        const items = buttons();
        const index = items.indexOf(document.activeElement as HTMLButtonElement);
        const index_next = {
            ArrowDown: (index + 1) % items.length,
            ArrowUp: (index - 1 + items.length) % items.length,
            Home: 0,
            End: items.length - 1
        }[event.key];
        if (event.key === 'Tab') menu.hidePopover();
        if (index_next === undefined) return;
        event.preventDefault();
        items[index_next].focus();
    }

    function select(item: MenuItem) {
        if (item.is_disabled) return;
        menu.hidePopover();
        item.onselect();
    }
</script>

<!-- The menu has a fixed place on the screen, so it does not follow the page. -->
<svelte:window onscrollcapture={() => is_open && menu.hidePopover()} onresize={() => is_open && menu.hidePopover()} />

<button
    bind:this={trigger}
    type="button"
    {tabindex}
    class={['btn btn-square', class_extra]}
    aria-label={label}
    title={label}
    aria-haspopup="menu"
    aria-expanded={is_open}
    popovertarget={menu_id}
    onkeydown={(event) => {
        if (event.key !== 'ArrowDown') return;
        event.preventDefault();
        menu.showPopover();
    }}
>
    <i class={['fa-solid', icon]} aria-hidden="true"></i>
</button>

<ul
    bind:this={menu}
    id={menu_id}
    popover="auto"
    role="menu"
    aria-label={label}
    class={[
        'fixed inset-auto m-0 max-h-[calc(100dvh-1rem)] w-64 overflow-y-auto rounded-box border bg-base-200 p-2 text-base-content shadow-xl',
        position === '' && 'invisible'
    ]}
    style={position}
    {ontoggle}
    {onkeydown}
>
    <!-- Only while it is open, because each row of a long view can have a menu. -->
    {#if is_open}
        {#each groups_open as group, index (index)}
            {#if index > 0}
                <li role="separator" class="my-2 border-t"></li>
            {/if}
            {#if group.title}
                <li role="presentation" class="px-3 py-1 text-xs text-base-content/70">{group.title}</li>
            {/if}
            <!-- The pointer moves the focus, so that only one item is marked. -->
            {#each group.items as item (item.label)}
                <li role="none">
                    <button
                        type="button"
                        role="menuitem"
                        tabindex="-1"
                        aria-disabled={item.is_disabled}
                        class={[
                            'flex min-h-10 w-full items-center gap-3 rounded-field px-3 py-1 text-left text-sm outline-none focus:bg-base-300 pointer-coarse:min-h-11',
                            item.is_disabled && 'cursor-not-allowed!'
                        ]}
                        onclick={() => select(item)}
                        onpointermove={({ currentTarget }) => currentTarget.focus({ preventScroll: true })}
                    >
                        {#if item.icon === null}
                            <WebsiteIcon />
                        {:else}
                            <i
                                class={[
                                    'w-5 text-center',
                                    item.icon,
                                    item.is_disabled && 'opacity-50',
                                    item.is_destructive && 'text-error'
                                ]}
                                aria-hidden="true"
                            ></i>
                        {/if}
                        <span class="flex flex-col">
                            <span class:opacity-50={item.is_disabled}>{item.label}</span>
                            {#if item.hint}
                                <span class="text-xs text-base-content/70">{item.hint}</span>
                            {/if}
                        </span>
                    </button>
                </li>
            {/each}
        {/each}
    {/if}
</ul>
