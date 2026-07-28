"use client";

import { type RefObject, useLayoutEffect } from "react";
import { type Locale, translateUiText } from "./i18n";

const TRANSLATED_ATTRIBUTES = ["aria-label", "placeholder", "title"] as const;

function translateTextNode(node: Text, locale: Locale) {
  const raw = node.nodeValue ?? "";
  const match = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!match || !match[2]) return;
  const translated = translateUiText(locale, match[2]);
  if (translated !== match[2]) {
    node.nodeValue = `${match[1]}${translated}${match[3]}`;
  }
}

function translateElement(element: Element, locale: Locale) {
  for (const attribute of TRANSLATED_ATTRIBUTES) {
    const value = element.getAttribute(attribute);
    if (!value) continue;
    const translated = translateUiText(locale, value);
    if (translated !== value) element.setAttribute(attribute, translated);
  }
}

function translateTree(node: Node, locale: Locale) {
  if (node.nodeType === Node.TEXT_NODE) {
    translateTextNode(node as Text, locale);
    return;
  }
  if (!(node instanceof Element)) return;
  if (node.matches("script, style")) return;
  translateElement(node, locale);
  for (const child of node.childNodes) translateTree(child, locale);
}

export function useDomLocalization(
  rootRef: RefObject<HTMLElement | null>,
  locale: Locale,
) {
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    const root = rootRef.current;
    if (!root || locale === "en") return;

    translateTree(root, locale);
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "characterData") {
          translateTextNode(record.target as Text, locale);
        } else if (record.type === "attributes") {
          translateElement(record.target as Element, locale);
        } else {
          for (const node of record.addedNodes) translateTree(node, locale);
        }
      }
    });
    observer.observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...TRANSLATED_ATTRIBUTES],
    });
    return () => observer.disconnect();
  }, [locale, rootRef]);
}
