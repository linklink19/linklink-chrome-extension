<!-- The icon has the error color. The text does not: small red text has too little contrast on this theme. -->
<script lang="ts">
    let { id, text }: { id?: string; text: string } = $props();
</script>

<p {id} class="flex min-h-5 gap-2 text-sm" role="alert">
    {#if text}
        <!-- As high as one line, so that the icon stays at the first line. -->
        <i class="fa-solid fa-circle-exclamation leading-5 text-error" aria-hidden="true"></i>
        <span class="min-w-0">{text}</span>
    {/if}
</p>
