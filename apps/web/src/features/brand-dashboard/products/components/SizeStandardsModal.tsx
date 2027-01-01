"use client";

import type { SizeStandard } from "@outfiqe/client";
import { BrandSizeStandardCard, BrandSizeStandardEditor } from "@outfiqe/components";
import { Button, Modal, Skeleton, toast } from "@outfiqe/design-system";
import { useArchiveSizeStandard } from "@outfiqe/hooks";
import { Plus } from "lucide-react";
import { useState } from "react";

import { getErrorMessage } from "@/shared/lib/errorMessages";

import { sizeStandardsApi } from "../api/sizeStandardsApi";
import { useSizeStandards } from "../hooks/useSizeStandards";

const LOADING_ROW_COUNT = 2;

type EditorState =
  { mode: "closed" } | { mode: "create" } | { mode: "edit"; standard: SizeStandard };

type SizeStandardsModalProps = {
  open: boolean;
  onClose: () => void;
};

export const SizeStandardsModal = ({ open, onClose }: SizeStandardsModalProps) => {
  const sizeStandards = useSizeStandards();
  const { mutate: archiveStandard, isPending: isArchiving } =
    useArchiveSizeStandard(sizeStandardsApi);
  const [editorState, setEditorState] = useState<EditorState>({ mode: "closed" });
  const { data: standards, isPending, isError, error, refetch } = sizeStandards;

  const closeModal = () => {
    setEditorState({ mode: "closed" });
    onClose();
  };

  const archive = (standard: SizeStandard) =>
    archiveStandard(standard.id, {
      onError: (archiveError) => toast.error(getErrorMessage(archiveError)),
    });

  return (
    <Modal
      open={open}
      onClose={closeModal}
      title="Size standards"
      description="Your own size scales. Each product's sizes come from one of them, and products keep their sizes if you change a standard later."
      className="sm:max-w-xl"
    >
      {editorState.mode !== "closed" ? (
        <BrandSizeStandardEditor
          sizeStandard={editorState.mode === "edit" ? editorState.standard : undefined}
          sizeStandardsApi={sizeStandardsApi}
          describeSaveError={getErrorMessage}
          onSaved={() => setEditorState({ mode: "closed" })}
          onCancel={() => setEditorState({ mode: "closed" })}
        />
      ) : (
        <div className="space-y-3">
          {isPending &&
            Array.from({ length: LOADING_ROW_COUNT }, (_unused, index) => (
              <Skeleton key={index} className="h-16 rounded-xl" />
            ))}

          {isError && (
            <div className="rounded-xl border border-dashed border-border p-6 text-center">
              <p className="text-sm text-muted-foreground">
                Couldn&apos;t load your size standards. {getErrorMessage(error)}
              </p>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => void refetch()}>
                Try again
              </Button>
            </div>
          )}

          {standards?.length === 0 && (
            <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              No size standards yet. Create one to start adding products.
            </p>
          )}

          {standards && standards.length > 0 && (
            <ul className="space-y-3">
              {standards.map((standard) => (
                <li key={standard.id}>
                  <BrandSizeStandardCard
                    sizeStandard={standard}
                    isArchiving={isArchiving}
                    onEdit={() => setEditorState({ mode: "edit", standard })}
                    onArchive={() => archive(standard)}
                  />
                </li>
              ))}
            </ul>
          )}

          {!isPending && !isError && (
            <Button variant="outline" onClick={() => setEditorState({ mode: "create" })}>
              <Plus className="size-4" />
              New size standard
            </Button>
          )}
        </div>
      )}
    </Modal>
  );
};
