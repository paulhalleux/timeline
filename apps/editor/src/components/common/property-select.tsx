import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  cn,
} from "@ptl/ui";
import { Check, ChevronDown } from "lucide-react";

/** Option displayed by the compact property dropdown. */
export interface PropertySelectOption<TValue extends string> {
  readonly value: TValue;
  readonly label: string;
}

/** Shadcn-styled compact select used by inspector and settings property rows. */
export const PropertySelect = <TValue extends string>({
  value,
  options,
  onValueChange,
  ariaLabel,
  className,
}: {
  readonly value: TValue;
  readonly options: readonly PropertySelectOption<TValue>[];
  readonly onValueChange: (value: TValue) => void;
  readonly ariaLabel: string;
  readonly className?: string;
}) => {
  const selected = options.find((option) => option.value === value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            aria-label={ariaLabel}
            className={cn("h-8 w-full justify-between px-2 text-[11px] font-normal", className)}
          >
            <span className="truncate">{selected?.label ?? value}</span>
            <ChevronDown className="size-3 text-muted-foreground" />
          </Button>
        }
      />
      <DropdownMenuContent className="min-w-(--anchor-width)">
        {options.map((option) => (
          <DropdownMenuItem key={option.value} onClick={() => onValueChange(option.value)}>
            <span className="truncate">{option.label}</span>
            {option.value === value ? <Check className="ml-auto" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
