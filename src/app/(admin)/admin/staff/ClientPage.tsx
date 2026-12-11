"use client";

import React, { useState, useEffect } from "react";
import {
  UserCheck,
  Search,
  Filter,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Eye,
  EyeOff,
  Briefcase,
  Phone,
  Mail,
  Calendar,
  IndianRupee,
  Lock,
  Sparkles,
  Users,
  CheckCircle2,
  Clock,
  HeartHandshake,
  UserPlus,
  KeyRound,
} from "lucide-react";
import { getRoleLabel } from "@/lib/auth/roles";

const ASSIGNABLE_STAFF_ROLES = [
  { value: "owner", label: "Owner (Full Access)" },
  { value: "kitchen_staff", label: "Kitchen Staff (KDS Only)" },
  { value: "cafe_front_desk", label: "Café Front Desk (POS & Tables)" },
  { value: "reception", label: "Reception (Bookings & Members)" },
] as const;

interface EmergencyContact {
  name: string;
  relation: string;
  phone: string;
}

interface StaffMember {
  id: string;
  user_id: string;
  employee_id: string;
  name: string;
  job_title: string;
  department: string;
  role: string;
  email: string;
  phone: string;
  date_of_joining: string;
  is_active: boolean;
  hourly_rate_inr: number | null;
  monthly_salary_inr: number | null;
  emergency_contact: EmergencyContact;
}

