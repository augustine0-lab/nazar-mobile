import { NextResponse, type NextRequest } from "next/server";
import { isView, reopenPage, VIEW_HEADER, VIEW_PARAM } from "@/lib/show/view";

/** Only pages of the show's stage (see lib/show/view): with a person in the address, or opened in a frame. */
export const config = {
  matcher: [
    { source: "/((?!_next/|api/).*)", has: [{ type: "query", key: "nzas" }] },
    { source: "/((?!_next/|api/).*)", has: [{ type: "header", key: "sec-fetch-dest", value: "iframe" }] },
  ],
};

export function middleware(req: NextRequest) {
  const view = req.nextUrl.searchParams.get(VIEW_PARAM);
  if (!isView(view)) return new NextResponse(reopenPage, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  const headers = new Headers(req.headers);
  headers.set(VIEW_HEADER, view);
  return NextResponse.next({ request: { headers } });
}
