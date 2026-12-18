import { z } from "zod";

import { EMAILED_CODE_LENGTH } from "#constants/emailed-code.constants.js";

export const emailedCodeSchema = z.string().regex(new RegExp(`^\\d{${EMAILED_CODE_LENGTH}}$`));
