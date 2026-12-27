import { useState } from "react";
import { Clock, Download, IndianRupee, Megaphone, Smartphone, Users } from "lucide-react";
import { usePhone } from "@/hooks/use-phone";
import Activity from "./Activity";
import AndroidApp from "./AndroidApp";
import DownloadData from "./DownloadData";
import MessagePeople from "./MessagePeople";
import { Row, Split } from "./parts";
import Prices from "./Prices";
import Staff from "./Staff";

const TOOLS = [
  [IndianRupee, "Prices", "What hosts can charge for each km", Prices],
  [Megaphone, "Message everyone", "In the app and by email", MessagePeople],
  [Download, "Download data", "People, rides, payments and reports", DownloadData],
  [Users, "Staff", "Who has access, and how they log in", Staff],
  [Clock, "Activity", "What staff have done", Activity],
  [Smartphone, "Android app", "The download link", AndroidApp],
];

export default function Manage({ here, onPeople }) {
  const phone = usePhone();
  const [at, setAt] = useState(0);
  const [sheet, setSheet] = useState(false);
  const [, title, , Tool] = TOOLS[at];
  return (
    <Split label="Manage" title={title} open={here && sheet} onOpenChange={setSheet}
      list={TOOLS.map(([icon, name, line], i) => <Row key={name} icon={icon} title={name} line={line} selected={!phone && i === at} onSelect={() => { setAt(i); setSheet(true); }} />)}>
      <Tool onPeople={onPeople} />
    </Split>
  );
}
