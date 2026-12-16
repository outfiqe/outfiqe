const JSON_INDENT_SPACES = 2;

export const downloadJsonFile = (contents: unknown, fileName: string): void => {
  const blob = new Blob([JSON.stringify(contents, null, JSON_INDENT_SPACES)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
};
