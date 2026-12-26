"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  buildBiologyCoachPrompt,
  buildBiologyGradePrompt,
  buildFreeWritingPrompt,
  buildHistoryPrompt,
  buildTranslationPrompt,
  countEnglishWords,
  countJapaneseChars,
  evaluateCharCount,
  evaluateWordCount,
} from "@/lib/prompts";
import type {
  ConfidenceLevel,
  HistoryProblem,
  SubjectTab,
  WritingDifficulty,
  WritingQuestion,
} from "@/lib/types";

const TABS: { id: SubjectTab; label: string }[] = [
  { id: "writing", label: "和文英訳" },
  { id: "free", label: "自由英作文" },
  { id: "history", label: "世界史・日本史" },
  { id: "biology", label: "生物" },
];

const VALID_TABS = new Set<string>(TABS.map((t) => t.id));

const AI_LAUNCHERS = [
  { name: "ChatGPT", url: "https://chatgpt.com/" },
  { name: "Claude", url: "https://claude.ai/" },
  { name: "Gemini", url: "https://gemini.google.com/" },
];

const BIO_TYPES = ["実験考察", "論述", "グラフ読み取り", "用語説明"];
const CONFIDENCES: { value: ConfidenceLevel; label: string }[] = [
  { value: "", label: "未記入" },
  { value: "◎自信あり", label: "◎ 自信あり" },
  { value: "△微妙", label: "△ 微妙" },
  { value: "×勘", label: "× 勘" },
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

  // Biology state
  const [bMode, setBMode] = useState<"grade" | "coach">("grade");
  const [bType, setBType] = useState("実験考察");
  const [bMaxScore, setBMaxScore] = useState(20);
  const [bTargetChars, setBTargetChars] = useState(0);
  const [bQuestion, setBQuestion] = useState("");
  const [bReference, setBReference] = useState("");
  const [bAnswer, setBAnswer] = useState("");
  const [bConfidence, setBConfidence] = useState<ConfidenceLevel>("");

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

  // Live metrics
  const freeActualWords = useMemo(() => countEnglishWords(fAnswer), [fAnswer]);
  const freeEval = useMemo(
    () => evaluateWordCount(fTargetWords, freeActualWords),
    [fTargetWords, freeActualWords]
  );

  const histTargetChars =
    hMode === "stock" ? hCurrent?.char_limit ?? 0 : hCustomChars;
  const histActualChars = useMemo(() => countJapaneseChars(hAnswer), [hAnswer]);
  const histEval = useMemo(
    () => evaluateCharCount(histTargetChars, histActualChars),
    [histTargetChars, histActualChars]
  );

  const bioActualChars = useMemo(() => countJapaneseChars(bAnswer), [bAnswer]);
  const bioEval = useMemo(
    () => evaluateCharCount(bTargetChars, bioActualChars),
    [bTargetChars, bioActualChars]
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
      if (!fTopic.trim()) {
        return { promptText: "", missingReason: "お題を入力してください。" };
      }
      if (!fAnswer.trim()) {
        return { promptText: "", missingReason: "あなたの英文を入力してください。" };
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

    // Biology
    if (!bQuestion.trim()) {
      return { promptText: "", missingReason: "問題文を入力してください。" };
    }
    if (bMode === "coach") {
      return {
        promptText: buildBiologyCoachPrompt({
          question: bQuestion,
          hintMemo: bReference,
        }),
        missingReason: "",
      };
    }
    if (!bAnswer.trim()) {
      return { promptText: "", missingReason: "あなたの解答を入力してください。" };
    }
    return {
      promptText: buildBiologyGradePrompt({
        questionType: bType,
        maxScore: bMaxScore,
        question: bQuestion,
        reference: bReference,
        targetChars: bTargetChars,
        studentAnswer: bAnswer,
        confidence: bConfidence,
      }),
      missingReason: "",
    };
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
    bMode,
    bType,
    bMaxScore,
    bTargetChars,
    bQuestion,
    bReference,
    bAnswer,
    bConfidence,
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
            自分のAIに、
            <br className="sm:hidden" />
            厳しめで添削させる。
          </h1>
          <p className="text-sm text-ink-sub leading-relaxed max-w-[680px]">
            問題とあなたの解答から、採点基準・減点ルール入りの指示文を作ります。コピーして手元の ChatGPT・Claude・Gemini に貼ってください。初回は答えを伏せる設計なので、自力で書き直す練習ができます。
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
                      <option value="medium">標準（medium 240問）</option>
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
          <section className="space-y-4">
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

            <div>
              <div className="flex flex-wrap justify-between items-baseline gap-2 mb-1">
                <label className="text-xs font-bold text-ink-meta">
                  あなたの英文（必須）
                </label>
                <span className="text-xs text-ink-sub tabular-nums">
                  現在 <strong>{freeActualWords}語</strong>
                  {fTargetWords > 0 ? ` ｜ ${freeEval.verdict}` : ""}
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

        {/* ===== TAB 4: 生物 ===== */}
        {tab === "biology" && (
          <section className="space-y-4">
            <div className="flex gap-2 border-b border-rule-soft pb-3">
              <button
                type="button"
                aria-pressed={bMode === "grade"}
                onClick={() => setBMode("grade")}
                className={`min-h-[44px] px-3.5 text-sm border rounded-[2px] ${
                  bMode === "grade"
                    ? "bg-ink text-white border-ink font-bold"
                    : "border-rule-soft text-ink hover:border-ink"
                }`}
              >
                厳しめ採点モード
              </button>
              <button
                type="button"
                aria-pressed={bMode === "coach"}
                onClick={() => setBMode("coach")}
                className={`min-h-[44px] px-3.5 text-sm border rounded-[2px] ${
                  bMode === "coach"
                    ? "bg-ink text-white border-ink font-bold"
                    : "border-rule-soft text-ink hover:border-ink"
                }`}
              >
                思考コーチモード
              </button>
            </div>

            {bMode === "grade" && (
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-ink-meta mb-1">
                    形式
                  </label>
                  <select
                    value={bType}
                    onChange={(e) => setBType(e.target.value)}
                    className="w-full min-h-[44px] px-3 border border-ink-sub rounded-[2px] bg-white text-sm"
                  >
                    {BIO_TYPES.map((bt) => (
                      <option key={bt} value={bt}>
                        {bt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink-meta mb-1">
                    配点
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={bMaxScore}
                    onChange={(e) => setBMaxScore(Number(e.target.value) || 20)}
                    className="w-full min-h-[44px] px-3 border border-ink-sub rounded-[2px] text-sm bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink-meta mb-1">
                    指定字数（0＝なし）
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={bTargetChars}
                    onChange={(e) => setBTargetChars(Number(e.target.value) || 0)}
                    className="w-full min-h-[44px] px-3 border border-ink-sub rounded-[2px] text-sm bg-white"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-ink-meta mb-1">
                問題文（必須・グラフや実験条件がある場合は必ず添付か記述）
              </label>
              <textarea
                rows={4}
                value={bQuestion}
                onChange={(e) => setBQuestion(e.target.value)}
                placeholder="手元の問題集や過去問の問題文を入力してください（図・グラフはAI側に画像で貼るか、条件を書き添えてください）"
                className="w-full p-3 border border-ink-sub rounded-[2px] text-sm leading-relaxed"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ink-meta mb-1">
                {bMode === "grade"
                  ? "解答解説・採点基準（手元にあれば・任意）"
                  : "内部メモ（答えの要点・任意。初手には出ません）"}
              </label>
              <textarea
                rows={2}
                value={bReference}
                onChange={(e) => setBReference(e.target.value)}
                className="w-full p-3 border border-ink-sub rounded-[2px] text-sm leading-relaxed"
              />
            </div>

            {bMode === "grade" && (
              <>
                <div>
                  <div className="flex flex-wrap justify-between items-baseline gap-2 mb-1">
                    <label className="text-xs font-bold text-ink-meta">
                      あなたの解答（必須）
                    </label>
                    <span className="text-xs text-ink-sub tabular-nums">
                      現在 <strong>{bioActualChars}字</strong>
                      {bTargetChars > 0 ? ` ｜ ${bioEval.verdict}` : ""}
                    </span>
                  </div>
                  <textarea
                    rows={5}
                    value={bAnswer}
                    onChange={(e) => setBAnswer(e.target.value)}
                    className="w-full p-3 border border-ink rounded-[2px] text-[15px] leading-relaxed"
                  />
                </div>

                <div>
                  <span className="block text-xs font-bold text-ink-meta mb-1.5">
                    自信度（点数には影響せず、解説の優先順位にだけ使います）
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {CONFIDENCES.map((c) => (
                      <button
                        key={c.value || "none"}
                        type="button"
                        aria-pressed={bConfidence === c.value}
                        onClick={() => setBConfidence(c.value)}
                        className={`min-h-[44px] px-3.5 text-sm border rounded-[2px] ${
                          bConfidence === c.value
                            ? "border-accent text-accent font-bold"
                            : "border-rule-soft text-ink-sub hover:border-ink"
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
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
