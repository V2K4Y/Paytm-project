"use client";

export const TextInput = ({
  placeholder,
  onChange,
  label,
  value,
  type = "text",
  name,
  id,
  error,
  hint,
  autoComplete,
  inputMode,
  required,
  maxLength,
  disabled,
}: {
  placeholder?: string;
  onChange: (_value: string) => void;
  label: string;
  value?: string;
  type?: string;
  name?: string;
  id?: string;
  error?: string;
  hint?: string;
  autoComplete?: string;
  inputMode?: "text" | "numeric" | "decimal" | "tel" | "email";
  required?: boolean;
  maxLength?: number;
  disabled?: boolean;
}) => {
  const inputId = id || name || label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-ink-900">
        {label}
      </label>
      <input
        id={inputId}
        name={name}
        type={type}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        inputMode={inputMode}
        required={required}
        maxLength={maxLength}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value)}
        className={`h-11 w-full rounded-xl border bg-white px-3 text-sm text-ink-950 outline-none transition placeholder:text-ink-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-100 disabled:bg-ink-100 ${error ? "border-rose-400" : "border-ink-200"}`}
      />
      {error ? (
        <p id={`${inputId}-error`} className="text-sm text-rose-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="text-xs text-ink-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
};
