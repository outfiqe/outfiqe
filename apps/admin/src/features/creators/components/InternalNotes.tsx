import { Button } from "@outfiqe/design-system";
import {
  formatDateTime,
  MUSE_INTERNAL_NOTE_MAX_LENGTH,
  MUSE_INTERNAL_NOTE_MIN_LENGTH,
} from "@outfiqe/utils";
import { type FormEvent, useState } from "react";

import type { MuseApplicationDetail } from "../api/creatorsSchemas";
import { NOTHING } from "../constants/museApplication.constants";
import { useAddMuseApplicationNote } from "../hooks/useMuseApplicationReview";
import { LimitedTextarea } from "./LimitedTextarea";
import { MuseApplicationSection } from "./MuseApplicationSection";

const EMPTY_NOTE_MESSAGE = "Write a note before adding it.";

const AddNoteForm = ({ applicationId }: { applicationId: string }) => {
  const [body, setBody] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const addNote = useAddMuseApplicationNote(applicationId);

  const submitNote = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedBody = body.trim();
    if (trimmedBody.length < MUSE_INTERNAL_NOTE_MIN_LENGTH) {
      setErrorMessage(EMPTY_NOTE_MESSAGE);
      return;
    }
    addNote.mutate(trimmedBody, { onSuccess: () => setBody("") });
  };

  return (
    <form onSubmit={submitNote} className="space-y-2">
      <LimitedTextarea
        label="Add a note"
        hideLabel
        value={body}
        maxLength={MUSE_INTERNAL_NOTE_MAX_LENGTH}
        errorMessage={errorMessage}
        onValueChange={(nextBody) => {
          setBody(nextBody);
          setErrorMessage(null);
        }}
      />
      <Button type="submit" size="sm" variant="outline" isLoading={addNote.isPending}>
        Add note
      </Button>
    </form>
  );
};

export const InternalNotes = ({
  detail,
  canAddNotes,
}: {
  detail: MuseApplicationDetail;
  canAddNotes: boolean;
}) => {
  const { id, notes } = detail;

  return (
    <MuseApplicationSection title="Internal notes" description="Only staff can see notes.">
      {notes.length === NOTHING && <p className="text-sm text-muted-foreground">No notes yet.</p>}
      <ul className="space-y-3">
        {notes.map((note) => (
          <li key={note.id} className="text-sm">
            <p className="text-xs text-muted-foreground">
              {note.author.name} · {formatDateTime(note.createdAt)}
            </p>
            <p className="mt-0.5 whitespace-pre-wrap text-foreground">{note.body}</p>
          </li>
        ))}
      </ul>
      {canAddNotes && <AddNoteForm applicationId={id} />}
    </MuseApplicationSection>
  );
};
