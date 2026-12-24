<!-- The icon has the error color. The text does not: small red text has too little contrast on this theme. -->
<script lang="ts">
    let { id, text }: { id?: string; text: string } = $props();
</script>

<p {id} class="min-h-5 text-sm" role="alert">
    {#if text}<i class="fa-solid fa-circle-exclamation pr-1 text-error" aria-hidden="true"></i>{text}{/if}
</p>
