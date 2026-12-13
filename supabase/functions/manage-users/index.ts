const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface RequestBody {
  action: "create" | "reset_password" | "delete" | "sign_in";
  requestorId?: string;
  userId?: string;
  email?: string;
  password?: string;
  fullName?: string;
  role?: string;
  targetId?: string;
  identifier?: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const body: RequestBody = await req.json();
    const { action } = body;

    if (action === "sign_in") {
      // Fallback sign-in: verify credentials server-side, then mint a session.
      const { identifier, password } = body;
      if (!identifier || !password) {
        return new Response(JSON.stringify({ error: "Missing credentials." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const admin = createAdminClient();
      const { data: resolved, error: verifyErr } = await admin
        .rpc("verify_login", { identifier, password });
      if (verifyErr || !resolved) {
        return new Response(JSON.stringify({ error: "Invalid credentials." }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const email = String(resolved);

      const mintSession = async () => {
        return await fetch(`${Deno.env.get("SUPABASE_URL")!}/auth/v1/token?grant_type=password`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: Deno.env.get("SUPABASE_ANON_KEY")!,
          },
          body: JSON.stringify({ email, password }),
        });
      };

      let sessionRes = await mintSession();
      let sessionBody = await sessionRes.json();

      // If the auth server cannot query the account (malformed manually-created
      // row), rebuild the account through the admin API and retry once.
      if (!sessionRes.ok && /database error|schema/i.test(String(sessionBody.error_description ?? sessionBody.msg ?? sessionBody.error ?? ""))) {
        const { data: dirRow } = await admin
          .from("app_users")
          .select("id, user_id, role, full_name")
          .eq("email", email)
          .maybeSingle();
        if (dirRow) {
          await admin.auth.admin.deleteUser(dirRow.id);
          const { data: recreated, error: createErr } = await admin.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            user_metadata: { full_name: dirRow.full_name },
            app_metadata: { role: dirRow.role },
          });
          if (!createErr && recreated.user) {
            await admin.from("app_users").upsert({
              id: recreated.user.id,
              user_id: dirRow.user_id,
              email,
              full_name: dirRow.full_name,
              role: dirRow.role,
              is_active: true,
            });
            sessionRes = await mintSession();
            sessionBody = await sessionRes.json();
          }
        }
      }

      if (!sessionRes.ok || !sessionBody.access_token) {
        const detail = sessionBody.error_description ?? sessionBody.msg ?? sessionBody.error ?? `HTTP ${sessionRes.status}`;
        return new Response(JSON.stringify({ error: `Session start failed: ${detail}` }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          session: {
            access_token: sessionBody.access_token,
            refresh_token: sessionBody.refresh_token,
            expires_in: sessionBody.expires_in,
            token_type: sessionBody.token_type,
            user: sessionBody.user,
          },
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const { requestorId } = body;

    if (!requestorId) {
      return new Response(JSON.stringify({ error: "Missing requestor." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createAdminClient();

    // Verify the requestor directly with the auth service: the caller's own
    // signed-in credential must resolve to a real login. This does not depend
    // on database policies, so it works for every signed-in super admin.
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    let requestorAuthId: string | null = null;
    if (token) {
      const { data: identity, error: idErr } = await adminClient.auth.getUser(token);
      if (!idErr && identity?.user) requestorAuthId = identity.user.id;
    }
    if (!requestorAuthId) {
      return new Response(JSON.stringify({ error: "Your session has expired. Please sign in again and retry." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: me, error: meErr } = await adminClient
      .from("app_users")
      .select("id, role, is_active")
      .eq("id", requestorAuthId)
      .maybeSingle();

    if (meErr || !me || me.role !== "super_admin" || !me.is_active || me.id !== requestorId) {
      return new Response(JSON.stringify({ error: "Only active super administrators can create or manage user IDs." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "create") {
      const { userId, email, password, fullName, role } = body;
      if (!userId || !email || !password || !fullName || !role) {
        return new Response(JSON.stringify({ error: "Missing fields for user creation." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (password.length < 6) {
        return new Response(JSON.stringify({ error: "Password must be at least 6 characters." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (!["super_admin", "business_founder", "office_manager", "posc", "prorc"].includes(role)) {
        return new Response(JSON.stringify({ error: "Invalid role." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      // Hierarchy: only super admins may mint another super admin; every
      // other role (office manager, POSC, PrOrC) sits below manager level
      // and can only be created by a super admin.
      if (role === "super_admin") {
        return new Response(JSON.stringify({ error: "New super admins must be added directly in the database by an existing super admin." }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Friendly duplicate checks before touching the auth service.
      const { data: existingEmail } = await adminClient
        .from("app_users")
        .select("id")
        .ilike("email", email)
        .maybeSingle();
      if (existingEmail) {
        return new Response(JSON.stringify({ error: `A login with the email ${email} already exists.` }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { data: existingId } = await adminClient
        .from("app_users")
        .select("id")
        .ilike("user_id", userId)
        .maybeSingle();
      if (existingId) {
        return new Response(JSON.stringify({ error: `The user ID "${userId}" is already taken. Pick a different one.` }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
        app_metadata: { role },
      });
      if (createErr) {
        const msg = /already registered|already exists/i.test(createErr.message)
          ? `A login with the email ${email} already exists.`
          : createErr.message;
        return new Response(JSON.stringify({ error: msg }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const newUser = created.user!;
      const { error: dirErr } = await adminClient.from("app_users").insert({
        id: newUser.id,
        user_id: userId,
        email,
        full_name: fullName,
        role,
      });
      if (dirErr) {
        await adminClient.auth.admin.deleteUser(newUser.id);
        return new Response(JSON.stringify({ error: dirErr.message }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ ok: true, id: newUser.id }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "reset_password") {
      const { targetId, password } = body;
      if (!targetId || !password || password.length < 6) {
        return new Response(JSON.stringify({ error: "Password must be at least 6 characters." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { error: upErr } = await adminClient.auth.admin.updateUserById(targetId, { password });
      if (upErr) {
        return new Response(JSON.stringify({ error: upErr.message }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "delete") {
      const { targetId } = body;
      if (!targetId) {
        return new Response(JSON.stringify({ error: "Missing target user." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (targetId === requestorId) {
        return new Response(JSON.stringify({ error: "You cannot delete your own account." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { error: delErr } = await adminClient.auth.admin.deleteUser(targetId);
      if (delErr) {
        return new Response(JSON.stringify({ error: delErr.message }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      // app_users row cascades via FK ON DELETE CASCADE.
      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Unknown action." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Server error." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});

import { createClient } from "npm:@supabase/supabase-js@2.57.4";

function createAdminClient() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}
