import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BigInput, Field } from "@/components/ui/big-input";
import { Button } from "@/components/ui/button";
import { getAppConfig, setAppConfig } from "@/lib/server-fns";
import ListState from "./ListState";
import { Heading, Note, useStaffAction } from "./parts";

function Form({ saved }) {
  const cache = useQueryClient();
  const [link, setLink] = useState(saved);
  const save = useStaffAction(setAppConfig, () => "Saved.", () => cache.invalidateQueries({ queryKey: ["app-config"] }));
  const url = link.trim(), bad = !!url && !(URL.canParse(url) && url.startsWith("https://"));
  return <>
    <Field label="Download link"><BigInput type="url" inputMode="url" value={link} maxLength={400} placeholder="https://ridezy.live/ridezy.apk" onChange={(e) => setLink(e.target.value)} /></Field>
    {bad && <p role="alert" className="mt-2 text-[15px] font-bold text-wrong">Use a full link that starts with https://</p>}
    <Note>People on Android see it when they install Ridezy. Leave it empty to hide it.</Note>
    <Button type="button" variant="brand" size="xl" className="mt-5 w-full" disabled={bad || url === saved || save.isPending} onClick={() => save.mutate({ apk_download_url: url })}>{save.isPending ? "Saving…" : "Save"}</Button>
  </>;
}

export default function AndroidApp() {
  const load = useServerFn(getAppConfig);
  const config = useQuery({ queryKey: ["app-config"], queryFn: () => load() });
  return <>
    <Heading title="Android app" sub="The download link" />
    <div className="mt-4"><ListState query={config} items={[1]}>{config.data && <Form key={config.data.apk_download_url} saved={config.data.apk_download_url} />}</ListState></div>
  </>;
}
