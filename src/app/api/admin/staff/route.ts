import { NextResponse } from "next/server";
import { requireRole, NO_STORE_HEADERS } from "@/lib/auth/session";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireRole(MANAGEMENT_ROLES);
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
