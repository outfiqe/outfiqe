import { OWNER_ONLY_CAPABILITIES } from "../constants/brandStaff.constants";

export const BrandOwnerOnlyNote = () => (
  <div className="rounded-xl border border-border bg-muted/40 p-4">
    <p className="text-sm font-semibold text-foreground">Only the brand owner can do these</p>
    <p className="mt-1 text-xs text-muted-foreground">
      No role can grant them, however it is set up.
    </p>
    <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-foreground">
      {OWNER_ONLY_CAPABILITIES.map((capability) => (
        <li key={capability}>{capability}</li>
      ))}
    </ul>
  </div>
);
