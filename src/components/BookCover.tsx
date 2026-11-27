"use client";

import { useState } from "react";
import type { Book } from "@/lib/types";
import { Sparkles } from "lucide-react";

interface BookCoverProps {
  book: Pick<
    Book,
    "title" | "author" | "coverUrl" | "coverGradient" | "isNewRelease" | "publishedYear"
  >;
  size?: "sm" | "md" | "lg";
  showNewBadge?: boolean;
}

export function BookCover({
  book,
  size = "md",
  showNewBadge = true,
}: BookCoverProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const sizeClasses = {
    sm: "w-14 h-20 text-[9px] rounded-md",
    md: "w-24 h-36 text-xs rounded-lg",
    lg: "w-28 h-42 text-sm rounded-xl",
  }[size];

  const isCcBackdrop = Boolean(book.coverUrl?.includes("#cc-backdrop"));
  const cleanUrl = book.coverUrl?.replace("#cc-backdrop", "") ?? null;
  const showImage = Boolean(cleanUrl) && !imgFailed;

  return (
    <div
      className={`relative shrink-0 overflow-hidden shadow-md ring-1 ring-black/10 select-none ${sizeClasses}`}
    >
      {showImage ? (
        <div className="relative w-full h-full">
          <img
            src={cleanUrl!}
            alt={book.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            onLoad={(e) => {
              const img = e.currentTarget;
              if (img.naturalWidth < 25 || img.naturalHeight < 25) {
                setImgFailed(true);
              }
            }}
            className="w-full h-full object-cover bg-stone-200"
          />
          {isCcBackdrop && (
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/35 p-2 flex flex-col justify-between text-white">
              <div className="absolute inset-y-0 right-0 w-1.5 bg-white/15" />
              <div className="pr-1">
                <p className="font-serif font-bold leading-tight line-clamp-3 drop-shadow">
                  {book.title}
                </p>
              </div>
              <p className="pr-1 opacity-90 truncate text-[0.78em] font-medium drop-shadow">
                {book.author}
              </p>
            </div>
          )}
        </div>
      ) : (
        <div
          className={`w-full h-full bg-gradient-to-br ${book.coverGradient} p-2 flex flex-col justify-between text-white relative`}
        >
          {/* Book spine highlight */}
          <div className="absolute inset-y-0 right-0 w-1.5 bg-white/15" />
          <div className="absolute inset-y-0 right-1.5 w-px bg-black/20" />
          <div className="pr-1">
            <p className="font-serif font-bold leading-tight line-clamp-3 drop-shadow-sm">
              {book.title}
            </p>
          </div>
          <p className="pr-1 opacity-80 truncate text-[0.78em] font-light">
            {book.author}
          </p>
        </div>
      )}

      {showNewBadge && book.isNewRelease && size !== "sm" && (
        <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-0.5 rounded-full bg-amber-400/95 px-1.5 py-0.5 text-[10px] font-bold text-stone-950 shadow-sm z-10">
          <Sparkles className="w-2.5 h-2.5" />
          {book.publishedYear}
        </span>
      )}
    </div>
  );
}
