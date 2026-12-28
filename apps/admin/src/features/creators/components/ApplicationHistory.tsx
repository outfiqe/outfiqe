import { formatDateTime } from "@outfiqe/utils";
import { Link } from "@tanstack/react-router";

import type { MuseApplicationDetail } from "../api/creatorsSchemas";
import {
  MUSE_APPLICATION_STATUS_DESCRIPTION,
  NOTHING,
} from "../constants/museApplication.constants";
import { toHistoryEventLabel } from "../utils/museApplication.utils";
import { MuseApplicationSection } from "./MuseApplicationSection";

const APPLICANT_ACTOR_LABEL = "Applicant";

export const ApplicationHistory = ({ detail }: { detail: MuseApplicationDetail }) => {
  const { events, previousApplications } = detail;

  return (
    <>
      <MuseApplicationSection title="History">
        <ol className="space-y-2 text-sm">
          {events.map((event) => (
            <li key={event.id} className="text-foreground">
              <span className="font-medium">{toHistoryEventLabel(event)}</span>
              <span className="text-muted-foreground">
                {" "}
                · {event.actor?.name ?? APPLICANT_ACTOR_LABEL} · {formatDateTime(event.createdAt)}
              </span>
              {event.note && (
                <p className="mt-0.5 whitespace-pre-wrap text-muted-foreground">{event.note}</p>
              )}
            </li>
          ))}
        </ol>
      </MuseApplicationSection>

      <MuseApplicationSection title="Previous applications">
        {previousApplications.length === NOTHING && (
          <p className="text-sm text-muted-foreground">This is their first application.</p>
        )}
        <ul className="space-y-1 text-sm">
          {previousApplications.map((previousApplication) => (
            <li key={previousApplication.id}>
              <Link
                to="/creators/$applicationId"
                params={{ applicationId: previousApplication.id }}
                className="text-primary-strong underline underline-offset-2"
              >
                {MUSE_APPLICATION_STATUS_DESCRIPTION[previousApplication.status].label} · submitted{" "}
                {formatDateTime(previousApplication.submittedAt)}
              </Link>
            </li>
          ))}
        </ul>
      </MuseApplicationSection>
    </>
  );
};
