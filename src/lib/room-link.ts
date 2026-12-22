import "server-only";
import { headers } from "next/headers";
import QRCode from "qrcode";

/** A page people in the room open from their phones, `/shelf/123456`: its QR code and the address to type by hand. */
export async function roomLink(path: string) {
  const h = await headers();
  // The address the teacher uses now.
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto")?.split(",")[0] ?? (host.startsWith("localhost") ? "http" : "https");
  return {
    // Drawn here, on our server: the address goes to no outside service.
    qr: await QRCode.toString(`${proto}://${host}${path}`, { type: "svg", margin: 1, errorCorrectionLevel: "M" }),
    door: `${host}${path.replace(/\/\d+$/, "")}`,
  };
}
