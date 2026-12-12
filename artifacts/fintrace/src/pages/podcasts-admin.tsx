import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { Loader2, Plus, Upload, Trash2, ExternalLink, EyeOff, Eye, Pin, PinOff, MessageCircle, Heart, Pencil, Youtube, FileAudio, ImageIcon, X, Download } from "lucide-react";
import {
  useListPodcastsAdmin, useCreatePodcast, useUpdatePodcast, useDeletePodcast, useRequestUploadUrl,
  useListPodcastCommentsAdmin, useModeratePodcastComment, useDeletePodcastComment,
  getListPodcastsAdminQueryKey, getListPodcastCommentsAdminQueryKey, getListPodcastsQueryKey,
  type PodcastEpisode, type PodcastEpisodeInput, type PodcastComment,
} from "@workspace/api-client-react";
import { PageHeader, Panel, Field, LoadingRows, ErrorState, EmptyState, ConfirmButton, Tag, useInvalidate } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { errMsg, fdate } from "@/lib/format";

type Draft = {
  title: string; description: string; question: string; youtubeUrl: string; guests: string; category: string; durationMinutes: string; published: boolean;
  mediaObjectPath?: string | null; mediaName?: string; coverObjectPath?: string | null; coverName?: string;
};
const empty: Draft = { title: "", description: "", question: "", youtubeUrl: "", guests: "", category: "", durationMinutes: "", published: true };

function useUploader() {
  const reqUrl = useRequestUploadUrl();
  const [busy, setBusy] = useState<string | null>(null);
  const [pct, setPct] = useState(0);
  const upload = async (file: File, label: string): Promise<string> => {
    setBusy(label); setPct(0);
    try {
      const { uploadURL, objectPath } = await reqUrl.mutateAsync({ data: { name: file.name, size: file.size, contentType: file.type || "application/octet-stream" } });
      // XHR so the progress of a large audio/video file can be shown.
      await new Promise<void>((resolve, reject) => {
        const x = new XMLHttpRequest();
        x.open("PUT", uploadURL);
        x.withCredentials = false;
        x.setRequestHeader("Content-Type", file.type || "application/octet-stream");
        x.upload.onprogress = (ev) => ev.lengthComputable && setPct(Math.round((ev.loaded / ev.total) * 100));
        x.onload = () => (x.status < 300 ? resolve() : reject(new Error(`Upload failed (${x.status})`)));
        x.onerror = () => reject(new Error("Upload failed — check the connection and try again"));
        x.send(file);
      });
      return objectPath;
    } finally { setBusy(null); }
  };
  return { upload, busy, pct };
}

