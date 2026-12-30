<!-- Also for the first start without a connection: then the check failed, and there is no account to show. -->
<script lang="ts">
    import { onMount } from 'svelte';
    import { error_text } from '$lib/api_request';
    import WebsiteIcon from '$lib/components/WebsiteIcon.svelte';
    import ErrorText from '$lib/dialog/ErrorText.svelte';
    import { WEBSITE_NAME, WEBSITE_URL } from '$lib/constants';
    import { account_check } from './account_check.svelte';

    let error = $state('');

    const check = async () => {
        error = '';
        await account_check().catch((reason) => (error = error_text(reason)));
    };

    onMount(check);
</script>

<div class="flex h-full flex-col items-start gap-6 p-6">
    {#if error}
        <h1 class="text-xl font-bold">LinkLink does not answer</h1>
        <ErrorText text={error} />
        <button type="button" class="btn btn-main" onclick={check}>Try again</button>
    {:else}
        <h1 class="text-xl font-bold">Log in to save websites</h1>
        <p class="leading-relaxed text-base-content/70">
            LinkLink saves the website that you see with one click. Your links go to your inbox, and from there to your
            lists.
        </p>
        <!-- The Chrome Web Store wants this notice before the first use. -->
        <p class="text-sm leading-relaxed text-base-content/70">
            Each time you open this window, it sends the address of your current tab to LinkLink, to show which of your
            lists have it already.
        </p>
        <div class="flex gap-2">
            <a class="btn btn-main" href="{WEBSITE_URL}/login" target="_blank">Log in on {WEBSITE_NAME}</a>
            <a class="btn btn-ghost" href={WEBSITE_URL} target="_blank">See linklink.ink <WebsiteIcon /></a>
        </div>
    {/if}
</div>
