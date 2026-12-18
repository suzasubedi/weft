// Vercel Function: GET /api/product?url=<product page link>
import { handleProductRequest } from "../server/readProduct.js";

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url).searchParams.get("url");
  const { status, body } = await handleProductRequest(url);
  return Response.json(body, {
    status,
    headers: {
      // Cache successful reads at the edge for an hour; the same link gives the same answer.
      "Cache-Control": status === 200 ? "public, s-maxage=3600" : "no-store",
    },
  });
}
