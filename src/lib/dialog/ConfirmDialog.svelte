<!-- Asks before something is deleted. An error stays in the dialog, so that the user can try again. -->
<script lang="ts">
    import { error_text } from '$lib/api_request';
    import ButtonSpinner from './ButtonSpinner.svelte';
    import ErrorText from './ErrorText.svelte';

    interface Props {
        is_open: boolean;
        title: string;
        text: string;
        action: string;
        onconfirm: () => Promise<void>;
    }

    let { is_open = $bindable(), title, text, action, onconfirm }: Props = $props();

    const title_id = $props.id();
    let dialog: HTMLDialogElement;
    let is_busy = $state(false);
    let error = $state('');

    $effect(() => {
        if (!is_open) return dialog.close();
        error = '';
        dialog.showModal();
    });

    async function confirm() {
        if (is_busy) return;
        is_busy = true;
        error = '';
        try {
            await onconfirm();
            is_open = false;
        } catch (reason) {
            error = error_text(reason);
        } finally {
            is_busy = false;
        }
    }
</script>

<dialog
    bind:this={dialog}
    class="modal"
    aria-labelledby={title_id}
    onclose={() => (is_open = false)}
    onpointerdown={(event) => {
        if (event.target === dialog) dialog.close();
    }}
>
    <div class="modal-box flex w-[420px] flex-col gap-4 bg-base-100 p-6">
        <h2 id={title_id} class="line-clamp-3 text-lg font-bold wrap-anywhere">{title}</h2>
        <div class="min-h-15 text-sm">
            {#if error}
                <ErrorText text={error} />
            {:else}
                <p class="text-base-content/70">{text}</p>
            {/if}
        </div>
        <div class="flex justify-end gap-2">
            <button type="button" class="btn btn-ghost" onclick={() => dialog.close()}>Cancel</button>
            <button type="button" class="btn btn-error" onclick={confirm}>
                {action}
                {#if is_busy}<ButtonSpinner />{/if}
            </button>
        </div>
    </div>
</dialog>
