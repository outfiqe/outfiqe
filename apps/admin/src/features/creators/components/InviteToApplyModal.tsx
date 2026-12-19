import { Button, FormBanner, Input, Modal } from "@outfiqe/design-system";
import { useId, useState } from "react";

import {
  MISSING_HANDLE_MESSAGE,
  MUSE_INVITE_NOTE_MAX_LENGTH,
} from "../constants/museInvite.constants";
import { toInviteErrorMessage, useCreateMuseInvite } from "../hooks/useMuseInvites";
import { LimitedTextarea } from "./LimitedTextarea";

export const InviteToApplyModal = ({ onClose }: { onClose: () => void }) => {
  const handleInputId = useId();
  const [handle, setHandle] = useState("");
  const [note, setNote] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const createInvite = useCreateMuseInvite();

  const submit = () => {
    const trimmedHandle = handle.trim();
    if (trimmedHandle === "") {
      setErrorMessage(MISSING_HANDLE_MESSAGE);
      return;
    }
    const trimmedNote = note.trim();
    createInvite.mutate(
      { handle: trimmedHandle, note: trimmedNote === "" ? undefined : trimmedNote },
      {
        onSuccess: onClose,
        onError: (error) => setErrorMessage(toInviteErrorMessage(error)),
      },
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Invite to apply"
      description="The member gets a notification and can apply as a muse even before they meet the audience requirements. The invitation is valid for 30 days."
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={createInvite.isPending}>
            Cancel
          </Button>
          <Button onClick={submit} isLoading={createInvite.isPending}>
            Send invitation
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {errorMessage && (
          <FormBanner>
            <p>{errorMessage}</p>
          </FormBanner>
        )}
        <div>
          <label
            htmlFor={handleInputId}
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            Member handle
          </label>
          <Input
            id={handleInputId}
            value={handle}
            placeholder="@handle"
            autoFocus
            autoComplete="off"
            onChange={(event) => {
              setHandle(event.target.value);
              setErrorMessage(null);
            }}
          />
        </div>
        <LimitedTextarea
          label="Note (optional)"
          value={note}
          maxLength={MUSE_INVITE_NOTE_MAX_LENGTH}
          errorMessage={null}
          onValueChange={setNote}
        />
      </div>
    </Modal>
  );
};
