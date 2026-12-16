import { SIGNUP_POLICY_DOCUMENT_TYPES } from "@outfiqe/utils";
import { z } from "zod";

import { apiClient } from "@/lib/apiClient";

const currentPoliciesSchema = z.object({
  versions: z.array(z.object({ id: z.string(), documentType: z.string() })),
});

export type SignupDocument = {
  id: string;
  documentType: (typeof SIGNUP_POLICY_DOCUMENT_TYPES)[number];
};

export const signupDocumentsApi = {
  async listPublished(): Promise<SignupDocument[]> {
    const res = await apiClient.get<unknown>("/policies/current");
    const { versions } = currentPoliciesSchema.parse(res.data);
    return versions.flatMap(({ id, documentType }) => {
      const signupType = SIGNUP_POLICY_DOCUMENT_TYPES.find((type) => type === documentType);
      return signupType ? [{ id, documentType: signupType }] : [];
    });
  },
};
