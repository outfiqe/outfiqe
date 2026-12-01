"use client";

import { Button, Modal, Skeleton } from "@outfiqe/design-system";

import {
  LOCATION_BROWSE_SKELETON_ROW_COUNT,
  LOCATION_MESSAGES,
} from "../constants/location.constants";
import { useLocationBrowseTrail } from "../hooks/useLocationBrowseTrail";
import { useLocationChildren } from "../hooks/useLocationChildren";
import { useResolveLocation } from "../hooks/useResolveLocation";
import {
  type LocationChild,
  LocationLevel,
  type LocationSelection,
} from "../schemas/locationSchemas";

const SELECTABLE_LEVELS: ReadonlySet<string> = new Set([
  LocationLevel.MUNICIPALITY,
  LocationLevel.AREA,
]);

const NOTHING_PENDING = null;

type LocationBrowserModalProps = {
  onClose: () => void;
  onSelect: (selection: LocationSelection) => void;
};

export const LocationBrowserModal = ({ onClose, onSelect }: LocationBrowserModalProps) => {
  const {
    trail,
    currentStep,
    parentId,
    isAtTopLevel,
    drillInto,
    goBackOneStep,
    goToRoot,
    goToStepAt,
  } = useLocationBrowseTrail();
  const childrenQuery = useLocationChildren(parentId);
  const resolveLocation = useResolveLocation();

  const children = childrenQuery.data ?? [];
  const pendingLocationId = resolveLocation.isPending ? resolveLocation.variables : NOTHING_PENDING;

  const selectLocation = (location: LocationChild) =>
    resolveLocation.mutate(location.id, {
      onSuccess: ({ id, label }) => onSelect({ locationId: id, label }),
    });

  const drillIntoLocation = ({ id, name }: LocationChild) => drillInto({ id, name });

  return (
    <Modal
      open
      onClose={onClose}
      title={LOCATION_MESSAGES.BROWSE_TITLE}
      ariaLabel={LOCATION_MESSAGES.BROWSE_TITLE}
    >
      <nav aria-label={LOCATION_MESSAGES.BROWSE_TRAIL_LABEL} className="mb-3">
        <ol className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
          <li>
            {isAtTopLevel ? (
              <span aria-current="page" className="font-semibold text-foreground">
                {LOCATION_MESSAGES.BROWSE_ROOT}
              </span>
            ) : (
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto px-0"
                onClick={goToRoot}
              >
                {LOCATION_MESSAGES.BROWSE_ROOT}
              </Button>
            )}
          </li>
          {trail.map((step, index) => {
            const isCurrentStep = step.id === currentStep?.id;
            return (
              <li key={step.id} className="flex items-center gap-1">
                <span aria-hidden>/</span>
                {isCurrentStep ? (
                  <span aria-current="page" className="font-semibold text-foreground">
                    {step.name}
                  </span>
                ) : (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto px-0"
                    onClick={() => goToStepAt(index)}
                  >
                    {step.name}
                  </Button>
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      {!isAtTopLevel && (
        <Button type="button" variant="ghost" size="sm" className="mb-2" onClick={goBackOneStep}>
          {LOCATION_MESSAGES.BROWSE_BACK}
        </Button>
      )}

      {childrenQuery.isLoading && (
        <div aria-busy="true" className="space-y-2">
          {Array.from({ length: LOCATION_BROWSE_SKELETON_ROW_COUNT }, (_, index) => (
            <Skeleton key={index} className="h-10 w-full rounded-md" />
          ))}
        </div>
      )}

      {childrenQuery.isError && (
        <div role="alert" className="py-4 text-center text-sm text-muted-foreground">
          <p>{LOCATION_MESSAGES.BROWSE_ERROR}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => void childrenQuery.refetch()}
          >
            {LOCATION_MESSAGES.BROWSE_RETRY}
          </Button>
        </div>
      )}

      {childrenQuery.isSuccess && children.length === 0 && (
        <p role="status" className="py-4 text-center text-sm text-muted-foreground">
          {LOCATION_MESSAGES.BROWSE_EMPTY}
        </p>
      )}

      {resolveLocation.isError && (
        <p role="alert" className="mb-2 text-sm text-destructive">
          {LOCATION_MESSAGES.BROWSE_SELECT_ERROR}
        </p>
      )}

      {children.length > 0 && (
        <ul className="space-y-1">
          {children.map((location) => {
            const isSelectable = SELECTABLE_LEVELS.has(location.level);
            const canDrillIntoAreas = isSelectable && location.hasChildren;
            return (
              <li key={location.id} className="flex items-center gap-1">
                {isSelectable ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-10 flex-1 justify-start rounded-md px-3"
                    disabled={pendingLocationId !== NOTHING_PENDING}
                    isLoading={pendingLocationId === location.id}
                    onClick={() => selectLocation(location)}
                  >
                    {location.name}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-10 flex-1 justify-between rounded-md px-3"
                    onClick={() => drillIntoLocation(location)}
                  >
                    {location.name}
                    <span aria-hidden>&rsaquo;</span>
                  </Button>
                )}
                {canDrillIntoAreas && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={`${LOCATION_MESSAGES.BROWSE_AREAS} in ${location.name}`}
                    onClick={() => drillIntoLocation(location)}
                  >
                    {LOCATION_MESSAGES.BROWSE_AREAS} &rsaquo;
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
};
