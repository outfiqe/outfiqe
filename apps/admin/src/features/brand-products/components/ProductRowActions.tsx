import { Button, Popover, PopoverContent, PopoverTrigger } from "@outfiqe/design-system";
import { MoreHorizontal } from "lucide-react";
import { useState } from "react";

type ProductRowActionsProps = {
  productName: string;
  onEdit?: () => void;
  onAdjustStock?: () => void;
  onEditSizeChart?: () => void;
  onDelete?: () => void;
};

export const ProductRowActions = ({
  productName,
  onEdit,
  onAdjustStock,
  onEditSizeChart,
  onDelete,
}: ProductRowActionsProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuActions = [
    {
      label: "Adjust stock",
      accessibleName: `Adjust stock for ${productName}`,
      run: onAdjustStock,
    },
    { label: "Size chart", accessibleName: `Size chart for ${productName}`, run: onEditSizeChart },
    { label: "Delete", accessibleName: `Delete ${productName}`, run: onDelete },
  ].flatMap(({ run, ...action }) => (run ? [{ ...action, run }] : []));

  return (
    <span className="flex justify-end gap-2">
      {onEdit && (
        <Button variant="outline" size="sm" aria-label={`Edit ${productName}`} onClick={onEdit}>
          Edit
        </Button>
      )}
      {menuActions.length > 0 && (
        <Popover open={isOpen} onOpenChange={setIsOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" aria-label={`More actions for ${productName}`}>
              <MoreHorizontal className="size-4" aria-hidden />
            </Button>
          </PopoverTrigger>
          <PopoverContent aria-label={`Actions for ${productName}`} className="w-44 p-1">
            <ul>
              {menuActions.map(({ label, accessibleName, run }) => (
                <li key={label}>
                  <button
                    type="button"
                    aria-label={accessibleName}
                    onClick={() => {
                      setIsOpen(false);
                      run();
                    }}
                    className="flex w-full cursor-pointer rounded-md px-2.5 py-2 text-left text-sm text-foreground hover:bg-muted focus-visible:bg-muted"
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
      )}
    </span>
  );
};
