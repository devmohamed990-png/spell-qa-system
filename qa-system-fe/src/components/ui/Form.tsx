import {
  createContext,
  forwardRef,
  useContext,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from './cn';

interface FieldCtx {
  id: string;
  describedBy?: string;
  invalid: boolean;
  required?: boolean;
}
const FieldContext = createContext<FieldCtx | null>(null);

export interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  className?: string;
  /** Visually hide the label (it stays for screen readers). */
  hideLabel?: boolean;
  children: ReactNode;
}
/** Label + control + hint/error. Inputs inside pick up id, aria-describedby and aria-invalid automatically. */
export function Field({ label, hint, error, required, className, hideLabel, children }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const describedBy = [hintId, errId].filter(Boolean).join(' ') || undefined;
  return (
    <FieldContext.Provider value={{ id, describedBy, invalid: !!error, required }}>
      <div className={cn('flex flex-col gap-1.5', className)}>
        <label htmlFor={id} className={cn('text-[13px] font-medium text-fg', hideLabel && 'sr-only')}>
          {label}
          {required && (
            <span className="ms-0.5 text-danger" aria-hidden>
              *
            </span>
          )}
        </label>
        {children}
        {hint && !error && (
          <p id={hintId} className="text-xs text-fg-subtle">
            {hint}
          </p>
        )}
        {error && (
          <p id={errId} role="alert" className="text-xs font-medium text-danger-ink">
            {error}
          </p>
        )}
      </div>
    </FieldContext.Provider>
  );
}

function useFieldProps(invalidProp?: boolean) {
  const f = useContext(FieldContext);
  return {
    id: f?.id,
    'aria-describedby': f?.describedBy,
    'aria-invalid': invalidProp || f?.invalid || undefined,
    'aria-required': f?.required || undefined,
  };
}

const control =
  'w-full rounded-lg border bg-surface text-sm text-fg shadow-xs placeholder:text-fg-subtle/80 transition-[border-color,box-shadow] duration-150 hover:border-fg-subtle/50 focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-sunken disabled:text-fg-subtle aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/15';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
  startAdornment?: ReactNode;
}
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ className, invalid, startAdornment, ...rest }, ref) {
  const fp = useFieldProps(invalid);
  const input = (
    <input
      ref={ref}
      {...fp}
      className={cn(control, 'h-9 border-line-strong px-3', startAdornment && 'ps-9', className)}
      {...rest}
    />
  );
  if (!startAdornment) return input;
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-fg-subtle [&_svg]:size-4">{startAdornment}</span>
      {input}
    </div>
  );
});

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean;
}
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ className, invalid, children, ...rest }, ref) {
  const fp = useFieldProps(invalid);
  return (
    <div className="relative">
      <select ref={ref} {...fp} className={cn(control, 'h-9 appearance-none border-line-strong ps-3 pe-9', className)} {...rest}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
    </div>
  );
});

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ className, invalid, rows = 3, ...rest }, ref) {
  const fp = useFieldProps(invalid);
  return <textarea ref={ref} rows={rows} {...fp} className={cn(control, 'border-line-strong px-3 py-2 leading-6', className)} {...rest} />;
});

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
  description?: ReactNode;
}
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox({ label, description, className, id, ...rest }, ref) {
  const auto = useId();
  const cid = id ?? auto;
  return (
    <div className={cn('flex items-start gap-3', className)}>
      <span className="relative mt-0.5 flex size-4 shrink-0 items-center justify-center">
        <input
          ref={ref}
          id={cid}
          type="checkbox"
          className="peer size-4 cursor-pointer appearance-none rounded-[5px] border border-line-strong bg-surface shadow-xs transition-colors checked:border-brand checked:bg-brand disabled:cursor-not-allowed disabled:opacity-50"
          {...rest}
        />
        <Check className="pointer-events-none absolute size-3 text-brand-on opacity-0 peer-checked:opacity-100" strokeWidth={3} aria-hidden />
      </span>
      <label htmlFor={cid} className="cursor-pointer text-sm leading-5 text-fg">
        {label}
        {description && <span className="mt-0.5 block text-xs text-fg-subtle">{description}</span>}
      </label>
    </div>
  );
});

export interface RadioCardOption<V extends string = string> {
  value: V;
  label: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
}
export interface RadioCardsProps<V extends string = string> {
  name: string;
  legend: ReactNode;
  value: V;
  onChange: (v: V) => void;
  options: RadioCardOption<V>[];
  columns?: 1 | 2 | 3;
  className?: string;
}
export function RadioCards<V extends string = string>({ name, legend, value, onChange, options, columns = 2, className }: RadioCardsProps<V>) {
  const cols = columns === 1 ? 'sm:grid-cols-1' : columns === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2';
  return (
    <fieldset className={className}>
      <legend className="mb-1.5 text-[13px] font-medium text-fg">{legend}</legend>
      <div className={cn('grid gap-3', cols)} role="radiogroup">
        {options.map((o) => {
          const checked = o.value === value;
          return (
            <label
              key={o.value}
              className={cn(
                'relative flex cursor-pointer items-start gap-3 rounded-xl border bg-surface p-4 shadow-xs transition-[border-color,box-shadow,background-color] duration-150 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-brand/20',
                checked ? 'border-brand bg-brand-soft ring-1 ring-brand' : 'border-line hover:border-line-strong',
                o.disabled && 'cursor-not-allowed opacity-50',
              )}
            >
              <input
                type="radio"
                name={name}
                value={o.value}
                checked={checked}
                disabled={o.disabled}
                onChange={() => onChange(o.value)}
                className="sr-only"
              />
              {o.icon && <span className="mt-0.5 text-brand-ink [&_svg]:size-5">{o.icon}</span>}
              <span className="min-w-0">
                <span className="block text-sm font-medium text-fg">{o.label}</span>
                {o.description && <span className="mt-0.5 block text-xs text-fg-subtle">{o.description}</span>}
              </span>
              {checked && <Check className="ms-auto size-4 shrink-0 text-brand-ink" aria-hidden />}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
