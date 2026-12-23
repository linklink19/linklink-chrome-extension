<script lang="ts">
    import '../app.css';
    import type { Snippet } from 'svelte';
    import ProfileComponent from '$lib/components/ProfileComponent.svelte';
    import { account_info_store } from '$lib/stores.svelte';

    interface Props {
        children: Snippet;
    }

    let { children }: Props = $props();
</script>

<div class="relative h-[600px] w-[468px]">
    <div class="max-h-[500px] w-full flex-1">
        {@render children()}
    </div>
    <div class="absolute right-0 bottom-0 left-0 flex max-h-[60px] p-2 text-center text-white backdrop-blur-xl">
        {#if account_info_store.value !== null}
            <ProfileComponent />
        {/if}
    </div>
</div>
