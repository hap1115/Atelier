# 文法教材と診断ルールの作成方針

このアプリの教材本文、例文、練習問題、判定上の注意は独自に作成する。利用者が提供した教科書由来の資料や市販教材の本文・表・例文・問題を、公開リポジトリやAPIの入力へ転載しない。資料は扱う論点を把握するための参考に限り、文法上の区別は別の資料とも照合してから、独自の言葉と文脈で表現する。出版社や著者による公式の教材・採点を名乗らない。

判定では特に次の原則を守る。

- 使っていない構文は「未確認」。試みた構文に実際の誤りがあるときだけ「使い方を確認」。
- 過去形と現在完了、willとbe going toと現在進行形、所有格などの選択肢は文脈と意味に応じて評価する。一つの表現を常に必須にしない。
- 句読点、綴り、語感、文法構文、意味の違いを分ける。
- 穴埋めは教材で指定した語句の練習であり、自由英作文の唯一の正解ではない。
- AIの判定に異議があれば学習者が修正でき、修正後の記録から次の課題を選ぶ。

診断APIへ渡す独自の注意点は `data/diagnostic-guidance.json`、学習者向けの原稿は `data/grammar.psv`。それぞれ公開前に転載の有無と絶対的すぎる表現を確認する。

参考（教材の転載元ではない）：Cambridge Dictionary の文法項目 [現在完了](https://dictionary.cambridge.org/grammar/british-grammar/present-perfect-simple-i-have-worked)、[will](https://dictionary.cambridge.org/grammar/british-grammar/will)、[所有表現](https://dictionary.cambridge.org/grammar/british-grammar/possession)。Cambridge University Press の [著作権情報](https://assets.cambridge.org/97811084/57651/copyright/9781108457651_copyright_info.pdf)も確認する。
