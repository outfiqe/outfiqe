import { useDebouncedValue } from "@outfiqe/hooks";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";

const SEARCH_DEBOUNCE_MS = 300;
const NO_SEARCH = "";

export const useRecordSearch = () => {
  const navigate = useNavigate();
  const savedSearch = useRouterState({
    select: ({ location }) => location.state.recordSearch ?? NO_SEARCH,
  });
  const [searchText, setSearchText] = useState(savedSearch);
  const searchTerm = useDebouncedValue(searchText, SEARCH_DEBOUNCE_MS).trim();

  useEffect(() => {
    if (searchTerm === savedSearch) return;
    void navigate({
      to: ".",
      search: true,
      state: (previousState) => ({ ...previousState, recordSearch: searchTerm || undefined }),
      replace: true,
    });
  }, [navigate, savedSearch, searchTerm]);

  return { searchText, setSearchText, searchTerm };
};
