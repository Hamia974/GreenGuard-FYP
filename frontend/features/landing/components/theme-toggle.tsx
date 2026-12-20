"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

import styles from "../landing.module.css";

interface ThemeToggleProps {
  toDark: string;
  toLight: string;
}

/** The landing bar's moon / sun button: switches between the dark and light look. */
export function ThemeToggle({ toDark, toLight }: ThemeToggleProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // The saved look is only known in the browser; keep the space until then.
  if (!mounted) return <span className={styles.themeToggle} aria-hidden="true" />;

  const isLight = resolvedTheme === "light";
  const label = isLight ? toDark : toLight;
  return (
    <button
      type="button"
      className={styles.themeToggle}
      onClick={() => setTheme(isLight ? "dark" : "light")}
      aria-label={label}
      title={label}
    >
      {isLight ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
    </button>
  );
}
