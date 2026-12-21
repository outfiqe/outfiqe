import { THRIFT_CONDITION_LABEL, THRIFT_CONDITION_VALUES } from "@outfiqe/utils";

export const THRIFT_CONDITION_OPTIONS = THRIFT_CONDITION_VALUES.map((value) => ({
  value,
  label: THRIFT_CONDITION_LABEL[value],
}));
