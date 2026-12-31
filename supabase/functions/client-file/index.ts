import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.23.8";

const Body = z.object({ token: z.string().uuid(), file_id: z.string().uuid() });
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

/** Gives a client a short-lived link to one file shared with them. Their private page link is what proves who they are. */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return reply(400, { error: "That request isn't valid." });
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: client, error } = await db.from("clients").select("id, owner_user_id").eq("portal_token", parsed.data.token).is("removed_at", null).maybeSingle();
    if (error) throw error;
    const { data: file, error: fileError } = client
      ? await db.from("client_files").select("path, name, owner_user_id").eq("id", parsed.data.file_id).eq("client_id", client.id).maybeSingle()
      : { data: null, error: null };
    if (fileError) throw fileError;
    if (!client || !file || file.owner_user_id !== client.owner_user_id || !file.path.startsWith(`${client.owner_user_id}/clients/`)) {
      return reply(404, { error: "This file is no longer available." });
    }
    const { data, error: linkError } = await db.storage.from("home-office-files").createSignedUrl(file.path, 300, { download: file.name });
    if (linkError) throw linkError;
    return reply(200, { url: data.signedUrl });
  } catch (e) {
    console.error("client-file", e);
    return reply(500, { error: "The file didn't open. Please try again." });
  }
});
