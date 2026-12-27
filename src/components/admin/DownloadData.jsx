import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BigInput, BigSelect, Field } from "@/components/ui/big-input";
import { Button } from "@/components/ui/button";
import { countDownload, downloadData } from "@/lib/admin-fns";
import { indiaTime } from "@/lib/departure";
import { columnsOf, EXPORTS } from "@/lib/export-columns";
import { Facts, Heading, Note, Tick, useStaffAction } from "./parts";

function save({ name, csv }) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export default function DownloadData() {
  const today = indiaTime().date, count = useServerFn(countDownload);
  const [what, setWhat] = useState("people");
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const [priv, setPriv] = useState(false);
  const [reason, setReason] = useState("");
  const range = { what, from, to }, valid = !!from && !!to && from <= to;
  const rows = useQuery({ queryKey: ["admin", "rows", range], queryFn: () => count({ data: range }), enabled: valid });
  const get = useStaffAction(downloadData, () => `${EXPORTS[what].name} downloaded.`, (_, res) => save(res));
  const n = rows.data?.rows, tooMany = n > rows.data?.most, needsWhy = priv && reason.trim().length < 3;
  return <>
    <Heading title="Download data" sub="People, rides, payments and reports" />
    <Field label="What"><BigSelect value={what} onChange={(e) => setWhat(e.target.value)}>{Object.entries(EXPORTS).map(([id, { name }]) => <option key={id} value={id}>{name}</option>)}</BigSelect></Field>
    <div className="grid grid-cols-2 gap-2 md:gap-3">
      <Field label="From"><BigInput type="date" value={from} max={to || undefined} className="min-w-0 px-2.5 text-base md:px-4 md:text-lg" onChange={(e) => setFrom(e.target.value)} /></Field>
      <Field label="To"><BigInput type="date" value={to} min={from || undefined} className="min-w-0 px-2.5 text-base md:px-4 md:text-lg" onChange={(e) => setTo(e.target.value)} /></Field>
    </div>
    <Tick checked={priv} onChange={setPriv}>Include phone numbers and emails</Tick>
    {priv && <Field label="Why do you need them?"><BigInput value={reason} maxLength={200} placeholder="For example, police request" onChange={(e) => setReason(e.target.value)} /></Field>}
    <Facts facts={[["Rows", !valid ? "Pick two dates in order" : rows.isError ? "Couldn't count" : n === undefined ? "Counting…" : tooMany ? `${n.toLocaleString("en-IN")}. Pick fewer days, up to ${rows.data.most.toLocaleString("en-IN")} rows.` : n.toLocaleString("en-IN")],
      ["Columns", columnsOf(what, priv).map(([head]) => head).join(", ")]]} />
    <Note>Opens in Excel. ID photos are never included. Every download is saved in Activity.</Note>
    <Button type="button" variant="brand" size="xl" className="mt-5 w-full" disabled={!valid || !n || tooMany || needsWhy || get.isPending} onClick={() => get.mutate({ ...range, private: priv, reason: priv ? reason.trim() : "" })}>
      {get.isPending ? "Preparing…" : `Download ${EXPORTS[what].name.toLowerCase()}`}</Button>
  </>;
}
