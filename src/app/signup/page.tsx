import { AuthFlow } from "@/components/auth-flow";
import { authProviders } from "@/lib/auth-settings";

export const metadata = { title: "Create account" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next = "/" } = await searchParams;
  const safe = next.startsWith("/") && !next.startsWith("//") ? next : "/";
  const { google } = await authProviders();
  return <AuthFlow next={safe} title="Create your account" googleEnabled={google} />;
}
