import { requireEmployee } from "@/auth";
import { BadRequest, isUuid, salesApi } from "@/lib/sales/http";
import { getOffer, getOfferFile, setOfferFile } from "@/lib/sales/store";
import { OFFER_FILE_MAX_BYTES, OFFER_FILE_TYPES } from "@/lib/sales/types";
import { fileResponse } from "@/lib/sales/file-response";

type Ctx = { params: Promise<{ id: string }> };

/** The attached file, for the team. Clients get it through the offer link. */
export async function GET(_req: Request, { params }: Ctx) {
  if (!(await requireEmployee())) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  const file = isUuid(id) ? await getOfferFile({ id }).catch(() => null) : null;
  return file ? fileResponse(file) : new Response("Not found", { status: 404 });
}

/** Attaches a ready-made offer file. The body is the file itself; its name comes in the X-File-Name header, URL-encoded. */
export async function PUT(req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id) || !(await getOffer(id))) return null;
    let name: string;
    try {
      name = decodeURIComponent(req.headers.get("x-file-name") ?? "");
    } catch {
      throw new BadRequest("Neispravno ime fajla.");
    }
    name = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").trim().slice(0, 150);
    const type = OFFER_FILE_TYPES[name.split(".").pop()?.toLowerCase() ?? ""];
    if (!name || !type) throw new BadRequest("Fajl može biti PDF, Word, Excel, JPG ili PNG.");
    const data = Buffer.from(await req.arrayBuffer());
    if (data.length === 0) throw new BadRequest("Fajl je prazan.");
    if (data.length > OFFER_FILE_MAX_BYTES) throw new BadRequest("Fajl je veći od 4 MB.");
    await setOfferFile(id, { name, type, data });
    return { offer: await getOffer(id) };
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id) || !(await getOffer(id))) return null;
    await setOfferFile(id, null);
    return { offer: await getOffer(id) };
  });
}
