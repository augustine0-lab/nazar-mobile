// The script of the show: what is on the screens, what the one «Дальше» button does, and what the speaker says.
// It is plain data. The stage plays it in real Nazar screens, the remote on a phone shows the words to say.
// Texts are [russian, kazakh], like the interface messages, but they are kept here because only the show needs them.
import type { Lang } from "@/lib/i18n";

export type Text = readonly [ru: string, kk: string];

/** One thing done inside a screen. Selectors never depend on the language of the interface. */
export type Act =
  /** Clicks what a person would click. `once`: not when it is already pressed. `repeat`: again while it is there. */
  | { do: "click"; at: string; once?: boolean; repeat?: number }
  | { do: "type"; at: string; text: Text }
  /** Scrolls to a place and puts the light on it. */
  | { do: "show"; at: string }
  | { do: "open"; at: string }
  | { do: "go"; to: string }
  | { do: "wait"; ms: number };

export interface Beat {
  id: string;
  label: Text;
  /** Which screen of the step it happens on. */
  screen?: 0 | 1;
  acts: Act[];
}

export interface Screen {
  /** Demo login, or null for a phone in the room that has no login. */
  as: string | null;
  who: Text;
  /** `{miras}`, `{aliya}`, `{sanzhar}`, `{reading}` and `{shelf}` are filled in on the server when the screen opens. */
  to: string;
  device: "wide" | "phone";
  /** The place lit up when the screen opens. */
  show?: string;
}

export type Chapter = "plan" | "lesson" | "child" | "evening" | "data";
export const CHAPTERS: Record<Chapter, Text> = {
  plan: ["План", "Жоспар"],
  lesson: ["Урок", "Сабақ"],
  child: ["Ребёнок", "Бала"],
  evening: ["Вечер", "Кеш"],
  data: ["Данные", "Деректер"],
};

export interface Step {
  id: string;
  kind: "title" | "screens" | "end";
  chapter?: Chapter;
  /** One sentence for the audience, above the screens. */
  title: Text;
  screens: Screen[];
  /** What the «Дальше» button does before it moves on to the next step. */
  beats: Beat[];
  /** Things that need the room, a camera or a microphone: only on request, never by «Дальше». */
  extras: Beat[];
  /** For the speaker, on the phone only. */
  say: Text;
  tip?: Text;
  speaker?: number;
  slide?: number;
  /** Planned length. */
  sec: number;
}

const MIRAS_MUM: Text = ["Гүлнар, мама Мираса", "Гүлнар, Мирастың анасы"];
const TEACHER: Text = ["Айгүл, учитель 3 «Б»", "Айгүл, 3 «Б» мұғалімі"];
const PSYCH: Text = ["Сәуле, психолог", "Сәуле, психолог"];
const MIRAS: Text = ["Мирас, 3 «Б»", "Мирас, 3 «Б»"];
const ALIYA: Text = ["Алия, 3 «Б»", "Алия, 3 «Б»"];
const ALIYA_DAD: Text = ["Ерлан, папа Алии", "Ерлан, Алияның әкесі"];

