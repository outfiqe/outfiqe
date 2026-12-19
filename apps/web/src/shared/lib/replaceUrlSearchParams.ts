const STATE_THAT_LETS_NEXT_SYNC_THE_URL = null;

export const replaceUrlSearchParams = (updateSearchParams: (params: URLSearchParams) => void) => {
  const { pathname, search, hash } = window.location;
  const nextParams = new URLSearchParams(search);
  updateSearchParams(nextParams);
  const nextSearch = nextParams.toString();
  const nextUrl = `${pathname}${nextSearch ? `?${nextSearch}` : ""}${hash}`;
  const isUrlUnchanged = nextUrl === `${pathname}${search}${hash}`;
  if (isUrlUnchanged) return;
  window.history.replaceState(STATE_THAT_LETS_NEXT_SYNC_THE_URL, "", nextUrl);
};
