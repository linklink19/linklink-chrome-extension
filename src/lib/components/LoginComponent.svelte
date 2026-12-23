<script lang="ts">
    import { WEBSITE_URL } from '$lib/constants';
</script>

<div class="flex h-full w-full flex-col items-center justify-center p-4 align-middle">
    <p class="mt-4 mb-4 text-center text-4xl font-bold tracking-normal text-nowrap">Login to start</p>
    <div class="flex gap-2 p-4 py-10">
        <a class="btn h-10 bg-secondary text-secondary-content" href={`${WEBSITE_URL}/login`} target="_blank">
            <p>Login</p>
            <i class="fas fa-chevron-right"></i>
        </a>
        <a class="btn h-10 gap-4 ringed" href={WEBSITE_URL} target="_blank">
            <p>Visit the website</p>
            <i class="fas fa-arrow-up-right-from-square"></i>
        </a>
    </div>

    <h2 class="start-0 p-3 text-3xl font-bold">Extension features</h2>
    <ul class="list-disc text-left text-xl">
        <li>Save links into LinkLinks</li>
        <li>Create new LinkLinks</li>
        <li>Browse existing LinkLinks</li>
        <li>Save all tabs into LinkLinks</li>
    </ul>
</div>
