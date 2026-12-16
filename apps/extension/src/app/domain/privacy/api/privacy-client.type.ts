export type PrivacyClient = Readonly<{
  check: () => Promise<boolean>;
  halt: () => void;
  revision: () => number | null;
}>;
