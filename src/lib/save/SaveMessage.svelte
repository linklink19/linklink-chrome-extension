<!--
    The result of the last action, over the end of the rows. A result goes away after some seconds. The time stops while
    the pointer or the focus is here. A question and an error have no time limit. The height is the same for each result.
-->
<script lang="ts">
    import ErrorText from '$lib/dialog/ErrorText.svelte';

    interface Button {
        text: string;
        /** Says more than the text, for screen readers. */
        label?: string;
        onclick: () => void;
    }

    interface Props {
        text: string;
        /** The second line. */
        hint?: string;
        /** Takes the place of the texts. */
        error: string;
        /** The answers to the question in the second line. */
        answers?: Button[];
        /** The ways back. */
        buttons: Button[];
        /** The server still works on the result. */
        is_waiting: boolean;
        /** The time is over. */
        onend: () => void;
    }

    let { text, hint = '', error, answers = [], buttons, is_waiting, onend }: Props = $props();

    let button_first = $state<HTMLButtonElement>();
    /** Without a frame. */
    let is_focus_quiet = $state(false);

    /** So that Enter gives the first answer. */
    export function focus(is_quiet: boolean) {
        is_focus_quiet = is_quiet;
        button_first?.focus();
    }
</script>

<div
    role="group"
    aria-label="Last action"
    class="group absolute inset-x-0 bottom-2 z-2 overflow-hidden rounded-box bg-base-300 shadow-lg"
>
    <div class="flex min-h-14 items-center gap-3 px-2 py-1.5">
        {#if error}
            <div class="min-w-0 grow"><ErrorText text={error} /></div>
        {:else}
            <i class="fa-solid fa-check w-5 shrink-0 text-center" aria-hidden="true"></i>
            <span class="flex min-w-0 grow flex-col">
                <span class="truncate" title={text}>{text}</span>
                {#if hint}
                    <span class="truncate text-sm text-base-content/70" title={hint}>{hint}</span>
                {/if}
            </span>
        {/if}
        <span class="flex shrink-0 items-center gap-2">
            {#each answers as { text, label, onclick }, index (text)}
                {#if index === 0}
                    <button
                        bind:this={button_first}
                        type="button"
                        class={['btn-row w-14 bg-neutral font-bold', is_focus_quiet && 'outline-none!']}
                        onblur={() => (is_focus_quiet = false)}
                        aria-label={label}
                        {onclick}>{text}</button
                    >
                {:else}
                    <button type="button" class="btn-row w-14 bg-base-200" aria-label={label} {onclick}>{text}</button>
                {/if}
            {/each}
            {#each buttons as { text, label, onclick } (text)}
                <button
                    type="button"
                    class="btn-row px-3 underline"
                    aria-label={label}
                    onclick={({ detail }) => detail < 2 && onclick()}>{text}</button
                >
            {/each}
        </span>
    </div>
    {#if !error && answers.length === 0}
        <!-- Without motion, the bar is not visible, but the time is the same. -->
        <div
            class={[
                'time-bar absolute inset-x-0 bottom-0 h-1 origin-left bg-main group-focus-within:[animation-play-state:paused] group-hover:[animation-play-state:paused] motion-reduce:invisible',
                is_waiting && '[animation-play-state:paused]'
            ]}
            onanimationend={onend}
        ></div>
    {/if}
</div>
