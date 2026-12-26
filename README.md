# 上松ゆっくり塾｜AI添削プロンプト作成ツール

和文英訳・自由英作文・世界史/日本史論述・生物記述（厳しめ採点＆ソクラテス式思考コーチ）の指示文を生成し、手元の ChatGPT / Claude / Gemini に貼り付けて使うための完全静的 Web アプリです。

- **APIキー不要・DB不要・登録不要**（Vercel Hobby 等の静的配信で永続稼働）
- **収録ストック**：
  - 和文英訳：`easy` 231問 / `medium` v3 240問（完全オリジナル） / `hard` 100問
  - 世界史論述：123問 / 日本史論述：150問
  - 生物：自由入力のみ（厳しめ採点・思考コーチ）
- **拡張ポイント**：将来「国語の論述」「数学の証明デバッグ」等を足す場合は、`lib/types.ts` の `SubjectTab`、`lib/prompts.ts`、`components/PromptToolClient.tsx` の `TABS` に追加すればそのまま拡張できます。

## ローカル実行

```bash
npm install
npm run dev
```

## ビルド確認

```bash
npm run build
```
