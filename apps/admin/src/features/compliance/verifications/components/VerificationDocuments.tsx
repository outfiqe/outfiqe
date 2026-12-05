import { Button, toast } from "@outfiqe/design-system";
import { formatDate } from "@outfiqe/utils";
import { useMutation } from "@tanstack/react-query";

import { saveFile } from "@/lib/saveFile";

import { verificationsApi } from "../api/verificationsApi";
import type { VerificationDocument } from "../api/verificationsSchemas";
import { DOCUMENT_KIND_LABELS } from "../constants/verification.constants";

const BYTES_PER_KILOBYTE = 1024;

const formatFileSize = (sizeBytes: number) =>
  `${Math.ceil(sizeBytes / BYTES_PER_KILOBYTE).toLocaleString("en-US")} KB`;

type VerificationDocumentsProps = {
  brandId: string;
  documents: VerificationDocument[];
};

export const VerificationDocuments = ({ brandId, documents }: VerificationDocumentsProps) => {
  const download = useMutation({
    mutationFn: async ({ id, fileName }: VerificationDocument) =>
      saveFile(await verificationsApi.downloadDocument(brandId, id), fileName),
    onError: () => toast.error("Couldn't download this document. Please try again."),
  });

  return (
    <section className="space-y-2">
      <h2 className="font-display text-lg font-bold text-foreground">Documents</h2>
      {documents.length === 0 ? (
        <p className="text-sm text-muted-foreground">No documents have been added.</p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {documents.map((document) => (
            <li key={document.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-foreground">{document.fileName}</p>
                <p className="text-xs text-muted-foreground">
                  {DOCUMENT_KIND_LABELS[document.kind]} · {formatFileSize(document.sizeBytes)} ·
                  Added {formatDate(document.createdAt)}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                aria-label={`Download ${document.fileName}`}
                isLoading={download.isPending && download.variables.id === document.id}
                onClick={() => download.mutate(document)}
              >
                Download
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
