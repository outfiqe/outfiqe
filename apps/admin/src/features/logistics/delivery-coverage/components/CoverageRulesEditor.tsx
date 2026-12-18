import { Input, Switch } from "@outfiqe/design-system";

import { LocationTreePicker, type SelectedLocation } from "@/features/locations";

import { FIRST_COVERAGE_PRIORITY, MAX_COVERAGE_PRIORITY } from "../constants/coverage.constants";
import {
  applyLocationSelection,
  changeRule,
  type CoverageRuleDraft,
  toSelectedLocations,
} from "../utils/coverageRules.utils";

type CoverageRulesEditorProps = {
  rules: CoverageRuleDraft[];
  onChange: (rules: CoverageRuleDraft[]) => void;
  hasPriority?: boolean;
};

export const CoverageRulesEditor = ({
  rules,
  onChange,
  hasPriority = false,
}: CoverageRulesEditorProps) => {
  const renderRuleControls = ({ id, label }: SelectedLocation) => {
    const rule = rules.find(({ locationId }) => locationId === id);
    if (!rule) return null;
    return (
      <>
        <span className="inline-flex items-center gap-1">
          <Switch
            className="scale-75"
            aria-label={`Exclude ${label}`}
            checked={rule.isExcluded}
            onChange={(event) =>
              onChange(changeRule(rules, id, { isExcluded: event.target.checked }))
            }
          />
          <span className="text-muted-foreground">{rule.isExcluded ? "Excluded" : "Included"}</span>
        </span>
        {hasPriority && (
          <Input
            type="number"
            className="h-6 w-16 px-2 text-xs"
            aria-label={`Priority for ${label}`}
            min={FIRST_COVERAGE_PRIORITY}
            max={MAX_COVERAGE_PRIORITY}
            value={rule.priority}
            onChange={(event) =>
              onChange(changeRule(rules, id, { priority: Number(event.target.value) }))
            }
          />
        )}
      </>
    );
  };

  return (
    <LocationTreePicker
      selectedLocations={toSelectedLocations(rules)}
      onChange={(selectedLocations) => onChange(applyLocationSelection(rules, selectedLocations))}
      renderSelectionExtra={renderRuleControls}
    />
  );
};
