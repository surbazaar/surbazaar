import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

/** The admin account runs the marketplace and cannot buy or sell: send it to the admin panel. */
export async function redirectAdmin() {
  const { profile } = await getSession();
  if (profile?.role === "admin") redirect("/admin");
}
