import {useEffect, useRef, useState, type ChangeEvent} from 'react';
import {Camera, Maximize2, Upload, UserRound, X} from 'lucide-react';
import type {Language} from '../types.ts';

interface AuthorizedPhotoProps {
  src?: string | null;
  token: string;
  alt: string;
  className?: string;
  iconClassName?: string;
  onClick?: () => void;
  title?: string;
}

/**
 * Fetches protected record photographs using the in-memory Bearer token
 * so confidential criminal/officer photos are never publicly exposed.
 */
export function AuthorizedPhoto({
  src,
  token,
  alt,
  className = 'w-11 h-11 rounded-lg object-cover border border-slate-200 bg-slate-100',
  iconClassName = 'w-5 h-5 text-slate-400',
  onClick,
  title,
}: AuthorizedPhotoProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!src) {
      setObjectUrl(null);
      return;
    }

    if (src.startsWith('blob:') || src.startsWith('data:') || src.startsWith('/uploads/')) {
      setObjectUrl(src);
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;

    fetch(src, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
      .then((res) => {
        if (!res.ok) throw new Error('Photo fetch failed');
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [src, token]);

  if (!src || failed || !objectUrl) {
    return (
      <div
        className={`${className} flex items-center justify-center bg-slate-100 text-slate-400 shrink-0`}
        title={title || alt}
      >
        <UserRound className={iconClassName} />
      </div>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title || alt}
        className="group relative inline-block shrink-0 cursor-pointer focus:outline-none focus:ring-2 focus:ring-gold-500 rounded-lg"
      >
        <img src={objectUrl} alt={alt} className={className} />
        <span className="absolute inset-0 rounded-lg bg-navy-950/0 group-hover:bg-navy-950/35 transition-colors flex items-center justify-center">
          <Maximize2 className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
        </span>
      </button>
    );
  }

  return <img src={objectUrl} alt={alt} title={title || alt} className={className} />;
}

interface PhotoLightboxModalProps {
  src: string;
  token: string;
  title: string;
  subtitle?: string;
  onClose: () => void;
}

export function PhotoLightboxModal({
  src,
  token,
  title,
  subtitle,
  onClose,
}: PhotoLightboxModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[70] bg-navy-950/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-navy-900 px-5 py-3.5 text-white flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="font-display font-bold text-sm sm:text-base truncate">{title}</h3>
            {subtitle && <p className="text-xs text-gold-400 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="bg-slate-950 p-4 flex items-center justify-center max-h-[75vh]">
          <AuthorizedPhoto
            src={src}
            token={token}
            alt={title}
            className="max-h-[68vh] w-auto max-w-full object-contain rounded-lg"
            iconClassName="w-16 h-16 text-slate-500"
          />
        </div>
      </div>
    </div>
  );
}

interface PhotoUploadFieldProps {
  lang: Language;
  token: string;
  existingPhotoPath?: string;
  selectedFile: File | null;
  onFileSelected: (file: File | null) => void;
  label?: string;
}

export function PhotoUploadField({
  lang,
  token,
  existingPhotoPath,
  selectedFile,
  onFileSelected,
  label,
}: PhotoUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileError, setFileError] = useState('');

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [selectedFile]);

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    setFileError('');
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!validTypes.includes(file.type) && !['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
      setFileError(
        lang === 'so'
          ? 'Fadlan dooro sawir ah JPG, JPEG, PNG, ama WEBP.'
          : 'Please choose a JPG, JPEG, PNG, or WEBP image.'
      );
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFileError(
        lang === 'so'
          ? 'Cabbirka sawirku waa inuusan ka badnaan 5MB.'
          : 'Image size must not exceed 5MB.'
      );
      return;
    }
    onFileSelected(file);
  }

  return (
    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="shrink-0">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Preview"
              className="w-24 h-24 rounded-xl object-cover border-2 border-navy-700 bg-white shadow-sm"
            />
          ) : existingPhotoPath ? (
            <AuthorizedPhoto
              src={existingPhotoPath}
              token={token}
              alt="Current photograph"
              className="w-24 h-24 rounded-xl object-cover border border-slate-300 bg-white shadow-sm"
              iconClassName="w-9 h-9 text-slate-400"
            />
          ) : (
            <div className="w-24 h-24 rounded-xl border-2 border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-slate-400 gap-1">
              <Camera className="w-6 h-6" />
              <span className="text-[10px] font-medium">
                {lang === 'so' ? 'Sawir' : 'Photo'}
              </span>
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <div>
            <p className="text-xs font-semibold text-navy-900">
              {label || (lang === 'so' ? 'Sawirka Rasmiga ah (Profile Photo)' : 'Official Photograph')}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {lang === 'so'
                ? 'Ka soo geli kombiyuutar ama taleefanka gacanta (JPG, JPEG, PNG, WEBP · ugu badnaan 5MB).'
                : 'Upload from computer or mobile phone (JPG, JPEG, PNG, WEBP · max 5MB).'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              onChange={handleChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-gold-400" />
              <span>
                {previewUrl || existingPhotoPath
                  ? lang === 'so'
                    ? 'Beddel Sawirka'
                    : 'Replace Photo'
                  : lang === 'so'
                    ? 'Dooro Sawir'
                    : 'Select Photo'}
              </span>
            </button>

            {selectedFile && (
              <button
                type="button"
                onClick={() => {
                  onFileSelected(null);
                  if (inputRef.current) inputRef.current.value = '';
                }}
                className="px-2.5 py-2 border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium rounded-lg cursor-pointer"
              >
                {lang === 'so' ? 'Ka Saar' : 'Clear'}
              </button>
            )}
          </div>

          {selectedFile && (
            <p className="text-[11px] text-emerald-700 font-medium truncate">
              {lang === 'so' ? 'Sawirka la doortay:' : 'Selected:'} {selectedFile.name}
            </p>
          )}
          {fileError && <p className="text-xs text-red-700 font-medium">{fileError}</p>}
        </div>
      </div>
    </div>
  );
}
