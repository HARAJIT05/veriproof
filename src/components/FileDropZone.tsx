'use client';

import React, { useRef, useCallback, useState, useEffect, DragEvent, ChangeEvent } from 'react';
import { Upload, X, RefreshCw } from 'lucide-react';

interface FileDropZoneProps {
  onFileSelect: (file: File) => void;
  onRemove?: () => void;
  acceptedTypes?: string[];
  maxSizeMB?: number;
  file?: File | null;
  preview?: string | null;
  isProcessing?: boolean;
  processLabel?: string;
  children?: React.ReactNode;
}

const IMAGE_EXTENSION_RE = /\.(png|jpe?g|webp|gif|bmp|tiff?|avif|heic|heif)$/i;

export function FileDropZone({
  onFileSelect,
  onRemove,
  acceptedTypes = ['image/*'],
  maxSizeMB = 50,
  file,
  preview,
  isProcessing = false,
  children,
}: FileDropZoneProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [dragError, setDragError] = useState<string | null>(null);

  const validateFile = useCallback((selectedFile: File): boolean => {
    const matchesType = acceptedTypes.some((type) => {
      const escaped = type
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*');
      if (selectedFile.type) {
        return new RegExp(`^${escaped}$`, 'i').test(selectedFile.type);
      }
      if (type === 'image/*') {
        return IMAGE_EXTENSION_RE.test(selectedFile.name);
      }
      return false;
    });

    if (!matchesType) {
      setDragError(`Unsupported file type. Accepted: ${acceptedTypes.join(', ')}`);
      return false;
    }
    if (selectedFile.size > maxSizeMB * 1024 * 1024) {
      setDragError(`File too large. Maximum size: ${maxSizeMB}MB`);
      return false;
    }
    setDragError(null);
    return true;
  }, [acceptedTypes, maxSizeMB]);

  const handleFileSelect = useCallback((selectedFile: File) => {
    if (validateFile(selectedFile)) {
      onFileSelect(selectedFile);
    }
  }, [onFileSelect, validateFile]);

  // Global Ctrl+V / Cmd+V paste support without requiring element focus
  useEffect(() => {
    const onWindowPaste = (e: globalThis.ClipboardEvent) => {
      if (isProcessing) return;
      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        (active.tagName === 'TEXTAREA' ||
          active.isContentEditable ||
          (active.tagName === 'INPUT' && (active as HTMLInputElement).type !== 'file'))
      ) {
        return;
      }

      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const pastedFile = item.getAsFile();
          if (pastedFile) {
            e.preventDefault();
            handleFileSelect(pastedFile);
          }
          break;
        }
      }
    };

    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
  }, [handleFileSelect, isProcessing]);

  const handleDrop = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    if (isProcessing) return;
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile) handleFileSelect(droppedFile);
  }, [handleFileSelect, isProcessing]);

  const handleDragOver = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isProcessing) setIsDragOver(true);
  }, [isProcessing]);

  const handleDragLeave = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDragOver(false);
    }
  }, []);

  const triggerFileInput = useCallback(() => {
    if (!isProcessing) {
      fileInputRef.current?.click();
    }
  }, [isProcessing]);

  const handleInputChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) handleFileSelect(selectedFile);
    if (e.target) e.target.value = '';
  }, [handleFileSelect]);

  const handleRemove = useCallback(() => {
    setDragError(null);
    onRemove?.();
  }, [onRemove]);

  if (file && preview) {
    return (
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        className={`apple-card relative overflow-hidden transition-[border-color,background-color] duration-150 ${
          isDragOver ? 'border-[var(--accent)] bg-[var(--fill-2)]' : ''
        }`}
      >
        {/* Header action bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-[var(--separator-subtle)] flex flex-wrap items-center justify-between gap-3 bg-[var(--bg-cell)]">
          <div className="flex items-center gap-2 min-w-0 text-[13px] font-mono text-[var(--label-2)]">
            <span className="truncate max-w-[200px] sm:max-w-xs text-[var(--label)] font-medium">
              {file.name}
            </span>
            <span className="shrink-0 tabular-nums">
              ({(file.size / 1024).toFixed(1)} KB)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={triggerFileInput}
              disabled={isProcessing}
              className="min-h-[44px] sm:min-h-[36px] px-3 bg-[var(--fill-2)] hover:bg-[var(--fill)] text-[var(--label)] font-medium text-[13px] rounded-[10px] transition-colors disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 text-[var(--label-2)] stroke-[1.5]" />
              <span>Replace</span>
            </button>
            <button
              type="button"
              onClick={handleRemove}
              disabled={isProcessing}
              className="min-h-[44px] sm:min-h-[36px] px-3 bg-transparent hover:bg-[var(--fill-2)] text-[var(--label-2)] hover:text-[var(--label)] font-medium text-[13px] rounded-[10px] transition-colors disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-4 h-4 stroke-[1.5]" />
              <span>Remove</span>
            </button>
            {children}
          </div>
        </div>

        {/* Specimen preview */}
        <div className="relative p-4 sm:p-6 flex items-center justify-center bg-[var(--bg-2)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={preview}
            alt="Preview"
            className="max-w-full max-h-[420px] w-auto h-auto rounded-[12px] border border-[var(--separator-subtle)] object-contain bg-[var(--bg-cell)]"
          />

          {isDragOver && (
            <div className="absolute inset-0 bg-[var(--bg-cell)]/80 flex items-center justify-center pointer-events-none">
              <div className="bg-[var(--fill-2)] border-2 border-dashed border-[var(--accent)] rounded-[14px] px-8 py-4 text-center">
                <p className="text-[15px] font-medium text-[var(--accent-text)]">Drop to replace</p>
              </div>
            </div>
          )}
        </div>

        {dragError && (
          <div className="m-4 p-3 bg-[var(--red-tint)] border border-[var(--red)]/30 rounded-[10px] text-[13px] text-[var(--red-text)]">
            {dragError}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept={acceptedTypes.join(',')}
          className="hidden"
          onChange={handleInputChange}
          id="file-drop-input-replace"
          disabled={isProcessing}
        />
      </div>
    );
  }

  const inputId = 'file-drop-input-upload';
  return (
    <div
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      className={`apple-card relative border-dashed p-8 sm:p-12 text-center cursor-pointer transition-[border-color,background-color] duration-150 ${
        isDragOver
          ? 'border-[var(--accent)] bg-[var(--fill-2)]'
          : 'border-[var(--separator)] hover:border-[var(--accent)]'
      }`}
      tabIndex={0}
      role="button"
      aria-label="Drop zone for image upload"
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          triggerFileInput();
        }
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={acceptedTypes.join(',')}
        className="hidden"
        onChange={handleInputChange}
        id={inputId}
        disabled={isProcessing}
      />

      <label htmlFor={inputId} className="cursor-pointer w-full h-full block">
        <div className="max-w-sm mx-auto space-y-3">
          <div
            className={`inline-flex items-center justify-center w-11 h-11 rounded-[12px] transition-colors ${
              isDragOver
                ? 'bg-[var(--accent-fill)] text-white'
                : 'bg-[var(--fill-2)] text-[var(--accent-text)]'
            }`}
          >
            <Upload className="w-5 h-5 stroke-[1.5]" />
          </div>
          <div className="space-y-1">
            <h2 className="text-[17px] font-semibold text-[var(--label)]">
              {isDragOver ? 'Drop image here' : 'Drop an image or click to browse'}
            </h2>
            <p className="text-[13px] text-[var(--label-2)] leading-relaxed">
              Supports {acceptedTypes.map(t => t.replace('/*', '').toUpperCase()).join(', ')}, max {maxSizeMB} MB
              {' '}·{' '}
              <kbd className="px-1.5 py-0.5 bg-[var(--fill-2)] border border-[var(--separator-subtle)] rounded-[6px] text-[11px] font-mono text-[var(--label)]">
                Ctrl+V
              </kbd>{' '}
              to paste
            </p>
          </div>
        </div>
      </label>

      {dragError && (
        <div className="mt-4 p-3 bg-[var(--red-tint)] border border-[var(--red)]/30 rounded-[10px] text-[13px] text-[var(--red-text)]">
          {dragError}
        </div>
      )}
    </div>
  );
}
