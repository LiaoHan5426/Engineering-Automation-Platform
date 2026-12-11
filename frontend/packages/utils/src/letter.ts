export function capitalizeFirstLetter(str: string): string {
  if (!str) return "";
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export function toLowerCaseFirstLetter(str: string): string {
  if (!str) return "";
  return str.charAt(0).toLowerCase() + str.slice(1);
}

export function kebabToCamelCase(str: string): string {
  return str.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
}

export function toCamelCase(key: string, parentKey = ""): string {
  const camel = kebabToCamelCase(key);
  if (!parentKey) return camel;
  return `${parentKey}${capitalizeFirstLetter(camel)}`;
}
