"use client";

import { Button, FormBanner, Label, Select } from "@outfiqe/design-system";
import type { BrandVerificationDocumentKind, BrandVerificationDocumentView } from "@outfiqe/types";
import { type ChangeEvent, useId, useState } from "react";

import {
  DOCUMENT_ACCEPT_ATTRIBUTE,
  DOCUMENT_KIND_LABELS,
  DOCUMENT_MAX_SIZE_BYTES,
  DOCUMENT_MAX_SIZE_MB,
  MAX_ACTIVE_DOCUMENTS,
} from "../constants/brandCompliance.constants";
import {
  useRemoveVerificationDocument,
  useUploadVerificationDocument,
} from "../hooks/useBrandCompliance";
import { openVerificationDocument } from "../utils/openVerificationDocument";
import { ComplianceSection } from "./ComplianceSection";

const DOCUMENT_KINDS: BrandVerificationDocumentKind[] = [
  "BUSINESS_REGISTRATION",
  "TAX_REGISTRATION",
  "REPRESENTATIVE_AUTHORITY",
  "OTHER",
];

type VerificationDocumentsSectionProps = {
  documents: BrandVerificationDocumentView[];
  hasSavedVerification: boolean;
  canChange: boolean;
};

export const VerificationDocumentsSection = ({
  documents,
  hasSavedVerification,
  canChange,
}: VerificationDocumentsSectionProps) => {
  const kindId = useId();
  const fileId = useId();
  const uploadDocument = useUploadVerificationDocument();
  const removeDocument = useRemoveVerificationDocument();
  const [kind, setKind] = useState<BrandVerificationDocumentKind>("BUSINESS_REGISTRATION");
  const [localError, setLocalError] = useState<string | null>(null);
  const canUpload = canChange && hasSavedVerification && documents.length < MAX_ACTIVE_DOCUMENTS;
  const errorMessage =
    localError ?? uploadDocument.error?.message ?? removeDocument.error?.message ?? null;

  const selectDocumentKind = (event: ChangeEvent<HTMLSelectElement>) => {
    const selectedKind = DOCUMENT_KINDS.find((candidate) => candidate === event.target.value);
    if (selectedKind) setKind(selectedKind);
  };

  const uploadSelectedFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > DOCUMENT_MAX_SIZE_BYTES) {
      setLocalError(`Choose a file of ${DOCUMENT_MAX_SIZE_MB} MB or less.`);
      return;
    }
    setLocalError(null);
    uploadDocument.mutate({ kind, file });
  };

  const downloadSelectedDocument = (documentId: string, fileName: string) => {
    setLocalError(null);
    openVerificationDocument(documentId, fileName).catch(() =>
      setLocalError("We couldn't download that document. Try again."),
    );
  };

  return (
    <ComplianceSection
      title="Supporting documents"
      description={`Registration and tax papers that back up your details. PDF or image, up to ${DOCUMENT_MAX_SIZE_MB} MB each.`}
    >
      {errorMessage && <FormBanner>{errorMessage}</FormBanner>}
      {documents.length === 0 ? (
        <p className="text-sm text-muted-foreground">No documents uploaded yet.</p>
      ) : (
        <ul className="space-y-2">
          {documents.map(({ id, fileName, kind: documentKind }) => (
            <li
              key={id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm"
            >
              <span className="min-w-0 break-all">
                <span className="font-medium text-foreground">{fileName}</span>
                <span className="text-muted-foreground">
                  {" "}
                  · {DOCUMENT_KIND_LABELS[documentKind]}
                </span>
              </span>
              <span className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={`Download ${fileName}`}
                  onClick={() => downloadSelectedDocument(id, fileName)}
                >
                  Download
                </Button>
                {canChange && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={`Remove ${fileName}`}
                    disabled={removeDocument.isPending}
                    onClick={() => removeDocument.mutate(id)}
                  >
                    Remove
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {canChange && !hasSavedVerification && (
        <p className="mt-3 text-sm text-muted-foreground">
          Save your business details first, then upload documents.
        </p>
      )}
      {canUpload && (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor={kindId}>Document type</Label>
            <Select id={kindId} value={kind} onChange={selectDocumentKind}>
              {DOCUMENT_KINDS.map((documentKind) => (
                <option key={documentKind} value={documentKind}>
                  {DOCUMENT_KIND_LABELS[documentKind]}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor={fileId}>File</Label>
            <input
              id={fileId}
              type="file"
              accept={DOCUMENT_ACCEPT_ATTRIBUTE}
              disabled={uploadDocument.isPending}
              onChange={uploadSelectedFile}
              className="mt-1.5 block w-full text-sm text-muted-foreground file:mr-3 file:rounded-full file:border-0 file:bg-muted file:px-4 file:py-2 file:text-sm file:font-medium file:text-foreground hover:file:bg-muted/80"
            />
          </div>
          {uploadDocument.isPending && (
            <p role="status" className="text-xs text-muted-foreground sm:col-span-2">
              Uploading…
            </p>
          )}
        </div>
      )}
    </ComplianceSection>
  );
};
