<!-- The list that LinkLink selected: as a question, or after an automatic save with a way back. -->
<script lang="ts">
    import ButtonSpinner from '$lib/dialog/ButtonSpinner.svelte';

    interface Props {
        list_name: string;
        /** The list does not exist yet. */
        list_is_new?: boolean;
        /** The link is in the list already. */
        is_automatic?: boolean;
        /** "OK" for a question, "Remove" for an automatic save. */
        onselect: () => void;
        is_busy: boolean;
        onrefuse: () => void;
    }

    let { list_name, list_is_new = false, is_automatic = false, onselect, is_busy, onrefuse }: Props = $props();

    let button_ok = $state<HTMLButtonElement>();

    /** So that Enter accepts the suggestion. False if there is no question. */
    export function focus(): boolean {
        button_ok?.focus();
        return button_ok !== undefined;
    }

    const text = $derived(is_automatic ? 'Added automatically' : list_is_new ? 'Suggested new list' : 'Suggested');
    const icon = $derived(is_automatic ? 'fa-circle-check text-success' : 'fa-wand-magic-sparkles');
</script>

<div
    class={[
        'row-inset -mx-2',
        list_is_new ? 'outline-1 -outline-offset-1 outline-neutral outline-dashed' : 'bg-base-200'
    ]}
>
    <i class={['fa-solid w-5 shrink-0 text-center', icon]} aria-hidden="true"></i>
    <span class="mr-3 flex min-w-0 grow flex-col">
        <span class="truncate leading-5" title={list_name}>{list_name}</span>
        <span class="text-xs leading-4 text-base-content/70">{text}</span>
    </span>
    <span class="flex shrink-0 gap-2">
        {#if is_automatic}
            <button
                type="button"
                class="btn-row w-14 bg-base-300"
                aria-label="No, move to inbox"
                title="Move to inbox"
                onclick={onrefuse}>No</button
            >
            <button
                type="button"
                class="btn-row w-28 bg-base-300"
                aria-label="Remove from {list_name}"
                onclick={({ detail }) => detail < 2 && onselect()}
            >
                <i class="fa-solid fa-circle-minus pr-2" aria-hidden="true"></i>
                Remove
                {#if is_busy}<ButtonSpinner />{/if}
            </button>
        {:else}
            <!-- "OK" breaks SV-5 of UISTYLE: the user chose the word. -->
            <button
                bind:this={button_ok}
                type="button"
                class="btn-row w-14 bg-neutral"
                aria-label="OK, add to {list_name}"
                onclick={onselect}
            >
                OK
                {#if is_busy}<ButtonSpinner />{/if}
            </button>
            <button type="button" class="btn-row w-14 bg-base-300" aria-label="No, not {list_name}" onclick={onrefuse}
                >No</button
            >
        {/if}
    </span>
</div>
