import { Button, cn } from "@ptl/ui";

/** Compact shadcn-style boolean control for settings and inspector properties. */
export const PropertySwitch = ({
  checked,
  onCheckedChange,
  ariaLabel,
}: {
  readonly checked: boolean;
  readonly onCheckedChange: (checked: boolean) => void;
  readonly ariaLabel: string;
}) => (
  <Button
    type="button"
    role="switch"
    tabIndex={0}
    aria-label={ariaLabel}
    aria-checked={checked}
    variant="outline"
    size="sm"
    className={cn(
      "h-6 w-10 rounded-full p-0.5 transition-colors",
      checked && "border-primary bg-primary hover:bg-primary",
    )}
    onClick={() => onCheckedChange(!checked)}
  >
    <span
      className={cn(
        "size-4 -translate-x-2 rounded-full bg-muted-foreground/60 transition-transform",
        checked && "translate-x-2 bg-primary-foreground",
      )}
    />
  </Button>
);
