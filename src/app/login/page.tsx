import { AuthFlow } from "@/components/auth-flow";
import { authProviders } from "@/lib/auth-settings";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next = "/", error } = await searchParams;
  const safe = next.startsWith("/") && !next.startsWith("//") ? next : "/";
  const { google } = await authProviders();
  return <AuthFlow next={safe} title="Continue with" googleEnabled={google} linkError={!!error} />;
}
