import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

// The old Vercel address forwards visitors to the real domain.
// Off until surbazaar.pk resolves everywhere (.pk DNS still spreading); flip to true then.
const REDIRECT_OLD_HOST = false;
const OLD_HOST = "surbazaar.vercel.app";
const SITE = "https://surbazaar.pk";

export async function proxy(request: NextRequest) {
  const host = request.headers.get("host");
  if (REDIRECT_OLD_HOST && host === OLD_HOST && !request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.redirect(`${SITE}${request.nextUrl.pathname}${request.nextUrl.search}`, 308);
  }
  return updateSession(request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp3)$).*)"],
};
