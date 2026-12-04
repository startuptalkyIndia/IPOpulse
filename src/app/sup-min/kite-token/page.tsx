import { redirect } from "next/navigation";
import KiteTokenClient from "./KiteTokenClient";
import { isLiveAdmin } from "@/lib/admin-live-guard";

// Server guard (audit MEDIUM M28): this admin page shipped as a bare client
// component with no server-side auth check. Gate it like the other /sup-min pages.
export default async function KiteTokenPage() {
  if (!(await isLiveAdmin())) redirect("/sup-min");
  return <KiteTokenClient />;
}
