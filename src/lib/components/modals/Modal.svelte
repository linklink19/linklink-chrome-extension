<script lang="ts">
    import type { Snippet } from 'svelte';

    interface Props {
        showModal: boolean;
        header: Snippet;
        children: Snippet;
    }

    let { showModal = $bindable(), header, children }: Props = $props();

    let dialog: HTMLDialogElement;

    $effect(() => {
        if (showModal) dialog.showModal();
        else dialog.close();
    });
</script>

<!-- A click on the backdrop closes the dialog. The Escape key does the same for the keyboard. -->
<dialog
    bind:this={dialog}
    onclose={() => (showModal = false)}
    onclick={(event) => {
        if (event.target === dialog) dialog.close();
    }}
    class="modal bg-black/10 text-white backdrop-blur-[5px]"
>
    <!-- The content is mounted only while the dialog is open, so that each opening starts fresh. -->
    {#if showModal}
        <div class="modal-box w-auto max-w-full border border-gray-400 bg-base-200 px-3 py-3 shadow-xl sm:px-6">
            <div class="flex h-8 items-center justify-between">
                {@render header()}
                <!-- X to close in top right-->
                <button
                    onclick={() => dialog.close()}
                    title="Close"
                    class="flex -translate-x-1 -translate-y-1 items-center transition duration-300 ease-in-out hover:scale-110 sm:translate-x-0.5"
                >
                    <i class="fas fa-circle-xmark text-xl"></i>
                </button>
            </div>
            <hr />
            {@render children()}
        </div>
    {/if}
</dialog>
