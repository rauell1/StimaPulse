/**
 * "<project> · <option>" for lists and headings, without repeating the name
 * when an option is called the same as its project.
 */
export function optionLabel(siteName: string, optionName: string): string {
  const same = siteName.trim().toLocaleLowerCase() === optionName.trim().toLocaleLowerCase();
  return same || !siteName.trim() ? optionName : `${siteName} · ${optionName}`;
}
