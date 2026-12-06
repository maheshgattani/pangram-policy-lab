import { type ReactNode } from "react";
import clsx from "clsx";
import { Container } from "./Container";

export interface FooterLink {
  label: string;
  href: string;
  external?: boolean;
  onClick?: () => void;
}

export interface FooterColumn {
  heading: string;
  links: FooterLink[];
}

export interface FooterProps {
  variant?: "surface";
  brand?: ReactNode;
  columns?: FooterColumn[];
  bottomLeft?: ReactNode;
  bottomRight?: ReactNode;
  className?: string;
}

function isExternalHttpLink(link: FooterLink): boolean {
  return Boolean(link.external || /^https?:\/\//i.test(link.href));
}

export function Footer({
  brand,
  columns = [],
  bottomLeft,
  bottomRight,
  className,
}: FooterProps) {
  const colCount = Math.max(1, columns.length);
  const gridColsClass =
    colCount <= 2
      ? "md:grid-cols-[minmax(0,1.6fr)_repeat(2,minmax(0,1fr))]"
      : "md:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))]";

  return (
    <footer className={clsx("mt-12 border-t border-border bg-surface text-text-secondary", className)}>
      <Container width="lg" className="px-4 py-10 sm:px-6 sm:py-12">
        <div className={clsx("grid grid-cols-2 gap-8 border-b border-border pb-8", gridColsClass)}>
          <div className="col-span-2 md:col-span-1">{brand}</div>
          {columns.map((col) => (
            <div key={col.heading} className="min-w-0">
              <h3 className="mb-3.5 font-mono text-[11px] font-bold uppercase tracking-wider text-text-tertiary">
                {col.heading}
              </h3>
              <ul className="flex flex-col gap-2.5">
                {col.links.map((link) => {
                  const ext = isExternalHttpLink(link);
                  return (
                    <li key={`${link.href}-${link.label}`}>
                      <a
                        href={link.href}
                        target={ext ? "_blank" : undefined}
                        rel={ext ? "noopener noreferrer" : undefined}
                        onClick={
                          link.onClick
                            ? (e) => {
                                e.preventDefault();
                                link.onClick?.();
                              }
                            : undefined
                        }
                        className="font-body text-sm text-text-secondary transition-colors hover:text-accent-text"
                      >
                        {link.label}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-2 pt-6 font-body text-xs text-text-tertiary sm:flex-row sm:items-center sm:justify-between">
          {bottomLeft && <div>{bottomLeft}</div>}
          {bottomRight && <div>{bottomRight}</div>}
        </div>
      </Container>
    </footer>
  );
}
