<!--
    The result of the last action, over the end of the rows. A result goes away after some seconds. The time stops while
    the pointer or the focus is here, and while an undo runs. An error stays until the next action.
-->
<script lang="ts">
    import ButtonSpinner from '$lib/dialog/ButtonSpinner.svelte';
    import ErrorText from '$lib/dialog/ErrorText.svelte';

    interface Props {
        text?: string;
        /** Takes the place of the text. */
        error: string;
        /** The undo runs. */
        is_busy: boolean;
        onundo?: () => void;
        /** The time is over. */
        onend: () => void;
    }

    let { text, error, is_busy, onundo, onend }: Props = $props();
</script>

<div class="group absolute inset-x-0 bottom-2 overflow-hidden rounded-box bg-base-300 shadow-lg">
    <div class="flex min-h-12 items-center gap-3 px-2">
        {#if error}
            <div class="min-w-0 grow py-1.5 pl-1"><ErrorText text={error} /></div>
        {:else}
            <i class="fa-solid fa-check w-5 shrink-0 text-center" aria-hidden="true"></i>
            <p class="min-w-0 grow truncate" title={text}>{text}</p>
        {/if}
        {#if onundo}
            <button
                type="button"
                class="btn-row px-5 font-bold underline"
                onclick={({ detail }) => detail < 2 && onundo()}
            >
                Undo
                {#if is_busy}<ButtonSpinner />{/if}
            </button>
        {/if}
    </div>
    {#if !error}
        <!-- Without motion, the bar is not visible, but the time is the same. -->
        <div
            class={[
                'time-bar absolute inset-x-0 bottom-0 h-1 origin-left bg-main group-focus-within:[animation-play-state:paused] group-hover:[animation-play-state:paused] motion-reduce:invisible',
                is_busy && '[animation-play-state:paused]'
            ]}
            onanimationend={onend}
        ></div>
    {/if}
</div>
