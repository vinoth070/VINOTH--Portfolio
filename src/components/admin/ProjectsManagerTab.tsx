import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Upload,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import { uploadPortfolioImage } from '../../lib/storageService';
import {
  isSafeAssetOrHttpUrl,
  isSafeHttpUrl,
  validateImageFile,
} from '../../lib/validators';
import type { ProjectImage, ProjectItem } from '../../types/portfolio';
import { ResolvedAssetImg } from './ResolvedAssetImg';

interface ProjectsManagerTabProps {
  projects: ProjectItem[];
  onChangeProjects: (next: ProjectItem[]) => void;
  onStatus: (msg: string, isError?: boolean) => void;
}

export const ProjectsManagerTab: React.FC<ProjectsManagerTabProps> = ({
  projects,
  onChangeProjects,
  onStatus,
}) => {
  const [editing, setEditing] = useState<ProjectItem | null>(null);
  const [tagsInput, setTagsInput] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ProjectItem | null>(null);

  const openEditor = (project?: ProjectItem) => {
    if (project) {
      setEditing({
        ...project,
        images: project.images.map(img => ({ ...img })),
        tags: [...project.tags],
      });
      setTagsInput(project.tags.join(', '));
    } else {
      const nextNum = String(projects.length + 1).padStart(2, '0');
      setEditing({
        id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        number: nextNum,
        title: '',
        category: 'Personal',
        projectType: 'Web / 3D',
        description: '',
        liveUrl: '',
        githubUrl: '',
        tags: [],
        images: [],
        sortOrder: projects.length,
      });
      setTagsInput('');
    }
  };

  const handleUploadImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!editing || files.length === 0) return;

    for (const file of files) {
      const err = validateImageFile(file, true);
      if (err) {
        onStatus(`${file.name}: ${err}`, true);
        return;
      }
    }

    setUploadingImg(true);
    setUploadProgress(0);
    try {
      const uploaded: ProjectImage[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const result = await uploadPortfolioImage(
          'project',
          file,
          editing.id,
          pct =>
            setUploadProgress(
              Math.round(((i + pct / 100) / files.length) * 100)
            )
        );
        uploaded.push({
          url: result.downloadUrl,
          alt: `${editing.title.trim() || 'Project'} preview`,
        });
      }
      setEditing(prev =>
        prev ? { ...prev, images: [...prev.images, ...uploaded] } : null
      );
      onStatus(
        `Uploaded ${uploaded.length} image(s) to Firebase Storage. Apply project changes and click "Publish Live".`
      );
    } catch (err) {
      onStatus(
        err instanceof Error ? err.message : 'Cloud image upload failed.',
        true
      );
    } finally {
      setUploadingImg(false);
      setUploadProgress(null);
    }
  };

  const handleReplaceSingleImage = async (
    idx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!editing || !file) return;
    const err = validateImageFile(file, true);
    if (err) {
      onStatus(`${file.name}: ${err}`, true);
      return;
    }
    setUploadingImg(true);
    setUploadProgress(0);
    try {
      const result = await uploadPortfolioImage(
        'project',
        file,
        editing.id,
        pct => setUploadProgress(pct)
      );
      const nextImgs = [...editing.images];
      nextImgs[idx] = {
        ...nextImgs[idx],
        url: result.downloadUrl,
        alt: nextImgs[idx].alt || `${editing.title.trim() || 'Project'} preview`,
      };
      setEditing({ ...editing, images: nextImgs });
      onStatus(
        'Image uploaded to Firebase Storage. Apply & Publish Live to update visitors.'
      );
    } catch (err) {
      onStatus(
        err instanceof Error ? err.message : 'Could not replace image.',
        true
      );
    } finally {
      setUploadingImg(false);
      setUploadProgress(null);
    }
  };

  const handleApplyProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.title.trim()) {
      onStatus('Project title is required.', true);
      return;
    }
    if (editing.liveUrl.trim() && !isSafeHttpUrl(editing.liveUrl)) {
      onStatus('Live URL must start with https:// or http://.', true);
      return;
    }
    if (editing.githubUrl.trim() && !isSafeHttpUrl(editing.githubUrl)) {
      onStatus('GitHub URL must start with https:// or http://.', true);
      return;
    }
    for (const img of editing.images) {
      if (img.url.trim() && !isSafeAssetOrHttpUrl(img.url)) {
        onStatus(
          `Invalid image URL "${img.url}". Use an uploaded image, /assets/ path, or http(s) URL.`,
          true
        );
        return;
      }
    }

    const parsedTags = tagsInput
      .split(',')
      .map(t => t.trim())
      .filter(Boolean);

    const cleaned: ProjectItem = {
      ...editing,
      number: editing.number.trim() || '01',
      title: editing.title.trim(),
      category: editing.category.trim() || 'Personal',
      projectType: editing.projectType.trim(),
      description: editing.description.trim(),
      liveUrl: editing.liveUrl.trim(),
      githubUrl: editing.githubUrl.trim(),
      tags: parsedTags,
      images: editing.images.filter(img => img.url.trim().length > 0),
    };

    const exists = projects.some(p => p.id === cleaned.id);
    const nextList = exists
      ? projects.map(p => (p.id === cleaned.id ? cleaned : p))
      : [...projects, cleaned];

    onChangeProjects(
      nextList.map((item, idx) => ({ ...item, sortOrder: idx }))
    );
    setEditing(null);
    onStatus(
      `Updated "${cleaned.title}" in your local draft. Click "Save Draft" above to store on this device.`
    );
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= projects.length) return;
    const reordered = [...projects];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    onChangeProjects(
      reordered.map((item, idx) => ({ ...item, sortOrder: idx }))
    );
    onStatus('Updated project order in draft.');
  };

  const handleConfirmDelete = () => {
    if (!confirmDelete) return;
    const next = projects
      .filter(p => p.id !== confirmDelete.id)
      .map((item, idx) => ({ ...item, sortOrder: idx }));
    onChangeProjects(next);
    onStatus(`Removed "${confirmDelete.title}" from local draft.`);
    setConfirmDelete(null);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold uppercase tracking-tight text-[#D7E2EA]">
            Projects ({projects.length})
          </h3>
          <p className="text-xs text-[#D7E2EA]/60">
            Add projects, upload/replace gallery images in Firebase Storage,
            reorder display sequence, or edit links.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openEditor()}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-medium uppercase tracking-widest text-white cursor-pointer"
          style={{
            background:
              'linear-gradient(123deg, #18011F 7%, #B600A8 37%, #7621B0 72%, #BE4C00 100%)',
            outline: '1.5px solid white',
            outlineOffset: '-2px',
          }}
        >
          <Plus className="w-4 h-4" />
          <span>Add Project</span>
        </button>
      </div>

      {/* List */}
      <div className="flex flex-col gap-3">
        {projects.length === 0 ? (
          <div className="rounded-2xl border border-[#D7E2EA]/15 bg-[#121212] p-8 text-center text-sm text-[#D7E2EA]/60">
            No projects in this draft yet. Click "Add Project" to create one.
          </div>
        ) : (
          projects.map((project, idx) => (
            <div
              key={project.id}
              className="rounded-2xl border border-[#D7E2EA]/15 bg-[#121212] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-4 min-w-0">
                <span className="text-2xl font-black text-[#BBCCD7] tabular-nums shrink-0">
                  {project.number}
                </span>
                {project.images[0] &&
                  isSafeAssetOrHttpUrl(project.images[0].url) && (
                    <ResolvedAssetImg
                      srcRef={project.images[0].url}
                      alt={project.images[0].alt}
                      className="w-16 h-12 rounded-lg object-cover border border-[#D7E2EA]/15 shrink-0"
                    />
                  )}
                <div className="min-w-0">
                  <p className="text-sm font-semibold uppercase text-[#D7E2EA] truncate">
                    {project.title}
                  </p>
                  <p className="text-xs text-[#D7E2EA]/60 truncate">
                    {project.category} · {project.projectType} ·{' '}
                    {project.images.length} image(s)
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => handleMove(idx, -1)}
                  aria-label={`Move ${project.title} up`}
                  className="p-2 rounded-full border border-[#D7E2EA]/20 hover:border-[#D7E2EA]/60 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === projects.length - 1}
                  onClick={() => handleMove(idx, 1)}
                  aria-label={`Move ${project.title} down`}
                  className="p-2 rounded-full border border-[#D7E2EA]/20 hover:border-[#D7E2EA]/60 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => openEditor(project)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#D7E2EA]/30 text-xs uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(project)}
                  aria-label={`Delete ${project.title}`}
                  className="p-2 rounded-full border border-red-400/30 text-red-300 hover:bg-red-950/40 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Editor Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setEditing(null)}
        >
          <form
            onSubmit={handleApplyProject}
            onClick={e => e.stopPropagation()}
            className="w-full max-w-2xl rounded-[28px] border border-[#D7E2EA]/25 bg-[#0C0C0C] text-[#D7E2EA] p-6 sm:p-8 max-h-[90vh] overflow-y-auto flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-xl font-bold uppercase tracking-tight">
                {projects.some(p => p.id === editing.id)
                  ? `Edit ${editing.title || 'Project'}`
                  : 'New Project'}
              </h4>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close project editor"
                className="p-2 rounded-full border border-[#D7E2EA]/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <label className="flex flex-col gap-1 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                <span>Number</span>
                <input
                  type="text"
                  required
                  maxLength={8}
                  value={editing.number}
                  onChange={e =>
                    setEditing({ ...editing, number: e.target.value })
                  }
                  className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                />
              </label>

              <label className="sm:col-span-3 flex flex-col gap-1 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                <span>Title</span>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={editing.title}
                  onChange={e =>
                    setEditing({ ...editing, title: e.target.value })
                  }
                  className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                <span>Category (e.g. Client / Personal)</span>
                <input
                  type="text"
                  maxLength={60}
                  value={editing.category}
                  onChange={e =>
                    setEditing({ ...editing, category: e.target.value })
                  }
                  className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                <span>Project Type (e.g. Web / 3D)</span>
                <input
                  type="text"
                  maxLength={60}
                  value={editing.projectType}
                  onChange={e =>
                    setEditing({ ...editing, projectType: e.target.value })
                  }
                  className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
              <span>Description</span>
              <textarea
                rows={3}
                maxLength={1000}
                value={editing.description}
                onChange={e =>
                  setEditing({ ...editing, description: e.target.value })
                }
                className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA] resize-none"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                <span>Live URL (https://...)</span>
                <input
                  type="url"
                  value={editing.liveUrl}
                  onChange={e =>
                    setEditing({ ...editing, liveUrl: e.target.value })
                  }
                  placeholder="https://example.com"
                  className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                <span>GitHub Repo URL (https://...)</span>
                <input
                  type="url"
                  value={editing.githubUrl}
                  onChange={e =>
                    setEditing({ ...editing, githubUrl: e.target.value })
                  }
                  placeholder="https://github.com/..."
                  className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
              <span>Tags (comma-separated)</span>
              <input
                type="text"
                value={tagsInput}
                onChange={e => setTagsInput(e.target.value)}
                placeholder="3D, Web Design, Motion"
                className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
              />
            </label>

            {/* Images Manager */}
            <div className="rounded-xl border border-[#D7E2EA]/15 bg-[#121212] p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs uppercase tracking-wider text-[#BBCCD7]">
                  Gallery Images ({editing.images.length}) — First 3 fill card
                  grid
                </span>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#D7E2EA]/30 text-xs uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {uploadingImg
                      ? uploadProgress !== null
                        ? `Uploading ${uploadProgress}%`
                        : 'Uploading...'
                      : 'Upload Images'}
                  </span>
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={handleUploadImages}
                    className="sr-only"
                  />
                </label>
              </div>

              {editing.images.map((img, idx) => (
                <div
                  key={`${img.url}-${idx}`}
                  className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-lg border border-[#D7E2EA]/10 bg-[#0C0C0C] p-2.5"
                >
                  <ResolvedAssetImg
                    srcRef={img.url}
                    alt={img.alt || 'Preview'}
                    className="w-16 h-12 rounded object-cover shrink-0 bg-[#16181c]"
                  />
                  <div className="flex-1 flex flex-col gap-1.5 min-w-0">
                    <input
                      type="text"
                      value={img.url}
                      onChange={e => {
                        const next = [...editing.images];
                        next[idx] = { ...next[idx], url: e.target.value };
                        setEditing({ ...editing, images: next });
                      }}
                      placeholder="Image URL or idb:// local ref"
                      className="rounded border border-[#D7E2EA]/15 bg-[#141414] px-2.5 py-1 text-xs text-[#D7E2EA]"
                    />
                    <input
                      type="text"
                      value={img.alt}
                      onChange={e => {
                        const next = [...editing.images];
                        next[idx] = { ...next[idx], alt: e.target.value };
                        setEditing({ ...editing, images: next });
                      }}
                      placeholder="Alt description"
                      className="rounded border border-[#D7E2EA]/15 bg-[#141414] px-2.5 py-1 text-xs text-[#D7E2EA]"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                    <label className="px-2.5 py-1 rounded-full border border-[#D7E2EA]/25 text-[11px] uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer">
                      Replace
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={e => handleReplaceSingleImage(idx, e)}
                        className="sr-only"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => {
                        const next = [...editing.images];
                        const [m] = next.splice(idx, 1);
                        next.splice(idx - 1, 0, m);
                        setEditing({ ...editing, images: next });
                      }}
                      aria-label="Move image up"
                      className="p-1.5 rounded-full border border-[#D7E2EA]/20 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === editing.images.length - 1}
                      onClick={() => {
                        const next = [...editing.images];
                        const [m] = next.splice(idx, 1);
                        next.splice(idx + 1, 0, m);
                        setEditing({ ...editing, images: next });
                      }}
                      aria-label="Move image down"
                      className="p-1.5 rounded-full border border-[#D7E2EA]/20 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = editing.images.filter((_, i) => i !== idx);
                        setEditing({ ...editing, images: next });
                      }}
                      aria-label="Remove image"
                      className="p-1.5 rounded-full border border-red-400/30 text-red-300 hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={() =>
                  setEditing({
                    ...editing,
                    images: [...editing.images, { url: '', alt: '' }],
                  })
                }
                className="self-start text-xs uppercase tracking-wider text-[#BBCCD7] hover:underline cursor-pointer"
              >
                + Add Image URL Manually
              </button>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-5 py-2 rounded-full border border-[#D7E2EA]/25 text-xs uppercase tracking-widest cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploadingImg}
                className="inline-flex items-center gap-2 px-6 py-2 rounded-full text-xs font-medium uppercase tracking-widest text-white cursor-pointer disabled:opacity-50"
                style={{
                  background:
                    'linear-gradient(123deg, #18011F 7%, #B600A8 37%, #7621B0 72%, #BE4C00 100%)',
                  outline: '1.5px solid white',
                  outlineOffset: '-2px',
                }}
              >
                <Check className="w-3.5 h-3.5" />
                <span>Apply to Draft</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            className="rounded-3xl border border-[#D7E2EA]/25 bg-[#0C0C0C] p-6 max-w-md w-full flex flex-col gap-4"
            onClick={e => e.stopPropagation()}
          >
            <h4 className="text-lg font-bold uppercase text-[#D7E2EA]">
              Delete Project?
            </h4>
            <p className="text-sm text-[#D7E2EA]/75">
              Remove{' '}
              <strong className="text-white">{confirmDelete.title}</strong> from
              your local draft?
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-5 py-2 rounded-full border border-[#D7E2EA]/25 text-xs uppercase tracking-widest cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-5 py-2 rounded-full bg-red-600 text-white text-xs uppercase tracking-widest cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
