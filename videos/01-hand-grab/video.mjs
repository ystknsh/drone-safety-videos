// Video 01 — grabbing a drone that will not land (NTSB CEN21LA224, 2021). Every fact in the narration comes from the
// report's text (Analysis, History of Flight, Probable Cause); nothing is added from elsewhere.
// `seconds` is each beat's length: at least its narration (measured from the generated audio) plus a margin.
export default {
  title: "着陸しないドローンを手でつかむ",
  description: "NTSB 事故報告 CEN21LA224（2021年）にもとづく再現。飛行中の機体の着陸脚をつかみ、バッテリーを外そうとした手にプロペラが当たった。",
  prelude: ["world.js"],
  style: "style.html",
  // Background music (scripts/make-bgm.mjs). `volume` is mulmocast's bgmVolume: set by measuring the mix so the
  // music stays well under the narration.
  bgm: {
    prompt: "Calm, serious instrumental underscore for a workplace safety training video. Soft sustained synth pads, a slow muted piano motif and light low pulse, about 80 BPM, neutral and attentive mood, no drums hits, no build-ups, no vocals. Even level throughout so it can sit under narration.",
    seconds: 120,
    volume: 0.1,
  },
  beats: [
    {
      id: "title", kind: "three", seconds: 8,
      text: "着陸しないドローンを、手でつかむ。2021年、アメリカで実際に起きた事故です。",
    },
    {
      id: "map", kind: "html", seconds: 28.5,
      text: "デモ飛行の途中で、操縦者は機体を自動で帰還させました。ところが、帰る先の地点が、飛行制限区域の緩衝帯の中に設定されていました。機体は緩衝帯の境で止まり、駐車場の車の上、地上およそ2メートルでホバリングを続けます。車が邪魔で自動では着陸できず、帰還モードのままでは、手動の操作も受け付けません。",
    },
    {
      id: "reconstruction", kind: "three", seconds: 26.5,
      text: "操縦者は着陸脚をつかみ、機体を車から離そうとしました。機体は位置を保ったまま、動きません。参加者に送信機を渡して、モーターを止めてもらおうともしました。最後に、バッテリーを外そうと手を伸ばしたとき、プロペラが右手に何度も当たりました。腱と神経を損傷する、重いけがでした。",
    },
    {
      id: "slowmotion", kind: "three", seconds: 18,
      text: "もう一度、ゆっくり見ます。この再現では、脚をつかんでいる手は、プロペラの回転面より下にあります。ところが、上にあるバッテリーへ手を伸ばすと、手は回転面を通ってしまいます。",
    },
    {
      id: "prevention", kind: "html", seconds: 12,
      text: "まず飛行の前に、制限区域を確かめ、着陸地点と帰る先の地点を、制限区域から離して設定しておくこと。",
    },
    {
      id: "procedure", kind: "three", seconds: 18,
      text: "次に、機体が降りないときは、帰還モードを解除したままにして、手動で着陸させること。操縦者は4回解除していましたが、そのたびに、自分で数秒後に帰還モードに戻していました。そして、飛んでいる機体には、手を出さないこと。",
    },
    {
      id: "source", kind: "html", seconds: 7,
      text: "出典は、アメリカ国家運輸安全委員会の事故報告書です。",
    },
  ],
};
