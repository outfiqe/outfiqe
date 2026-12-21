import { useState } from "react";

import { readPromoDismissed, writePromoDismissed } from "../utils/promoDismissal.utils";

export const useCrmPromoDismissal = (organizationId: string) => {
  const [isDismissed, setIsDismissed] = useState(() => readPromoDismissed(organizationId));

  const dismissPromo = () => {
    writePromoDismissed(organizationId);
    setIsDismissed(true);
  };

  return { isDismissed, dismissPromo };
};
