import { useEffect } from "react";

const DEFAULT_TITLE = "janatakanoon.ai — India's Legal Intelligence Grid";

function setMeta(attr: "name" | "property", key: string, value: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = value;
}

/** Page title, description and social tags for public pages (Google runs the app's JavaScript). */
export function useSeo({ title, description, image, jsonLd }: { title?: string; description?: string; image?: string | null; jsonLd?: object | null }) {
  useEffect(() => {
    if (!title) return;
    const prev = document.title;
    document.title = `${title} · janatakanoon.ai`;
    if (description) {
      setMeta("name", "description", description);
      setMeta("property", "og:description", description);
      setMeta("name", "twitter:description", description);
    }
    setMeta("property", "og:title", title);
    setMeta("name", "twitter:title", title);
    setMeta("property", "og:url", location.href);
    if (image) setMeta("property", "og:image", image);
    let ld: HTMLScriptElement | null = null;
    if (jsonLd) {
      ld = document.createElement("script");
      ld.type = "application/ld+json";
      ld.text = JSON.stringify(jsonLd);
      document.head.appendChild(ld);
    }
    return () => {
      document.title = prev || DEFAULT_TITLE;
      ld?.remove();
    };
  }, [title, description, image, jsonLd ? JSON.stringify(jsonLd) : ""]); // eslint-disable-line react-hooks/exhaustive-deps
}
