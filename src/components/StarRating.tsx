"use client";

import { Star } from "lucide-react";

interface StarRatingProps {
  value: number;
  onChange?: (rating: number) => void;
  size?: "sm" | "md" | "lg";
}

export function StarRating({ value, onChange, size = "md" }: StarRatingProps) {
  const iconSize = {
    sm: "w-3.5 h-3.5",
    md: "w-4 h-4",
    lg: "w-6 h-6",
  }[size];

  return (
    <div className="inline-flex items-center gap-0.5" dir="ltr">
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= value;
        if (!onChange) {
          return (
            <Star
              key={star}
              className={`${iconSize} ${
                filled
                  ? "fill-amber-500 text-amber-500"
                  : "fill-stone-200 text-stone-300"
              }`}
            />
          );
        }
        return (
          <button
            key={star}
            type="button"
            onClick={() => onChange(star)}
            className="p-0.5 transition-transform hover:scale-110 focus:outline-none cursor-pointer"
            aria-label={`דירוג ${star} כוכבים`}
          >
            <Star
              className={`${iconSize} ${
                filled
                  ? "fill-amber-500 text-amber-500"
                  : "fill-stone-200 text-stone-300 hover:text-amber-400"
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}
