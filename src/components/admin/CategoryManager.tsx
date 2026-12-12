import {
  AlertTriangle,
  Check,
  FolderPlus,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import React, {useCallback, useEffect, useState} from 'react';
import {Button} from '@/src/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/src/components/ui/card';
import {Input} from '@/src/components/ui/input';
import {Label} from '@/src/components/ui/label';
import type {LexiconRepository} from '@/src/lib/lexicon/repository';
import {
  SUGGESTED_THEMES,
  type Category,
  type Language,
} from '@/src/lib/lexicon/types';
import {slugifyCategoryName} from '@/src/lib/lexicon/validation';

interface CategoryManagerProps {
  repo: LexiconRepository;
  language: Language;
  onClose?: () => void;
}

export function CategoryManager({
  repo,
  language,
  onClose,
}: CategoryManagerProps) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Add form
  const [newNameFr, setNewNameFr] = useState('');
  const [newNameEn, setNewNameEn] = useState('');
  const [savingNew, setSavingNew] = useState(false);

  // Inline edit
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNameFr, setEditNameFr] = useState('');
  const [editNameEn, setEditNameEn] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation with usage count
  const [deleteConfirm, setDeleteConfirm] = useState<{
    category: Category;
    entryCount: number;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Suggested themes checklist
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([]);
  const [addingSuggestions, setAddingSuggestions] = useState(false);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await repo.listCategories(language.id);
      setCategories(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les catégories.',
      );
    } finally {
      setLoading(false);
    }
  }, [repo, language.id]);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    const fr = newNameFr.trim();
    if (!fr) {
      setError('Le nom en français est obligatoire.');
      return;
    }

    setSavingNew(true);
    try {
      const created = await repo.createCategory({
        language_id: language.id,
        name_fr: fr,
        name_en: newNameEn.trim() || fr,
      });
      setCategories((prev) =>
        [...prev, created].sort((a, b) => a.name_fr.localeCompare(b.name_fr)),
      );
      setNewNameFr('');
      setNewNameEn('');
      setFeedback(`Catégorie « ${created.name_fr} » ajoutée.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible d’ajouter cette catégorie.',
      );
    } finally {
      setSavingNew(false);
    }
  };

  const startEditing = (cat: Category) => {
    setEditingId(cat.id);
    setEditNameFr(cat.name_fr);
    setEditNameEn(cat.name_en);
    setError(null);
    setFeedback(null);
  };

  const handleSaveEdit = async (cat: Category) => {
    setError(null);
    setFeedback(null);
    const fr = editNameFr.trim();
    if (!fr) {
      setError('Le nom en français est obligatoire.');
      return;
    }
    setSavingEdit(true);
    try {
      const updated = await repo.updateCategory(cat.id, {
        name_fr: fr,
        name_en: editNameEn.trim() || fr,
      });
      setCategories((prev) =>
        prev
          .map((item) => (item.id === cat.id ? updated : item))
          .sort((a, b) => a.name_fr.localeCompare(b.name_fr)),
      );
      setEditingId(null);
      setFeedback(`Catégorie « ${updated.name_fr} » mise à jour.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de renommer cette catégorie.',
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const requestDelete = async (cat: Category) => {
    setError(null);
    setFeedback(null);
    try {
      const entryCount = await repo.countCategoryEntries(cat.id);
      setDeleteConfirm({category: cat, entryCount});
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de vérifier les mots liés à cette catégorie.',
      );
    }
  };

  const confirmDelete = async () => {
    if (!deleteConfirm) return;
    setDeleting(true);
    setError(null);
    try {
      await repo.deleteCategory(deleteConfirm.category.id);
      setCategories((prev) =>
        prev.filter((c) => c.id !== deleteConfirm.category.id),
      );
      setFeedback(`Catégorie « ${deleteConfirm.category.name_fr} » supprimée.`);
      setDeleteConfirm(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de supprimer cette catégorie.',
      );
    } finally {
      setDeleting(false);
    }
  };

  const existingSlugs = new Set(
    categories.map((c) => c.slug || slugifyCategoryName(c.name_fr)),
  );

  const toggleSuggestedSlug = (slug: string) => {
    setSelectedSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug],
    );
  };

  const handleAddSuggestedThemes = async () => {
    if (selectedSlugs.length === 0) return;
    setAddingSuggestions(true);
    setError(null);
    setFeedback(null);

    try {
      const added: Category[] = [];
      for (const theme of SUGGESTED_THEMES) {
        if (!selectedSlugs.includes(theme.slug)) continue;
        if (existingSlugs.has(theme.slug)) continue;
        const created = await repo.createCategory({
          language_id: language.id,
          slug: theme.slug,
          name_fr: theme.name_fr,
          name_en: theme.name_en,
        });
        added.push(created);
      }
      if (added.length > 0) {
        setCategories((prev) =>
          [...prev, ...added].sort((a, b) => a.name_fr.localeCompare(b.name_fr)),
        );
        setFeedback(`${added.length} thème(s) ajouté(s).`);
      }
      setSelectedSlugs([]);
      setShowSuggestions(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible d’ajouter les thèmes sélectionnés.',
      );
    } finally {
      setAddingSuggestions(false);
    }
  };

  return (
    <Card data-testid="category-manager">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FolderPlus className="h-5 w-5 text-primary" aria-hidden="true" />
            <div>
              <CardTitle className="font-display text-xl">
                Catégories de « {language.name} »
              </CardTitle>
              <CardDescription>
                Classez les mots par grands thèmes pour faciliter la découverte dans le dictionnaire.
              </CardDescription>
            </div>
          </div>
          {onClose && (
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              Fermer
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Formulaire d'ajout */}
        <form
          onSubmit={(e) => void handleAddCategory(e)}
          className="grid gap-3 rounded-xl border border-border bg-muted/20 p-4 sm:grid-cols-[1fr_1fr_auto]"
        >
          <div>
            <Label htmlFor="cat-new-fr">Nom en français *</Label>
            <Input
              id="cat-new-fr"
              value={newNameFr}
              onChange={(e) => setNewNameFr(e.target.value)}
              placeholder="Ex. Salutations, Agriculture…"
              className="mt-1.5 min-h-[44px]"
              required
            />
          </div>
          <div>
            <Label htmlFor="cat-new-en">Nom en anglais (facultatif)</Label>
            <Input
              id="cat-new-en"
              value={newNameEn}
              onChange={(e) => setNewNameEn(e.target.value)}
              placeholder="Copié du français si vide"
              className="mt-1.5 min-h-[44px]"
            />
          </div>
          <div className="flex items-end">
            <Button
              type="submit"
              disabled={savingNew}
              className="min-h-[44px] w-full sm:w-auto"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{savingNew ? 'Ajout…' : 'Ajouter'}</span>
            </Button>
          </div>
        </form>

        {/* Thèmes suggérés */}
        <div className="rounded-xl border border-border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-foreground">
                Gagner du temps avec une liste de thèmes courants
              </p>
              <p className="text-xs text-muted-foreground">
                Thèmes généraux en français et en anglais (aucun mot inventé dans la langue).
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-[44px]"
              onClick={() => setShowSuggestions((v) => !v)}
            >
              <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Ajouter des thèmes suggérés</span>
            </Button>
          </div>

          {showSuggestions && (
            <div className="mt-4 space-y-3 border-t border-border pt-4">
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                {SUGGESTED_THEMES.map((theme) => {
                  const alreadyExists = existingSlugs.has(theme.slug);
                  const checked =
                    alreadyExists || selectedSlugs.includes(theme.slug);
                  return (
                    <label
                      key={theme.slug}
                      className={`flex min-h-[44px] items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                        alreadyExists
                          ? 'border-border bg-muted/40 text-muted-foreground'
                          : checked
                            ? 'border-primary bg-primary/10 text-foreground cursor-pointer'
                            : 'border-border bg-background text-foreground hover:bg-muted/40 cursor-pointer'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={alreadyExists}
                        checked={checked}
                        onChange={() => toggleSuggestedSlug(theme.slug)}
                        className="h-4 w-4"
                      />
                      <span className="flex-1 truncate">{theme.name_fr}</span>
                      {alreadyExists && (
                        <Check
                          className="h-3.5 w-3.5 text-primary"
                          aria-hidden="true"
                        />
                      )}
                    </label>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setSelectedSlugs(
                      SUGGESTED_THEMES.filter(
                        (t) => !existingSlugs.has(t.slug),
                      ).map((t) => t.slug),
                    )
                  }
                >
                  Tout cocher
                </Button>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowSuggestions(false)}
                  >
                    Annuler
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={
                      addingSuggestions || selectedSlugs.length === 0
                    }
                    onClick={() => void handleAddSuggestedThemes()}
                  >
                    {addingSuggestions
                      ? 'Ajout…'
                      : `Ajouter (${selectedSlugs.length})`}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>

        {error && (
          <p className="text-sm font-medium text-destructive" role="alert">
            {error}
          </p>
        )}
        {feedback && (
          <p className="text-sm font-medium text-primary" role="status">
            {feedback}
          </p>
        )}

        {deleteConfirm && (
          <div
            role="alertdialog"
            aria-label="Confirmation de suppression"
            className="space-y-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-destructive"
                aria-hidden="true"
              />
              <div>
                <p className="font-medium text-foreground">
                  Supprimer la catégorie « {deleteConfirm.category.name_fr} » ?
                </p>
                <p className="mt-1 text-xs text-foreground">
                  {deleteConfirm.entryCount > 0
                    ? `Attention : ${deleteConfirm.entryCount} mot(s) utilisent actuellement cette catégorie. Ils seront conservés dans le dictionnaire, mais sans catégorie.`
                    : 'Aucun mot n’utilise actuellement cette catégorie.'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={deleting}
                onClick={() => void confirmDelete()}
              >
                {deleting ? 'Suppression…' : 'Confirmer la suppression'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDeleteConfirm(null)}
              >
                Annuler
              </Button>
            </div>
          </div>
        )}

        {/* Liste des catégories */}
        {loading ? (
          <div className="h-20 animate-pulse rounded-lg border border-border bg-muted/30" />
        ) : categories.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucune catégorie définie pour cette langue pour le moment.
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {categories.map((cat) => (
              <li
                key={cat.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3.5"
              >
                {editingId === cat.id ? (
                  <div className="flex w-full flex-wrap items-end gap-2">
                    <div className="min-w-[160px] flex-1">
                      <Label htmlFor={`edit-fr-${cat.id}`}>Français</Label>
                      <Input
                        id={`edit-fr-${cat.id}`}
                        value={editNameFr}
                        onChange={(e) => setEditNameFr(e.target.value)}
                        className="mt-1 min-h-[44px]"
                      />
                    </div>
                    <div className="min-w-[160px] flex-1">
                      <Label htmlFor={`edit-en-${cat.id}`}>Anglais</Label>
                      <Input
                        id={`edit-en-${cat.id}`}
                        value={editNameEn}
                        onChange={(e) => setEditNameEn(e.target.value)}
                        className="mt-1 min-h-[44px]"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={savingEdit}
                        className="min-h-[44px]"
                        onClick={() => void handleSaveEdit(cat)}
                      >
                        Enregistrer
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="min-h-[44px]"
                        onClick={() => setEditingId(null)}
                      >
                        Annuler
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <p className="font-medium text-foreground">
                        {cat.name_fr}
                      </p>
                      {cat.name_en && cat.name_en !== cat.name_fr && (
                        <p className="text-xs text-muted-foreground">
                          EN : {cat.name_en}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={`Renommer ${cat.name_fr}`}
                        onClick={() => startEditing(cat)}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Renommer</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Supprimer ${cat.name_fr}`}
                        onClick={() => void requestDelete(cat)}
                      >
                        <Trash2
                          className="h-3.5 w-3.5 text-destructive"
                          aria-hidden="true"
                        />
                        <span>Supprimer</span>
                      </Button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
