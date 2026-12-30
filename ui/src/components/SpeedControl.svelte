<script lang="ts">
  let { value, onchange, label = "速度" }: { value: number; onchange: (rate: number) => void; label?: string } = $props();
  const SPEEDS = [0.1, 0.25, 0.5, 1, 1.5, 2, 4];
</script>

<label class="speed-row" title="播放时间尺度(1x 为基准速度)">
  <span>{label}</span>
  <select value={value} onchange={(e) => onchange(Number(e.currentTarget.value))}>
    {#each SPEEDS as s (s)}
      <option value={s}>{s}x</option>
    {/each}
  </select>
</label>

<style>
  .speed-row {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: var(--font-size-caption);
    color: var(--color-muted);
  }

  select {
    min-height: 30px;
    border: var(--stroke-width) solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-body);
    font-family: var(--font-latin);
    font-size: var(--font-size-caption);
    padding: 0 6px;
    cursor: pointer;
  }
</style>
