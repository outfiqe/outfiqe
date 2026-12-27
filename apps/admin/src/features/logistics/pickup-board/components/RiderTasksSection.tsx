import { RecordList } from "@outfiqe/components";

import { useInfiniteRiderTasks } from "../hooks/useInfiniteRiderTasks";
import { RiderTaskRow } from "./RiderTaskRow";

const RIDER_VISIT_NOUN = { singular: "rider visit", plural: "rider visits" };

type RiderTasksSectionProps = {
  hubId: string;
  canManage: boolean;
};

export const RiderTasksSection = ({ hubId, canManage }: RiderTasksSectionProps) => {
  const tasksQuery = useInfiniteRiderTasks(hubId);
  const tasks = tasksQuery.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <section aria-labelledby="rider-visits-heading" className="space-y-3">
      <h2 id="rider-visits-heading" className="text-lg font-semibold text-foreground">
        Rider visits
      </h2>

      <RecordList
        label="Rider visits"
        noun={RIDER_VISIT_NOUN}
        records={tasks}
        isLoading={tasksQuery.isPending}
        errorMessage={tasksQuery.isError ? "We couldn't load the rider visits." : null}
        onRetry={() => void tasksQuery.refetch()}
        emptyMessage="No rider visits yet."
        hasMore={tasksQuery.hasNextPage}
        isLoadingMore={tasksQuery.isFetchingNextPage}
        onLoadMore={() => void tasksQuery.fetchNextPage()}
        renderRecord={(task) => <RiderTaskRow task={task} canManage={canManage} />}
      />
    </section>
  );
};
