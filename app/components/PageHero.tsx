import type { ReactNode } from "react";

/** The dark title band at the top of a page. */
export function PageHero({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <section className="hero hero-slim">
      <div className="wrap">
        <div className="hero-text">
          <h1>{title}</h1>
          {children}
        </div>
      </div>
    </section>
  );
}
