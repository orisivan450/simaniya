import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "סימנייה — רשת חברתית לקריאת ספרים",
    short_name: "סימנייה",
    description:
      "גלה ספרים חדשים ומומלצים לפי הטעם שלך, התחבר לקוראים עם טעם דומה ושתף ספרים שסיימת לקרוא.",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF8F5",
    theme_color: "#B45309",
    lang: "he",
    dir: "rtl",
    icons: [
      {
        src: "/simaniya-logo.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/apple-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}