export const STEPS: Step[] = [
  {
    id: "title",
    kind: "title",
    title: ["Один день Мираса", "Мирастың бір күні"],
    screens: [],
    beats: [],
    extras: [],
    say: [
      "Мы покажем не список функций, а один день. План, урок, дом, вечер. Экраны настоящие, люди и данные вымышленные.",
      "Біз функциялар тізімін емес, бір күнді көрсетеміз: жоспар, сабақ, үй, кеш. Экрандар шынайы, ал адамдар мен деректер ойдан алынған.",
    ],
    tip: [
      "Этот экран может стоять на проекторе, пока все садятся. Время пойдёт, когда вы нажмёте «Дальше».",
      "Жұрт жиналғанша проекторда осы экран тұра алады. Уақыт «Әрі қарай» басылғанда басталады.",
    ],
    sec: 20,
  },
  {
    id: "card",
    kind: "screens",
    chapter: "plan",
    title: ["Психолог начинает со слов самого ребёнка", "Психолог баланың өз сөзінен бастайды"],
    screens: [{ as: "saule", who: PSYCH, to: "/psych/student/{miras}", device: "wide", show: "#voice" }],
    beats: [
      { id: "trial", label: ["Проверка приёма: до и во время", "Әдісті тексеру: дейін және кезінде"], acts: [{ do: "open", at: "#trial > details" }, { do: "show", at: "#trial > details" }] },
      { id: "hard", label: ["Карта трудных минут", "Қиын минуттар картасы"], acts: [{ do: "show", at: "#hard" }] },
    ],
    extras: [],
    say: [
      "У Мираса есть план: несколько целей, и каждая записана дважды, для взрослых и словами ребёнка. Психолог не гадает, какой приём помогает: Nazar проверяет один приём за раз, до и во время. А карта трудных минут показывает, когда ребёнку тяжелее всего.",
      "Мираста қолдау жоспары бар: бірнеше мақсат, әрқайсысы екі рет жазылған, ересектерге және баланың өз сөзімен. Психолог қай әдіс көмектесетінін болжамайды: Nazar бір уақытта бір әдісті тексереді, «дейін» және «кезінде». Ал қиын минуттар картасы балаға қашан ең қиын болатынын көрсетеді.",
    ],
    tip: ["Скажите вслух: числа на экране это демо-данные.", "Дауыстап айтыңыз: экрандағы сандар демо-деректер."],
    speaker: 3,
    slide: 10,
    sec: 60,
  },
  {
    id: "consent",
    kind: "screens",
    chapter: "plan",
    title: ["Без согласия семьи план не начнёт работать", "Отбасы келіспесе, жоспар күшіне енбейді"],
    screens: [{ as: "erlan", who: ALIYA_DAD, to: "/parent/plan?child={aliya}", device: "phone", show: "#voice" }],
    beats: [],
    extras: [],
    say: [
      "Папа Алии получил новый план. Рядом с кнопкой согласия Nazar говорит ему: ребёнка ещё не спросили. К этому мы вернёмся.",
      "Алияның әкесіне жаңа жоспар келді. «Келісу» батырмасының жанында Nazar оған баланың пікірі әлі сұралмағанын айтып тұр. Бұған кейінірек ораламыз.",
    ],
    tip: ["Кнопку «Согласовать» не нажимайте: ответ Алии впереди.", "«Келісу» батырмасын баспаңыз: Алияның жауабы алда."],
    speaker: 3,
    slide: 11,
    sec: 35,
  },
  {
    id: "lesson",
    kind: "screens",
    chapter: "lesson",
    title: ["Учитель нажал на уроке, мама видит сразу", "Мұғалім сабақта басты, анасы бірден көреді"],
    screens: [
      { as: "aigul", who: TEACHER, to: "/teacher/student/{miras}", device: "wide", show: ".goal-row" },
      { as: "gulnar", who: MIRAS_MUM, to: "/parent", device: "phone", show: ".ph-worked" },
    ],
    beats: [
      {
        id: "yes",
        label: ["Учитель ставит два «да»", "Мұғалім екі «иә» қояды"],
        acts: [
          // The page opens the lesson of this hour, and in the morning its marks are already there: take an empty one.
          { do: "click", at: ".lessons button:not(.done)", once: true },
          { do: "wait", ms: 300 },
          { do: "click", at: ".goal-row:nth-child(1) .seg .yes", once: true },
          { do: "wait", ms: 900 },
          { do: "click", at: ".goal-row:nth-child(2) .seg .yes", once: true },
        ],
      },
      {
        id: "no",
        label: ["«Нет», но поддержку дать не успели", "«Жоқ», бірақ қолдау көрсетуге үлгермедік"],
        acts: [
          { do: "click", at: ".goal-row:nth-child(3) .seg .no", once: true },
          { do: "wait", ms: 900 },
          { do: "click", at: ".goal-row:nth-child(3) .why > div:first-child .chip:last-child", once: true },
          { do: "show", at: ".goal-row:nth-child(3)" },
        ],
      },
    ],
    extras: [],
    say: [
      "Учителю хватает двух-трёх нажатий. Смотрите на телефон справа: мама видит, что получилось, в ту же секунду. А после «нет» Nazar спрашивает не ребёнка, а урок: поддержка из плана была? Если не успели, это «нет» ребёнку не засчитывается.",
      "Мұғалімге екі-үш рет басу жеткілікті. Оң жақтағы телефонға қараңыз: анасы баланың қолынан не келгенін сол сәтте көреді. Ал «жоқ» дегеннен кейін Nazar баладан емес, сабақтан сұрайды: жоспардағы қолдау болды ма? Үлгермесе, бұл «жоқ» балаға есептелмейді.",
    ],
    tip: ["Это главный кадр показа. Не торопитесь: сделайте паузу, пока зал смотрит на телефон.", "Бұл көрсетілімнің басты сәті. Асықпаңыз: зал телефонға қарағанша кідіріңіз."],
    speaker: 3,
    slide: 12,
    sec: 75,
  },
  {
    id: "board",
    kind: "screens",
    chapter: "lesson",
    title: ["Инструкция остаётся на доске, а не улетает", "Нұсқау ұшып кетпейді, тақтада қалады"],
    screens: [{ as: "aigul", who: TEACHER, to: "/teacher/board", device: "wide", show: ".board" }],
    beats: [
      {
        id: "pin",
        label: ["Закрепить инструкцию на доске", "Нұсқауды тақтаға бекіту"],
        acts: [
          { do: "click", at: "[data-show=captions]", once: true },
          { do: "wait", ms: 400 },
          { do: "type", at: ".cap-type input", text: ["Откройте учебник на странице 42", "Оқулықты 42-беттен ашыңыздар"] },
          { do: "click", at: ".cap-type button[type=submit]" },
          { do: "show", at: ".board" },
        ],
      },
    ],
    extras: [
      { id: "tree", label: ["Светофор тишины (микрофон)", "Тыныштық бағдаршамы (микрофон)"], acts: [{ do: "click", at: "[data-show=tree]", once: true }, { do: "show", at: ".board-side" }] },
      { id: "mic", label: ["Субтитры голосом (микрофон)", "Дауыспен субтитр (микрофон)"], acts: [{ do: "click", at: "[data-show=captions]", once: true }, { do: "wait", ms: 300 }, { do: "click", at: "[data-show=mic]", once: true }, { do: "show", at: ".cap" }] },
    ],
    say: [
      "Инклюзия это не исключение для одного ребёнка, а урок, удобный всем. Ребёнок с СДВГ часто не успевает поймать устную инструкцию. Здесь она остаётся на доске, и переспрашивать не стыдно.",
      "Инклюзия — бір балаға арналған ерекше жағдай емес, бәріне ыңғайлы сабақ. ЗТГС бар бала ауызша нұсқауды жиі ұстай алмайды. Мұнда нұсқау тақтада қалады.",
    ],
    tip: ["Если в зале тихо, включите светофор тишины: дерево растёт.", "Зал тыныш болса, тыныштық бағдаршамын қосыңыз: ағаш өседі."],
    speaker: 3,
    slide: 13,
    sec: 45,
  },
  {
    id: "shelf",
    kind: "screens",
    chapter: "lesson",
    title: ["Помощь берёт любой, и никто не спрашивает диагноз", "Көмекті кез келген адам алады, диагноз сұралмайды"],
    screens: [
      { as: "aigul", who: TEACHER, to: "/teacher/shelf?s={shelf}", device: "wide", show: ".shelf-door" },
      { as: null, who: ["Телефон ученика", "Оқушының телефоны"], to: "/shelf/{shelf}", device: "phone" },
    ],
    beats: [
      {
        id: "take",
        label: ["Ученик берёт «Ещё минуту»", "Оқушы «Тағы бір минут» алады"],
        screen: 1,
        acts: [{ do: "click", at: ".shelf-picks button:nth-child(3)" }],
      },
      { id: "count", label: ["Что видит учитель", "Мұғалім не көреді"], acts: [{ do: "show", at: ".shelf-grid" }] },
    ],
    extras: [{ id: "qr", label: ["Вернуть QR-код на экран", "QR-кодты экранға қайтару"], acts: [{ do: "show", at: ".shelf-door" }] }],
    say: [
      "Сейчас я скажу вам длинное задание. Если трудно, наведите телефон на код и возьмите помощь. (Пауза.) Помощь понадобилась, но никто не спросил у вас диагноз. В классе должно быть так же. Если одну помощь берут многие, меняем задание, а не детей.",
      "Қазір сіздерге ұзақ тапсырма айтамын. Қиын болса, телефонмен кодты ашып, өзіңізге көмек алыңыз. (Кідіріс.) Сіздерге көмек керек болды, бірақ ешкім диагнозыңызды сұраған жоқ. Сыныпта да солай болуы керек. Көп бала бір көмекті алса, баланы емес, тапсырманы өзгертеміз.",
    ],
    tip: ["Дождитесь, пока зал откроет код, и только потом нажимайте «Дальше». Учитель видит числа от трёх человек.", "Зал кодты ашқанша күтіңіз, содан кейін ғана «Әрі қарай» басыңыз. Мұғалім үш адамнан бастап сан көреді."],
    speaker: 3,
    slide: 14,
    sec: 75,
  },
  {
    id: "portrait",
    kind: "screens",
    chapter: "lesson",
    title: ["Среднего ученика не существует", "«Орташа оқушы» деген жоқ"],
    screens: [{ as: "aigul", who: TEACHER, to: "/teacher/portrait", device: "wide", show: ".page > .card" }],
    beats: [],
    extras: [
      { id: "again", label: ["Портрет зала: QR-код", "Залдың портреті: QR-код"], acts: [{ do: "click", at: "[data-show=por-again]" }, { do: "wait", ms: 700 }, { do: "show", at: ".shelf-door" }] },
      { id: "reveal", label: ["Показать портрет зала", "Залдың портретін көрсету"], acts: [{ do: "click", at: "[data-show=por-show]" }, { do: "wait", ms: 700 }, { do: "show", at: ".page > .card" }] },
    ],
    say: [
      "Обычно урок готовят для «среднего» ученика. Шесть вопросов без имён показывают, что такого ученика в классе может не быть. Это не «стили обучения» и не типы детей. Вывод простой: даём выбор всем.",
      "Сабақты әдетте «орташа» оқушыға дайындаймыз. Аты-жөнсіз алты сұрақ сыныпта ондай оқушы болмауы мүмкін екенін көрсетеді. Бұл «оқу стилі» емес, баланы түрге бөлу де емес. Қорытынды қарапайым: бәріне таңдау береміз.",
    ],
    tip: ["На экране вымышленный портрет 3 «Б». Портрет зала собирайте, только если ответят хотя бы пятеро.", "Экранда 3 «Б» сыныбының ойдан құрастырылған портреті. Залдың портретін кемінде бес адам жауап берсе ғана жинаңыз."],
    speaker: 3,
    slide: 15,
    sec: 45,
  },
  {
    id: "crash",
    kind: "screens",
    chapter: "lesson",
    title: ["Урок проверяют до звонка, как машину до дороги", "Сабақты қоңырауға дейін сынаймыз, көлікті жолға дейін сынағандай"],
    screens: [{ as: "aigul", who: TEACHER, to: "/teacher/crash-test", device: "wide" }],
    beats: [
      { id: "run", label: ["Запустить краш-тест", "Краш-тестті іске қосу"], acts: [{ do: "click", at: "[data-show=crash-run]" }, { do: "wait", ms: 500 }, { do: "show", at: "#result" }] },
      { id: "fix", label: ["Исправить красные минуты", "Қызыл минуттарды түзету"], acts: [{ do: "click", at: "[data-show=crash-fix]", repeat: 20 }, { do: "show", at: "#result" }] },
    ],
    extras: [],
    say: [
      "Красные минуты показывают, где этому классу будет трудно. Нажимаем «Исправить»: красных минут нет, а урок не стал длиннее. Пороги выбрали мы сами, поэтому это совет, а не оценка учителя.",
      "Қызыл минуттар осы сыныпқа қай жерде қиын болатынын көрсетеді. «Түзету» батырмасын басамыз: қызыл минут қалмады, ал сабақ ұзарған жоқ. Шектерді өзіміз таңдадық, сондықтан бұл кеңес, мұғалімге баға емес.",
    ],
    tip: ["После этого шага слово передаётся 4-му спикеру.", "Осы қадамнан кейін сөз 4-спикерге беріледі."],
    speaker: 3,
    slide: 16,
    sec: 60,
  },
  {
    id: "day",
    kind: "screens",
    chapter: "child",
    title: ["Один экран, одно дело", "Бір экран, бір іс"],
    screens: [{ as: "miras", who: MIRAS, to: "/student?now=morning", device: "phone" }],
    beats: [
      { id: "afternoon", label: ["После школы", "Мектептен кейін"], acts: [{ do: "click", at: ".now-parts a:nth-child(2)" }] },
      { id: "evening", label: ["Вечер", "Кеш"], acts: [{ do: "click", at: ".now-parts a:nth-child(3)" }] },
    ],
    extras: [{ id: "more", label: ["Открыть «Ещё»", "«Тағы» бөлімін ашу"], acts: [{ do: "open", at: ".now-more" }, { do: "show", at: ".now-more" }] }],
    say: [
      "Теперь глазами Мираса. Раньше здесь было 13 карточек. Теперь ребёнок видит только одно дело, которое нужно сейчас: утром, после школы и вечером оно своё.",
      "Енді Мирастың көзімен қарайық. Бұрын мұнда 13 карточка болатын. Енді бала тек қазір керек бір істі көреді: таңертең, мектептен кейін және кешке ол әртүрлі.",
    ],
    speaker: 4,
    slide: 17,
    sec: 40,
  },
  {
    id: "bag",
    kind: "screens",
    chapter: "child",
    title: ["Мирас собрал рюкзак сам, маме пришло сообщение", "Мирас сөмкесін өзі жинады, анасына хабар келді"],
    screens: [
      { as: "miras", who: MIRAS, to: "/student?now=evening", device: "phone" },
      { as: "gulnar", who: MIRAS_MUM, to: "/notifications", device: "phone" },
    ],
    beats: [{ id: "pack", label: ["Мирас складывает вещи", "Мирас заттарын салады"], acts: [{ do: "click", at: ".now-card[data-now=bag] .now-go", repeat: 10 }] }],
    extras: [
      {
        id: "scan",
        label: ["Сканер рюкзака (камера)", "Сөмке сканері (камера)"],
        acts: [
          { do: "go", to: "/student?now=evening&more=1" },
          { do: "wait", ms: 900 },
          { do: "click", at: ".scan > button" },
          { do: "wait", ms: 300 },
          { do: "click", at: ".scan-panel .btn.primary" },
          { do: "show", at: ".scan" },
        ],
      },
    ],
    say: [
      "Забытая тетрадь это классика при СДВГ. Мирас кладёт вещи по одной, и с последней вещью маме приходит сообщение. Напоминать и проверять ей не нужно.",
      "Дәптерді үйде ұмытып кету — ЗТГС кезіндегі классикалық мәселе. Мирас заттарын бір-бірлеп салады, соңғысынан кейін анасына хабар барады. Оған еске салып, тексерудің қажеті жоқ.",
    ],
    tip: ["Камеру показывайте до сборки рюкзака, с бутылкой воды в руке. Не включилась за 10 секунд, идите дальше.", "Камераны сөмке жиналмай тұрып, қолыңызға су бөтелкесін алып көрсетіңіз. 10 секундта қосылмаса, әрі қарай жүріңіз."],
    speaker: 4,
    slide: 17,
    sec: 50,
  },
  {
    id: "voice",
    kind: "screens",
    chapter: "child",
    title: ["О плане для ребёнка спрашивают самого ребёнка", "Бала туралы жоспарды баланың өзінен сұраймыз"],
    screens: [
      { as: "aliya", who: ALIYA, to: "/student/plan", device: "phone" },
      { as: "erlan", who: ALIYA_DAD, to: "/parent/plan?child={aliya}", device: "phone", show: "#voice" },
    ],
    beats: [
      {
        id: "answer",
        label: ["Алия отвечает: «Хочу по-другому»", "Алия жауап береді: «Басқаша болсын»"],
        acts: [
          { do: "click", at: "[data-show=voice-CHANGE]" },
          { do: "wait", ms: 700 },
          { do: "click", at: "[data-show=voice-FITS]" },
          { do: "wait", ms: 500 },
          { do: "click", at: "[data-show=voice-FITS]" },
          { do: "wait", ms: 500 },
          { do: "click", at: "[data-show=ask-move]", once: true },
        ],
      },
      { id: "send", label: ["Сказать взрослым", "Ересектерге айту"], acts: [{ do: "click", at: "[data-show=voice-send]" }] },
    ],
    extras: [],
    say: [
      "Помните надпись у папы: «Ребёнка ещё не спросили»? Спрашиваем. С целью «сижу до конца задания» Алия не согласна и просит дать ей подвигаться. Смотрите на телефон папы: он это уже видит. Ответ ребёнка не отменяет план, решают взрослые, но теперь они его слышат.",
      "Әкесінің экранындағы «Баланың пікірі әлі сұралмаған» жазуы есіңізде ме? Енді сұраймыз. Алия «отырамын» деген мақсатқа «Басқаша болсын» деді және қозғалуға мүмкіндік беруді сұрады. Әкесінің телефонына қараңыз: ол мұны көріп тұр. Баланың жауабы жоспарды тоқтатпайды, шешімді ересектер қабылдайды, бірақ енді олар баланы естиді.",
    ],
    speaker: 4,
    slide: 18,
    sec: 70,
  },
  {
    id: "whose",
    kind: "screens",
    chapter: "child",
    title: ["Кому нужна эта цель?", "Бұл мақсат кімге керек?"],
    screens: [{ as: "saule", who: PSYCH, to: "/psych/student/{aliya}", device: "wide", show: ".goal-check" }],
    beats: [{ id: "swap", label: ["Заменить цель", "Мақсатты ауыстыру"], acts: [{ do: "click", at: ".goal-check button" }, { do: "wait", ms: 300 }, { do: "show", at: "#goal-0-adult" }] }],
    extras: [{ id: "word", label: ["Слово Алии у психолога", "Алияның сөзі психологта"], acts: [{ do: "show", at: "#voice" }] }],
    say: [
      "Психолог видит ответ Алии, а Nazar задаёт вопрос: кому нужна эта цель? Сидеть не значит учиться, закончить задание можно и стоя. Мы не исправляем ребёнка. Мы исправляем урок и спрашиваем ребёнка.",
      "Психолог Алияның жауабын көреді, ал Nazar сұрақ қояды: бұл мақсат кімге керек? Отыру оқу дегенді білдірмейді, тапсырманы тұрып та аяқтауға болады. Біз баланы түзетпейміз. Біз сабақты түзетеміз және баладан сұраймыз.",
    ],
    tip: ["Подсказка смотрит только на слова цели и не знает ситуации. Замена не сохраняется, пока психолог не отправит план.", "Ескерту тек мақсаттың сөздеріне қарайды, жағдайды білмейді. Психолог жоспарды жібермейінше, ауыстыру сақталмайды."],
    speaker: 4,
    slide: 18,
    sec: 45,
  },
  {
    id: "start",
    kind: "screens",
    chapter: "child",
    title: ["Самое трудное в домашке это начать", "Үй тапсырмасында ең қиыны — бастау"],
    screens: [{ as: "miras", who: MIRAS, to: "/student?now=afternoon&more=1", device: "phone", show: ".dice" }],
    beats: [
      { id: "roll", label: ["Бросить кубик старта", "Бастау сүйегін лақтыру"], acts: [{ do: "click", at: ".dice-btn" }, { do: "wait", ms: 1100 }, { do: "show", at: ".dice" }] },
      { id: "begin", label: ["Начать: только две минуты", "Бастау: тек екі минут"], acts: [{ do: "click", at: ".dice-result .btn.primary" }] },
    ],
    extras: [],
    say: [
      "Когда не знаешь, с чего начать, решает кубик: он выбирает задание и первый шаг, а договор всего на две минуты. Дальше таймер с короткими блоками и перерывами. На детях мы это ещё не проверяли и говорим об этом прямо.",
      "Неден бастарыңды білмесең, сүйек шешеді: ол тапсырма мен бірінші қадамды таңдайды, ал келісім небәрі екі минутқа. Одан әрі қысқа блоктар мен үзілістері бар таймер. Мұны балаларда әлі тексерген жоқпыз, ашық айтамыз.",
    ],
    speaker: 4,
    slide: 19,
    sec: 45,
  },
  {
    id: "read",
    kind: "screens",
    chapter: "child",
    title: ["Текст ждёт ребёнка, а не убегает вперёд", "Мәтін алға қашпайды, баланы күтеді"],
    screens: [{ as: "miras", who: MIRAS, to: "/student/read/{reading}", device: "wide" }],
    beats: [{ id: "play", label: ["Слушать и читать", "Тыңдап оқу"], acts: [{ do: "click", at: ".lt-play" }] }],
    extras: [{ id: "pause", label: ["Пауза / продолжить", "Кідірту / жалғастыру"], acts: [{ do: "click", at: ".lt-play" }] }],
    say: [
      "Учитель вставляет параграф, а Nazar делит его на короткие главы с картинками, читает вслух и подсвечивает слово. С камерой текст сам встанет на паузу, когда ребёнок отвлёкся. Отвлечения не считаются и взрослым не отправляются.",
      "Мұғалім параграфты қояды, ал Nazar оны суреттері бар қысқа тарауларға бөліп, дауыстап оқиды және сөзді бөліп көрсетеді. Камера қосулы болса, бала алаңдағанда мәтін өзі кідіреді. Nazar алаңдауларды санамайды және ересектерге хабарламайды.",
    ],
    tip: ["Проверьте звук ноутбука заранее.", "Ноутбуктың дыбысын алдын ала тексеріңіз."],
    speaker: 4,
    slide: 20,
    sec: 45,
  },
  {
    id: "evening",
    kind: "screens",
    chapter: "evening",
    title: ["Вечером мама видит то, что получилось", "Кешке анасы баланың қолынан келгенін көреді"],
    screens: [{ as: "gulnar", who: MIRAS_MUM, to: "/parent", device: "phone", show: ".ph-worked" }],
    beats: [
      { id: "ask", label: ["Вопрос на вечер", "Кешкі сұрақ"], acts: [{ do: "show", at: ".ph-ask" }] },
      { id: "recap", label: ["Моя четверть в сторис", "Менің тоқсаным сторис түрінде"], acts: [{ do: "go", to: "/parent/recap" }, { do: "wait", ms: 900 }, { do: "show", at: ".rc" }] },
    ],
    extras: [],
    say: [
      "Вот вся команда за один день: учитель отметил на уроке, Мирас собрал рюкзак, мама видит это вечером. Сначала то, что получилось, и вопрос для разговора вместо «как ты себя вёл». Сторис за четверть показывают только рост.",
      "Міне, бір күндегі бүкіл команда: мұғалім сабақта белгіледі, Мирас сөмкесін жинады, анасы мұны кешке көреді. Алдымен қолынан келгені, содан кейін әңгімеге арналған сұрақ. Тоқсан сторисі қателерді емес, өсуді көрсетеді.",
    ],
    tip: ["Дальше говорит 5-й спикер.", "Әрі қарай 5-спикер сөйлейді."],
    speaker: 4,
    slide: 21,
    sec: 60,
  },
  {
    id: "privacy",
    kind: "screens",
    chapter: "data",
    title: ["Нет согласия родителя, нет и данных", "Ата-ананың келісімі жоқ болса, дерек те жоқ"],
    screens: [
      { as: "admin", who: ["Администратор школы", "Мектеп әкімшісі"], to: "/admin", device: "wide" },
      { as: "nurlan", who: ["Нұрлан, учитель 4 «А»", "Нұрлан, 4 «А» мұғалімі"], to: "/teacher/student/{sanzhar}", device: "phone", show: ".card.warn" },
    ],
    beats: [],
    extras: [],
    say: [
      "Мама Санжара согласия не дала, и учитель не может поставить ни одной отметки. Администратор видит классы и людей, но не отметки детей. ИИ работает только у взрослых, а решение всегда за человеком.",
      "Санжардың анасы келісім берген жоқ, сондықтан мұғалім бірде-бір белгі қоя алмайды. Әкімші сыныптар мен адамдарды көреді, бірақ балалардың белгілерін көрмейді. Жасанды интеллект тек ересектерге арналған, соңғы шешімді әрқашан адам қабылдайды.",
    ],
    speaker: 5,
    slide: 22,
    sec: 45,
  },
  {
    id: "end",
    kind: "end",
    title: ["Мы не исправляем ребёнка. Мы исправляем урок и спрашиваем ребёнка.", "Біз баланы түзетпейміз. Біз сабақты түзетеміз және баладан сұраймыз."],
    screens: [],
    beats: [],
    extras: [],
    say: [
      "Наведите телефон на код и зайдите за любую роль сами. Все данные вымышленные, ничего испортить нельзя.",
      "Телефонмен кодты ашып, кез келген рөлге өзіңіз кіріп көріңіз. Барлық деректер ойдан алынған, ештеңе бүлінбейді.",
    ],
    tip: ["Этот экран можно оставить на время вопросов.", "Бұл экранды сұрақтар кезінде қалдыруға болады."],
    speaker: 5,
    sec: 20,
  },
];

/** Routes through the same script: everything for the defence, or the four scenes that carry the idea. */
export const ROUTES = {
  full: STEPS.map((s) => s.id),
  short: ["title", "lesson", "shelf", "voice", "evening", "end"],
} as const satisfies Record<string, readonly string[]>;
export type Route = keyof typeof ROUTES;
export const isRoute = (v: unknown): v is Route => typeof v === "string" && Object.hasOwn(ROUTES, v);

export const stepById = (id: string) => STEPS.find((s) => s.id === id);
export const routeSteps = (route: Route): Step[] => ROUTES[route].map((id) => stepById(id)!);
export const routeMinutes = (route: Route) => Math.round(routeSteps(route).reduce((n, s) => n + s.sec, 0) / 60);

export const say = (text: Text, lang: Lang) => text[lang === "kk" ? 1 : 0];
