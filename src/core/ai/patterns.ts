// Default identifier patterns (regex source strings). Remote Config key leak_guard_regex_patterns can extend/replace these with regional formats.
export const DEFAULT_LEAK_PATTERNS: string[] = [
  '\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}\\b',
  '\\b(?:\\+?\\d{1,3}[-.\\s]?)?(?:\\(?\\d{3}\\)?[-.\\s]?)\\d{3}[-.\\s]?\\d{4}\\b',
  '\\b\\d{3}-\\d{2}-\\d{4}\\b',
  '\\b[A-Z]{5}\\d{4}[A-Z]\\b',
  '\\b\\d{4}\\s?\\d{4}\\s?\\d{4}\\b',
  '\\b[A-Z]{2}\\d{2}[A-Z0-9]{11,30}\\b',
];
