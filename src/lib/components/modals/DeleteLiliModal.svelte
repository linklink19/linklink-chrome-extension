<script lang="ts">
    import Modal from '$lib/components/modals/Modal.svelte';
    import { type LiliOutput, LiliService } from '$lib/api/openapi';
    import { reset_to_home } from '$lib/api/navigation';

    interface Props {
        lili: LiliOutput;
        show: boolean;
    }

    let { lili, show = $bindable() }: Props = $props();

    const delete_lili = async () => {
        try {
            await LiliService.liliIdDelete({ id: lili.id });
            reset_to_home();
        } catch {
            alert('Error deleting');
        }
    };
</script>

<Modal bind:showModal={show}>
    {#snippet header()}
        <span class="italic">This action is irreversible.</span>
    {/snippet}
    <div class="flex min-w-[400px] flex-col gap-2">
        <div class="w-full items-center justify-center">Delete <span class="text-[#cb6b88]">{lili.name}</span>?</div>
        <div class="flex gap-4">
            <button onclick={() => (show = false)} class="btn flex-1 ringed hover:inset-ring-gray-400">Cancel</button>
            <button onclick={delete_lili} class="btn flex-1 bg-error text-error-content">Delete</button>
        </div>
    </div>
</Modal>
