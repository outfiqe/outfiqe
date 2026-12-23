import { Drawer } from "@outfiqe/design-system";
import { Menu } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { ADMIN_MENU_TOUR_ANCHOR } from "@/features/product-tour";

import { AdminNavMenuContent } from "./AdminNavMenuContent";
import { useTanStackSidebarNavigation } from "./useTanStackSidebarNavigation";

export const AdminNavMenu = () => {
  const navigation = useTanStackSidebarNavigation();
  const { pathname, navigate } = navigation;
  const [isOpen, setIsOpen] = useState(false);
  const [lastPathname, setLastPathname] = useState(pathname);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);

  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setIsOpen(false);
  }

  useEffect(() => {
    if (wasOpenRef.current && !isOpen) menuButtonRef.current?.focus();
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  const closeMenu = () => setIsOpen(false);
  const navigateAndCloseMenu = (href: string) => {
    closeMenu();
    navigate(href);
  };

  return (
    <>
      <button
        ref={menuButtonRef}
        type="button"
        aria-label="Open menu"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        data-tour-anchor={ADMIN_MENU_TOUR_ANCHOR}
        onClick={() => setIsOpen(true)}
        className="flex size-11 shrink-0 cursor-pointer items-center justify-center self-center rounded-full text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Menu className="size-6" aria-hidden />
      </button>

      <Drawer open={isOpen} onClose={closeMenu} title="Menu" autoFocus>
        <div className="h-full p-3">
          <AdminNavMenuContent navigation={{ ...navigation, navigate: navigateAndCloseMenu }} />
        </div>
      </Drawer>
    </>
  );
};
