<script lang="ts">
    import ListView from '$lib/lists/ListView.svelte';
    import type { PageProps } from './$types';

    let { data }: PageProps = $props();
</script>

<!-- SvelteKit keeps the page when only the id changes, but each list needs a new view. -->
{#key data.lili_id}
    <ListView {...data} />
{/key}
