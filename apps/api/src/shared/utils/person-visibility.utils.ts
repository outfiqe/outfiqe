import {
  DEACTIVATED_PERSON_NAME,
  VISIBLE_PERSON_WHERE,
} from "#constants/person-visibility.constants.js";
import { Prisma } from "#generated/prisma/client.js";
import type { AccountStatus } from "#generated/prisma/enums.js";

type PersonRow = {
  id: string;
  name: string;
  handle: string;
  avatarUrl: string | null;
  accountStatus: AccountStatus;
};

export type ShownPerson = {
  id: string;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
};

export const isPubliclyVisiblePerson = ({
  accountStatus,
}: {
  accountStatus: AccountStatus;
}): boolean => accountStatus === VISIBLE_PERSON_WHERE.accountStatus;

export const visiblePersonSql = (usersTableAlias: string): Prisma.Sql =>
  Prisma.sql`${Prisma.raw(`${usersTableAlias}.account_status`)} = ${Prisma.raw(`'${VISIBLE_PERSON_WHERE.accountStatus}'`)}`;

export const toDeactivatedPerson = (id: string): ShownPerson => ({
  id,
  name: DEACTIVATED_PERSON_NAME,
  handle: null,
  avatarUrl: null,
});

export const toShownPerson = (person: PersonRow, viewerId: string | null = null): ShownPerson => {
  const { id, name, handle, avatarUrl } = person;
  if (id !== viewerId && !isPubliclyVisiblePerson(person)) return toDeactivatedPerson(id);
  return { id, name, handle, avatarUrl };
};
