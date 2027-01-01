"use client";
// The phone header's one drawer: every public page plus the account area.
// One row, one button, no modal full-screen takeover of the page.
import { useEffect, useState } from "react";
import Link from "next/link";
import { AccountArea } from "@/components/AccountArea";
import { uiStringsFor } from "@/lib/ui-strings";

export type MenuLink = { href: string; label: string };

export default function SiteMobileMenu({ links }: { links: MenuLink[] }) {
  const [open, setOpen] = useState(false);
  const s = uiStringsFor("en");

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const extra = s.menuLinks.filter(
    (link) => !links.some((navLink) => navLink.href === link.href),
  );

  return (
    <div className="site-menu-root">
      <button
        type="button"
        className="menu-btn"
        aria-expanded={open}
        aria-controls="site-menu-panel"
        onClick={() => setOpen((value) => !value)}
      >
        {open ? s.menuClose : s.menuLabel}
        <span className="menu-icon" aria-hidden="true" />
      </button>
      {open ? (
        <div className="site-menu-panel" id="site-menu-panel" role="dialog" aria-label={s.menuNavLabel}>
          <nav aria-label={s.menuNavLabel}>
            <ul>
              {[...links, ...extra].map((link) => (
                <li key={link.href}>
                  <Link href={link.href} onClick={() => setOpen(false)}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="site-menu-account">
            <AccountArea layout="list" />
          </div>
        </div>
      ) : null}
    </div>
  );
}
