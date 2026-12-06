import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "Welcome" };

export default async function WelcomePage() {
  const { supabase, user, profile } = await requireUser("/welcome");
  const { data: producer } = await supabase.from("producer_profiles").select("status").eq("user_id", user.id).maybeSingle();
  const name = profile.display_name?.split(" ")[0] || "there";

  return (
    <div className="space-y-10">
      <PageHeader eyebrow="Account ready" title={`Welcome, ${name}.`} accent="Let's make noise." sub="What would you like to do first?" />

      <div className="grid gap-5 sm:grid-cols-2">
        <Link href="/beats" className="card card-hover group relative overflow-hidden p-7">
          <div className="glow pointer-events-none absolute inset-0 opacity-0 transition group-hover:opacity-100" />
          <div className="relative">
            <IconBubble><path d="M3 14v-2a9 9 0 0 1 18 0v2" /><rect x="3" y="14" width="4" height="7" rx="1.5" /><rect x="17" y="14" width="4" height="7" rx="1.5" /></IconBubble>
            <h2 className="h-display mt-5 text-2xl group-hover:text-saffron">I want to buy beats</h2>
            <p className="mt-2 text-sm text-muted">Browse by genre, mood and BPM. Pay in PKR and get your files plus a licence PDF.</p>
            <span className="btn-primary mt-6">Browse beats →</span>
          </div>
        </Link>

        <Link href={producer?.status === "approved" ? "/studio" : "/sell"} className="card card-hover group relative overflow-hidden p-7">
          <div className="glow pointer-events-none absolute inset-0 opacity-0 transition group-hover:opacity-100" />
          <div className="relative">
            <IconBubble><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M7 5v8M11 5v8M15 5v8M19 5v8" /></IconBubble>
            <h2 className="h-display mt-5 text-2xl group-hover:text-saffron">I make beats</h2>
            <p className="mt-2 text-sm text-muted">
              {producer
                ? producer.status === "approved"
                  ? "Upload beats and track your sales."
                  : "Selling is paused on your account."
                : "Start selling in a minute — no approval. Keep 80% of every sale, paid to JazzCash, Easypaisa or bank."}
            </p>
            <span className="btn-ghost mt-6">
              {producer?.status === "approved" ? "Open studio →" : producer ? "Learn more →" : "Start selling →"}
            </span>
          </div>
        </Link>
      </div>

      <p className="text-sm text-muted">
        You can always reach these from the top menu: <b className="text-sand">Tracks</b>, <b className="text-sand">Start selling</b>,
        and <b className="text-sand">My licences</b> in your account menu.
      </p>
    </div>
  );
}

function IconBubble({ children }: { children: React.ReactNode }) {
  return (
    <span className="grid h-14 w-14 place-items-center rounded-2xl bg-saffron/15 text-saffron ring-1 ring-saffron/30">
      <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
    </span>
  );
}