export default function AdminStaffPage() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [isOwnerView, setIsOwnerView] = useState(true);
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newFullName, setNewFullName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<string>("kitchen_staff");
  const [newJobTitle, setNewJobTitle] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const [editRole, setEditRole] = useState<string>("kitchen_staff");
  const [resetPassword, setResetPassword] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [editMessage, setEditMessage] = useState<string | null>(null);

  const fetchStaff = () => {
    setLoading(true);
    fetch("/api/admin/staff")
      .then((res) => res.json())
      .then((res) => {
        if (res.success) {
          setStaff(res.staff);
          setIsOwnerView(!res.owner_security_active);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchStaff();
  }, []);

  useEffect(() => {
    if (selectedStaff) {
      setEditRole(selectedStaff.role);
      setResetPassword("");
      setEditMessage(null);
    }
  }, [selectedStaff]);

  const handleCreateStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    setFormSaving(true);
    try {
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: newFullName,
          email: newEmail,
          password: newPassword,
          role: newRole,
          jobTitle: newJobTitle || undefined,
          phone: newPhone || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to create staff login");
      }
      setFormSuccess(`Created login for ${newEmail} (${getRoleLabel(newRole)})`);
      setNewFullName("");
      setNewEmail("");
      setNewPassword("");
      setNewJobTitle("");
      setNewPhone("");
      setCreateOpen(false);
      fetchStaff();
    } catch (err: any) {
      setFormError(err?.message || "Failed to create staff login");
    } finally {
      setFormSaving(false);
    }
  };

  const handleUpdateStaffLogin = async (updates: {
    role?: string;
    password?: string;
    isActive?: boolean;
  }) => {
    if (!selectedStaff) return;
    setEditSaving(true);
    setEditMessage(null);
    try {
      const res = await fetch("/api/admin/staff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: selectedStaff.user_id,
          ...updates,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to update staff login");
      }
      setEditMessage("Staff login updated successfully.");
      setResetPassword("");
      fetchStaff();
      if (updates.role) {
        setSelectedStaff((prev) => (prev ? { ...prev, role: updates.role! } : null));
      }
      if (typeof updates.isActive === "boolean") {
        setSelectedStaff((prev) => (prev ? { ...prev, is_active: updates.isActive! } : null));
      }
    } catch (err: any) {
      setEditMessage(err?.message || "Failed to update staff login");
    } finally {
      setEditSaving(false);
    }
  };

  const filteredStaff = staff.filter((member) => {
    const matchesSearch =
      member.name.toLowerCase().includes(search.toLowerCase()) ||
      member.job_title.toLowerCase().includes(search.toLowerCase()) ||
      member.employee_id.toLowerCase().includes(search.toLowerCase());
    const matchesDept =
      departmentFilter === "all" || member.department === departmentFilter;
    return matchesSearch && matchesDept;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border-subtle">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-brand-pill bg-success-soft text-success text-[11px] font-semibold uppercase tracking-wider border border-success/30 mb-2">
            <UserCheck className="w-3.5 h-3.5 text-success" />
            Human Resources &amp; Governance
          </div>
          <h1 className="text-3xl font-heading text-text">
            Staff &amp; Practitioner Directory
          </h1>
          <p className="text-xs text-muted font-light mt-1">
            Live staff records from Postgres. Compensation is strictly enforced server-side for the owner role.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-brand-md bg-surface-muted border border-border-subtle text-xs text-text">
            {isOwnerView ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5 text-success" />
                <span className="font-medium">Owner Access Verified</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5 text-accent" />
                <span className="font-medium">Payroll Masked (Non-Owner)</span>
              </>
            )}
          </div>
          {isOwnerView && (
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setCreateOpen((v) => !v);
              }}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-brand-md bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-semibold transition-colors"
            >
              <UserPlus className="w-4 h-4 text-accent" />
              <span>Appoint Staff Login</span>
            </button>
          )}
        </div>
      </div>

      {formSuccess && (
        <div className="p-3.5 rounded-brand-md bg-success-soft border border-success/30 text-success text-xs flex items-center justify-between gap-3">
          <span>{formSuccess}</span>
          <button
            type="button"
            onClick={() => setFormSuccess(null)}
            className="text-success hover:underline font-medium"
          >
            Dismiss
          </button>
        </div>
      )}

      {createOpen && isOwnerView && (
        <form
          onSubmit={handleCreateStaffLogin}
          className="p-5 rounded-brand-lg bg-surface border border-border-subtle shadow-brand-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-heading font-semibold text-text">
                Appoint New Staff Login
              </h2>
              <p className="text-xs text-muted">
                Assign login email, password, and strict workspace role. Public signup is restricted to members only.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="text-xs text-muted hover:text-text"
            >
              Cancel
            </button>
          </div>

          {formError && (
            <div className="p-3 rounded-brand-sm bg-error-soft border border-error/30 text-xs text-error">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
                placeholder="e.g. Rahul Joshi"
                className="w-full px-3 py-2 bg-surface-muted/40 border border-border rounded-brand-sm text-sm text-text"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-1">
                Login Email / ID *
              </label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="e.g. kitchen@ampm.com"
                className="w-full px-3 py-2 bg-surface-muted/40 border border-border rounded-brand-sm text-sm text-text"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-1">
                Password (min 6 chars) *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 bg-surface-muted/40 border border-border rounded-brand-sm text-sm text-text"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-1">
                Role &amp; Workspace *
              </label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                className="w-full px-3 py-2 bg-surface-muted/40 border border-border rounded-brand-sm text-sm text-text"
              >
                {ASSIGNABLE_STAFF_ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-1">
                Job Title (optional)
              </label>
              <input
                type="text"
                value={newJobTitle}
                onChange={(e) => setNewJobTitle(e.target.value)}
                placeholder="e.g. Head Chef"
                className="w-full px-3 py-2 bg-surface-muted/40 border border-border rounded-brand-sm text-sm text-text"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-1">
                Phone (optional)
              </label>
              <input
                type="text"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="+91 98..."
                className="w-full px-3 py-2 bg-surface-muted/40 border border-border rounded-brand-sm text-sm text-text"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={formSaving}
              className="min-h-[44px] px-5 py-2 rounded-brand-md bg-accent hover:bg-accent-hover text-primary-foreground text-xs font-semibold disabled:opacity-50"
            >
              {formSaving ? "Creating Login..." : "Create Staff Login"}
            </button>
          </div>
        </form>
      )}

      {/* Security Banner if Masked */}
      {!isOwnerView && (
        <div className="p-4 rounded-brand-md bg-accent-soft border border-accent/30 text-text text-xs flex items-center gap-3">
          <ShieldAlert className="w-5 h-5 text-accent flex-shrink-0" />
          <div>
            <span className="font-semibold">Security Governance Active (Amendment 6):</span>{" "}
            You are viewing the staff directory with non-owner credentials. Base salaries and hourly rates are strictly redacted at the API boundary to safeguard payroll confidentiality.
          </div>
        </div>
      )}

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="relative w-full sm:w-96">
          <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by name, title, or employee ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-surface border border-border rounded-brand-md text-xs text-text placeholder-muted focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto pb-2 sm:pb-0">
          {[
            { id: "all", label: "All Staff" },
            { id: "management", label: "Owner" },
            { id: "kitchen", label: "Kitchen Staff" },
            { id: "cafe", label: "Café Front Desk" },
            { id: "reception", label: "Reception" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setDepartmentFilter(tab.id)}
              className={`px-3 py-1.5 rounded-brand-sm text-xs font-medium whitespace-nowrap transition-colors ${
                departmentFilter === tab.id
                  ? "bg-primary text-primary-foreground"
                  : "bg-surface-muted text-muted hover:bg-surface-muted/80 hover:text-text"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Staff Grid / Table */}
      {loading ? (
        <div className="py-20 text-center text-xs text-muted animate-pulse">
          Loading practitioner and staff records...
        </div>
      ) : filteredStaff.length === 0 ? (
        <div className="py-16 text-center rounded-brand-lg border border-dashed border-border bg-surface-muted/40">
          <Users className="w-8 h-8 text-muted/60 mx-auto mb-2" />
          <p className="text-sm font-heading text-text">No staff members found</p>
          <p className="text-xs text-muted mt-1">Try adjusting your search query or department filter</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredStaff.map((member) => (
            <div
              key={member.id}
              onClick={() => setSelectedStaff(member)}
              className="group p-5 rounded-brand-lg bg-surface border border-border-subtle hover:border-border hover:shadow-brand-md transition-all cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <span className="text-[10px] font-mono tracking-wider text-muted uppercase">
                      {member.employee_id}
                    </span>
                    <h3 className="text-base font-heading font-medium text-text group-hover:text-primary transition-colors">
                      {member.name}
                    </h3>
                    <p className="text-xs text-muted font-light mt-0.5">
                      {member.job_title}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-brand-sm text-[10px] font-medium uppercase tracking-wide border ${
                      member.department === "studio"
                        ? "bg-accent-soft text-accent border-accent/30"
                        : member.department === "kitchen"
                        ? "bg-success-soft text-success border-success/30"
                        : member.department === "front_desk"
                        ? "bg-primary-soft text-primary border-primary/30"
                        : "bg-secondary-soft text-secondary border-secondary/30"
                    }`}
                  >
                    {member.department.replace("_", " ")}
                  </span>
                </div>

                <div className="space-y-1.5 py-3 border-t border-b border-border-subtle text-xs text-muted">
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-muted flex-shrink-0" />
                    <span className="truncate">{member.email}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-muted flex-shrink-0" />
                    <span>{member.phone}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-muted flex-shrink-0" />
                    <span>Joined: {new Date(member.date_of_joining).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}</span>
                  </div>
                </div>
              </div>

              {/* Compensation Section */}
              <div className="mt-4 pt-3 flex items-center justify-between text-xs">
                <span className="text-[11px] text-muted">Compensation:</span>
                {isOwnerView ? (
                  <div className="text-right">
                    {member.monthly_salary_inr ? (
                      <div className="font-semibold text-text">
                        ₹{member.monthly_salary_inr.toLocaleString("en-IN")}/mo
                      </div>
                    ) : null}
                    {member.hourly_rate_inr ? (
                      <div className="text-[10px] text-muted">
                        ₹{member.hourly_rate_inr.toLocaleString("en-IN")}/hr (class)
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-brand-xs bg-surface-muted text-muted text-[11px] font-mono">
                    <Lock className="w-3 h-3" />
                    Owner Confidential
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Staff Dossier Drawer */}
      {selectedStaff && (
        <div className="fixed inset-0 bg-surface-dark/40 backdrop-blur-sm z-50 flex justify-end">
          <div className="w-full max-w-md bg-surface h-full shadow-brand-lg p-6 overflow-y-auto space-y-6 flex flex-col justify-between">
            <div className="space-y-6">
              <div className="flex items-start justify-between pb-4 border-b border-border-subtle">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-muted">
                    {selectedStaff.employee_id}
                  </span>
                  <h2 className="text-xl font-heading font-medium text-text">
                    {selectedStaff.name}
                  </h2>
                  <p className="text-xs text-muted">{selectedStaff.job_title}</p>
                </div>
                <button
                  onClick={() => setSelectedStaff(null)}
                  className="p-1 rounded-brand-sm text-muted hover:text-text hover:bg-surface-muted"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-4">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Employment Details
                </h4>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-brand-md bg-surface-muted/50 border border-border-subtle">
                    <span className="text-muted block text-[10px]">Department</span>
                    <span className="font-medium text-text capitalize">
                      {selectedStaff.department.replace("_", " ")}
                    </span>
                  </div>
                  <div className="p-3 rounded-brand-md bg-surface-muted/50 border border-border-subtle">
                    <span className="text-muted block text-[10px]">Status</span>
                    <span className="inline-flex items-center gap-1 font-medium text-success">
                      <CheckCircle2 className="w-3 h-3" /> Active
                    </span>
                  </div>
                  <div className="p-3 rounded-brand-md bg-surface-muted/50 border border-border-subtle">
                    <span className="text-muted block text-[10px]">Date of Joining</span>
                    <span className="font-medium text-text">
                      {new Date(selectedStaff.date_of_joining).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                  <div className="p-3 rounded-brand-md bg-surface-muted/50 border border-border-subtle">
                    <span className="text-muted block text-[10px]">System Role</span>
                    <span className="font-medium text-text">
                      {getRoleLabel(selectedStaff.role)}
                    </span>
                  </div>
                </div>

                {isOwnerView && (
                  <div className="p-4 rounded-brand-md bg-surface-muted/50 border border-border-subtle space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
                      <KeyRound className="w-3.5 h-3.5 text-accent" />
                      <span>Login &amp; Role Access</span>
                    </div>

                    {editMessage && (
                      <div className="p-2.5 rounded-brand-sm bg-surface border border-border-subtle text-xs text-text">
                        {editMessage}
                      </div>
                    )}

                    <div className="space-y-2">
                      <label className="block text-[11px] font-medium text-muted">
                        Assigned Role
                      </label>
                      <div className="flex gap-2">
                        <select
                          value={editRole}
                          onChange={(e) => setEditRole(e.target.value)}
                          className="flex-1 px-2.5 py-1.5 bg-surface border border-border rounded-brand-sm text-xs text-text"
                        >
                          {ASSIGNABLE_STAFF_ROLES.map((r) => (
                            <option key={r.value} value={r.value}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={editSaving || editRole === selectedStaff.role}
                          onClick={() => handleUpdateStaffLogin({ role: editRole })}
                          className="px-3 py-1.5 rounded-brand-sm bg-primary text-primary-foreground text-xs font-medium disabled:opacity-40"
                        >
                          Save Role
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-[11px] font-medium text-muted">
                        Set New Password
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="password"
                          minLength={6}
                          value={resetPassword}
                          onChange={(e) => setResetPassword(e.target.value)}
                          placeholder="Min 6 characters"
                          className="flex-1 px-2.5 py-1.5 bg-surface border border-border rounded-brand-sm text-xs text-text"
                        />
                        <button
                          type="button"
                          disabled={editSaving || resetPassword.length < 6}
                          onClick={() => handleUpdateStaffLogin({ password: resetPassword })}
                          className="px-3 py-1.5 rounded-brand-sm bg-accent text-primary-foreground text-xs font-medium disabled:opacity-40"
                        >
                          Reset Password
                        </button>
                      </div>
                    </div>

                    <div className="pt-1 flex items-center justify-between">
                      <span className="text-[11px] text-muted">
                        Account Status: {selectedStaff.is_active ? "Active" : "Disabled"}
                      </span>
                      <button
                        type="button"
                        disabled={editSaving}
                        onClick={() =>
                          handleUpdateStaffLogin({ isActive: !selectedStaff.is_active })
                        }
                        className={`px-3 py-1.5 rounded-brand-sm text-xs font-medium border ${
                          selectedStaff.is_active
                            ? "border-error/30 text-error bg-error-soft hover:bg-error-soft/80"
                            : "border-success/30 text-success bg-success-soft hover:bg-success-soft/80"
                        }`}
                      >
                        {selectedStaff.is_active ? "Disable Login" : "Re-enable Login"}
                      </button>
                    </div>
                  </div>
                )}

                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted pt-2">
                  Emergency Contact (Duty of Care)
                </h4>
                <div className="p-3 rounded-brand-md bg-surface-muted/50 border border-border-subtle text-xs space-y-1">
                  <div className="font-medium text-text">
                    {selectedStaff.emergency_contact.name} ({selectedStaff.emergency_contact.relation})
                  </div>
                  <div className="text-muted font-mono text-[11px]">
                    {selectedStaff.emergency_contact.phone}
                  </div>
                </div>

                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted pt-2">
                  Compensation Package
                </h4>
                {isOwnerView ? (
                  <div className="p-4 rounded-brand-md bg-success-soft/60 border border-success/30 text-xs space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-muted">Base Monthly Salary:</span>
                      <span className="font-semibold text-text">
                        {selectedStaff.monthly_salary_inr
                          ? `₹${selectedStaff.monthly_salary_inr.toLocaleString("en-IN")}`
                          : "N/A"}
                      </span>
                    </div>
                    {selectedStaff.hourly_rate_inr && (
                      <div className="flex justify-between items-center pt-1 border-t border-success/20">
                        <span className="text-muted">Class Rate (Hourly):</span>
                        <span className="font-semibold text-text">
                          ₹{selectedStaff.hourly_rate_inr.toLocaleString("en-IN")}/hr
                        </span>
                      </div>
                    )}
                    <div className="text-[10px] text-success pt-1">
                      Visible exclusively to owner credentials.
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-brand-md bg-surface-muted border border-border-subtle text-center text-xs text-muted flex flex-col items-center gap-1">
                    <Lock className="w-4 h-4 text-muted" />
                    <span className="font-medium text-text">Compensation Redacted</span>
                    <span className="text-[11px]">Owner role required to view salary and rate structures.</span>
                  </div>
                )}
              </div>
            </div>

            <button
              onClick={() => setSelectedStaff(null)}
              className="w-full py-2.5 rounded-brand-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary-hover transition-colors"
            >
              Close Dossier
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
