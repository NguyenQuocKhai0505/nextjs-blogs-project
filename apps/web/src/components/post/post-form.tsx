"use client"

import { Label } from "@/components/ui/label"
import { z } from "zod"
import { Input } from "../ui/input"
import { Button } from "../ui/button"
import { Controller, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useTransition } from "react"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import { useState, useRef, useEffect } from "react"
import Image from "next/image"
import { X, Link as LinkIcon, Loader2, Plus, Sparkles, BarChart3 } from "lucide-react"
import { apiUrl } from "@/lib/api"
import { authFetch } from "@/lib/auth-fetch"
import type { PostCategory } from "@/lib/types"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { getAccessToken } from "@/lib/token"
import { useTheme } from "next-themes"
import { PostVideo } from "@/components/media/post-video"
import { isEmbedProviderUrl } from "@/lib/embed-video"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useLocale } from "@/lib/i18n/locale-context"
import { extractMentions, serializeMentions, stripMentions, type MentionUser } from "@/lib/mentions"
import { MentionTextarea } from "@/components/post/mention-textarea"
import { PollComposer } from "@/components/poll/poll-composer"
import { emptyPollDraft, toPollInput, type PollDraft, type PollInput } from "@/lib/polls"

//post form schema for validation
const postSchema = z.object({
  title: z
    .string()
    .min(3, "Title must be at least 3 characters long")
    .max(255, "Title must be less than 255 characters"),
  description: z
    .string()
    .min(5, "Description must be at least 5 characters long")
    .max(255, "Description must be less than 255 characters long"),
  content: z.string().min(10, "Content must be at least 10 characters long"),
  categoryId: z
    .string()
    .min(1, "Select a category")
    .transform((s) => Number.parseInt(s, 10))
    .refine((n) => Number.isFinite(n) && n > 0, "Select a category"),
})

type PostFormInput = z.input<typeof postSchema>
type PostFormOutput = z.output<typeof postSchema>

interface PostFormProps {
  post?: {
    id: number
    title: string
    description: string
    content: string
    slug: string
    imageUrls?: string[] | string | null
    videoUrls?: string[] | string | null
    categoryId?: number | null
  }
  mode?: "create" | "edit"
}

