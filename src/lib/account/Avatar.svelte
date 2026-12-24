<script lang="ts">
    import type { AccountInfo } from '$lib/api/openapi';

    let { account }: { account: AccountInfo } = $props();

    let has_error = $state(false);
    const initials = $derived(
        account.name
            .split(' ')
            .slice(0, 2)
            .map((word) => word.slice(0, 1))
            .join('')
    );
</script>

<span class="flex size-8 items-center justify-center overflow-hidden rounded-full bg-base-200 text-xs uppercase">
    {#if account.profile_picture_url && !has_error}
        <img
            src={account.profile_picture_url}
            alt=""
            class="size-8"
            referrerpolicy="no-referrer"
            onerror={() => (has_error = true)}
        />
    {:else}
        {initials}
    {/if}
</span>