function EpisodeForm({ episode, onDone }: { episode: PodcastEpisode | null; onDone: () => void }) {
  const { toast } = useToast();
  const inv = useInvalidate();
  const create = useCreatePodcast(); const update = useUpdatePodcast();
  const { upload, busy, pct } = useUploader();
  const mediaInput = useRef<HTMLInputElement>(null); const coverInput = useRef<HTMLInputElement>(null);
  const [d, setD] = useState<Draft>(empty);
  useEffect(() => {
    setD(episode ? {
      title: episode.title, description: episode.description ?? "", question: episode.question ?? "",
      youtubeUrl: episode.youtubeId ? `https://youtu.be/${episode.youtubeId}` : "", guests: episode.guests ?? "", category: episode.category ?? "",
      durationMinutes: episode.durationMinutes ? String(episode.durationMinutes) : "", published: episode.published,
      mediaName: episode.mediaUrl ? `Uploaded ${episode.mediaType ?? "file"}` : undefined,
      coverName: episode.coverUrl && !episode.coverUrl.startsWith("http") ? "Uploaded cover" : undefined,
    } : empty);
  }, [episode?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = async (file: File, kind: "media" | "cover") => {
    if (kind === "media" && !/^(audio|video)\//.test(file.type)) { toast({ title: "Choose an audio (MP3, M4A) or video (MP4, WEBM) file", variant: "destructive" }); return; }
    if (kind === "cover" && !file.type.startsWith("image/")) { toast({ title: "Choose an image for the cover", variant: "destructive" }); return; }
    if (file.size > 1024 * 1024 * 1024) { toast({ title: "Files must be smaller than 1 GB", description: "For longer videos, upload to YouTube and paste the link.", variant: "destructive" }); return; }
    try {
      const path = await upload(file, kind === "media" ? "Uploading the episode file" : "Uploading the cover");
      setD((x) => kind === "media" ? { ...x, mediaObjectPath: path, mediaName: file.name } : { ...x, coverObjectPath: path, coverName: file.name });
    } catch (e) { toast({ title: "Upload failed", description: errMsg(e), variant: "destructive" }); }
  };

  const save = () => {
    const data: PodcastEpisodeInput = {
      title: d.title.trim(), description: d.description || null, question: d.question || null, youtubeUrl: d.youtubeUrl || null,
      guests: d.guests || null, category: d.category || null, durationMinutes: d.durationMinutes ? Number(d.durationMinutes) : null, published: d.published,
      ...(d.mediaObjectPath !== undefined ? { mediaObjectPath: d.mediaObjectPath } : {}),
      ...(d.coverObjectPath !== undefined ? { coverObjectPath: d.coverObjectPath } : {}),
    };
    const opts = {
      onSuccess: () => { inv(getListPodcastsAdminQueryKey()); inv(getListPodcastsQueryKey()); toast({ title: episode ? "Episode saved" : d.published ? "Episode published" : "Draft saved" }); onDone(); },
      onError: (e: unknown) => toast({ title: "Could not save", description: errMsg(e), variant: "destructive" }),
    };
    if (episode) update.mutate({ episodeId: episode.id, data }, opts); else create.mutate({ data }, opts);
  };
  const saving = create.isPending || update.isPending;

  return (
    <div className="space-y-4">
      <Field label="Title"><Input value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} maxLength={200} placeholder="e.g. Bail in disproportionate-assets cases" data-testid="input-episode-title" /></Field>
      <div className="rounded-lg border p-3 space-y-3">
        <div className="text-[12px] font-semibold">Episode video or audio — paste a YouTube link, or upload a file</div>
        <div className="flex items-center gap-2"><Youtube className="h-4 w-4 text-red-600 shrink-0" /><Input value={d.youtubeUrl} onChange={(e) => setD({ ...d, youtubeUrl: e.target.value })} placeholder="https://youtu.be/…" data-testid="input-youtube" /></div>
        <div className="flex items-center gap-2 flex-wrap">
          <FileAudio className="h-4 w-4 text-muted-foreground shrink-0" />
          <input ref={mediaInput} type="file" accept="audio/*,video/*" className="hidden" onChange={(e) => e.target.files?.[0] && pick(e.target.files[0], "media")} data-testid="input-media-file" />
          <Button type="button" size="sm" variant="outline" onClick={() => mediaInput.current?.click()} disabled={!!busy}><Upload className="h-4 w-4" />Upload audio / video</Button>
          {d.mediaName && d.mediaObjectPath !== null && <span className="text-[12px] text-muted-foreground inline-flex items-center gap-1">{d.mediaName}<button type="button" onClick={() => setD({ ...d, mediaObjectPath: null, mediaName: undefined })} aria-label="Remove file"><X className="h-3.5 w-3.5" /></button></span>}
        </div>
        <p className="text-[11px] text-muted-foreground">If both are given, the YouTube video is shown. Files up to 1 GB (MP3, M4A, MP4, WEBM).</p>
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <ImageIcon className="h-4 w-4 text-muted-foreground" />
        <input ref={coverInput} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && pick(e.target.files[0], "cover")} />
        <Button type="button" size="sm" variant="outline" onClick={() => coverInput.current?.click()} disabled={!!busy} data-testid="button-cover"><Upload className="h-4 w-4" />Poster / cover picture</Button>
        {d.coverName && d.coverObjectPath !== null && <span className="text-[12px] text-muted-foreground inline-flex items-center gap-1">{d.coverName}<button type="button" onClick={() => setD({ ...d, coverObjectPath: null, coverName: undefined })} aria-label="Remove cover"><X className="h-3.5 w-3.5" /></button></span>}
        <span className="text-[11px] text-muted-foreground">Without one, the YouTube thumbnail is used.</span>
      </div>
      <p className="text-[11px] rounded-md bg-muted/60 px-2.5 py-1.5 text-muted-foreground"><b className="text-foreground">Audio + poster → video:</b> when you upload an audio file and a poster, they are joined into one video (the poster stays on screen while the audio plays). It takes a minute or two after saving; the audio plays on the site meanwhile.</p>
      {busy && <div className="text-[12px] text-muted-foreground flex items-center gap-2"><Loader2 className="h-3.5 w-3.5 animate-spin" />{busy}… {pct}%<div className="h-1.5 flex-1 rounded bg-muted overflow-hidden"><div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} /></div></div>}
      <Field label="Question of the episode" hint="Pinned above the comments to start the discussion."><Input value={d.question} onChange={(e) => setD({ ...d, question: e.target.value })} maxLength={300} placeholder="e.g. Should bail be the rule in DA cases?" data-testid="input-question" /></Field>
      <Field label="Description"><Textarea value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} rows={5} maxLength={8000} placeholder="What the episode covers, key points, judgments discussed…" /></Field>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Field label="Guests"><Input value={d.guests} onChange={(e) => setD({ ...d, guests: e.target.value })} maxLength={300} placeholder="Adv. … , CA …" /></Field>
        <Field label="Topic"><Input value={d.category} onChange={(e) => setD({ ...d, category: e.target.value })} maxLength={60} placeholder="Criminal law" /></Field>
        <Field label="Length (minutes)"><Input type="number" min={0} value={d.durationMinutes} onChange={(e) => setD({ ...d, durationMinutes: e.target.value })} /></Field>
      </div>
      <label className="flex items-center gap-2 text-sm"><Switch checked={d.published} onCheckedChange={(v) => setD({ ...d, published: v })} data-testid="switch-published" />{d.published ? "Published — visible to everyone" : "Draft — only super admins see it"}</label>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>Cancel</Button>
        <Button onClick={save} disabled={saving || !!busy || !d.title.trim()} data-testid="button-save-episode">{saving && <Loader2 className="h-4 w-4 animate-spin" />}{episode ? "Save changes" : d.published ? "Publish episode" : "Save draft"}</Button>
      </div>
    </div>
  );
}

