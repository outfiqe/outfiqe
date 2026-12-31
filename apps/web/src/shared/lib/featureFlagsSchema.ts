import { z } from "zod";

export const myFeatureFlagsSchema = z.object({ enabledKeys: z.array(z.string()) });
