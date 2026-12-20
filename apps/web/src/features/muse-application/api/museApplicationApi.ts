import { apiClient } from "@/shared/lib/apiClient";

import {
  type CreateMuseApplicationBody,
  type MuseApplication,
  museApplicationSchema,
  type MuseEligibility,
  museEligibilitySchema,
  type MyMuseApplicationState,
  myMuseApplicationStateSchema,
  type UpdateMuseApplicationBody,
} from "./museApplicationSchemas";

const MUSE_APPLICATIONS_PATH = "/muse-applications";
const MY_APPLICATION_PATH = `${MUSE_APPLICATIONS_PATH}/me`;
const ELIGIBILITY_PATH = `${MUSE_APPLICATIONS_PATH}/eligibility`;

export const museApplicationApi = {
  async getMine(): Promise<MyMuseApplicationState> {
    const res = await apiClient.get<MyMuseApplicationState>(MY_APPLICATION_PATH);
    return myMuseApplicationStateSchema.parse(res.data);
  },

  async getEligibility(): Promise<MuseEligibility> {
    const res = await apiClient.get<MuseEligibility>(ELIGIBILITY_PATH);
    return museEligibilitySchema.parse(res.data);
  },

  async submit(body: CreateMuseApplicationBody): Promise<MuseApplication> {
    const res = await apiClient.post<MuseApplication>(MUSE_APPLICATIONS_PATH, body);
    return museApplicationSchema.parse(res.data);
  },

  async update(body: UpdateMuseApplicationBody): Promise<MuseApplication> {
    const res = await apiClient.patch<MuseApplication>(MY_APPLICATION_PATH, body);
    return museApplicationSchema.parse(res.data);
  },

  async withdraw(): Promise<MuseApplication> {
    const res = await apiClient.post<MuseApplication>(`${MY_APPLICATION_PATH}/withdraw`);
    return museApplicationSchema.parse(res.data);
  },
};
