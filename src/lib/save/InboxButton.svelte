<!-- Adds the page to the inbox and removes it again, in the same place. The width is fixed, so that no state moves the title. -->
<script lang="ts">
    import { untrack } from 'svelte';

    interface Props {
        is_in_inbox: boolean;
        /** The link is in a list, so the button takes it out of there. */
        is_in_list: boolean;
        is_busy: boolean;
        onadd: () => void;
        onremove: () => void;
    }

    let { is_in_inbox, is_in_list, is_busy, onadd, onremove }: Props = $props();

    /** The second click of a double click, or a click that was on its way when the button changed, removes nothing. */
    const REMOVE_GUARD_MS = 500;

    let button: HTMLButtonElement;
    let is_pointer_over = $state(false);
    let has_key_focus = $state(false);
    /** The popup set the focus, so the user does not need to see it. */
    let is_focus_quiet = $state(false);
    /** The button shows its new state first, and only the next hover or focus shows what a click does. */
    let is_changed = $state(false);
    let remove_from_ms = 0;

    const action = $derived(is_in_inbox ? 'Remove from inbox' : is_in_list ? 'Move to inbox' : 'Save to inbox');
    const is_remove_shown = $derived(is_in_inbox && !is_changed && (is_pointer_over || has_key_focus));
    const text = $derived(is_remove_shown ? 'Remove' : is_in_inbox ? 'In your inbox' : action);

    $effect.pre(() => {
        if (is_in_inbox) remove_from_ms = performance.now() + REMOVE_GUARD_MS;
        untrack(() => (is_changed = true));
    });

    /** Enter works, but no frame shows until the user comes back with the keyboard. */
    export function focus_quietly() {
        is_focus_quiet = true;
        button.focus();
    }

    export const has_focus = () => document.activeElement === button;

    function onclick(event: MouseEvent) {
        if (event.detail > 1) return;
        if (!is_in_inbox) onadd();
        else if (performance.now() > remove_from_ms) onremove();
    }
</script>

<button
    bind:this={button}
    type="button"
    class={[
        'btn min-h-10 w-44 shrink-0 px-0 py-0',
        is_in_inbox || is_in_list ? 'border-transparent bg-base-200 hover:bg-neutral' : 'btn-main',
        is_focus_quiet && 'outline-none!'
    ]}
    aria-label={action}
    {onclick}
    onkeydown={(event) => event.key === 'Enter' && event.repeat && event.preventDefault()}
    onpointerenter={() => {
        is_pointer_over = true;
        is_changed = false;
    }}
    onpointerleave={() => {
        is_pointer_over = false;
        is_changed = false;
    }}
    onfocus={() => {
        has_key_focus = !is_focus_quiet && button.matches(':focus-visible');
        if (has_key_focus) is_changed = false;
    }}
    onblur={() => {
        has_key_focus = false;
        is_focus_quiet = false;
    }}
>
    <!--
        The icon goes away at the same time as the spinner comes. It gets no pointer events, because Chrome sends a new
        `pointerenter` when the icon under the pointer changes.
    -->
    <span class="pointer-events-none relative flex w-5 justify-center" aria-hidden="true">
        <i
            class={[
                'fa-solid',
                is_remove_shown ? 'fa-circle-minus' : is_in_inbox ? 'fa-circle-check text-success' : 'fa-inbox',
                is_busy && 'appear-late [animation-direction:reverse]'
            ]}
        ></i>
        {#if is_busy}
            <span class="appear-late absolute loading loading-sm loading-spinner"></span>
        {/if}
    </span>
    {text}
</button>
