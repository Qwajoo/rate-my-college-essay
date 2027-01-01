// One copy renderer the pages share: approved prose from content/*.json may
// carry [label](href) links and **bold** emphasis; this turns them into real
// elements instead of printing the markup as visible brackets.
import Link from "next/link";
import type { ReactNode } from "react";

const LINK_RE = /\[([^\]]+)\]\(((?:\/|https?:\/\/)[^)\s]+)\)/g;
const BOLD_RE = /\*\*([^*]+)\*\*/g;

function renderInline(text: string): ReactNode[] {
  // Split on links first, then render **bold** inside the plain stretches.
  const nodes: ReactNode[] = [];
  let last = 0;
  let key = 0;
  let match: RegExpExecArray | null;
  LINK_RE.lastIndex = 0;
  while ((match = LINK_RE.exec(text)) !== null) {
    if (match.index > last) {
      nodes.push(...bold(text.slice(last, match.index), `t${key++}`));
    }
    const [, label, href] = match;
    nodes.push(
      href.startsWith("/") ? (
        <Link key={`l${key++}`} href={href}>
          {label}
        </Link>
      ) : (
        <a key={`l${key++}`} href={href} target="_blank" rel="noopener noreferrer">
          {label}
        </a>
      ),
    );
    last = match.index + match[0].length;
  }
  if (last < text.length) {
    nodes.push(...bold(text.slice(last), `t${key++}`));
  }
  return nodes;
}

function bold(text: string, keyBase: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  let n = 0;
  let match: RegExpExecArray | null;
  BOLD_RE.lastIndex = 0;
  while ((match = BOLD_RE.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    nodes.push(<strong key={`${keyBase}-${n++}`}>{match[1]}</strong>);
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function RichText({
  text,
  className,
  as: Tag = "p",
}: {
  text: string;
  className?: string;
  as?: "p" | "span" | "div";
}) {
  if (!text) return null;
  return <Tag className={className}>{renderInline(text)}</Tag>;
}

export function renderCopy(text: string): ReactNode {
  if (!text) return null;
  return <>{renderInline(text)}</>;
}
