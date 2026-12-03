import { Button, ConfirmModal, FormBanner, Skeleton } from "@outfiqe/design-system";
import { useState } from "react";

import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { getErrorMessage } from "@/lib/errorMessages";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";

import type { LocationChild } from "../api/locationsSchemas";
import { LocationLevel } from "../api/locationsSchemas";
import { LOCATION_BROWSE_SKELETON_ROW_COUNT } from "../constants/location.constants";
import {
  LOCATION_BROWSE_EMPTY,
  LOCATION_BROWSE_EMPTY_AREAS,
  LOCATION_BROWSE_ERROR,
} from "../constants/locationMessages";
import { useCreateArea, useRenameArea, useSetAreaActive } from "../hooks/useAreaMutations";
import { useHighlightedPlace } from "../hooks/useHighlightedPlace";
import { useSetLocationDelivery } from "../hooks/useLocationDeliveryMutation";
import { useManagedLocationChildren } from "../hooks/useManagedLocationChildren";
import { type RevealedLocation, useRevealLocation } from "../hooks/useRevealLocation";
import { findDeliveryBlockingAncestor } from "../utils/locationDelivery.utils";
import { canHoldAreas } from "../utils/locationLevels.utils";
import { findProvinceIdOfTrail } from "../utils/locationSearch.utils";
import { AreaNameModal } from "./AreaNameModal";
import { LocationBreadcrumb } from "./LocationBreadcrumb";
import { LocationManageSearch } from "./LocationManageSearch";
import { LocationRow } from "./LocationRow";

const NO_PLACES = 0;
const ROOT_TRAIL_LENGTH = 0;
const LAST_TRAIL_OFFSET = 1;

const AddAreaModal = ({ parent, onClose }: { parent: LocationChild; onClose: () => void }) => {
  const createArea = useCreateArea(parent.id, onClose);
  return (
    <AreaNameModal
      title={`Add an area in ${parent.shortName}`}
      submitLabel="Add area"
      initialName=""
      isPending={createArea.isPending}
      submitErrorMessage={createArea.isError ? getErrorMessage(createArea.error) : null}
      onSubmit={(name) => createArea.mutate(name)}
      onClose={onClose}
    />
  );
};

const RenameAreaModal = ({ area, onClose }: { area: LocationChild; onClose: () => void }) => {
  const renameArea = useRenameArea(area.id, onClose);
  return (
    <AreaNameModal
      title={`Rename ${area.shortName}`}
      submitLabel="Save name"
      initialName={area.shortName}
      isPending={renameArea.isPending}
      submitErrorMessage={renameArea.isError ? getErrorMessage(renameArea.error) : null}
      onSubmit={(name) => renameArea.mutate(name)}
      onClose={onClose}
    />
  );
};

