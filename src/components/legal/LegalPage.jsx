import { Link } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { Brand, ThemeToggle } from "@/components/Identity";
import { COMPANY } from "@/lib/company";

// The layout and small parts shared by the privacy policy and the terms.
export const LINK = "font-semibold text-jade underline underline-offset-4";
export const Mail = () => <a className={LINK} href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>;
export const List = ({ children }) => <ul className="list-disc space-y-2 pl-5 marker:text-hint">{children}</ul>;
// Says who runs Ridezy once that is a different name.
export const RunBy = () => COMPANY.legalName !== "Ridezy" && <>It is run by {COMPANY.legalName}{COMPANY.address && <>, {COMPANY.address}</>}.</>;
export const Officer = () => (
  <address className="not-italic">
    <strong>Grievance Officer{COMPANY.grievanceOfficer && `: ${COMPANY.grievanceOfficer}`}</strong><br />
    {COMPANY.legalName}<br />
    {COMPANY.address && <>{COMPANY.address}<br /></>}
    <Mail />
  </address>
);

// A table on wide screens. On phones each row becomes a short block.
export function Facts({ head, rows }) {
  return <table className="w-full text-left text-base max-md:block">
    <thead className="max-md:sr-only"><tr>{head.map((h) => <th key={h} scope="col" className="border-b border-edge pb-2.5 pr-6 font-bold">{h}</th>)}</tr></thead>
    <tbody className="max-md:block">{rows.map(([name, ...cells]) => <tr key={name} className="border-b border-rule align-top max-md:block max-md:py-4">
      <th scope="row" className="font-bold max-md:block md:w-[27%] md:py-3.5 md:pr-6">{name}</th>
      {cells.map((text, i) => <td key={i} className={`max-md:mt-1 max-md:block md:py-3.5 md:pr-6 ${cells.length > 1 ? "md:w-[36%]" : ""}`}>{text}</td>)}
    </tr>)}</tbody>
  </table>;
}

const Contents = ({ sections }) => <ol className="space-y-0.5">{sections.map(([id, title], i) =>
  <li key={id}><a href={`#${id}`} className="flex min-h-11 items-center gap-2.5 text-[15px] leading-snug text-hint hover:text-jade md:min-h-9"><span className="w-5 shrink-0 tabular-nums">{i + 1}</span>{title}</a></li>)}</ol>;

// sections: [id, title, content] in order. other: the page to point to at the end, as [path, text].
export function LegalPage({ title, updated, intro, sections, other }) {
  return <div className="min-h-svh bg-paper font-body text-ink [&_:focus-visible]:outline-sun">
    <header className="rz-wrap flex h-[78px] items-center justify-between print:hidden"><Brand /><ThemeToggle /></header>
    <main className="rz-wrap pb-20 pt-6 md:pt-12">
      <h1 className="font-heading text-[clamp(34px,4.4vw,52px)] font-bold leading-[1.1] tracking-[-.05em]">{title}</h1>
      <p className="mt-3 text-[15px] text-hint">Last updated {updated}</p>
      <p className="mt-6 max-w-[62ch] text-lg leading-relaxed">{intro}</p>

      <div className="mt-8 grid gap-x-16 md:mt-14 lg:grid-cols-[230px_minmax(0,760px)]">
        <nav aria-label="Contents" className="print:hidden">
          <div className="sticky top-6 max-h-[calc(100vh-48px)] overflow-y-auto max-lg:hidden"><Contents sections={sections} /></div>
          <details className="group border-y border-rule lg:hidden">
            <summary className="flex min-h-[52px] cursor-pointer items-center justify-between font-bold">Contents<ChevronDown size={20} aria-hidden="true" className="group-open:rotate-180" /></summary>
            <div className="pb-3"><Contents sections={sections} /></div>
          </details>
        </nav>
        <div className="min-w-0">
          {sections.map(([id, heading, body], i) => <section key={id} id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6 pt-10 lg:first:pt-0 lg:[&:not(:first-child)]:pt-14">
            <h2 id={`${id}-title`} className="font-heading text-[23px] font-bold leading-tight tracking-[-.04em] md:text-[27px]">{i + 1}. {heading}</h2>
            <div className="mt-4 space-y-4 text-[17px] leading-[1.65] [overflow-wrap:anywhere]">{body}</div>
          </section>)}
          <p className="mt-14 border-t border-rule pt-6 text-[17px] print:hidden">See also our <Link to={other[0]} className={LINK}>{other[1]}</Link>.</p>
        </div>
      </div>
    </main>
  </div>;
}
