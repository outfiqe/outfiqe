import { Textarea } from "@outfiqe/design-system";
import { useId } from "react";

type LimitedTextareaProps = {
  label: string;
  value: string;
  maxLength: number;
  errorMessage: string | null;
  onValueChange: (value: string) => void;
  hideLabel?: boolean;
  autoFocus?: boolean;
};

export const LimitedTextarea = ({
  label,
  value,
  maxLength,
  errorMessage,
  onValueChange,
  hideLabel = false,
  autoFocus = false,
}: LimitedTextareaProps) => {
  const textareaId = useId();
  const errorId = useId();

  return (
    <div>
      <label
        htmlFor={textareaId}
        className={hideLabel ? "sr-only" : "mb-1.5 block text-sm font-medium text-foreground"}
      >
        {label}
      </label>
      <Textarea
        id={textareaId}
        value={value}
        maxLength={maxLength}
        aria-invalid={errorMessage !== null}
        aria-describedby={errorMessage ? errorId : undefined}
        autoFocus={autoFocus}
        onChange={(event) => onValueChange(event.target.value)}
      />
      <div className="mt-1 flex items-start justify-between gap-2">
        {errorMessage ? (
          <p id={errorId} role="alert" className="text-xs font-medium text-destructive">
            {errorMessage}
          </p>
        ) : (
          <span />
        )}
        <span className="text-xs text-muted-foreground" aria-hidden>
          {value.length}/{maxLength}
        </span>
      </div>
    </div>
  );
};
