"use client";

import { useEffect, useState } from "react";
import { CategoryManager } from "@/components/CategoryManager";
import { api } from "@/lib/api";
import type { Category } from "@/lib/store/types";

export function CategoriesView() {
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.categories().then(setCategories, (e: Error) => setError(e.message));
  }, []);
  if (error) return <p role="alert" className="error">{error}</p>;
  if (!categories) return <p role="status">Loading your categories…</p>;
  return <CategoryManager initial={categories} />;
}