export const LocationsPage = () => {
  const { canUse } = usePlatformPermissions();
  const canManageAreas = canUse(PLATFORM_MANAGE_PERMISSION.ORDERS);

  const [trail, setTrail] = useState<LocationChild[]>([]);
  const [isAddingArea, setIsAddingArea] = useState(false);
  const [renameTarget, setRenameTarget] = useState<LocationChild | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<LocationChild | null>(null);
  const [provinceToSwitchOff, setProvinceToSwitchOff] = useState<LocationChild | null>(null);

  const currentPlace = trail[trail.length - LAST_TRAIL_OFFSET] ?? null;
  const {
    data: places,
    isLoading,
    isError,
    refetch,
  } = useManagedLocationChildren(currentPlace?.id ?? null);
  const canAddAreaHere =
    canManageAreas && currentPlace !== null && canHoldAreas(currentPlace.level);

  const changeAreaActive = useSetAreaActive(() => setDeactivateTarget(null));

  const changeDelivery = useSetLocationDelivery(() => setProvinceToSwitchOff(null));
  const blockingAncestor = findDeliveryBlockingAncestor(trail);

  const { highlightedPlaceId, highlightPlace } = useHighlightedPlace();

  const showRevealedPlace = ({ trail: revealedTrail, placeId }: RevealedLocation) => {
    setTrail(revealedTrail);
    highlightPlace(placeId);
  };
  const revealLocation = useRevealLocation(showRevealedPlace);

  const openPlace = (place: LocationChild) => {
    highlightPlace(null);
    setTrail((previousTrail) => [...previousTrail, place]);
  };

  const navigateToTrailLength = (trailLength: number) => {
    highlightPlace(null);
    setTrail((previousTrail) => previousTrail.slice(ROOT_TRAIL_LENGTH, trailLength));
  };

  const confirmDeactivation = () => {
    if (!deactivateTarget) return;
    changeAreaActive.mutate({ locationId: deactivateTarget.id, isActive: false });
  };

  const toggleDelivery = (place: LocationChild, isDeliveryEnabled: boolean) => {
    if (!isDeliveryEnabled && place.level === LocationLevel.PROVINCE) {
      setProvinceToSwitchOff(place);
      return;
    }
    changeDelivery.mutate({ locationId: place.id, isDeliveryEnabled });
  };

  const confirmProvinceSwitchOff = () => {
    if (!provinceToSwitchOff) return;
    changeDelivery.mutate({ locationId: provinceToSwitchOff.id, isDeliveryEnabled: false });
  };

  const emptyMessage = canAddAreaHere ? LOCATION_BROWSE_EMPTY_AREAS : LOCATION_BROWSE_EMPTY;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Locations</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Provinces, districts and municipalities are official and can&apos;t be changed. Add the
          neighbourhoods Outfiqe delivers to as areas under a municipality.
        </p>
      </div>

      <LocationManageSearch
        provinceId={findProvinceIdOfTrail(trail)}
        isRevealing={revealLocation.isPending}
        onChoose={revealLocation.mutate}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <LocationBreadcrumb trail={trail} onNavigate={navigateToTrailLength} />
        {canAddAreaHere && (
          <Button size="sm" onClick={() => setIsAddingArea(true)}>
            Add area
          </Button>
        )}
      </div>

      {isLoading && (
        <div className="space-y-2" aria-hidden>
          {Array.from({ length: LOCATION_BROWSE_SKELETON_ROW_COUNT }, (_unused, rowIndex) => (
            <Skeleton key={rowIndex} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      )}

      {isError && (
        <FormBanner className="flex items-center justify-between gap-3">
          <span>{LOCATION_BROWSE_ERROR}</span>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Retry
          </Button>
        </FormBanner>
      )}

      {!isLoading && !isError && places?.length === NO_PLACES && (
        <p className="text-sm text-muted-foreground">{emptyMessage}</p>
      )}

      {places && places.length > NO_PLACES && (
        <ul className="space-y-2">
          {places.map((place) => (
            <LocationRow
              key={place.id}
              place={place}
              canManageAreas={canManageAreas}
              blockingAncestor={blockingAncestor}
              isHighlighted={place.id === highlightedPlaceId}
              isChangePending={changeAreaActive.isPending}
              isDeliveryChangePending={changeDelivery.isPending}
              onOpen={openPlace}
              onRename={setRenameTarget}
              onDeactivate={setDeactivateTarget}
              onToggleDelivery={toggleDelivery}
              onReactivate={(area) =>
                changeAreaActive.mutate({ locationId: area.id, isActive: true })
              }
            />
          ))}
        </ul>
      )}

      {isAddingArea && currentPlace && (
        <AddAreaModal parent={currentPlace} onClose={() => setIsAddingArea(false)} />
      )}

      {renameTarget && (
        <RenameAreaModal
          key={renameTarget.id}
          area={renameTarget}
          onClose={() => setRenameTarget(null)}
        />
      )}

      <ConfirmModal
        open={deactivateTarget !== null}
        title="Deactivate area"
        description={
          deactivateTarget
            ? `Deactivate "${deactivateTarget.shortName}"? Shoppers will no longer be able to pick it.`
            : undefined
        }
        confirmLabel="Deactivate"
        destructive
        isPending={changeAreaActive.isPending}
        onConfirm={confirmDeactivation}
        onCancel={() => setDeactivateTarget(null)}
      />

      <ConfirmModal
        open={provinceToSwitchOff !== null}
        title="Turn delivery off for this province"
        description={
          provinceToSwitchOff
            ? `Turn delivery off for ${provinceToSwitchOff.shortName}? Shoppers won't be able to choose or use addresses in any city in it. Turning it back on restores each city's own setting.`
            : undefined
        }
        confirmLabel="Turn delivery off"
        destructive
        isPending={changeDelivery.isPending}
        onConfirm={confirmProvinceSwitchOff}
        onCancel={() => setProvinceToSwitchOff(null)}
      />
    </div>
  );
};
