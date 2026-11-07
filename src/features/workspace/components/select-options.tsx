export function SelectOptions({
  options,
}: {
  options: Array<{ id: string; name: string; siteName?: string }>;
}) {
  return options.map((opt) => {
    const showSite =
      Boolean(opt.siteName) &&
      opt.siteName!.trim().toLowerCase() !== opt.name.trim().toLowerCase();
    return (
      <option key={opt.id} value={opt.id}>
        {opt.name}
        {showSite ? ` · ${opt.siteName}` : ""}
      </option>
    );
  });
}
