import { useId, type InputHTMLAttributes } from "react";

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  label: string;
  multiline?: boolean;
}

const CONTROL_CLASS =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950";

export function TextField({ label, multiline = false, ...props }: TextFieldProps) {
  const id = useId();

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
        {label}
      </label>
      {multiline ? (
        <textarea
          id={id}
          rows={3}
          className={CONTROL_CLASS}
          value={props.value as string | undefined}
          onChange={props.onChange as never}
          placeholder={props.placeholder}
        />
      ) : (
        <input id={id} {...props} className={CONTROL_CLASS} />
      )}
    </div>
  );
}
