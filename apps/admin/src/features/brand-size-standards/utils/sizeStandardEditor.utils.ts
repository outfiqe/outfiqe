const SIZE_LABEL_SEPARATOR = " · ";

const toComparableLabel = (label: string): string => label.trim().toLocaleLowerCase();

export const containsLabel = (labels: string[], candidate: string): boolean =>
  labels.some((label) => toComparableLabel(label) === toComparableLabel(candidate));

export const hasRepeatedLabels = (labels: string[]): boolean =>
  new Set(labels.map(toComparableLabel)).size !== labels.length;

export const moveLabel = (labels: string[], fromIndex: number, step: number): string[] => {
  const toIndex = fromIndex + step;
  const movingLabel = labels[fromIndex];
  if (movingLabel === undefined || toIndex < 0 || toIndex >= labels.length) return labels;
  const otherLabels = labels.filter((_label, index) => index !== fromIndex);
  return [...otherLabels.slice(0, toIndex), movingLabel, ...otherLabels.slice(toIndex)];
};

export const summarizeLabels = (labels: { label: string }[]): string =>
  labels.map(({ label }) => label).join(SIZE_LABEL_SEPARATOR);
