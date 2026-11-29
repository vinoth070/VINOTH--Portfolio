import React, { useState } from 'react';
import {
  X,
  Mail,
  MapPin,
  FileText,
  ExternalLink,
  AlertCircle,
  Download,
  Copy,
  Check,
  Loader2,
} from 'lucide-react';
import { downloadResumePdf } from '../lib/resumeService';
import { isSafeAssetOrHttpUrl, isSafeHttpUrl } from '../lib/validators';
import type { ProfileData } from '../types/portfolio';

interface ContactModalProps {
  isOpen: boolean;
  profile: ProfileData;
  onClose: () => void;
  onPreviewResume?: (
    url: string,
    fileName: string,
    sizeBytes?: number | null
  ) => void;
}

export const ContactModal: React.FC<ContactModalProps> = ({
  isOpen,
  profile,
  onClose,
  onPreviewResume,
}) => {
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [message, setMessage] = useState('');
  const [formNotice, setFormNotice] = useState<string | null>(null);
  const [emailCopied, setEmailCopied] = useState(false);
  const [downloadingResume, setDownloadingResume] = useState(false);

  if (!isOpen) return null;

  const hasLinkedin = isSafeHttpUrl(profile.linkedinUrl);
  const hasGithub = isSafeHttpUrl(profile.githubUrl);
  const hasResume = isSafeAssetOrHttpUrl(profile.resumeUrl);
  const extraSocials = profile.extraSocials.filter(s => isSafeHttpUrl(s.url));

  const mailtoBase =
    profile.contactDestination.startsWith('mailto:')
      ? profile.contactDestination
      : `mailto:${encodeURIComponent(profile.email)}`;

  const mailtoHref = `${mailtoBase}${mailtoBase.includes('?') ? '&' : '?'}subject=${encodeURIComponent(
    `Portfolio Inquiry from ${senderName.trim() || 'Visitor'}`
  )}&body=${encodeURIComponent(
    message.trim()
      ? `${message.trim()}\n\nFrom: ${senderName.trim()} (${senderEmail.trim()})`
      : ''
  )}`;

  const handleOpenMailApp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!senderName.trim() || !senderEmail.trim() || !message.trim()) {
      setFormNotice('Please complete your name, email, and message first.');
      return;
    }
    setFormNotice(
      `No email server is connected in this frontend-only phase, so nothing was auto-sent. Click "Open Mail App" below to send directly to ${profile.email}.`
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contact-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-[32px] border border-[#D7E2EA]/25 bg-[#0C0C0C] text-[#D7E2EA] p-6 sm:p-8 max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <h3
              id="contact-modal-title"
              className="bg-gradient-to-b from-[#D7E2EA] to-[#7D8996] bg-clip-text text-transparent text-3xl sm:text-4xl font-black uppercase tracking-tight"
            >
              Get in Touch
            </h3>
            <p className="text-sm text-[#D7E2EA]/65 mt-1">
              {profile.educationSummary}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close contact dialog"
            className="p-2 rounded-full border border-[#D7E2EA]/20 hover:border-[#D7E2EA]/60 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Contact Details & Links */}
        <div className="flex flex-col gap-3 pb-6 mb-6 border-b border-[#D7E2EA]/15 text-sm">
          <div className="flex flex-wrap items-center gap-2.5 text-[#D7E2EA]/85">
            <Mail className="w-4 h-4 text-[#BBCCD7] shrink-0" />
            <a href={`mailto:${profile.email}`} className="hover:underline">
              {profile.email}
            </a>
            {profile.email && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(profile.email);
                    setEmailCopied(true);
                    setTimeout(() => setEmailCopied(false), 2000);
                  } catch {
                    setFormNotice(`Email address: ${profile.email}`);
                  }
                }}
                aria-label="Copy email address"
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#D7E2EA]/20 text-[11px] uppercase tracking-wider text-[#D7E2EA]/75 hover:text-white hover:border-[#D7E2EA]/50 transition-colors cursor-pointer"
              >
                {emailCopied ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-300" />
                    <span className="text-emerald-300">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 text-[#D7E2EA]/70">
            <MapPin className="w-4 h-4 text-[#BBCCD7]" />
            <span>{profile.location}</span>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2 text-xs uppercase tracking-wider">
            {hasLinkedin ? (
              <a
                href={profile.linkedinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[#D7E2EA] hover:opacity-70"
              >
                <span>LinkedIn</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <span className="text-[#D7E2EA]/45">LinkedIn: Pending</span>
            )}

            <span aria-hidden="true" className="text-[#D7E2EA]/25">
              ·
            </span>

            {hasGithub ? (
              <a
                href={profile.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[#D7E2EA] hover:opacity-70"
              >
                <span>GitHub</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <span className="text-[#D7E2EA]/45">GitHub: Pending</span>
            )}

            {extraSocials.map((social, idx) => (
              <React.Fragment key={`${social.label}-${idx}`}>
                <span aria-hidden="true" className="text-[#D7E2EA]/25">
                  ·
                </span>
                <a
                  href={social.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#D7E2EA] hover:opacity-70"
                >
                  <span>{social.label}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </React.Fragment>
            ))}

            <span aria-hidden="true" className="text-[#D7E2EA]/25">
              ·
            </span>

            {hasResume ? (
              <span className="inline-flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onPreviewResume?.(
                      profile.resumeUrl,
                      profile.resumeFileName || 'resume.pdf',
                      profile.resumeSizeBytes ?? null
                    )
                  }
                  className="inline-flex items-center gap-1.5 text-[#D7E2EA] hover:opacity-70 uppercase tracking-wider cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{profile.resumeFileName || 'Preview Resume'}</span>
                </button>
                <button
                  type="button"
                  disabled={downloadingResume}
                  onClick={async () => {
                    setDownloadingResume(true);
                    try {
                      await downloadResumePdf(
                        profile.resumeUrl,
                        profile.resumeFileName || 'resume.pdf'
                      );
                    } catch (err) {
                      setFormNotice(
                        err instanceof Error
                          ? err.message
                          : 'Could not download resume PDF.'
                      );
                    } finally {
                      setDownloadingResume(false);
                    }
                  }}
                  aria-label="Download Resume PDF"
                  title="Download Resume PDF"
                  className="inline-flex items-center gap-1 text-[#BBCCD7] hover:text-white cursor-pointer disabled:opacity-45"
                >
                  {downloadingResume ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                </button>
              </span>
            ) : (
              <span className="text-[#D7E2EA]/45">Resume: Pending</span>
            )}
          </div>
        </div>

        {/* Compose Form (No Backend / Honest Mailto Flow) */}
        <form onSubmit={handleOpenMailApp} className="flex flex-col gap-4">
          <div className="rounded-xl border border-[#D7E2EA]/15 bg-[#141414] px-4 py-3 text-xs text-[#D7E2EA]/75 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-[#BBCCD7] shrink-0 mt-0.5" />
            <span>
              {formNotice ||
                `No automated email service is configured yet. Fill out your message and open your email app to write directly to ${profile.email}.`}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
              <span>Your Name</span>
              <input
                type="text"
                required
                maxLength={120}
                value={senderName}
                onChange={e => setSenderName(e.target.value)}
                placeholder="Alex Mercer"
                className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-4 py-2.5 text-sm text-[#D7E2EA] placeholder:text-[#D7E2EA]/30 focus:outline-none focus:border-[#D7E2EA]"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
              <span>Your Email</span>
              <input
                type="email"
                required
                maxLength={254}
                value={senderEmail}
                onChange={e => setSenderEmail(e.target.value)}
                placeholder="alex@studio.com"
                className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-4 py-2.5 text-sm text-[#D7E2EA] placeholder:text-[#D7E2EA]/30 focus:outline-none focus:border-[#D7E2EA]"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
            <span>Project Brief or Message</span>
            <textarea
              required
              rows={4}
              maxLength={4000}
              value={message}
              onChange={e => setMessage(e.target.value)}
              placeholder="Tell Vinoth about your project, timeline, or collaboration idea..."
              className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-4 py-3 text-sm text-[#D7E2EA] placeholder:text-[#D7E2EA]/30 focus:outline-none focus:border-[#D7E2EA] resize-none"
            />
          </label>

          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 rounded-full border border-[#D7E2EA]/25 text-xs uppercase tracking-widest hover:bg-[#D7E2EA]/10 transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <a
              href={mailtoHref}
              className="inline-flex items-center gap-2 px-7 py-2.5 rounded-full text-xs font-medium uppercase tracking-widest text-white"
              style={{
                background:
                  'linear-gradient(123deg, #18011F 7%, #B600A8 37%, #7621B0 72%, #BE4C00 100%)',
                outline: '1.5px solid white',
                outlineOffset: '-2px',
              }}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Open Mail App</span>
            </a>
          </div>
        </form>
      </div>
    </div>
  );
};
