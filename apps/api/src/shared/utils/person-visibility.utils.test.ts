import { describe, expect, it } from "vitest";

import { AccountStatus } from "#generated/prisma/enums.js";

import {
  isPubliclyVisiblePerson,
  toShownPerson,
  visiblePersonSql,
} from "./person-visibility.utils.js";

const personWith = (accountStatus: AccountStatus) => ({
  id: "person-1",
  name: "Asha Rai",
  handle: "asha",
  avatarUrl: "https://example.com/asha.jpg",
  accountStatus,
});

const HIDDEN_STATUSES = Object.values(AccountStatus).filter(
  (accountStatus) => accountStatus !== AccountStatus.ACTIVE,
);

describe("isPubliclyVisiblePerson", () => {
  it("shows an active account", () => {
    expect(isPubliclyVisiblePerson(personWith(AccountStatus.ACTIVE))).toBe(true);
  });

  it.each(HIDDEN_STATUSES)("hides a %s account", (accountStatus) => {
    expect(isPubliclyVisiblePerson(personWith(accountStatus))).toBe(false);
  });
});

describe("toShownPerson", () => {
  it("keeps only the public fields of an active account", () => {
    expect(toShownPerson(personWith(AccountStatus.ACTIVE))).toEqual({
      id: "person-1",
      name: "Asha Rai",
      handle: "asha",
      avatarUrl: "https://example.com/asha.jpg",
    });
  });

  it.each(HIDDEN_STATUSES)("replaces the identity of a %s account", (accountStatus) => {
    expect(toShownPerson(personWith(accountStatus), "someone-else")).toEqual({
      id: "person-1",
      name: "Deactivated account",
      handle: null,
      avatarUrl: null,
    });
  });

  it("leaves a person's own view of themselves unchanged", () => {
    expect(toShownPerson(personWith(AccountStatus.SUSPENDED), "person-1").name).toBe("Asha Rai");
  });
});

describe("visiblePersonSql", () => {
  it("compares the given users alias with the active status", () => {
    expect(visiblePersonSql("u").sql).toBe("u.account_status = 'ACTIVE'");
  });
});
