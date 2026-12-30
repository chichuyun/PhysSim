<script lang="ts">
  let { size = 22 }: { size?: number } = $props();
</script>

<svg
  class="arrow-icon"
  width={size}
  height={Math.round(size * 0.62)}
  viewBox="0 0 28 18"
  fill="none"
  aria-hidden="true"
>
  <path d="M2.5 9H24.5" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" />
  <path d="M17.5 2.5L24.5 9L17.5 15.5" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" />
</svg>

<style>
  .arrow-icon {
    display: block;
    flex: 0 0 auto;
  }
</style>