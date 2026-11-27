// Preset chips plus a custom number box, for goals and limits.
export default function NumberChoice({ id, label, unit, value, onChange, presets, min, max }) {
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div role="group" aria-label={`${label} presets`} className="mb-2 flex flex-wrap gap-2">
        {presets.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={Number(value) === p}
            onClick={() => onChange(p)}
            className={`rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
              Number(value) === p ? 'border-accent bg-accent-strong text-white' : 'border-line bg-surface text-soft hover:bg-surface-2'
            }`}
          >
            {p} {unit}
          </button>
        ))}
      </div>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        className="input"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
      />
    </div>
  );
}
