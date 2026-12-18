export const PICKUP_COVERAGE_MESSAGE = {
  COVERED: "Outfiqe collects your orders from here.",
  NOT_COVERED:
    "Outfiqe doesn't pick up from this area yet. Your main pickup location must be in a pickup area before you can list products.",
} as const;

export const PICKUP_LOCATION_FIELD_LIMIT = {
  LABEL_MAX: 60,
  CONTACT_NAME_MAX: 80,
  CONTACT_PHONE_MIN: 5,
  CONTACT_PHONE_MAX: 20,
  ADDRESS_MAX: 200,
  LANDMARK_MAX: 120,
  OPENING_NOTE_MAX: 200,
} as const;

export const MAP_PIN_EXAMPLE = "27.6766, 85.3132";
