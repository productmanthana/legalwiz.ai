import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Redirect, useParams } from "wouter";
import { Building2, Plus, Upload, Loader2, KeyRound, ImageOff, Trash2 } from "lucide-react";
import {
  useGetMe, useListFirms, useCreateFirm, useGetFirm, useUpdateFirm, useListFirmUsers, useCreateFirmUser, useUpdateFirmUser, useRequestUploadUrl,
  getListFirmsQueryKey, getGetFirmQueryKey, getListFirmUsersQueryKey, getGetMeQueryKey,
  type Firm, type FirmUser, type FirmUserCreate, type Profession,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { PageHeader, Panel, LoadingRows, ErrorState, EmptyState, Tag, Field, ConfirmButton, nativeSelect, useInvalidate } from "@/components/common";
import { PROFESSIONS } from "@/pages/auth";
import { errMsg, fdatetime, human } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const api = `${import.meta.env.BASE_URL}api`;
const logoSrc = (f: Pick<Firm, "logoUrl">) => (f.logoUrl ? `${api}/${f.logoUrl}` : null);

function FirmLogo({ firm, size = "h-10 w-10" }: { firm: Pick<Firm, "logoUrl" | "name">; size?: string }) {
  const src = logoSrc(firm);
  return src ? (
    <img src={src} alt={`${firm.name} logo`} className={cn(size, "rounded-md border bg-white object-contain p-0.5 shrink-0")} />
  ) : (
    <div className={cn(size, "rounded-md border bg-muted grid place-items-center text-muted-foreground shrink-0")}><Building2 className="h-1/2 w-1/2" /></div>
  );
}

/* ---------------------------------------------------------------- Super admin: all firms */

export function FirmsAdmin() {
  const me = useGetMe();
  if (me.isLoading) return <LoadingRows rows={6} />;
  if (!me.data?.isSuperAdmin) return <Redirect to="/dashboard" />;
  return <FirmsList />;
}

function FirmsList() {
  const q = useListFirms();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const rows = (q.data ?? []).filter((f) => !search || `${f.name} ${f.city ?? ""} ${f.admins.join(" ")}`.toLowerCase().includes(search.toLowerCase()));
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Super admin" title="Firms & Users" description="Every firm on janatakanoon.ai. Open a firm to change its logo and details, add users with a password they can sign in with straight away, reset passwords or switch people off."
        actions={<Button onClick={() => setOpen(true)} data-testid="button-new-firm"><Plus className="h-4 w-4" />New firm</Button>} />
      <Panel bodyClass="p-0" actions={<Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search firms" className="h-8 w-56" data-testid="input-search-firms" />} title={`${q.data?.length ?? 0} firms`}>
        {q.isLoading ? <div className="p-4"><LoadingRows /></div> : q.isError ? <div className="p-4"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div> : !rows.length ? (
          <div className="p-4"><EmptyState icon={<Building2 />} title="No firms found" /></div>
        ) : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground border-b">
              <th className="px-4 py-2 font-medium">Firm</th><th className="px-3 py-2 font-medium">Admins</th><th className="px-3 py-2 font-medium text-right">Users</th><th className="px-3 py-2 font-medium text-right">Cases</th><th className="px-3 py-2 font-medium">Status</th><th className="px-4 py-2 font-medium">Created</th>
            </tr></thead>
            <tbody>{rows.map((f) => (
              <tr key={f.id} className="border-b last:border-0 hover:bg-muted/40" data-testid={`row-firm-${f.id}`}>
                <td className="px-4 py-2.5"><Link href={`/firms/${f.id}`} className="flex items-center gap-3 font-medium hover:underline"><FirmLogo firm={f} size="h-8 w-8" /><span>{f.name}{f.city && <span className="block text-xs font-normal text-muted-foreground">{f.city}</span>}</span></Link></td>
                <td className="px-3 py-2.5 text-xs">{f.admins.join(", ") || "—"}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{f.userCount}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{f.caseCount}</td>
                <td className="px-3 py-2.5">{f.status === "active" ? <Tag tone="teal">Active</Tag> : <Tag tone="danger">Suspended</Tag>}</td>
                <td className="px-4 py-2.5 text-xs text-muted-foreground">{fdatetime(f.createdAt)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Panel>
      <NewFirmDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}

const blankUser = (): FirmUserCreate => ({ displayName: "", email: "", password: "", role: "advocate", mobile: "", barEnrolment: "", city: "" });

function UserFields({ u, set }: { u: FirmUserCreate; set: (u: FirmUserCreate) => void }) {
  const f = (k: keyof FirmUserCreate) => (e: { target: { value: string } }) => set({ ...u, [k]: e.target.value });
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label="Full name"><Input required value={u.displayName} onChange={f("displayName")} data-testid="input-user-name" /></Field>
      <Field label="Profession">
        <select value={u.role} onChange={f("role")} className={cn(nativeSelect, "w-full")} data-testid="select-user-role">
          {PROFESSIONS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
      </Field>
      <Field label="Email (used to sign in)"><Input required type="email" value={u.email} onChange={f("email")} data-testid="input-user-email" /></Field>
      <Field label="Password" hint="At least 8 characters. Share it with the person."><Input required minLength={8} value={u.password} onChange={f("password")} data-testid="input-user-password" /></Field>
      <Field label="Mobile number"><Input type="tel" value={u.mobile ?? ""} onChange={f("mobile")} data-testid="input-user-mobile" /></Field>
      <Field label="City"><Input value={u.city ?? ""} onChange={f("city")} /></Field>
      {u.role === "advocate" && <Field label="Bar Council enrolment no. (optional)" className="col-span-2"><Input value={u.barEnrolment ?? ""} onChange={f("barEnrolment")} /></Field>}
    </div>
  );
}

const clean = (u: FirmUserCreate): FirmUserCreate => ({
  ...u, email: u.email.trim(), displayName: u.displayName.trim(),
  mobile: u.mobile?.trim() || undefined, city: u.city?.trim() || undefined, barEnrolment: u.barEnrolment?.trim() || undefined,
});

function NewFirmDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const inv = useInvalidate(); const { toast } = useToast();
  const [firm, setFirm] = useState({ name: "", city: "", phone: "", email: "", address: "" });
  const [admin, setAdmin] = useState<FirmUserCreate>(blankUser());
  const [error, setError] = useState<string | null>(null);
  const create = useCreateFirm();
  useEffect(() => { if (open) { setFirm({ name: "", city: "", phone: "", email: "", address: "" }); setAdmin(blankUser()); setError(null); } }, [open]);
  const f = (k: keyof typeof firm) => (e: { target: { value: string } }) => setFirm({ ...firm, [k]: e.target.value });
  const submit = (e: FormEvent) => {
    e.preventDefault(); setError(null);
    const opt = (v: string) => v.trim() || undefined;
    create.mutate({ data: { name: firm.name.trim(), city: opt(firm.city), phone: opt(firm.phone), email: opt(firm.email), address: opt(firm.address), admin: clean(admin) } }, {
      onSuccess: (created) => { inv(getListFirmsQueryKey()); onOpenChange(false); toast({ title: `Firm "${created.name}" created`, description: `${admin.email} can sign in now with the password you set.` }); },
      onError: (err) => setError(errMsg(err)),
    });
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>New firm</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Firm / chambers name" className="col-span-2"><Input required value={firm.name} onChange={f("name")} data-testid="input-firm-name" /></Field>
            <Field label="City"><Input value={firm.city} onChange={f("city")} /></Field>
            <Field label="Office phone"><Input type="tel" value={firm.phone} onChange={f("phone")} /></Field>
            <Field label="Office email"><Input type="email" value={firm.email} onChange={f("email")} /></Field>
            <Field label="Address"><Input value={firm.address} onChange={f("address")} /></Field>
          </div>
          <div>
            <div className="text-sm font-semibold mb-2">Firm admin <span className="font-normal text-muted-foreground">— can add users and change the logo for this firm</span></div>
            <UserFields u={admin} set={setAdmin} />
          </div>
          {error && <p className="text-sm text-destructive" data-testid="text-firm-error">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={create.isPending} data-testid="button-create-firm">{create.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Create firm</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------------------------------------------------------- One firm (super admin or its firm admin) */

export function FirmPage() {
  const { firmId } = useParams<{ firmId: string }>();
  const id = Number(firmId);
  const me = useGetMe();
  const firm = useGetFirm(id, { query: { queryKey: getGetFirmQueryKey(id), retry: false } });
  if (me.isLoading || firm.isLoading) return <LoadingRows rows={6} />;
  if (firm.isError || !firm.data) return <ErrorState error={firm.error} />;
  return <FirmDetail firm={firm.data} superAdmin={!!me.data?.isSuperAdmin} meId={me.data?.id ?? 0} />;
}

function FirmDetail({ firm, superAdmin, meId }: { firm: Firm; superAdmin: boolean; meId: number }) {
  const inv = useInvalidate(); const { toast } = useToast();
  const users = useListFirmUsers(firm.id);
  const update = useUpdateFirm();
  const [adding, setAdding] = useState(false);
  const refresh = () => inv(getGetFirmQueryKey(firm.id), getListFirmsQueryKey(), getGetMeQueryKey());
  const save = (data: Parameters<typeof update.mutate>[0]["data"], done?: string) =>
    update.mutate({ firmId: firm.id, data }, { onSuccess: () => { refresh(); if (done) toast({ title: done }); }, onError: (e) => toast({ title: "Could not save", description: errMsg(e), variant: "destructive" }) });

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={superAdmin ? "Firms & Users" : "My firm"}
        title={<span className="flex items-center gap-3"><FirmLogo firm={firm} size="h-11 w-11" />{firm.name}{firm.status === "suspended" && <Tag tone="danger">Suspended</Tag>}</span>}
        description="Firm details and logo, and the people who can sign in for this firm. A firm admin sees and can work on every case owned by people in the firm."
        actions={superAdmin ? (
          firm.status === "active"
            ? <ConfirmButton title="Suspend this firm?" description="Nobody in this firm can sign in while it is suspended, and anyone signed in is signed out. Their cases and documents are kept." confirmLabel="Suspend" onConfirm={() => save({ status: "suspended" }, "Firm suspended")} trigger={<Button variant="outline" data-testid="button-suspend-firm">Suspend firm</Button>} />
            : <Button variant="outline" onClick={() => save({ status: "active" }, "Firm active again")} data-testid="button-activate-firm">Re-activate firm</Button>
        ) : undefined} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_320px]">
        <FirmDetailsForm firm={firm} saving={update.isPending} onSave={(d) => save(d, "Firm details saved")} />
        <LogoPanel firm={firm} onSaved={refresh} />
      </div>
      <Panel title="Users" description="Everyone here signs in with their own email and password." bodyClass="p-0"
        actions={<Button size="sm" onClick={() => setAdding(true)} data-testid="button-add-user"><Plus className="h-4 w-4" />Add user</Button>}>
        {users.isLoading ? <div className="p-4"><LoadingRows /></div> : users.isError ? <div className="p-4"><ErrorState error={users.error} onRetry={() => users.refetch()} /></div> : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground border-b">
              <th className="px-4 py-2 font-medium">Name</th><th className="px-3 py-2 font-medium">Sign-in email</th><th className="px-3 py-2 font-medium">Mobile</th><th className="px-3 py-2 font-medium">Firm admin</th>{superAdmin && <th className="px-3 py-2 font-medium">Super admin</th>}<th className="px-3 py-2 font-medium">Can sign in</th><th className="px-4 py-2" />
            </tr></thead>
            <tbody>{(users.data ?? []).map((u) => <UserRow key={u.id} u={u} firmId={firm.id} superAdmin={superAdmin} self={u.id === meId} />)}</tbody>
          </table></div>
        )}
      </Panel>
      <AddUserDialog firm={firm} open={adding} onOpenChange={setAdding} />
    </div>
  );
}

function FirmDetailsForm({ firm, saving, onSave }: { firm: Firm; saving: boolean; onSave: (d: { name: string; city: string | null; phone: string | null; email: string | null; address: string | null }) => void }) {
  const [d, setD] = useState({ name: firm.name, city: firm.city ?? "", phone: firm.phone ?? "", email: firm.email ?? "", address: firm.address ?? "" });
  useEffect(() => setD({ name: firm.name, city: firm.city ?? "", phone: firm.phone ?? "", email: firm.email ?? "", address: firm.address ?? "" }), [firm]);
  const f = (k: keyof typeof d) => (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value });
  const n = (v: string) => v.trim() || null;
  return (
    <Panel title="Firm details">
      <form className="grid grid-cols-2 gap-3" onSubmit={(e) => { e.preventDefault(); onSave({ name: d.name.trim(), city: n(d.city), phone: n(d.phone), email: n(d.email), address: n(d.address) }); }}>
        <Field label="Firm / chambers name" className="col-span-2"><Input required value={d.name} onChange={f("name")} data-testid="input-firm-detail-name" /></Field>
        <Field label="City"><Input value={d.city} onChange={f("city")} /></Field>
        <Field label="Office phone"><Input type="tel" value={d.phone} onChange={f("phone")} /></Field>
        <Field label="Office email"><Input type="email" value={d.email} onChange={f("email")} /></Field>
        <Field label="Address"><Input value={d.address} onChange={f("address")} /></Field>
        <div className="col-span-2 flex justify-end"><Button type="submit" disabled={saving} data-testid="button-save-firm">{saving && <Loader2 className="h-4 w-4 animate-spin" />}Save details</Button></div>
      </form>
    </Panel>
  );
}

function LogoPanel({ firm, onSaved }: { firm: Firm; onSaved: () => void }) {
  const { toast } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const reqUrl = useRequestUploadUrl(); const update = useUpdateFirm();
  const [busy, setBusy] = useState(false);
  const upload = async (file: File) => {
    if (!file.type.startsWith("image/")) { toast({ title: "Please choose an image file (PNG, JPG, WEBP or SVG)", variant: "destructive" }); return; }
    if (file.size > 2 * 1024 * 1024) { toast({ title: "The logo must be smaller than 2 MB", variant: "destructive" }); return; }
    setBusy(true);
    try {
      const { uploadURL, objectPath } = await reqUrl.mutateAsync({ data: { name: file.name, size: file.size, contentType: file.type } });
      const put = await fetch(uploadURL, { method: "PUT", body: file, headers: { "Content-Type": file.type }, credentials: "same-origin" });
      if (!put.ok) throw new Error(`Upload failed (${put.status})`);
      await update.mutateAsync({ firmId: firm.id, data: { logoObjectPath: objectPath } });
      onSaved(); toast({ title: "Logo updated" });
    } catch (e) {
      toast({ title: "Could not upload the logo", description: errMsg(e), variant: "destructive" });
    } finally { setBusy(false); if (input.current) input.current.value = ""; }
  };
  return (
    <Panel title="Logo" description="Shown in the sidebar for everyone in the firm.">
      <div className="flex flex-col items-center gap-3">
        <div className="h-28 w-full rounded-md border bg-white grid grid-cols-1 place-items-center overflow-hidden">
          {logoSrc(firm) ? <img src={logoSrc(firm)!} alt="Firm logo" className="max-h-24 max-w-[90%] object-contain" data-testid="img-firm-logo-large" /> : <span className="text-xs text-muted-foreground flex items-center gap-1.5"><ImageOff className="h-4 w-4" />No logo yet</span>}
        </div>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} data-testid="input-logo-file" />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => input.current?.click()} disabled={busy} data-testid="button-upload-logo">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{firm.hasLogo ? "Replace logo" : "Upload logo"}</Button>
          {firm.hasLogo && <Button size="sm" variant="ghost" disabled={busy} onClick={() => update.mutate({ firmId: firm.id, data: { logoObjectPath: null } }, { onSuccess: () => { onSaved(); toast({ title: "Logo removed" }); } })} data-testid="button-remove-logo"><Trash2 className="h-4 w-4" />Remove</Button>}
        </div>
        <p className="text-[11px] text-muted-foreground text-center">PNG, JPG, WEBP or SVG, up to 2 MB. A square or wide logo on a white background looks best.</p>
      </div>
    </Panel>
  );
}

function UserRow({ u, firmId, superAdmin, self }: { u: FirmUser; firmId: number; superAdmin: boolean; self: boolean }) {
  const inv = useInvalidate(); const { toast } = useToast();
  const update = useUpdateFirmUser();
  const [pw, setPw] = useState<string | null>(null);
  const set = (data: Parameters<typeof update.mutate>[0]["data"], done: string) =>
    update.mutate({ userId: u.id, data }, { onSuccess: () => { inv(getListFirmUsersQueryKey(firmId), getListFirmsQueryKey()); toast({ title: done }); setPw(null); }, onError: (e) => toast({ title: "Could not save", description: errMsg(e), variant: "destructive" }) });
  return (
    <tr className={cn("border-b last:border-0", !u.isActive && "opacity-55")} data-testid={`row-user-${u.id}`}>
      <td className="px-4 py-2.5"><div className="font-medium">{u.displayName}{self && <span className="text-xs text-muted-foreground"> (you)</span>}</div><div className="text-xs text-muted-foreground">{human(u.role)}{u.barEnrolment ? ` · ${u.barEnrolment}` : ""}{u.city ? ` · ${u.city}` : ""}</div></td>
      <td className="px-3 py-2.5 text-xs">{u.email}</td>
      <td className="px-3 py-2.5 text-xs tabular-nums">{u.mobile ?? "—"}</td>
      <td className="px-3 py-2.5"><Switch checked={u.isFirmAdmin} disabled={self || update.isPending} onCheckedChange={(v) => set({ isFirmAdmin: v }, v ? `${u.displayName} is now a firm admin` : `${u.displayName} is no longer a firm admin`)} data-testid={`switch-firm-admin-${u.id}`} /></td>
      {superAdmin && <td className="px-3 py-2.5"><Switch checked={u.isSuperAdmin} disabled={self || update.isPending} onCheckedChange={(v) => set({ isSuperAdmin: v }, v ? `${u.displayName} is now a super admin` : `${u.displayName} is no longer a super admin`)} data-testid={`switch-super-admin-${u.id}`} /></td>}
      <td className="px-3 py-2.5"><Switch checked={u.isActive} disabled={self || update.isPending} onCheckedChange={(v) => set({ isActive: v }, v ? `${u.displayName} can sign in again` : `${u.displayName} is switched off and signed out`)} data-testid={`switch-active-${u.id}`} /></td>
      <td className="px-4 py-2.5 text-right">
        {pw === null ? (
          <Button size="sm" variant="ghost" onClick={() => setPw("")} data-testid={`button-reset-password-${u.id}`}><KeyRound className="h-4 w-4" />Reset password</Button>
        ) : (
          <form className="flex items-center justify-end gap-1.5" onSubmit={(e) => { e.preventDefault(); set({ password: pw }, `New password set for ${u.displayName}`); }}>
            <Input autoFocus required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password (8+)" className="h-8 w-40" data-testid={`input-new-password-${u.id}`} />
            <Button size="sm" type="submit" disabled={update.isPending}>Set</Button>
            <Button size="sm" type="button" variant="ghost" onClick={() => setPw(null)}>Cancel</Button>
          </form>
        )}
      </td>
    </tr>
  );
}

function AddUserDialog({ firm, open, onOpenChange }: { firm: Firm; open: boolean; onOpenChange: (o: boolean) => void }) {
  const inv = useInvalidate(); const { toast } = useToast();
  const [u, setU] = useState<FirmUserCreate>(blankUser());
  const [isAdmin, setIsAdmin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const create = useCreateFirmUser();
  useEffect(() => { if (open) { setU(blankUser()); setIsAdmin(false); setError(null); } }, [open]);
  const submit = (e: FormEvent) => {
    e.preventDefault(); setError(null);
    create.mutate({ firmId: firm.id, data: { ...clean(u), role: u.role as Profession, isFirmAdmin: isAdmin } }, {
      onSuccess: (c) => { inv(getListFirmUsersQueryKey(firm.id), getListFirmsQueryKey()); onOpenChange(false); toast({ title: `${c.displayName} added`, description: `They can sign in now with ${c.email} and the password you set.` }); },
      onError: (err) => setError(errMsg(err)),
    });
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>Add a user to {firm.name}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <UserFields u={u} set={setU} />
          <label className="flex items-center gap-2.5 text-sm"><Switch checked={isAdmin} onCheckedChange={setIsAdmin} data-testid="switch-new-user-admin" />Make this person a firm admin (sees every case in the firm, can add users)</label>
          {error && <p className="text-sm text-destructive" data-testid="text-user-error">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={create.isPending} data-testid="button-create-user">{create.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Add user</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
