import { BACK_LINK_CLASS_NAME, BackLinkLabel } from "@outfiqe/design-system";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import type { MouseEvent, ReactNode } from "react";

const PRIMARY_MOUSE_BUTTON = 0;

const isPlainClick = ({ button, metaKey, ctrlKey, shiftKey, altKey }: MouseEvent): boolean =>
  button === PRIMARY_MOUSE_BUTTON && !metaKey && !ctrlKey && !shiftKey && !altKey;

export const BackLink = ({
  to,
  params,
  children,
}: {
  to: string;
  params?: Record<string, string>;
  children: ReactNode;
}) => {
  const { history } = useRouter();
  const openedFromPath = useRouterState({
    select: ({ location }) => location.state.openedFromPath,
  });

  const returnToListAsItWas = (event: MouseEvent) => {
    if (openedFromPath !== to || !isPlainClick(event)) return;
    event.preventDefault();
    history.back();
  };

  return (
    <Link to={to} params={params} onClick={returnToListAsItWas} className={BACK_LINK_CLASS_NAME}>
      <BackLinkLabel>{children}</BackLinkLabel>
    </Link>
  );
};
