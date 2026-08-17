export function SelectOptions({ options }: { options: Array<{ id: string; name: string; siteName?: string }> }) {
  if (options.length === 0) return <option disabled>None available</option>;
  return (
    <>
      {options.map((opt) => (
        <option key={opt.id} value={opt.id}>
          {opt.name}
          {opt.siteName ? ` (${opt.siteName})` : ""}
        </option>
      ))}
    </>
  );
}
