import type { Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { validated } from "#middlewares/validate.js";

import type {
  CreateAreaBody,
  ListCitiesQuery,
  ListLocationsQuery,
  LocationIdParam,
  SearchLocationsQuery,
  SearchManagedLocationsQuery,
  UpdateLocationBody,
} from "./location.schemas.js";
import { locationService } from "./location.service.js";

export const locationController = {
  async search(_req: Request, res: Response) {
    const query = validated.query<SearchLocationsQuery>(res);
    const locations = await locationService.search(query);
    sendSuccess(res, { locations }, "Matching locations.");
  },

  async searchIncludingInactive(_req: Request, res: Response) {
    const query = validated.query<SearchManagedLocationsQuery>(res);
    const locations = await locationService.searchIncludingInactive(query);
    sendSuccess(res, { locations }, "Matching locations.");
  },

  async listChildren(_req: Request, res: Response) {
    const query = validated.query<ListLocationsQuery>(res);
    const locations = await locationService.listChildren(query);
    sendSuccess(res, { locations }, "Locations.");
  },

  async listCities(_req: Request, res: Response) {
    const query = validated.query<ListCitiesQuery>(res);
    const cities = await locationService.listCities(query);
    sendSuccess(res, { cities }, "Cities.");
  },

  async listChildrenIncludingInactive(_req: Request, res: Response) {
    const query = validated.query<ListLocationsQuery>(res);
    const locations = await locationService.listChildren(query, { includeInactive: true });
    sendSuccess(res, { locations }, "Locations.");
  },

  async getById(_req: Request, res: Response) {
    const { locationId } = validated.params<LocationIdParam>(res);
    const location = await locationService.getById(locationId);
    sendSuccess(res, location, "Location.");
  },

  async createArea(_req: Request, res: Response) {
    const body = validated.body<CreateAreaBody>(res);
    const area = await locationService.createArea(body);
    sendSuccess(res, area, "Area created.", HTTP_STATUS.CREATED);
  },

  async update(_req: Request, res: Response) {
    const { locationId } = validated.params<LocationIdParam>(res);
    const body = validated.body<UpdateLocationBody>(res);
    const location = await locationService.updateLocation(locationId, body);
    sendSuccess(res, location, "Location updated.");
  },
};
