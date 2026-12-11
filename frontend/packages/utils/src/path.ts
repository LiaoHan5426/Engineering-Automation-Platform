export function joinFolderPath(basePath: string, folderName: string): string {
  const cleanFolder = folderName.trim().replace(/^[/\\]+|[/\\]+$/g, "");
  if (!cleanFolder) return basePath;
  const cleanBase = basePath.trim().replace(/[/\\]+$/g, "");
  if (!cleanBase) return cleanFolder;
  const sep = cleanBase.includes("\\") ? "\\" : "/";
  return `${cleanBase}${sep}${cleanFolder}`;
}
