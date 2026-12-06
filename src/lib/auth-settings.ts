/** Reads which sign-in providers are switched on in Supabase Auth (public endpoint). */
export async function authProviders(): Promise<{ google: boolean }> {
  try {
    const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
      next: { revalidate: 60 },
    });
    const j = await r.json();
    return { google: !!j?.external?.google };
  } catch {
    return { google: false };
  }
}
