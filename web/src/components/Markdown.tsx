// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/**
 * The one place rendered Markdown enters the page, and the dialogs' frame. The HTML comes only from
 * renderMarkdown, which escapes everything the model or a data source wrote.
 */
import { type MouseEvent, type ReactElement, type ReactNode, useEffect } from "react";

export function Markdown({
  html,
  className,
  onClick,
}: {
  html: string;
  className?: string;
  /** Clicks on what the HTML holds: its citation chips, which are buttons and take the keyboard themselves. */
  onClick?: (event: MouseEvent<HTMLDivElement>) => void;
}): ReactElement {
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the clicks handled are the citation buttons' inside
    // biome-ignore lint/a11y/useKeyWithClickEvents: the citation buttons inside are focusable and keyboard-operable
    <div
      className={className ? `markdown ${className}` : "markdown"}
      onClick={onClick}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: produced by renderMarkdown, which escapes all HTML
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

/** A modal dialog: closed by Esc, by a click outside it, or by its own close button. */
export function Dialog({
  label,
  wide = false,
  onClose,
  children,
}: {
  label: string;
  wide?: boolean;
  onClose(): void;
  children: ReactNode;
}): ReactElement {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a click on the backdrop closes; Esc does the same from the keyboard
    <div
      className="dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className={wide ? "dialog wide" : "dialog"} role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>
  );
}
