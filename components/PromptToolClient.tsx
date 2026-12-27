"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  buildFreeWritingPrompt,
  buildHistoryPrompt,
  buildTranslationPrompt,
  countEnglishWords,
  countJapaneseChars,
  evaluateCharCount,
  evaluateWordCount,
} from "@/lib/prompts";
import type {
  FreeWritingLevel,
  FreeWritingProblem,
  HistoryProblem,
  SubjectTab,
  WritingDifficulty,
  WritingQuestion,
} from "@/lib/types";

const TABS: { id: SubjectTab; label: string }[] = [
  { id: "writing", label: "和文英訳" },
  { id: "free", label: "自由英作文" },
  { id: "history", label: "世界史・日本史" },
];

const VALID_TABS = new Set<string>(TABS.map((t) => t.id));

const AI_LAUNCHERS = [
  { name: "ChatGPT", url: "https://chatgpt.com/" },
  { name: "Claude", url: "https://claude.ai/" },
  { name: "Gemini", url: "https://gemini.google.com/" },
];

export default function PromptToolClient() {
  const searchParams = useSearchParams();
  const initialTab = (() => {
    const t = searchParams.get("tab") ?? "";
    return (VALID_TABS.has(t) ? t : "writing") as SubjectTab;
  })();

  const [tab, setTab] = useState<SubjectTab>(initialTab);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");

  // Loaded datasets (fetched lazily on client so initial JS stays tiny)
  const [easyQs, setEasyQs] = useState<WritingQuestion[] | null>(null);
  const [mediumQs, setMediumQs] = useState<WritingQuestion[] | null>(null);
  const [hardQs, setHardQs] = useState<WritingQuestion[] | null>(null);
  const [freeProblems, setFreeProblems] = useState<FreeWritingProblem[] | null>(
    null
  );
  const [worldHist, setWorldHist] = useState<HistoryProblem[] | null>(null);
  const [japanHist, setJapanHist] = useState<HistoryProblem[] | null>(null);
  const [loadError, setLoadError] = useState("");

  // Writing (和文英訳) state
  const [wMode, setWMode] = useState<"stock" | "custom">("stock");
  const [wDiff, setWDiff] = useState<WritingDifficulty>("medium");
  const [wTag, setWTag] = useState<string>("すべて");
  const [wSelectedId, setWSelectedId] = useState<string>("");
  const [wCustomType, setWCustomType] = useState<"full" | "underline">("full");
  const [wCustomContext, setWCustomContext] = useState("");
  const [wCustomPrompt, setWCustomPrompt] = useState("");
  const [wCustomModel, setWCustomModel] = useState("");
  const [wMaxScore, setWMaxScore] = useState(100);
  const [wAnswer, setWAnswer] = useState("");

  // Free writing (自由英作文) state
  const [fMode, setFMode] = useState<"stock" | "custom">("stock");
  const [fLevel, setFLevel] = useState<"all" | FreeWritingLevel>("all");
  const [fCategory, setFCategory] = useState<string>("すべて");
  const [fSelectedId, setFSelectedId] = useState<string>("");
  const [fTopic, setFTopic] = useState("");
  const [fTargetWords, setFTargetWords] = useState(100);
  const [fAnswer, setFAnswer] = useState("");

  // History state
  const [hMode, setHMode] = useState<"stock" | "custom">("stock");
  const [hSubj, setHSubj] = useState<"world" | "japan">("world");
  const [hChapter, setHChapter] = useState<string>("すべて");
  const [hSelectedId, setHSelectedId] = useState<string>("");
  const [hCustomQ, setHCustomQ] = useState("");
  const [hCustomSource, setHCustomSource] = useState("");
  const [hCustomChars, setHCustomChars] = useState(200);
  const [hCustomMaxScore, setHCustomMaxScore] = useState(20);
  const [hCustomKeywords, setHCustomKeywords] = useState("");
  const [hAnswer, setHAnswer] = useState("");

  // Sync URL query on tab switch
  const switchTab = (next: SubjectTab) => {
    setTab(next);
    setCopied(false);
    setCopyError("");
    const url = new URL(window.location.href);
    if (next === "writing") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  };

  // Fetch Writing JSON when needed
  useEffect(() => {
    if (tab !== "writing" || wMode !== "stock") return;
    const needed =
      (wDiff === "easy" && !easyQs) ||
      (wDiff === "medium" && !mediumQs) ||
      (wDiff === "hard" && !hardQs);
    if (!needed) return;

    let cancelled = false;
    setLoadError("");
    fetch(`/data/writing_${wDiff}.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        const arr: WritingQuestion[] = Array.isArray(data)
          ? data
          : data.questions ?? [];
        if (wDiff === "easy") setEasyQs(arr);
        else if (wDiff === "medium") setMediumQs(arr);
        else setHardQs(arr);
      })
      .catch(() => {
        if (!cancelled) setLoadError("問題データの読み込みに失敗しました。");
      });
    return () => {
      cancelled = true;
    };
  }, [tab, wMode, wDiff, easyQs, mediumQs, hardQs]);

  // Fetch History JSON when needed
  useEffect(() => {
    if (tab !== "history" || hMode !== "stock") return;
    const needed =
      (hSubj === "world" && !worldHist) || (hSubj === "japan" && !japanHist);
    if (!needed) return;

    let cancelled = false;
    setLoadError("");
    const file =
      hSubj === "world" ? "world_history.json" : "japanese_history.json";
    fetch(`/data/${file}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        const arr: HistoryProblem[] = Array.isArray(data)
          ? data
          : data.problems ?? Object.values(data).find(Array.isArray) ?? [];
        if (hSubj === "world") setWorldHist(arr);
        else setJapanHist(arr);
      })
      .catch(() => {
        if (!cancelled) setLoadError("問題データの読み込みに失敗しました。");
      });
    return () => {
      cancelled = true;
    };
  }, [tab, hMode, hSubj, worldHist, japanHist]);

  // Fetch Free Writing JSON when needed
  useEffect(() => {
    if (tab !== "free" || fMode !== "stock" || freeProblems) return;

    let cancelled = false;
    setLoadError("");
    fetch("/data/free_writing.json")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        const arr: FreeWritingProblem[] = Array.isArray(data) ? data : [];
        setFreeProblems(arr);
      })
      .catch(() => {
        if (!cancelled) setLoadError("問題データの読み込みに失敗しました。");
      });
    return () => {
      cancelled = true;
    };
  }, [tab, fMode, freeProblems]);

  // Derived Writing list
  const wList = useMemo(() => {
    if (wDiff === "easy") return easyQs ?? [];
    if (wDiff === "medium") return mediumQs ?? [];
    return hardQs ?? [];
  }, [wDiff, easyQs, mediumQs, hardQs]);

  const wTags = useMemo(() => {
    const s = new Set<string>();
    for (const q of wList) {
      if (q.tags && q.tags[0]) s.add(q.tags[0]);
    }
    return ["すべて", ...Array.from(s)];
  }, [wList]);

  const wFiltered = useMemo(() => {
    if (wTag === "すべて") return wList;
    return wList.filter((q) => q.tags?.[0] === wTag);
  }, [wList, wTag]);

  const wCurrent = useMemo(() => {
    if (!wFiltered.length) return null;
    return wFiltered.find((q) => q.id === wSelectedId) ?? wFiltered[0];
  }, [wFiltered, wSelectedId]);

  useEffect(() => {
    setWTag("すべて");
    setWSelectedId("");
  }, [wDiff]);

  // Derived History list
  const hList = useMemo(
    () => (hSubj === "world" ? worldHist ?? [] : japanHist ?? []),
    [hSubj, worldHist, japanHist]
  );

  const hChapters = useMemo(() => {
    const map = new Map<number, string>();
    for (const p of hList) {
      if (p.chapter) map.set(p.chapter.number, p.chapter.title);
    }
    return [
      "すべて",
      ...Array.from(map.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([n, t]) => `${n}. ${t}`),
    ];
  }, [hList]);

  const hFiltered = useMemo(() => {
    if (hChapter === "すべて") return hList;
    return hList.filter((p) => `${p.chapter.number}. ${p.chapter.title}` === hChapter);
  }, [hList, hChapter]);

  const hCurrent = useMemo(() => {
    if (!hFiltered.length) return null;
    return hFiltered.find((p) => p.id === hSelectedId) ?? hFiltered[0];
  }, [hFiltered, hSelectedId]);

  useEffect(() => {
    setHChapter("すべて");
    setHSelectedId("");
  }, [hSubj]);

  // Derived Free Writing list
  const fCategories = useMemo(() => {
    const s = new Set<string>();
    for (const p of freeProblems ?? []) {
      if (p.category) s.add(p.category);
    }
    return ["すべて", ...Array.from(s)];
  }, [freeProblems]);

  const fFiltered = useMemo(() => {
    const list = freeProblems ?? [];
    return list.filter((p) => {
      const okLevel = fLevel === "all" || p.level === fLevel;
      const okCat = fCategory === "すべて" || p.category === fCategory;
      return okLevel && okCat;
    });
  }, [freeProblems, fLevel, fCategory]);

  const fCurrent = useMemo(() => {
    if (!fFiltered.length) return null;
    return fFiltered.find((p) => p.id === fSelectedId) ?? fFiltered[0];
  }, [fFiltered, fSelectedId]);

  // Live metrics
  const freeTargetWords =
    fMode === "stock" ? fCurrent?.target_words ?? 0 : fTargetWords;
  const freeActualWords = useMemo(() => countEnglishWords(fAnswer), [fAnswer]);
  const freeEval = useMemo(
    () => evaluateWordCount(freeTargetWords, freeActualWords),
    [freeTargetWords, freeActualWords]
  );

  const histTargetChars =
    hMode === "stock" ? hCurrent?.char_limit ?? 0 : hCustomChars;
  const histActualChars = useMemo(() => countJapaneseChars(hAnswer), [hAnswer]);
  const histEval = useMemo(
    () => evaluateCharCount(histTargetChars, histActualChars),
    [histTargetChars, histActualChars]
  );

  // Build final prompt + readiness check
  const { promptText, missingReason } = useMemo(() => {
    if (tab === "writing") {
      if (!wAnswer.trim()) {
        return { promptText: "", missingReason: "あなたの英訳を入力してください。" };
      }
      if (wMode === "stock") {
        if (!wCurrent) {
          return { promptText: "", missingReason: "問題を選択してください。" };
        }
        const isUnderline = wCurrent.type === "underline" && Boolean(wCurrent.underline);
        return {
          promptText: buildTranslationPrompt({
            questionType: isUnderline ? "underline" : "full",
            context: wCurrent.context ?? undefined,
            promptText: (isUnderline ? wCurrent.underline : wCurrent.japanese) ?? "",
            modelAnswers: wCurrent.model_answers,
            referenceAnswers: wCurrent.reference_answers,
            maxScore: wMaxScore,
            studentAnswer: wAnswer,
          }),
          missingReason: "",
        };
      } else {
        if (!wCustomPrompt.trim()) {
          return { promptText: "", missingReason: "英訳対象の日本語を入力してください。" };
        }
        return {
          promptText: buildTranslationPrompt({
            questionType: wCustomType,
            context: wCustomContext,
            promptText: wCustomPrompt,
            modelAnswers: wCustomModel.trim() ? [wCustomModel.trim()] : [],
            maxScore: wMaxScore,
            studentAnswer: wAnswer,
          }),
          missingReason: "",
        };
      }
    }

    if (tab === "free") {
      if (!fAnswer.trim()) {
        return { promptText: "", missingReason: "あなたの英文を入力してください。" };
      }
      if (fMode === "stock") {
        if (!fCurrent) {
          return { promptText: "", missingReason: "問題を選択してください。" };
        }
        return {
          promptText: buildFreeWritingPrompt({
            topic: `${fCurrent.topic_en}\n（日本語訳：${fCurrent.topic_ja}）`,
            targetWords: fCurrent.target_words,
            studentAnswer: fAnswer,
          }),
          missingReason: "",
        };
      }
      if (!fTopic.trim()) {
        return { promptText: "", missingReason: "お題を入力してください。" };
      }
      return {
        promptText: buildFreeWritingPrompt({
          topic: fTopic,
          targetWords: fTargetWords,
          studentAnswer: fAnswer,
        }),
        missingReason: "",
      };
    }

    if (tab === "history") {
      if (!hAnswer.trim()) {
        return { promptText: "", missingReason: "あなたの答案を入力してください。" };
      }
      if (hMode === "stock") {
        if (!hCurrent) {
          return { promptText: "", missingReason: "問題を選択してください。" };
        }
        return {
          promptText: buildHistoryPrompt({
            subjectLabel: hCurrent.subject === "world_history" ? "世界史" : "日本史",
            question: hCurrent.question,
            sourceText: hCurrent.source_text,
            targetChars: hCurrent.char_limit,
            requiredKeywords: hCurrent.required_keywords ?? [],
            rubricItems: hCurrent.rubric ?? [],
            modelAnswer: hCurrent.model_answer,
            maxScore: hCurrent.max_score || 20,
            studentAnswer: hAnswer,
          }),
          missingReason: "",
        };
      } else {
        if (!hCustomQ.trim()) {
          return { promptText: "", missingReason: "問題文を入力してください。" };
        }
        const kws = hCustomKeywords
          .split(/[、,，\s]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        return {
          promptText: buildHistoryPrompt({
            subjectLabel: hSubj === "world" ? "世界史" : "日本史",
            question: hCustomQ,
            sourceText: hCustomSource || null,
            targetChars: hCustomChars,
            requiredKeywords: kws,
            rubricItems: [],
            maxScore: hCustomMaxScore,
            studentAnswer: hAnswer,
          }),
          missingReason: "",
        };
      }
    }

    return { promptText: "", missingReason: "" };
  }, [
    tab,
    wMode,
    wCurrent,
    wCustomType,
    wCustomContext,
    wCustomPrompt,
    wCustomModel,
    wMaxScore,
    wAnswer,
    fMode,
    fCurrent,
    fTopic,
    fTargetWords,
    fAnswer,
    hMode,
    hCurrent,
    hSubj,
    hCustomQ,
    hCustomSource,
    hCustomChars,
    hCustomMaxScore,
    hCustomKeywords,
    hAnswer,
  ]);

  const handleCopy = async () => {
    if (!promptText) return;
    setCopyError("");
    try {
      await navigator.clipboard.writeText(promptText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      // Fallback for older browsers / restricted clipboard
      try {
        const ta = document.createElement("textarea");
        ta.value = promptText;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2600);
      } catch {
        setCopyError("コピーに失敗しました。下の折りたたみを開いて手動でコピーしてください。");
      }
    }
  };

  const pickRandomWriting = () => {
    if (!wFiltered.length) return;
    const pool =
      wFiltered.length > 1
        ? wFiltered.filter((q) => q.id !== wCurrent?.id)
        : wFiltered;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    setWSelectedId(chosen.id);
    setWAnswer("");
    setCopied(false);
  };

  const pickRandomFree = () => {
    if (!fFiltered.length) return;
    const pool =
      fFiltered.length > 1
        ? fFiltered.filter((p) => p.id !== fCurrent?.id)
        : fFiltered;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    setFSelectedId(chosen.id);
    setFAnswer("");
    setCopied(false);
  };

  const pickRandomHistory = () => {
    if (!hFiltered.length) return;
    const pool =
      hFiltered.length > 1
        ? hFiltered.filter((p) => p.id !== hCurrent?.id)
        : hFiltered;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    setHSelectedId(chosen.id);
    setHAnswer("");
    setCopied(false);
  };

  return (
    <>
      <header className="border-b-[3px] border-double border-rule bg-white">
        <div className="max-w-[920px] mx-auto px-4 min-h-[52px] flex items-center justify-between gap-3">
          <a
            href="#top"
            className="font-serif text-base font-bold tracking-wide whitespace-nowrap min-h-[44px] inline-flex items-center"
          >
            上松ゆっくり塾｜添削指示文
          </a>
          <a
            href="https://yukkuri-portal.vercel.app/"
            className="text-[13.5px] text-ink-sub whitespace-nowrap min-h-[44px] px-1 inline-flex items-center hover:text-ink hover:underline underline-offset-4"
          >
            道具箱へ戻る
          </a>
        </div>
      </header>

      <main id="top" className="max-w-[920px] mx-auto px-4 pt-6 pb-16">
        <section className="pb-4">
          <h1 className="font-serif text-2xl sm:text-[30px] font-bold leading-snug mb-2">
            自分のAIを、
            <br className="sm:hidden" />
            頼れる添削の先生に。
          </h1>
          <p className="text-sm text-ink-sub leading-relaxed max-w-[680px]">
            問題とあなたの解答から、本番基準の採点と丁寧なフィードバックを引き出す指示文を作ります。コピーして手元の ChatGPT・Claude・Gemini に貼ってください。初回は答えを伏せる設計なので、自力で書き直す練習ができます。
          </p>
        </section>

        {/* Subject Tabs */}
        <nav
          aria-label="科目を選ぶ"
          className="border-y border-rule py-2.5 mb-6 flex gap-2 overflow-x-auto"
        >
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                onClick={() => switchTab(t.id)}
                className={`flex-none min-h-[44px] px-4 text-sm border rounded-[2px] whitespace-nowrap transition-colors ${
                  active
                    ? "bg-accent border-accent text-white font-bold"
                    : "bg-white border-rule-soft text-ink hover:border-ink"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </nav>

        {loadError && (
          <p className="mb-4 p-3 border border-rule text-sm text-ink bg-[#fafafa]">
            {loadError}
          </p>
        )}

        {/* ===== TAB 1: 和文英訳 ===== */}
        {tab === "writing" && (
          <section className="space-y-5">
            <div className="flex flex-wrap gap-2 items-center justify-between border-b border-rule-soft pb-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  aria-pressed={wMode === "stock"}
                  onClick={() => setWMode("stock")}
                  className={`min-h-[44px] px-3.5 text-sm border rounded-[2px] ${
                    wMode === "stock"
                      ? "bg-ink text-white border-ink font-bold"
                      : "border-rule-soft text-ink hover:border-ink"
                  }`}
                >
                  ストックから選ぶ
                </button>
                <button
                  type="button"
                  aria-pressed={wMode === "custom"}
                  onClick={() => setWMode("custom")}
                  className={`min-h-[44px] px-3.5 text-sm border rounded-[2px] ${
                    wMode === "custom"
                      ? "bg-ink text-white border-ink font-bold"
                      : "border-rule-soft text-ink hover:border-ink"
                  }`}
                >
                  自分で入力
                </button>
              </div>
              <label className="inline-flex items-center gap-2 text-sm text-ink-sub">
                <span>満点</span>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={wMaxScore}
                  onChange={(e) => setWMaxScore(Number(e.target.value) || 100)}
                  className="w-20 min-h-[44px] px-2 border border-ink-sub rounded-[2px] text-ink bg-white"
                />
                <span>点</span>
              </label>
            </div>

            {wMode === "stock" ? (
              <div className="space-y-4">
                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-ink-meta mb-1">
                      レベル
                    </label>
                    <select
                      value={wDiff}
                      onChange={(e) => setWDiff(e.target.value as WritingDifficulty)}
                      className="w-full min-h-[44px] px-3 border border-ink-sub rounded-[2px] bg-white text-sm"
                    >
                      <option value="easy">基礎（easy 231問）</option>
                      <option value="medium">標準（medium 258問）</option>
                      <option value="hard">応用（hard 100問）</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-ink-meta mb-1">
                      単元・タグ
                    </label>
                    <select
                      value={wTag}
                      onChange={(e) => {
                        setWTag(e.target.value);
                        setWSelectedId("");
                      }}
                      className="w-full min-h-[44px] px-3 border border-ink-sub rounded-[2px] bg-white text-sm"
                    >
                      {wTags.map((tg) => (
                        <option key={tg} value={tg}>
                          {tg}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={pickRandomWriting}
                      className="w-full min-h-[44px] px-4 border border-ink rounded-[2px] text-sm font-medium hover:bg-[#fafafa]"
                    >
                      ランダムに1問選ぶ
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-ink-meta mb-1">
                    問題を選択（{wFiltered.length}問）
                  </label>
                  <select
                    value={wCurrent?.id ?? ""}
                    onChange={(e) => {
                      setWSelectedId(e.target.value);
                      setWAnswer("");
                    }}
                    className="w-full min-h-[44px] px-3 border border-ink-sub rounded-[2px] bg-white text-sm"
                  >
                    {wFiltered.map((q) => (
                      <option key={q.id} value={q.id}>
                        [{q.id}] {(q.japanese || q.underline || "").slice(0, 44)}
                      </option>
                    ))}
                  </select>
                </div>

                {wCurrent ? (
                  <div className="border border-rule p-4 sm:p-5 bg-white">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-meta mb-2">
                      <span className="font-bold text-accent">{wCurrent.id}</span>
                      <span>{wCurrent.type === "underline" ? "下線部英訳" : "全文英訳"}</span>
                      {wCurrent.tags?.map((tg) => (
                        <span
                          key={tg}
                          className="border border-rule-soft px-1.5 py-0.5"
                        >
                          {tg}
                        </span>
                      ))}
                    </div>
                    {wCurrent.type === "underline" && wCurrent.context && (
                      <p className="text-sm text-ink-sub mb-2 leading-relaxed">
                        {wCurrent.context}
                      </p>
                    )}
                    <p className="font-serif text-lg leading-relaxed text-ink">
                      {wCurrent.type === "underline"
                        ? wCurrent.underline
                        : wCurrent.japanese}
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-ink-meta py-4">問題データを読み込み中…</p>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex gap-2">
                  <button
                    type="button"
                    aria-pressed={wCustomType === "full"}
                    onClick={() => setWCustomType("full")}
                    className={`min-h-[44px] px-3.5 text-sm border rounded-[2px] ${
                      wCustomType === "full"
                        ? "border-accent text-accent font-bold"
                        : "border-rule-soft text-ink-sub"
                    }`}
                  >
                    全文英訳
                  </button>
                  <button
                    type="button"
                    aria-pressed={wCustomType === "underline"}
                    onClick={() => setWCustomType("underline")}
                    className={`min-h-[44px] px-3.5 text-sm border rounded-[2px] ${
                      wCustomType === "underline"
                        ? "border-accent text-accent font-bold"
                        : "border-rule-soft text-ink-sub"
                    }`}
                  >
                    下線部英訳
                  </button>
                </div>
                {wCustomType === "underline" && (
                  <div>
                    <label className="block text-xs font-bold text-ink-meta mb-1">
                      文章全体（文脈・任意）
                    </label>
                    <textarea
                      rows={2}
                      value={wCustomContext}
                      onChange={(e) => setWCustomContext(e.target.value)}
                      placeholder="前後の文脈があれば貼ってください"
                      className="w-full p-3 border border-ink-sub rounded-[2px] text-sm leading-relaxed"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-bold text-ink-meta mb-1">
                    英訳する日本語（必須）
                  </label>
                  <textarea
                    rows={2}
                    value={wCustomPrompt}
                    onChange={(e) => setWCustomPrompt(e.target.value)}
                    placeholder="問題文の日本語を入力してください"
                    className="w-full p-3 border border-ink-sub rounded-[2px] text-sm leading-relaxed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink-meta mb-1">
                    模範解答（手元にあれば・任意）
                  </label>
                  <textarea
                    rows={2}
                    value={wCustomModel}
                    onChange={(e) => setWCustomModel(e.target.value)}
                    placeholder="入力すると採点の主基準として使います"
                    className="w-full p-3 border border-ink-sub rounded-[2px] text-sm leading-relaxed"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-ink-meta mb-1">
                あなたの英訳（必須）
              </label>
              <textarea
                rows={4}
                value={wAnswer}
                onChange={(e) => setWAnswer(e.target.value)}
                placeholder="ここに英文を書いてください"
                className="w-full p-3 border border-ink rounded-[2px] text-[15px] leading-relaxed"
              />
            </div>
          </section>
        )}

        {/* ===== TAB 2: 自由英作文 ===== */}
        {tab === "free" && (
          <section className="space-y-5">
            <div className="flex flex-wrap gap-2 items-center justify-between border-b border-rule-soft pb-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  aria-pressed={fMode === "stock"}
                  onClick={() => setFMode("stock")}
                  className={`min-h-[44px] px-3.5 text-sm border rounded-[2px] ${
                    fMode === "stock"
                      ? "bg-ink text-white border-ink font-bold"
                      : "border-rule-soft text-ink hover:border-ink"
                  }`}
                >
                  ストックから選ぶ
                </button>
                <button
                  type="button"
                  aria-pressed={fMode === "custom"}
                  onClick={() => setFMode("custom")}
                  className={`min-h-[44px] px-3.5 text-sm border rounded-[2px] ${
                    fMode === "custom"
                      ? "bg-ink text-white border-ink font-bold"
                      : "border-rule-soft text-ink hover:border-ink"
                  }`}
                >
                  自分で入力
                </button>
              </div>
            </div>

            {fMode === "stock" ? (
              <div className="space-y-4">
                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-ink-meta mb-1">
                      レベル
                    </label>
                    <select
                      value={fLevel}
                      onChange={(e) => {
                        setFLevel(e.target.value as "all" | FreeWritingLevel);
                        setFSelectedId("");
                      }}
                      className="w-full min-h-[44px] px-3 border border-ink-sub rounded-[2px] bg-white text-sm"
                    >
                      <option value="all">すべて（30問）</option>
                      <option value="easy">入門（50〜70語・10問）</option>
                      <option value="medium">標準（80〜100語・12問）</option>
                      <option value="hard">応用（100〜120語・8問）</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-ink-meta mb-1">
                      カテゴリ
                    </label>
                    <select
                      value={fCategory}
                      onChange={(e) => {
                        setFCategory(e.target.value);
                        setFSelectedId("");
                      }}
                      className="w-full min-h-[44px] px-3 border border-ink-sub rounded-[2px] bg-white text-sm"
                    >
                      {fCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={pickRandomFree}
                      disabled={fFiltered.length === 0}
                      className="w-full min-h-[44px] px-4 border border-ink rounded-[2px] text-sm font-medium hover:bg-[#fafafa] disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      ランダムに1問選ぶ
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-ink-meta mb-1">
                    問題を選択（{fFiltered.length}問）
                  </label>
                  <select
                    value={fCurrent?.id ?? ""}
                    onChange={(e) => {
                      setFSelectedId(e.target.value);
                      setFAnswer("");
                    }}
                    disabled={fFiltered.length === 0}
                    className="w-full min-h-[44px] px-3 border border-ink-sub rounded-[2px] bg-white text-sm disabled:opacity-50"
                  >
                    {fFiltered.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.id} / {p.target_words}語] {p.topic_ja.slice(0, 38)}
                      </option>
                    ))}
                  </select>
                </div>

                {fCurrent ? (
                  <div className="border border-rule p-4 sm:p-5 bg-white space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-meta">
                      <span className="font-bold text-accent">{fCurrent.id}</span>
                      <span className="border border-rule-soft px-1.5 py-0.5">
                        {fCurrent.level === "easy"
                          ? "入門"
                          : fCurrent.level === "medium"
                          ? "標準"
                          : "応用"}
                      </span>
                      <span className="border border-rule-soft px-1.5 py-0.5">
                        {fCurrent.category}
                      </span>
                      <span className="border border-rule-soft px-1.5 py-0.5">
                        {fCurrent.format}
                      </span>
                      <span>目安 {fCurrent.target_words}語</span>
                    </div>
                    <p className="font-serif text-[16.5px] leading-relaxed text-ink">
                      {fCurrent.topic_en}
                    </p>
                    <p className="text-sm leading-relaxed text-ink-sub">
                      {fCurrent.topic_ja}
                    </p>
                    {(fCurrent.hints.pro?.length ||
                      fCurrent.hints.con?.length ||
                      fCurrent.hints.angles?.length) && (
                      <details
                        key={fCurrent.id}
                        className="pt-2 border-t border-rule-faint"
                      >
                        <summary className="cursor-pointer min-h-[44px] inline-flex items-center text-xs font-bold text-ink-sub hover:text-ink underline underline-offset-4">
                          書く前に詰まったら開くヒント
                        </summary>
                        <div className="mt-2 space-y-2 text-xs leading-relaxed text-ink-sub">
                          {fCurrent.hints.pro && fCurrent.hints.pro.length > 0 && (
                            <div>
                              <p className="font-bold text-ink mb-1">
                                賛成の切り口
                              </p>
                              <ul className="list-disc pl-5 space-y-1">
                                {fCurrent.hints.pro.map((h, i) => (
                                  <li key={i}>{h}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {fCurrent.hints.con && fCurrent.hints.con.length > 0 && (
                            <div>
                              <p className="font-bold text-ink mb-1">
                                反対の切り口
                              </p>
                              <ul className="list-disc pl-5 space-y-1">
                                {fCurrent.hints.con.map((h, i) => (
                                  <li key={i}>{h}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {fCurrent.hints.angles &&
                            fCurrent.hints.angles.length > 0 && (
                              <ul className="list-disc pl-5 space-y-1">
                                {fCurrent.hints.angles.map((h, i) => (
                                  <li key={i}>{h}</li>
                                ))}
                              </ul>
                            )}
                        </div>
                      </details>
                    )}
                  </div>
                ) : freeProblems === null ? (
                  <p className="text-sm text-ink-meta py-4">
                    問題データを読み込み中…
                  </p>
                ) : (
                  <p className="text-sm text-ink-meta py-4 border border-rule-soft p-4 bg-[#fafafa]">
                    該当する問題がありません。条件を変更してください。
                  </p>
                )}
              </div>
            ) : (
              <div className="grid sm:grid-cols-[1fr_160px] gap-3">
                <div>
                  <label className="block text-xs font-bold text-ink-meta mb-1">
                    お題・条件（必須）
                  </label>
                  <textarea
                    rows={2}
                    value={fTopic}
                    onChange={(e) => setFTopic(e.target.value)}
                    placeholder="例：高校生はスマートフォンを学校に持ち込むべきか。理由を2つ挙げて述べよ。"
                    className="w-full p-3 border border-ink-sub rounded-[2px] text-sm leading-relaxed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink-meta mb-1">
                    指定語数（0＝指定なし）
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={fTargetWords}
                    onChange={(e) => setFTargetWords(Number(e.target.value) || 0)}
                    className="w-full min-h-[44px] px-3 border border-ink-sub rounded-[2px] text-sm bg-white"
                  />
                </div>
              </div>
            )}

            <div>
              <div className="flex flex-wrap justify-between items-baseline gap-2 mb-1">
                <label className="text-xs font-bold text-ink-meta">
                  あなたの英文（必須）
                </label>
                <span className="text-xs text-ink-sub tabular-nums">
                  現在 <strong>{freeActualWords}語</strong>
                  {freeTargetWords > 0 ? ` ｜ ${freeEval.verdict}` : ""}
                </span>
              </div>
              <textarea
                rows={7}
                value={fAnswer}
                onChange={(e) => setFAnswer(e.target.value)}
                placeholder="ここに自由英作文を書いてください（語数は自動計測され、AIに再カウントさせません）"
                className="w-full p-3 border border-ink rounded-[2px] text-[15px] leading-relaxed"
              />
            </div>
          </section>
        )}

        {/* ===== TAB 3: 世界史・日本史 ===== */}
        {tab === "history" && (
          <section className="space-y-5">
            <div className="flex flex-wrap gap-2 items-center justify-between border-b border-rule-soft pb-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  aria-pressed={hMode === "stock"}
                  onClick={() => setHMode("stock")}
                  className={`min-h-[44px] px-3.5 text-sm border rounded-[2px] ${
                    hMode === "stock"
                      ? "bg-ink text-white border-ink font-bold"
                      : "border-rule-soft text-ink hover:border-ink"
                  }`}
                >
                  ストックから選ぶ
                </button>
                <button
                  type="button"
                  aria-pressed={hMode === "custom"}
                  onClick={() => setHMode("custom")}
                  className={`min-h-[44px] px-3.5 text-sm border rounded-[2px] ${
                    hMode === "custom"
                      ? "bg-ink text-white border-ink font-bold"
                      : "border-rule-soft text-ink hover:border-ink"
                  }`}
                >
                  自分で入力
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  aria-pressed={hSubj === "world"}
                  onClick={() => setHSubj("world")}
                  className={`min-h-[44px] px-3.5 text-sm border rounded-[2px] ${
                    hSubj === "world"
                      ? "border-accent text-accent font-bold"
                      : "border-rule-soft text-ink-sub"
                  }`}
                >
                  世界史（123問）
                </button>
                <button
                  type="button"
                  aria-pressed={hSubj === "japan"}
                  onClick={() => setHSubj("japan")}
                  className={`min-h-[44px] px-3.5 text-sm border rounded-[2px] ${
                    hSubj === "japan"
                      ? "border-accent text-accent font-bold"
                      : "border-rule-soft text-ink-sub"
                  }`}
                >
                  日本史（150問）
                </button>
              </div>
            </div>

            {hMode === "stock" ? (
              <div className="space-y-4">
                <div className="grid sm:grid-cols-[1fr_200px] gap-3">
                  <div>
                    <label className="block text-xs font-bold text-ink-meta mb-1">
                      章で絞り込む
                    </label>
                    <select
                      value={hChapter}
                      onChange={(e) => {
                        setHChapter(e.target.value);
                        setHSelectedId("");
                      }}
                      className="w-full min-h-[44px] px-3 border border-ink-sub rounded-[2px] bg-white text-sm"
                    >
                      {hChapters.map((ch) => (
                        <option key={ch} value={ch}>
                          {ch}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={pickRandomHistory}
                      className="w-full min-h-[44px] px-4 border border-ink rounded-[2px] text-sm font-medium hover:bg-[#fafafa]"
                    >
                      ランダムに1問選ぶ
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-ink-meta mb-1">
                    問題を選択（{hFiltered.length}問）
                  </label>
                  <select
                    value={hCurrent?.id ?? ""}
                    onChange={(e) => {
                      setHSelectedId(e.target.value);
                      setHAnswer("");
                    }}
                    className="w-full min-h-[44px] px-3 border border-ink-sub rounded-[2px] bg-white text-sm"
                  >
                    {hFiltered.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.char_limit}字] {p.theme}
                      </option>
                    ))}
                  </select>
                </div>

                {hCurrent ? (
                  <div className="border border-rule p-4 sm:p-5 bg-white space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-meta">
                      <span className="font-bold text-accent">{hCurrent.id}</span>
                      <span>
                        第{hCurrent.chapter.number}章 {hCurrent.chapter.title}
                      </span>
                      <span>指定 {hCurrent.char_limit}字 / {hCurrent.max_score}点</span>
                    </div>
                    {hCurrent.has_source && hCurrent.source_text && (
                      <div className="p-3 bg-[#fafafa] border-l-2 border-ink text-xs leading-relaxed whitespace-pre-wrap text-ink-sub">
                        {hCurrent.source_text}
                      </div>
                    )}
                    <p className="font-serif text-[16px] leading-relaxed text-ink">
                      {hCurrent.question}
                    </p>
                    {hCurrent.required_keywords?.length > 0 && (
                      <p className="text-xs text-ink-sub pt-1 border-t border-rule-faint">
                        <strong>指定語句：</strong>
                        {hCurrent.required_keywords.join(" ／ ")}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-ink-meta py-4">問題データを読み込み中…</p>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-ink-meta mb-1">
                    問題文（必須）
                  </label>
                  <textarea
                    rows={3}
                    value={hCustomQ}
                    onChange={(e) => setHCustomQ(e.target.value)}
                    placeholder="過去問や問題集の設問文を入力してください"
                    className="w-full p-3 border border-ink-sub rounded-[2px] text-sm leading-relaxed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink-meta mb-1">
                    史料本文（史料問題の場合は必須・通常は空欄）
                  </label>
                  <textarea
                    rows={2}
                    value={hCustomSource}
                    onChange={(e) => setHCustomSource(e.target.value)}
                    className="w-full p-3 border border-ink-sub rounded-[2px] text-sm leading-relaxed"
                  />
                </div>
                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-ink-meta mb-1">
                      指定字数（0＝なし）
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      value={hCustomChars}
                      onChange={(e) => setHCustomChars(Number(e.target.value) || 0)}
                      className="w-full min-h-[44px] px-3 border border-ink-sub rounded-[2px] text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-ink-meta mb-1">
                      満点
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={hCustomMaxScore}
                      onChange={(e) =>
                        setHCustomMaxScore(Number(e.target.value) || 20)
                      }
                      className="w-full min-h-[44px] px-3 border border-ink-sub rounded-[2px] text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-ink-meta mb-1">
                      指定語句（読点区切り・任意）
                    </label>
                    <input
                      type="text"
                      value={hCustomKeywords}
                      onChange={(e) => setHCustomKeywords(e.target.value)}
                      placeholder="例：太閤検地、兵農分離"
                      className="w-full min-h-[44px] px-3 border border-ink-sub rounded-[2px] text-sm bg-white"
                    />
                  </div>
                </div>
              </div>
            )}

            <div>
              <div className="flex flex-wrap justify-between items-baseline gap-2 mb-1">
                <label className="text-xs font-bold text-ink-meta">
                  あなたの答案（必須）
                </label>
                <span className="text-xs text-ink-sub tabular-nums">
                  現在 <strong>{histActualChars}字</strong>
                  {histTargetChars > 0 ? ` ｜ ${histEval.verdict}` : ""}
                </span>
              </div>
              <textarea
                rows={7}
                value={hAnswer}
                onChange={(e) => setHAnswer(e.target.value)}
                placeholder="ここに論述の答案を書いてください（空白・改行を除いた字数を自動計測します）"
                className="w-full p-3 border border-ink rounded-[2px] text-[15px] leading-relaxed"
              />
            </div>
          </section>
        )}

        {/* ===== OUTPUT & COPY PANEL ===== */}
        <section
          aria-label="出力とコピー"
          className="mt-8 border border-rule p-5 bg-white space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <button
              type="button"
              onClick={handleCopy}
              disabled={!promptText}
              className={`min-h-[48px] px-6 text-[15px] font-bold rounded-[2px] transition-colors ${
                promptText
                  ? "bg-accent text-white hover:bg-[#162b46] cursor-pointer"
                  : "bg-[#e5e5e5] text-ink-meta cursor-not-allowed"
              }`}
            >
              {copied ? "コピーしました" : "指示文をコピー"}
            </button>
            {missingReason && (
              <p className="text-sm text-ink-sub">{missingReason}</p>
            )}
          </div>

          {copyError && <p className="text-sm text-[#a93226]">{copyError}</p>}

          <div className="flex flex-wrap gap-2 pt-1 border-t border-rule-faint">
            <span className="w-full text-xs font-bold text-ink-meta mt-1">
              コピーしたら、使っているAIにそのまま貼ってください：
            </span>
            {AI_LAUNCHERS.map((ai) => (
              <a
                key={ai.name}
                href={ai.url}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-4 inline-flex items-center border border-rule-soft rounded-[2px] text-sm font-medium text-ink hover:border-ink hover:bg-[#fafafa]"
              >
                {ai.name} を開く ↗
              </a>
            ))}
            <p className="w-full text-xs text-ink-meta mt-1">
              コツ：1問ごとに新しいチャットを開いて貼ると無料枠を節約できます。上限が来たら別のAIに切り替えて使えます。
            </p>
          </div>

          {promptText && (
            <details className="pt-2 border-t border-rule-faint">
              <summary className="cursor-pointer min-h-[44px] inline-flex items-center text-sm text-ink-sub hover:text-ink underline underline-offset-4">
                生成された指示文を確認する（ネタバレ防止のため、中身を読まずに貼るのがおすすめ）
              </summary>
              <pre className="mt-3 p-3.5 bg-[#fafafa] border border-rule-soft text-xs leading-relaxed whitespace-pre-wrap break-words font-sans text-ink">
                {promptText}
              </pre>
            </details>
          )}
        </section>

        <footer className="mt-10 pt-4 border-t border-rule-soft text-xs text-ink-meta flex flex-wrap justify-between gap-2">
          <span>採点は目安です。最終確認は公式解答・教科書・辞書と照合してください。</span>
          <span>© 上松ゆっくり塾（長野市）</span>
        </footer>
      </main>
    </>
  );
}
