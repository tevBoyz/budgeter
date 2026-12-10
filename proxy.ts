import { NextResponse, type NextRequest } from "next/server";

// If APP_PASSWORD is set, the browser asks for a password before showing the app.
// Any username works; the password must match. Leave it unset for local development.
export function proxy(req: NextRequest) {
  const pw = process.env.APP_PASSWORD;
  if (!pw) return NextResponse.next();
  const h = req.headers.get("authorization") || "";
  if (h.startsWith("Basic ")) {
    try {
      const s = atob(h.slice(6));
      if (s.slice(s.indexOf(":") + 1) === pw) return NextResponse.next();
    } catch {}
  }
  return new NextResponse("Password required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Our budget", charset="UTF-8"' },
  });
}

export const config = { matcher: "/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon|manifest.webmanifest).*)" };