function CommentsDialog({ episode, onClose }: { episode: PodcastEpisode; onClose: () => void }) {
  const inv = useInvalidate(); const { toast } = useToast();
  const list = useListPodcastCommentsAdmin(episode.id, { query: { queryKey: getListPodcastCommentsAdminQueryKey(episode.id) } });
  const mod = useModeratePodcastComment(); const del = useDeletePodcastComment();
  const [replying, setReplying] = useState<number | null>(null); const [reply, setReply] = useState("");
  const done = () => { inv(getListPodcastCommentsAdminQueryKey(episode.id)); inv(getListPodcastsAdminQueryKey()); };
  const onErr = (e: unknown) => toast({ title: "Could not update", description: errMsg(e), variant: "destructive" });
  const set = (c: PodcastComment, data: { hidden?: boolean; pinned?: boolean; reply?: string | null }) => mod.mutate({ commentId: c.id, data }, { onSuccess: done, onError: onErr });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Comments — {episode.title}</DialogTitle></DialogHeader>
        {list.isLoading ? <LoadingRows rows={4} /> : list.isError ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : !list.data?.length ? (
          <p className="text-sm text-muted-foreground py-6 text-center">No comments yet.</p>
        ) : (
          <ul className="divide-y">
            {list.data.map((c) => (
              <li key={c.id} className="py-3" data-testid={`admin-comment-${c.id}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className={c.hidden ? "opacity-50" : ""}>
                    <div className="text-[13px]"><span className="font-semibold">{c.name}</span> <span className="text-muted-foreground">· {fdate(c.createdAt)}</span>
                      {c.hidden && <Tag className="ml-2">Hidden</Tag>}{c.pinned && <Tag tone="teal" className="ml-2">Pinned</Tag>}</div>
                    <p className="text-sm whitespace-pre-line break-words">{c.body}</p>
                    {c.reply && <p className="text-[12px] mt-1 rounded bg-muted px-2 py-1"><b>Your reply:</b> {c.reply}</p>}
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button size="icon" variant="ghost" title={c.pinned ? "Unpin" : "Pin to top"} onClick={() => set(c, { pinned: !c.pinned })}>{c.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}</Button>
                    <Button size="icon" variant="ghost" title={c.hidden ? "Show again" : "Hide"} onClick={() => set(c, { hidden: !c.hidden })} data-testid={`button-hide-${c.id}`}>{c.hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}</Button>
                    <Button size="icon" variant="ghost" title="Reply" onClick={() => { setReplying(c.id); setReply(c.reply ?? ""); }}><MessageCircle className="h-4 w-4" /></Button>
                    <ConfirmButton trigger={<Button size="icon" variant="ghost" title="Delete" data-testid={`button-delete-comment-${c.id}`}><Trash2 className="h-4 w-4" /></Button>}
                      title="Delete this comment?" description="It is removed permanently." confirmLabel="Delete" onConfirm={() => del.mutate({ commentId: c.id }, { onSuccess: done, onError: onErr })} />
                  </div>
                </div>
                {replying === c.id && (
                  <div className="mt-2 flex gap-2">
                    <Input value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Reply shown under the comment" maxLength={1500} />
                    <Button size="sm" onClick={() => { set(c, { reply: reply.trim() || null }); setReplying(null); }}>Save</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function PodcastsAdmin() {
  const list = useListPodcastsAdmin({ query: { queryKey: getListPodcastsAdminQueryKey(), refetchInterval: (q) => (q.state.data?.some((e) => e.videoStatus === "making") ? 5000 : false) } });
  const del = useDeletePodcast(); const inv = useInvalidate(); const { toast } = useToast();
  const [editing, setEditing] = useState<PodcastEpisode | "new" | null>(null);
  const [comments, setComments] = useState<PodcastEpisode | null>(null);
  return (
    <div>
      <PageHeader eyebrow="Super admin" title="Podcasts" description="Add episodes from a YouTube link or an uploaded file. Likes and comments are open to everyone; you can hide, pin, reply to or delete comments."
        actions={<div className="flex flex-wrap gap-2"><Link href="/podcasts"><Button variant="outline"><ExternalLink className="h-4 w-4" />Public page</Button></Link><Button onClick={() => setEditing("new")} data-testid="button-new-episode"><Plus className="h-4 w-4" />New episode</Button></div>} />
      <Panel>
        {list.isLoading ? <LoadingRows rows={4} /> : list.isError ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : !list.data?.length ? (
          <EmptyState title="No episodes yet" body="Add the first one — a YouTube link is the quickest way." action={<Button onClick={() => setEditing("new")}><Plus className="h-4 w-4" />New episode</Button>} />
        ) : (
          <ul className="divide-y">
            {list.data.map((e) => (
              <li key={e.id} className="py-3 flex items-center gap-4" data-testid={`row-episode-${e.id}`}>
                <div className="h-14 w-24 shrink-0 rounded-md bg-muted overflow-hidden">{e.coverUrl && <img src={/^https?:/.test(e.coverUrl) ? e.coverUrl : `${import.meta.env.BASE_URL}api/${e.coverUrl}`} alt="" className="h-full w-full object-cover" />}</div>
                <div className="min-w-0 flex-1">
                  <div className="font-medium truncate">{e.title}</div>
                  <div className="text-[12px] text-muted-foreground flex flex-wrap items-center gap-x-3">
                    {e.published ? <Tag tone="teal">Published</Tag> : <Tag>Draft</Tag>}
                    <span>{e.publishedAt ? fdate(e.publishedAt) : fdate(e.createdAt)}</span>
                    <span className="inline-flex items-center gap-1"><Heart className="h-3 w-3" />{e.likes}</span>
                    <span className="inline-flex items-center gap-1"><MessageCircle className="h-3 w-3" />{e.comments}</span>
                    <span className="inline-flex items-center gap-1"><Eye className="h-3 w-3" />{e.views}</span>
                    {e.videoStatus === "making" && <Tag tone="brass"><Loader2 className="h-3 w-3 animate-spin inline mr-1" />Making video from poster + audio…</Tag>}
                    {e.videoStatus === "ready" && <Tag tone="success">Video ready</Tag>}
                    {e.videoStatus === "failed" && <Tag tone="danger" title={e.videoError ?? undefined}>Video failed — audio still plays</Tag>}
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  {e.published && <Link href={`/podcasts/${e.slug}`}><Button size="icon" variant="ghost" title="Open"><ExternalLink className="h-4 w-4" /></Button></Link>}
                  {e.mediaUrl && e.videoStatus !== "making" && <a href={`${import.meta.env.BASE_URL}api/admin/podcasts/${e.id}/download`} download><Button size="icon" variant="ghost" title={e.mediaType === "video" ? "Download video" : "Download audio"} data-testid={`button-download-${e.id}`}><Download className="h-4 w-4" /></Button></a>}
                  <Button size="sm" variant="outline" onClick={() => setComments(e)} data-testid={`button-comments-${e.id}`}><MessageCircle className="h-4 w-4" />Comments</Button>
                  <Button size="icon" variant="ghost" title="Edit" onClick={() => setEditing(e)} data-testid={`button-edit-${e.id}`}><Pencil className="h-4 w-4" /></Button>
                  <ConfirmButton trigger={<Button size="icon" variant="ghost" title="Delete" data-testid={`button-delete-${e.id}`}><Trash2 className="h-4 w-4" /></Button>}
                    title="Delete this episode?" description="The episode, its likes, comments and any uploaded file are removed permanently." confirmLabel="Delete"
                    onConfirm={() => del.mutate({ episodeId: e.id }, { onSuccess: () => { inv(getListPodcastsAdminQueryKey()); inv(getListPodcastsQueryKey()); toast({ title: "Episode deleted" }); }, onError: (er) => toast({ title: "Could not delete", description: errMsg(er), variant: "destructive" }) })} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {editing && (
        <Dialog open onOpenChange={(o) => !o && setEditing(null)}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>{editing === "new" ? "New episode" : "Edit episode"}</DialogTitle></DialogHeader>
            <EpisodeForm episode={editing === "new" ? null : editing} onDone={() => setEditing(null)} />
          </DialogContent>
        </Dialog>
      )}
      {comments && <CommentsDialog episode={comments} onClose={() => setComments(null)} />}
    </div>
  );
}
