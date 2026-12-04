import { redirect } from "next/navigation";
import AiSettingsClient from "./AiSettingsClient";
import { isLiveAdmin } from "@/lib/admin-live-guard";

// Server guard (matches kite-token / fyers-token pattern): this page flips
// which AI billing path the whole product uses, so session alone isn't enough.
export default async function AiSettingsPage() {
  if (!(await isLiveAdmin())) redirect("/sup-min");
  return <AiSettingsClient />;
}
