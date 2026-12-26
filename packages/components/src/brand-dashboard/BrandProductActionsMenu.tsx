import { cn, Popover, PopoverContent, PopoverTrigger } from "@outfiqe/design-system";
import { Boxes, MoreVertical, Pencil, Ruler, Tag, Trash2 } from "lucide-react";
import { useState } from "react";

export type BrandProductActions = {
  onEdit?: () => void;
  onManageStock?: () => void;
  onManageDiscount?: () => void;
  onEditSizeChart?: () => void;
  onDelete?: () => void;
};

type BrandProductActionsMenuProps = BrandProductActions & {
  productName: string;
  className?: string;
};

const NO_ACTIONS = 0;

export const BrandProductActionsMenu = ({
  productName,
  onEdit,
  onManageStock,
  onManageDiscount,
  onEditSizeChart,
  onDelete,
  className,
}: BrandProductActionsMenuProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuActions = [
    { label: "Edit", icon: Pencil, run: onEdit },
    { label: "Manage stock", icon: Boxes, run: onManageStock },
    { label: "Sale price", icon: Tag, run: onManageDiscount },
    { label: "Size chart", icon: Ruler, run: onEditSizeChart },
    { label: "Delete", icon: Trash2, run: onDelete, isDestructive: true },
  ].flatMap(({ run, ...menuAction }) => (run ? [{ ...menuAction, run }] : []));

  if (menuActions.length === NO_ACTIONS) return null;

  return (
    <div className={cn("z-10", className)}>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`Product options for ${productName}`}
            aria-haspopup="menu"
            className="flex size-8 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white transition-colors hover:bg-black/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <MoreVertical className="size-4" aria-hidden />
          </button>
        </PopoverTrigger>

        <PopoverContent role="menu" sideOffset={6} className="w-40 overflow-hidden rounded-xl py-1">
          {menuActions.map(({ label, icon: ActionIcon, run, isDestructive }) => (
            <button
              key={label}
              type="button"
              role="menuitem"
              onClick={() => {
                setIsOpen(false);
                run();
              }}
              className={cn(
                "flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm outline-none",
                isDestructive
                  ? "text-destructive hover:bg-destructive/10 focus-visible:bg-destructive/10"
                  : "text-foreground hover:bg-muted focus-visible:bg-muted",
              )}
            >
              <ActionIcon className="size-3.5" aria-hidden />
              {label}
            </button>
          ))}
        </PopoverContent>
      </Popover>
    </div>
  );
};
