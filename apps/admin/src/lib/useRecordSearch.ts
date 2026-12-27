import { useDebouncedValue } from "@outfiqe/hooks";
import { useEffect, useState } from "react";

import { rawTextFilter, useSearchFilter } from "./useSearchFilter";

const SEARCH_URL_KEY = "q";
const SEARCH_DEBOUNCE_MS = 300;

export const useRecordSearch = () => {
  const [searchInUrl, setSearchInUrl] = useSearchFilter(SEARCH_URL_KEY, rawTextFilter);
  const [searchText, setSearchText] = useState(searchInUrl);
  const searchTerm = useDebouncedValue(searchText, SEARCH_DEBOUNCE_MS).trim();

  useEffect(() => {
    if (searchTerm !== searchInUrl) setSearchInUrl(searchTerm);
  }, [searchTerm, searchInUrl, setSearchInUrl]);

  return { searchText, setSearchText, searchTerm };
};
