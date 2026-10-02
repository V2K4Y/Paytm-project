"use client";

export const Select = ({
  options,
  onSelect,
  label,
  value,
  id,
}: {
  onSelect: (_value: string) => void;
  options: {
    key: string;
    value: string;
  }[];
  label?: string;
  value?: string;
  id?: string;
}) => {
  const selectId = id || "bank";
  return (
    <div className="flex flex-col gap-1.5">
      {label ? (
        <label htmlFor={selectId} className="text-sm font-medium text-ink-900">
          {label}
        </label>
      ) : null}
      <select
        id={selectId}
        value={value}
        onChange={(e) => {
          onSelect(e.target.value);
        }}
        className="h-11 w-full rounded-xl border border-ink-200 bg-white px-3 text-sm text-ink-950 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
      >
        {options.map((option) => (
          <option key={option.key} value={option.key}>
            {option.value}
          </option>
        ))}
      </select>
    </div>
  );
};