function PostForm({ post, mode = "create" }: PostFormProps){
    const [isPending,startTransition] = useTransition()
    const router = useRouter()
    const { resolvedTheme } = useTheme()
    const { t, locale } = useLocale()
    const [aiBrief, setAiBrief] = useState("")
    const [aiLoading, setAiLoading] = useState(false)
    const parseMediaField = (media?: string[] | string | null) => {
        if (!media) return []
        if (Array.isArray(media)) return media
        try {
            return JSON.parse(media)
        } catch {
            return []
        }
    }
    const [imageUrls, setImageUrls] = useState<string[]>(() => parseMediaField(post?.imageUrls))
    const [videoUrls, setVideoUrls] = useState<string[]>(() => parseMediaField(post?.videoUrls))
    const [urlMediaType, setUrlMediaType] = useState<"image" | "video">("image")
    const [urlInput, setUrlInput] = useState("")
    const [isUploading,setIsUploading] = useState(false)
    const [categories, setCategories] = useState<PostCategory[]>([])
    const [viewerRole, setViewerRole] = useState<"USER" | "ADMIN" | null>(null)
    const isAdmin = viewerRole === "ADMIN"
    const fileInputRef = useRef<HTMLInputElement>(null)
    const [pollEnabled, setPollEnabled] = useState(false)
    const [pollDraft, setPollDraft] = useState<PollDraft>(() => emptyPollDraft())
    const [contentMentions, setContentMentions] = useState<MentionUser[]>(() =>
      extractMentions(post?.content ?? "")
    )
    const { register, handleSubmit, setValue, control, formState: { errors } } = useForm<
      PostFormInput,
      unknown,
      PostFormOutput
    >({
        resolver: zodResolver(postSchema),
        defaultValues:{
            title: post?.title || "",
            description: post?.description || "",
            content: stripMentions(post?.content || ""),
            categoryId:
              post?.categoryId != null && post.categoryId > 0
                ? String(post.categoryId)
                : "",
        }
    })

    const applyAiSuggestion = async () => {
      const brief = aiBrief.trim()
      if (brief.length < 5) {
        toast.error(t("postForm.aiBriefTooShort"))
        return
      }
      if (!getAccessToken()) {
        toast.error(t("post.signInToast"))
        router.push("/auth")
        return
      }
      setAiLoading(true)
      try {
        const res = await authFetch("/ai/suggest-post", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            brief,
            locale,
            categoryNames: categories.map((c) => c.name),
          }),
        })
        if (res.status === 429) {
          toast.error(t("postForm.aiRateLimited"))
          return
        }
        if (!res.ok) {
          const err = (await res.json().catch(() => null)) as { message?: string } | null
          throw new Error(
            typeof err?.message === "string" ? err.message : t("postForm.aiSuggestFail")
          )
        }
        const data = (await res.json()) as {
          title?: string
          description?: string
          content?: string
          categoryName?: string | null
        }
        if (!data.title || !data.description || !data.content) {
          throw new Error(t("postForm.aiSuggestFail"))
        }
        setValue("title", data.title, { shouldDirty: true, shouldValidate: true })
        setValue("description", data.description, { shouldDirty: true, shouldValidate: true })
        setValue("content", data.content, { shouldDirty: true, shouldValidate: true })
        if (data.categoryName) {
          const match = categories.find(
            (c) => c.name.toLowerCase() === data.categoryName!.toLowerCase()
          )
          if (match) {
            setValue("categoryId", String(match.id), {
              shouldDirty: true,
              shouldValidate: true,
            })
          }
        }
        toast.success(t("postForm.aiFilled"))
      } catch (e) {
        toast.error(e instanceof Error ? e.message : t("postForm.aiSuggestFail"))
      } finally {
        setAiLoading(false)
      }
    }

    useEffect(() => {
      let cancelled = false
      void fetch(apiUrl("/categories"), { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : []))
        .then((data: unknown) => {
          if (cancelled) return
          if (!Array.isArray(data)) {
            setCategories([])
            return
          }
          const parsed: PostCategory[] = data
            .filter(
              (row): row is Record<string, unknown> =>
                row !== null && typeof row === "object"
            )
            .map((row) => ({
              id: Number(row.id),
              name: String(row.name ?? ""),
              slug: String(row.slug ?? ""),
              sortOrder: Number(row.sortOrder ?? 0),
            }))
            .filter((c) => Number.isFinite(c.id) && c.id > 0 && c.name.length > 0)
          setCategories(parsed)
        })
        .catch(() => {
          if (!cancelled) setCategories([])
        })
      return () => {
        cancelled = true
      }
    }, [])

    useEffect(() => {
      const token = getAccessToken()
      if (!token) {
        setViewerRole(null)
        return
      }
      let cancelled = false
      void authFetch("/me", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((me: unknown) => {
          if (cancelled) return
          const role =
            me && typeof me === "object" && "role" in me && (me as { role?: unknown }).role === "ADMIN"
              ? "ADMIN"
              : "USER"
          setViewerRole(role)
        })
        .catch(() => {
          if (!cancelled) setViewerRole(null)
        })
      return () => {
        cancelled = true
      }
    }, [])

    const [catDialogOpen, setCatDialogOpen] = useState(false)
    const [catName, setCatName] = useState("")
    const [catSlug, setCatSlug] = useState("")
    const [catSortOrder, setCatSortOrder] = useState("0")

    const createCategory = async () => {
      if (!isAdmin) return
      if (!catName.trim()) {
        toast.error("Category name is required")
        return
      }
      try {
        const res = await authFetch("/admin/categories", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: catName.trim(),
            slug: catSlug.trim() ? catSlug.trim() : undefined,
            sortOrder: Number.parseInt(catSortOrder || "0", 10) || 0,
          }),
        })
        if (!res.ok) {
          const err = await res.json().catch(() => null)
          throw new Error(err?.message ?? "Request failed")
        }
        toast.success("Category created")
        setCatDialogOpen(false)
        setCatName("")
        setCatSlug("")
        setCatSortOrder("0")
        // reload categories list from DB
        const next = await fetch(apiUrl("/categories"), { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : []))
          .catch(() => [])
        if (Array.isArray(next)) {
          const parsed: PostCategory[] = next
            .filter((row): row is Record<string, unknown> => row !== null && typeof row === "object")
            .map((row) => ({
              id: Number(row.id),
              name: String(row.name ?? ""),
              slug: String(row.slug ?? ""),
              sortOrder: Number(row.sortOrder ?? 0),
            }))
            .filter((c) => Number.isFinite(c.id) && c.id > 0 && c.name.length > 0)
          setCategories(parsed)
        }
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Create category failed")
      }
    }
    //SUBMIT FORM
    const onFormSubmit = async (data: PostFormOutput) => {
        let poll: PollInput | undefined
        if (mode === "create" && pollEnabled) {
            const result = toPollInput(pollDraft)
            if (!result.ok) {
                toast.error(t(result.error))
                return
            }
            poll = result.poll
        }
        startTransition(async()=>{
            try{
                const payload = {
                    title: data.title,
                    description: data.description,
                    content: serializeMentions(data.content, contentMentions),
                    categoryId: data.categoryId,
                    imageUrls: imageUrls.length ? JSON.stringify(imageUrls) : null,
                    videoUrls: videoUrls.length ? JSON.stringify(videoUrls) : null,
                    ...(poll && { poll }),
                }

                const res = await (mode === "edit" && post
                    ? authFetch(`/posts/${post.id}`, {
                        method: "PATCH",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify(payload),
                      })
                    : authFetch("/posts", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify(payload),
                      }))

                if (!res.ok) {
                    const err = await res.json().catch(() => null)
                    throw new Error(err?.message ?? "Request failed")
                }
                const out = await res.json()

                if(out){
                    toast(mode === "edit" ? "Post updated successfully!" : "Post created successfully!")
                    if (mode === "edit") {
                        router.push(`/post/${out.slug || post?.slug}`)
                        router.refresh()
                    } else {
                        router.push("/")
                        router.refresh()
                    }
                }
            }catch(e){
                const msg =
                  e instanceof Error && e.message
                    ? e.message
                    : `Failed to ${mode === "edit" ? "update" : "create"} post!`
                toast.error(msg)
            }
        })
    }
    //UPLOAD FILE
    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || [])
        if (files.length === 0) return
        const IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"]
        const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"]
        const MAX_IMAGE_SIZE = 10 * 1024 * 1024 // 10MB
        const MAX_VIDEO_SIZE = 50 * 1024 * 1024 // 50MB

        const extKind = (name: string): "image" | "video" | null => {
            const m = name.toLowerCase().match(/\.([a-z0-9]+)$/)
            const ext = m?.[1] ?? ""
            if (["jpg", "jpeg", "png", "webp", "gif"].includes(ext)) return "image"
            if (["mp4", "mov", "webm", "m4v"].includes(ext)) return "video"
            return null
        }

        for (const file of files) {
            const byMimeImage = IMAGE_TYPES.includes(file.type)
            const byMimeVideo = VIDEO_TYPES.includes(file.type)
            const byExt = !file.type ? extKind(file.name) : null
            const isImage = byMimeImage || byExt === "image"
            const isVideo = byMimeVideo || byExt === "video"
            if (!isImage && !isVideo) {
                toast.error(`File ${file.name} is not a supported format`)
                return
            }
            const maxSize = isVideo ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE
            if (file.size > maxSize) {
                toast.error(`File ${file.name} exceeds ${isVideo ? "50MB" : "10MB"} limit`)
                return
            }
        }
        setIsUploading(true)

        try {
            const formData = new FormData()
            files.forEach((file) => {
                formData.append("files", file)
            })
            const response = await fetch(apiUrl("/upload"), {
                method: "POST",
                body: formData,
            })
            const result = await response.json().catch(() => ({}))

            if (!response.ok) {
                const msg =
                    typeof result?.message === "string"
                        ? result.message
                        : Array.isArray(result?.message)
                          ? result.message.join(", ")
                          : "Upload failed"
                toast.error(msg)
                return
            }

            if (result.success) {
                const newImages: string[] = result.imageUrls ?? []
                const newVideos: string[] = result.videoUrls ?? []
                if (newImages.length) setImageUrls((prev) => [...prev, ...newImages])
                if (newVideos.length) setVideoUrls((prev) => [...prev, ...newVideos])
                const parts: string[] = []
                if (newImages.length) parts.push(`${newImages.length} image(s)`)
                if (newVideos.length) parts.push(`${newVideos.length} video(s)`)
                if (parts.length) {
                    toast.success(`Uploaded: ${parts.join(", ")}`)
                } else {
                    toast.error("Server returned no media URLs")
                }
            } else {
                toast.error(result.error || "Upload failed")
            }
        } catch {
            toast.error("Upload failed")
        } finally {
            setIsUploading(false)
            if (fileInputRef.current) {
                fileInputRef.current.value = ""
            }
        }
    }
    //UPLOAD URL (images + direct video files go through API; YouTube/Vimeo added locally — same player as the feed)
    const handleUrlUpload = async () => {
        const trimmed = urlInput.trim()
        if (!trimmed) {
            toast.error("Please enter a media URL")
            return
        }

        if (urlMediaType === "image" && isEmbedProviderUrl(trimmed)) {
            toast.error("That link is a video embed. Switch to the Video tab to add it.")
            return
        }

        if (urlMediaType === "video" && isEmbedProviderUrl(trimmed)) {
            if (videoUrls.includes(trimmed)) {
                toast.info("This video link is already in the list")
                return
            }
            setVideoUrls((prev) => [...prev, trimmed])
            setUrlInput("")
            toast.success("Video added — it plays inline on your post (YouTube / Vimeo).")
            return
        }

        setIsUploading(true)
        try {
            const response = await fetch(apiUrl("/upload/from-url"), {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ mediaUrl: trimmed, mediaType: urlMediaType })
            })

            const result = await response.json().catch(() => ({}))

            if (!response.ok) {
                const msg =
                    typeof result?.message === "string"
                        ? result.message
                        : Array.isArray(result?.message)
                          ? result.message.join(", ")
                          : "Failed to upload media from URL"
                toast.error(msg)
                return
            }

            if (result.success) {
                const newImages: string[] = result.imageUrls ?? []
                const newVideos: string[] = result.videoUrls ?? []
                if (newImages.length) {
                    setImageUrls((prev) => [...prev, ...newImages])
                }
                if (newVideos.length) {
                    setVideoUrls((prev) => [...prev, ...newVideos])
                }
                setUrlInput("")
                toast.success(
                    urlMediaType === "image"
                        ? "Image added from URL."
                        : "Video file added from URL — hosted and playable on the site."
                )
            } else {
                toast.error(result.error || "Failed to upload media from URL")
            }
        } catch {
            toast.error("Failed to upload media from URL")
        } finally {
            setIsUploading(false)
        }
    }
    //REMOVE IMAGE
    const removeImage = (index: number) => {
        setImageUrls(prev => prev.filter((_, i) => i !== index))
    }
    const removeVideo = (index: number) => {
        setVideoUrls(prev => prev.filter((_, i) => i !== index))
    }
    return (
        <form className="space-y-6" onSubmit={handleSubmit(onFormSubmit)}>
            <div className="space-y-3 rounded-2xl border border-primary/20 bg-primary/5 p-4">
              <div className="flex items-start gap-2">
                <div className="mt-0.5 rounded-lg bg-primary/15 p-1.5">
                  <Sparkles className="h-4 w-4 text-primary" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{t("postForm.aiTitle")}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{t("postForm.aiHint")}</p>
                </div>
              </div>
              <textarea
                value={aiBrief}
                onChange={(e) => setAiBrief(e.target.value.slice(0, 2000))}
                placeholder={t("postForm.aiPlaceholder")}
                rows={3}
                disabled={isPending || aiLoading}
                className="w-full resize-none rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
              />
              <Button
                type="button"
                className="rounded-full"
                disabled={isPending || aiLoading || aiBrief.trim().length < 5}
                onClick={() => void applyAiSuggestion()}
              >
                {aiLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {t("postForm.aiGenerating")}
                  </>
                ) : (
                  <>
                    <Sparkles className="mr-2 h-4 w-4" />
                    {t("postForm.aiGenerate")}
                  </>
                )}
              </Button>
            </div>

            <div className="space-y-2">
                {/* Title */}
                <Label htmlFor="title">Title</Label>
                <Input id="title" placeholder="Enter post title" {...register("title")} disabled={isPending}/>
                {
                    errors?.title && 
                    <p className="text-sm text-red-700">{errors.title.message}</p>
                }
            </div>
            <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="categoryId">Category</Label>
                  {isAdmin ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-xl"
                      onClick={() => setCatDialogOpen(true)}
                      disabled={isPending}
                    >
                      <Plus className="mr-2 h-4 w-4" />
                      New category
                    </Button>
                  ) : null}
                </div>
                <select
                    id="categoryId"
                    style={{ colorScheme: resolvedTheme === "dark" ? "dark" : "light" }}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                    {...register("categoryId")}
                    disabled={isPending || categories.length === 0}
                >
                    <option value="">
                        {categories.length === 0 ? "No categories — run DB migration" : "Select a category"}
                    </option>
                    {categories.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                            {c.name}
                        </option>
                    ))}
                </select>
                {errors?.categoryId ? (
                    <p className="text-sm text-red-700">{String(errors.categoryId.message)}</p>
                ) : null}
            </div>

            <Dialog open={catDialogOpen} onOpenChange={setCatDialogOpen}>
              <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle>Create category</DialogTitle>
                </DialogHeader>
                <div className="grid gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="cat-name">Name</Label>
                    <Input
                      id="cat-name"
                      value={catName}
                      onChange={(e) => setCatName(e.target.value)}
                      disabled={isPending}
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="cat-slug">Slug (optional)</Label>
                    <Input
                      id="cat-slug"
                      value={catSlug}
                      onChange={(e) => setCatSlug(e.target.value)}
                      disabled={isPending}
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="cat-sort">Sort order</Label>
                    <Input
                      id="cat-sort"
                      value={catSortOrder}
                      onChange={(e) => setCatSortOrder(e.target.value)}
                      inputMode="numeric"
                      disabled={isPending}
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-xl"
                      onClick={() => setCatDialogOpen(false)}
                      disabled={isPending}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      className="rounded-xl"
                      onClick={() => void createCategory()}
                      disabled={isPending || !catName.trim()}
                    >
                      Create
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
            {/* Description */}
            <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <textarea
                    id="description"
                    placeholder="Enter a short post description"
                    className="w-full border rounded p-2"
                    rows={3}
                    {...register("description")}
                    disabled={isPending}
                />
                {
                    errors?.description && 
                    <p className="text-sm text-red-700">{errors.description.message}</p>
                }
            </div>
            {/* Content */}
            <div className="space-y-2">
                <Label htmlFor="content">Content</Label>
                <Controller
                    name="content"
                    control={control}
                    render={({ field }) => (
                        <MentionTextarea
                            id="content"
                            ref={field.ref}
                            name={field.name}
                            placeholder="Enter post content (type @ to mention)"
                            className="w-full border rounded p-2 min-h-[250px] resize-none"
                            rows={3}
                            value={field.value ?? ""}
                            onChange={field.onChange}
                            onBlur={field.onBlur}
                            mentions={contentMentions}
                            onMentionsChange={setContentMentions}
                            disabled={isPending}
                        />
                    )}
                />
                {
                    errors?.content && 
                    <p className="text-sm text-red-700">{errors.content.message}</p>
                }
            </div>

            {mode === "create" ? (
                <div className="space-y-2">
                    <button
                        type="button"
                        onClick={() => setPollEnabled((v) => !v)}
                        disabled={isPending}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                    >
                        <BarChart3 className="h-4 w-4" />
                        {pollEnabled ? t("poll.remove") : t("poll.add")}
                    </button>
                    {pollEnabled ? (
                        <PollComposer value={pollDraft} onChange={setPollDraft} disabled={isPending} />
                    ) : null}
                </div>
            ) : null}
            
             {/* Media Upload Section */}
            <div className="space-y-4">
                <Label>Post Media (Images / Videos)</Label>
                
                {/* Upload từ files */}
                <div className="space-y-2">
                    <Input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*,video/*"
                        multiple
                        onChange={handleFileUpload}
                        disabled={isPending || isUploading}
                        className="cursor-pointer"
                    />
                    <p className="text-xs text-muted-foreground">
                        Upload multiple images (max 10MB each) or videos (mp4/mov/webm, max 50MB each)
                    </p>
                </div>

                {/* Add from URL */}
                <Tabs
                    value={urlMediaType}
                    onValueChange={(v) => setUrlMediaType(v as "image" | "video")}
                    className="rounded-xl border border-border/80 bg-muted/20 p-3"
                >
                    <TabsList className="h-9 w-full max-w-md">
                        <TabsTrigger value="image" className="flex-1" disabled={isPending}>
                            Image link
                        </TabsTrigger>
                        <TabsTrigger value="video" className="flex-1" disabled={isPending}>
                            Video link
                        </TabsTrigger>
                    </TabsList>
                    <TabsContent value="image" className="mt-3 space-y-2">
                        <p className="text-xs leading-relaxed text-muted-foreground">
                            Paste a direct link to an image file (for example ending in .jpg or .png). We download it and
                            host it for your post.
                        </p>
                    </TabsContent>
                    <TabsContent value="video" className="mt-3 space-y-2">
                        <p className="text-xs leading-relaxed text-muted-foreground">
                            <span className="font-medium text-foreground/90">YouTube or Vimeo</span> — paste the page
                            URL; it embeds and plays inside your site (no heavy upload).{" "}
                            <span className="font-medium text-foreground/90">Direct file</span> — paste a .mp4 / .webm
                            URL to store it on our CDN like a file upload.
                        </p>
                    </TabsContent>
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                        <Input
                            type="url"
                            placeholder={
                                urlMediaType === "image"
                                    ? "https://example.com/photo.jpg"
                                    : "YouTube, Vimeo, or direct .mp4 / .webm URL"
                            }
                            value={urlInput}
                            onChange={(e) => setUrlInput(e.target.value)}
                            disabled={isPending || isUploading}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    e.preventDefault()
                                    void handleUrlUpload()
                                }
                            }}
                            className="flex-1"
                            style={{ colorScheme: resolvedTheme === "dark" ? "dark" : "light" }}
                        />
                        <Button
                            type="button"
                            onClick={() => void handleUrlUpload()}
                            disabled={isPending || isUploading || !urlInput.trim()}
                            variant="secondary"
                            className="shrink-0 gap-2 sm:min-w-[7rem]"
                        >
                            {isUploading ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <LinkIcon className="h-4 w-4" />
                            )}
                            Add
                        </Button>
                    </div>
                </Tabs>

                {/* Image Preview Grid */}
                {imageUrls.length > 0 && (
                    <div className="space-y-2">
                        <p className="text-sm font-medium">Uploaded Images ({imageUrls.length})</p>
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                            {imageUrls.map((url, index) => (
                                <div key={index} className="relative group aspect-square rounded-lg overflow-hidden border">
                                    <Image
                                        src={url}
                                        alt={`Upload ${index + 1}`}
                                        fill
                                        className="object-cover"
                                        sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
                                    />
                                    <Button
                                        type="button"
                                        variant="destructive"
                                        size="icon"
                                        onClick={() => removeImage(index)}
                                        disabled={isPending}
                                        className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity"
                                    >
                                        <X className="h-4 w-4" />
                                    </Button>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Video Preview Grid */}
                {videoUrls.length > 0 && (
                    <div className="space-y-2">
                        <p className="text-sm font-medium">Videos ({videoUrls.length})</p>
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            {videoUrls.map((url, index) => (
                                <div
                                    key={index}
                                    className="relative group aspect-video max-h-72 w-full overflow-hidden rounded-xl border bg-black shadow-sm"
                                >
                                    <PostVideo
                                        src={url}
                                        frameClassName="h-full w-full"
                                        className="h-full w-full"
                                    />
                                    <Button
                                        type="button"
                                        variant="destructive"
                                        size="icon"
                                        onClick={() => removeVideo(index)}
                                        disabled={isPending}
                                        className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity"
                                    >
                                        <X className="h-4 w-4" />
                                    </Button>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            <Button className="mt-5 w-full" disabled={isPending} type="submit">
                {
                    isPending 
                        ? (mode === "edit" ? "Updating Post..." : "Saving Post...") 
                        : (mode === "edit" ? "Update Post" : "Create Post")
                }
            </Button>
        </form>
    )
}
export default PostForm