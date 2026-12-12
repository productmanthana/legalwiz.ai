import { useQuery } from "@tanstack/react-query";

const base = import.meta.env.BASE_URL;

export interface DeclarationBody { title: string; intro: string; points: { head: string; text: string }[]; closing: string }
export interface DeclarationState {
  version: string;
  body: DeclarationBody;
  signed: { id: number; version: string; signedName: string; acceptedAt: string } | null;
  name: string;
  email: string;
}

export const DECLARATION_KEY = ["declaration"] as const;
export const declarationPdfUrl = (download = false) => `${base}api/declaration/pdf${download ? "?download=1" : ""}`;

export async function getJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${base}api/${path}`, { credentials: "include", ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
  return data as T;
}

export function useDeclaration(enabled = true) {
  return useQuery({ queryKey: DECLARATION_KEY, queryFn: () => getJson<DeclarationState>("declaration"), enabled, staleTime: Infinity, retry: 1 });
}
