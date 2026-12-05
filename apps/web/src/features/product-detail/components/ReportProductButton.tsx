"use client";

import { useState } from "react";

import { useAuth } from "@/features/auth/context/AuthContext";
import { ReportContentModal } from "@/features/explore/posts/components/ReportContentModal";
import { useReportContent } from "@/features/explore/posts/hooks/useReportContent";

type ReportProductButtonProps = {
  productId: string;
  onSignInRequired: () => void;
};

const ReportProductDialog = ({
  productId,
  onClose,
}: {
  productId: string;
  onClose: () => void;
}) => {
  const { mutate: submitReport, isPending } = useReportContent(onClose);

  return (
    <ReportContentModal
      targetLabel="product"
      isPending={isPending}
      onConfirm={(report) =>
        submitReport({ targetType: "PRODUCT", targetId: productId, ...report })
      }
      onCancel={onClose}
    />
  );
};

export const ReportProductButton = ({ productId, onSignInRequired }: ReportProductButtonProps) => {
  const { isAuthenticated } = useAuth();
  const [isReporting, setIsReporting] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => (isAuthenticated ? setIsReporting(true) : onSignInRequired())}
        className="mt-3 text-xs text-muted-foreground underline underline-offset-2"
      >
        Report this product
      </button>
      {isReporting && (
        <ReportProductDialog productId={productId} onClose={() => setIsReporting(false)} />
      )}
    </>
  );
};
