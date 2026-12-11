import { Button } from "@outfiqe/design-system";

type LoadMoreButtonProps = {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
};

export const LoadMoreButton = ({
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
}: LoadMoreButtonProps) => {
  if (!hasNextPage) return null;
  return (
    <div className="flex justify-center">
      <Button variant="outline" onClick={onLoadMore} isLoading={isFetchingNextPage}>
        Load more
      </Button>
    </div>
  );
};
