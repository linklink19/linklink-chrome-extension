<script lang="ts">
    import SaveView from '$lib/save/SaveView.svelte';
    import type { PageProps } from './$types';

    let { data }: PageProps = $props();
</script>

<SaveView {...data} />
