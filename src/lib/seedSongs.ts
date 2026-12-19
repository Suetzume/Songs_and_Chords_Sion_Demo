export interface Song {
  id: string;
  title: string;
  artist: string;
  original_key: string;
  target_key: string;
  source_url?: string | null;
  source_type: 'manual' | 'web-link' | 'telegram' | 'pdf';
  language?: string;
  raw_content: string;
  structure_note?: string;
  tags: string[];
  is_temporary?: boolean;
  created_at: string;
}

const now = new Date().toISOString();

export const SEED_SONGS: Song[] = [
  {
    id: 'seed-1',
    title: 'Славь',
    artist: 'Слово жизни Music',
    original_key: 'A',
    target_key: 'A',
    source_url: 'https://holychords.pro/47474',
    source_type: 'web-link',
    language: 'ru',
    structure_note: 'Интро → К1 → ПП → Пр(кор.) → К2 → ПП → Пр → Зап → Б1 → Б2 → Пр → Конц.',
    tags: ['ru', 'worship'],
    created_at: now,
    raw_content: `Вступление:
A
Давай прославь, душа моя
Господа, Господа (x3)

1 куплет:
        A                          D          A
Я славлю в долинах, хвалю на вершинах
        E                  D                A
Когда я уверен и сомненьем томимый
          A                            D          A
Врагом окружённый, я воздам славу Богу
         E                   D                A
Хвала - это воды, враги в них утонут!

Предприпев:
       E
Пока есть дыхание
D
Есть основанье

Припев:
           F#m  D     A            E
Прославь, душа, Господа!
   F#m  D      A            E
Славь, душа, Господа!
    F#m                           D
Я буду кричать: "Жив Бог, чтоб спасать"
            A                    E
Внутри это не удержать
                         F#m  D      A            E
Давай, прославь, душа, Господа!

2 куплет:
               A                     D          A
В порыве эмоций, и когда я спокоен
            E                         D                   A
Я славлю, ведь знаю, что всё под контролем
             A                           D/H         A
Хвалой я сражаюсь - это больше, чем звук
             E/G#                  D              A
Хвалой стены пусть Иерихона падут

Бридж 1:
A                                  D/A
Ты Царь вселенной, Ты в силе грядёшь
        E/A                           D/A
Ты смерть победил и Ты в славу ведёшь
         A                    D/A
Ты верен вовеки, Ты истинный Бог
          E/A                 D/A
Сильнее Тебя в мире нет никого

Бридж 2:
  A                                 Hm
Ты Царь вселенной, Ты в силе грядёшь
         F#m                          D
Ты смерть победил и Ты в славу ведёшь
     A/E                    Hm
Ты верен вовеки, Ты истинный Бог
          F#m                    D
Сильнее Тебя в мире нет никого

Проигрыш:
F#m  D  A  E`
  },
  {
    id: 'seed-2',
    title: 'Ты спас моё сердце',
    artist: 'Новая жизнь Worship',
    original_key: 'D',
    target_key: 'D',
    source_url: 'https://holychords.pro/45548',
    source_type: 'web-link',
    language: 'ru',
    tags: ['ru', 'worship'],
    created_at: now,
    raw_content: `Вступление:
D  G

Куплет:
            D
Потерян был и так далёк,
G
Но Ты пришёл и явил мне Свою любовь
D
Не мог подумать, был равнодушен,
G
Но любовь Твоя дала всё, что нужно.

Припев:
D
Я влюблён, прошлое забыто,
    A
Не имеет смысла всё, что раньше было,
        Hm
Твоя любовь пленила,
                 G
Спасла, освободила.

Бридж:
G            D            A
Ты спас моё сердце
                                    G  D  A
И я теперь навеки Твой!`
  },
  {
    id: 'seed-3',
    title: 'Океаны',
    artist: 'Hillsong Ukraine',
    original_key: 'D',
    target_key: 'D',
    source_url: 'https://holychords.pro/104',
    source_type: 'web-link',
    language: 'ru',
    tags: ['ru', 'worship'],
    created_at: now,
    raw_content: `Интро:
Hm /// A/C# /  D  A  G  x2

1 куплет:
Hm                  A/C#     D
В глубины вод меня призвал Ты
                  A               G
Мне не пройти их без Тебя
Hm                  A/C#  D
Но вера крепнет в океанах
            A                      G
Там явишь мне, Господь, Себя

Припев:
G        D              A
Я имя, Бог, Твоё зову
G                  D                    A
И взгляд я с волн на Тебя смещу
             G                   D                A
Душе моей Ты дашь покой во время бурь
                  G    A        Hm
Ведь я в Тебе, а Ты во мне

2 куплет:
Hm                    A/C#   D
В пучинах больше благодати
                  A               G
Рукой Своей меня спасёшь
Hm                  A/C#     D
Где страх объял и нет опоры
                   A                  G
Ты не подводил и не подведёшь

Бридж 1 (x3):
Hm                           G
Безгранично доверяюсь Духу Бога
             D                                  A
Пусть ведёт меня по водам туда, куда призвал Он
Hm                                 G
И в глубинах тех, что не преодолеть мне
           D                                      A
Станет вера моя крепче, когда рядом мой Спаситель

Бридж 2 (x1):
G  D  A  Em

Бридж 3 (x2):
Hm  A/C#  D  A  Em

Проигрыш:
Hm /// A/C# /  D  A  Em  x2`
  },
  {
    id: 'seed-4',
    title: 'Numele Lui e Isus',
    artist: 'Harvest Arad',
    original_key: 'Em',
    target_key: 'Em',
    source_url: 'https://www.scribd.com/document/810041364/Numele-Lui-E-Isus-Harvest-Arad-acorduri',
    source_type: 'web-link',
    language: 'ro',
    structure_note: 'Intro → S1 → S2 → R → S3 → S4 → R → Instr → B(x2) → R(x2)',
    tags: ['ro', 'worship'],
    created_at: now,
    raw_content: `Intro:
Em

Strofa 1:
Em                        G
Doar El e Cel ce poate azi salva
                          Am
Doar El e Cel ce moartea a înfrânt
                   C   D
Doar El e vrednic de toată lauda

Strofa 2:
Em                        G
În mâna Sa stau cheile de veci
                          Am
Numele Lui ne poate vindeca
                   C   D
Sângele Lui ne spală de păcat

Refren:
           Em             G
Numele Lui e Isus, Numele Lui e Isus
           Am                   C     D
Numele Lui e Minunat, Sfetnic bun, Domn Măreț

Strofa 3:
Em                        G
'Naintea Lui națiuni se vor pleca
                          Am
Pământu-ntreg se va cutremura
                   C   D
Când va veni Cel ce va judeca

Strofa 4:
Em                        G
Fiu de Om și Fiu de Dumnezeu
                          Am
Va reveni și toți Îl vor vedea
                   C   D
Se vor pleca și toți vor declara

Instr:
Em  G  Am  C  D

Bridge (x2):
       Em
/: El e Sfetnic Bun (El e Sfetnic Bun)
       Em
Dumnezeu Măreț (Dumnezeu Măreț)
       G
E al Păcii Prinț (E al Păcii Prinț)
       G
E Puternic Domn (E Puternic Domn)
       Am
El e Minunat (El e Minunat)
       Am
El e Glorios (El e Glorios)
C      D
E Dumnezeu :/`
  },
  {
    id: 'seed-5',
    title: 'Yahweh se manifestă',
    artist: 'El Shaddai',
    original_key: 'Em',
    target_key: 'Em',
    source_url: 'https://www.resursecrestine.ro/acorduri/306340/yahweh-se-manifesta',
    source_type: 'web-link',
    language: 'ro',
    tags: ['ro', 'worship'],
    created_at: now,
    raw_content: `Strofa 1:
      Em                     D
Se simte gloria-Ți în acest loc,
                     C
Cum ne umpli de-al Tău foc,
                     D
Puterea Ta se-arată în noi

Refren:
         C      D
/: Yahweh, Rafa,
   Bm        Em
Elohim, Shaddai,
 C         D
Iireh, Adonai,
              Em
Se manifestă-acum :/

Bridge 1:
    Em                          D
Când Îl cauți, El se va lăsa găsit,
                             C
Când Îl chemi, El se va manifesta,
                                D
Când Îl lauzi, El coboară printre noi

Bridge 2:
        Em
/: Yahweh, puterea Sa vedem
  D
Iireh, ne-a răscumpărat
 C
Rafa, prin El sunt vindecat,
              D
El ne-a eliberat :/`
  },
  {
    id: 'seed-6',
    title: 'Иешуа',
    artist: 'Церковь Божия Music',
    original_key: 'G',
    target_key: 'G',
    source_url: 'https://holychords.pro/25235',
    source_type: 'web-link',
    language: 'ru',
    tags: ['ru', 'worship'],
    created_at: now,
    raw_content: `Куплет:
                Em
Мой возлюбленный,
                 C
Как прекрасен Ты
              G         D/F#
Среди тысяч и тысяч!

Припев 1:
        C  C Hm  C C D  Em  Em/G  Hm
Иешуа а-а-а      а-а-а

Припев 2:
       Em  Em D  Em Em D/F#  G  D
Иешуа а-а-а      а-а-а

Бридж:
C                     Hm
Здесь Твоё Царство,
     C               D
Здесь Твоя сила,
     Em
Здесь Твоя слава,
            Hm
Во веки, Аминь!

Вставка:
              C
Здесь небеса!
            D  Em
Здесь небеса
Hm            C
Здесь небеса!
            D  Em
Здесь небеса`
  },
  {
    id: 'seed-7',
    title: 'Nimeni nu este ca El',
    artist: 'Harvest Arad',
    original_key: 'E',
    target_key: 'E',
    source_url: 'https://holychords.pro/65387#E',
    source_type: 'web-link',
    language: 'ro',
    tags: ['ro', 'worship'],
    created_at: now,
    raw_content: `Intro:
Em  D  D/F#  G
Am  C  D  Em

Strofa:
Em                  C    G     Hm
Este Unul pe tron, Isus Cel sfânt
Em                  Am   G     D
Vrednic de laudă, cinste, glorie

Refren:
Em       D/F#   G
Vrednic este El,
           Am                      Hm
Mielul Sfânt ce șade sus pe tron
            D          Em
Nimeni nu este ca El
Em   D     G
Făpturile cerești
       Am                       Hm
Îngenunchiate-Ți cântă laude
          D          Em
Nimeni nu este ca El

Bridge:
               Em                    G
Te-ncoronăm cu laude, ești Împăratul Slavei
               C           D        Em
Te-ncoronăm cu laude, Te-ncoronăm Isus
               Am                    G
Te-ncoronăm cu laude, ești Împăratul Slavei
               C           D        Em
Te-ncoronăm cu laude, Te-ncoronăm Isus

Coda:
                    C
Nimeni nu este ca El
                    A
Nimeni nu este ca El`
  },
  {
    id: 'seed-8',
    title: 'Держу',
    artist: 'Слово жизни Music',
    original_key: 'D',
    target_key: 'D',
    source_url: 'https://holychords.pro/56640',
    source_type: 'web-link',
    language: 'ru',
    structure_note: 'Интро → К1 → ПП → Пр → Проигр. → К2 → ПП → Пр → Запев → Бр(x2) → Пр → Бр → Запев',
    tags: ['ru', 'worship'],
    created_at: now,
    raw_content: `Интро:
G  A  Hm  D/F#

1 куплет:
G                       A
Держу свой взор я на Тебе
Hm                        D/F#
Лишь шёпот Твой весь страх прогнал
G                       A
Иисус, Твоё присутствие
Hm                        D/F#
Приносит мир превыше понимания

Предприпев:
     G
Ты освещаешь путь

Припев:
                     Hm
С Тобой я не боюсь упасть
                     D
Ведь точно знаю — встану
                    G
С Тобой могу я устоять,
                    Em
Даже в сильных ураганах
                     Hm
Лишь на Тебя, мой Бог, смотрю
                     D
И шторма не пугаясь,
                     G
С Тобою по воде пойду,
                     Em
Ни на миг не сомневаясь

Проигрыш:
Hm  D  G  Em

2 куплет:
G                       A
Я знаю, видишь сердце Ты
Hm                   D
Желанье за Тобой идти
G                 A
Откинув все тревоги
Hm                  D
Я доверяюсь в Твои руки

Запев:
                         G  A
Ни на миг не сомневаясь
                         Hm  D
Ни на миг не сомневаясь
                         G  A  Hm  D
Ни на миг не сомневаясь

Бридж (x2):
  G          A
Бегу я по волнам
          Hm         D
Свобода в Твоём, мой Бог, покрове
    G           A
Сейчас и навсегда
      Hm              D
Уверен я, всё под Твоим контролем`
  },
  {
    id: 'seed-9',
    title: 'Mă predau azi',
    artist: 'Hillsong (I Surrender)',
    original_key: 'C',
    target_key: 'C',
    source_url: 'https://holychords.pro/1626#C',
    source_type: 'web-link',
    language: 'ro',
    tags: ['ro', 'worship'],
    created_at: now,
    raw_content: `Intro:
Am  Cmaj7  G  F

Strofa 1:
Am                       Cmaj7
Doamne vin, 'naintea Ta mă-nchin
                G               F
Azi mă predau, azi mă predau
Am                       Cmaj7
Sunt aici, doar Tu poți să mă ridici
                G               F
Sunt doar al Tău, sunt doar al Tău

Strofa 2:
Am                       Cmaj7
Inima mea vrea în prezența Ta
                G               F
Tânjește de dor, tânjește de dor
Am                       Cmaj7
Și mâini ridic, Tu mă auzi când strig
                G               F
Și îmi vorbești, și îmi vorbești

Refren (x2):
   Am           Cmaj7
Mă predau azi! Mă predau azi!
            Dm7                  F
Tot ce-mi doresc acum e să Te cunosc mai mult!

Interlude:
F  C  G  G  Dm7  Am  Gsus4  G

Bridge:
     F        C           G
Lasă Duhul Tău să sufle peste noi
            Dm7               Am    G
Să fiu umplut, să fiu umplut deplin
       F       C          G
Prin Puterea Ta schimbă viața mea
           Dm7               Am  Gsus4  G
Să fiu al Tău, să fiu al Tău deplin`
  },
  {
    id: 'seed-10',
    title: 'Чудеса',
    artist: 'Supernatural Worship',
    original_key: 'A',
    target_key: 'A',
    source_url: 'https://holychords.pro/1617',
    source_type: 'web-link',
    language: 'ru',
    tags: ['ru', 'worship'],
    created_at: now,
    raw_content: `Интро:
Am7  Em  F2

1 куплет:
Am7                         Em
Он зрение даёт слепым,
      F2
Иду за Ним, Он впереди (x2)
Am7                         Em
Он возвращает слух глухим
      F2
И заставляет страх уйти (x2)

Припев:
Am               F
Верю я в Тебя, верю я в Тебя,
C                          G
Бог, творящий чудеса.

Проигрыш:
Am7  Em  F2  G

2 куплет:
Am7                         Em
Творящий невозможное,
      F2
Простёрся, чтобы дать мне всё (x2)
Am7                         Em
Единый, победивший смерть,
      F2
Течёт по венам жизнь Твоя! (x2)

Бридж:
F                        G
Ты Бог, Кто был, и Кто придёт,
C/E                 Am
Воскресший, Сильный наш Господь,
F                         G
Кто мёртвым возвращает жизнь,
                        C
Творящий чудеса, Творящий чудеса!`
  },
  {
    id: 'seed-11',
    title: 'Он посреди огня со мною',
    artist: 'Hillsong Ukraine',
    original_key: 'A',
    target_key: 'A',
    source_url: 'https://holychords.pro/15216',
    source_type: 'web-link',
    language: 'ru',
    structure_note: 'К1 → Пр1 → К2 → Пр2 → Запев(x4) → Мостик → К3 → Пр3',
    tags: ['ru', 'worship'],
    created_at: now,
    raw_content: `1 куплет:
Am               F               C
Благодать моё сердце наполняла
Am               F               C
Когда оно проходило сквозь огонь
Am                              F                        C       G/H
Я обернусь и увижу вновь, кем я раньше был, как был изменён
Am               F               C
Знаю я, что всегда Он был со мной

Припев 1:
                               Am   F        C
Когда в огне я был, со мною Кто-то был ещё
                               Am   F        C
Когда тонул, Его рукою шторм был укрощён
                               Am   F        C
Мне не забыть, какой ценою обрёл свободу я
                               Am   F        C
На том кресте оплачен долг мой — ведь Он умер за меня!
                               Am   F        C
Тогда в огне Он был со мною

2 куплет:
Am               F               C
Весь мой долг похоронен под водою
Am               F               C
И нет власти греха больше в жизни моей
Am                              F                        C       G/H
И пусть я вновь окружён огнём — знаю, снова в нём буду изменён
Am               F               C
Перед миром я не преклонюсь никогда
Am               F               C
Ведь есть Тот, Кто со мною навсегда

Запев (x4):
C                        Am   F    C
Он посреди огня со мною  О-о-о-о-о

Бридж:
             Am          F            C              G
Вижу яркий свет, тьма навеки преклонится перед Ним
             Am          F            C/E            G
Слышу звук Небес, ведь всё ближе к нам становятся они
             Am          F            C/E            G
И дрожит земля, стены пали, мы свободу обрели
                   Dm                    F      G
Преград нет между нами, преград нет между нами!`
  },
  {
    id: 'seed-12',
    title: 'Vrednic',
    artist: 'Elevation Worship',
    original_key: 'H',
    target_key: 'H',
    source_url: 'https://holychords.pro/28881#H',
    source_type: 'web-link',
    language: 'ro',
    tags: ['ro', 'worship'],
    created_at: now,
    raw_content: `Intro:
G#m  H  E  F#

Strofa 1:
H                  F#
Crucea mea ai purtat,
H/D#          E            F#sus4 F#
Ca să trăiesc în libertatea ce Tu mi-ai dat
H                    F#
Și-acum trăiesc, dar nu mai trăiesc eu,
H/D#             E            F#sus4 F#
Trăiesc pentru Tine, o, Domnul meu.

Refren (x2):
        E          G#m   F#
Vrednic ești doar Tu, Isus!
H/D#                     G#m
Tu meriți lauda, toată gloria!

Strofa 2:
H                  F#
Rușinea mi-ai luat,
H/D#             E             F#sus4 F#
Azi stau uimit de dragostea ce mi-ai dăruit
H                  F#
Ce mare-i harul Tău și mila Ta,
H/D#              E            F#sus4 F#
În veci de veci Te voi lăuda.

Interlude:
E  C#m  G#m  F#  H/D#

Bridge:
        E                         C#m
Fii înălțat aici și în ceruri, fii înălțat, o, Miel Preasfânt!
       G#m              F#           H/D#
Mai presus de orice nume să fie Numele Isus!`
  }
];
