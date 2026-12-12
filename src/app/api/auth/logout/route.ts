import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();

  const url = new URL("/", request.url);
  const response = NextResponse.redirect(url, { status: 303 });
  // Modern Web Guidance Security §3.8: ensure full session & cache termination on logout
  response.headers.set("Clear-Site-Data", '"cookies", "storage", "cache"');
  return response;
}
