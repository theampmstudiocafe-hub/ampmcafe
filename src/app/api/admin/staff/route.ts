import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRole, NO_STORE_HEADERS } from "@/lib/auth/session";
import { OWNER_ONLY_ROLES, STAFF_ROLES, getRoleLabel } from "@/lib/auth/roles";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";

const StaffRoleEnum = z.enum(["owner", "kitchen_staff", "cafe_front_desk", "reception"]);

const CreateStaffLoginSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required"),
  email: z.string().trim().email("Valid login email is required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role: StaffRoleEnum,
  jobTitle: z.string().trim().optional(),
  phone: z.string().trim().optional(),
});

const UpdateStaffLoginSchema = z.object({
  userId: z.string().uuid("Valid user ID is required"),
  role: StaffRoleEnum.optional(),
  password: z.string().min(6, "Password must be at least 6 characters").optional(),
  isActive: z.boolean().optional(),
  fullName: z.string().trim().min(2).optional(),
});

function departmentForRole(role: z.infer<typeof StaffRoleEnum>): string {
  switch (role) {
    case "owner":
      return "management";
    case "kitchen_staff":
      return "kitchen";
    case "cafe_front_desk":
      return "cafe";
    case "reception":
      return "reception";
  }
}

export async function GET() {
  const auth = await requireRole(OWNER_ONLY_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const { supabase, user } = auth;
    const isOwner = user.roles.includes("owner");

    // Read real staff records from Postgres via user-scoped RLS client
    const [{ data: staffRows, error: staffErr }, { data: rolesRows }] =
      await Promise.all([
        supabase
          .from("staff_members")
          .select(`
            id,
            user_id,
            employee_id,
            department,
            job_title,
            hourly_rate_inr,
            monthly_salary_inr,
            emergency_contact,
            date_of_joining,
            is_active,
            profiles (
              full_name,
              display_name,
              email,
              phone
            )
          `)
          .order("date_of_joining", { ascending: true }),
        supabase.from("user_roles").select("user_id, role"),
      ]);

    if (staffErr) {
      return NextResponse.json(
        { success: false, error: staffErr.message },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const roleByUser = new Map<string, string>();
    for (const r of rolesRows || []) {
      if (!roleByUser.has(r.user_id)) roleByUser.set(r.user_id, r.role);
    }

    const sanitizedStaff = (staffRows || []).map((s: any) => {
      const prof = s.profiles || {};
      const ec = s.emergency_contact || {};
      return {
        id: s.id,
        user_id: s.user_id,
        employee_id: s.employee_id,
        name: prof.full_name || prof.display_name || s.employee_id,
        job_title: s.job_title,
        department: s.department,
        role: roleByUser.get(s.user_id) || "staff",
        email: prof.email || "",
        phone: prof.phone || "",
        date_of_joining: s.date_of_joining,
        is_active: Boolean(s.is_active),
        hourly_rate_inr: isOwner ? s.hourly_rate_inr : null,
        monthly_salary_inr: isOwner ? s.monthly_salary_inr : null,
        emergency_contact: {
          name: ec.name || "Not on file",
          relation: ec.relation || "",
          phone: ec.phone || "",
        },
      };
    });

    return NextResponse.json(
      {
        success: true,
        staff: sanitizedStaff,
        caller_role: user.role,
        caller_id: user.id,
        owner_security_active: !isOwner,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to fetch staff directory" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(OWNER_ONLY_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const parsed = CreateStaffLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.errors[0]?.message || "Invalid staff login details" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { fullName, password, role, jobTitle, phone } = parsed.data;
    const email = parsed.data.email.toLowerCase();
    const adminClient = createServiceRoleClient();

    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

    if (createErr || !created?.user) {
      return NextResponse.json(
        { success: false, error: createErr?.message || "Failed to create auth account" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const userId = created.user.id;
    const displayName = fullName.split(/\s+/)[0] || fullName;

    const { error: profErr } = await adminClient.from("profiles").upsert({
      id: userId,
      email,
      full_name: fullName,
      display_name: displayName,
      phone: phone || null,
      is_banned: false,
    });

    if (profErr) {
      return NextResponse.json(
        { success: false, error: profErr.message },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    await adminClient.from("user_roles").delete().eq("user_id", userId);
    const { error: roleErr } = await adminClient.from("user_roles").insert({
      user_id: userId,
      role,
    });

    if (roleErr) {
      return NextResponse.json(
        { success: false, error: roleErr.message },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const employeeId = `AMPM-${role.slice(0, 3).toUpperCase()}-${userId.slice(0, 6).toUpperCase()}`;
    const { error: staffErr } = await adminClient.from("staff_members").insert({
      user_id: userId,
      employee_id: employeeId,
      department: departmentForRole(role),
      job_title: jobTitle || getRoleLabel(role),
      is_active: true,
    });

    if (staffErr) {
      return NextResponse.json(
        { success: false, error: staffErr.message },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        user: { id: userId, email, fullName, role, employeeId },
      },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to appoint staff login" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireRole(OWNER_ONLY_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const parsed = UpdateStaffLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.errors[0]?.message || "Invalid update payload" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { userId, role, password, isActive, fullName } = parsed.data;

    if (
      userId === auth.user.id &&
      ((role && role !== "owner") || isActive === false)
    ) {
      return NextResponse.json(
        { success: false, error: "You cannot demote or deactivate your own active Owner account." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const adminClient = createServiceRoleClient();

    if (password) {
      const { error: pwErr } = await adminClient.auth.admin.updateUserById(userId, {
        password,
      });
      if (pwErr) {
        return NextResponse.json(
          { success: false, error: pwErr.message },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
    }

    if (role && STAFF_ROLES.includes(role)) {
      await adminClient.from("user_roles").delete().eq("user_id", userId);
      const { error: roleErr } = await adminClient.from("user_roles").insert({
        user_id: userId,
        role,
      });
      if (roleErr) {
        return NextResponse.json(
          { success: false, error: roleErr.message },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }
      await adminClient
        .from("staff_members")
        .update({ department: departmentForRole(role) })
        .eq("user_id", userId);
    }

    const profileUpdates: Record<string, any> = {};
    if (typeof isActive === "boolean") {
      profileUpdates.is_banned = !isActive;
      await adminClient
        .from("staff_members")
        .update({ is_active: isActive })
        .eq("user_id", userId);
    }
    if (fullName) {
      profileUpdates.full_name = fullName;
      profileUpdates.display_name = fullName.split(/\s+/)[0] || fullName;
    }

    if (Object.keys(profileUpdates).length > 0) {
      const { error: profErr } = await adminClient
        .from("profiles")
        .update(profileUpdates)
        .eq("id", userId);
      if (profErr) {
        return NextResponse.json(
          { success: false, error: profErr.message },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }
    }

    return NextResponse.json(
      { success: true },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update staff login" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
