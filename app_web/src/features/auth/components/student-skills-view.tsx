"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";

import { InstitutionalFooter } from "@/components/layout/institutional-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  markStudentCompletionAnimationShown,
  updateStudentOnboardingProfile,
} from "@/features/auth/api/registration-api";
import {
  STUDENT_MODALITY_OPTIONS,
  STUDENT_SKILL_CATALOG,
  STUDENT_TRACK_OPTIONS,
  mapRegistrationApiErrorMessage,
} from "@/features/auth/utils/validation";
import { cn } from "@/lib/utils";

const MIN_REQUIRED_SKILLS = 3;

export function StudentSkillsView() {
  const router = useRouter();
  const [activeCategory, setActiveCategory] = useState<string>("Todas");
  const [searchQuery, setSearchQuery] = useState("");
  const [customSkillInput, setCustomSkillInput] = useState("");
  const [customSkills, setCustomSkills] = useState<string[]>([]);

  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [selectedTracks, setSelectedTracks] = useState<string[]>([]);
  const [selectedModalities, setSelectedModalities] = useState<string[]>([]);

  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const toggleItem = (list: string[], item: string, setter: (v: string[]) => void) => {
    setErrorMessage(null);
    setSavedMessage(null);
    if (list.includes(item)) {
      setter(list.filter((existing) => existing !== item));
    } else {
      setter([...list, item]);
    }
  };

  const handleAddCustomSkill = () => {
    const cleaned = customSkillInput.trim();
    if (!cleaned) return;
    const existsInCatalog = STUDENT_SKILL_CATALOG.some((cat) =>
      cat.skills.some((s) => s.toLowerCase() === cleaned.toLowerCase()),
    );
    const existsInCustom = customSkills.some(
      (s) => s.toLowerCase() === cleaned.toLowerCase(),
    );

    if (!existsInCatalog && !existsInCustom) {
      setCustomSkills((prev) => [...prev, cleaned]);
    }

    if (
      !selectedSkills.some((s) => s.toLowerCase() === cleaned.toLowerCase())
    ) {
      setSelectedSkills((prev) => [...prev, cleaned]);
    }
    setCustomSkillInput("");
    setErrorMessage(null);
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleCategories = STUDENT_SKILL_CATALOG.filter(
    (group) => activeCategory === "Todas" || group.category === activeCategory,
  )
    .map((group) => ({
      category: group.category,
      skills: group.skills.filter((skill) =>
        normalizedQuery ? skill.toLowerCase().includes(normalizedQuery) : true,
      ),
    }))
    .filter((group) => group.skills.length > 0);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSavedMessage(null);

    if (selectedSkills.length < MIN_REQUIRED_SKILLS) {
      setErrorMessage(
        `Selecciona al menos ${MIN_REQUIRED_SKILLS} competencias para continuar (${selectedSkills.length}/${MIN_REQUIRED_SKILLS}).`,
      );
      return;
    }

    setSaving(true);
    try {
      await updateStudentOnboardingProfile({
        skills: selectedSkills,
        preferredTracks: selectedTracks,
        preferredModalities: selectedModalities,
      });
      await markStudentCompletionAnimationShown().catch(() => undefined);
      setSavedMessage(
        "Preferencias y competencias guardadas en tu perfil UAM Connect.",
      );
      router.push("/student-dashboard");
    } catch (error) {
      setErrorMessage(
        mapRegistrationApiErrorMessage(
          error,
          "No fue posible guardar tus competencias. Intenta nuevamente.",
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#F4F7F8] text-[#142E38]">
      <PublicHeader
        activeTrack="participant"
        backHref="/student-welcome"
        backLabel="Volver a bienvenida"
        showTrackLinks={false}
        showLoginButton={false}
      />

      <main
        id="main-content"
        className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 lg:px-8"
      >
        <form
          onSubmit={handleSubmit}
          noValidate
          className="min-w-0 space-y-6 rounded-3xl border border-[#D8E3E6] bg-white p-4 shadow-sm sm:p-8"
        >
          <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[#D8E3E6] pb-5">
            <div className="min-w-0 max-w-full flex-1 basis-full space-y-1.5 sm:basis-auto">
              <span className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-full bg-[#E7F6F6] px-3 py-1 text-xs font-semibold text-[#007A87] wrap-break-word">
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Onboarding de competencias (AUTH-07)</span>
              </span>
              <h1 className="text-xl font-bold tracking-tight text-[#073F4B] wrap-break-word sm:text-3xl">
                Personaliza tus competencias e intereses
              </h1>
              <p className="text-sm text-[#566D77]">
                Elige al menos 3 competencias para destacar tu perfil frente a
                empresas aliadas UAM.
              </p>
            </div>

            <div
              aria-live="polite"
              className={cn(
                "max-w-full rounded-2xl border px-4 py-2 text-xs font-bold wrap-break-word",
                selectedSkills.length >= MIN_REQUIRED_SKILLS
                  ? "border-[#17694A]/25 bg-[#E9F5EE] text-[#17694A]"
                  : "border-[#D8E3E6] bg-[#FBFDFD] text-[#073F4B]",
              )}
            >
              {selectedSkills.length} de {MIN_REQUIRED_SKILLS} mínimas seleccionadas
            </div>
          </header>

          {savedMessage ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-2xl border border-[#17694A]/25 bg-[#E9F5EE] p-3.5 text-sm text-[#17694A]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 wrap-break-word">{savedMessage}</span>
            </div>
          ) : null}

          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-[#B33232]/25 bg-[#FDEEEE] p-3.5 text-sm text-[#B33232]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 wrap-break-word">{errorMessage}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="relative">
              <label htmlFor="skills-search-input" className="sr-only">
                Buscar competencia
              </label>
              <Search
                className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[#566D77]"
                aria-hidden="true"
              />
              <Input
                id="skills-search-input"
                placeholder="Buscar competencia (ej. Python, Power BI, Liderazgo)"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                className="pl-10"
              />
            </div>

            <div className="flex gap-2">
              <Input
                aria-label="Agregar competencia personalizada"
                placeholder="Otra competencia personalizada..."
                value={customSkillInput}
                onChange={(event) => setCustomSkillInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    handleAddCustomSkill();
                  }
                }}
              />
              <Button
                type="button"
                variant="outline"
                onClick={handleAddCustomSkill}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Agregar
              </Button>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Categorías de competencias"
            className="flex flex-wrap gap-2"
          >
            {["Todas", ...STUDENT_SKILL_CATALOG.map((g) => g.category)].map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={activeCategory === cat}
                  onClick={() => setActiveCategory(cat)}
                  className={cn(
                    "min-h-9 rounded-full border px-4 text-xs font-semibold transition-colors",
                    activeCategory === cat
                      ? "border-[#007985] bg-[#007985] text-white"
                      : "border-[#D8E3E6] bg-white text-[#566D77] hover:bg-[#F4F7F8]",
                  )}
                >
                  {cat}
                </button>
              ),
            )}
          </div>

          <div className="space-y-5">
            {visibleCategories.map((group) => (
              <div key={group.category} className="space-y-2.5">
                <h2 className="text-sm font-bold text-[#073F4B]">
                  {group.category}
                </h2>
                <div className="flex flex-wrap gap-2">
                  {group.skills.map((skill) => {
                    const selected = selectedSkills.includes(skill);
                    return (
                      <button
                        key={skill}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          toggleItem(selectedSkills, skill, setSelectedSkills)
                        }
                        className={cn(
                          "inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors",
                          selected
                            ? "border-[#007985] bg-[#E7F6F6] text-[#073F4B]"
                            : "border-[#D8E3E6] bg-white text-[#566D77] hover:border-[#0099A8]",
                        )}
                      >
                        {selected ? (
                          <Check className="h-3.5 w-3.5 text-[#007A87]" aria-hidden="true" />
                        ) : null}
                        {skill}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {customSkills.length > 0 ? (
              <div className="space-y-2.5">
                <h2 className="text-sm font-bold text-[#073F4B]">
                  Agregadas por ti
                </h2>
                <div className="flex flex-wrap gap-2">
                  {customSkills.map((skill) => {
                    const selected = selectedSkills.includes(skill);
                    return (
                      <button
                        key={skill}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          toggleItem(selectedSkills, skill, setSelectedSkills)
                        }
                        className={cn(
                          "inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold",
                          selected
                            ? "border-[#007985] bg-[#E7F6F6] text-[#073F4B]"
                            : "border-[#D8E3E6] bg-white text-[#566D77]",
                        )}
                      >
                        {selected ? (
                          <Check className="h-3.5 w-3.5 text-[#007A87]" aria-hidden="true" />
                        ) : null}
                        {skill}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-6 border-t border-[#D8E3E6] pt-6 md:grid-cols-2">
            <div className="space-y-2.5">
              <h2 className="text-sm font-bold text-[#073F4B]">
                Áreas profesionales de interés
              </h2>
              <div className="flex flex-wrap gap-2">
                {STUDENT_TRACK_OPTIONS.map((track) => {
                  const selected = selectedTracks.includes(track);
                  return (
                    <button
                      key={track}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        toggleItem(selectedTracks, track, setSelectedTracks)
                      }
                      className={cn(
                        "inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium",
                        selected
                          ? "border-[#007985] bg-[#E7F6F6] font-semibold text-[#073F4B]"
                          : "border-[#D8E3E6] bg-[#FBFDFD] text-[#566D77]",
                      )}
                    >
                      {track}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <h2 className="text-sm font-bold text-[#073F4B]">
                Modalidades preferidas
              </h2>
              <div className="flex flex-wrap gap-2">
                {STUDENT_MODALITY_OPTIONS.map((modality) => {
                  const selected = selectedModalities.includes(modality);
                  return (
                    <button
                      key={modality}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        toggleItem(
                          selectedModalities,
                          modality,
                          setSelectedModalities,
                        )
                      }
                      className={cn(
                        "inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-4 text-xs font-semibold",
                        selected
                          ? "border-[#007985] bg-[#E7F6F6] text-[#073F4B]"
                          : "border-[#D8E3E6] bg-[#FBFDFD] text-[#566D77]",
                      )}
                    >
                      {modality}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#D8E3E6] pt-6">
            <Link
              href="/student-dashboard"
              className="text-xs font-semibold text-[#566D77] underline underline-offset-4 hover:text-[#073F4B]"
            >
              Omitir por ahora e ir a mi espacio
            </Link>
            <Button type="submit" size="lg" loading={saving}>
              Guardar competencias y continuar
            </Button>
          </div>
        </form>
      </main>

      <InstitutionalFooter />
    </div>
  );
}
