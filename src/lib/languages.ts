/** The languages a Code block can be set to. Highlighting is loaded when one is chosen. */
export const LANGUAGES = [
  { id: "plain", label: "Plain text" },
  { id: "javascript", label: "JavaScript" },
  { id: "typescript", label: "TypeScript" },
  { id: "json", label: "JSON" },
  { id: "css", label: "CSS" },
  { id: "python", label: "Python" },
  { id: "sql", label: "SQL" },
  { id: "shell", label: "Shell" },
  { id: "powershell", label: "PowerShell" },
  { id: "rust", label: "Rust" },
  { id: "go", label: "Go" },
  { id: "c", label: "C" },
  { id: "cpp", label: "C++" },
  { id: "java", label: "Java" },
  { id: "csharp", label: "C#" },
  { id: "yaml", label: "YAML" },
] as const;

export type Language = (typeof LANGUAGES)[number]["id"];

export const isLanguage = (id: string): id is Language => LANGUAGES.some((l) => l.id === id);
export const languageLabel = (id: Language) => LANGUAGES.find((l) => l.id === id)!.label;
